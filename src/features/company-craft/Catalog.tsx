import { ChevronDown, Layers, Plus, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { GameIcon, Segmented } from '../../components/ui';
import { usePersistentState } from '../../lib/usePersistentState';
import { HOUSE_SIZE_LABEL, type CraftIndex, type HouseSize } from './useCraftData';
import type { CraftData, Project } from './types';

/** 目錄分類：遊戲的「飛空艇 & 潛水艇」依類型名稱前綴（飛空艇：／潛水艇：）拆成兩類 */
interface CatalogCategory {
  key: string;
  name: string;
  short: string;
  types: Set<number>;
}

const SHORT_BY_CAT: Record<number, string> = { 0: '轉輪', 2: '房屋' };

/** 以使用者所在時區顯示日期（資料的時間戳記是 UTC，直接截字串在台灣凌晨會差一天） */
function localDate(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  return d.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

function buildCategories(data: CraftData): CatalogCategory[] {
  const out: CatalogCategory[] = [];
  for (const c of data.categories) {
    const byPrefix = new Map<string, number[]>();
    for (const t of c.types) {
      const prefix = /^(.+?)：/.exec(data.types[t] ?? '')?.[1] ?? '';
      if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
      byPrefix.get(prefix)!.push(t);
    }
    if (byPrefix.size > 1 && ![...byPrefix.keys()].includes('')) {
      for (const [prefix, types] of byPrefix)
        out.push({ key: `${c.id}:${prefix}`, name: prefix, short: prefix, types: new Set(types) });
    } else {
      out.push({ key: String(c.id), name: c.name, short: SHORT_BY_CAT[c.id] ?? c.name, types: new Set(c.types) });
    }
  }
  return out;
}

interface Group {
  key: string;
  title: string;
  /** 船級整套 */
  isSet: boolean;
  /** 可展開／收攏（乙太轉輪等級、房屋尺寸這類項目較多的分組） */
  collapsible: boolean;
  /** 排序用：數字小的在前，相同時維持資料順序 */
  rank: number;
  projects: Project[];
}

const SIZE_RANK: Record<HouseSize, number> = { S: 0, M: 1, L: 2 };

/** 分組規則：船艦依船級、房屋依尺寸、乙太轉輪依等級，其餘（如轉輪台）依類型 */
function groupOf(p: Project, data: CraftData, index: CraftIndex): Omit<Group, 'projects'> {
  const cls = index.shipClass(p);
  if (cls) return { key: `ship-${cls}`, title: cls, isSet: true, collapsible: false, rank: 10 };
  const size = index.houseSize(p);
  if (size)
    return { key: `size-${size}`, title: HOUSE_SIZE_LABEL[size], isSet: false, collapsible: true, rank: SIZE_RANK[size] };
  const grade = index.wheelGrade(p);
  if (grade !== undefined)
    return { key: `grade-${grade}`, title: `${grade}級乙太轉輪`, isSet: false, collapsible: true, rank: 20 + grade };
  return { key: `t${p.type}`, title: data.types[p.type], isSet: false, collapsible: false, rank: 10 };
}

export function Catalog({
  data,
  index,
  planCount,
  onAdd,
}: {
  data: CraftData;
  index: CraftIndex;
  planCount: Map<number, number>;
  onAdd: (ids: number[]) => void;
}) {
  const categories = useMemo(() => buildCategories(data), [data]);
  const [cat, setCat] = useState<string>('all');
  const [query, setQuery] = useState('');

  // 收攏狀態：一般瀏覽時記住；搜尋時用暫時狀態（預設展開符合項目），清除搜尋後回到原本狀態
  const [folded, setFolded] = usePersistentState<Record<string, true>>('ff14tool.catalog.folded', () => ({}));
  const [searchFolded, setSearchFolded] = useState<Record<string, true>>({});
  useEffect(() => setSearchFolded({}), [query]);
  useEffect(() => {
    try {
      localStorage.removeItem('ff14tool.catalog.collapsed'); // 舊版收合功能留下的資料
    } catch {
      /* ignore */
    }
  }, []);
  const searching = query.trim().length > 0;
  const foldState = searching ? searchFolded : folded;
  const toggleFold = (key: string) =>
    (searching ? setSearchFolded : setFolded)((f) => {
      const next = { ...f };
      if (next[key]) delete next[key];
      else next[key] = true;
      return next;
    });

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (p: Project) => {
      if (!q) return true;
      const size = index.houseSize(p);
      return [data.items[p.item]?.n, data.types[p.type], size && HOUSE_SIZE_LABEL[size]].some((s) =>
        (s ?? '').toLowerCase().includes(q),
      );
    };

    return categories
      .filter((c) => cat === 'all' || c.key === cat)
      .map((c) => {
        const groups = new Map<string, Group>();
        for (const p of data.projects) {
          if (!c.types.has(p.type) || !match(p)) continue;
          const g = groupOf(p, data, index);
          if (!groups.has(g.key)) groups.set(g.key, { ...g, projects: [] });
          groups.get(g.key)!.projects.push(p);
        }
        return { cat: c, groups: [...groups.values()].sort((a, b) => a.rank - b.rank) };
      })
      .filter((s) => s.groups.length > 0);
  }, [data, index, categories, cat, query]);

  const total = sections.reduce((n, s) => n + s.groups.reduce((m, g) => m + g.projects.length, 0), 0);

  return (
    <div className="catalog">
      <div className="pane-head">
        <h2 className="pane-title">專案目錄</h2>
        <span className="pane-count">{total} 項</span>
      </div>

      <div className="catalog-controls">
        <div className="search">
          <Search size={16} className="search-icon" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜尋：鯊魚級、外牆…"
            aria-label="搜尋專案"
          />
          {query && (
            <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="清除搜尋">
              <X size={14} />
            </button>
          )}
        </div>
        <Segmented
          label="專案分類"
          value={cat}
          onChange={setCat}
          className="segmented-fill catalog-tabs"
          options={[
            { value: 'all', label: '全部' },
            ...categories.map((c) => ({ value: c.key, label: <span title={c.name}>{c.short}</span> })),
          ]}
        />
      </div>

      <div className="catalog-list">
        {sections.length === 0 && (
          <div className="empty-mini">
            <Search size={20} aria-hidden="true" />
            <p>找不到「{query}」相關的專案</p>
          </div>
        )}
        {sections.map(({ cat: c, groups }) => (
          <section key={c.key} className="catalog-section" aria-label={c.name}>
            {cat === 'all' && <h3 className="catalog-section-title">{c.name}</h3>}
            {groups.map((g) => (
              <CatalogGroup
                key={g.key}
                data={data}
                group={g}
                open={!g.collapsible || !foldState[g.key]}
                onToggle={() => toggleFold(g.key)}
                planCount={planCount}
                onAdd={onAdd}
              />
            ))}
          </section>
        ))}
      </div>

      {data.meta.date && (
        <p className="data-note">
          資料來源：台服客戶端解包（{data.meta.repo?.split('/')[0]}）· 更新於 {localDate(data.meta.date)}
        </p>
      )}
    </div>
  );
}

