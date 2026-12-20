import { useEffect, useMemo, useState } from 'react';
import type { Fish, FishingData, Spot, Zone } from './types';

type LoadState = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; data: FishingData };

const url = (file: string) => `${import.meta.env.BASE_URL}data/${file}?v=${__BUILD_ID__}`;

export function useFishingData() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    fetch(url('fishing.json'))
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<FishingData>;
      })
      .then((data) => alive && setState({ status: 'ready', data }))
      .catch((e: Error) => alive && setState({ status: 'error', error: e.message }));
    return () => {
      alive = false;
    };
  }, [attempt]);

  return { state, retry: () => setAttempt((n) => n + 1) };
}

export interface FishText {
  /** 釣魚指南 */
  guide: string;
  /** 物品說明（水族箱、魚拓等） */
  desc: string;
}

/** 說明文字（較大，打開魚的詳細資料時才載入，載入一次後共用）；載入中為 undefined、失敗為 null */
let textPromise: Promise<Record<string, [string, string]>> | undefined;
export function useFishText(id: number | undefined): FishText | undefined | null {
  const [texts, setTexts] = useState<Record<string, [string, string]> | null | undefined>(undefined);
  useEffect(() => {
    if (id === undefined) return;
    let alive = true;
    textPromise ??= fetch(url('fishing-text.json')).then((r) => {
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return r.json();
    });
    textPromise.then(
      (t) => alive && setTexts(t),
      () => {
        textPromise = undefined; // 失敗時下次再試
        if (alive) setTexts(null);
      },
    );
    return () => {
      alive = false;
    };
  }, [id]);
  if (texts === null) return null;
  if (id === undefined || !texts) return undefined;
  const [guide = '', desc = ''] = texts[id] ?? [];
  return { guide, desc };
}

export interface FishIndex {
  fishById: Map<number, Fish>;
  /** 魚的主要釣場 */
  spotOf: (f: Fish) => Spot;
  zoneOf: (f: Fish) => Zone;
  /** 魚主要釣場所在地區的天氣機率 */
  ratesOf: (f: Fish) => [number, number][] | undefined;
  /** 搜尋用：魚名、釣場、地區、大區域 */
  searchText: Map<number, string>;
  /** 出海垂釣的魚 */
  isOcean: (f: Fish) => boolean;
  /** 地區 ID 依大區域分組排序：大區域依其最新資料片，區域內依資料片與 ID */
  zoneOrder: number[];
}

export function useFishIndex(data: FishingData | undefined): FishIndex | undefined {
  return useMemo(() => {
    if (!data) return undefined;
    const fishById = new Map(data.fish.map((f) => [f.id, f]));
    const spotOf = (f: Fish) => data.spots[f.s[0]];
    const zoneOf = (f: Fish) => data.zones[spotOf(f).z];
    const searchText = new Map<number, string>();
    for (const f of data.fish) {
      const parts = [data.items[f.id]?.n ?? ''];
      for (const sid of f.s) {
        const s = data.spots[sid];
        const z = data.zones[s.z];
        parts.push(s.n, z.n, z.r);
      }
      searchText.set(f.id, parts.join(' ').toLowerCase());
    }
    // 大區域依其 PlaceName ID 排序（與遊戲釣魚筆記相同，出海垂釣放最後）；
    // 沒有 ID 時退回以其中最新的資料片排序。區域內依資料片與 ID
    const zoneIds = Object.keys(data.zones).map(Number);
    const regionRank = new Map<string, [number, number]>();
    for (const id of zoneIds) {
      const z = data.zones[id];
      const key = z.o ? Number.MAX_SAFE_INTEGER : (z.ri ?? z.ex * 1000);
      const r = regionRank.get(z.r);
      regionRank.set(z.r, r ? [Math.min(r[0], key), Math.min(r[1], id)] : [key, id]);
    }
    const rank = (id: number) => regionRank.get(data.zones[id].r)!;
    const zoneOrder = zoneIds.sort((a, b) => {
      const [ra, rb] = [rank(a), rank(b)];
      return ra[0] - rb[0] || ra[1] - rb[1] || data.zones[a].ex - data.zones[b].ex || a - b;
    });
    return {
      zoneOrder,
      fishById,
      spotOf,
      zoneOf,
      ratesOf: (f) => zoneOf(f)?.w,
      searchText,
      isOcean: (f) => !!zoneOf(f)?.o,
    };
  }, [data]);
}
