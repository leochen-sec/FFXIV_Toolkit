// 釣魚工具的網址（hash）路由
export type FishView = 'clock' | 'log' | 'weather';

export interface FishRoute {
  view: FishView;
  /** 圖鑑中選取的釣場 */
  spot?: number;
  /** 開啟中的魚的詳細資料 */
  fish?: number;
}

/**
 * #/fishing[/clock|log|weather][/魚的物品 ID]
 * #/fishing/log/spot/釣場 ID[/魚的物品 ID]（圖鑑選取釣場；舊網址 #/fishing/spot/… 也導向這裡）
 */
export function parseFishingHash(hash: string): FishRoute {
  const s = /^#\/fishing(?:\/log)?\/spot\/(\d+)(?:\/(\d+))?/.exec(hash);
  if (s) return { view: 'log', spot: Number(s[1]), fish: s[2] ? Number(s[2]) : undefined };
  const m = /^#\/fishing(?:\/(clock|log|weather))?(?:\/(\d+))?/.exec(hash);
  return { view: (m?.[1] as FishView | undefined) ?? 'clock', fish: m?.[2] ? Number(m[2]) : undefined };
}

export function buildHash(r: FishRoute): string {
  const base = r.view === 'log' && r.spot !== undefined ? `#/fishing/log/spot/${r.spot}` : `#/fishing/${r.view}`;
  return r.fish ? `${base}/${r.fish}` : base;
}

/** 圖鑑中某個釣場的網址 */
export const spotHash = (spot: number) => buildHash({ view: 'log', spot });
