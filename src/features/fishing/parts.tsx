// 釣魚工具共用的小元件：竿型、提鉤、釣法、天氣條件、標籤、倒數
import { ArrowRight, Clock3, Crown, Eye, Sparkles } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { GameIcon } from '../../components/ui';
import {
  ACTION_ICON,
  GIG_LABEL,
  HOOK_LABEL,
  SPEED_LABEL,
  LURE_LABEL,
  TUG_LABEL,
  TUG_MARK,
  formatClock,
  formatDay,
  formatDuration,
  formatEtRange,
} from './format';
import type { Fish, FishingData, Tug } from './types';
import { isConditional, type FishStatus } from './windows';

/* ---------- 竿型 ---------- */
export function TugBadge({ tug }: { tug: Tug }) {
  return (
    <span className={`tug tug-${tug}`} title={`竿型：${TUG_LABEL[tug]}（${TUG_MARK[tug]}）`}>
      <span aria-hidden="true">{TUG_MARK[tug]}</span>
      <span className="sr-only">{`${TUG_LABEL[tug]}竿`}</span>
    </span>
  );
}

/* ---------- 提鉤 ---------- */
export function HookIcon({ h, size = 22 }: { h: 'p' | 'P'; size?: number }) {
  return (
    <span className="action-icon" title={HOOK_LABEL[h]}>
      <GameIcon icon={h === 'p' ? ACTION_ICON.precision : ACTION_ICON.powerful} size={size} label={HOOK_LABEL[h]} />
    </span>
  );
}

/* ---------- 魚的圖示 ---------- */
export function FishIcon({ data, id, size = 32 }: { data: FishingData; id: number; size?: number }) {
  const it = data.items[id];
  return <GameIcon icon={it?.i ?? 0} size={size} label={it?.n} />;
}

/* ---------- 釣法：釣餌 → 以小釣大 → 目標 ---------- */
export function BaitChain({
  data,
  fish,
  fishById,
  size = 26,
  names = false,
}: {
  data: FishingData;
  fish: Fish;
  fishById: Map<number, Fish>;
  size?: number;
  /** 顯示每一步的名稱（詳細資料用） */
  names?: boolean;
}) {
  if (fish.gig) {
    return (
      <span className="bait-chain">
        <span className="badge">
          刺魚 · {GIG_LABEL[fish.gig]}
          {fish.spd !== undefined && ` · 速度${SPEED_LABEL[fish.spd]}`}
        </span>
      </span>
    );
  }
  if (!fish.b?.length) return <span className="muted">釣法未知</span>;
  const step = (ids: number[], key: number) => (
    <span className="bait-step" key={key}>
      {ids.map((id, i) => {
        const name = data.items[id]?.n ?? `#${id}`;
        const tug = fishById.get(id)?.tug;
        return (
          <Fragment key={id}>
            {i > 0 && <span className="bait-or">或</span>}
            <span className="bait-item" title={name}>
              <GameIcon icon={data.items[id]?.i ?? 0} size={size} label={name} />
              {key > 0 && tug && <TugBadge tug={tug} />}
              {names && <span className="bait-name">{name}</span>}
            </span>
          </Fragment>
        );
      })}
    </span>
  );
  return (
    <span className="bait-chain">
      {fish.b.map((s, i) => (
        <Fragment key={i}>
          {i > 0 && <ArrowRight className="bait-arrow" size={14} aria-label="以小釣大" />}
          {step(Array.isArray(s) ? s : [s], i)}
        </Fragment>
      ))}
      <ArrowRight className="bait-arrow" size={14} aria-hidden="true" />
      <span className="bait-target">
        {fish.tug && <TugBadge tug={fish.tug} />}
        {fish.h && <HookIcon h={fish.h} size={Math.min(size, 24)} />}
      </span>
    </span>
  );
}

/* ---------- 釣法（比照魚糕）：釣餌 → [竿型／提鉤] 魚 → … → [竿型／提鉤] 目標 ---------- */
/** 竿型標記疊在提鉤圖示上方 */
export function TugHook({ tug, hook, size = 18 }: { tug?: Tug; hook?: 'p' | 'P'; size?: number }) {
  if (!tug && !hook) return null;
  return (
    <span className="tug-hook">
      {tug ? <TugBadge tug={tug} /> : <span className="tug tug-0">?</span>}
      {hook && <HookIcon h={hook} size={size} />}
    </span>
  );
}

