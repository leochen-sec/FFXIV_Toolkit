// 出海垂釣：航班表（比照魚糕）與航線詳細資料
import { ArrowLeft, ArrowRight, Moon, Ship, Sun, Sunset } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import { GameIcon, Segmented } from '../../components/ui';
import { HOOK_LABEL, OCEAN_TIME_LABEL, formatClock, formatDay, formatDuration } from './format';
import { useNow } from './hooks';
import {
  BOARDING_MS,
  PIER_LABEL,
  VOYAGE_MS,
  VOYAGE_TIME_LABEL,
  availableAt,
  nextRouteTimes,
  routeTargets,
  voyagesFrom,
  type Pier,
} from './ocean';
import { TugBadge } from './parts';
import { buildHash } from './route';
import type { Fish, FishingData } from './types';
import type { FishIndex } from './useFishingData';

const PAGE_SLOTS = 12; // 一次顯示 24 小時

/** 時段圖示：白天、日落、夜晚 */
export function VoyageTimeIcon({ time, size = 14 }: { time: number; size?: number }) {
  const Icon = time === 1 ? Sun : time === 2 ? Sunset : Moon;
  return (
    <span className={`fx-vt fx-vt-${time}`} title={VOYAGE_TIME_LABEL[time]}>
      <Icon size={size} aria-hidden="true" />
      <span className="sr-only">{VOYAGE_TIME_LABEL[time]}</span>
    </span>
  );
}

interface Target {
  key: string;
  icon: number;
  name: string;
  kind: 'ach' | 'blue';
}

/** 每條航線的目標（成就與藍魚），一次算好 */
function useRouteTargets(data: FishingData) {
  return useMemo(() => {
    const m = new Map<number, Target[]>();
    for (const id of Object.keys(data.ocean?.routes ?? {}).map(Number)) {
      const { ach, blue } = routeTargets(data, id);
      m.set(id, [
        ...ach.map((a) => ({ key: `a${a}`, icon: data.ocean!.ach[a]?.i ?? 0, name: data.ocean!.ach[a]?.n ?? '', kind: 'ach' as const })),
        ...blue.map((b) => ({ key: `f${b.fish}`, icon: data.items[b.fish]?.i ?? 0, name: data.items[b.fish]?.n ?? '', kind: 'blue' as const })),
      ]);
    }
    return m;
  }, [data]);
}

function TargetIcons({ targets }: { targets: Target[] }) {
  if (!targets.length) return <span className="muted">—</span>;
  return (
    <span className="fx-targets">
      {targets.map((t) => (
        <span key={t.key} className={`fx-target fx-target-${t.kind}`} title={`${t.kind === 'ach' ? '成就' : '藍魚'}：${t.name}`}>
          <GameIcon icon={t.icon} size={30} label={`${t.kind === 'ach' ? '成就' : '藍魚'}：${t.name}`} />
        </span>
      ))}
    </span>
  );
}

function RouteStops({ data, route }: { data: FishingData; route: number }) {
  const r = data.ocean!.routes[route];
  return (
    <span className="fx-stops">
      {r.s.map(([stop, time], i) => (
        <Fragment key={i}>
          {i > 0 && <ArrowRight size={12} className="fx-stops-arrow" aria-hidden="true" />}
          <span className="fx-stop">
            {data.ocean!.stops[stop]?.n}
            <VoyageTimeIcon time={time} />
          </span>
        </Fragment>
      ))}
    </span>
  );
}

