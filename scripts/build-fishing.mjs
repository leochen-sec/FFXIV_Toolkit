// 釣魚資料：台服解包（名稱、釣場、天氣、收藏品）＋ Fish Tracker（時間、天氣、推薦釣法等條件）
// ＋ Teamcraft（每種魚在各釣場可用的釣餌、竿型、提鉤）→ 前端 JSON
// 用法：node scripts/build-fishing.mjs [台服 CSV 資料夾] [輸出資料夾]
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { int, readSource, sheetReader } from './lib/sheet.mjs';

const SRC = resolve(process.argv[2] ?? 'data-raw/tc');
const TRACKER = resolve('data-raw/fish-tracker');
const TEAMCRAFT = resolve('data-raw/teamcraft');
const OUT = resolve(process.argv[3] ?? 'public/data');
const sheet = sheetReader(SRC);

/** 刺魚釣場與一般釣場共用 ID 空間，刺魚釣場的 ID 加上這個值 */
const SPEAR_OFFSET = 100000;
/** 出海垂釣的 TerritoryIntendedUse */
const OCEAN_USE = 46;
/** TerritoryIntendedUse：宇宙探索 */
const COSMIC_USE = 60;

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

// ---- Teamcraft：每種魚在各釣場用過的釣餌、竿型、提鉤（玩家回報整理而成，涵蓋普通魚與出海垂釣）----
const tcSources = JSON.parse(await readFile(join(TEAMCRAFT, 'fishing-sources.json'), 'utf8'));
// 刺魚：魚影大小、速度、漁師之識
const tcSpear = JSON.parse(await readFile(join(TEAMCRAFT, 'spearfishing-sources.json'), 'utf8'));
// 物品的實裝版本（Fish Tracker 沒收錄的魚用這個）
const itemPatch = JSON.parse(await readFile(join(TEAMCRAFT, 'item-patch.json'), 'utf8'));
const patchNames = JSON.parse(await readFile(join(TEAMCRAFT, 'patch-names.json'), 'utf8'));
const patchOf = (id) => Number(patchNames[itemPatch[id]]?.version) || undefined;
// 魚皇（傳說魚）
const legendary = new Set(Object.keys(JSON.parse(await readFile(join(TEAMCRAFT, 'legendary-fish.json'), 'utf8'))).map(Number));

const [
  Item, FishParameter, FishingSpot, FishingNoteInfo, GatheringSubCategory, LevelTable,
  SpearfishingItem, SpearfishingNotebook, PlaceName, TerritoryType, MapSheet, Weather, WeatherRate,
  CollectablesShopItem, CollectablesShopRefine, CollectablesShopRewardScrip, GatheringPointBase, Achievement,
] = await Promise.all([
  sheet('Item'), sheet('FishParameter'), sheet('FishingSpot'), sheet('FishingNoteInfo'),
  sheet('GatheringSubCategory'), sheet('GatheringItemLevelConvertTable'), sheet('SpearfishingItem'), sheet('SpearfishingNotebook'),
  sheet('PlaceName'), sheet('TerritoryType'), sheet('Map'), sheet('Weather'), sheet('WeatherRate'),
  sheet('CollectablesShopItem'), sheet('CollectablesShopRefine'), sheet('CollectablesShopRewardScrip'),
  sheet('GatheringPointBase'), sheet('Achievement'),
]);
const [MapMarker, Aetheryte, IKDRoute, IKDRouteTable, IKDSpot, IKDFishParam, IKDContentBonus] = await Promise.all([
  sheet('MapMarker'),
  sheet('Aetheryte'),
  sheet('IKDRoute'),
  sheet('IKDRouteTable'),
  sheet('IKDSpot'),
  sheet('IKDFishParam'),
  sheet('IKDContentBonus'),
]);

