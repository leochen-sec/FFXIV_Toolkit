import { ChevronDown, Clock3, CloudSun, Crown, Search, X } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { ProgressBar, Segmented } from '../../components/ui';
import { FishIcon } from './parts';
import type { FishingState, LogKind } from './state';
import type { Fish, FishingData, Spot } from './types';
import type { FishIndex } from './useFishingData';

interface Props {
  data: FishingData;
  index: FishIndex;
  state: FishingState;
  setLog: (fn: (c: FishingState['log']) => FishingState['log']) => void;
  toggleCaught: (id: number) => void;
  setCaughtMany: (ids: number[], caught: boolean) => void;
  openFish: (id: number) => void;
}

interface SpotGroup {
  id: number;
  spot: Spot;
  fish: Fish[];
}
interface ZoneGroup {
  id: number;
  name: string;
  spots: SpotGroup[];
}
interface RegionGroup {
  name: string;
  zones: ZoneGroup[];
  fishIds: number[];
}

const KINDS: { value: LogKind; label: string }[] = [
  { value: 'fish', label: '釣魚' },
  { value: 'spear', label: '刺魚' },
  { value: 'ocean', label: '出海垂釣' },
];

export function FishLog({ data, index, state, setLog, toggleCaught, setCaughtMany, openFish }: Props) {
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const [open, setOpen] = useState<Set<string>>(() => new Set());
  const { kind, hideCaught } = state.log;
  const caught = useMemo(() => new Set(state.caught), [state.caught]);

  // 大區域 → 地區 → 釣場 → 魚
  const regions = useMemo(() => {
    const byRegion = new Map<string, RegionGroup>();
    const zoneRank = new Map(index.zoneOrder.map((id, i) => [id, i]));
    const spotIds = Object.keys(data.spots)
      .map(Number)
      .sort((a, b) => (zoneRank.get(data.spots[a].z) ?? 0) - (zoneRank.get(data.spots[b].z) ?? 0) || a - b);
    for (const sid of spotIds) {
      const spot = data.spots[sid];
      const zone = data.zones[spot.z];
      const isSpear = !!spot.sp;
      const isOcean = !!zone.o;
      if ((kind === 'spear') !== isSpear || (kind === 'ocean') !== isOcean) continue;
      const fish = spot.f.map((id) => index.fishById.get(id)).filter((f): f is Fish => !!f);
      let region = byRegion.get(zone.r);
      if (!region) {
        region = { name: zone.r, zones: [], fishIds: [] };
        byRegion.set(zone.r, region);
      }
      let zg = region.zones.find((z) => z.id === spot.z);
      if (!zg) {
        zg = { id: spot.z, name: zone.n, spots: [] };
        region.zones.push(zg);
      }
      zg.spots.push({ id: sid, spot, fish });
      for (const f of fish) if (!region.fishIds.includes(f.id)) region.fishIds.push(f.id);
    }
    return [...byRegion.values()];
  }, [data, index, kind]);

  const allIds = useMemo(() => [...new Set(regions.flatMap((r) => r.fishIds))], [regions]);
  const caughtCount = allIds.filter((id) => caught.has(id)).length;

  // 各類型的魚種數（分頁上顯示）
  const kindCounts = useMemo(() => {
    const sets: Record<LogKind, Set<number>> = { fish: new Set(), spear: new Set(), ocean: new Set() };
    for (const s of Object.values(data.spots)) {
      const k: LogKind = s.sp ? 'spear' : data.zones[s.z].o ? 'ocean' : 'fish';
      for (const id of s.f) sets[k].add(id);
    }
    return { fish: sets.fish.size, spear: sets.spear.size, ocean: sets.ocean.size };
  }, [data]);

  // 搜尋：符合魚名、釣場或地區
  const matchSpot = (zg: ZoneGroup, sg: SpotGroup, regionName: string) => {
    if (!q) return sg.fish;
    if (sg.spot.n.toLowerCase().includes(q) || zg.name.toLowerCase().includes(q) || regionName.toLowerCase().includes(q)) return sg.fish;
    return sg.fish.filter((f) => (data.items[f.id]?.n ?? '').toLowerCase().includes(q));
  };

  const toggleRegion = (name: string) =>
    setOpen((s) => {
      const n = new Set(s);
      if (n.has(name)) n.delete(name);
      else n.add(name);
      return n;
    });

  let anyResult = false;

  return (
    <div className="fx-log">
      <div className="fx-toolbar">
        <label className="search fx-search">
          <Search className="search-icon" size={16} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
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
          label="類型"
          value={kind}
          onChange={(v) => setLog((c) => ({ ...c, kind: v }))}
          options={KINDS.map((k) => ({ ...k, count: kindCounts[k.value] }))}
        />
        <label className="switch">
          <input type="checkbox" checked={hideCaught} onChange={(e) => setLog((c) => ({ ...c, hideCaught: e.target.checked }))} />
          <span className="switch-track" aria-hidden="true" />
          隱藏已釣到
        </label>
        <div className="fx-progress-total">
          <span>
            已釣到 <strong>{caughtCount}</strong> / {allIds.length}
          </span>
          <ProgressBar ratio={allIds.length ? caughtCount / allIds.length : 0} label={`${KINDS.find((k) => k.value === kind)?.label}進度`} />
        </div>
      </div>

      <AchievementProgress data={data} caught={caught} />

      <div className="fx-regions">
        {regions.map((region) => {
          const regionCaught = region.fishIds.filter((id) => caught.has(id)).length;
          const zones = region.zones
            .map((zg) => ({
              ...zg,
              spots: zg.spots
                .map((sg) => ({ ...sg, shown: matchSpot(zg, sg, region.name).filter((f) => !(hideCaught && caught.has(f.id))) }))
                .filter((sg) => sg.shown.length > 0 || (!q && !hideCaught)),
            }))
            .filter((zg) => zg.spots.length > 0);
          if (!zones.length) return null;
          anyResult = true;
          const expanded = !!q || open.has(region.name);
          const panelId = `fx-region-${region.name}`;
          return (
            <section key={region.name} className={`fx-region ${expanded ? 'is-open' : ''}`}>
              <h2 className="fx-region-head">
                <button type="button" className="fx-region-toggle" aria-expanded={expanded} aria-controls={panelId} onClick={() => toggleRegion(region.name)} disabled={!!q}>
                  <ChevronDown size={18} className="chevron" aria-hidden="true" />
                  <span className="fx-region-name">{region.name}</span>
                  <span className="fx-region-count">
                    {regionCaught} / {region.fishIds.length}
                  </span>
                  <span className="fx-region-bar">
                    <ProgressBar ratio={region.fishIds.length ? regionCaught / region.fishIds.length : 0} label={`${region.name}進度`} />
                  </span>
                </button>
              </h2>
              {expanded && (
                <div className="fx-region-body" id={panelId}>
                  {zones.map((zg) => (
                    <div key={zg.id} className="fx-zone">
                      <h3 className="fx-zone-title">{zg.name}</h3>
                      <div className="fx-spots">
                        {zg.spots.map((sg) => {
                          const done = sg.fish.filter((f) => caught.has(f.id)).length;
                          const allDone = sg.fish.length > 0 && done === sg.fish.length;
                          return (
                            <div key={sg.id} className="fx-spot-card">
                              <div className="fx-spot-card-head">
                                <span className="fx-spot-card-name">{sg.spot.n}</span>
                                <span className="fx-spot-card-meta">
                                  {sg.spot.lv > 0 && `Lv ${sg.spot.lv}`}
                                  {sg.spot.x !== undefined && ` · (${sg.spot.x.toFixed(1)}, ${sg.spot.y?.toFixed(1)})`}
                                </span>
                                <button
                                  type="button"
                                  className={`fx-spot-done ${allDone ? 'is-done' : ''}`}
                                  onClick={() => setCaughtMany(sg.fish.map((f) => f.id), !allDone)}
                                  title={allDone ? '全部取消已釣到' : '全部標記為已釣到'}
                                >
                                  {done}/{sg.fish.length}
                                </button>
                              </div>
                              <ul className="fx-tiles">
                                {sg.shown.map((f) => (
                                  <FishTile key={f.id} data={data} fish={f} caught={caught.has(f.id)} toggleCaught={toggleCaught} openFish={openFish} />
                                ))}
                              </ul>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
        {!anyResult && (
          <div className="fx-empty">
            <p>{q ? `找不到「${query.trim()}」。可以試試魚名的一部分，或切換上方的類型。` : '這個類型的魚都已釣到。'}</p>
            {(q || hideCaught) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setQuery('');
                  setLog((c) => ({ ...c, hideCaught: false }));
                }}
              >
                清除篩選
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/** 「專研釣魚筆記」成就進度：釣魚筆記（含出海垂釣）與刺魚筆記合併計算 */
function AchievementProgress({ data, caught }: { data: FishingData; caught: Set<number> }) {
  const logFish = useMemo(() => data.fish.filter((f) => f.lg), [data]);
  const tiers = data.achievements ?? [];
  if (!tiers.length || !logFish.length) return null;
  const total = logFish.length;
  const done = logFish.filter((f) => caught.has(f.id)).length;
  const next = tiers.find(([, n]) => n > done);
  const top = tiers[tiers.length - 1];
  return (
    <section className="fx-card fx-ach" aria-labelledby="fx-ach-title">
      <div className="fx-ach-head">
        <h2 className="fx-card-title" id="fx-ach-title">
          專研釣魚筆記
        </h2>
        <span className="fx-ach-count">
          已登錄 <strong>{done}</strong> / {total} 種
        </span>
        <span className="fx-ach-next">
          {next ? (
            <>
              下一個：{next[0]}（{next[1]} 種，還差 <strong>{next[1] - done}</strong> 種）
            </>
          ) : (
            '已達成所有成就'
          )}
        </span>
      </div>
      <div
        className="fx-ach-bar"
        role="progressbar"
        aria-label="專研釣魚筆記成就進度"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div className="fx-ach-fill" style={{ transform: `scaleX(${done / total})` }} />
        {tiers.map(([name, n]) => (
          <span key={name} className={`fx-ach-tick ${done >= n ? 'is-done' : ''}`} style={{ left: `${(n / total) * 100}%` }} title={`${name}：${n} 種`}>
            <span className="fx-ach-tick-label">{n}</span>
          </span>
        ))}
      </div>
      <p className="fx-ach-note">
        成就計算釣魚筆記（{logFish.filter((f) => !data.spots[f.s[0]]?.sp).length} 種，含出海垂釣）與刺魚筆記（
        {logFish.filter((f) => data.spots[f.s[0]]?.sp).length} 種）的登錄數。台服目前最高為{top[0]}（{top[1]} 種），國服較新版本的後續成就需要的種數更多。
        進度依本頁勾選的「已釣到」計算。
      </p>
    </section>
  );
}

function FishTile({
  data,
  fish,
  caught,
  toggleCaught,
  openFish,
}: {
  data: FishingData;
  fish: Fish;
  caught: boolean;
  toggleCaught: (id: number) => void;
  openFish: (id: number) => void;
}) {
  const name = data.items[fish.id]?.n ?? `#${fish.id}`;
  return (
    <li className={`fx-tile ${caught ? 'is-caught' : ''}`}>
      <label className="check" title={caught ? '取消已釣到' : '標記為已釣到'}>
        <input type="checkbox" checked={caught} onChange={() => toggleCaught(fish.id)} aria-label={`${name}：已釣到`} />
        <span className="check-box" aria-hidden="true" />
      </label>
      <button type="button" className="fx-tile-main" onClick={() => openFish(fish.id)} aria-label={`${name}：查看詳細資料`}>
        <FishIcon data={data} id={fish.id} size={32} />
        <span className="fx-tile-name">{name}</span>
        <span className="fx-tile-flags">
          {fish.big && <Crown size={13} className="flag-big" aria-label="魚王" />}
          {fish.t && <Clock3 size={13} aria-label="有時間限制" />}
          {(fish.w || fish.pw) && <CloudSun size={13} aria-label="有天氣限制" />}
        </span>
      </button>
    </li>
  );
}
