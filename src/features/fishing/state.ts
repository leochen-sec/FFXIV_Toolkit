export const STORAGE_KEY = 'ff14tool.fishing';

export type ClockScope = 'timed' | 'big' | 'col';
export type LogKind = 'fish' | 'spear' | 'ocean';

export interface FishingState {
  v: 1;
  /** 已釣到的魚 */
  caught: number[];
  /** 釘選在時鐘最上方的魚 */
  pinned: number[];
  clock: {
    scope: ClockScope;
    /** 只看這些資料片（空陣列 = 全部） */
    exps: number[];
    hideCaught: boolean;
  };
  log: {
    kind: LogKind;
    hideCaught: boolean;
  };
  /** 天氣預報釘選的地區 */
  weatherZones: number[];
}

export const emptyState = (): FishingState => ({
  v: 1,
  caught: [],
  pinned: [],
  clock: { scope: 'timed', exps: [], hideCaught: false },
  log: { kind: 'fish', hideCaught: false },
  weatherZones: [],
});

const numList = (x: unknown): number[] => (Array.isArray(x) ? x.filter((n): n is number => Number.isInteger(n)) : []);

/** 讀取存檔：欄位缺漏或型別不對時補預設值 */
export function migrateState(raw: unknown): FishingState {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<FishingState>;
  const clock = (r.clock ?? {}) as Partial<FishingState['clock']>;
  const log = (r.log ?? {}) as Partial<FishingState['log']>;
  return {
    v: 1,
    caught: numList(r.caught),
    pinned: numList(r.pinned),
    clock: {
      scope: clock.scope === 'big' || clock.scope === 'col' ? clock.scope : 'timed',
      exps: numList(clock.exps),
      hideCaught: clock.hideCaught === true,
    },
    log: {
      kind: log.kind === 'spear' || log.kind === 'ocean' ? log.kind : 'fish',
      hideCaught: log.hideCaught === true,
    },
    weatherZones: numList(r.weatherZones),
  };
}

/** 切換清單中的一個值 */
export const toggleIn = (list: number[], id: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