// 地圖標記依 MapMarkerRange 分組（列的 key 是「範圍.序號」）
const markersByRange = new Map();
for (const r of MapMarker.rows) {
  const range = r.key.split('.')[0];
  if (!markersByRange.has(range)) markersByRange.set(range, []);
  markersByRange.get(range).push(r);
}
/** 地區的以太之光：{ name, px, py }（地圖材質座標，與釣場的 X/Z 相同） */
const aetherytesOf = new Map();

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
    // 大區域的 PlaceName ID，依此排序即為遊戲釣魚筆記的大區域順序
    ri: int(t.f('PlaceName{Region}')),
  };
  if (ocean) z.o = 1;
  const map = MapSheet.get(t.f('Map'));
  if (map && map.f('Id')) {
    z.m = map.f('Id');
    z.sf = int(map.f('SizeFactor')) || 100;
    // 地圖上的以太之光（地圖標記 Data{Type} 3 = 以太之光；不含都市內的以太之晶）
    const list = [];
    for (const m of markersByRange.get(map.f('MapMarkerRange')) ?? []) {
      if (int(m.f('Data{Type}')) !== 3) continue;
      const ae = Aetheryte.get(m.f('Data{Key}'));
      const name = ae?.f('IsAetheryte') === 'True' ? placeName(ae.f('PlaceName')) : '';
      if (name && !list.some((a) => a.name === name)) list.push({ name, px: int(m.f('X')), py: int(m.f('Y')) });
    }
    if (list.length && !ocean) {
      aetherytesOf.set(tid, list);
      z.ae = list.map((a) => [a.name, round2(mapCoord2(a.px, z.sf)), round2(mapCoord2(a.py, z.sf))]);
    }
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
  return round1(mapCoord2(raw, sizeFactor));
}
function mapCoord2(raw, sizeFactor) {
  return (41 / (sizeFactor / 100)) * (raw / 2048) + 1;
}
const round2 = (n) => Math.round(n * 100) / 100;

/**
 * 地圖顯示用：釣場範圍（遊戲資料的 Radius）與最近的以太之光 [地區 ae 的索引, 平面直線距離（公尺）]。
 * 材質座標每 1 單位＝世界座標 1/縮放，所以距離＝材質座標距離 ÷ 縮放
 */
function addMapInfo(spot, tid, px, py, radius) {
  const z = zones[tid];
  if (!z?.sf || z.o) return;
  if (radius > 0) spot.r = radius;
  const list = aetherytesOf.get(tid);
  if (!list) return;
  let best = -1;
  let dist = Infinity;
  list.forEach((a, i) => {
    const d = Math.hypot(a.px - px, a.py - py) / (z.sf / 100);
    if (d < dist) {
      dist = d;
      best = i;
    }
  });
  if (best >= 0) spot.a = [best, Math.round(dist)];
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
  // o：遊戲釣魚筆記中的排列順序
  const spot = { n: name, z: tid, lv: int(r.f('GatheringLevel')), o: int(r.f('Order')), f: fish };
  // 出海垂釣的釣場在船上，地圖座標沒有意義
  if (z.sf && !z.o) {
    spot.x = mapCoord(int(r.f('X')), z.sf);
    spot.y = mapCoord(int(r.f('Z')), z.sf);
    addMapInfo(spot, tid, int(r.f('X')), int(r.f('Z')), int(r.f('Radius')));
  }
  spots[id] = spot;
  for (const f of fish) addSpotOfFish(f, id);
}