/* ---------- 航班表 ---------- */
export function OceanSchedule({ data }: { data: FishingData }) {
  const now = useNow(1000);
  const [pier, setPier] = useState<'all' | Pier>('all');
  const [slots, setSlots] = useState(PAGE_SLOTS);
  const [wanted, setWanted] = useState<string[]>([]);
  const targets = useRouteTargets(data);

  // 從還在登船中或下一班開始列出；登船結束時才重新計算
  const chunk = Math.floor((now - BOARDING_MS) / VOYAGE_MS);
  const voyages = useMemo(() => voyagesFrom(data, chunk * VOYAGE_MS + BOARDING_MS, slots), [data, chunk, slots]);

  // 篩選用的目標清單
  const allTargets = useMemo(() => {
    const m = new Map<string, Target>();
    for (const list of targets.values()) for (const t of list) m.set(t.key, t);
    return [...m.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name, 'zh-Hant') : a.kind === 'ach' ? -1 : 1));
  }, [targets]);

  const rows = voyages.filter((v) => {
    if (pier !== 'all' && v.pier !== pier) return false;
    if (wanted.length && !(targets.get(v.route) ?? []).some((t) => wanted.includes(t.key))) return false;
    return true;
  });

  let lastDay = '';
  return (
    <div className="fx-ocean">
      <div className="fx-card-head">
        <h2 className="fx-card-title">
          <Ship size={18} aria-hidden="true" /> 出海垂釣航班
        </h2>
        <span className="pane-count">每 2 小時一班，整點開始登船 15 分鐘；近海從利姆薩・羅敏薩出航，遠洋從黃金港出航</span>
      </div>

      <div className="fx-toolbar">
        <Segmented
          label="碼頭"
          value={pier}
          onChange={setPier}
          options={[
            { value: 'all', label: '全部' },
            { value: 'indigo', label: '近海' },
            { value: 'ruby', label: '遠洋' },
          ]}
        />
        <div className="fx-chips fx-target-chips" role="group" aria-label="只看有這些目標的航班">
          {allTargets.map((t) => {
            const on = wanted.includes(t.key);
            return (
              <button
                key={t.key}
                type="button"
                className="fx-chip fx-chip-weather"
                aria-pressed={on}
                onClick={() => setWanted((w) => (on ? w.filter((k) => k !== t.key) : [...w, t.key]))}
                title={t.kind === 'ach' ? '成就' : '藍魚'}
              >
                <GameIcon icon={t.icon} size={20} />
                {t.name}
              </button>
            );
          })}
          {wanted.length > 0 && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setWanted([])}>
              清除
            </button>
          )}
        </div>
      </div>

      <div className="fx-voyage-scroll">
        <table className="fx-voyages">
          <thead>
            <tr>
              <th scope="col">登船時間（本地）</th>
              <th scope="col">目標</th>
              <th scope="col">航線</th>
              <th scope="col">航線路線</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((v) => {
              const day = formatDay(v.start, now);
              const showDay = day !== lastDay;
              lastDay = day;
              const r = data.ocean!.routes[v.route];
              const boarding = now >= v.start && now < v.start + BOARDING_MS;
              const href = buildHash({ view: 'ocean', route: v.route });
              return (
                <tr key={`${v.start}-${v.pier}`} className={boarding ? 'is-boarding' : undefined}>
                  <td className="fx-voyage-time">
                    {showDay && <span className="fx-voyage-day">{day}</span>}
                    <strong>{formatClock(v.start)}</strong>
                    <span className={`fx-pier fx-pier-${v.pier}`}>{PIER_LABEL[v.pier]}</span>
                    <span className="fx-voyage-status">
                      {boarding ? `登船中 · 剩 ${formatDuration(v.start + BOARDING_MS - now)}` : `${formatDuration(v.start - now)}後`}
                    </span>
                  </td>
                  <td>
                    <TargetIcons targets={targets.get(v.route) ?? []} />
                  </td>
                  <td>
                    <a className="fx-route-link" href={href}>
                      {r.n}
                      <VoyageTimeIcon time={r.s[0][1]} />
                    </a>
                  </td>
                  <td>
                    <RouteStops data={data} route={v.route} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && <p className="fx-empty">接下來 {slots * 2} 小時內沒有符合篩選條件的航班。</p>}
      </div>
      <button type="button" className="btn btn-ghost fx-more" onClick={() => setSlots((s) => s + PAGE_SLOTS)}>
        顯示之後 24 小時的航班
      </button>
      <p className="fx-credit">
        航班依台服遊戲資料的航線表計算；藍魚是該停靠時段會出現的 ★★★★★ 幻海流魚，成就是該航線適合挑戰的出海垂釣成就。
      </p>
    </div>
  );
}

