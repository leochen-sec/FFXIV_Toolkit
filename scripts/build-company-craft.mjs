// 把台服解包 CSV 整理成前端使用的公會合建資料 JSON
// 用法：node scripts/build-company-craft.mjs [CSV 資料夾] [輸出檔]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parse } from 'csv-parse/sync';

const SRC = resolve(process.argv[2] ?? 'data-raw/tc');
const OUT = resolve(process.argv[3] ?? 'public/data/company-craft.json');

/** 讀取 SaintCoinach 三行表頭格式的 CSV，回傳 Map<rowKey, (fieldName)=>string> */
async function sheet(name, { optional = false } = {}) {
  const file = join(SRC, `${name}.csv`);
  if (!existsSync(file)) {
    if (optional) return { rows: [], get: () => undefined };
    throw new Error(`缺少 ${file}，請先執行 npm run data:fetch`);
  }
  const text = await readFile(file, 'utf8');
  const records = parse(text, { bom: true, relax_column_count: true });
  const header = records[1]; // 第二行是欄位名稱
  const col = new Map();
  header.forEach((h, i) => {
    if (h && !col.has(h)) col.set(h, i);
  });
  const rows = records.slice(3).map((r) => ({
    key: r[0],
    f(field) {
      const i = col.get(field);
      if (i === undefined) throw new Error(`${name} 沒有欄位 ${field}`);
      return r[i];
    },
  }));
  const byKey = new Map(rows.map((r) => [r.key, r]));
  return { rows, get: (k) => byKey.get(String(k)) };
}

const int = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : 0;
};

const [
  Item, ItemUICategory, Recipe, RecipeLevelTable, SecretRecipeBook, CraftType,
  Seq, Part, Process, Supply, Draft, DraftCategory, CType,
  GatheringItem, FishParameter, SpearfishingItem, GilShopItem,
] = await Promise.all([
  sheet('Item'), sheet('ItemUICategory'), sheet('Recipe'), sheet('RecipeLevelTable'),
  sheet('SecretRecipeBook'), sheet('CraftType'),
  sheet('CompanyCraftSequence'), sheet('CompanyCraftPart'), sheet('CompanyCraftProcess'),
  sheet('CompanyCraftSupplyItem'), sheet('CompanyCraftDraft'), sheet('CompanyCraftDraftCategory'),
  sheet('CompanyCraftType'),
  sheet('GatheringItem'), sheet('FishParameter', { optional: true }),
  sheet('SpearfishingItem', { optional: true }), sheet('GilShopItem'),
]);

// ---- 物品來源索引 ----
const gatherable = new Set(GatheringItem.rows.map((r) => int(r.f('Item'))).filter((x) => x > 0));
const fishable = new Set([
  ...FishParameter.rows.map((r) => int(r.f('Item'))),
  ...SpearfishingItem.rows.map((r) => int(r.f('Item'))),
].filter((x) => x > 0));
const shopItems = new Set(GilShopItem.rows.map((r) => int(r.f('Item'))).filter((x) => x > 0));

// ---- 配方索引（以成品分組）----
const recipesByItem = new Map();
for (const r of Recipe.rows) {
  const result = int(r.f('Item{Result}'));
  if (result <= 0) continue;
  const ingredients = [];
  for (let i = 0; i < 8; i++) {
    const id = int(r.f(`Item{Ingredient}[${i}]`));
    const amt = int(r.f(`Amount{Ingredient}[${i}]`));
    if (id > 0 && amt > 0) ingredients.push([id, amt]);
  }
  if (ingredients.length === 0) continue;
  const lvRow = RecipeLevelTable.get(r.f('RecipeLevelTable'));
  const book = int(r.f('SecretRecipeBook'));
  const recipe = {
    id: int(r.key),
    j: int(r.f('CraftType')),
    l: lvRow ? int(lvRow.f('ClassJobLevel')) : 0,
    s: lvRow ? int(lvRow.f('Stars')) : 0,
    y: Math.max(1, int(r.f('Amount{Result}'))),
    m: ingredients,
  };
  if (book > 0) recipe.b = SecretRecipeBook.get(book)?.f('Name') || undefined;
  if (r.f('IsExpert') === 'True') recipe.x = 1;
  if (!recipesByItem.has(result)) recipesByItem.set(result, []);
  recipesByItem.get(result).push(recipe);
}
// 同一成品多個配方時：非專家優先，其次依配方 ID（與遊戲製作筆記、Artisan 匯入時選用的配方一致）
for (const list of recipesByItem.values()) list.sort((a, b) => (a.x ?? 0) - (b.x ?? 0) || a.id - b.id);

