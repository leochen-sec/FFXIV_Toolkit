/** public/data/fishing.json（scripts/build-fishing.mjs 產生） */
export interface FishingData {
  meta: { tc: SourceInfo; tracker: SourceInfo; teamcraft?: SourceInfo; builtAt: string };
  fish: Fish[];
  /** 釣場；刺魚釣場的 ID 從 100000 起 */
  spots: Record<string, Spot>;
  /** 地區（TerritoryType） */
  zones: Record<string, Zone>;
  weathers: Record<string, Named>;
  /** 魚、釣餌、傳承錄的名稱與圖示 */
  items: Record<string, Named>;
  /** 釣魚成就系列（專研釣魚筆記、願者上鉤…） */
  achievements?: AchievementSeries[];
  /** 出海垂釣 */
  ocean?: OceanData;
}

export interface OceanData {
  /** 航班表第幾列＝(floor(UNIX 秒 / 7200) + offset) % table.length */
  offset: number;
  routes: Record<string, OceanRoute>;
  stops: Record<string, OceanStop>;
  /** 每一班：[近海航線, 遠洋航線]（0＝沒有） */
  table: [number, number][];
  /** 出海垂釣成就：名稱、圖示、說明 */
  ach: Record<string, { n: string; i: number; d: string }>;
}

export interface OceanRoute {
  n: string;
  /** 三個停靠點：[停靠點 ID, 時段]，時段 1 白天、2 日落、3 夜晚 */
  s: [number, number][];
  /** 可挑戰的成就 */
  a?: number[];
}

export interface OceanStop {
  /** 釣場名稱 */
  n: string;
  /** 一般釣場 */
  m: number;
  /** 幻海流釣場（0＝沒有） */
  s: number;
}

export interface AchievementSeries {
  /** 系列名稱 */
  n: string;
  /** 各階：[成就名稱, 需要的魚種數] */
  t: [string, number][];
  /** 計入的魚 */
  f: number[];
  /** 達成型成就：由哪些系列組成 */
  c?: string[];
}

export interface SourceInfo {
  repo?: string;
  commit?: string;
  date?: string;
}

export interface Named {
  n: string;
  i: number;
}

export type Tug = 1 | 2 | 3;

/** 一種已知的釣法：[釣場, 釣餌（可能是以小釣大的魚）, 竿型（0 = 未知）, 提鉤（'' = 未知）, 需要釣組, 最低獲得力] */
export type Method = [spot: number, bait: number, tug: 0 | Tug, hook: '' | 'p' | 'P', snag: 0 | 1, minGathering: number];

export interface Fish {
  /** 物品 ID */
  id: number;
  /** 出現的釣場，第一個是主要釣場 */
  s: number[];
  /** 實裝版本（只有資料片時為整數） */
  v: number;
  /** 採集等級與星數 */
  lv?: [number, number];
  /** 艾歐澤亞時間 [開始, 結束)（小時，可跨午夜）；沒有表示全天 */
  t?: [number, number];
  /** 需要的天氣 */
  w?: number[];
  /** 需要的前一時段天氣 */
  pw?: number[];
  /** 推薦釣法：第一個是釣餌，之後是以小釣大用的魚；陣列表示這一步有多種選擇 */
  b?: (number | number[])[];
  /** 漁師之識：需要先釣到的魚與數量 */
  pr?: [number, number][];
  /** 漁師之識持續秒數 */
  it?: number;
  /** 魚王／傳說魚 */
  big?: 1;
  /** 魚皇（傳說魚） */
  leg?: 1;
  /** 可用魚眼無視時間條件 */
  eye?: 1;
  /** 需要釣組 */
  snag?: 1;
  /** 收藏品 */
  col?: 1;
  /** 提鉤：p 精準、P 強力 */
  h?: 'p' | 'P';
  /** 竿型：1 輕(!)、2 中(!!)、3 重(!!!) */
  tug?: Tug;
  /** 刺魚魚影大小 */
  gig?: 's' | 'n' | 'l' | '?';
  /** 刺魚速度：0 非常慢 … 5 非常快 */
  spd?: number;
  /** 計入釣魚筆記／刺魚筆記（成就計數） */
  lg?: 1;
  /** 出海垂釣星數（★★★★★＝藍魚等傳說魚） */
  os?: number;
  /** 計入的出海垂釣成就 */
  oa?: number;
  /** 誘餌：a 雄心之餌、m 謙遜之餌 */
  lure?: 'a' | 'm';
  /** 需要的傳承錄（物品 ID） */
  fk?: number;
  /** 所有已知的釣法（Teamcraft），主要釣場的排在前面 */
  m?: Method[];
  /** 主要釣場的最低獲得力 */
  mg?: number;
  /** 攻略影片網址 */
  vid?: string;
  /** 出海垂釣的出現時段：1 日落、2 白天、3 夜晚（沒有表示不限） */
  ot?: number[];
  /** 收藏價值門檻：低、中（、高） */
  cv?: number[];
  /** 收藏品報酬：[票券物品 ID, 低, 中, 高] */
  cr?: [number, number, number, number];
  /** 有 Fish Tracker 的條件資料 */
  k?: 1;
}

export interface Spot {
  n: string;
  /** 地區 ID */
  z: number;
  lv: number;
  /** 這個釣場的魚 */
  f: number[];
  /** 地圖座標 */
  x?: number;
  y?: number;
  /** 刺魚釣場 */
  sp?: 1;
  /** 遊戲筆記中的排列順序 */
  o?: number;
  /** 釣場範圍（遊戲資料的 Radius） */
  r?: number;
  /** 最近的以太之光：[地區 ae 的索引, 平面直線距離（公尺）] */
  a?: [number, number];
}

export interface Zone {
  n: string;
  /** 大區域名稱（拉諾西亞…）；出海垂釣固定為「出海垂釣」 */
  r: string;
  /** 資料片：0 = 2.x … 5 = 7.x */
  ex: number;
  /** 大區域的 PlaceName ID（排序用） */
  ri?: number;
  /** 出海垂釣 */
  o?: 1;
  /** 地圖 ID（例：s1t1/01） */
  m?: string;
  /** 地圖縮放 */
  sf?: number;
  /** 天氣機率 [天氣 ID, 累計上限]，依序比對 */
  w?: [number, number][];
  /** 地圖上的以太之光：[名稱, X, Y]（地圖座標） */
  ae?: [string, number, number][];
}
