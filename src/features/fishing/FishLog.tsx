// 魚類圖鑑（釣魚筆記）：左側大區域 → 地區 → 釣場樹狀導覽，中間是釣場內容或成就進度，寬螢幕時右側顯示魚的詳細資料
import { Check, ChevronDown, ChevronsDownUp, ChevronsUpDown, Fish as FishIcon, List, PencilLine, Search, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { Segmented } from '../../components/ui';
import { FishDetailPanel } from './FishDetail';
import { spotHash } from './route';
import { SpotView } from './SpotView';
import type { FishingState, LogKind } from './state';
import type { AchievementSeries, Fish, FishingData, Spot } from './types';
import type { FishIndex } from './useFishingData';
import type { FishStatus } from './windows';

interface Props {
  data: FishingData;
  index: FishIndex;
  state: FishingState;
  setLog: (fn: (c: FishingState['log']) => FishingState['log']) => void;
  toggleCaught: (id: number) => void;
  setCaughtMany: (ids: number[], caught: boolean) => void;
  togglePinned: (id: number) => void;
  statusOf: (f: Fish, now: number) => FishStatus;
  openFish: (id: number) => void;
  closeFish: () => void;
  /** 選取的釣場 */
  spotId?: number;
  /** 開啟詳細資料的魚 */
  fishId?: number;
  /** 寬螢幕：詳細資料顯示在右側面板，而不是彈出 */
  wide: boolean;
}

interface SpotNode {
  id: number;
  spot: Spot;
  fish: number[];
}
interface ZoneNode {
  id: number;
  name: string;
  spots: SpotNode[];
  fish: number[];
}
interface RegionNode {
  name: string;
  zones: ZoneNode[];
  fish: number[];
}

const KINDS: { value: LogKind; label: string }[] = [
  { value: 'fish', label: '釣魚筆記' },
  { value: 'spear', label: '刺魚筆記' },
];

const kindOfSpot = (s: Spot): LogKind => (s.sp ? 'spear' : 'fish');

export function FishLog(props: Props) {
  const { data, index, state, setLog, spotId, fishId, wide } = props;
  const caught = useMemo(() => new Set(state.caught), [state.caught]);
  const [navOpen, setNavOpen] = useState(false);
  const main = useRef<HTMLDivElement>(null);
  const selectedSpot = spotId !== undefined ? data.spots[spotId] : undefined;

  // 選到另一類的釣場時（例如從網址開啟刺魚釣場），切換到對應的筆記
  const kind = state.log.kind;
  useEffect(() => {
    if (selectedSpot && kindOfSpot(selectedSpot) !== kind) setLog((c) => ({ ...c, kind: kindOfSpot(selectedSpot) }));
  }, [selectedSpot, kind, setLog]);

  // 換釣場時中間欄回到頂端，手機版收起列表
  useEffect(() => {
    main.current?.scrollTo({ top: 0 });
    if (spotId !== undefined) window.scrollTo({ top: 0 });
    setNavOpen(false);
  }, [spotId]);

  // Esc 關閉手機版的釣場列表
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNavOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [navOpen]);

  const inlineFish = wide && fishId !== undefined && spotId !== undefined ? index.fishById.get(fishId) : undefined;

  return (
    <div className={`fx-wiki ${inlineFish ? 'has-detail' : ''}`}>
      <nav className={`fx-wiki-nav ${navOpen ? 'is-open' : ''}`} aria-label="釣場列表" id="fx-wiki-nav">
        <div className="fx-wiki-nav-head">
          <span className="fx-wiki-nav-title">釣場列表</span>
          <button type="button" className="icon-btn icon-btn-sm fx-wiki-nav-close" onClick={() => setNavOpen(false)} aria-label="關閉釣場列表">
            <X size={18} />
          </button>
        </div>
        <LogTree
          data={data}
          index={index}
          kind={kind}
          setKind={(k) => setLog((c) => ({ ...c, kind: k }))}
          caught={caught}
          spotId={spotId}
          setCaughtMany={props.setCaughtMany}
        />
      </nav>
      {navOpen && <div className="fx-wiki-scrim" aria-hidden="true" onClick={() => setNavOpen(false)} />}

      <div className="fx-wiki-main" ref={main}>
        <div className="fx-wiki-mobilebar">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setNavOpen(true)} aria-expanded={navOpen} aria-controls="fx-wiki-nav">
            <List size={16} aria-hidden="true" />
            釣場列表
          </button>
          {selectedSpot && <span className="fx-wiki-mobilebar-spot">{selectedSpot.n}</span>}
        </div>
        {spotId !== undefined ? (
          <SpotView
            data={data}
            index={index}
            spotId={spotId}
            state={state}
            toggleCaught={props.toggleCaught}
            setCaughtMany={props.setCaughtMany}
            togglePinned={props.togglePinned}
            statusOf={props.statusOf}
            openFish={props.openFish}
            selectedFish={fishId}
          />
        ) : (
          <LogOverview data={data} caught={caught} />
        )}
      </div>

      {inlineFish && (
        <aside className="fx-wiki-detail" aria-label="魚的詳細資料">
          <FishDetailPanel
            data={data}
            index={index}
            fish={inlineFish}
            caught={caught.has(inlineFish.id)}
            pinned={state.pinned.includes(inlineFish.id)}
            toggleCaught={props.toggleCaught}
            togglePinned={props.togglePinned}
            statusOf={props.statusOf}
            openFish={props.openFish}
            onClose={props.closeFish}
          />
        </aside>
      )}
    </div>
  );
}

