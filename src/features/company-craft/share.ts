import type { PlanEntry } from './types';

/**
 * 分享格式：[[projectId, { "part.phase": 階段狀態 }], ...] → base64url
 * 階段狀態：只有進度時為已繳組數陣列（舊版連結也是這樣）；
 * 不計入計算的階段為 { d: 已繳組數, o: 1 }，讓收到的人算出一樣的材料。
 */
type PackedPhase = number[] | { d?: number[]; o?: 1 };
type Packed = [number, Record<string, PackedPhase>?][];

const cleanDone = (v: unknown) => (Array.isArray(v) ? v.map((n) => Math.max(0, Math.floor(Number(n) || 0))) : undefined);

/** 分段轉成二進位字串；一次展開整個陣列當參數，大型計畫會超過函式參數上限而丟錯 */
const bytesToBinary = (bytes: Uint8Array) => {
  let out = '';
  for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return out;
};

const toB64Url = (s: string) =>
  btoa(bytesToBinary(new TextEncoder().encode(s)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
const fromB64Url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};

export function encodePlan(plan: PlanEntry[]): string {
  const packed: Packed = plan.map((e) => {
    const phases: Record<string, PackedPhase> = {};
    for (const [k, v] of Object.entries(e.phases)) {
      const done = v.done?.some((n) => n > 0) ? v.done : undefined;
      if (v.off) phases[k] = done ? { d: done, o: 1 } : { o: 1 };
      else if (done) phases[k] = done;
    }
    return Object.keys(phases).length ? [e.projectId, phases] : [e.projectId];
  });
  return toB64Url(JSON.stringify(packed));
}

export function decodePlan(code: string, validIds: Set<number>, makeUid: () => string): PlanEntry[] | null {
  try {
    const packed = JSON.parse(fromB64Url(code)) as Packed;
    if (!Array.isArray(packed)) return null;
    const plan: PlanEntry[] = [];
    for (const row of packed) {
      if (!Array.isArray(row) || !validIds.has(row[0])) continue;
      const phases: PlanEntry['phases'] = {};
      for (const [k, v] of Object.entries(row[1] ?? {})) {
        if (!/^\d+\.\d+$/.test(k)) continue;
        if (Array.isArray(v)) phases[k] = { done: cleanDone(v) };
        else if (v && typeof v === 'object') {
          const done = cleanDone(v.d);
          phases[k] = { ...(done ? { done } : {}), ...(v.o === 1 ? { off: true } : {}) };
        }
      }
      plan.push({ uid: makeUid(), projectId: row[0], phases });
    }
    return plan.length ? plan : null;
  } catch {
    return null;
  }
}

export function shareUrl(plan: PlanEntry[]): string {
  const url = new URL(window.location.href);
  url.hash = `plan=${encodePlan(plan)}`;
  return url.toString();
}

export function readSharedCode(): string | null {
  const m = /(?:^#|&)plan=([\w-]+)/.exec(window.location.hash);
  return m?.[1] ?? null;
}

export function clearSharedHash() {
  history.replaceState(null, '', window.location.pathname + window.location.search);
}
