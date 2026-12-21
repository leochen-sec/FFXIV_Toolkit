// 天氣計算器（比照魚糕）：地區分組、條件時段計算、條件列表的分享連結
import { ET_HOUR_MS, PERIOD_MS, etHours, periodStart, weatherAt } from './eorzea.ts';
import { EXPANSIONS } from './format.ts';
import type { FishingData } from './types.ts';

/** 條件列表中的一個條件 */
export interface WeatherCond {
  /** 地區（TerritoryType ID） */
  z: number;
  /** 前置天氣（空 = 不限） */
  p: number[];
  /** 目標天氣（空 = 不限） */
  w: number[];
  /** 艾歐澤亞時間的小時遮罩（第 n 位元 = n 點） */
  h: number;
  /** 標記圖示（物品 ID） */
  i?: number;
  /** 暫時不顯示這個條件的時段 */
  off?: boolean;
}

export const ALL_HOURS = 0xffffff;
export const hasHour = (mask: number, h: number) => ((mask >>> h) & 1) === 1;

/** 小時遮罩 → 「0:00 - 3:59、8:00 - 11:59」；全選回傳 0:00 - 23:59 */
export function hoursText(mask: number): string {
  const ranges: [number, number][] = [];
  for (let h = 0; h < 24; h++) {
    if (!hasHour(mask, h)) continue;
    const last = ranges[ranges.length - 1];
    if (last && last[1] === h) last[1] = h + 1;
    else ranges.push([h, h + 1]);
  }
  // 跨午夜的時段（例如 22–2）合併成一段
  if (ranges.length > 1 && ranges[0][0] === 0 && ranges[ranges.length - 1][1] === 24) {
    const tail = ranges.pop()!;
    ranges[0] = [tail[0], ranges[0][1] + 24];
  }
  return ranges.map(([a, b]) => `${a % 24}:00 - ${(b - 1) % 24}:59`).join('、');
}

/* ---------- 地區分組（地區天氣預報） ---------- */
export type ForecastMode = 'region' | 'version';

export interface ZoneGroup {
  label: string;
  regions: { name: string; zones: number[] }[];
}

/** 依地區分類（比照魚糕的分組；沒列到的大區域歸入「其他」） */
const REGION_GROUPS: { label: string; regions: string[] }[] = [
  { label: '拉諾西亞', regions: ['拉諾西亞'] },
  { label: '黑衣森林', regions: ['黑衣森林'] },
  { label: '薩納蘭', regions: ['薩納蘭'] },
  { label: '伊修加爾德周邊', regions: ['庫爾札斯', '阿巴拉提亞', '德拉瓦尼亞'] },
  { label: '基拉巴尼亞', regions: ['基拉巴尼亞'] },
  { label: '東方地域', regions: ['奧薩德', '遠東之國'] },
  { label: '伊爾薩巴德大陸', regions: ['伊爾薩巴德'] },
  { label: '北洋地域', regions: ['北洋地域'] },
  { label: '圖拉爾大陸', regions: ['尤卡圖拉爾', '薩卡圖拉爾'] },
  { label: '諾弗蘭特', regions: ['諾弗蘭特'] },
];
const OTHER = '其他';
/** 依版本分類時，2.x 的三大區域各自一組，其餘 2.x 地區歸入「新生艾奧傑亞」 */
const ARR_SPLIT = ['拉諾西亞', '黑衣森林', '薩納蘭'];

/** 有天氣的地區（不含出海垂釣），依大區域與 ID 排序 */
export function weatherZoneIds(data: FishingData, zoneOrder: number[]): number[] {
  const list = zoneOrder.filter((id) => data.zones[id].w?.length && !data.zones[id].o);
  const rank = new Map<string, number>();
  for (const id of list) if (!rank.has(data.zones[id].r)) rank.set(data.zones[id].r, rank.size);
  return list.sort((a, b) => rank.get(data.zones[a].r)! - rank.get(data.zones[b].r)! || a - b);
}

function groupBy(data: FishingData, ids: number[], label: string): ZoneGroup {
  const regions: ZoneGroup['regions'] = [];
  for (const id of ids) {
    const name = data.zones[id].r;
    const last = regions[regions.length - 1];
    if (last?.name === name) last.zones.push(id);
    else regions.push({ name, zones: [id] });
  }
  return { label, regions };
}

export function forecastGroups(data: FishingData, ids: number[], mode: ForecastMode): ZoneGroup[] {
  if (mode === 'region') {
    const known = new Set(REGION_GROUPS.flatMap((g) => g.regions));
    const groups = REGION_GROUPS.map((g) => groupBy(data, ids.filter((id) => g.regions.includes(data.zones[id].r)), g.label));
    groups.push(groupBy(data, ids.filter((id) => !known.has(data.zones[id].r)), OTHER));
    return groups.filter((g) => g.regions.length);
  }
  const groups = ARR_SPLIT.map((r) => groupBy(data, ids.filter((id) => data.zones[id].ex === 0 && data.zones[id].r === r), r));
  EXPANSIONS.forEach((e, ex) => {
    const list = ids.filter((id) => data.zones[id].ex === ex && (ex > 0 || !ARR_SPLIT.includes(data.zones[id].r)));
    groups.push(groupBy(data, list, e.name));
  });
  return groups.filter((g) => g.regions.length);
}