/* ---------- 左側：釣場樹狀導覽 ---------- */
function LogTree({
  data,
  index,
  kind,
  setKind,
  caught,
  spotId,
  setCaughtMany,
}: {
  data: FishingData;
  index: FishIndex;
  kind: LogKind;
  setKind: (k: LogKind) => void;
  caught: Set<number>;
  spotId?: number;
  setCaughtMany: (ids: number[], caught: boolean) => void;
}) {
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const [editing, setEditing] = useState(false);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());

  // 大區域 → 地區 → 釣場；出海垂釣排在最後
  const tree = useMemo(() => {
    const regions = new Map<string, RegionNode>();
    const zoneRank = new Map(index.zoneOrder.map((id, i) => [id, i]));
    const ids = Object.keys(data.spots)
      .map(Number)
      .filter((id) => kindOfSpot(data.spots[id]) === kind)
      .sort((a, b) => {
        const za = data.zones[data.spots[a].z];
        const zb = data.zones[data.spots[b].z];
        return (
          (za.o ? 1 : 0) - (zb.o ? 1 : 0) ||
          (zoneRank.get(data.spots[a].z) ?? 0) - (zoneRank.get(data.spots[b].z) ?? 0) ||
          (data.spots[a].o ?? 0) - (data.spots[b].o ?? 0) ||
          a - b
        );
      });
    for (const id of ids) {
      const spot = data.spots[id];
      const zone = data.zones[spot.z];
      let r = regions.get(zone.r);
      if (!r) regions.set(zone.r, (r = { name: zone.r, zones: [], fish: [] }));
      let z = r.zones.find((x) => x.id === spot.z);
      if (!z) r.zones.push((z = { id: spot.z, name: zone.n, spots: [], fish: [] }));
      z.spots.push({ id, spot, fish: spot.f });
      for (const f of spot.f) {
        if (!z.fish.includes(f)) z.fish.push(f);
        if (!r.fish.includes(f)) r.fish.push(f);
      }
    }
    return [...regions.values()];
  }, [data, index, kind]);

  const counts = useMemo(() => {
    const total = (k: LogKind) =>
      new Set(
        Object.values(data.spots)
          .filter((s) => kindOfSpot(s) === k)
          .flatMap((s) => s.f),
      ).size;
    return { fish: total('fish'), spear: total('spear') };
  }, [data]);

  // 選取的釣場所在的大區域與地區自動展開
  useEffect(() => {
    if (spotId === undefined) return;
    const spot = data.spots[spotId];
    if (!spot) return;
    const zone = data.zones[spot.z];
    setExpanded((s) => (s.has(`r:${zone.r}`) && s.has(`z:${spot.z}`) ? s : new Set([...s, `r:${zone.r}`, `z:${spot.z}`])));
  }, [spotId, data]);

  // 捲動讓選取的釣場出現在列表中
  const selectedRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest' });
  }, [spotId, kind]);

  // 搜尋：釣場、地區、大區域或魚名
  const filtered = useMemo(() => {
    if (!q) return tree;
    const fishMatch = (ids: number[]) => ids.some((id) => (data.items[id]?.n ?? '').toLowerCase().includes(q));
    return tree
      .map((r) => {
        if (r.name.toLowerCase().includes(q)) return r;
        const zones = r.zones
          .map((z) => {
            if (z.name.toLowerCase().includes(q)) return z;
            const spots = z.spots.filter((s) => s.spot.n.toLowerCase().includes(q) || fishMatch(s.fish));
            return spots.length ? { ...z, spots } : undefined;
          })
          .filter((z): z is ZoneNode => !!z);
        return zones.length ? { ...r, zones } : undefined;
      })
      .filter((r): r is RegionNode => !!r);
  }, [tree, q, data]);

  const allKeys = useMemo(() => tree.flatMap((r) => [`r:${r.name}`, ...r.zones.map((z) => `z:${z.id}`)]), [tree]);
  const allExpanded = allKeys.every((k) => expanded.has(k));
  const isOpen = (key: string) => !!q || expanded.has(key);
  const toggle = (key: string) =>
    setExpanded((s) => {
      const n = new Set(s);
      if (n.has(key)) n.delete(key);
      else n.add(key);
      return n;
    });

  const progress = (ids: number[]) => {
    const done = ids.filter((id) => caught.has(id)).length;
    return { done, total: ids.length, all: ids.length > 0 && done === ids.length };
  };

  return (
    <div className="fx-tree-wrap">
      <Segmented
        label="筆記"
        className="segmented-fill fx-tree-kinds"
        value={kind}
        onChange={setKind}
        options={KINDS.map((k) => ({ value: k.value, label: k.label, count: counts[k.value] }))}
      />
      <label className="search fx-tree-search">
        <Search className="search-icon" size={16} aria-hidden="true" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜尋釣場或魚名" aria-label="搜尋釣場或魚名" />
        {query && (
          <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="清除搜尋">
            <X size={16} />
          </button>
        )}
      </label>
      <div className="fx-tree-tools">
        <button type="button" className={`btn btn-ghost btn-xs ${editing ? 'is-active' : ''}`} onClick={() => setEditing((v) => !v)} aria-pressed={editing}>
          {editing ? <X size={14} aria-hidden="true" /> : <PencilLine size={14} aria-hidden="true" />}
          {editing ? '退出編輯' : '編輯'}
        </button>
        <button type="button" className="btn btn-ghost btn-xs" onClick={() => setExpanded(allExpanded ? new Set() : new Set(allKeys))} disabled={!!q}>
          {allExpanded ? <ChevronsDownUp size={14} aria-hidden="true" /> : <ChevronsUpDown size={14} aria-hidden="true" />}
          {allExpanded ? '收起全部' : '展開全部'}
        </button>
      </div>
      {editing && <p className="fx-tree-hint">勾選大區域、地區或釣場，即可把其中的魚全部標記為已釣到。</p>}

      <ul className="fx-tree" aria-label={KINDS.find((k) => k.value === kind)?.label}>
        {filtered.map((r) => {
          const rp = progress(r.fish);
          const rKey = `r:${r.name}`;
          return (
            <li key={r.name} className="fx-tree-region">
              <div className="fx-tree-row fx-tree-row-region">
                {editing && <TriCheck ids={r.fish} caught={caught} setCaughtMany={setCaughtMany} label={r.name} />}
                <button type="button" className="fx-tree-toggle" aria-expanded={isOpen(rKey)} onClick={() => toggle(rKey)} disabled={!!q}>
                  <ChevronDown size={15} className="chevron" aria-hidden="true" />
                  <span className="fx-tree-name">{r.name}</span>
                </button>
                <TreeCount {...rp} />
              </div>
              {isOpen(rKey) && (
                <ul>
                  {r.zones.map((z) => {
                    const zp = progress(z.fish);
                    const zKey = `z:${z.id}`;
                    return (
                      <li key={z.id}>
                        <div className="fx-tree-row fx-tree-row-zone">
                          {editing && <TriCheck ids={z.fish} caught={caught} setCaughtMany={setCaughtMany} label={z.name} />}
                          <button type="button" className="fx-tree-toggle" aria-expanded={isOpen(zKey)} onClick={() => toggle(zKey)} disabled={!!q}>
                            <ChevronDown size={14} className="chevron" aria-hidden="true" />
                            <span className="fx-tree-name">{z.name}</span>
                          </button>
                          <TreeCount {...zp} />
                        </div>
                        {isOpen(zKey) && (
                          <ul>
                            {z.spots.map((s) => {
                              const sp = progress(s.fish);
                              const selected = s.id === spotId;
                              return (
                                <li key={s.id}>
                                  <div className={`fx-tree-row fx-tree-row-spot ${selected ? 'is-selected' : ''}`}>
                                    {editing && <TriCheck ids={s.fish} caught={caught} setCaughtMany={setCaughtMany} label={s.spot.n} />}
                                    <a
                                      ref={selected ? selectedRef : undefined}
                                      href={spotHash(s.id)}
                                      className="fx-tree-spot"
                                      aria-current={selected ? 'page' : undefined}
                                    >
                                      <span className="fx-tree-name">{s.spot.n}</span>
                                    </a>
                                    <TreeCount {...sp} />
                                  </div>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
        {!filtered.length && <li className="fx-tree-empty">找不到「{query.trim()}」，可以試試釣場或魚名的一部分。</li>}
      </ul>
    </div>
  );
}

function TreeCount({ done, total, all }: { done: number; total: number; all: boolean }) {
  return (
    <span className={`fx-tree-count ${all ? 'is-done' : ''}`}>
      {all ? <Check size={13} aria-label="全部已釣到" /> : null}
      {done}/{total}
    </span>
  );
}

/** 三態勾選框：全部已釣到／部分／都沒有；點一下全部標記或全部取消 */
function TriCheck({
  ids,
  caught,
  setCaughtMany,
  label,
}: {
  ids: number[];
  caught: Set<number>;
  setCaughtMany: (ids: number[], v: boolean) => void;
  label: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const done = ids.filter((id) => caught.has(id)).length;
  const all = ids.length > 0 && done === ids.length;
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = done > 0 && !all;
  }, [done, all]);
  return (
    <label className="check fx-tree-check" title={all ? '全部取消已釣到' : '全部標記為已釣到'}>
      <input ref={ref} type="checkbox" checked={all} onChange={() => setCaughtMany(ids, !all)} aria-label={`${label}：全部標記為已釣到`} />
      <span className="check-box" aria-hidden="true" />
    </label>
  );
}

/* ---------- 中間：沒有選取釣場時顯示成就進度 ---------- */
function LogOverview({ data, caught }: { data: FishingData; caught: Set<number> }) {
  // 只顯示格式正確的系列（避免快取的舊版資料讓頁面出錯）
  const series = (data.achievements ?? []).filter((s) => s && Array.isArray(s.t) && s.t.length > 0 && Array.isArray(s.f));
  const logFish = data.fish.filter((f) => f.lg);
  const spear = logFish.filter((f) => data.spots[f.s[0]]?.sp).length;
  return (
    <div className="fx-log-overview">
      <header className="fx-pane-head">
        <h2 className="fx-pane-title">
          <FishIcon size={20} aria-hidden="true" />
          釣魚筆記
        </h2>
        <p className="fx-overview-hint">從左側選擇釣場，查看釣場的魚、魚餌表與地圖。下方是釣魚相關成就的進度，依勾選的「已釣到」計算。</p>
      </header>
      <div className="fx-ach-list">
        {series.map((s) => (
          <AchievementCard key={s.n} series={s} caught={caught} />
        ))}
      </div>
      <p className="fx-ach-note">
        「專研釣魚筆記」把釣魚筆記（{logFish.length - spear} 種，含出海垂釣）與刺魚筆記（{spear}{' '}
        種）合併計算；「願者上鉤」等成就計算各資料片區域的釣場之王（魚王）。門檻取自台服成就資料，國服較新版本的後續成就需要的種數更多。
      </p>
    </div>
  );
}

function AchievementCard({ series, caught }: { series: AchievementSeries; caught: Set<number> }) {
  const total = series.f.length;
  const done = series.f.filter((id) => caught.has(id)).length;
  const tiers = series.t;
  const top = tiers[tiers.length - 1];
  const next = tiers.find(([, n]) => n > done);
  const max = Math.max(total, top[1]);
  // 刻度數字太擠時只顯示刻度：與前一個有數字的刻度相距不到 7% 就省略（最後一階一定顯示）
  const labeled: boolean[] = [];
  let lastLabeled = -Infinity;
  tiers.forEach(([, n], i) => {
    const pos = (n / max) * 100;
    const show = i === tiers.length - 1 || pos - lastLabeled >= 7;
    if (show) lastLabeled = pos;
    labeled.push(show);
  });
  return (
    <section className="fx-card fx-ach" aria-label={series.n}>
      <div className="fx-ach-head">
        <h3 className="fx-ach-title">{tiers.length > 1 ? top[0] : series.n}</h3>
        <span className="fx-ach-count">
          <strong>{done}</strong> / {total}
        </span>
        <span className="fx-ach-next">
          {series.c ? `達成「${series.c.join('」「')}」系列` : next ? `下一階 ${next[0]}：還差 ${next[1] - done} 種` : '已全部達成'}
        </span>
      </div>
      <div className="fx-ach-bar" role="progressbar" aria-label={`${series.n}進度`} aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <div className="fx-ach-fill" style={{ transform: `scaleX(${Math.min(1, done / max)})` }} />
        {tiers.map(([name, n], i) => (
          <span key={name} className={`fx-ach-tick ${done >= n ? 'is-done' : ''}`} style={{ left: `${(n / max) * 100}%` }} title={`${name}：${n} 種`}>
            {labeled[i] && <span className="fx-ach-tick-label">{n}</span>}
          </span>
        ))}
      </div>
    </section>
  );
}
