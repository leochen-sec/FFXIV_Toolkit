import type { Fish } from './types';

/** 剩餘時間：「12分05秒」「3小時12分」「2天4小時」 */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (d > 0) return `${d}天${h}小時`;
  if (h > 0) return `${h}小時${m}分`;
  if (m > 0) return `${m}分${String(sec).padStart(2, '0')}秒`;
  return `${sec}秒`;
}

const timeFmt = new Intl.DateTimeFormat('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
const dayFmt = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', weekday: 'short' });

/** 本地時間 HH:MM */
export const formatClock = (t: number) => timeFmt.format(t);

const pad2 = (n: number) => String(n).padStart(2, '0');
/** 本地時間 HH:MM:SS */
export function formatClockSec(t: number): string {
  const d = new Date(t);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}
/** 本地日期 12/21 */
export function formatMonthDay(t: number): string {
  const d = new Date(t);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}
/** 時間長度的簡寫：23m、8h、1h10m */
export function formatSpan(ms: number): string {
  const m = Math.round(ms / 60_000);
  if (m < 60) return `${m}m`;
  return m % 60 ? `${Math.floor(m / 60)}h${m % 60}m` : `${m / 60}h`;
}

/** 本地日期：今天／明天／12/22 (二) */
export function formatDay(t: number, now: number): string {
  const day = (x: number) => {
    const d = new Date(x);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  };
  const diff = Math.round((day(t) - day(now)) / 86_400_000);
  if (diff === 0) return '今天';
  if (diff === 1) return '明天';
  if (diff === -1) return '昨天';
  return dayFmt.format(t);
}

/** 艾歐澤亞時間（小時，可有小數）→ HH:MM */
export function formatEtHour(h: number): string {
  const totalMin = Math.round(h * 60);
  return `${String(Math.floor(totalMin / 60)).padStart(2, '0')}:${String(totalMin % 60).padStart(2, '0')}`;
}

export const formatEtRange = (t: [number, number]) => `${formatEtHour(t[0])} – ${formatEtHour(t[1])}`;

/** 版本：2 → 2.0、5.55 → 5.55 */
export const formatPatch = (v: number) => (Number.isInteger(v) ? v.toFixed(1) : String(v));

/** 資料片分組（2.x … 7.x） */
export const expansionOf = (f: Fish) => Math.floor(f.v);

/** 資料片（名稱取自台服 ExVersion） */
export const EXPANSIONS = [
  { v: 2, label: '2.x', name: '新生艾奧傑亞' },
  { v: 3, label: '3.x', name: '蒼天伊修加爾德' },
  { v: 4, label: '4.x', name: '紅蓮解放者' },
  { v: 5, label: '5.x', name: '漆黑反叛者' },
  { v: 6, label: '6.x', name: '曉月之終途' },
  { v: 7, label: '7.x', name: '黃金遺產' },
] as const;

export const TUG_LABEL = { 1: '輕', 2: '中', 3: '重' } as const;
export const TUG_MARK = { 1: '!', 2: '!!', 3: '!!!' } as const;
export const HOOK_LABEL = { p: '精準提鉤', P: '強力提鉤' } as const;
export const LURE_LABEL = { a: '雄心之餌', m: '謙遜之餌' } as const;
export const GIG_LABEL = { s: '小型魚影', n: '中型魚影', l: '大型魚影', '?': '魚影未知' } as const;
/** 刺魚的速度 */
export const SPEED_LABEL = ['非常慢', '慢', '普通', '快', '很快', '非常快'] as const;
/** 出海垂釣的時段 */
export const OCEAN_TIME_LABEL: Record<number, string> = { 1: '日落', 2: '白天', 3: '夜晚' };
export const oceanTimeText = (ot: number[] | undefined) => (ot?.length ? ot.map((t) => OCEAN_TIME_LABEL[t]).join('、') : '不限時段');

/** 遊戲內的技能／狀態圖示 */
export const ACTION_ICON = {
  precision: 1116,
  powerful: 1115,
  mooch: 1104,
  snag: 1109,
  fishEyes: 1112,
  collect: 1110,
  ambitious: 1146,
  modest: 1147,
  intuition: 211101,
} as const;
