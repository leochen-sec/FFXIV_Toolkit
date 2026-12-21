// 釣魚時段引擎檢查：node --experimental-strip-types scripts/test/fishing.check.ts
import { readFileSync } from 'node:fs';
import { ET_HOUR_MS, PERIOD_MS, etHours, weatherAt } from '../../src/features/fishing/eorzea.ts';
import { availability, averageDowntime, findWindows, fishStatus, isConditional } from '../../src/features/fishing/windows.ts';
import { VOYAGE_MS, routeTargets, voyagesAt } from '../../src/features/fishing/ocean.ts';
import type { Fish, FishingData } from '../../src/features/fishing/types.ts';
import { ALL_HOURS, condWindows, decodeConds, encodeConds, hoursText } from '../../src/features/fishing/weather.ts';

const data: FishingData = JSON.parse(readFileSync('public/data/fishing.json', 'utf8'));
let failures = 0;
const fail = (msg: string) => {
  failures++;
  if (failures < 15) console.error('FAIL', msg);
};
const ratesOf = (f: Fish) => data.zones[data.spots[f.s[0]].z]?.w;
const fishById = new Map(data.fish.map((f) => [f.id, f]));

// 1) 參考值：魚糕（fish.ffmomola.com）顯示的吞雷魚時間表（UTC+8）
{
  const f = fishById.get(7937)!;
  const from = Date.parse('2026-12-20T20:04:00+08:00');
  const got = findWindows(f, ratesOf(f), from, 10).map((w) => [w.start, w.end - w.start]);
  const expected = [
    ['2026-12-20T20:00:00', 481],
    ['2026-12-21T07:40:00', 481],
    ['2026-12-21T11:10:00', 481],
    ['2026-12-21T15:36:52', 787],
    ['2026-12-21T18:10:00', 481],
    ['2026-12-21T19:20:00', 481],
    ['2026-12-21T20:30:00', 481],
    ['2026-12-21T23:46:52', 787],
    ['2026-12-22T00:56:52', 787],
    ['2026-12-22T06:46:52', 787],
  ] as const;
  expected.forEach(([at, dur], i) => {
    const start = Date.parse(`${at}+08:00`);
    const g = got[i];
    // 魚糕的時間表取整到秒
    if (!g || Math.abs(g[0] - start) >= 1000 || Math.abs(g[1] / 1000 - dur) > 1)
      fail(`吞雷魚 #${i}: expected ${at} ${dur}s, got ${g ? new Date(g[0]).toISOString() + ' ' + g[1] / 1000 + 's' : 'none'}`);
  });
}

// 2) 不變量：每個時段內每一刻都符合條件，時段前後一刻不符合；時段依序且不重疊
const from = Date.parse('2026-12-20T00:00:00Z');
const okAt = (f: Fish, t: number) => {
  const rates = ratesOf(f);
  const h = etHours(t);
  if (f.t) {
    const [s, e] = f.t;
    const inTime = s < e ? h >= s && h < e : h >= s || h < e;
    if (!inTime) return false;
  }
  const p = Math.floor(t / PERIOD_MS) * PERIOD_MS;
  if (f.w && !f.w.includes(weatherAt(rates, p))) return false;
  if (f.pw && !f.pw.includes(weatherAt(rates, p - PERIOD_MS))) return false;
  return true;
};

