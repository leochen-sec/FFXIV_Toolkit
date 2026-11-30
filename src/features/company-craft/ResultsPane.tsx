import {
  Anchor,
  Boxes,
  ChevronRight,
  Coins,
  Gem,
  Hammer,
  Leaf,
  Package,
  PackageCheck,
  RotateCcw,
  ShoppingCart,
  Store,
  Swords,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { CopyButton, GameIcon, OwnedInput, Segmented } from '../../components/ui';
import { CRAFTER_JOB_ICON, fmt, garlandUrl } from '../../lib/xiv';
import { buildTree, isChecked, type CalcResult, type CraftStep, type RawEntry, type RawSource, type TreeNode } from './calc';
import { ArtisanExport } from './ArtisanExport';
import { GbrExport } from './GbrExport';
import type { CraftData, CraftState, ItemPref, Project } from './types';

type Tab = 'raw' | 'craft' | 'supply' | 'tree';

const SOURCE_META: Record<RawSource, { label: string; icon: typeof Leaf; hint: string }> = {
  gather: { label: '採集', icon: Leaf, hint: '採礦工 / 園藝工' },
  fish: { label: '釣魚', icon: Anchor, hint: '捕魚人' },
  shop: { label: 'NPC 商店', icon: Store, hint: '可用金幣購買' },
  crystal: { label: '水晶', icon: Gem, hint: '碎晶 / 水晶 / 晶簇' },
  other: { label: '其他來源', icon: Swords, hint: '怪物掉落、分解、兌換等' },
};
const SOURCE_ORDER: RawSource[] = ['gather', 'fish', 'shop', 'other', 'crystal'];

export interface ResultsActions {
  setOwned: (itemId: number, n: number) => void;
  setPref: (itemId: number, pref: ItemPref) => void;
  /** qty：勾選當下的數量，之後需求超過就自動取消勾選 */
  toggleChecked: (key: string, qty: number) => void;
  clearOwned: () => void;
}

export function ResultsPane({
  data,
  result,
  state,
  projectById,
  actions,
  stale,
}: {
  data: CraftData;
  result: CalcResult;
  state: CraftState;
  projectById: Map<number, Project>;
  actions: ResultsActions;
  stale: boolean;
}) {
  const [tab, setTab] = useState<Tab>('raw');
  const name = (id: number) => data.items[id]?.n ?? `#${id}`;

  const rawNet = result.raw.filter((r) => r.net > 0);
  const supplyNeed = result.supply.filter((s) => s.need > 0);
  const finals = useMemo(() => new Set(result.supply.map((s) => s.itemId)), [result.supply]);
  const hasOwned = Object.values(state.owned).some((n) => n > 0);

  const exportText = () => {
    const lines: string[] = [];
    if (tab === 'raw') {
      lines.push('【公會合建・基礎材料】');
      for (const src of SOURCE_ORDER) {
        const rows = result.raw.filter((r) => r.source === src && r.net > 0);
        if (!rows.length) continue;
        lines.push(`◆ ${SOURCE_META[src].label}`);
        for (const r of rows) lines.push(`  ${name(r.itemId)} ×${r.net}`);
      }
    } else if (tab === 'craft') {
      lines.push('【公會合建・製作清單】');
      for (const c of result.crafts.filter((c) => c.times > 0))
        lines.push(`  [${data.jobs[c.recipe.j]}] ${name(c.itemId)} 製作 ${c.times} 次（產出 ${c.produce}）`);
    } else {
      lines.push('【公會合建・繳納品】');
      // 與畫面一致：扣除持有數量後還需要準備的數量
      for (const s of result.supply) {
        const net = Math.max(0, s.need - s.owned);
        if (net > 0) lines.push(`  ${name(s.itemId)} ×${net}`);
      }
    }
    return lines.join('\n');
  };

  const empty = result.supply.length === 0;

  return (
    <div className={`results ${stale ? 'is-stale' : ''}`}>
      <div className="pane-head">
        <h2 className="pane-title">材料計算</h2>
        <div className="pane-actions">
          {hasOwned && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={actions.clearOwned} title="把所有持有數量歸零">
              <RotateCcw size={15} aria-hidden="true" />
              <span>清除持有</span>
            </button>
          )}
          {!empty && <GbrExport data={data} raw={result.raw} checked={state.checked} />}
          {!empty && tab !== 'tree' && <CopyButton getText={exportText} />}
        </div>
      </div>

      <div className="stat-grid">
        <Stat icon={<PackageCheck size={16} />} label="繳納品" value={supplyNeed.length} unit="種" />
        <Stat icon={<Hammer size={16} />} label="製作次數" value={result.totalCrafts} unit="次" />
        <Stat icon={<Boxes size={16} />} label="基礎材料" value={rawNet.length} unit="種" />
        <Stat icon={<Coins size={16} />} label="NPC 購買" value={result.shopCost} unit="Gil" hint="只計算 NPC 商店與水晶類材料" />
      </div>

      <Segmented
        label="結果檢視"
        value={tab}
        onChange={setTab}
        className="segmented-fill results-tabs"
        options={[
          { value: 'raw', label: '基礎材料', count: rawNet.length },
          { value: 'craft', label: '製作清單', count: result.crafts.filter((c) => c.times > 0).length },
          { value: 'supply', label: '繳納品', count: supplyNeed.length },
          { value: 'tree', label: '配方樹' },
        ]}
      />

      {empty ? (
        <div className="empty-mini">
          <Package size={22} aria-hidden="true" />
          <p>加入合建專案後，這裡會列出所需的全部材料。</p>
        </div>
      ) : (
        <div className="results-body" role="tabpanel">
          {tab === 'raw' && <RawTab data={data} rows={result.raw} state={state} actions={actions} />}
          {tab === 'craft' && <CraftTab data={data} rows={result.crafts} finals={finals} state={state} actions={actions} />}
          {tab === 'supply' && <SupplyTab data={data} result={result} state={state} actions={actions} projectById={projectById} />}
          {tab === 'tree' && <TreeTab data={data} result={result} state={state} />}
        </div>
      )}
    </div>
  );
}