export function CatchPath({
  data,
  fish,
  fishById,
  size = 30,
}: {
  data: FishingData;
  fish: Fish;
  fishById: Map<number, Fish>;
  size?: number;
}) {
  if (fish.gig) {
    return <span className="badge">刺魚 · {GIG_LABEL[fish.gig]}</span>;
  }
  if (!fish.b?.length) return <span className="muted">釣法未知</span>;
  const icon = (id: number, key: string | number) => {
    const name = data.items[id]?.n ?? `#${id}`;
    return (
      <span className="catch-icon" key={key} title={name}>
        <GameIcon icon={data.items[id]?.i ?? 0} size={size} label={name} />
      </span>
    );
  };
  const [bait, ...mooch] = fish.b;
  return (
    <span className="catch-path">
      {(Array.isArray(bait) ? bait : [bait]).map((b, i) => (
        <Fragment key={b}>
          {i > 0 && <span className="bait-or">或</span>}
          {icon(b, b)}
        </Fragment>
      ))}
      {mooch.map((step, i) => {
        const ids = Array.isArray(step) ? step : [step];
        const m = fishById.get(ids[0]);
        return (
          <Fragment key={i}>
            <ArrowRight className="catch-arrow" size={14} aria-hidden="true" />
            <TugHook tug={m?.tug} hook={m?.h} />
            {ids.map((id) => icon(id, id))}
          </Fragment>
        );
      })}
      <ArrowRight className="catch-arrow" size={14} aria-hidden="true" />
      <TugHook tug={fish.tug} hook={fish.h} />
      {icon(fish.id, 'target')}
    </span>
  );
}

/* ---------- 天氣條件：前一時段 → 目前 ---------- */
export function WeatherIcons({ data, ids, size = 22 }: { data: FishingData; ids: number[]; size?: number }) {
  return (
    <span className="weather-icons">
      {ids.map((w) => (
        <span key={w} className="weather-icon" title={data.weathers[w]?.n}>
          <GameIcon icon={data.weathers[w]?.i ?? 0} size={size} label={data.weathers[w]?.n} className="is-weather" />
        </span>
      ))}
    </span>
  );
}

export function Conditions({ data, fish, size = 22 }: { data: FishingData; fish: Fish; size?: number }) {
  if (!isConditional(fish)) return <span className="muted">無限制</span>;
  return (
    <span className="conditions">
      {fish.t && (
        <span className="cond-time" title="艾歐澤亞時間">
          <Clock3 size={13} aria-hidden="true" />
          <span className="sr-only">艾歐澤亞時間 </span>
          {formatEtRange(fish.t)}
        </span>
      )}
      {(fish.w || fish.pw) && (
        <span className="cond-weather">
          {fish.pw && (
            <>
              <span className="sr-only">前一時段天氣：</span>
              <WeatherIcons data={data} ids={fish.pw} size={size} />
              <ArrowRight size={12} className="cond-arrow" aria-hidden="true" />
            </>
          )}
          <span className="sr-only">天氣：</span>
          {fish.w ? <WeatherIcons data={data} ids={fish.w} size={size} /> : <span className="muted">任意</span>}
        </span>
      )}
    </span>
  );
}

/* ---------- 標籤 ---------- */
export function FishTags({ data, fish, compact = false }: { data: FishingData; fish: Fish; compact?: boolean }) {
  const tags: ReactNode[] = [];
  if (fish.big)
    tags.push(
      <span key="big" className="badge badge-gold">
        <Crown size={11} aria-hidden="true" />
        魚王
      </span>,
    );
  if (fish.col)
    tags.push(
      <span key="col" className="badge badge-crystal">
        <Sparkles size={11} aria-hidden="true" />
        收藏品
      </span>,
    );
  if (fish.pr)
    tags.push(
      <span key="it" className="badge badge-warn" title="需要先釣到指定的魚，觸發漁師之識">
        漁師之識
      </span>,
    );
  if (fish.fk)
    tags.push(
      <span key="fk" className="badge" title={data.items[fish.fk]?.n}>
        {compact ? '傳承錄' : data.items[fish.fk]?.n ?? '傳承錄'}
      </span>,
    );
  if (fish.lure)
    tags.push(
      <span key="lure" className="badge">
        {LURE_LABEL[fish.lure]}
      </span>,
    );
  if (fish.snag)
    tags.push(
      <span key="snag" className="badge">
        釣組
      </span>,
    );
  if (!compact && fish.eye && fish.t)
    tags.push(
      <span key="eye" className="badge" title="可使用魚眼無視時間條件">
        <Eye size={11} aria-hidden="true" />
        魚眼
      </span>,
    );
  return tags.length ? <span className="badges">{tags}</span> : null;
}

/* ---------- 狀態／倒數 ---------- */
export function StatusText({ st, now, fish }: { st: FishStatus | undefined; now: number; fish: Fish }) {
  if (!st?.window) {
    if (!isConditional(fish)) return <span className="status status-always">隨時可釣</span>;
    return <span className="status status-none">130 天內不會出現</span>;
  }
  const w = st.window;
  if (st.open) {
    return (
      <span className="status status-open">
        <span className="status-main">
          <span className="status-dot" aria-hidden="true" />
          剩 {formatDuration(w.end - now)}
        </span>
        <span className="status-sub">
          {formatClock(w.end)} 結束{st.next ? ` · 下次 ${formatDuration(st.next.start - now)}後` : ''}
        </span>
      </span>
    );
  }
  return (
    <span className="status status-wait">
      <span className="status-main">{formatDuration(w.start - now)}後</span>
      <span className="status-sub">
        {formatDay(w.start, now)} {formatClock(w.start)} · 持續 {formatDuration(w.end - w.start)}
      </span>
    </span>
  );
}
