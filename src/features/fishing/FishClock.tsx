// 釣魚時鐘（比照魚糕）：列表／簡易列表／時間軸／卡片／簡易卡片五種顯示模式，右側篩選面板
import { Box, ChartGantt, Check, Crown, ExternalLink, Filter, Grid3x3, LayoutGrid, List, Pin, PinOff, Rows3, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { EXPANSIONS, formatClock, formatDuration, formatPatch, oceanTimeText } from './format';
import { downtimeOf, useNow } from './hooks';
import { oceanWindows } from './ocean';
import { CatchPath, Conditions, FishIcon, StatusText } from './parts';
import { spotHash } from './route';
import type { ClockMode, FishingState } from './state';
import type { Fish, FishingData } from './types';
import type { FishIndex } from './useFishingData';
import { findWindows, isConditional, type FishStatus } from './windows';

const PAGE = 50;

const MODES: { value: ClockMode; label: string; icon: typeof Rows3 }[] = [
  { value: 'table', label: '列表模式', icon: Rows3 },
  { value: 'simple', label: '簡易列表模式', icon: List },
  { value: 'timeline', label: '時間軸模式', icon: ChartGantt },
  { value: 'card', label: '卡片模式', icon: LayoutGrid },
  { value: 'mini', label: '簡易卡片模式', icon: Grid3x3 },
];

/** 篩選選項（比照魚糕的篩選條件） */
const FILTER_GROUPS: { title: string; options: { key: string; label: string }[] }[] = [
  {
    title: '魚類',
    options: [
      { key: 'f:fish', label: '釣魚' },
      { key: 'f:ocean', label: '出海垂釣' },
    ],
  },
  {
    title: '種類',
    options: [
      { key: 'k:normal', label: '普通魚' },
      { key: 'k:big', label: '魚王' },
      { key: 'k:legend', label: '魚皇' },
      { key: 'k:oceanRare', label: '海釣稀有魚' },
      { key: 'k:oceanLegend', label: '海釣傳說魚' },
    ],
  },
  {
    title: '限制條件',
    options: [
      { key: 'c:timed', label: '時間／天氣' },
      { key: 'c:always', label: '常駐' },
    ],
  },
  {
    title: '完成狀態',
    options: [
      { key: 's:done', label: '已完成' },
      { key: 's:todo', label: '未完成' },
    ],
  },
  {
    title: '捕獲方式',
    options: [
      { key: 'm:rod', label: '釣魚' },
      { key: 'm:spear', label: '刺魚' },
    ],
  },
];

interface Props {
  data: FishingData;
  index: FishIndex;
  state: FishingState;
  setClock: (fn: (c: FishingState['clock']) => FishingState['clock']) => void;
  toggleCaught: (id: number) => void;
  togglePinned: (id: number) => void;
  statusOf: (f: Fish, now: number) => FishStatus;
  openFish: (id: number) => void;
}

interface Row {
  f: Fish;
  st: FishStatus;
  ocean: boolean;
}

const kindOf = (f: Fish) => (f.leg ? 'legend' : f.big ? 'big' : f.os === 5 ? 'oceanLegend' : f.os === 4 ? 'oceanRare' : 'normal');

/** 排序：可釣中（先結束的在前）→ 即將出現（先開始的在前）→ 常駐 → 找不到時段 */
function sortKey(r: Row): [number, number] {
  if (r.st.window) return r.st.open ? [0, r.st.window.end] : [1, r.st.window.start];
  if (!isConditional(r.f) && !r.ocean) return [2, r.f.v];
  return [3, 0];
}

export function FishClock({ data, index, state, setClock, toggleCaught, togglePinned, statusOf, openFish }: Props) {
  const now = useNow(1000);
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const [limit, setLimit] = useState(PAGE);
  const [filterOpen, setFilterOpen] = useState(false);
  const { mode } = state.clock;
  const off = useMemo(() => new Set(state.clock.off), [state.clock.off]);
  const caught = useMemo(() => new Set(state.caught), [state.caught]);
  const pinned = useMemo(() => new Set(state.pinned), [state.pinned]);

  // 篩選（不含時間；時間每秒變動，排序另外做）
  const pool = useMemo(
    () =>
      data.fish.filter((f) => {
        const ocean = index.isOcean(f);
        if (off.has(`v:${f.v}`)) return false;
        if (off.has(ocean ? 'f:ocean' : 'f:fish')) return false;
        if (off.has(`k:${kindOf(f)}`)) return false;
        if (off.has(isConditional(f) || ocean ? 'c:timed' : 'c:always')) return false;
        if (off.has(caught.has(f.id) ? 's:done' : 's:todo')) return false;
        if (off.has(f.gig ? 'm:spear' : 'm:rod')) return false;
        if (q && !index.searchText.get(f.id)?.includes(q)) return false;
        return true;
      }),
    [data, index, off, caught, q],
  );

  const toRows = (list: Fish[]) =>
    list
      .map((f) => ({ f, st: statusOf(f, now), ocean: index.isOcean(f) }))
      .map((r) => ({ r, k: sortKey(r) }))
      .sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.r.f.id - b.r.f.id)
      .map((x) => x.r);

  const pinnedRows = toRows(state.pinned.map((id) => index.fishById.get(id)).filter((f): f is Fish => !!f));
  const rows = toRows(pool.filter((f) => !pinned.has(f.id)));
  const openCount = rows.filter((r) => r.st.open).length;

  const view = (list: Row[]) => {
    const common = { data, index, rows: list, now, caught, pinned, toggleCaught, togglePinned, openFish };
    if (mode === 'timeline') return <TimelineView {...common} />;
    if (mode === 'card' || mode === 'mini') return <CardView {...common} mini={mode === 'mini'} />;
    return <TableView {...common} simple={mode === 'simple'} />;
  };

  return (
    <div className="fx-clock2">
      <div className="fx-clock-bar">
        <div className="fx-modes" role="group" aria-label="顯示模式">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              className="fx-mode"
              aria-pressed={mode === m.value}
              aria-label={m.label}
              title={m.label}
              onClick={() => setClock((c) => ({ ...c, mode: m.value }))}
            >
              <m.icon size={16} aria-hidden="true" />
            </button>
          ))}
        </div>
        <label className="search fx-search">
          <Search className="search-icon" size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="搜尋魚名、釣場或地區"
            aria-label="搜尋魚名、釣場或地區"
          />
          {query && (
            <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="清除搜尋">
              <X size={16} />
            </button>
          )}
        </label>
        <button type="button" className="btn btn-primary btn-sm fx-filter-btn" onClick={() => setFilterOpen(true)} aria-haspopup="dialog">
          <Filter size={15} aria-hidden="true" />
          篩選
          {off.size > 0 && <span className="fx-filter-count">{off.size}</span>}
        </button>
      </div>

      {pinnedRows.length > 0 && (
        <section className="fx-section" aria-labelledby="fx-pinned">
          <h2 className="fx-section-title" id="fx-pinned">
            <Pin size={14} aria-hidden="true" /> 釘選列表 <span className="pane-count">{pinnedRows.length}</span>
          </h2>
          {view(pinnedRows)}
        </section>
      )}

      <section className="fx-section" aria-labelledby="fx-all">
        <h2 className="fx-section-title" id="fx-all">
          普通列表
          <span className="pane-count">
            {rows.length} 種 · 可釣 {openCount}
          </span>
        </h2>
        {rows.length === 0 ? (
          <div className="fx-empty">
            <p>沒有符合篩選條件的魚。</p>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => {
                setQuery('');
                setClock((c) => ({ ...c, off: [] }));
              }}
            >
              清除篩選
            </button>
          </div>
        ) : (
          <>
            {view(rows.slice(0, limit))}
            {rows.length > limit && (
              <button type="button" className="btn btn-ghost fx-more" onClick={() => setLimit((n) => n + PAGE * 2)}>
                載入更多（還有 {rows.length - limit} 種）
              </button>
            )}
          </>
        )}
      </section>

      {filterOpen && (
        <FilterPanel
          data={data}
          off={off}
          setOff={(next) => {
            setClock((c) => ({ ...c, off: [...next] }));
            setLimit(PAGE);
          }}
          onClose={() => setFilterOpen(false)}
        />
      )}
    </div>
  );
}