let conditional = 0;
let never = 0;
const started = performance.now();
for (const f of data.fish) {
  if (!isConditional(f)) continue;
  conditional++;
  const ws = findWindows(f, ratesOf(f), from, 6);
  if (!ws.length) {
    never++;
    continue;
  }
  let prevEnd = -Infinity;
  for (const w of ws) {
    if (!(w.start < w.end)) fail(`${f.id} empty window`);
    if (w.start <= prevEnd) fail(`${f.id} overlapping / adjacent windows`);
    prevEnd = w.end;
    if (w.end <= from) fail(`${f.id} window already ended`);
    // 抽樣檢查：開始、中間、結束前一刻都符合；開始前一刻、結束那一刻不符合
    for (const t of [w.start, (w.start + w.end) / 2, w.end - 1]) if (!okAt(f, t)) fail(`${f.id} not ok inside window at ${new Date(t).toISOString()}`);
    if (okAt(f, w.start - 1)) fail(`${f.id} ok right before window ${new Date(w.start).toISOString()}`);
    if (okAt(f, w.end)) fail(`${f.id} ok at window end ${new Date(w.end).toISOString()}`);
    // 每個 ET 小時抽樣
    for (let t = w.start; t < w.end; t += ET_HOUR_MS / 2) if (!okAt(f, t)) fail(`${f.id} gap inside window`);
  }
  // 兩個時段之間不會漏掉可釣的時間（以半個 ET 小時抽樣）
  for (let i = 0; i + 1 < ws.length; i++) {
    for (let t = ws[i].end + 1; t < ws[i + 1].start; t += ET_HOUR_MS / 4) {
      if (okAt(f, t)) {
        fail(`${f.id} missed window between ${new Date(ws[i].end).toISOString()} and ${new Date(ws[i + 1].start).toISOString()}`);
        break;
      }
    }
  }
  // fishStatus 與 findWindows 一致
  const st = fishStatus(f, ratesOf(f), from);
  if (st.window?.start !== ws[0].start) fail(`${f.id} fishStatus mismatch`);
}
const elapsed = performance.now() - started;

// 3) 出現率：全天可釣的魚為 1，限時魚介於 0 與 1
for (const f of data.fish.slice(0, 200)) {
  const a = availability(f, ratesOf(f), from, 3);
  if (!(a.ratio >= 0 && a.ratio <= 1)) fail(`${f.id} availability ${a.ratio}`);
  if (!isConditional(f) && a.ratio !== 1) fail(`${f.id} unconditional availability`);
}

// 4) 資料完整性：釣場、地區、名稱都存在
for (const f of data.fish) {
  if (!data.items[f.id]) fail(`${f.id} missing name`);
  for (const s of f.s) if (!data.spots[s]) fail(`${f.id} spot ${s} missing`);
  for (const b of (f.b ?? []).flat()) if (!data.items[b]) fail(`${f.id} bait ${b} missing`);
  for (const [p] of f.pr ?? []) if (!fishById.has(p)) fail(`${f.id} predator ${p} not in fish list`);
  if ((f.w || f.pw) && !ratesOf(f)) fail(`${f.id} needs weather but zone has no weather rates`);
}
for (const [id, s] of Object.entries(data.spots)) if (!data.zones[s.z]) fail(`spot ${id} zone ${s.z} missing`);

// 5) 釣法資料：每種魚都有釣法；所有釣法的釣場、釣餌存在，代碼合法
for (const f of data.fish) {
  if (!f.b && !f.gig) fail(`${f.id} has no catch method`);
  for (const [spot, bait, tug, hook, snag, mg] of f.m ?? []) {
    if (!data.spots[spot]) fail(`${f.id} method spot ${spot} missing`);
    if (!data.items[bait]) fail(`${f.id} method bait ${bait} missing`);
    if (![0, 1, 2, 3].includes(tug) || !['', 'p', 'P'].includes(hook) || ![0, 1].includes(snag) || !(mg >= 0)) fail(`${f.id} bad method code`);
  }
  if (f.cv && !f.cv.every((v, i) => v > 0 && (i === 0 || v > f.cv![i - 1]))) fail(`${f.id} collectability not ascending`);
  if (f.cr && !data.items[f.cr[0]]) fail(`${f.id} scrip item missing`);
  for (const t of f.ot ?? []) if (![1, 2, 3].includes(t)) fail(`${f.id} bad ocean time ${t}`);
}
// 參考值：魚糕顯示的鰱魚（!、精準提鉤）、吞雷魚（獲得力 349）、奧闊水蛙收藏價值與報酬
{
  const f = fishById.get(4926);
  if (f?.tug !== 1 || f.h !== 'p') fail(`鰱魚 tug/hook ${f?.tug}/${f?.h}`);
  if (fishById.get(7937)?.mg !== 349) fail('吞雷魚 minimum gathering');
  const frog = fishById.get(43685);
  if (frog?.cv?.join() !== '70,117,166' || frog.cr?.join() !== '41785,30,37,60') fail('奧闊水蛙 collectable');
  if (fishById.get(29791)?.ot?.join() !== '2') fail('依拉絲莫龍 ocean time should be day');
}

