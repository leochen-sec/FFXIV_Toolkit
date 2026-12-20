import { ArrowRight, Check, MapPin } from 'lucide-react';
import { useMemo } from 'react';
import { CopyName, GameIcon, ProgressBar } from '../../components/ui';
import { PERIOD_MS, formatEt, periodStart, weatherAt } from './eorzea';
import { FishRow } from './FishClock';
import { formatClock, formatDuration } from './format';
import { useNow } from './hooks';
import { TugBadge } from './parts';
import { buildHash } from './route';
import { SpotMap } from './SpotMap';
import type { FishingState } from './state';
import type { Fish, FishingData, Method, Zone } from './types';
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
  /** 目前開啟詳細資料的魚（列表中標示） */
  selectedFish?: number;
}

/** 圖鑑中選取的釣場：魚列表、魚餌表、地區天氣、地圖 */
export function SpotView({ data, index, spotId, state, toggleCaught, setCaughtMany, togglePinned, statusOf, openFish, selectedFish }: Props) {
  const now = useNow(1000);
  const spot = data.spots[spotId];
  const zone = spot ? data.zones[spot.z] : undefined;
  const caught = useMemo(() => new Set(state.caught), [state.caught]);
  const pinned = useMemo(() => new Set(state.pinned), [state.pinned]);
  const fish = useMemo(() => (spot ? spot.f.map((id) => index.fishById.get(id)).filter((f): f is Fish => !!f) : []), [spot, index]);

  if (!spot || !zone) {
    return (
      <div className="fx-empty">
        <p>找不到這個釣場，請從左側列表選擇。</p>
        <a className="btn btn-ghost btn-sm" href={buildHash({ view: 'log' })}>
          回到釣魚筆記
        </a>
      </div>
    );
  }

  const done = fish.filter((f) => caught.has(f.id)).length;
  const allDone = fish.length > 0 && done === fish.length;
  const timed = fish.filter((f) => isConditional(f));
  const openNow = timed.filter((f) => statusOf(f, now).open).length;

  return (
    <div className="fx-spot-view">
      <header className="fx-pane-head">
        <h2 className="fx-pane-title">
          <span className="fx-pane-title-zone">{zone.n}</span>
          <span aria-hidden="true"> · </span>
          {spot.n}
          {spot.sp && <span className="badge">刺魚</span>}
          {zone.o && <span className="badge badge-crystal">出海垂釣</span>}
        </h2>
        <div className="fx-spot-meta">
          {zone.r !== zone.n && <span>{zone.r}</span>}
          {spot.x !== undefined && spot.y !== undefined && (
            <span className="fx-coord">
              <MapPin size={13} aria-hidden="true" /> X {spot.x.toFixed(1)}　Y {spot.y.toFixed(1)}
            </span>
          )}
          {spot.lv > 0 && <span>釣場等級 {spot.lv}</span>}
          <span>
            {fish.length} 種{timed.length > 0 && `（限時 ${timed.length} 種，現在可釣 ${openNow} 種）`}
          </span>
        </div>
        <div className="fx-spot-progress">
          <span>
            已釣到 <strong>{done}</strong> / {fish.length}
          </span>
          <ProgressBar ratio={fish.length ? done / fish.length : 0} label={`${spot.n}進度`} />
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCaughtMany(fish.map((f) => f.id), !allDone)}>
            <Check size={14} aria-hidden="true" />
            {allDone ? '全部取消' : '全部標記已釣到'}
          </button>
        </div>
      </header>

      <section className="fx-pane-section" aria-labelledby="fx-spot-fish">
        <h3 className="fx-pane-section-title" id="fx-spot-fish">
          魚列表
        </h3>
        <div className="fx-list fx-list-spot">
          {fish.map((f) => (
            <div key={f.id} className={f.id === selectedFish ? 'fx-row-wrap is-selected' : 'fx-row-wrap'}>
              <FishRow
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
            </div>
          ))}
        </div>
      </section>

      {!spot.sp && <BaitTable data={data} index={index} spotId={spotId} fish={fish} openFish={openFish} />}

      {zone.w && (
        <section className="fx-pane-section" aria-labelledby="fx-spot-weather">
          <div className="fx-pane-section-head">
            <h3 className="fx-pane-section-title" id="fx-spot-weather">
              {zone.n}的天氣
            </h3>
            <a className="fx-card-link" href={buildHash({ view: 'weather' })}>
              天氣預報與條件搜尋 <ArrowRight size={14} aria-hidden="true" />
            </a>
          </div>
          <ZoneForecast data={data} zone={zone} now={now} />
        </section>
      )}

      {spot.x !== undefined && (
        <section className="fx-pane-section" aria-labelledby="fx-spot-map">
          <h3 className="fx-pane-section-title" id="fx-spot-map">
            地圖
          </h3>
          <div className="fx-spot-map">
            <SpotMap spot={spot} zone={zone} />
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * 魚餌表：這個釣場每種釣餌（含以小釣大的魚）可以釣到哪些魚，格子裡是竿型。
 * 依 Teamcraft 整理的釣法；沒有紀錄的魚以推薦釣法的最後一步補上。
 */
function BaitTable({
  data,
  index,
  spotId,
  fish,
  openFish,
}: {
  data: FishingData;
  index: FishIndex;
  spotId: number;
  fish: Fish[];
  openFish: (id: number) => void;
}) {
  const { baits, cell } = useMemo(() => {
    const pairs = new Map<string, Method[2]>();
    const usage = new Map<number, number>();
    const add = (bait: number, target: number, tug: Method[2]) => {
      const key = `${bait}:${target}`;
      if (pairs.has(key)) return;
      pairs.set(key, tug);
      usage.set(bait, (usage.get(bait) ?? 0) + 1);
    };
    for (const f of fish) {
      const here = (f.m ?? []).filter((m) => m[0] === spotId);
      for (const m of here) add(m[1], f.id, m[2] || f.tug || 0);
      if (!here.length && f.b?.length) {
        const last = f.b[f.b.length - 1];
        for (const b of Array.isArray(last) ? last : [last]) add(b, f.id, f.tug ?? 0);
      }
    }
    // 一般釣餌在前（能釣的魚多的在前），以小釣大的魚依釣場順序排在後面
    const order = fish.map((f) => f.id);
    const list = [...usage.keys()].sort((a, b) => {
      const ma = index.fishById.has(a);
      const mb = index.fishById.has(b);
      if (ma !== mb) return ma ? 1 : -1;
      if (ma) return order.indexOf(a) - order.indexOf(b);
      return (usage.get(b) ?? 0) - (usage.get(a) ?? 0) || a - b;
    });
    return { baits: list, cell: (bait: number, target: number) => pairs.get(`${bait}:${target}`) };
  }, [fish, index, spotId]);

  if (!baits.length) return null;
  return (
    <section className="fx-pane-section" aria-labelledby="fx-spot-baits">
      <div className="fx-pane-section-head">
        <h3 className="fx-pane-section-title" id="fx-spot-baits">
          魚餌表
        </h3>
        <span className="pane-count">格子是竿型；點釣餌名稱可複製，點魚的圖示看詳細資料</span>
      </div>
      <div className="fx-bait-table-scroll">
        <table className="fx-bait-table">
          <caption className="sr-only">各釣餌可以釣到的魚與竿型</caption>
          <thead>
            <tr>
              <th scope="col" className="fx-bait-table-corner">
                釣餌
              </th>
              {fish.map((f) => (
                <th key={f.id} scope="col">
                  <button type="button" className="fx-bait-table-fish" onClick={() => openFish(f.id)} title={data.items[f.id]?.n}>
                    <GameIcon icon={data.items[f.id]?.i ?? 0} size={32} label={data.items[f.id]?.n} />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {baits.map((b) => (
              <tr key={b}>
                <th scope="row">
                  <span className="fx-bait-table-bait">
                    <GameIcon icon={data.items[b]?.i ?? 0} size={28} label={data.items[b]?.n} />
                    <CopyName name={data.items[b]?.n ?? `#${b}`} />
                    {index.fishById.has(b) && <span className="badge">以小釣大</span>}
                  </span>
                </th>
                {fish.map((f) => {
                  const tug = cell(b, f.id);
                  return (
                    <td key={f.id} className={tug !== undefined ? 'is-on' : undefined}>
                      {tug ? (
                        <TugBadge tug={tug} />
                      ) : tug === 0 ? (
                        <span className="fx-bait-table-yes" aria-label="可以釣到">
                          ●
                        </span>
                      ) : (
                        <span className="sr-only">不行</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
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