interface ViewProps {
  data: FishingData;
  index: FishIndex;
  rows: Row[];
  now: number;
  caught: Set<number>;
  pinned: Set<number>;
  toggleCaught: (id: number) => void;
  togglePinned: (id: number) => void;
  openFish: (id: number) => void;
}

/* ---------- 共用的小元件 ---------- */
function Actions({
  fish,
  name,
  caught,
  pinned,
  toggleCaught,
  togglePinned,
}: {
  fish: Fish;
  name: string;
  caught: boolean;
  pinned: boolean;
  toggleCaught: (id: number) => void;
  togglePinned: (id: number) => void;
}) {
  return (
    <span className="fx-actions">
      <button
        type="button"
        className={`fx-icon-btn ${pinned ? 'is-on' : ''}`}
        onClick={() => togglePinned(fish.id)}
        aria-pressed={pinned}
        aria-label={pinned ? `取消釘選${name}` : `釘選${name}`}
        title={pinned ? '取消釘選' : '釘選'}
      >
        {pinned ? <PinOff size={15} /> : <Pin size={15} />}
      </button>
      <label className="fx-caught" title={caught ? '取消已釣到' : '標記為已釣到'}>
        <input type="checkbox" checked={caught} onChange={() => toggleCaught(fish.id)} aria-label={`${name}：已釣到`} />
        <span className="fx-caught-circle" aria-hidden="true">
          {caught && <Check size={12} />}
        </span>
      </label>
    </span>
  );
}

