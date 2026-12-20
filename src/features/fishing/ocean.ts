// 出海垂釣：航班表與航線目標
import type { FishingData } from './types.ts';

/** 每 2 小時一班 */
export const VOYAGE_MS = 2 * 60 * 60 * 1000;
/** 整點開始登船，15 分鐘後出航 */
export const BOARDING_MS = 15 * 60 * 1000;

/** 航線的時段（1 白天、2 日落、3 夜晚） */
export const VOYAGE_TIME_LABEL: Record<number, string> = { 1: '白天', 2: '日落', 3: '夜晚' };
/** 航線時段 → 魚的出現時段代碼（ot：1 日落、2 白天、3 夜晚） */
export const VOYAGE_TIME_TO_OT: Record<number, number> = { 1: 2, 2: 1, 3: 3 };

export type Pier = 'indigo' | 'ruby';
export const PIER_LABEL: Record<Pier, string> = { indigo: '近海', ruby: '遠洋' };

export interface Voyage {
  /** 登船開始時間 */
  start: number;
  pier: Pier;
  route: number;
}

/** 某個 2 小時時段的兩班船 */
export function voyagesAt(data: FishingData, chunk: number): Voyage[] {
  const o = data.ocean;
  if (!o?.table.length) return [];
  const n = o.table.length;
  const [indigo, ruby] = o.table[(((chunk + o.offset) % n) + n) % n];
  const start = chunk * VOYAGE_MS;
  const out: Voyage[] = [];
  if (indigo && o.routes[indigo]) out.push({ start, pier: 'indigo', route: indigo });
  if (ruby && o.routes[ruby]) out.push({ start, pier: 'ruby', route: ruby });
  return out;
}

/** 從 from 起的航班（還在登船中的那一班也算），共 slots 個時段 */
export function voyagesFrom(data: FishingData, from: number, slots: number): Voyage[] {
  let chunk = Math.floor(from / VOYAGE_MS);
  if (from - chunk * VOYAGE_MS >= BOARDING_MS) chunk++;
  const out: Voyage[] = [];
  for (let i = 0; i < slots; i++) out.push(...voyagesAt(data, chunk + i));
  return out;
}

/** 某條航線接下來的出航時間 */
export function nextRouteTimes(data: FishingData, route: number, from: number, count: number, maxSlots = 24 * 12): number[] {
  const out: number[] = [];
  let chunk = Math.floor(from / VOYAGE_MS);
  if (from - chunk * VOYAGE_MS >= BOARDING_MS) chunk++;
  for (let i = 0; i < maxSlots && out.length < count; i++) {
    if (voyagesAt(data, chunk + i).some((v) => v.route === route)) out.push((chunk + i) * VOYAGE_MS);
  }
  return out;
}

export interface BlueFish {
  fish: number;
  /** 第幾個停靠點（0-2） */
  stop: number;
}

/** 這條航線可以釣到的藍魚（★★★★★ 且出現時段與停靠時段相符的幻海流魚）與可挑戰的成就 */
export function routeTargets(data: FishingData, routeId: number): { ach: number[]; blue: BlueFish[] } {
  const o = data.ocean;
  const route = o?.routes[routeId];
  if (!o || !route) return { ach: [], blue: [] };
  const fishById = new Map(data.fish.map((f) => [f.id, f]));
  const blue: BlueFish[] = [];
  route.s.forEach(([stopId, time], stop) => {
    const sub = o.stops[stopId]?.s;
    for (const id of (sub && data.spots[sub]?.f) || []) {
      const f = fishById.get(id);
      if (f?.os === 5 && f.ot?.includes(VOYAGE_TIME_TO_OT[time]) && !blue.some((b) => b.fish === id)) blue.push({ fish: id, stop });
    }
  });
  return { ach: route.a ?? [], blue };
}

/**
 * 出海垂釣的魚的「時段」：會經過牠的釣場（且停靠時段符合）的航班登船時間 [start, start + 15 分)。
 * 幻海流的魚要遇到幻海流才釣得到，這裡只看航線與時段
 */
export function oceanWindows(data: FishingData, fishId: number, ot: number[] | undefined, from: number, count: number, maxSlots = 12 * 7) {
  const o = data.ocean;
  const out: { start: number; end: number }[] = [];
  if (!o) return out;
  const stops = new Set(
    Object.entries(o.stops)
      .filter(([, s]) => data.spots[s.m]?.f.includes(fishId) || (s.s > 0 && data.spots[s.s]?.f.includes(fishId)))
      .map(([id]) => Number(id)),
  );
  if (!stops.size) return out;
  let chunk = Math.floor(from / VOYAGE_MS);
  if (from - chunk * VOYAGE_MS >= BOARDING_MS) chunk++;
  for (let i = 0; i < maxSlots && out.length < count; i++) {
    for (const v of voyagesAt(data, chunk + i)) {
      if (o.routes[v.route].s.some(([sid, t]) => stops.has(sid) && availableAt(ot, t))) {
        out.push({ start: v.start, end: v.start + BOARDING_MS });
        break;
      }
    }
  }
  return out;
}

/** 魚在這個時段會不會出現（沒有時段限制的魚都會） */
export const availableAt = (ot: number[] | undefined, voyageTime: number) => !ot?.length || ot.includes(VOYAGE_TIME_TO_OT[voyageTime]);
