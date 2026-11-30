import type { CraftState, ItemPref, PhaseState, PlanEntry } from './types';

export const STORAGE_KEY = 'ff14tool.companyCraft.v1';

export const emptyState = (): CraftState => ({ plan: [], owned: {}, prefs: {}, checked: {} });

export const newUid = () => Math.random().toString(36).slice(2, 10);

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const nonNegInt = (v: unknown) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

/**
 * 把 localStorage 讀到的資料整理成合法的 CraftState。
 * 任何欄位格式不對都捨棄或補預設值，確保壞掉的存檔不會讓頁面在 render 時崩潰。
 */
export function migrateState(raw: unknown): CraftState {
  const s = isObj(raw) ? raw : {};

  const plan: PlanEntry[] = [];
  const seenUid = new Set<string>();
  for (const e of Array.isArray(s.plan) ? s.plan : []) {
    if (!isObj(e)) continue;
    const projectId = Number(e.projectId);
    if (!Number.isInteger(projectId) || projectId <= 0) continue;
    // uid 重複會讓 React key 衝突，重新產生
    const uid = typeof e.uid === 'string' && e.uid && !seenUid.has(e.uid) ? e.uid : newUid();
    seenUid.add(uid);

    const phases: PlanEntry['phases'] = {};
    if (isObj(e.phases)) {
      for (const [k, v] of Object.entries(e.phases)) {
        if (!/^\d+\.\d+$/.test(k) || !isObj(v)) continue;
        const st: PhaseState = {};
        if (Array.isArray(v.done)) st.done = v.done.map((n) => nonNegInt(n) ?? 0);
        if (v.off === true) st.off = true;
        phases[k] = st;
      }
    }
    plan.push({ uid, projectId, phases, ...(e.collapsed === true ? { collapsed: true } : {}) });
  }

  const owned: CraftState['owned'] = {};
  if (isObj(s.owned)) {
    for (const [k, v] of Object.entries(s.owned)) {
      const n = nonNegInt(v);
      if (n) owned[Number(k)] = n;
    }
  }

  const prefs: CraftState['prefs'] = {};
  if (isObj(s.prefs)) {
    for (const [k, v] of Object.entries(s.prefs)) {
      if (!isObj(v)) continue;
      const p: ItemPref = {};
      if (v.buy === true) p.buy = true;
      if (Number.isInteger(v.recipe)) p.recipe = v.recipe as number;
      if (p.buy || p.recipe !== undefined) prefs[Number(k)] = p;
    }
  }

  // 勾選記錄數量；舊版只存 true、沒有數量可比對，直接捨棄
  const checked: CraftState['checked'] = {};
  if (isObj(s.checked)) {
    for (const [k, v] of Object.entries(s.checked)) if (typeof v === 'number' && v >= 0) checked[k] = v;
  }

  return { plan, owned, prefs, checked };
}
