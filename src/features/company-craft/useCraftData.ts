import { useEffect, useMemo, useState } from 'react';
import type { CraftData, Project } from './types';

type LoadState = { status: 'loading' } | { status: 'error'; error: string } | { status: 'ready'; data: CraftData };

export function useCraftData() {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading' });
    fetch(`${import.meta.env.BASE_URL}data/company-craft.json?v=${__BUILD_ID__}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json() as Promise<CraftData>;
      })
      .then((data) => alive && setState({ status: 'ready', data }))
      .catch((e: Error) => alive && setState({ status: 'error', error: e.message }));
    return () => {
      alive = false;
    };
  }, [attempt]);

  return { state, retry: () => setAttempt((n) => n + 1) };
}

export type HouseSize = 'S' | 'M' | 'L';

export const HOUSE_SIZE_LABEL: Record<HouseSize, string> = {
  S: '小型（S）',
  M: '中型（M）',
  L: '大型（L）',
};

export interface CraftIndex {
  projectById: Map<number, Project>;
  /** 飛空艇 / 潛水艇的船級名稱（例：鯊魚改級） */
  shipClass: (p: Project) => string | undefined;
  /** 房屋外牆的尺寸 */
  houseSize: (p: Project) => HouseSize | undefined;
  /** 乙太轉輪的等級（例：2級教練乙太轉輪 → 2）；轉輪台沒有等級 */
  wheelGrade: (p: Project) => number | undefined;
}

/** 名稱以「小型／中型／大型」開頭，或以「小屋／公館／別墅」表示 S／M／L */
const SIZE_PATTERNS: [RegExp, HouseSize][] = [
  [/^小型|小屋/, 'S'],
  [/^中型|公館/, 'M'],
  [/^大型|別墅/, 'L'],
];

export function useCraftIndex(data: CraftData | undefined): CraftIndex | undefined {
  return useMemo(() => {
    if (!data) return undefined;
    const projectById = new Map(data.projects.map((p) => [p.id, p]));
    const shipClass = (p: Project) => {
      if (p.cat !== 1) return undefined;
      const m = /^(.+?級)/.exec(data.items[p.item]?.n ?? '');
      return m?.[1];
    };
    const houseSize = (p: Project) => {
      if (p.cat !== 2) return undefined;
      const name = data.items[p.item]?.n ?? '';
      return SIZE_PATTERNS.find(([re]) => re.test(name))?.[1];
    };
    const wheelGrade = (p: Project) => {
      if (p.cat !== 0) return undefined;
      const m = /^(\d+)級/.exec(data.items[p.item]?.n ?? '');
      return m ? Number(m[1]) : undefined;
    };
    return { projectById, shipClass, houseSize, wheelGrade };
  }, [data]);
}