function Stat({ icon, label, value, unit, hint }: { icon: ReactNode; label: string; value: number; unit: string; hint?: string }) {
  return (
    <div className="stat" title={hint}>
      <span className="stat-label">
        <span className="stat-icon" aria-hidden="true">
          {icon}
        </span>
        {label}
      </span>
      <span className="stat-value">
        {fmt(value)}
        <small>{unit}</small>
      </span>
    </div>
  );
}

function ItemLink({ data, id }: { data: CraftData; id: number }) {
  return (
    <a className="item-name item-link" href={garlandUrl(id)} target="_blank" rel="noreferrer noopener" title="在 Garland Tools 查看">
      {data.items[id]?.n ?? `#${id}`}
    </a>
  );
}

function CheckBox({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <label className={`check ${disabled ? 'is-disabled' : ''}`}>
      <input type="checkbox" checked={checked} onChange={onChange} aria-label={label} disabled={disabled} />
      <span className="check-box" aria-hidden="true" />
    </label>
  );
}

/* ---------- 基礎材料 ---------- */
function RawTab({ data, rows, state, actions }: { data: CraftData; rows: RawEntry[]; state: CraftState; actions: ResultsActions }) {
  const groups = SOURCE_ORDER.map((src) => ({ src, rows: rows.filter((r) => r.source === src) })).filter((g) => g.rows.length);
  return (
    <div className="mat-groups">
      {groups.map(({ src, rows }) => {
        const meta = SOURCE_META[src];
        const doneCount = rows.filter((r) => r.net === 0 || isChecked(state.checked, `raw:${r.itemId}`, r.net)).length;
        return (
          <section key={src} className="mat-group">
            <h3 className="mat-group-head">
              <span className={`src-icon src-${src}`} aria-hidden="true">
                <meta.icon size={14} />
              </span>
              {meta.label}
              <span className="mat-group-hint">{meta.hint}</span>
              <span className="mat-group-count">
                {doneCount}/{rows.length}
              </span>
            </h3>
            <ul className="mat-rows">
              {rows.map((r) => {
                const it = data.items[r.itemId];
                const key = `raw:${r.itemId}`;
                const checked = r.net === 0 || isChecked(state.checked, key, r.net);
                return (
                  <li key={r.itemId} className={`mat-row ${checked ? 'is-checked' : ''}`}>
                    <CheckBox
                      checked={checked}
                      disabled={r.net === 0}
                      onChange={() => actions.toggleChecked(key, r.net)}
                      label={`${it?.n} 已備齊`}
                    />
                    <GameIcon icon={it?.i ?? 0} size={32} />
                    <span className="mat-name">
                      <ItemLink data={data} id={r.itemId} />
                      <span className="badges">
                        {it?.p !== undefined && <span className="badge badge-gold">NPC {fmt(it.p)} Gil</span>}
                        {r.bought && (
                          <button
                            type="button"
                            className="badge badge-btn"
                            onClick={() => actions.setPref(r.itemId, { ...state.prefs[r.itemId], buy: false })}
                            title="改回自行製作"
                          >
                            <Hammer size={11} aria-hidden="true" /> 改回製作
                          </button>
                        )}
                        {it?.u && <span className="badge">不可交易</span>}
                      </span>
                    </span>
                    <OwnedInput value={state.owned[r.itemId] ?? 0} onChange={(n) => actions.setOwned(r.itemId, n)} label={`${it?.n} 持有數量`} />
                    <span className="mat-qty">
                      <strong>{fmt(r.net)}</strong>
                      {r.owned > 0 && <small>/ {fmt(r.need)}</small>}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

/* ---------- 製作清單 ---------- */
function CraftTab({
  data,
  rows,
  finals,
  state,
  actions,
}: {
  data: CraftData;
  rows: CraftStep[];
  finals: Set<number>;
  state: CraftState;
  actions: ResultsActions;
}) {
  const [groupBy, setGroupBy] = useState<'tier' | 'job'>('tier');
  const groups = useMemo(() => {
    const map = new Map<string, { title: ReactNode; rows: CraftStep[] }>();
    for (const r of rows) {
      const key = groupBy === 'tier' ? `t${r.tier}` : `j${r.recipe.j}`;
      if (!map.has(key))
        map.set(key, {
          title:
            groupBy === 'tier' ? (
              <>第 {r.tier} 層{r.tier === 1 ? '（只需基礎材料）' : ''}</>
            ) : (
              <>
                <GameIcon icon={CRAFTER_JOB_ICON(r.recipe.j)} size={18} className="job-icon" />
                {data.jobs[r.recipe.j]}
              </>
            ),
          rows: [],
        });
      map.get(key)!.rows.push(r);
    }
    const list = [...map.entries()];
    if (groupBy === 'job') list.sort((a, b) => Number(a[0].slice(1)) - Number(b[0].slice(1)));
    return list.map(([key, v]) => ({ key, ...v }));
  }, [rows, groupBy, data]);

  return (
    <div className="mat-groups">
      <div className="subbar">
        <span className="subbar-label">分組</span>
        <Segmented
          label="製作清單分組"
          value={groupBy}
          onChange={setGroupBy}
          className="segmented-sm"
          options={[
            { value: 'tier', label: '依製作順序' },
            { value: 'job', label: '依職業' },
          ]}
        />
        <span className="toolbar-spacer" />
        <ArtisanExport data={data} crafts={rows} finals={finals} checked={state.checked} />
      </div>
      {groups.map((g) => (
        <section key={g.key} className="mat-group">
          <h3 className="mat-group-head">
            {g.title}
            <span className="mat-group-count">{g.rows.length} 項</span>
          </h3>
          <ul className="mat-rows">
            {g.rows.map((r) => {
              const it = data.items[r.itemId];
              const key = `craft:${r.itemId}`;
              const checked = r.times === 0 || isChecked(state.checked, key, r.times);
              const alts = data.recipes[r.itemId] ?? [];
              return (
                <li key={r.itemId} className={`mat-row craft-row ${checked ? 'is-checked' : ''}`}>
                  <CheckBox
                    checked={checked}
                    disabled={r.times === 0}
                    onChange={() => actions.toggleChecked(key, r.times)}
                    label={`${it?.n} 已製作`}
                  />
                  <GameIcon icon={it?.i ?? 0} size={32} />
                  <span className="mat-name">
                    <ItemLink data={data} id={r.itemId} />
                    <span className="craft-meta">
                      <GameIcon icon={CRAFTER_JOB_ICON(r.recipe.j)} size={16} className="job-icon" />
                      {data.jobs[r.recipe.j]} Lv.{r.recipe.l}
                      {r.recipe.s > 0 && <span className="stars">{'★'.repeat(r.recipe.s)}</span>}
                      {r.recipe.y > 1 && <span> · 每次 {r.recipe.y} 個</span>}
                      {r.recipe.b && <span className="badge badge-warn">{r.recipe.b}</span>}
                    </span>
                    <span className="ingredients">
                      {r.recipe.m.map(([id, amt]) => (
                        <span key={id} className="ing" title={`${data.items[id]?.n} ×${amt * r.times}`}>
                          <GameIcon icon={data.items[id]?.i ?? 0} size={18} label={data.items[id]?.n} />
                          <span>{fmt(amt * Math.max(1, r.times))}</span>
                        </span>
                      ))}
                    </span>
                    <span className="row-actions">
                      {alts.length > 1 && (
                        <label className="mini-select">
                          <span className="sr-only">選擇配方</span>
                          <select
                            value={r.recipe.id}
                            onChange={(e) => actions.setPref(r.itemId, { ...state.prefs[r.itemId], recipe: Number(e.target.value) })}
                          >
                            {alts.map((a) => (
                              <option key={a.id} value={a.id}>
                                {data.jobs[a.j]} Lv.{a.l}
                                {a.x ? '（專家）' : ''}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <button
                        type="button"
                        className="badge badge-btn"
                        onClick={() => actions.setPref(r.itemId, { ...state.prefs[r.itemId], buy: true })}
                        title="不自行製作，改列入基礎材料（購買 / 取得）"
                      >
                        <ShoppingCart size={11} aria-hidden="true" /> 改為購買
                      </button>
                    </span>
                  </span>
                  <OwnedInput value={state.owned[r.itemId] ?? 0} onChange={(n) => actions.setOwned(r.itemId, n)} label={`${it?.n} 持有數量`} />
                  <span className="mat-qty">
                    <span className="times-label">製作</span>
                    <strong>{fmt(r.times)}</strong>
                    <small>次 · 得 {fmt(r.produce)}</small>
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

/* ---------- 繳納品 ---------- */
function SupplyTab({
  data,
  result,
  state,
  actions,
  projectById,
}: {
  data: CraftData;
  result: CalcResult;
  state: CraftState;
  actions: ResultsActions;
  projectById: Map<number, Project>;
}) {
  return (
    <ul className="mat-rows mat-rows-flat">
      {result.supply.map((s) => {
        const it = data.items[s.itemId];
        const net = Math.max(0, s.need - s.owned);
        return (
          <li key={s.itemId} className={`mat-row ${s.need === 0 ? 'is-checked' : ''}`}>
            <GameIcon icon={it?.i ?? 0} size={32} />
            <span className="mat-name">
              <ItemLink data={data} id={s.itemId} />
              <span className="supply-from">
                {s.from.map((pid) => data.items[projectById.get(pid)?.item ?? 0]?.n).join('、')}
              </span>
            </span>
            <OwnedInput value={state.owned[s.itemId] ?? 0} onChange={(n) => actions.setOwned(s.itemId, n)} label={`${it?.n} 持有數量`} />
            <span className="mat-qty">
              <strong>{fmt(net)}</strong>
              <small>/ 共 {fmt(s.total)}</small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* ---------- 配方樹 ---------- */
function TreeTab({ data, result, state }: { data: CraftData; result: CalcResult; state: CraftState }) {
  const roots = result.supply.filter((s) => s.need > 0);
  return (
    <div className="tree">
      <p className="tree-note">逐項展開每個繳納品所需的材料；此檢視不扣除持有數量，也不跨項合併零頭。</p>
      {roots.length === 0 && <p className="tree-note">所有繳納品都已完成。</p>}
      <ul className="tree-root" role="tree" aria-label="配方樹">
        {roots.map((s) => (
          <TreeItem key={s.itemId} data={data} node={buildTree(data, state.prefs, s.itemId, s.need)} depth={0} />
        ))}
      </ul>
    </div>
  );
}

function TreeItem({ data, node, depth }: { data: CraftData; node: TreeNode; depth: number }) {
  const [open, setOpen] = useState(depth < 1);
  const it = data.items[node.itemId];
  const hasKids = node.children.length > 0;
  return (
    <li role="treeitem" aria-expanded={hasKids ? open : undefined} className="tree-item">
      <div className="tree-row" style={{ paddingLeft: depth * 18 }}>
        {hasKids ? (
          <button type="button" className="tree-toggle" onClick={() => setOpen(!open)} aria-label={open ? `收合 ${it?.n}` : `展開 ${it?.n}`}>
            <ChevronRight size={14} className={open ? 'rot' : ''} />
          </button>
        ) : (
          <span className="tree-toggle-spacer" />
        )}
        <GameIcon icon={it?.i ?? 0} size={24} />
        <span className="tree-name">{it?.n}</span>
        {node.recipe && (
          <span className="tree-job" title={`${data.jobs[node.recipe.j]} 製作 ${node.times} 次`}>
            <GameIcon icon={CRAFTER_JOB_ICON(node.recipe.j)} size={16} className="job-icon" />
            {data.jobs[node.recipe.j]} ×{node.times}
          </span>
        )}
        <span className="tree-qty">{fmt(node.qty)}</span>
      </div>
      {hasKids && open && (
        <ul role="group">
          {node.children.map((c, i) => (
            <TreeItem key={`${c.itemId}-${i}`} data={data} node={c} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}