function NameCell({ data, fish, openFish }: { data: FishingData; fish: Fish; openFish: (id: number) => void }) {
  const name = data.items[fish.id]?.n ?? `#${fish.id}`;
  return (
    <button type="button" className="fx-cname" onClick={() => openFish(fish.id)} aria-label={`${name}：查看詳細資料`}>
      <FishIcon data={data} id={fish.id} size={36} />
      <span className="fx-cname-text">
        <span className="fx-cname-name">
          {name}
          {fish.big && <Crown size={13} className="fx-flag-big" aria-label={fish.leg ? '魚皇' : '魚王'} />}
          {fish.col && <Box size={13} className="fx-flag-col" aria-label="收藏品" />}
        </span>
        <span className="fx-patch">{formatPatch(fish.v)}</span>
      </span>
    </button>
  );
}

function SpotCell({ index, fish }: { index: FishIndex; fish: Fish }) {
  const spot = index.spotOf(fish);
  const zone = index.zoneOf(fish);
  return (
    <a
      className="fx-cspot"
      href={spotHash(fish.s[0])}
      target="_blank"
      rel="noopener"
      aria-label={`${spot.n}，${zone.n}（在新分頁開啟釣場資訊）`}
      title="在新分頁開啟釣場資訊"
    >
      <span className="fx-cspot-name">
        {spot.n}
        <ExternalLink size={11} aria-hidden="true" />
      </span>
      <span className="fx-cspot-zone">{zone.n}</span>
    </a>
  );
}

function Countdown({ row, now }: { row: Row; now: number }) {
  const { f, st, ocean } = row;
  if (!st.window && !isConditional(f) && !ocean) return <span className="status status-always">全天</span>;
  return <StatusText st={st} now={now} fish={f} />;
}

function DowntimeText({ data, index, row, now }: { data: FishingData; index: FishIndex; row: Row; now: number }) {
  const { f, ocean } = row;
  if (!isConditional(f) && !ocean) return <span className="muted">無</span>;
  const d = downtimeOf(f, index.ratesOf(f), now, ocean ? data : undefined);
  return d === undefined ? <span className="muted">—</span> : <strong>{formatDuration(d)}</strong>;
}

function ConditionCell({ data, row }: { data: FishingData; row: Row }) {
  return row.ocean ? <span className="muted">出海垂釣 · {oceanTimeText(row.f.ot)}</span> : <Conditions data={data} fish={row.f} />;
}

