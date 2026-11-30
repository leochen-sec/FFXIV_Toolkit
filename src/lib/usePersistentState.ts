import { useCallback, useEffect, useRef, useState } from 'react';

const SAVE_DELAY = 150;

/**
 * 狀態存到 localStorage；讀寫失敗（隱私模式等）時退回記憶體狀態。
 * - 連續變更會合併成一次寫入，但元件卸載或頁面隱藏／關閉時會立刻補寫，不會遺失最後一次變更
 * - 其他分頁改了同一個 key 時會同步過來，避免兩個分頁互相覆蓋
 */
export function usePersistentState<T>(key: string, initial: () => T, migrate?: (raw: unknown) => T) {
  const parse = useCallback(
    (raw: string | null): T => {
      if (raw != null) {
        try {
          const parsed = JSON.parse(raw);
          return migrate ? migrate(parsed) : (parsed as T);
        } catch {
          /* ignore */
        }
      }
      return initial();
    },
    // initial / migrate 可能是每次 render 新建的箭頭函式；它們的行為只隨 key 改變，所以只依賴 key
    [key],
  );

  const [state, setState] = useState<T>(() => {
    try {
      return parse(localStorage.getItem(key));
    } catch {
      return initial();
    }
  });

  const latest = useRef(state);
  latest.current = state;
  /** 有尚未寫入的變更 */
  const dirty = useRef(false);
  /** 這次的 state 來自其他分頁，不用再寫回去 */
  const fromOtherTab = useRef(false);

  const flush = useCallback(() => {
    if (!dirty.current) return;
    dirty.current = false;
    try {
      localStorage.setItem(key, JSON.stringify(latest.current));
    } catch {
      /* ignore */
    }
  }, [key]);

  // 變更後延遲寫入（合併連續操作）
  useEffect(() => {
    if (fromOtherTab.current) {
      fromOtherTab.current = false;
      return;
    }
    dirty.current = true;
    const timer = window.setTimeout(flush, SAVE_DELAY);
    return () => window.clearTimeout(timer);
  }, [state, flush]);

  // 頁面隱藏（切換分頁、關閉、行動裝置切到背景）與元件卸載時立刻補寫
  useEffect(() => {
    const onHide = () => flush();
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', onHide);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', onHide);
      document.removeEventListener('visibilitychange', onVisibility);
      flush();
    };
  }, [flush]);

  // 其他分頁寫入同一個 key 時同步過來
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.storageArea !== localStorage || e.key !== key) return;
      dirty.current = false;
      fromOtherTab.current = true;
      setState(parse(e.newValue));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key, parse]);

  return [state, setState] as const;
}

export function useMediaQuery(query: string) {
  const [match, setMatch] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    on();
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}