// 7) 釣魚成就：各系列門檻遞增、最高一階可以達成；每個釣場都有魚；刺魚都知道魚影大小
{
  const series = data.achievements ?? [];
  if (series.length < 7) fail(`expected 7 achievement series, got ${series.length}`);
  for (const s of series) {
    if (!s.t.every(([, n], i) => i === 0 || n > s.t[i - 1][1])) fail(`${s.n} tiers not ascending`);
    if (s.t[s.t.length - 1][1] > s.f.length) fail(`${s.n} top tier ${s.t[s.t.length - 1][1]} > fish ${s.f.length}`);
    for (const id of s.f) if (!fishById.has(id)) fail(`${s.n} fish ${id} missing`);
  }
  // 參考值：與魚糕顯示的成就總數一致（願者上鉤 204、淨界太公 45、太公仙路 249、曉月太公 40、太公封神 289）
  const total = (name: string) => series.find((s) => s.n === name)?.f.length;
  const expected: [string, number][] = [['願者上鉤', 204], ['淨界太公', 45], ['太公仙路', 249], ['曉月太公', 40], ['太公封神', 289]];
  for (const [name, n] of expected) if (total(name) !== n) fail(`${name} total ${total(name)} != ${n}`);
  const logCount = data.fish.filter((f) => f.lg).length;
  if (total('專研釣魚筆記') !== logCount) fail('專研釣魚筆記 should count all log fish');
  for (const [id, s] of Object.entries(data.spots)) if (!s.f.length) fail(`spot ${id} has no fish`);
  for (const f of data.fish) if (f.gig === '?') fail(`${f.id} spearfish shadow size unknown`);
}

// 8) 出海垂釣：航班順序與社群工具相同；藍魚與成就目標與魚糕顯示的一致
{
  const o = data.ocean;
  if (!o || o.table.length !== 144) fail('ocean table should have 144 voyages');
  else {
    // proyebat 的 Ocean Fishing Time Calculator：第 c 個 2 小時時段的近海航線＝PATTERN[(c + 84) % 144]（前 24 筆）
    const PATTERN = [7, 10, 1, 4, 8, 11, 2, 5, 12, 3, 6, 7, 10, 1, 4, 8, 11, 2, 5, 9, 3, 6, 7, 10];
    const base = Math.floor(Date.parse('2026-12-20T00:00:00Z') / VOYAGE_MS);
    for (let c = base; c < base + 144; c++) {
      const i = (c + 84) % 144;
      if (i >= PATTERN.length) continue;
      const got = voyagesAt(data, c).find((v) => v.pier === 'indigo')?.route;
      if (got !== PATTERN[i]) fail(`voyage at chunk ${c}: route ${got} != ${PATTERN[i]}`);
    }
    const names = (ids: number[]) => ids.map((id) => data.items[id]?.n).sort().join('+');
    const achName = (ids: number[]) => ids.map((a) => o.ach[a]?.n).join('+');
    const expect: [number, string, string][] = [
      [2, '依拉絲莫龍+索蒂斯', ''],
      [9, '依拉絲莫龍+哈弗古法', ''],
      [8, '海洋蟾蜍', '橫路不通'],
      [7, '', '魟隆隆衝衝衝'],
      [14, '梅泉寶龜+琉璃龍', ''],
      [1, '', '八爪旅人'],
      [5, '珊瑚蝠鱝', '捕鯊人'],
    ];
    for (const [route, blue, ach] of expect) {
      const t = routeTargets(data, route);
      if (names(t.blue.map((b) => b.fish)) !== blue) fail(`route ${route} blue ${names(t.blue.map((b) => b.fish))} != ${blue}`);
      if (achName(t.ach) !== ach) fail(`route ${route} achievements ${achName(t.ach)} != ${ach}`);
    }
  }
}

