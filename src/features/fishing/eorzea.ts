// 艾歐澤亞時間與天氣預報
// 1 艾歐澤亞小時 = 175 秒；天氣每 8 艾歐澤亞小時（23 分 20 秒）變換一次

export const ET_HOUR_MS = 175_000;
export const ET_DAY_MS = 24 * ET_HOUR_MS;
/** 一個天氣時段 */
export const PERIOD_MS = 8 * ET_HOUR_MS;

/** 現實時間 → 艾歐澤亞時間（一天中的小時，含小數） */
export function etHours(t: number): number {
  return (((t % ET_DAY_MS) + ET_DAY_MS) % ET_DAY_MS) / ET_HOUR_MS;
}

/** 艾歐澤亞時間 HH:MM */
export function formatEt(t: number): string {
  const totalMin = Math.floor(etHours(t) * 60);
  return `${String(Math.floor(totalMin / 60)).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`;
}

/** 艾歐澤亞日期（一年 12 個月、每月 32 天） */
export function etDate(t: number): { month: number; day: number } {
  const days = Math.floor(t / ET_DAY_MS);
  return { month: (Math.floor(days / 32) % 12) + 1, day: (days % 32) + 1 };
}

/** 這個時間所在天氣時段的開始時間 */
export function periodStart(t: number): number {
  return Math.floor(t / PERIOD_MS) * PERIOD_MS;
}

/** 天氣亂數（0-99），與遊戲相同的演算法 */
export function weatherTarget(t: number): number {
  const unix = Math.floor(t / 1000);
  const bell = Math.floor(unix / 175);
  const inc = (bell + 8 - (bell % 8)) % 24;
  const totalDays = Math.floor(unix / 4200) >>> 0;
  const base = totalDays * 100 + inc;
  const step1 = ((base << 11) ^ base) >>> 0;
  const step2 = ((step1 >>> 8) ^ step1) >>> 0;
  return step2 % 100;
}

/** 依天氣機率表算出時間 t 的天氣 ID；沒有天氣表回傳 0 */
export function weatherAt(rates: [number, number][] | undefined, t: number): number {
  if (!rates?.length) return 0;
  const target = weatherTarget(t);
  for (const [w, upper] of rates) if (target < upper) return w;
  return rates[rates.length - 1][0];
}
