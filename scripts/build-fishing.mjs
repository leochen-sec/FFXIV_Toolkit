// 釣魚資料：台服解包（名稱、釣場、天氣）＋ Fish Tracker（時間、天氣、釣餌、竿型等條件）→ 前端 JSON
// 用法：node scripts/build-fishing.mjs [台服 CSV 資料夾] [輸出資料夾]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { int, readSource, sheetReader } from './lib/sheet.mjs';

const SRC = resolve(process.argv[2] ?? 'data-raw/tc');
const TRACKER = resolve('data-raw/fish-tracker');
const OUT = resolve(process.argv[3] ?? 'public/data');
const sheet = sheetReader(SRC);

/** 刺魚釣場與一般釣場共用 ID 空間，刺魚釣場的 ID 加上這個值 */
const SPEAR_OFFSET = 100000;
/** 出海垂釣的 TerritoryIntendedUse */
const OCEAN_USE = 46;

// ---- Fish Tracker 資料（data.js 每個區段都是一行 JSON，用 JSON.parse 讀，不執行下載的程式碼）----
const tracker = {};
{
  const lines = (await readFile(join(TRACKER, 'data.js'), 'utf8')).split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^ {2}([A-Z_]+): \{$/.exec(lines[i]);
    if (m) tracker[m[1]] = JSON.parse(`{${lines[i + 1]}}`);
  }
  for (const k of ['FISH', 'FISHING_SPOTS', 'SPEARFISHING_SPOTS']) {
    if (!tracker[k]) throw new Error(`Fish Tracker data.js 缺少 ${k}，格式可能改了`);
  }
}

const [
  Item, FishParameter, FishingSpot, FishingNoteInfo, GatheringSubCategory, LevelTable,
  SpearfishingItem, SpearfishingNotebook, PlaceName, TerritoryType, MapSheet, Weather, WeatherRate,
] = await Promise.all([
  sheet('Item'), sheet('FishParameter'), sheet('FishingSpot'), sheet('FishingNoteInfo'),
  sheet('GatheringSubCategory'), sheet('GatheringItemLevelConvertTable'), sheet('SpearfishingItem'), sheet('SpearfishingNotebook'),
  sheet('PlaceName'), sheet('TerritoryType'), sheet('Map'), sheet('Weather'), sheet('WeatherRate'),
]);

const itemName = (id) => Item.get(id)?.f('Name') ?? '';
const placeName = (id) => (int(id) > 0 ? PlaceName.get(id)?.f('Name') ?? '' : '');
const round1 = (n) => Math.round(n * 10) / 10;

// ---- 地區 ----
const zones = {};
function zone(tid) {
  if (zones[tid]) return zones[tid];
  const t = TerritoryType.get(tid);
  if (!t) return undefined;
  const ocean = int(t.f('TerritoryIntendedUse')) === OCEAN_USE;
  const z = {
    n: placeName(t.f('PlaceName')) || `#${tid}`,
    r: ocean ? '出海垂釣' : placeName(t.f('PlaceName{Region}')) || '其他',
    ex: int(t.f('ExVersion')),
  };
  if (ocean) z.o = 1;
  const map = MapSheet.get(t.f('Map'));
  if (map && map.f('Id')) {
    z.m = map.f('Id');
    z.sf = int(map.f('SizeFactor')) || 100;
  }
  // 天氣機率：[天氣 ID, 累計機率上限]（出海垂釣的天氣由航線決定，不列入）
  const rate = WeatherRate.get(t.f('WeatherRate'));
  if (rate && !ocean) {
    const w = [];
    let acc = 0;
    for (let i = 0; i < 8; i++) {
      const wid = int(rate.f(`Weather[${i}]`));
      const r = int(rate.f(`Rate[${i}]`));
      if (r <= 0) continue;
      acc += r;
      w.push([wid, acc]);
    }
    if (w.length && acc === 100) z.w = w;
  }
  zones[tid] = z;
  return z;
}

/** 釣場座標（遊戲地圖上的 X / Y） */
function mapCoord(raw, sizeFactor) {
  return round1((41 / (sizeFactor / 100)) * (raw / 2048) + 1);
}

