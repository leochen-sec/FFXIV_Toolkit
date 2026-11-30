// 計算引擎不變量檢查：node --experimental-strip-types scripts/test/calc.check.ts
import { readFileSync } from 'node:fs';
import { calculate, isChecked, pickRecipe } from '../../src/features/company-craft/calc.ts';
import { decodePlan, encodePlan } from '../../src/features/company-craft/share.ts';
import { migrateState } from '../../src/features/company-craft/state.ts';
import type { CraftData, CraftState } from '../../src/features/company-craft/types.ts';

const data: CraftData = JSON.parse(readFileSync('public/data/company-craft.json', 'utf8'));
const byId = new Map(data.projects.map((p) => [p.id, p]));
let failures = 0;
const fail = (msg: string) => {
  failures++;
  if (failures < 10) console.error('FAIL', msg);
};

function check(state: CraftState, label: string) {
  const r = calculate(data, state, byId);
  // 1) 重建每個物品的需求：繳納需求 + 上層製作次數 × 用量
  const demand = new Map<number, number>();
  for (const s of r.supply) demand.set(s.itemId, (demand.get(s.itemId) ?? 0) + s.need);
  for (const c of r.crafts) for (const [ing, amt] of c.recipe.m) demand.set(ing, (demand.get(ing) ?? 0) + c.times * amt);
  for (const c of r.crafts) {
    const d = demand.get(c.itemId) ?? 0;
    if (d !== c.need) fail(`${label} craft ${c.itemId} need ${c.need} != rebuilt ${d}`);
    const net = Math.max(0, c.need - c.owned);
    if (c.produce < net || c.produce - net >= c.recipe.y) fail(`${label} craft ${c.itemId} produce ${c.produce} vs net ${net} y ${c.recipe.y}`);
  }
  for (const x of r.raw) {
    const d = demand.get(x.itemId) ?? 0;
    if (d !== x.need) fail(`${label} raw ${x.itemId} need ${x.need} != rebuilt ${d}`);
    if (x.net !== Math.max(0, x.need - x.owned)) fail(`${label} raw net`);
  }
  // 2) 每個物品只會出現在一個清單
  const seen = new Set<number>();
  for (const id of [...r.crafts.map((c) => c.itemId), ...r.raw.map((x) => x.itemId)]) {
    if (seen.has(id)) fail(`${label} duplicate ${id}`);
    seen.add(id);
  }
  return r;
}

// 每個專案單獨計算（含全部階段）
for (const p of data.projects) check({ plan: [{ uid: 'a', projectId: p.id, phases: {} }], owned: {}, prefs: {}, checked: {} }, `p${p.id}`);

// 全部專案一起 + 隨機持有 + 部分改為購買
const owned: Record<number, number> = {};
const prefs: CraftState['prefs'] = {};
Object.keys(data.items).forEach((k, i) => {
  if (i % 7 === 0) owned[+k] = (i * 13) % 50;
  if (i % 11 === 0 && data.recipes[+k]) prefs[+k] = { buy: true };
  if (i % 5 === 0 && (data.recipes[+k]?.length ?? 0) > 1) prefs[+k] = { recipe: data.recipes[+k][1].id };
});
const all = check(
  { plan: data.projects.map((p, i) => ({ uid: String(i), projectId: p.id, phases: { '0.0': { done: [1, 1, 1] } } })), owned, prefs, checked: {} },
  'all',
);
// 確認偏好生效
for (const [id, pref] of Object.entries(prefs)) {
  const c = all.crafts.find((x) => x.itemId === +id);
  if (pref.buy && c) fail(`buy pref ignored for ${id}`);
  if (pref.recipe && c && c.recipe.id !== pickRecipe(data, +id, pref)?.id) fail(`recipe pref ignored ${id}`);
}
// ---- 勾選：記錄數量，需求變多時自動失效 ----
{
  const checked = { 'raw:5111': 100 };
  if (!isChecked(checked, 'raw:5111', 100)) fail('isChecked: same qty should stay checked');
  if (!isChecked(checked, 'raw:5111', 40)) fail('isChecked: smaller qty should stay checked');
  if (isChecked(checked, 'raw:5111', 101)) fail('isChecked: larger qty must uncheck');
  if (isChecked(checked, 'raw:9999', 1)) fail('isChecked: missing key');
  if (isChecked({ 'raw:1': true as unknown as number }, 'raw:1', 1)) fail('isChecked: legacy boolean must not count');
}