// 刺魚釣場：刺魚筆記的每一列對應一個採集點（GatheringPointBase），採集點列出這裡的刺魚
// 釣場 ID 用採集點 ID（加上 SPEAR_OFFSET），與 Fish Tracker 的刺魚釣場 ID 相同
const spearSpotsOf = new Map(); // 刺魚 → 出現的刺魚釣場
for (const nb of SpearfishingNotebook.rows) {
  const point = int(nb.f('GatheringPointBase'));
  const sid = SPEAR_OFFSET + point;
  const base = GatheringPointBase.get(point);
  if (!point || !base || spots[sid]) continue;
  const tid = int(nb.f('TerritoryType'));
  const name = placeName(nb.f('PlaceName'));
  const z = zone(tid);
  if (!name || !z) continue;
  const fish = [];
  for (let i = 0; i < 8; i++) {
    const it = int(SpearfishingItem.get(base.f(`Item[${i}]`))?.f('Item'));
    if (it > 0 && itemName(it) && !fish.includes(it)) fish.push(it);
  }
  const spot = { n: name, z: tid, lv: int(nb.f('GatheringLevel')), o: int(nb.key), sp: 1, f: fish };
  if (z.sf) {
    spot.x = mapCoord(int(nb.f('X')), z.sf);
    spot.y = mapCoord(int(nb.f('Y')), z.sf);
    addMapInfo(spot, tid, int(nb.f('X')), int(nb.f('Y')), int(nb.f('Radius')));
  }
  spots[sid] = spot;
  for (const it of fish) {
    if (!spearSpotsOf.has(it)) spearSpotsOf.set(it, []);
    spearSpotsOf.get(it).push(sid);
  }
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
/** Teamcraft 的列舉：Tug { MEDIUM, BIG, LIGHT }、Hookset { NORMAL, POWERFUL, PRECISION } */
const TC_TUG = { 0: 2, 1: 3, 2: 1 };
const TC_HOOK = { 1: 'P', 2: 'p' };
/** 收藏品交換的票券（CollectablesShopRewardScrip.Currency → 物品）：大地紫票、大地橙票 */
const SCRIP = { 4: 33914, 7: 41785 };

const collectableByItem = new Map();
for (const r of CollectablesShopItem.rows) {
  const it = int(r.f('Item'));
  if (it > 0 && !collectableByItem.has(it)) collectableByItem.set(it, r);
}

/** 可以當作以小釣大釣餌的魚 */
const isFish = (id) => fishParamByItem.has(id) || spotsOfFish.has(id);

/** 所有已知的釣法：[釣場, 釣餌, 竿型, 提鉤, 釣組, 最低獲得力]（同一組只留一筆） */
function methodsOf(id) {
  const list = [];
  const seen = new Set();
  for (const e of tcSources[id] ?? []) {
    if (!spots[e.spot] || !e.bait || !itemName(e.bait)) continue;
    const m = [e.spot, e.bait, TC_TUG[e.tug] ?? 0, TC_HOOK[e.hookset] ?? '', e.snagging ? 1 : 0, e.minGathering || 0];
    const key = m.join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    list.push(m);
  }
  return list;
}

/** 在某個釣場的釣法鏈：[釣餌, 以小釣大的魚…]；優先使用一般釣餌，否則往上追以小釣大的魚 */
function chainAt(id, spot, visiting = new Set()) {
  if (visiting.size > 4 || visiting.has(id)) return undefined;
  const entries = (tcSources[id] ?? []).filter((e) => e.spot === spot && e.bait && itemName(e.bait));
  if (!entries.length) return undefined;
  const direct = entries.find((e) => !isFish(e.bait));
  if (direct) return [direct.bait];
  visiting.add(id);
  for (const e of entries) {
    const sub = chainAt(e.bait, spot, visiting);
    if (sub) return [...sub, e.bait];
  }
  return [entries[0].bait];
}

/** 刺魚的補充資料（Teamcraft）：魚影大小、速度、漁師之識 */
const SHADOW = ['s', 'n', 'l']; // SpearfishingShadowSize { SMALL, NORMAL, LARGE }
function addSpear(rec) {
  const e = tcSpear[rec.id]?.[0];
  if (!e) return;
  if ((!rec.gig || rec.gig === '?') && SHADOW[e.shadowSize]) rec.gig = SHADOW[e.shadowSize];
  if (Number.isInteger(e.speed)) rec.spd = e.speed; // SpearfishingSpeed { VERY_SLOW … VERY_FAST }
  if (!rec.pr && e.predators?.length) {
    const pr = e.predators.filter((p) => itemName(p.id)).map((p) => [p.id, p.amount]);
    if (pr.length) {
      rec.pr = pr;
      for (const [p] of pr) useItem(p);
    }
  }
}

/** Teamcraft 的補充資料：所有釣法、最低獲得力、影片、出海垂釣時段；沒有其他來源時也用來推出竿型、提鉤與釣法 */
function addTeamcraft(rec) {
  const ms = methodsOf(rec.id);
  if (!ms.length) return;
  const primary = rec.s[0];
  ms.sort((a, b) => (a[0] === primary ? 0 : 1) - (b[0] === primary ? 0 : 1));
  rec.m = ms;
  for (const m of ms) useItem(m[1]);
  const atPrimary = ms.filter((m) => m[0] === primary);
  const mg = Math.max(0, ...atPrimary.map((m) => m[5]));
  if (mg > 0) rec.mg = mg;
  const entries = tcSources[rec.id];
  const video = entries.find((e) => typeof e.video === 'string' && /^https:\/\//.test(e.video))?.video;
  if (video) rec.vid = video;
  // 出海垂釣時段（Teamcraft：ANY、SUNSET、DAY、NIGHT）；只要有一筆不限時段就不標示
  const times = new Set(entries.map((e) => e.oceanFishingTime).filter((x) => x != null));
  if (times.size && !times.has(0)) rec.ot = [...times].sort();
  if (!rec.k) {
    const pick = atPrimary[0] ?? ms[0];
    if (pick[2]) rec.tug = pick[2];
    if (pick[3]) rec.h = pick[3];
    if (pick[4]) rec.snag = 1;
    const chain = chainAt(rec.id, pick[0]);
    if (chain) rec.b = chain;
  }
}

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
  // 出海垂釣的星數（★～★★★★★；★★★★★ 是藍魚等傳說魚）
  const stars = int(fp?.f('OceanStars'));
  if (stars > 0) rec.os = stars;
  // 收藏品：收藏價值門檻與交換的票券
  const cs = collectableByItem.get(id);
  if (cs) {
    rec.col = 1;
    const ref = CollectablesShopRefine.get(cs.f('CollectablesShopRefine'));
    // 有些收藏品（例如卓越工具的素材）只有兩個門檻，第三個為 0
    const cv = ref ? ['Low', 'Mid', 'High'].map((k) => int(ref.f(`${k}Collectability`))).filter((v) => v > 0) : [];
    if (cv.length) rec.cv = cv;
    const rew = CollectablesShopRewardScrip.get(cs.f('CollectablesShopRewardScrip'));
    const scrip = rew && SCRIP[int(rew.f('Currency'))];
    if (scrip) {
      rec.cr = [scrip, ...['Low', 'Mid', 'High'].map((k) => int(rew.f(`${k}Reward`)))];
      useItem(scrip);
    }
  }
  // 說明文字：[釣魚指南, 物品說明]
  const clean = (s) => (s ?? '').replace(/\r\n?/g, '\n').trim();
  const guide = clean(fp?.f('Text') || sp?.f('Description'));
  const desc = clean(Item.get(id)?.f('Description'));
  if (guide || desc) texts[id] = [guide, desc];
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
      if (isSpear && !spots[sid].f.includes(id)) spots[sid].f.push(id);
    }
  }
  for (const sid of (isSpear ? spearSpotsOf : spotsOfFish).get(id) ?? []) if (!s.includes(sid)) s.push(sid);
  rec.s = s;
  rec.v = f.patch;
  if (f.startHour !== 0 || f.endHour !== 24) rec.t = [f.startHour, f.endHour];
  if (f.weatherSet.length) rec.w = f.weatherSet;
  if (f.previousWeatherSet.length) rec.pw = f.previousWeatherSet;
  if (f.bestCatchPath.length) rec.b = f.bestCatchPath;
  if (f.predators.length) rec.pr = f.predators;
  if (f.intuitionLength) rec.it = f.intuitionLength;
  if (f.bigFish) rec.big = 1;
  if (legendary.has(id)) rec.leg = 1;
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
  if (isSpear) addSpear(rec);
  else addTeamcraft(rec);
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
  rec.v = patchOf(id) ?? z.ex + 2; // 查不到版本時只知道資料片
  addTeamcraft(rec);
  useItem(id);
  fishList.push(rec);
  seenFish.add(id);
}

