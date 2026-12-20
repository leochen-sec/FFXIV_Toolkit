// 計算魚的出現時段（時間 × 天氣 × 前一時段天氣）
import { ET_HOUR_MS, PERIOD_MS, etHours, weatherTarget } from './eorzea.ts'; // 帶副檔名：測試用 node 直接執行
import type { Fish } from './types';

export interface Window {
  start: number;
  end: number;
}

/** 有時間或天氣限制（需要等時段） */
export const isConditional = (f: Fish) => !!(f.t || f.w || f.pw);

/** 預設最多往後找約 130 天（8000 個天氣時段） */
const MAX_PERIODS = 8000;

// 天氣亂數只跟時段有關、跟地區無關，所有魚共用快取
const targetCache = new Map<number, number>();
function cachedTarget(p: number): number {
  let v = targetCache.get(p);
  if (v === undefined) {
    if (targetCache.size > 100_000) targetCache.clear();
    v = weatherTarget(p);
    targetCache.set(p, v);
  }
  return v;
}

function weatherOf(rates: [number, number][], p: number): number {
  const target = cachedTarget(p);
  for (const [w, upper] of rates) if (target < upper) return w;
  return rates[rates.length - 1][0];
}

/** 魚的時間限制換成一天內的區間（小時，由小到大） */
function hourRanges(t: [number, number] | undefined): [number, number][] {
  if (!t) return [[0, 24]];
  const [s, e] = t;
  if (s < e) return [[s, e]];
  if (s === e) return [[0, 24]];
  return [
    [0, e],
    [s, 24],
  ];
}

/** 單一天氣時段內可釣的區間（現實時間） */
function periodSegments(f: Fish, rates: [number, number][] | undefined, ranges: [number, number][], p: number): [number, number][] {
  if (f.w || f.pw) {
    if (!rates?.length) return [];
    if (f.w && !f.w.includes(weatherOf(rates, p))) return [];
    if (f.pw && !f.pw.includes(weatherOf(rates, p - PERIOD_MS))) return [];
  }
  const h0 = Math.round(etHours(p)); // 0、8、16
  const segs: [number, number][] = [];
  for (const [s, e] of ranges) {
    const a = Math.max(s, h0);
    const b = Math.min(e, h0 + 8);
    // 小數小時（例：3.333…）換算後不是整數毫秒，無條件進位，讓 [start, end) 落在條件範圍內
    if (a < b) segs.push([p + Math.ceil((a - h0) * ET_HOUR_MS), p + Math.ceil((b - h0) * ET_HOUR_MS)]);
  }
  return segs;
}

/**
 * 從 from 起找接下來的出現時段（包含正在進行中的時段，start 會是它真正的開始時間）。
 * 沒有任何限制的魚回傳空陣列，用 isConditional 判斷。
 */
export function findWindows(
  f: Fish,
  rates: [number, number][] | undefined,
  from: number,
  count: number,
  maxPeriods = MAX_PERIODS,
): Window[] {
  if (!isConditional(f) || count <= 0) return [];
  const ranges = hourRanges(f.t);
  const out: Window[] = [];
  const isOpenAt = (t: number) => {
    const p = Math.floor(t / PERIOD_MS) * PERIOD_MS;
    return periodSegments(f, rates, ranges, p).some(([a, b]) => a <= t && t < b);
  };

  // 從前一個艾歐澤亞日開始掃描；若起點仍在出現時段內，繼續往前找真正的開始
  let p = Math.floor(from / PERIOD_MS) * PERIOD_MS - 3 * PERIOD_MS;
  for (let i = 0; i < 60 && isOpenAt(p - 1); i++) p -= PERIOD_MS;

  let cur: Window | null = null;
  const finalize = () => {
    if (cur && cur.end > from) out.push(cur);
    cur = null;
    return out.length >= count;
  };
  const end = p + (maxPeriods + 6) * PERIOD_MS;
  for (; p < end; p += PERIOD_MS) {
    if (cur && cur.end < p && finalize()) return out;
    for (const [a, b] of periodSegments(f, rates, ranges, p)) {
      if (cur && cur.end === a) cur.end = b;
      else {
        if (cur && finalize()) return out;
        cur = { start: a, end: b };
      }
    }
  }
  finalize();
  return out;
}

export interface FishStatus {
  /** 現在可以釣 */
  open: boolean;
  /** 進行中或下一個時段 */
  window?: Window;
  /** 進行中時段之後的下一個時段 */
  next?: Window;
}

/** 魚目前的狀態；結果在 validUntil 之前都不會變 */
export function fishStatus(f: Fish, rates: [number, number][] | undefined, now: number): FishStatus & { validUntil: number } {
  const [w1, w2] = findWindows(f, rates, now, 2);
  if (!w1) return { open: false, validUntil: now + 60 * 60_000 };
  const open = w1.start <= now;
  return { open, window: w1, next: open ? w2 : undefined, validUntil: open ? w1.end : w1.start };
}

/** 平均休眠時長：接下來 count 個出現時段之間的平均間隔（毫秒）；沒有限制或時段不足時為 undefined */
export function averageDowntime(f: Fish, rates: [number, number][] | undefined, from: number, count = 12): number | undefined {
  const ws = findWindows(f, rates, from, count);
  if (ws.length < 2) return undefined;
  let total = 0;
  for (let i = 0; i + 1 < ws.length; i++) total += ws[i + 1].start - ws[i].end;
  return total / (ws.length - 1);
}

/** 從 from 起 days 天內，可釣時間占比與出現次數 */
export function availability(f: Fish, rates: [number, number][] | undefined, from: number, days: number) {
  if (!isConditional(f)) return { ratio: 1, count: Infinity };
  const until = from + days * 86_400_000;
  const periods = Math.ceil((until - from) / PERIOD_MS) + 6;
  const list = findWindows(f, rates, from, 100_000, periods).filter((w) => w.start < until);
  let total = 0;
  for (const w of list) total += Math.min(w.end, until) - Math.max(w.start, from);
  return { ratio: total / (until - from), count: list.length };
}
