import { Check, ExternalLink, Pin, PinOff, Search, X } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { Segmented } from '../../components/ui';
import { EXPANSIONS, expansionOf, formatDuration, formatPatch, oceanTimeText } from './format';
import { downtimeOf, useNow } from './hooks';
import { BaitChain, Conditions, FishIcon, FishTags, StatusText } from './parts';
import { spotHash } from './route';
import type { ClockScope, FishingState } from './state';
import type { Fish, FishingData } from './types';
import type { FishIndex } from './useFishingData';
import { isConditional, type FishStatus } from './windows';

const PAGE = 40;

const SCOPES: { value: ClockScope; label: string }[] = [
  { value: 'timed', label: '限時魚' },
  { value: 'big', label: '魚王' },
  { value: 'col', label: '收藏品' },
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

/** 排序：可釣中（先結束的在前）→ 即將出現（先開始的在前）→ 隨時可釣 → 找不到時段 */
function sortKey(f: Fish, st: FishStatus): [number, number] {
  if (!isConditional(f)) return [2, 0];
  if (!st.window) return [3, 0];
  return st.open ? [0, st.window.end] : [1, st.window.start];
}

export function FishClock({ data, index, state, setClock, toggleCaught, togglePinned, statusOf, openFish }: Props) {
  const now = useNow(1000);
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const [limit, setLimit] = useState(PAGE);
  const { scope, exps, hideCaught } = state.clock;
  const caught = useMemo(() => new Set(state.caught), [state.caught]);

  // 篩選（不含時間，時間每秒變動，排序另外做）
  const pool = useMemo(() => {
    const expSet = new Set(exps);
    return data.fish.filter((f) => {
      if (!f.k || index.isOcean(f)) return false;
      if (scope === 'timed' && !isConditional(f)) return false;
      if (scope === 'big' && !f.big) return false;
      if (scope === 'col' && !f.col) return false;
      if (expSet.size && !expSet.has(expansionOf(f))) return false;
      if (q && !index.searchText.get(f.id)?.includes(q)) return false;
      return true;
    });
  }, [data, index, scope, exps, q]);

  const pinnedSet = useMemo(() => new Set(state.pinned), [state.pinned]);
  const sorted = (list: Fish[]) =>
    list
      .map((f) => ({ f, st: statusOf(f, now) }))
      .map((x) => ({ ...x, key: sortKey(x.f, x.st) }))
      .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.f.id - b.f.id);

  const pinned = sorted(state.pinned.map((id) => index.fishById.get(id)).filter((f): f is Fish => !!f));
  const visible = pool.filter((f) => !pinnedSet.has(f.id) && !(hideCaught && caught.has(f.id)));
  const rows = sorted(visible);
  const openCount = rows.filter((r) => r.st.open).length;
  const hiddenCaught = hideCaught ? pool.filter((f) => caught.has(f.id) && !pinnedSet.has(f.id)).length : 0;

  const row = ({ f, st }: { f: Fish; st: FishStatus }) => (
    <FishRow
      key={f.id}
      data={data}
      index={index}
      fish={f}
      st={st}
      now={now}
      caught={caught.has(f.id)}
      pinned={pinnedSet.has(f.id)}
      toggleCaught={toggleCaught}
      togglePinned={togglePinned}
      openFish={openFish}
    />
  );

  const filtered = scope !== 'timed' || exps.length > 0 || q !== '' || hideCaught;

  return (
    <div className="fx-clock">
      <div className="fx-toolbar">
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
        <Segmented
          label="範圍"
          value={scope}
          onChange={(v) => {
            setClock((c) => ({ ...c, scope: v }));
            setLimit(PAGE);
          }}
          options={SCOPES.map((s) => ({ value: s.value, label: s.label }))}
        />
        <div className="fx-chips" role="group" aria-label="版本">
          {EXPANSIONS.map((e) => {
            const on = exps.includes(e.v);
            return (
              <button
                key={e.v}
                type="button"
                className="fx-chip"
                aria-pressed={on}
                title={e.name}
                onClick={() => {
                  setClock((c) => ({ ...c, exps: on ? c.exps.filter((x) => x !== e.v) : [...c.exps, e.v].sort() }));
                  setLimit(PAGE);
                }}
              >
                {e.label}
              </button>
            );
          })}
        </div>
        <label className="switch">
          <input type="checkbox" checked={hideCaught} onChange={(e) => setClock((c) => ({ ...c, hideCaught: e.target.checked }))} />
          <span className="switch-track" aria-hidden="true" />
          隱藏已釣到
        </label>
      </div>

      {pinned.length > 0 && (
        <section className="fx-section" aria-labelledby="fx-pinned">
          <h2 className="fx-section-title" id="fx-pinned">
            <Pin size={14} aria-hidden="true" /> 釘選 <span className="pane-count">{pinned.length}</span>
          </h2>
          <div className="fx-list">{pinned.map(row)}</div>
        </section>
      )}

      <section className="fx-section" aria-labelledby="fx-all">
        <h2 className="fx-section-title" id="fx-all">
          {SCOPES.find((s) => s.value === scope)?.label}
          <span className="pane-count">
            {rows.length} 種{scope !== 'col' || openCount ? ` · 可釣 ${openCount}` : ''}
            {hiddenCaught > 0 && ` · 已隱藏 ${hiddenCaught} 種已釣到`}
          </span>
        </h2>
        {rows.length === 0 ? (
          <div className="fx-empty">
            <p>沒有符合條件的魚。</p>
            {filtered && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setQuery('');
                  setClock((c) => ({ ...c, scope: 'timed', exps: [], hideCaught: false }));
                }}
              >
                清除篩選
              </button>
            )}
          </div>
        ) : (
          <>
            <div className="fx-list">{rows.slice(0, limit).map(row)}</div>
            {rows.length > limit && (
              <button type="button" className="btn btn-ghost fx-more" onClick={() => setLimit((n) => n + PAGE * 2)}>
                顯示更多（還有 {rows.length - limit} 種）
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}

/** 一條魚的列：狀態、條件、釣場、釣法。showSpot 為 false 時不顯示釣場欄（釣場頁使用） */
export function FishRow({
  data,
  index,
  fish,
  st,
  now,
  caught,
  pinned,
  toggleCaught,
  togglePinned,
  openFish,
  showSpot = true,
}: {
  data: FishingData;
  index: FishIndex;
  fish: Fish;
  st: FishStatus;
  now: number;
  caught: boolean;
  pinned: boolean;
  toggleCaught: (id: number) => void;
  togglePinned: (id: number) => void;
  openFish: (id: number) => void;
  showSpot?: boolean;
}) {
  const name = data.items[fish.id]?.n ?? `#${fish.id}`;
  const spot = index.spotOf(fish);
  const zone = index.zoneOf(fish);
  // 出海垂釣的魚依航線與時段出現，不適用時間／天氣倒數
  const ocean = index.isOcean(fish);
  const downtime = !ocean && isConditional(fish) ? downtimeOf(fish, index.ratesOf(fish), now) : undefined;
  return (
    <article className={`fx-row ${showSpot ? '' : 'no-spot'} ${st.open ? 'is-open' : ''} ${caught ? 'is-caught' : ''}`} aria-label={name}>
      <div className="fx-row-actions">
        <label className="check" title={caught ? '取消已釣到' : '標記為已釣到'}>
          <input type="checkbox" checked={caught} onChange={() => toggleCaught(fish.id)} aria-label={`${name}：已釣到`} />
          <span className="check-box" aria-hidden="true" />
        </label>
        <button
          type="button"
          className={`icon-btn icon-btn-sm fx-pin ${pinned ? 'is-on' : ''}`}
          onClick={() => togglePinned(fish.id)}
          aria-pressed={pinned}
          aria-label={pinned ? `取消釘選${name}` : `釘選${name}`}
          title={pinned ? '取消釘選' : '釘選到最上方'}
        >
          {pinned ? <PinOff size={15} /> : <Pin size={15} />}
        </button>
      </div>

      <button type="button" className="fx-row-fish" onClick={() => openFish(fish.id)} aria-label={`${name}：查看詳細資料`}>
        <FishIcon data={data} id={fish.id} size={40} />
        <span className="fx-row-name">
          <span className="fx-name">
            {name}
            {caught && <Check size={14} className="fx-caught-mark" aria-label="已釣到" />}
          </span>
          <span className="fx-row-sub">
            <span className="fx-patch">{formatPatch(fish.v)}</span>
            <FishTags data={data} fish={fish} compact />
          </span>
        </span>
      </button>

      <div className="fx-row-status">
        {ocean ? <span className="status status-always">出海垂釣時出現</span> : <StatusText st={st} now={now} fish={fish} />}
        {downtime !== undefined && <span className="status-downtime">平均休眠 {formatDuration(downtime)}</span>}
      </div>

      <div className="fx-row-cond">
        {ocean ? <span className="muted">出海垂釣 · {oceanTimeText(fish.ot)}</span> : <Conditions data={data} fish={fish} />}
      </div>

      {showSpot && (
        <a
          className="fx-row-spot"
          href={spotHash(fish.s[0])}
          target="_blank"
          rel="noopener"
          title="在新分頁開啟釣場資訊"
          aria-label={`${spot.n}，${zone.n}（在新分頁開啟釣場資訊）`}
        >
          <span className="fx-spot-name">
            {spot.n}
            <ExternalLink size={12} className="fx-spot-ext" aria-hidden="true" />
          </span>
          <span className="fx-zone-name">
            {zone.n}
            {spot.x !== undefined && (
              <span className="fx-coord">
                {' '}
                ({spot.x.toFixed(1)}, {spot.y?.toFixed(1)})
              </span>
            )}
          </span>
        </a>
      )}

      <div className="fx-row-bait">
        <BaitChain data={data} fish={fish} fishById={index.fishById} size={26} />
      </div>
    </article>
  );
}
