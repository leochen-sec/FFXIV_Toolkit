import type { CraftData, CraftState, ItemPref, PlanEntry, Project, Recipe } from './types';

export const phaseKey = (part: number, phase: number) => `${part}.${phase}`;

/** 勾選只在「目前數量不超過勾選當下的數量」時有效 */
export const isChecked = (checked: CraftState['checked'], key: string, qty: number) => {
  const at = checked[key];
  return typeof at === 'number' && qty <= at;
};

export interface CraftStep {
  itemId: number;
  recipe: Recipe;
  /** 總需求（含持有） */
  need: number;
  owned: number;
  /** 製作次數 */
  times: number;
  /** 實際產出 */
  produce: number;
  /** 由底層往上的層級，1 = 只用基礎材料 */
  tier: number;
}

export type RawSource = 'crystal' | 'gather' | 'fish' | 'shop' | 'other';

export interface RawEntry {
  itemId: number;
  need: number;
  owned: number;
  net: number;
  source: RawSource;
  /** 可製作但選擇購買 */
  bought?: boolean;
}

export interface SupplyEntry {
  itemId: number;
  /** 剩餘需繳數量 */
  need: number;
  /** 全部（含已繳）需求 */
  total: number;
  owned: number;
  /** 出現在哪些專案 */
  from: number[];
}

export interface CalcResult {
  supply: SupplyEntry[];
  crafts: CraftStep[];
  raw: RawEntry[];
  shopCost: number;
  totalCrafts: number;
}

export function pickRecipe(data: CraftData, itemId: number, pref?: ItemPref): Recipe | undefined {
  const list = data.recipes[itemId];
  if (!list?.length || pref?.buy) return undefined;
  return list.find((r) => r.id === pref?.recipe) ?? list[0];
}

export function rawSource(data: CraftData, itemId: number): RawSource {
  const it = data.items[itemId];
  if (!it) return 'other';
  if (it.x) return 'crystal';
  if (it.g) return 'gather';
  if (it.f) return 'fish';
  if (it.p !== undefined) return 'shop';
  return 'other';
}

/** 某專案在目前進度下，各繳納品的剩餘數量 */
export function entryRemaining(project: Project, entry: PlanEntry) {
  const out: { itemId: number; remaining: number; total: number }[] = [];
  project.parts.forEach((part, pi) =>
    part.phases.forEach((phase, ki) => {
      const st = entry.phases[phaseKey(pi, ki)];
      if (st?.off) return;
      phase.items.forEach(([itemId, qty, sets], n) => {
        const done = Math.min(sets, st?.done?.[n] ?? 0);
        out.push({ itemId, remaining: (sets - done) * qty, total: sets * qty });
      });
    }),
  );
  return out;
}

export function entryProgress(project: Project, entry: PlanEntry) {
  let done = 0;
  let total = 0;
  project.parts.forEach((part, pi) =>
    part.phases.forEach((phase, ki) => {
      const st = entry.phases[phaseKey(pi, ki)];
      phase.items.forEach(([, , sets], n) => {
        total += sets;
        done += Math.min(sets, st?.done?.[n] ?? 0);
      });
    }),
  );
  return { done, total, ratio: total ? done / total : 0 };
}

export function calculate(data: CraftData, state: CraftState, projectById: Map<number, Project>): CalcResult {
  // 1. 彙整繳納品需求
  const supplyMap = new Map<number, SupplyEntry>();
  for (const entry of state.plan) {
    const project = projectById.get(entry.projectId);
    if (!project) continue;
    for (const { itemId, remaining, total } of entryRemaining(project, entry)) {
      let s = supplyMap.get(itemId);
      if (!s) {
        s = { itemId, need: 0, total: 0, owned: state.owned[itemId] ?? 0, from: [] };
        supplyMap.set(itemId, s);
      }
      s.need += remaining;
      s.total += total;
      if (!s.from.includes(project.id)) s.from.push(project.id);
    }
  }

  // 2. 依使用者選擇建立配方圖，求拓撲順序（父 → 子）
  const recipeOf = new Map<number, Recipe | undefined>();
  const getRecipe = (id: number) => {
    if (!recipeOf.has(id)) recipeOf.set(id, pickRecipe(data, id, state.prefs[id]));
    return recipeOf.get(id);
  };

  const order: number[] = [];
  const visiting = new Set<number>();
  const visited = new Set<number>();
  const tier = new Map<number, number>();
  const visit = (id: number): number => {
    if (visited.has(id)) return tier.get(id) ?? 0;
    if (visiting.has(id)) return 0; // 防止循環配方
    visiting.add(id);
    const r = getRecipe(id);
    let t = 0;
    if (r) for (const [ing] of r.m) t = Math.max(t, visit(ing) + 1);
    visiting.delete(id);
    visited.add(id);
    tier.set(id, t);
    order.push(id); // 後序：子先於父
    return t;
  };
  for (const id of supplyMap.keys()) visit(id);
  order.reverse(); // 父先於子

  // 3. 依序展開需求
  const demand = new Map<number, number>();
  for (const s of supplyMap.values()) demand.set(s.itemId, s.need);

  const crafts: CraftStep[] = [];
  const raw: RawEntry[] = [];
  for (const id of order) {
    const need = demand.get(id) ?? 0;
    if (need <= 0) continue;
    const owned = Math.max(0, state.owned[id] ?? 0);
    const net = Math.max(0, need - owned);
    const r = getRecipe(id);
    if (r) {
      const times = Math.ceil(net / r.y);
      if (times > 0) {
        for (const [ing, amt] of r.m) demand.set(ing, (demand.get(ing) ?? 0) + times * amt);
      }
      crafts.push({ itemId: id, recipe: r, need, owned, times, produce: times * r.y, tier: tier.get(id) ?? 1 });
    } else {
      const bought = !!data.recipes[id]?.length;
      let source = rawSource(data, id);
      if (bought && source === 'other' && data.items[id]?.p !== undefined) source = 'shop';
      raw.push({ itemId: id, need, owned, net, source, bought });
    }
  }

  crafts.sort((a, b) => a.tier - b.tier || a.recipe.j - b.recipe.j || a.recipe.l - b.recipe.l || a.itemId - b.itemId);
  raw.sort((a, b) => (data.items[a.itemId]?.c ?? 0) - (data.items[b.itemId]?.c ?? 0) || a.itemId - b.itemId);

  const shopCost = raw.reduce((sum, r) => {
    const p = data.items[r.itemId]?.p;
    return p !== undefined && (r.source === 'shop' || r.source === 'crystal') ? sum + p * r.net : sum;
  }, 0);

  return {
    supply: [...supplyMap.values()].sort((a, b) => a.itemId - b.itemId),
    crafts,
    raw,
    shopCost,
    totalCrafts: crafts.reduce((s, c) => s + c.times, 0),
  };
}

/** 配方樹節點（單項展開，不扣除持有、不跨項合併） */
export interface TreeNode {
  itemId: number;
  qty: number;
  recipe?: Recipe;
  times?: number;
  children: TreeNode[];
}

export function buildTree(data: CraftData, prefs: CraftState['prefs'], itemId: number, qty: number, stack: number[] = []): TreeNode {
  const recipe = stack.includes(itemId) ? undefined : pickRecipe(data, itemId, prefs[itemId]);
  if (!recipe || qty <= 0) return { itemId, qty, children: [] };
  const times = Math.ceil(qty / recipe.y);
  return {
    itemId,
    qty,
    recipe,
    times,
    children: recipe.m.map(([ing, amt]) => buildTree(data, prefs, ing, times * amt, [...stack, itemId])),
  };
}