// 6) 平均休眠時長＝相鄰時段間隔的平均
{
  const f = fishById.get(7937)!;
  const from = Date.parse('2026-12-20T20:04:00+08:00');
  const ws = findWindows(f, ratesOf(f), from, 12);
  let gap = 0;
  for (let i = 0; i + 1 < ws.length; i++) gap += ws[i + 1].start - ws[i].end;
  const avg = averageDowntime(f, ratesOf(f), from, 12);
  if (avg === undefined || Math.abs(avg - gap / (ws.length - 1)) > 1) fail('averageDowntime mismatch');
}

// 9) 天氣計算器：與魚糕地區計算器的結果相同；與魚的時段引擎一致；分享連結可還原
{
  const wid = (n: string) => Number(Object.entries(data.weathers).find(([, w]) => w.n === n)![0]);
  const from = Date.parse('2026-12-21T01:53:00+08:00');
  // 東拉諾西亞：碧空 → 小雨，不限時間（魚糕顯示的前 10 個時間窗口，UTC+8）
  const got = condWindows(data.zones[137].w, { p: [wid('碧空')], w: [wid('小雨')], h: ALL_HOURS }, from, 10);
  const expected = [
    '2026-12-21T05:43:20', '2026-12-21T11:10:00', '2026-12-21T23:36:40', '2026-12-22T02:43:20', '2026-12-22T08:10:00',
    '2026-12-23T05:33:20', '2026-12-23T07:06:40', '2026-12-23T11:00:00', '2026-12-23T18:23:20', '2026-12-24T21:13:20',
  ];
  expected.forEach((at, i) => {
    const g = got[i];
    if (!g || g.start !== Date.parse(`${at}+08:00`) || g.end - g.start !== PERIOD_MS)
      fail(`weather window #${i}: expected ${at}, got ${g ? new Date(g.start).toISOString() : 'none'}`);
  });
  // 有時間與天氣條件的魚：以小時遮罩表示的條件，算出的時段與魚的時段引擎相同
  let compared = 0;
  for (const f of data.fish) {
    if (compared >= 40 || !f.t || !(f.w || f.pw) || f.t.some((h) => !Number.isInteger(h))) continue;
    const rates = ratesOf(f);
    let mask = 0;
    const end = f.t[1] % 24;
    let h = f.t[0] % 24;
    do {
      mask |= 1 << h;
      h = (h + 1) % 24;
    } while (h !== end);
    const a = findWindows(f, rates, from, 5).map((w) => `${w.start}-${w.end}`).join();
    const b = condWindows(rates, { p: f.pw ?? [], w: f.w ?? [], h: mask }, from, 5).map((w) => `${w.start}-${w.end}`).join();
    if (a !== b) fail(`condWindows != findWindows for fish ${f.id}`);
    compared++;
  }
  if (compared < 20) fail(`only ${compared} fish compared`);
  if (hoursText(ALL_HOURS) !== '0:00 - 23:59') fail(`hoursText all: ${hoursText(ALL_HOURS)}`);
  if (hoursText((1 << 22) | (1 << 23) | 1 | 2) !== '22:00 - 1:59') fail(`hoursText wrap: ${hoursText((1 << 22) | (1 << 23) | 1 | 2)}`);
  const conds = [{ z: 137, p: [wid('碧空')], w: [wid('小雨')], h: ALL_HOURS }, { z: 134, p: [], w: [wid('晴朗')], h: 0xff00, i: 7937 }];
  if (JSON.stringify(decodeConds(encodeConds(conds), data)) !== JSON.stringify(conds)) fail('share round trip');
}

console.log(`conditional fish ${conditional}, no window within search range ${never}, ${elapsed.toFixed(0)} ms`);
if (failures) {
  console.error(`${failures} failure(s)`);
  process.exit(1);
}
console.log('fishing checks passed');