// ---- 釣場 ----
const spots = {};
const spotsOfFish = new Map(); // 魚 → 出現的釣場
const addSpotOfFish = (fish, spot) => {
  if (!spotsOfFish.has(fish)) spotsOfFish.set(fish, []);
  const list = spotsOfFish.get(fish);
  if (!list.includes(spot)) list.push(spot);
};

for (const r of FishingSpot.rows) {
  const id = int(r.key);
  const tid = int(r.f('TerritoryType'));
  const name = placeName(r.f('PlaceName'));
  if (!id || !tid || !name) continue;
  const fish = [];
  for (let i = 0; i < 10; i++) {
    const it = int(r.f(`Item[${i}]`));
    if (it > 0 && itemName(it)) fish.push(it);
  }
  if (!fish.length) continue;
  const z = zone(tid);
  if (!z) continue;
  const spot = { n: name, z: tid, lv: int(r.f('GatheringLevel')), f: fish };
  if (z.sf) {
    spot.x = mapCoord(int(r.f('X')), z.sf);
    spot.y = mapCoord(int(r.f('Z')), z.sf);
  }
  spots[id] = spot;
  for (const f of fish) addSpotOfFish(f, id);
}

// 刺魚釣場：Fish Tracker 以採集點（GatheringPointBase）為 ID，對應到遊戲的刺魚筆記取得名稱與座標
const notebookByPoint = new Map(SpearfishingNotebook.rows.map((r) => [int(r.f('GatheringPointBase')), r]));
for (const key of Object.keys(tracker.SPEARFISHING_SPOTS)) {
  const nb = notebookByPoint.get(int(key));
  if (!nb) continue;
  const tid = int(nb.f('TerritoryType'));
  const name = placeName(nb.f('PlaceName'));
  const z = zone(tid);
  if (!name || !z) continue;
  const spot = { n: name, z: tid, lv: int(nb.f('GatheringLevel')), sp: 1, f: [] };
  if (z.sf) {
    spot.x = mapCoord(int(nb.f('X')), z.sf);
    spot.y = mapCoord(int(nb.f('Y')), z.sf);
  }
  spots[SPEAR_OFFSET + int(key)] = spot;
}

// ---- 魚 ----
const fishParamByItem = new Map();
for (const r of FishParameter.rows) {
  const it = int(r.f('Item'));
  if (it > 0 && !fishParamByItem.has(it)) fishParamByItem.set(it, r);
}
const noteByItem = new Map(FishingNoteInfo.rows.map((r) => [int(r.f('Item')), r]));
const spearByItem = new Map(SpearfishingItem.rows.filter((r) => int(r.f('Item')) > 0).map((r) => [int(r.f('Item')), r]));

const level = (gil) => {
  const row = LevelTable.get(gil);
  return row ? [int(row.f('GatheringItemLevel')), int(row.f('Stars'))] : undefined;
};

const items = {};
const useItem = (id) => {
  if (items[id] || !id) return;
  const row = Item.get(id);
  if (!row || !row.f('Name')) return;
  items[id] = { n: row.f('Name'), i: int(row.f('Icon')) };
};

const texts = {};
const fishList = [];
const seenFish = new Set();
const HOOK = { Precision: 'p', Powerful: 'P' };
const TUG = { light: 1, medium: 2, heavy: 3 };
const GIG = { Small: 's', Normal: 'n', Large: 'l' };
const LURE = { Ambitious: 'a', Modest: 'm' };

function baseFish(id) {
  const rec = { id };
  const fp = fishParamByItem.get(id);
  const sp = spearByItem.get(id);
  const lv = level(fp ? fp.f('GatheringItemLevel') : sp?.f('GatheringItemLevel'));
  if (lv) rec.lv = lv;
  if (fp) {
    const sub = GatheringSubCategory.get(fp.f('GatheringSubCategory'));
    const book = sub ? int(sub.f('Item')) : 0;
    if (book > 0) {
      rec.fk = book;
      useItem(book);
    }
  }
  const note = noteByItem.get(id);
  if (note?.f('IsCollectable') === 'True') rec.col = 1;
  const text = fp?.f('Text') || sp?.f('Description');
  if (text) texts[id] = text;
  return rec;
}

