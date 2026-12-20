// 釣魚工具的網址（hash）路由
export type FishView = 'clock' | 'log' | 'weather' | 'spot';

export interface FishRoute {
  view: FishView;
  /** 釣場 ID（view 為 spot 時） */
  spot?: number;
  /** 開啟中的魚的詳細資料 */
  fish?: number;
}

/** #/fishing[/clock|log|weather][/魚的物品 ID]、#/fishing/spot/釣場 ID[/魚的物品 ID] */
export function parseFishingHash(hash: string): FishRoute {
  const s = /^#\/fishing\/spot\/(\d+)(?:\/(\d+))?/.exec(hash);
  if (s) return { view: 'spot', spot: Number(s[1]), fish: s[2] ? Number(s[2]) : undefined };
  const m = /^#\/fishing(?:\/(clock|log|weather))?(?:\/(\d+))?/.exec(hash);
  return { view: (m?.[1] as FishView | undefined) ?? 'clock', fish: m?.[2] ? Number(m[2]) : undefined };
}

export function buildHash(r: FishRoute): string {
  const base = r.view === 'spot' ? `#/fishing/spot/${r.spot ?? 0}` : `#/fishing/${r.view}`;
  return r.fish ? `${base}/${r.fish}` : base;
}

export const spotHash = (spot: number) => buildHash({ view: 'spot', spot });