/** 以 grid-rows 0fr↔1fr 做高度過場；收攏時設 inert，鍵盤焦點不會跑進隱藏內容 */
function Collapsible({ open, id, children }: { open: boolean; id: string; children: ReactNode }) {
  return (
    <div id={id} className={`collapsible ${open ? 'is-open' : ''}`} inert={!open}>
      <div className="collapsible-inner">{children}</div>
    </div>
  );
}

function CatalogGroup({
  data,
  group: g,
  open,
  onToggle,
  planCount,
  onAdd,
}: {
  data: CraftData;
  group: Group;
  open: boolean;
  onToggle: () => void;
  planCount: Map<number, number>;
  onAdd: (ids: number[]) => void;
}) {
  const bodyId = `catalog-group-${g.key}`;
  const added = g.projects.filter((p) => planCount.has(p.id)).length;

  const items = (
    <ul className="catalog-items">
      {g.projects.map((p) => (
        <CatalogItem key={p.id} data={data} project={p} showType={g.isSet} inPlan={planCount.get(p.id) ?? 0} onAdd={onAdd} />
      ))}
    </ul>
  );

  return (
    <div className="catalog-group">
      <div className={`catalog-group-head ${g.collapsible ? 'is-toggle' : ''}`}>
        {g.collapsible ? (
          <button type="button" className="group-toggle" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
            <ChevronDown size={14} className="group-chevron" aria-hidden="true" />
            <span className="catalog-group-title">{g.title}</span>
            <span className="group-meta">
              {added > 0 && (
                <span className="group-added" title={`已加入 ${added} 項`}>
                  <span className="dot-done" aria-hidden="true" />
                  {added}
                </span>
              )}
              <span className="group-count">{g.projects.length}</span>
            </span>
          </button>
        ) : (
          <span className="catalog-group-title">{g.title}</span>
        )}
        {g.isSet && g.projects.length > 1 && (
          <button
            type="button"
            className="chip-btn"
            onClick={() => onAdd(g.projects.map((p) => p.id))}
            aria-label={`加入整套 ${g.title}（${g.projects.length} 件）`}
          >
            <Layers size={13} aria-hidden="true" />
            整套 ×{g.projects.length}
          </button>
        )}
      </div>
      {g.collapsible ? (
        <Collapsible open={open} id={bodyId}>
          {items}
        </Collapsible>
      ) : (
        items
      )}
    </div>
  );
}

function CatalogItem({
  data,
  project: p,
  showType,
  inPlan,
  onAdd,
}: {
  data: CraftData;
  project: Project;
  showType: boolean;
  inPlan: number;
  onAdd: (ids: number[]) => void;
}) {
  const item = data.items[p.item];
  const phases = p.parts.reduce((n, pt) => n + pt.phases.length, 0);
  return (
    <li>
      <button
        type="button"
        className={`catalog-item ${inPlan ? 'is-added' : ''}`}
        onClick={() => onAdd([p.id])}
        aria-label={`加入計畫：${item?.n}`}
      >
        <GameIcon icon={item?.i ?? 0} size={36} />
        <span className="catalog-item-text">
          <span className="catalog-item-name">{item?.n}</span>
          <span className="catalog-item-sub">
            {showType ? `${data.types[p.type]} · ` : ''}
            {p.parts.length > 1 ? `${p.parts.length} 部件 · ` : ''}
            {phases} 階段
          </span>
        </span>
        {inPlan > 0 && <span className="added-badge">已加入{inPlan > 1 ? ` ×${inPlan}` : ''}</span>}
        <span className="catalog-item-add" aria-hidden="true">
          <Plus size={16} />
        </span>
      </button>
    </li>
  );
}