/* ---------- 航線詳細資料 ---------- */
export function OceanRouteView({
  data,
  index,
  routeId,
  openFish,
}: {
  data: FishingData;
  index: FishIndex;
  routeId: number;
  openFish: (id: number) => void;
}) {
  const now = useNow(1000);
  const o = data.ocean;
  const r = o?.routes[routeId];
  const minute = Math.floor(now / 60_000);
  const next = useMemo(() => (r ? nextRouteTimes(data, routeId, minute * 60_000, 4) : []), [data, routeId, r, minute]);
  const targets = useMemo(() => routeTargets(data, routeId), [data, routeId]);
  if (!o || !r) {
    return (
      <div className="fx-empty">
        <p>找不到這條航線。</p>
        <a className="btn btn-ghost btn-sm" href={buildHash({ view: 'ocean' })}>
          回到航班表
        </a>
      </div>
    );
  }
  return (
    <div className="fx-ocean">
      <a className="fx-back" href={buildHash({ view: 'ocean' })}>
        <ArrowLeft size={14} aria-hidden="true" /> 航班表
      </a>
      <header className="fx-route-head">
        <h2 className="fx-route-title">
          {r.n}
          <span className="fx-route-time">
            <VoyageTimeIcon time={r.s[0][1]} size={16} />
            {VOYAGE_TIME_LABEL[r.s[0][1]]}出航
          </span>
        </h2>
        <RouteStops data={data} route={routeId} />
        <p className="fx-route-next">
          接下來出航：
          {next.length
            ? next.map((t) => (
                <span key={t} className="badge">
                  {formatDay(t, now)} {formatClock(t)}
                </span>
              ))
            : '48 小時內沒有'}
        </p>
      </header>

      {(targets.ach.length > 0 || targets.blue.length > 0) && (
        <section className="fx-card fx-route-targets" aria-label="目標">
          {targets.ach.map((a) => (
            <div key={a} className="fx-route-target">
              <GameIcon icon={o.ach[a]?.i ?? 0} size={36} />
              <div>
                <strong>成就：{o.ach[a]?.n}</strong>
                <p className="muted">{o.ach[a]?.d}</p>
              </div>
            </div>
          ))}
          {targets.blue.map((b) => (
            <div key={b.fish} className="fx-route-target">
              <GameIcon icon={data.items[b.fish]?.i ?? 0} size={36} />
              <div>
                <strong>
                  藍魚：
                  <button type="button" className="fx-link-fish fx-link-inline" onClick={() => openFish(b.fish)}>
                    {data.items[b.fish]?.n}
                  </button>
                </strong>
                <p className="muted">
                  {o.stops[r.s[b.stop][0]]?.n}的幻海流（{VOYAGE_TIME_LABEL[r.s[b.stop][1]]}）
                </p>
              </div>
            </div>
          ))}
        </section>
      )}

      {r.s.map(([stopId, time], i) => {
        const stop = o.stops[stopId];
        return (
          <section key={i} className="fx-card fx-route-stop" aria-labelledby={`fx-stop-${i}`}>
            <h3 className="fx-route-stop-title" id={`fx-stop-${i}`}>
              <span className="fx-route-stop-no">{i + 1}</span>
              {stop.n}
              <VoyageTimeIcon time={time} size={16} />
              <span className="muted">{VOYAGE_TIME_LABEL[time]}</span>
            </h3>
            <StopFishTable data={data} index={index} spotId={stop.m} title="一般" time={time} route={r.a ?? []} openFish={openFish} />
            {stop.s > 0 && <StopFishTable data={data} index={index} spotId={stop.s} title="幻海流" time={time} route={r.a ?? []} openFish={openFish} />}
          </section>
        );
      })}
    </div>
  );
}

function StopFishTable({
  data,
  index,
  spotId,
  title,
  time,
  route,
  openFish,
}: {
  data: FishingData;
  index: FishIndex;
  spotId: number;
  title: string;
  time: number;
  route: number[];
  openFish: (id: number) => void;
}) {
  const fish = (data.spots[spotId]?.f ?? []).map((id) => index.fishById.get(id)).filter((f): f is Fish => !!f);
  return (
    <div className="fx-stop-table">
      <h4>{title}</h4>
      <div className="fx-voyage-scroll">
        <table className="fx-table fx-ocean-fish">
          <thead>
            <tr>
              <th scope="col">魚</th>
              <th scope="col">釣餌</th>
              <th scope="col">竿型</th>
              <th scope="col">提鉤</th>
              <th scope="col">出現時段</th>
            </tr>
          </thead>
          <tbody>
            {fish.map((f) => {
              const here = (f.m ?? []).filter((m) => m[0] === spotId);
              const baits = [...new Set(here.map((m) => m[1]))];
              const tug = here.find((m) => m[2])?.[2] || f.tug;
              const hook = here.find((m) => m[3])?.[3] || f.h;
              const ok = availableAt(f.ot, time);
              return (
                <tr key={f.id} className={ok ? undefined : 'is-unavailable'}>
                  <td>
                    <button type="button" className="fx-link-fish" onClick={() => openFish(f.id)}>
                      <GameIcon icon={data.items[f.id]?.i ?? 0} size={28} label={data.items[f.id]?.n} />
                      <span>
                        {data.items[f.id]?.n}
                        {f.os ? <span className="stars">{'★'.repeat(f.os)}</span> : null}
                      </span>
                    </button>
                    {f.os === 5 && <span className="badge badge-crystal">藍魚</span>}
                    {f.oa && route.includes(f.oa) && <span className="badge badge-gold">{data.ocean!.ach[f.oa]?.n}</span>}
                  </td>
                  <td>
                    <span className="fx-ocean-baits">
                      {baits.map((b) => (
                        <span key={b} title={data.items[b]?.n}>
                          <GameIcon icon={data.items[b]?.i ?? 0} size={24} label={data.items[b]?.n} />
                        </span>
                      ))}
                    </span>
                  </td>
                  <td>{tug ? <TugBadge tug={tug} /> : <span className="muted">—</span>}</td>
                  <td>{hook ? HOOK_LABEL[hook] : <span className="muted">—</span>}</td>
                  <td>
                    {f.ot?.length ? (
                      <span className={ok ? undefined : 'muted'}>
                        {f.ot.map((t) => OCEAN_TIME_LABEL[t]).join('、')}
                        {!ok && '（此時段不會出現）'}
                      </span>
                    ) : (
                      <span className="muted">不限</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