// ---- 公會合建專案 ----
const usedItems = new Set();
const projects = [];
for (const s of Seq.rows) {
  const resultItem = int(s.f('ResultItem'));
  if (resultItem <= 0) continue;
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const partId = int(s.f(`CompanyCraftPart[${i}]`));
    if (partId <= 0) continue;
    const p = Part.get(partId);
    const phases = [];
    for (let k = 0; k < 3; k++) {
      const procId = int(p.f(`CompanyCraftProcess[${k}]`));
      if (procId <= 0) continue;
      const proc = Process.get(procId);
      const items = [];
      for (let n = 0; n < 12; n++) {
        const sup = int(proc.f(`SupplyItem[${n}]`));
        if (sup <= 0) continue;
        const itemId = int(Supply.get(sup).f('Item'));
        const qty = int(proc.f(`SetQuantity[${n}]`));
        const sets = int(proc.f(`SetsRequired[${n}]`));
        if (itemId <= 0 || qty <= 0 || sets <= 0) continue;
        items.push([itemId, qty, sets]);
        usedItems.add(itemId);
      }
      phases.push({ id: procId, items });
    }
    parts.push({ id: partId, type: int(p.f('CompanyCraftType')), phases });
  }
  usedItems.add(resultItem);
  projects.push({
    id: int(s.key),
    item: resultItem,
    cat: int(s.f('CompanyCraftDraftCategory')),
    type: int(s.f('CompanyCraftType')),
    draft: int(s.f('CompanyCraftDraft')),
    order: int(s.f('Order')),
    parts,
  });
}
projects.sort((a, b) => a.cat - b.cat || a.type - b.type || a.order - b.order || a.id - b.id);

const types = {};
for (const r of CType.rows) if (int(r.key) > 0) types[int(r.key)] = r.f('Name');

const categories = DraftCategory.rows
  .map((r) => ({
    id: int(r.key),
    name: r.f('Name'),
    types: Array.from({ length: 10 }, (_, i) => int(r.f(`CompanyCraftType[${i}]`))).filter((x) => x > 0),
  }))
  .filter((c) => c.name);

const drafts = {};
for (const r of Draft.rows) {
  const name = r.f('Name');
  if (!name) continue;
  const items = [];
  for (let i = 0; i < 3; i++) {
    const id = int(r.f(`RequiredItem[${i}]`));
    const cnt = int(r.f(`RequiredItemCount[${i}]`));
    if (id > 0 && cnt > 0) {
      items.push([id, cnt]);
      usedItems.add(id);
    }
  }
  drafts[int(r.key)] = { name, items };
}

// ---- 展開配方樹，收集所有會用到的物品與配方 ----
const recipes = {};
const queue = [...usedItems];
const seen = new Set();
while (queue.length) {
  const id = queue.pop();
  if (seen.has(id)) continue;
  seen.add(id);
  const list = recipesByItem.get(id);
  if (!list) continue;
  recipes[id] = list;
  for (const r of list) for (const [ing] of r.m) if (!seen.has(ing)) queue.push(ing);
}

const uiCategories = {};
const items = {};
for (const id of [...seen].sort((a, b) => a - b)) {
  const row = Item.get(id);
  if (!row) continue;
  const ui = int(row.f('ItemUICategory'));
  const entry = { n: row.f('Name') || `#${id}`, i: int(row.f('Icon')) };
  if (ui) {
    entry.c = ui;
    uiCategories[ui] ??= ItemUICategory.get(ui)?.f('Name') ?? '';
  }
  if (ui === 59) entry.x = 1; // 水晶
  if (gatherable.has(id)) entry.g = 1;
  if (fishable.has(id)) entry.f = 1;
  if (shopItems.has(id)) entry.p = int(row.f('Price{Mid}'));
  if (row.f('IsUntradable') === 'True') entry.u = 1;
  items[id] = entry;
}

const jobs = CraftType.rows.map((r) => r.f('Name'));
const source = existsSync(join(SRC, '_source.json'))
  ? JSON.parse(await readFile(join(SRC, '_source.json'), 'utf8'))
  : {};

const data = {
  meta: { ...source, builtAt: new Date().toISOString() },
  jobs,
  categories,
  types,
  drafts,
  projects,
  items,
  recipes,
  uiCategories,
};

await mkdir(dirname(OUT), { recursive: true });
await writeFile(OUT, JSON.stringify(data));
console.log(
  `projects ${projects.length} · items ${Object.keys(items).length} · recipes ${Object.keys(recipes).length}` +
    ` → ${OUT} (${(JSON.stringify(data).length / 1024).toFixed(0)} KB)`,
);