// ---- 分享連結：進度與「不計入」旗標往返；舊格式（只有陣列）仍可讀 ----
{
  const ids = new Set(data.projects.map((p) => p.id));
  let n = 0;
  const uid = () => `u${n++}`;
  const plan = [
    { uid: 'a', projectId: data.projects[0].id, phases: { '0.0': { done: [3, 1, 0, 0] }, '0.1': { off: true }, '0.2': { off: true, done: [2] } } },
    { uid: 'b', projectId: data.projects[1].id, phases: {} },
  ];
  const back = decodePlan(encodePlan(plan), ids, uid);
  const p0 = back?.[0]?.phases;
  if (!back || back.length !== 2) fail('share: entry count');
  if (JSON.stringify(p0?.['0.0']) !== JSON.stringify({ done: [3, 1, 0, 0] })) fail(`share: done ${JSON.stringify(p0?.['0.0'])}`);
  if (p0?.['0.1']?.off !== true || p0?.['0.1']?.done) fail(`share: off-only ${JSON.stringify(p0?.['0.1'])}`);
  if (p0?.['0.2']?.off !== true || JSON.stringify(p0?.['0.2']?.done) !== '[2]') fail(`share: off+done ${JSON.stringify(p0?.['0.2'])}`);
  // 舊版連結格式
  const legacy = Buffer.from(JSON.stringify([[data.projects[0].id, { '0.0': [1, 2] }]])).toString('base64url');
  const old = decodePlan(legacy, ids, uid);
  if (JSON.stringify(old?.[0]?.phases['0.0']) !== JSON.stringify({ done: [1, 2] })) fail('share: legacy format');
  // 計算結果一致：分享前後材料相同
  const before = calculate(data, { plan, owned: {}, prefs: {}, checked: {} }, byId);
  const after = calculate(data, { plan: back ?? [], owned: {}, prefs: {}, checked: {} }, byId);
  if (JSON.stringify(before.raw) !== JSON.stringify(after.raw)) fail('share: totals differ after round trip');
}

// ---- 存檔驗證：壞掉的資料要整理成合法狀態，計算不能丟錯 ----
{
  const pid = data.projects[0].id;
  const broken = {
    plan: [
      { uid: 'a', projectId: pid }, // 缺 phases
      { uid: 'a', projectId: pid, phases: { '0.0': { done: [1, -3, 'x', 2.7], off: 'yes' }, bad: { done: [1] }, '0.1': 5 } },
      { projectId: 'oops' },
      null,
      'str',
      { uid: 7, projectId: pid, phases: [], collapsed: true },
    ],
    owned: { 5111: '12', 5112: -4, 5113: 'abc' },
    prefs: { 5057: { buy: 'true', recipe: 189 }, 5058: 'x', 5059: { buy: true } },
    checked: { 'raw:1': true, 'raw:2': 30, 'raw:3': -1 },
  };
  const s = migrateState(broken);
  if (s.plan.length !== 3) fail(`migrate: plan length ${s.plan.length}`);
  if (new Set(s.plan.map((e) => e.uid)).size !== s.plan.length) fail('migrate: duplicate uid kept');
  if (JSON.stringify(s.plan[1].phases) !== JSON.stringify({ '0.0': { done: [1, 0, 0, 2] } })) fail(`migrate: phases ${JSON.stringify(s.plan[1].phases)}`);
  if (s.plan[2].collapsed !== true || JSON.stringify(s.plan[2].phases) !== '{}') fail('migrate: collapsed/phases');
  if (JSON.stringify(s.owned) !== JSON.stringify({ 5111: 12 })) fail(`migrate: owned ${JSON.stringify(s.owned)}`);
  if (JSON.stringify(s.prefs) !== JSON.stringify({ 5057: { recipe: 189 }, 5059: { buy: true } })) fail(`migrate: prefs ${JSON.stringify(s.prefs)}`);
  if (JSON.stringify(s.checked) !== JSON.stringify({ 'raw:2': 30 })) fail(`migrate: checked ${JSON.stringify(s.checked)}`);
  for (const bad of [null, 'x', 42, [], { plan: 'x' }]) {
    try {
      calculate(data, migrateState(bad), byId);
    } catch (e) {
      fail(`migrate: calculate threw for ${JSON.stringify(bad)}: ${e}`);
    }
  }
  try {
    calculate(data, s, byId);
  } catch (e) {
    fail(`migrate: calculate threw on cleaned state: ${e}`);
  }
}

// ---- 大型計畫的分享連結（超過函式參數上限的長度）----
{
  const ids = new Set(data.projects.map((p) => p.id));
  const big = Array.from({ length: 4000 }, (_, i) => {
    const p = data.projects[i % data.projects.length];
    const phases: Record<string, { done: number[] }> = {};
    p.parts.forEach((pt, pi) => pt.phases.forEach((ph, ki) => (phases[`${pi}.${ki}`] = { done: ph.items.map((it) => it[2]) })));
    return { uid: `b${i}`, projectId: p.id, phases };
  });
  try {
    const code = encodePlan(big);
    const back = decodePlan(code, ids, () => 'x');
    if (back?.length !== big.length) fail(`share big: length ${back?.length}`);
    // 約 36 萬位元組：舊做法（一次展開整個陣列）在這個大小會丟 RangeError
    if (code.length < 420_000) fail(`share big: payload too small to exercise chunking (${code.length})`);
  } catch (e) {
    fail(`share big: threw ${e}`);
  }
}

console.log(`projects ${data.projects.length} · all-plan crafts ${all.crafts.length} raw ${all.raw.length} · failures ${failures}`);
process.exit(failures ? 1 : 0);
