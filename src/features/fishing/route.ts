// 釣魚工具的網址（hash）路由
export type FishView = 'clock' | 'log' | 'weather' | 'ocean';
/** 天氣計算器的分頁：地區天氣預報、地區計算器、條件列表 */
export type WeatherTab = 'forecast' | 'calc' | 'list';

export interface FishRoute {
  view: FishView;
  /** 圖鑑中選取的釣場 */
  spot?: number;
  /** 出海垂釣的航線 */
  route?: number;
  /** 開啟中的魚的詳細資料 */
  fish?: number;
  /** 天氣計算器的分頁 */
  tab?: WeatherTab;
  /** 分享的條件列表 */
  share?: string;
}

/**
 * #/fishing[/clock|log|weather][/魚的物品 ID]
 * #/fishing/log/spot/釣場 ID[/魚的物品 ID]（圖鑑選取釣場；舊網址 #/fishing/spot/… 也導向這裡）
 * #/fishing/ocean/route/航線 ID[/魚的物品 ID]（出海垂釣航線）
 * #/fishing/weather/calc、#/fishing/weather/list[/分享的條件]（天氣計算器的分頁）
 */
export function parseFishingHash(hash: string): FishRoute {
  const s = /^#\/fishing(?:\/log)?\/spot\/(\d+)(?:\/(\d+))?/.exec(hash);
  if (s) return { view: 'log', spot: Number(s[1]), fish: s[2] ? Number(s[2]) : undefined };
  const o = /^#\/fishing\/ocean\/route\/(\d+)(?:\/(\d+))?/.exec(hash);
  if (o) return { view: 'ocean', route: Number(o[1]), fish: o[2] ? Number(o[2]) : undefined };
  const w = /^#\/fishing\/weather\/(calc|list)(?:\/([\w.-]+))?/.exec(hash);
  if (w) return { view: 'weather', tab: w[1] as WeatherTab, share: w[2] || undefined };
  const m = /^#\/fishing(?:\/(clock|log|weather|ocean))?(?:\/(\d+))?/.exec(hash);
  return { view: (m?.[1] as FishView | undefined) ?? 'clock', fish: m?.[2] ? Number(m[2]) : undefined };
}

export function buildHash(r: FishRoute): string {
  const base =
    r.view === 'log' && r.spot !== undefined
      ? `#/fishing/log/spot/${r.spot}`
      : r.view === 'ocean' && r.route !== undefined
        ? `#/fishing/ocean/route/${r.route}`
        : r.view === 'weather' && r.tab && r.tab !== 'forecast'
          ? `#/fishing/weather/${r.tab}${r.share ? `/${r.share}` : ''}`
          : `#/fishing/${r.view}`;
  return r.fish ? `${base}/${r.fish}` : base;
}

/** 圖鑑中某個釣場的網址 */
export const spotHash = (spot: number) => buildHash({ view: 'log', spot });