// 3) 沒有特殊條件的刺魚
for (const [id, sids] of spearSpotsOf) {
  if (seenFish.has(id)) continue;
  const rec = baseFish(id);
  rec.s = sids;
  rec.v = patchOf(id) ?? zones[spots[sids[0]].z].ex + 2;
  rec.gig = '?';
  addSpear(rec);
  useItem(id);
  fishList.push(rec);
  seenFish.add(id);
}

// 計入「專研釣魚筆記」成就的魚：釣魚筆記（含出海垂釣）＋刺魚筆記
const inLog = new Set([
  ...FishParameter.rows.filter((r) => r.f('IsInLog') === 'True').map((r) => int(r.f('Item'))),
  ...SpearfishingItem.rows.filter((r) => r.f('IsVisible') === 'True').map((r) => int(r.f('Item'))),
]);
for (const rec of fishList) if (inLog.has(rec.id)) rec.lg = 1;

// ---- 出海垂釣：航線、停靠點與航班表 ----
// 航班每 2 小時一班（整點登船），兩個碼頭（近海：利姆薩・羅敏薩；遠洋：黃金港）各一條航線。
// 航線表 IKDRouteTable 共 144 列，依序一列一班；第幾列＝(floor(UNIX 秒 / 7200) + OCEAN_OFFSET) % 144。
// 偏移量取自社群工具（proyebat 的 Ocean Fishing Time Calculator 與 FFXIV Ocean Fishing Stream Deck 外掛：
// 它們的航班順序等於本表從第 100 列開始，登船時間對應 floor(UNIX/7200) + 84），換算後為 40
const OCEAN_OFFSET = 40;
// 各航線可挑戰的出海垂釣成就（社群整理的固定對應，與遊戲中的任務設計相同）
const OCEAN_ROUTE_ACHIEVEMENTS = {
  1: ['八爪旅人'],
  3: ['龍馬驚神'],
  4: ['水母狂魔'],
  5: ['捕鯊人'],
  7: ['魟隆隆衝衝衝'],
  8: ['橫路不通'],
  10: ['氣魨四海'],
  11: ['氣魨四海', '魟隆隆衝衝衝'],
  13: ['四海大寶貝'],
  15: ['四海大寶貝', '大蝦可重新來過'],
  16: ['魷型中隊精英'],
  17: ['魷型中隊精英'],
};
const ocean = { offset: OCEAN_OFFSET, routes: {}, stops: {}, table: [], ach: {} };
{
  const achByName = new Map(Achievement.rows.filter((r) => r.f('Name')).map((r) => [r.f('Name'), r]));
  for (const r of IKDSpot.rows) {
    const id = int(r.key);
    const main = int(r.f('SpotMain'));
    if (!id || !spots[main]) continue;
    const sub = int(r.f('SpotSub'));
    ocean.stops[id] = { n: spots[main].n, m: main, s: spots[sub] ? sub : 0 };
  }
  for (const r of IKDRoute.rows) {
    const id = int(r.key);
    const name = r.f('Name');
    if (!id || !name) continue;
    // 每個停靠點：[IKDSpot ID, 時段]，時段 1 白天、2 日落、3 夜晚
    const s = [0, 1, 2].map((i) => [int(r.f(`Spot[${i}]`)), int(r.f(`Time[${i}]`))]);
    if (s.some(([sp]) => !ocean.stops[sp])) continue;
    const route = { n: name, s };
    const achs = (OCEAN_ROUTE_ACHIEVEMENTS[id] ?? []).map((n) => achByName.get(n)).filter(Boolean);
    if (achs.length) {
      route.a = achs.map((a) => int(a.key));
      for (const a of achs) ocean.ach[int(a.key)] = { n: a.f('Name'), i: int(a.f('Icon')), d: a.f('Description') };
    }
    ocean.routes[id] = route;
  }
  // 計入航線成就的魚（IKDFishParam → 出海垂釣獎勵 IKDContentBonus，名稱與成就相同，例如八爪旅人）
  const fishByIdLocal = new Map(fishList.map((f) => [f.id, f]));
  for (const r of IKDFishParam.rows) {
    const bonus = IKDContentBonus.get(r.f('IKDContentBonus'))?.f('Objective');
    const ach = bonus && achByName.get(bonus);
    const item = int(FishParameter.get(r.f('Fish'))?.f('Item'));
    const rec = fishByIdLocal.get(item);
    if (!ach || !rec) continue;
    rec.oa = int(ach.key);
    ocean.ach[int(ach.key)] ??= { n: ach.f('Name'), i: int(ach.f('Icon')), d: ach.f('Description') };
  }
  // 航班表：[近海航線, 遠洋航線]（不存在的航線記為 0）
  const rows = IKDRouteTable.rows.slice().sort((a, b) => int(a.key) - int(b.key));
  for (const r of rows) {
    const indigo = int(r.f('Route'));
    const ruby = int(r.raw?.[2] ?? 0);
    ocean.table.push([ocean.routes[indigo] ? indigo : 0, ruby]);
  }
}

