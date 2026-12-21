import { cleanConds, type ForecastMode, type WeatherCond } from './weather';

export const STORAGE_KEY = 'ff14tool.fishing';

/** 釣魚時鐘的顯示模式（比照魚糕）：列表、簡易列表、時間軸、卡片、簡易卡片 */
export type ClockMode = 'table' | 'simple' | 'timeline' | 'card' | 'mini';
const CLOCK_MODES: ClockMode[] = ['table', 'simple', 'timeline', 'card', 'mini'];
/** 圖鑑：釣魚筆記（含出海垂釣）或刺魚筆記 */
export type LogKind = 'fish' | 'spear';

export interface FishingState {
  v: 1;
  /** 已釣到的魚 */
  caught: number[];
  /** 釘選在時鐘最上方的魚 */
  pinned: number[];
  clock: {
    mode: ClockMode;
    /**
     * 篩選中被關掉的選項（預設全開，比照魚糕）：
     * v:版本、f:fish|ocean（魚類）、k:normal|big|legend|oceanRare|oceanLegend（種類）、
     * c:timed|always（限制條件）、s:done|todo（完成狀態）、m:rod|spear（捕獲方式）
     */
    off: string[];
  };
  log: {
    kind: LogKind;
  };
  weather: {
    /** 地區天氣預報的分類方式與選取的分組 */
    mode: ForecastMode;
    group: string;
    /** 條件列表 */
    conds: WeatherCond[];
  };
}

export const emptyState = (): FishingState => ({
  v: 1,
  caught: [],
  pinned: [],
  clock: { mode: 'table', off: [] },
  log: { kind: 'fish' },
  weather: { mode: 'region', group: '', conds: [] },
});

const numList = (x: unknown): number[] => (Array.isArray(x) ? x.filter((n): n is number => Number.isInteger(n)) : []);

/** 讀取存檔：欄位缺漏或型別不對時補預設值 */
export function migrateState(raw: unknown): FishingState {
  const base = emptyState();
  if (!raw || typeof raw !== 'object') return base;
  const r = raw as Partial<FishingState>;
  const clock = (r.clock ?? {}) as Partial<FishingState['clock']>;
  const log = (r.log ?? {}) as Partial<FishingState['log']>;
  const weather = (r.weather ?? {}) as Partial<FishingState['weather']>;
  return {
    v: 1,
    caught: numList(r.caught),
    pinned: numList(r.pinned),
    clock: {
      mode: CLOCK_MODES.includes(clock.mode as ClockMode) ? (clock.mode as ClockMode) : 'table',
      off: Array.isArray(clock.off) ? clock.off.filter((x): x is string => typeof x === 'string') : [],
    },
    log: {
      kind: log.kind === 'spear' ? 'spear' : 'fish',
    },
    weather: {
      mode: weather.mode === 'version' ? 'version' : 'region',
      group: typeof weather.group === 'string' ? weather.group : '',
      conds: cleanConds(weather.conds),
    },
  };
}

/** 切換清單中的一個值 */
export const toggleIn = (list: number[], id: number) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
