import { useCallback, useEffect, useRef, useState } from 'react';
import type { FishIndex } from './useFishingData';
import { averageDowntime, fishStatus, type FishStatus } from './windows';
import type { Fish } from './types';

/** 目前時間，每 interval 毫秒更新一次（對齊整秒，倒數才不會跳秒） */
export function useNow(interval = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    let timer: number;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      timer = window.setTimeout(tick, interval - (t % interval) + 5);
    };
    timer = window.setTimeout(tick, interval - (Date.now() % interval) + 5);
    // 從背景切回來時立刻更新（背景分頁的計時器會被瀏覽器延後）
    const onVisible = () => {
      if (document.visibilityState === 'visible') setNow(Date.now());
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [interval]);
  return now;
}

/** 平均休眠時長（快取一小時，變化很慢） */
const downtimeCache = new Map<number, { until: number; value: number | undefined }>();
export function downtimeOf(f: Fish, rates: [number, number][] | undefined, now: number): number | undefined {
  const hit = downtimeCache.get(f.id);
  if (hit && now < hit.until) return hit.value;
  const value = averageDowntime(f, rates, now);
  downtimeCache.set(f.id, { until: now + 3_600_000, value });
  return value;
}

/**
 * 魚目前的狀態（進行中／下一個時段）。結果快取到狀態改變的時間點，
 * 時鐘每秒重新整理時只需重算剛好開始或結束的魚。
 */
export function useStatusCache(index: FishIndex | undefined) {
  const cache = useRef(new Map<number, FishStatus & { validUntil: number }>());
  useEffect(() => cache.current.clear(), [index]);
  return useCallback(
    (f: Fish, now: number): FishStatus => {
      let st = cache.current.get(f.id);
      if (!st || now >= st.validUntil) {
        st = fishStatus(f, index?.ratesOf(f), now);
        cache.current.set(f.id, st);
      }
      return st;
    },
    [index],
  );
}