// ---- 釣魚成就：每個系列的各階門檻與計入的魚 ----
// 累計型成就（Type 1）以計數器 Key 分系列；達成型成就（Type 2）由其他成就組成
const fishIdsWhere = (pred) => fishList.filter(pred).map((f) => f.id);
const bigFishOf = (exs) => fishIdsWhere((f) => f.big && exs.includes(zones[spots[f.s[0]].z].ex));
const SERIES = [
  { key: 202, fish: fishIdsWhere((f) => f.lg) }, // 專研釣魚筆記：釣魚筆記＋刺魚筆記
  { key: 267, fish: bigFishOf([0, 1, 2]) }, // 願者上鉤：新生、蒼天、紅蓮的釣場之王
  { key: 826, fish: bigFishOf([3]) }, // 淨界太公：漆黑
  { composite: 2834 }, // 太公仙路
  { key: 1000, fish: bigFishOf([4]) }, // 曉月太公：曉月
  { composite: 3379 }, // 太公封神
  { key: 1145, fish: bigFishOf([5]) }, // 黃金太公：黃金
];
const achievementOf = new Map(); // 成就 ID → 所屬系列
const achievements = [];
for (const def of SERIES) {
  if (def.key) {
    const rows = Achievement.rows
      .filter((r) => int(r.f('Type')) === 1 && int(r.f('Key')) === def.key && r.f('Name'))
      .sort((a, b) => int(a.f('Data[0]')) - int(b.f('Data[0]')));
    if (!rows.length) continue;
    const series = {
      n: rows[0].f('Name').replace(/\d+$/, ''),
      t: rows.map((r) => [r.f('Name'), int(r.f('Data[0]'))]),
      f: def.fish,
    };
    for (const r of rows) achievementOf.set(int(r.key), series);
    achievements.push(series);
  } else {
    // 達成型：組成的成就放在 Key 與 Data[0…]；計入的魚＝組成成就的魚的聯集
    const row = Achievement.get(def.composite);
    if (!row || !row.f('Name')) continue;
    const parts = [];
    for (const col of ['Key', ...Array.from({ length: 8 }, (_, i) => `Data[${i}]`)]) {
      const s = achievementOf.get(int(row.f(col)));
      if (s && !parts.includes(s)) parts.push(s);
    }
    if (!parts.length) continue;
    const fish = [...new Set(parts.flatMap((s) => s.f))];
    const series = { n: row.f('Name'), t: [[row.f('Name'), fish.length]], f: fish, c: parts.map((s) => s.n) };
    achievementOf.set(def.composite, series);
    achievements.push(series);
  }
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
// 宇宙探索的行星沒有釣場，但天氣預報比照魚糕一起列出
for (const t of TerritoryType.rows) {
  if (int(t.f('TerritoryIntendedUse')) !== COSMIC_USE || zones[t.key]) continue;
  const z = zone(t.key);
  if (!z?.w) delete zones[t.key];
}

const [tcSource, trackerSource, teamcraftSource] = await Promise.all([readSource(SRC), readSource(TRACKER), readSource(TEAMCRAFT)]);
const data = {
  meta: { tc: tcSource, tracker: trackerSource, teamcraft: teamcraftSource, builtAt: new Date().toISOString() },
  fish: fishList,
  spots,
  zones,
  weathers,
  items,
  achievements,
  ocean,
};

await mkdir(OUT, { recursive: true });
const json = JSON.stringify(data);
await writeFile(join(OUT, 'fishing.json'), json);
const textJson = JSON.stringify(texts);
await writeFile(join(OUT, 'fishing-text.json'), textJson);

const tracked = fishList.filter((f) => f.k).length;
const withMethod = fishList.filter((f) => f.b || f.gig).length;
const logCount = fishList.filter((f) => f.lg).length;
console.log(
  `fish ${fishList.length}（含條件 ${tracked}、有釣法 ${withMethod}、計入釣魚筆記 ${logCount}）· spots ${Object.keys(spots).length} · zones ${Object.keys(zones).length}` +
    ` · items ${Object.keys(items).length}\n→ fishing.json ${(json.length / 1024).toFixed(0)} KB · fishing-text.json ${(Buffer.byteLength(textJson) / 1024).toFixed(0)} KB`,
);