// 1) Fish Tracker 收錄、且台服已實裝的魚
for (const f of Object.values(tracker.FISH)) {
  const id = f._id;
  if (!itemName(id)) continue; // 台服尚未實裝
  const rec = baseFish(id);
  const isSpear = !!f.gig;
  // 釣場：Fish Tracker 記錄的釣場放第一個，其餘依遊戲資料
  const s = [];
  if (f.location != null) {
    const sid = isSpear ? SPEAR_OFFSET + f.location : f.location;
    if (spots[sid]) {
      s.push(sid);
      if (isSpear) spots[sid].f.push(id);
    }
  }
  for (const sid of spotsOfFish.get(id) ?? []) if (!s.includes(sid)) s.push(sid);
  rec.s = s;
  rec.v = f.patch;
  if (f.startHour !== 0 || f.endHour !== 24) rec.t = [f.startHour, f.endHour];
  if (f.weatherSet.length) rec.w = f.weatherSet;
  if (f.previousWeatherSet.length) rec.pw = f.previousWeatherSet;
  if (f.bestCatchPath.length) rec.b = f.bestCatchPath;
  if (f.predators.length) rec.pr = f.predators;
  if (f.intuitionLength) rec.it = f.intuitionLength;
  if (f.bigFish) rec.big = 1;
  if (f.fishEyes) rec.eye = 1;
  if (f.snagging) rec.snag = 1;
  if (f.collectable != null) rec.col = 1;
  if (HOOK[f.hookset]) rec.h = HOOK[f.hookset];
  if (TUG[f.tug]) rec.tug = TUG[f.tug];
  if (f.gig) rec.gig = GIG[f.gig] ?? '?';
  if (LURE[f.lure]) rec.lure = LURE[f.lure];
  rec.k = 1; // 有 Fish Tracker 的條件資料
  for (const b of f.bestCatchPath.flat()) useItem(b); // 一個步驟可能有多種可用的釣餌
  for (const [p] of f.predators) useItem(p);
  useItem(id);
  fishList.push(rec);
  seenFish.add(id);
}

// 2) 只在遊戲資料出現的魚（沒有特殊條件的普通魚、出海垂釣的魚）
for (const [id, sids] of spotsOfFish) {
  if (seenFish.has(id)) continue;
  const rec = baseFish(id);
  rec.s = sids;
  const z = zones[spots[sids[0]].z];
  rec.v = z.ex + 2; // 只知道資料片
  useItem(id);
  fishList.push(rec);
  seenFish.add(id);
}

fishList.sort((a, b) => a.v - b.v || a.id - b.id);

const weathers = {};
for (const r of Weather.rows) {
  const id = int(r.key);
  if (id > 0 && r.f('Name')) weathers[id] = { n: r.f('Name'), i: int(r.f('Icon')) };
}

// 去掉沒有魚的刺魚釣場（魚還沒在台服實裝），只保留有用到的地區
for (const [k, s] of Object.entries(spots)) if (!s.f.length) delete spots[k];
const usedZones = new Set(Object.values(spots).map((s) => s.z));
for (const k of Object.keys(zones)) if (!usedZones.has(int(k))) delete zones[k];

const [tcSource, trackerSource] = await Promise.all([readSource(SRC), readSource(TRACKER)]);
const data = {
  meta: { tc: tcSource, tracker: trackerSource, builtAt: new Date().toISOString() },
  fish: fishList,
  spots,
  zones,
  weathers,
  items,
};

await mkdir(OUT, { recursive: true });
const json = JSON.stringify(data);
await writeFile(join(OUT, 'fishing.json'), json);
const textJson = JSON.stringify(texts);
await writeFile(join(OUT, 'fishing-text.json'), textJson);

const tracked = fishList.filter((f) => f.k).length;
console.log(
  `fish ${fishList.length}（含條件 ${tracked}）· spots ${Object.keys(spots).length} · zones ${Object.keys(zones).length}` +
    ` · items ${Object.keys(items).length}\n→ fishing.json ${(json.length / 1024).toFixed(0)} KB · fishing-text.json ${(Buffer.byteLength(textJson) / 1024).toFixed(0)} KB`,
);
