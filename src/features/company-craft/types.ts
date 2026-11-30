// 由 scripts/build-company-craft.mjs 產生的資料格式

/** [物品 ID, 每組數量, 需要組數] */
export type SupplyTuple = [itemId: number, setQuantity: number, setsRequired: number];

export interface Phase {
  id: number;
  items: SupplyTuple[];
}

export interface Part {
  id: number;
  type: number;
  phases: Phase[];
}

export interface Project {
  id: number;
  item: number;
  /** CompanyCraftDraftCategory：0 乙太轉輪、1 飛空艇&潛水艇、2 房屋用具 */
  cat: number;
  type: number;
  /** 需要的設計圖（-1 表示無） */
  draft: number;
  order: number;
  parts: Part[];
}

export interface ItemInfo {
  /** 名稱 */
  n: string;
  /** 圖示 ID */
  i: number;
  /** ItemUICategory */
  c?: number;
  /** 水晶 */
  x?: 1;
  /** 可採集 */
  g?: 1;
  /** 可釣魚 / 刺魚 */
  f?: 1;
  /** NPC 商店售價（有此欄代表可向 NPC 購買） */
  p?: number;
  /** 不可交易 */
  u?: 1;
}

export interface Recipe {
  id: number;
  /** CraftType 0-7：木工、鍛造、甲冑、金工、皮革、裁縫、鍊金、烹調 */
  j: number;
  /** 製作等級 */
  l: number;
  /** 星級 */
  s: number;
  /** 每次產出數量 */
  y: number;
  /** 材料 [物品 ID, 數量] */
  m: [number, number][];
  /** 需要的秘笈 */
  b?: string;
  /** 專家配方 */
  x?: 1;
}

export interface Draft {
  name: string;
  items: [number, number][];
}

export interface CraftData {
  meta: { repo?: string; commit?: string; date?: string; builtAt: string };
  jobs: string[];
  categories: { id: number; name: string; types: number[] }[];
  types: Record<number, string>;
  drafts: Record<number, Draft>;
  projects: Project[];
  items: Record<number, ItemInfo>;
  recipes: Record<number, Recipe[]>;
  uiCategories: Record<number, string>;
}

// ---------- 使用者狀態 ----------

export interface PhaseState {
  /** 不計入計算 */
  off?: boolean;
  /** 各繳納品已完成的組數（與 phase.items 對應） */
  done?: number[];
}

export interface PlanEntry {
  uid: string;
  projectId: number;
  /** key: `${partIndex}.${phaseIndex}` */
  phases: Record<string, PhaseState>;
  collapsed?: boolean;
}

export interface ItemPref {
  /** 不自行製作，視為購買 / 取得 */
  buy?: boolean;
  /** 指定使用的配方 ID */
  recipe?: number;
}

export interface CraftState {
  plan: PlanEntry[];
  owned: Record<number, number>;
  prefs: Record<number, ItemPref>;
  /**
   * 勾選「已備齊／已製作」時記下當下的數量（`raw:ID` 為不足量、`craft:ID` 為製作次數）。
   * 之後需求超過這個數量就自動視為未勾選，避免舊的勾選讓新需求被略過。
   */
  checked: Record<string, number>;
}