/** 地區計算器的「區域」下拉選單：遊戲的大區域 */
export function regionList(data: FishingData, ids: number[]): { name: string; zones: number[] }[] {
  return groupBy(data, ids, '').regions;
}

/* ---------- 條件時段 ---------- */
export interface CondWindow {
  start: number;
  end: number;
  /** 開始時的前置天氣與天氣 */
  prev: number;
  wx: number;
  /** 條件列表中的條件序號 */
  cond?: number;
}

/** 搜尋上限（約 160 天） */
const MAX_PERIODS = 10_000;
/** 從幾個時段前開始找，讓進行中的時段能算出真正的開始時間 */
const LOOKBACK = 12;

/** 條件是否有任何限制（全部不限時，每個時段都符合） */
export const isBlank = (c: Pick<WeatherCond, 'p' | 'w' | 'h'>) => !c.p.length && !c.w.length && (c.h & ALL_HOURS) === ALL_HOURS;

/**
 * 符合條件的時段：天氣每 8 艾歐澤亞小時換一次，每個時段內再依小時遮罩切開，
 * 相鄰的時段合併。回傳 from 之後（含進行中）的前 count 個。
 */
export function condWindows(rates: [number, number][] | undefined, c: Pick<WeatherCond, 'p' | 'w' | 'h'>, from: number, count: number): CondWindow[] {
  const out: CondWindow[] = [];
  if (!rates?.length || !(c.h & ALL_HOURS) || isBlank(c)) return out;
  let cur: CondWindow | undefined;
  const close = () => {
    if (cur && cur.end > from) out.push(cur);
    cur = undefined;
  };
  let p = periodStart(from) - LOOKBACK * PERIOD_MS;
  let prevWx = weatherAt(rates, p - PERIOD_MS);
  for (let i = 0; i < MAX_PERIODS && out.length < count; i++, p += PERIOD_MS) {
    const wx = weatherAt(rates, p);
    const ok = (!c.p.length || c.p.includes(prevWx)) && (!c.w.length || c.w.includes(wx));
    if (!ok) close();
    else {
      const h0 = Math.round(etHours(p));
      for (let k = 0; k < 8; k++) {
        const s = p + k * ET_HOUR_MS;
        if (!hasHour(c.h, (h0 + k) % 24)) {
          close();
          continue;
        }
        if (cur) cur.end = s + ET_HOUR_MS;
        else cur = { start: s, end: s + ET_HOUR_MS, prev: prevWx, wx };
      }
    }
    prevWx = wx;
  }
  if (out.length < count) close();
  return out.slice(0, count);
}

/* ---------- 分享連結 ---------- */
// 格式：條件以 _ 分隔；每個條件為「地區.前置天氣.目標天氣.小時遮罩(16 進位)[.圖示]」，天氣以 - 分隔
export function encodeConds(list: WeatherCond[]): string {
  return list.map((c) => [c.z, c.p.join('-'), c.w.join('-'), c.h.toString(16), ...(c.i ? [c.i] : [])].join('.')).join('_');
}

export function decodeConds(s: string, data: FishingData): WeatherCond[] {
  const nums = (x: string | undefined) => (x ? x.split('-').map(Number).filter((n) => Number.isInteger(n) && n > 0) : []);
  const out: WeatherCond[] = [];
  for (const part of s.split('_')) {
    const [z, p, w, h, i] = part.split('.');
    const zone = data.zones[Number(z)];
    if (!zone?.w) continue;
    const possible = new Set(zone.w.map(([x]) => x));
    const mask = Number.parseInt(h ?? '', 16);
    const cond: WeatherCond = {
      z: Number(z),
      p: nums(p).filter((x) => possible.has(x)),
      w: nums(w).filter((x) => possible.has(x)),
      h: Number.isFinite(mask) && mask > 0 ? mask & ALL_HOURS : ALL_HOURS,
    };
    if (i && data.items[Number(i)]) cond.i = Number(i);
    out.push(cond);
  }
  return out.slice(0, 50);
}

/** 讀取存檔中的條件列表 */
export function cleanConds(x: unknown): WeatherCond[] {
  if (!Array.isArray(x)) return [];
  const ints = (v: unknown) => (Array.isArray(v) ? v.filter((n): n is number => Number.isInteger(n)) : []);
  return x
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object' && Number.isInteger((c as WeatherCond).z))
    .map((c) => {
      const cond: WeatherCond = {
        z: c.z as number,
        p: ints(c.p),
        w: ints(c.w),
        h: Number.isInteger(c.h) && (c.h as number) > 0 ? (c.h as number) & ALL_HOURS : ALL_HOURS,
      };
      if (Number.isInteger(c.i)) cond.i = c.i as number;
      if (c.off === true) cond.off = true;
      return cond;
    });
}
