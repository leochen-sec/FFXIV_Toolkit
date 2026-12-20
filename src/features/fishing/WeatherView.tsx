import { Search, Star, X } from 'lucide-react';
import { useDeferredValue, useId, useMemo, useState } from 'react';
import { GameIcon } from '../../components/ui';
import { PERIOD_MS, formatEt, periodStart, weatherAt } from './eorzea';
import { formatClock, formatDay, formatDuration, formatEtHour } from './format';
import { useNow } from './hooks';
import type { FishingState } from './state';
import type { Fish, FishingData, Zone } from './types';
import type { FishIndex } from './useFishingData';
import { findWindows } from './windows';

const COLS = 8; // 前一時段 + 目前 + 之後 6 個

interface Props {
  data: FishingData;
  index: FishIndex;
  state: FishingState;
  toggleZone: (id: number) => void;
}

interface ZoneEntry {
  id: number;
  zone: Zone;
}

export function WeatherView({ data, index, state, toggleZone }: Props) {
  const now = useNow(1000);
  const period = periodStart(now);
  const [region, setRegion] = useState('');
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());

  const zones = useMemo<ZoneEntry[]>(
    () => index.zoneOrder.filter((id) => data.zones[id].w?.length).map((id) => ({ id, zone: data.zones[id] })),
    [data, index],
  );
  const regions = useMemo(() => [...new Set(zones.map((z) => z.zone.r))], [zones]);
  const pinned = useMemo(() => new Set(state.weatherZones), [state.weatherZones]);

  const periods = useMemo(() => Array.from({ length: COLS }, (_, i) => period + (i - 1) * PERIOD_MS), [period]);

  const shown = zones.filter((z) => {
    if (region === '__pinned') return pinned.has(z.id);
    if (region && z.zone.r !== region) return false;
    if (q && !z.zone.n.toLowerCase().includes(q) && !z.zone.r.toLowerCase().includes(q)) return false;
    return true;
  });
  // 釘選的地區排在最前面
  const ordered = [...shown.filter((z) => pinned.has(z.id)), ...shown.filter((z) => !pinned.has(z.id))];
  let lastRegion = '';

  return (
    <div className="fx-weather">
      <section className="fx-card" aria-labelledby="fx-forecast-title">
        <div className="fx-card-head">
          <h2 className="fx-card-title" id="fx-forecast-title">
            天氣預報
          </h2>
          <span className="pane-count">每 23 分 20 秒（艾歐澤亞 8 小時）變換一次</span>
        </div>
        <div className="fx-toolbar">
          <label className="search fx-search">
            <Search className="search-icon" size={16} aria-hidden="true" />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋地區" aria-label="搜尋地區" />
            {query && (
              <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="清除搜尋">
                <X size={16} />
              </button>
            )}
          </label>
          <label className="fx-select">
            <span className="sr-only">大區域</span>
            <select value={region} onChange={(e) => setRegion(e.target.value)}>
              <option value="">全部區域</option>
              <option value="__pinned">只看已釘選（{pinned.size}）</option>
              {regions.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="fx-forecast-scroll">
          <table className="fx-forecast">
            <thead>
              <tr>
                <th scope="col" className="fx-forecast-zone">
                  地區
                </th>
                {periods.map((p, i) => (
                  <th key={p} scope="col" className={i === 1 ? 'is-now' : i === 0 ? 'is-prev' : undefined}>
                    <span className="fx-forecast-lt">{i === 1 ? '現在' : formatClock(p)}</span>
                    <span className="fx-forecast-et">ET {formatEt(p)}</span>
                    {i === 1 && <span className="fx-forecast-left">剩 {formatDuration(p + PERIOD_MS - now)}</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ordered.map(({ id, zone }) => {
                const isPinned = pinned.has(id);
                const header = !isPinned && zone.r !== lastRegion && !region;
                if (!isPinned) lastRegion = zone.r;
                return [
                  header ? (
                    <tr key={`r-${zone.r}`} className="fx-forecast-region">
                      <th colSpan={COLS + 1} scope="colgroup">
                        {zone.r}
                      </th>
                    </tr>
                  ) : null,
                  <tr key={id} className={isPinned ? 'is-pinned' : undefined}>
                    <th scope="row" className="fx-forecast-zone">
                      <button
                        type="button"
                        className={`fx-star ${isPinned ? 'is-on' : ''}`}
                        onClick={() => toggleZone(id)}
                        aria-pressed={isPinned}
                        aria-label={isPinned ? `取消釘選${zone.n}` : `釘選${zone.n}`}
                        title={isPinned ? '取消釘選' : '釘選到最上方'}
                      >
                        <Star size={14} />
                      </button>
                      <span>{zone.n}</span>
                    </th>
                    {periods.map((p, i) => {
                      const w = weatherAt(zone.w, p);
                      const name = data.weathers[w]?.n ?? '';
                      return (
                        <td key={p} className={i === 1 ? 'is-now' : i === 0 ? 'is-prev' : undefined}>
                          <span className="fx-forecast-cell" title={name}>
                            <GameIcon icon={data.weathers[w]?.i ?? 0} size={24} label={name} className="is-weather" />
                            <span className="fx-forecast-name">{name}</span>
                          </span>
                        </td>
                      );
                    })}
                  </tr>,
                ];
              })}
            </tbody>
          </table>
          {ordered.length === 0 && <p className="fx-empty">{region === '__pinned' ? '還沒有釘選地區，點地區名稱前的星號即可釘選。' : '找不到符合的地區。'}</p>}
        </div>
      </section>

      <WeatherFinder data={data} zones={zones} now={now} />
    </div>
  );
}

/** 天氣條件搜尋：指定地區、天氣、前一時段天氣與時間，列出接下來符合的時段 */
function WeatherFinder({ data, zones, now }: { data: FishingData; zones: ZoneEntry[]; now: number }) {
  const [zoneId, setZoneId] = useState(() => zones[0]?.id ?? 0);
  const [wx, setWx] = useState<number[]>([]);
  const [prev, setPrev] = useState<number[]>([]);
  const [start, setStart] = useState(0);
  const [end, setEnd] = useState(24);
  const ids = { zone: useId(), start: useId(), end: useId() };
  const zone = data.zones[zoneId];
  const possible = useMemo(() => [...new Set(zone?.w?.map(([w]) => w) ?? [])], [zone]);
  const minute = Math.floor(now / 60_000);

  const results = useMemo(() => {
    if (!zone?.w) return [];
    const probe: Fish = { id: 0, s: [], v: 0 };
    if (start !== 0 || end !== 24) probe.t = [start, end];
    if (wx.length) probe.w = wx;
    if (prev.length) probe.pw = prev;
    return findWindows(probe, zone.w, minute * 60_000, 8);
  }, [zone, wx, prev, start, end, minute]);

  const regions = useMemo(() => {
    const m = new Map<string, ZoneEntry[]>();
    for (const z of zones) {
      if (!m.has(z.zone.r)) m.set(z.zone.r, []);
      m.get(z.zone.r)!.push(z);
    }
    return [...m];
  }, [zones]);

  const chips = (selected: number[], set: (v: number[]) => void, label: string) => (
    <div className="fx-chips" role="group" aria-label={label}>
      {possible.map((w) => {
        const on = selected.includes(w);
        return (
          <button
            key={w}
            type="button"
            className="fx-chip fx-chip-weather"
            aria-pressed={on}
            onClick={() => set(on ? selected.filter((x) => x !== w) : [...selected, w])}
          >
            <GameIcon icon={data.weathers[w]?.i ?? 0} size={20} className="is-weather" />
            {data.weathers[w]?.n}
          </button>
        );
      })}
    </div>
  );

  const hours = Array.from({ length: 25 }, (_, h) => h);
  const nothing = !wx.length && !prev.length && start === 0 && end === 24;

  return (
    <section className="fx-card" aria-labelledby="fx-finder-title">
      <div className="fx-card-head">
        <h2 className="fx-card-title" id="fx-finder-title">
          天氣條件搜尋
        </h2>
        <span className="pane-count">找出指定天氣（與前一時段天氣、時間）下次出現的時間</span>
      </div>
      <div className="fx-finder">
        <div className="fx-field">
          <label htmlFor={ids.zone}>地區</label>
          <select
            id={ids.zone}
            className="fx-input"
            value={zoneId}
            onChange={(e) => {
              setZoneId(Number(e.target.value));
              setWx([]);
              setPrev([]);
            }}
          >
            {regions.map(([r, list]) => (
              <optgroup key={r} label={r}>
                {list.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.zone.n}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="fx-field">
          <span className="fx-field-label">前一時段天氣（可複選）</span>
          {chips(prev, setPrev, '前一時段天氣')}
        </div>
        <div className="fx-field">
          <span className="fx-field-label">天氣（可複選）</span>
          {chips(wx, setWx, '天氣')}
        </div>
        <div className="fx-field fx-field-row">
          <span className="fx-field-label">艾歐澤亞時間</span>
          <label className="sr-only" htmlFor={ids.start}>
            開始
          </label>
          <select id={ids.start} className="fx-input" value={start} onChange={(e) => setStart(Number(e.target.value))}>
            {hours.slice(0, 24).map((h) => (
              <option key={h} value={h}>
                {formatEtHour(h)}
              </option>
            ))}
          </select>
          <span aria-hidden="true">–</span>
          <label className="sr-only" htmlFor={ids.end}>
            結束
          </label>
          <select id={ids.end} className="fx-input" value={end} onChange={(e) => setEnd(Number(e.target.value))}>
            {hours.slice(1).map((h) => (
              <option key={h} value={h}>
                {formatEtHour(h)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="fx-finder-results">
        {nothing ? (
          <p className="muted">選擇天氣、前一時段天氣或時間範圍後，這裡會列出接下來符合的時段。</p>
        ) : results.length === 0 ? (
          <p className="muted">130 天內找不到符合條件的時段，請放寬條件。</p>
        ) : (
          <table className="fx-table">
            <thead>
              <tr>
                <th scope="col">開始（本地時間）</th>
                <th scope="col">持續</th>
                <th scope="col">倒數</th>
              </tr>
            </thead>
            <tbody>
              {results.map((w) => {
                const active = w.start <= now && now < w.end;
                return (
                  <tr key={w.start} className={active ? 'is-active' : undefined}>
                    <td>
                      <span className="fx-day">{formatDay(w.start, now)}</span> {formatClock(w.start)}
                      <span className="muted"> · ET {formatEt(w.start)}</span>
                    </td>
                    <td>{formatDuration(w.end - w.start)}</td>
                    <td>{active ? <span className="badge badge-success">進行中</span> : `${formatDuration(w.start - now)}後`}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