/* ---------- 列表／簡易列表 ---------- */
function TableView({ simple, ...p }: ViewProps & { simple: boolean }) {
  const { data, index, rows, now } = p;
  return (
    <div className="fx-ctable-scroll">
      <table className="fx-ctable">
        <thead>
          <tr>
            <th scope="col" className="fx-ctable-sticky fx-ctable-act">
              <span className="sr-only">釘選與已釣到</span>
            </th>
            <th scope="col" className="fx-ctable-sticky fx-ctable-name">
              名稱
            </th>
            <th scope="col">倒計時</th>
            <th scope="col">均休眠時長</th>
            <th scope="col">釣場</th>
            <th scope="col">捕獲方法</th>
            {!simple && <th scope="col">限制條件</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const name = data.items[r.f.id]?.n ?? `#${r.f.id}`;
            return (
              <tr key={r.f.id} className={`${r.st.open ? 'is-open' : ''} ${p.caught.has(r.f.id) ? 'is-caught' : ''}`}>
                <td className="fx-ctable-sticky fx-ctable-act">
                  <Actions
                    fish={r.f}
                    name={name}
                    caught={p.caught.has(r.f.id)}
                    pinned={p.pinned.has(r.f.id)}
                    toggleCaught={p.toggleCaught}
                    togglePinned={p.togglePinned}
                  />
                </td>
                <td className="fx-ctable-sticky fx-ctable-name">
                  <NameCell data={data} fish={r.f} openFish={p.openFish} />
                </td>
                <td className="fx-ctable-cd">
                  <Countdown row={r} now={now} />
                </td>
                <td className="fx-ctable-dt">
                  <DowntimeText data={data} index={index} row={r} now={now} />
                </td>
                <td>
                  <SpotCell index={index} fish={r.f} />
                </td>
                <td>
                  <CatchPath data={data} fish={r.f} fishById={index.fishById} size={simple ? 26 : 30} />
                </td>
                {!simple && (
                  <td>
                    <ConditionCell data={data} row={r} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- 時間軸 ---------- */
const TL_BEFORE = 20 * 60_000;
const TL_SPAN = 2 * 60 * 60_000;
const TL_TICK = 10 * 60_000;

function TimelineView(p: ViewProps) {
  const { data, index, rows, now } = p;
  const minute = Math.floor(now / 60_000);
  const start = minute * 60_000 - TL_BEFORE;
  const end = start + TL_SPAN;
  const ids = rows.map((r) => r.f.id).join(',');
  // 每分鐘重算一次可見列的時段（以列的 ID 與分鐘為準）
  const bars = useMemo(() => {
    const m = new Map<number, { start: number; end: number }[]>();
    for (const r of rows) {
      const f = r.f;
      let ws: { start: number; end: number }[];
      if (r.ocean) ws = oceanWindows(data, f.id, f.ot, start, 4);
      else if (isConditional(f)) ws = findWindows(f, index.ratesOf(f), start, 6);
      else ws = [{ start, end }];
      m.set(
        f.id,
        ws.filter((w) => w.end > start && w.start < end),
      );
    }
    return m;
  }, [data, index, ids, start, end]);
  const ticks: number[] = [];
  for (let t = Math.ceil(start / TL_TICK) * TL_TICK; t < end; t += TL_TICK) ticks.push(t);
  const pos = (t: number) => `${((Math.min(Math.max(t, start), end) - start) / TL_SPAN) * 100}%`;
  return (
    <div className="fx-tl">
      <div className="fx-tl-head" aria-hidden="true">
        <span className="fx-tl-name" />
        <div className="fx-tl-axis">
          {ticks.map((t) => (
            <span key={t} className="fx-tl-tick" style={{ left: pos(t) }}>
              {formatClock(t)}
            </span>
          ))}
        </div>
      </div>
      <ul className="fx-tl-rows">
        {rows.map((r) => {
          const list = bars.get(r.f.id) ?? [];
          return (
            <li key={r.f.id} className={`fx-tl-row ${r.st.open ? 'is-open' : ''}`}>
              <span className="fx-tl-name">
                <NameCell data={data} fish={r.f} openFish={p.openFish} />
              </span>
              <div className="fx-tl-track">
                <span className="sr-only">
                  {list.length ? list.map((w) => `${formatClock(w.start)} 到 ${formatClock(w.end)}`).join('、') : '這段時間不會出現'}
                </span>
                {ticks.map((t) => (
                  <span key={t} className="fx-tl-grid" style={{ left: pos(t) }} aria-hidden="true" />
                ))}
                {list.map((w) => (
                  <span
                    key={w.start}
                    className={`fx-tl-bar ${w.start <= now && now < w.end ? 'is-now' : ''}`}
                    style={{ left: pos(w.start), right: `calc(100% - ${pos(w.end)})` }}
                    title={`${formatClock(w.start)} – ${formatClock(w.end)}`}
                    aria-hidden="true"
                  />
                ))}
                <span className="fx-tl-now" style={{ left: pos(now) }} aria-hidden="true" />
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ---------- 卡片／簡易卡片 ---------- */
function CardView({ mini, ...p }: ViewProps & { mini: boolean }) {
  const { data, index, rows, now } = p;
  return (
    <ul className={`fx-cards ${mini ? 'is-mini' : ''}`}>
      {rows.map((r) => {
        const name = data.items[r.f.id]?.n ?? `#${r.f.id}`;
        const w = r.st.window;
        const progress = w && r.st.open ? (w.end - now) / (w.end - w.start) : undefined;
        return (
          <li key={r.f.id} className={`fx-card2 ${r.st.open ? 'is-open' : ''} ${p.caught.has(r.f.id) ? 'is-caught' : ''}`}>
            {progress !== undefined && <span className="fx-card2-bar" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />}
            <div className="fx-card2-cd">
              <Countdown row={r} now={now} />
            </div>
            <div className="fx-card2-head">
              <NameCell data={data} fish={r.f} openFish={p.openFish} />
              <Actions
                fish={r.f}
                name={name}
                caught={p.caught.has(r.f.id)}
                pinned={p.pinned.has(r.f.id)}
                toggleCaught={p.toggleCaught}
                togglePinned={p.togglePinned}
              />
            </div>
            <div className="fx-card2-spot">
              <SpotCell index={index} fish={r.f} />
            </div>
            <div className="fx-card2-path">
              <CatchPath data={data} fish={r.f} fishById={index.fishById} size={mini ? 24 : 32} />
            </div>
            {!mini && (
              <div className="fx-card2-foot">
                <ConditionCell data={data} row={r} />
                <span className="fx-card2-dt">
                  <DowntimeText data={data} index={index} row={r} now={now} />
                </span>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- 篩選面板（右側） ---------- */
const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

function FilterPanel({ data, off, setOff, onClose }: { data: FishingData; off: Set<string>; setOff: (next: Set<string>) => void; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      const el = opener.current;
      if (el instanceof HTMLElement && el.isConnected) el.focus({ preventScroll: true });
    };
  }, [onClose]);
  const trapTab = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  // 各資料片的版本（依資料中實際出現的版本）
  const patches = useMemo(() => {
    const m = new Map<number, number[]>();
    for (const f of data.fish) {
      const ex = Math.floor(f.v);
      if (!m.has(ex)) m.set(ex, []);
      if (!m.get(ex)!.includes(f.v)) m.get(ex)!.push(f.v);
    }
    for (const list of m.values()) list.sort((a, b) => a - b);
    return m;
  }, [data]);

  const toggle = (keys: string[]) => {
    const next = new Set(off);
    const allOn = keys.every((k) => !off.has(k));
    for (const k of keys) {
      if (allOn) next.add(k);
      else next.delete(k);
    }
    setOff(next);
  };

  return createPortal(
    <>
      <div className="fx-scrim" aria-hidden="true" onClick={onClose} />
      <div ref={panel} className="fx-filter" role="dialog" aria-modal="true" aria-labelledby="fx-filter-title" tabIndex={-1} onKeyDown={trapTab}>
        <div className="fx-filter-head">
          <h2 id="fx-filter-title">篩選條件</h2>
          <button type="button" className="icon-btn icon-btn-sm" onClick={onClose} aria-label="關閉">
            <X size={18} />
          </button>
        </div>

        <section className="fx-filter-group" aria-label="版本">
          <h3>版本</h3>
          {[...EXPANSIONS].reverse().map((e) => {
            const list = patches.get(e.v) ?? [];
            const keys = list.map((v) => `v:${v}`);
            if (!keys.length) return null;
            const allOn = keys.every((k) => !off.has(k));
            return (
              <div key={e.v} className="fx-filter-row">
                <div className="fx-filter-seg">
                  {list.map((v) => (
                    <button key={v} type="button" className="fx-filter-opt" aria-pressed={!off.has(`v:${v}`)} onClick={() => toggle([`v:${v}`])}>
                      {formatPatch(v)}
                    </button>
                  ))}
                </div>
                <button type="button" className="fx-filter-opt fx-filter-all" aria-pressed={allOn} onClick={() => toggle(keys)} title={e.name}>
                  {e.label}
                </button>
              </div>
            );
          })}
        </section>

        {FILTER_GROUPS.map((g) => (
          <section key={g.title} className="fx-filter-group" aria-label={g.title}>
            <h3>{g.title}</h3>
            <div className="fx-filter-seg">
              {g.options.map((o) => (
                <button key={o.key} type="button" className="fx-filter-opt" aria-pressed={!off.has(o.key)} onClick={() => toggle([o.key])}>
                  {o.label}
                </button>
              ))}
            </div>
          </section>
        ))}

        <div className="fx-filter-foot">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOff(new Set())}>
            全部顯示
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
            完成
          </button>
        </div>
      </div>
    </>,
    document.body,
  );
}
