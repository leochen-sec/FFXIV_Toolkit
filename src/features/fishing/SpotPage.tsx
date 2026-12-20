import { ArrowRight, MapPin, Timer } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { CopyName, GameIcon, ProgressBar } from '../../components/ui';
import { PERIOD_MS, formatEt, periodStart, weatherAt } from './eorzea';
import { FishRow } from './FishClock';
import { formatClock, formatDuration } from './format';
import { useNow } from './hooks';
import { buildHash, spotHash } from './route';
import { SpotMap } from './SpotMap';
import type { FishingState } from './state';
import type { Fish, FishingData, Zone } from './types';
import type { FishIndex } from './useFishingData';
import { isConditional, type FishStatus } from './windows';

interface Props {
  data: FishingData;
  index: FishIndex;
  spotId: number;
  state: FishingState;
  toggleCaught: (id: number) => void;
  setCaughtMany: (ids: number[], caught: boolean) => void;
  togglePinned: (id: number) => void;
  statusOf: (f: Fish, now: number) => FishStatus;
  openFish: (id: number) => void;
}

/** 釣場資訊：位置與地圖、地區天氣、需要的釣餌、這個釣場的所有魚、同地區的其他釣場 */
export function SpotPage({ data, index, spotId, state, toggleCaught, setCaughtMany, togglePinned, statusOf, openFish }: Props) {
  const now = useNow(1000);
  const spot = data.spots[spotId];
  const zone = spot ? data.zones[spot.z] : undefined;
  const caught = useMemo(() => new Set(state.caught), [state.caught]);
  const pinned = useMemo(() => new Set(state.pinned), [state.pinned]);
  // 從同地區的其他釣場切換過來時回到頁首
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [spotId]);

  const fish = useMemo(() => (spot ? spot.f.map((id) => index.fishById.get(id)).filter((f): f is Fish => !!f) : []), [spot, index]);

  // 在這個釣場用得到的釣餌（不含以小釣大的魚），依能釣到的魚種數排序
  const baits = useMemo(() => {
    const users = new Map<number, Set<number>>();
    const add = (bait: number, fishId: number) => {
      if (index.fishById.has(bait)) return;
      if (!users.has(bait)) users.set(bait, new Set());
      users.get(bait)!.add(fishId);
    };
    for (const f of fish) {
      for (const m of f.m ?? []) if (m[0] === spotId) add(m[1], f.id);
      // 沒有這個釣場的釣法紀錄時，退回推薦釣法的第一步
      if (!f.m?.some((m) => m[0] === spotId)) {
        const first = f.b?.[0];
        if (first !== undefined) for (const id of Array.isArray(first) ? first : [first]) add(id, f.id);
      }
    }
    return [...users].map(([id, s]) => [id, s.size] as const).sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  }, [fish, index, spotId]);

  // 同地區的其他釣場（同類型：一般釣魚或刺魚）
  const siblings = useMemo(
    () =>
      spot
        ? Object.entries(data.spots)
            .filter(([id, s]) => s.z === spot.z && Number(id) !== spotId && !!s.sp === !!spot.sp)
            .map(([id, s]) => ({ id: Number(id), spot: s }))
        : [],
    [data, spot, spotId],
  );

  if (!spot || !zone) {
    return (
      <div className="fx-empty">
        <p>找不到這個釣場。</p>
        <a className="btn btn-ghost btn-sm" href={buildHash({ view: 'clock' })}>
          回到釣魚時鐘
        </a>
      </div>
    );
  }

  const done = fish.filter((f) => caught.has(f.id)).length;
  const allDone = fish.length > 0 && done === fish.length;
  const openNow = fish.filter((f) => isConditional(f) && statusOf(f, now).open).length;
  const timed = fish.filter((f) => isConditional(f)).length;

  return (
    <div className="fx-spot-page">
      <nav className="fx-crumbs" aria-label="位置">
        <span>{zone.r}</span>
        <span aria-hidden="true">›</span>
        <span>{zone.n}</span>
        <span aria-hidden="true">›</span>
        <span aria-current="page">{spot.n}</span>
      </nav>

      <section className="fx-card fx-spot-hero" aria-labelledby="fx-spot-title">
        <div className="fx-spot-hero-text">
          <h1 className="fx-spot-title" id="fx-spot-title">
            <MapPin size={22} aria-hidden="true" />
            {spot.n}
            {spot.sp && <span className="badge">刺魚</span>}
            {zone.o && <span className="badge badge-crystal">出海垂釣</span>}
          </h1>
          <dl className="fx-facts">
            <div className="fx-fact">
              <dt>地區</dt>
              <dd>
                {zone.r !== zone.n ? `${zone.r} · ` : ''}
                {zone.n}
              </dd>
            </div>
            {spot.x !== undefined && spot.y !== undefined && (
              <div className="fx-fact">
                <dt>座標</dt>
                <dd className="fx-coord">
                  X {spot.x.toFixed(1)}　Y {spot.y.toFixed(1)}
                </dd>
              </div>
            )}
            {spot.lv > 0 && (
              <div className="fx-fact">
                <dt>釣場等級</dt>
                <dd>{spot.lv}</dd>
              </div>
            )}
            <div className="fx-fact">
              <dt>魚種</dt>
              <dd>
                {fish.length} 種{timed > 0 && `（限時 ${timed} 種，現在可釣 ${openNow} 種）`}
              </dd>
            </div>
          </dl>
          <div className="fx-spot-progress">
            <span>
              已釣到 <strong>{done}</strong> / {fish.length}
            </span>
            <ProgressBar ratio={fish.length ? done / fish.length : 0} label={`${spot.n}進度`} />
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setCaughtMany(fish.map((f) => f.id), !allDone)}
            >
              {allDone ? '全部取消已釣到' : '全部標記為已釣到'}
            </button>
          </div>
          {baits.length > 0 && (
            <div className="fx-spot-baits">
              <h2 className="fx-spot-sub" id="fx-spot-baits">
                可用的釣餌 <span className="pane-count">數字為可直接釣到的魚種數，點名稱可複製</span>
              </h2>
              <ul className="fx-bait-list" aria-labelledby="fx-spot-baits">
                {baits.map(([id, n]) => (
                  <li key={id} className="fx-bait-chip">
                    <GameIcon icon={data.items[id]?.i ?? 0} size={28} label={data.items[id]?.n} />
                    <CopyName name={data.items[id]?.n ?? `#${id}`} />
                    <span className="fx-times" title={`可直接釣到 ${n} 種魚`}>
                      × {n}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
        <div className="fx-spot-hero-map">
          <SpotMap spot={spot} zone={zone} />
        </div>
      </section>

      {zone.w && (
        <section className="fx-card" aria-labelledby="fx-spot-weather">
          <div className="fx-card-head">
            <h2 className="fx-card-title" id="fx-spot-weather">
              {zone.n}的天氣
            </h2>
            <a className="fx-card-link" href={buildHash({ view: 'weather' })}>
              天氣預報與條件搜尋 <ArrowRight size={14} aria-hidden="true" />
            </a>
          </div>
          <ZoneForecast data={data} zone={zone} now={now} />
        </section>
      )}

      <section className="fx-section" aria-labelledby="fx-spot-fish">
        <h2 className="fx-section-title" id="fx-spot-fish">
          這個釣場的魚 <span className="pane-count">{fish.length} 種</span>
        </h2>
        <div className="fx-list">
          {fish.map((f) => (
            <FishRow
              key={f.id}
              data={data}
              index={index}
              fish={f}
              st={statusOf(f, now)}
              now={now}
              caught={caught.has(f.id)}
              pinned={pinned.has(f.id)}
              toggleCaught={toggleCaught}
              togglePinned={togglePinned}
              openFish={openFish}
              showSpot={false}
            />
          ))}
        </div>
      </section>

      {siblings.length > 0 && (
        <section className="fx-section" aria-labelledby="fx-spot-siblings">
          <h2 className="fx-section-title" id="fx-spot-siblings">
            {zone.n}的其他釣場
          </h2>
          <ul className="fx-sibling-list">
            {siblings.map(({ id, spot: s }) => (
              <li key={id}>
                <a href={spotHash(id)} className="fx-sibling">
                  <span className="fx-sibling-name">{s.n}</span>
                  <span className="fx-sibling-meta">
                    {s.f.length} 種{s.lv > 0 && ` · Lv ${s.lv}`}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="fx-spot-back">
        <a href={buildHash({ view: 'clock' })}>
          <Timer size={14} aria-hidden="true" /> 回到釣魚時鐘
        </a>
      </p>
    </div>
  );
}

/** 地區天氣：前一時段、目前與之後 6 個時段 */
function ZoneForecast({ data, zone, now }: { data: FishingData; zone: Zone; now: number }) {
  const period = periodStart(now);
  const periods = Array.from({ length: 8 }, (_, i) => period + (i - 1) * PERIOD_MS);
  return (
    <ol className="fx-zone-forecast">
      {periods.map((p, i) => {
        const w = weatherAt(zone.w, p);
        const name = data.weathers[w]?.n ?? '';
        return (
          <li key={p} className={i === 1 ? 'is-now' : i === 0 ? 'is-prev' : undefined}>
            <span className="fx-zf-time">{i === 0 ? `前一時段 ${formatClock(p)}` : i === 1 ? '現在' : formatClock(p)}</span>
            <span className="fx-zf-et">ET {formatEt(p)}</span>
            <GameIcon icon={data.weathers[w]?.i ?? 0} size={32} label={name} className="is-weather" />
            <span className="fx-zf-name">{name}</span>
            {i === 1 && <span className="fx-zf-left">剩 {formatDuration(p + PERIOD_MS - now)}</span>}
          </li>
        );
      })}
    </ol>
  );
}
