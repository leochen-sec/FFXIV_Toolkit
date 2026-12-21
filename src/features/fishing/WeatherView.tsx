// 天氣計算器（比照魚糕）：地區天氣預報、地區計算器、條件列表
import { ChevronDown, Eye, EyeOff, Pencil, Plus, Search, Share2, Trash2, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent } from 'react';
import { createPortal } from 'react-dom';
import { GameIcon } from '../../components/ui';
import { useToast } from '../../lib/toast';
import { ET_DAY_MS, ET_HOUR_MS, PERIOD_MS, etDate, etHours, periodStart, weatherAt } from './eorzea';
import { formatClockSec, formatDay, formatEtHour, formatMonthDay, formatSpan } from './format';
import { useNow } from './hooks';
import { buildHash, type WeatherTab } from './route';
import type { FishingState } from './state';
import type { FishingData } from './types';
import type { FishIndex } from './useFishingData';
import {
  ALL_HOURS,
  condWindows,
  decodeConds,
  encodeConds,
  forecastGroups,
  hasHour,
  hoursText,
  isBlank,
  regionList,
  weatherZoneIds,
  type CondWindow,
  type ForecastMode,
  type WeatherCond,
} from './weather';

type WeatherState = FishingState['weather'];

interface Props {
  data: FishingData;
  index: FishIndex;
  weather: WeatherState;
  setWeather: (fn: (w: WeatherState) => WeatherState) => void;
  tab: WeatherTab;
  share?: string;
}

const TABS: { tab: WeatherTab; label: string }[] = [
  { tab: 'forecast', label: '地區天氣預報' },
  { tab: 'calc', label: '地區計算器' },
  { tab: 'list', label: '條件列表' },
];

/** 地區計算器的草稿 */
interface Draft {
  region: string;
  z: number;
  p: number[];
  w: number[];
  h: number;
  marker: boolean;
  i?: number;
  custom: boolean;
  base: string;
}

const emptyDraft = (): Draft => ({ region: '', z: 0, p: [], w: [], h: ALL_HOURS, marker: false, custom: false, base: '' });

const goTab = (tab: WeatherTab) => {
  window.location.hash = buildHash({ view: 'weather', tab });
};

export function WeatherView({ data, index, weather, setWeather, tab, share }: Props) {
  const now = useNow(1000);
  const ids = useMemo(() => weatherZoneIds(data, index.zoneOrder), [data, index]);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  /** 編輯中的條件序號 */
  const [editing, setEditing] = useState<number | null>(null);
  const toast = useToast();

  const setConds = (fn: (c: WeatherCond[]) => WeatherCond[]) => setWeather((w) => ({ ...w, conds: fn(w.conds) }));

  const submit = () => {
    const cond: WeatherCond = { z: draft.z, p: draft.p, w: draft.w, h: draft.h };
    if (draft.marker && draft.i) cond.i = draft.i;
    if (editing !== null) {
      setConds((list) => list.map((c, k) => (k === editing ? { ...cond, off: c.off } : c)));
      setEditing(null);
      toast(`已更新條件 #${editing + 1}`);
      goTab('list');
    } else {
      setConds((list) => [...list, cond]);
      toast('已添加至條件列表');
    }
  };

  const edit = (k: number) => {
    const c = weather.conds[k];
    setDraft({ ...emptyDraft(), region: data.zones[c.z]?.r ?? '', z: c.z, p: c.p, w: c.w, h: c.h, marker: !!c.i, i: c.i });
    setEditing(k);
    goTab('calc');
  };

  return (
    <div className="fx-wx">
      <nav className="fx-wx-tabs" aria-label="天氣計算器">
        {TABS.map((t) => (
          <a key={t.tab} href={buildHash({ view: 'weather', tab: t.tab })} className="fx-wx-tab" aria-current={tab === t.tab ? 'page' : undefined}>
            {t.label}
          </a>
        ))}
      </nav>

      {tab === 'forecast' && (
        <Forecast
          data={data}
          ids={ids}
          now={now}
          mode={weather.mode}
          group={weather.group}
          setMode={(mode) => setWeather((w) => ({ ...w, mode, group: '' }))}
          setGroup={(group) => setWeather((w) => ({ ...w, group }))}
        />
      )}
      {tab === 'calc' && (
        <Calculator
          data={data}
          ids={ids}
          now={now}
          draft={draft}
          setDraft={setDraft}
          editing={editing}
          onSubmit={submit}
          onReset={() => {
            setDraft(emptyDraft());
            setEditing(null);
          }}
        />
      )}
      {tab === 'list' && (
        <CondList
          data={data}
          now={now}
          conds={weather.conds}
          setConds={setConds}
          share={share}
          onEdit={edit}
          onAdd={() => {
            setDraft(emptyDraft());
            setEditing(null);
            goTab('calc');
          }}
        />
      )}
    </div>
  );
}

/* ---------- 共用 ---------- */
function WeatherBadge({ data, id, size = 24, sub }: { data: FishingData; id: number; size?: number; sub?: string }) {
  const name = data.weathers[id]?.n ?? '';
  return (
    <span className="fx-wxb">
      <GameIcon icon={data.weathers[id]?.i ?? 0} size={size} className="is-weather" />
      <span className="fx-wxb-name">{name}</span>
      {sub !== undefined && <span className="fx-wxb-sub">{sub}</span>}
    </span>
  );
}

function WeatherPair({ data, prev, wx }: { data: FishingData; prev: number; wx: number }) {
  return (
    <span className="fx-wxpair">
      <WeatherBadge data={data} id={prev} size={22} />
      <span className="fx-wxpair-arrow" aria-label="轉為">
        →
      </span>
      <WeatherBadge data={data} id={wx} size={22} />
    </span>
  );
}

const etHourText = (t: number) => String(Math.round(etHours(t)) % 24);
const etDateText = (t: number) => {
  const d = etDate(t);
  return `${d.month}/${d.day}`;
};
const localStamp = (t: number) => `${formatMonthDay(t)} ${formatClockSec(t)}`;

/* ---------- 地區天氣預報 ---------- */
const FORECAST_COLS = 30;

function Forecast({
  data,
  ids,
  now,
  mode,
  group,
  setMode,
  setGroup,
}: {
  data: FishingData;
  ids: number[];
  now: number;
  mode: ForecastMode;
  group: string;
  setMode: (m: ForecastMode) => void;
  setGroup: (g: string) => void;
}) {
  const groups = useMemo(() => forecastGroups(data, ids, mode), [data, ids, mode]);
  const active = groups.find((g) => g.label === group) ?? groups[0];
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const p0 = periodStart(now);
  // 前置 + 目前 + 之後的時段
  const cols = useMemo(() => Array.from({ length: FORECAST_COLS + 1 }, (_, i) => p0 + (i - 1) * PERIOD_MS), [p0]);
  const [card, setCard] = useState<{ z: number; t: number; x: number; y: number; below: boolean } | null>(null);

  useEffect(() => {
    if (!card) return;
    const hide = () => setCard(null);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && hide();
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    document.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
      document.removeEventListener('keydown', onKey);
    };
  }, [card]);

  const showCard = (e: ReactMouseEvent, toggle: boolean) => {
    const td = (e.target as HTMLElement).closest<HTMLElement>('td[data-z]');
    if (!td) return;
    const z = Number(td.dataset.z);
    const t = Number(td.dataset.t);
    if (toggle && card?.z === z && card.t === t) return setCard(null);
    if (!toggle && card?.z === z && card.t === t) return;
    const r = td.getBoundingClientRect();
    const below = r.top < 190;
    setCard({ z, t, x: Math.min(Math.max(r.left + r.width / 2, 150), window.innerWidth - 150), y: below ? r.bottom + 6 : r.top - 6, below });
  };

  const modeId = useId();
  return (
    <section className="fx-wx-panel" aria-label="地區天氣預報">
      <div className="fx-wx-field">
        <span className="fx-wx-label" id={modeId}>
          分類方式
        </span>
        <div className="fx-seg" role="group" aria-labelledby={modeId}>
          {(
            [
              ['region', '地區'],
              ['version', '版本'],
            ] as const
          ).map(([v, label]) => (
            <button key={v} type="button" className="fx-seg-btn" aria-pressed={mode === v} onClick={() => setMode(v)}>
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className="fx-chips fx-wx-groups" role="group" aria-label="分組">
        {groups.map((g) => (
          <button key={g.label} type="button" className="fx-chip" aria-pressed={g === active} onClick={() => setGroup(g.label)}>
            {g.label}
          </button>
        ))}
      </div>

      <div className="fx-fc-scroll">
        <table className="fx-fc" onMouseLeave={() => setCard(null)}>
          <thead>
            <tr>
              <th scope="col" className="fx-fc-zone">
                區域
              </th>
              {cols.map((p, i) => (
                <th key={p} scope="col" className={i === 0 ? 'is-prev' : i === 1 ? 'is-now' : undefined}>
                  {i === 0 ? (
                    '前置'
                  ) : (
                    <>
                      <span className="fx-fc-et">
                        <span className="sr-only">ET </span>
                        {etHourText(p)}
                      </span>
                      <span className="fx-fc-lt">{i === 1 ? '現在' : formatClockSec(p).slice(0, 5)}</span>
                    </>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody onMouseOver={(e) => showCard(e, false)} onClick={(e) => showCard(e, true)}>
            {active?.regions.map((r) => {
              const closed = collapsed.has(r.name);
              return [
                <tr key={`r-${r.name}`} className="fx-fc-region">
                  <th colSpan={cols.length + 1} scope="colgroup">
                    <button
                      type="button"
                      aria-expanded={!closed}
                      onClick={() =>
                        setCollapsed((s) => {
                          const n = new Set(s);
                          if (closed) n.delete(r.name);
                          else n.add(r.name);
                          return n;
                        })
                      }
                    >
                      <ChevronDown size={14} aria-hidden="true" />
                      {r.name}
                    </button>
                  </th>
                </tr>,
                ...(closed
                  ? []
                  : r.zones.map((id) => (
                      <tr key={id}>
                        <th scope="row" className="fx-fc-zone">
                          {data.zones[id].n}
                        </th>
                        {cols.map((p, i) => {
                          const w = weatherAt(data.zones[id].w, p);
                          return (
                            <td key={p} data-z={id} data-t={p} className={i === 0 ? 'is-prev' : i === 1 ? 'is-now' : undefined}>
                              <WeatherBadge data={data} id={w} />
                            </td>
                          );
                        })}
                      </tr>
                    ))),
              ];
            })}
          </tbody>
        </table>
      </div>
      <p className="fx-wx-hint">滑過（或點一下）天氣可看前後時段與本地時間；欄位上方的數字是艾歐澤亞時間，下方是本地時間。</p>
      {card && createPortal(<ForecastCard data={data} {...card} now={now} />, document.body)}
    </section>
  );
}

function ForecastCard({ data, z, t, x, y, below, now }: { data: FishingData; z: number; t: number; x: number; y: number; below: boolean; now: number }) {
  const rates = data.zones[z].w;
  const seq = [t - PERIOD_MS, t, t + PERIOD_MS];
  const stamp = (p: number) => `${formatMonthDay(p)}（${formatDay(p, now)}）${formatClockSec(p)}（ET ${formatEtHour(etHours(p))}）`;
  return (
    <div className={`fx-fc-card ${below ? 'is-below' : ''}`} style={{ left: x, top: y }} role="tooltip">
      <strong className="fx-fc-card-title">{data.zones[z].n}</strong>
      <div className="fx-fc-card-seq">
        {seq.map((p, k) => [
          k > 0 ? (
            <span key={`a${p}`} className="fx-wxpair-arrow" aria-hidden="true">
              →
            </span>
          ) : null,
          <span key={p} className={k === 1 ? 'is-cur' : undefined}>
            <WeatherBadge data={data} id={weatherAt(rates, p)} size={28} sub={etHourText(p)} />
          </span>,
        ])}
      </div>
      <p>開始時間：{stamp(t)}</p>
      <p>結束時間：{stamp(t + PERIOD_MS)}</p>
    </div>
  );
}

/* ---------- 地區計算器 ---------- */
const PAGE = 10;
const DAY_PAGE = 12;

/** datetime-local 的值 */
function toLocalInput(t: number): string {
  const d = new Date(t - new Date(t).getTimezoneOffset() * 60_000);
  return d.toISOString().slice(0, 16);
}

function Calculator({
  data,
  ids,
  now,
  draft,
  setDraft,
  editing,
  onSubmit,
  onReset,
}: {
  data: FishingData;
  ids: number[];
  now: number;
  draft: Draft;
  setDraft: (fn: (d: Draft) => Draft) => void;
  editing: number | null;
  onSubmit: () => void;
  onReset: () => void;
}) {
  const regions = useMemo(() => regionList(data, ids), [data, ids]);
  const zone = draft.z ? data.zones[draft.z] : undefined;
  const possible = useMemo(() => [...new Set(zone?.w?.map(([w]) => w) ?? [])], [zone]);
  const region = regions.find((r) => r.name === draft.region);
  const base = draft.custom && draft.base ? new Date(draft.base).getTime() || now : now;
  const blank = isBlank(draft);
  const canSubmit = !!zone && !blank && draft.h > 0 && (!draft.marker || !!draft.i);
  const ids2 = { region: useId(), base: useId(), hours: useId() };

  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const toggleWx = (key: 'p' | 'w', w: number) => setDraft((d) => ({ ...d, [key]: d[key].includes(w) ? d[key].filter((x) => x !== w) : [...d[key], w] }));

  const chips = (key: 'p' | 'w', label: string) => (
    <div className="fx-wx-field">
      <span className="fx-wx-label">{label}</span>
      {zone ? (
        <div className="fx-chips" role="group" aria-label={label}>
          {possible.map((w) => (
            <button key={w} type="button" className="fx-chip fx-chip-weather" aria-pressed={draft[key].includes(w)} onClick={() => toggleWx(key, w)}>
              <GameIcon icon={data.weathers[w]?.i ?? 0} size={20} className="is-weather" />
              {data.weathers[w]?.n}
            </button>
          ))}
        </div>
      ) : (
        <span className="muted">請先選擇地區</span>
      )}
    </div>
  );

  return (
    <section className="fx-wx-panel" aria-labelledby="fx-calc-title">
      <h2 className="fx-wx-title" id="fx-calc-title">
        {zone?.n ?? '地區計算器'}
        {editing !== null && <span className="badge badge-gold">編輯條件 #{editing + 1}</span>}
      </h2>

      <div className="fx-wx-form">
        <div className="fx-wx-field">
          <label className="fx-wx-label" htmlFor={ids2.region}>
            區域
          </label>
          <select id={ids2.region} className="fx-input" value={draft.region} onChange={(e) => set({ region: e.target.value, z: 0, p: [], w: [] })}>
            <option value="">選擇區域</option>
            {regions.map((r) => (
              <option key={r.name} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="fx-wx-field">
          <span className="fx-wx-label">地區</span>
          {region ? (
            <div className="fx-chips" role="group" aria-label="地區">
              {region.zones.map((id) => (
                <button key={id} type="button" className="fx-chip" aria-pressed={draft.z === id} onClick={() => set({ z: id, p: [], w: [] })}>
                  {data.zones[id].n}
                </button>
              ))}
            </div>
          ) : (
            <span className="muted">請先選擇區域</span>
          )}
        </div>
        {chips('p', '前置天氣')}
        {chips('w', '目標天氣')}

        <div className="fx-wx-field">
          <span className="fx-wx-label" id={ids2.hours}>
            時間範圍（艾歐澤亞時間）
          </span>
          <div className="fx-hours" role="group" aria-labelledby={ids2.hours}>
            {Array.from({ length: 24 }, (_, h) => (
              <button key={h} type="button" className="fx-hour" aria-pressed={hasHour(draft.h, h)} onClick={() => set({ h: draft.h ^ (1 << h) })} aria-label={`${h} 點`}>
                {h}
              </button>
            ))}
          </div>
          <span className="fx-wx-hint">
            {draft.h ? `已選擇：${hoursText(draft.h)}` : '請至少選擇一個小時'}
            {draft.h !== ALL_HOURS && (
              <button type="button" className="fx-link-btn" onClick={() => set({ h: ALL_HOURS })}>
                全選
              </button>
            )}
          </span>
        </div>

        <MarkerPicker data={data} draft={draft} set={set} />

        <div className="fx-wx-actions">
          <button type="button" className="btn btn-ghost btn-sm fx-btn-danger" onClick={onReset}>
            重置
          </button>
          <button type="button" className="btn btn-primary btn-sm" disabled={!canSubmit} onClick={onSubmit}>
            {editing !== null ? '更新條件' : '添加至條件列表'}
          </button>
        </div>
        {!canSubmit && zone && (
          <p className="fx-wx-hint fx-wx-actions-hint">
            {blank ? '選擇天氣或縮小時間範圍後才能加入條件列表。' : draft.marker && !draft.i ? '請選擇標記圖示，或關閉「標記圖示」。' : ''}
          </p>
        )}
      </div>

      <div className="fx-wx-box">
        <label className="fx-switch">
          <input type="checkbox" role="switch" checked={draft.custom} onChange={(e) => set({ custom: e.target.checked, base: e.target.checked ? toLocalInput(now) : '' })} />
          <span className="fx-switch-track" aria-hidden="true" />
          使用自訂時間
        </label>
        <span className="fx-wx-hint">從指定的本地時間開始計算，可查詢過去或未來的天氣。</span>
        {draft.custom && (
          <div className="fx-wx-field">
            <label className="fx-wx-label" htmlFor={ids2.base}>
              基準時間
            </label>
            <input id={ids2.base} type="datetime-local" className="fx-input" value={draft.base} onChange={(e) => set({ base: e.target.value })} />
          </div>
        )}
      </div>

      {!zone ? (
        <p className="fx-wx-empty">選擇地區後會顯示天氣時間表；再選擇天氣或時間範圍，就會列出符合條件的時間窗口。</p>
      ) : !draft.h ? (
        <p className="fx-wx-empty">請至少選擇一個小時。</p>
      ) : blank ? (
        <DayTable data={data} z={draft.z} base={base} now={now} />
      ) : (
        <WindowTable data={data} title="時間窗口" conds={[{ z: draft.z, p: draft.p, w: draft.w, h: draft.h }]} base={base} now={now} />
      )}
    </section>
  );
}

function MarkerPicker({ data, draft, set }: { data: FishingData; draft: Draft; set: (p: Partial<Draft>) => void }) {
  const [q, setQ] = useState('');
  const inputId = useId();
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return [];
    const out: number[] = [];
    for (const [id, it] of Object.entries(data.items)) {
      if (it.n.toLowerCase().includes(s)) out.push(Number(id));
      if (out.length >= 8) break;
    }
    return out;
  }, [q, data]);
  return (
    <div className="fx-wx-field">
      <label className="fx-switch">
        <input type="checkbox" role="switch" checked={draft.marker} onChange={(e) => set({ marker: e.target.checked })} />
        <span className="fx-switch-track" aria-hidden="true" />
        標記圖示
      </label>
      {draft.marker && (
        <div className="fx-marker">
          {draft.i ? (
            <span className="fx-marker-picked">
              <GameIcon icon={data.items[draft.i]?.i ?? 0} size={28} />
              {data.items[draft.i]?.n}
              <button type="button" className="icon-btn icon-btn-sm" onClick={() => set({ i: undefined })} aria-label="移除標記圖示">
                <X size={14} />
              </button>
            </span>
          ) : (
            <>
              <label className="search fx-search">
                <Search className="search-icon" size={16} aria-hidden="true" />
                <input id={inputId} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="輸入魚或魚餌名稱" aria-label="搜尋魚或魚餌" />
              </label>
              {results.length > 0 && (
                <ul className="fx-marker-list" aria-label="搜尋結果">
                  {results.map((id) => (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => {
                          set({ i: id });
                          setQ('');
                        }}
                      >
                        <GameIcon icon={data.items[id]?.i ?? 0} size={24} />
                        {data.items[id]?.n}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {q.trim() && results.length === 0 && <span className="fx-wx-hint">找不到符合的物品</span>}
            </>
          )}
          <span className="fx-wx-hint">在條件列表與時間窗口中以這個圖示代表條件。</span>
        </div>
      )}
    </div>
  );
}

/** 只選了地區：依艾歐澤亞日列出每個時段的天氣 */
function DayTable({ data, z, base, now }: { data: FishingData; z: number; base: number; now: number }) {
  const [more, setMore] = useState(0);
  const rates = data.zones[z].w;
  const first = Math.floor(base / ET_DAY_MS) * ET_DAY_MS - 3 * ET_DAY_MS;
  const days = Array.from({ length: 3 + DAY_PAGE * (more + 1) }, (_, k) => first + k * ET_DAY_MS);
  return (
    <div className="fx-wx-result">
      <h3 className="fx-wx-subtitle">{data.zones[z].n}</h3>
      <div className="fx-wtable-scroll">
        <table className="fx-wtable fx-daytable">
          <thead>
            <tr>
              <th scope="col">日期</th>
              <th scope="col">ET 0</th>
              <th scope="col">ET 8</th>
              <th scope="col">ET 16</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d}>
                <th scope="row">{formatMonthDay(d)}</th>
                {[0, 1, 2].map((k) => {
                  const p = d + k * PERIOD_MS;
                  const active = p <= now && now < p + PERIOD_MS;
                  return (
                    <td key={k} className={active ? 'is-active' : p + PERIOD_MS <= now ? 'is-past' : undefined}>
                      <span className="fx-daycell">
                        <time dateTime={new Date(p).toISOString()}>{formatClockSec(p)}</time>
                        <WeatherBadge data={data} id={weatherAt(rates, p)} />
                        {active && <span className="sr-only">（目前）</span>}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="btn btn-ghost fx-more" onClick={() => setMore((n) => n + 1)}>
        載入更多
      </button>
    </div>
  );
}

/** 符合條件的時間窗口（多個條件時合併排序） */
function WindowTable({
  data,
  title,
  conds,
  base,
  now,
  numbers,
}: {
  data: FishingData;
  title: string;
  conds: (WeatherCond & { n?: number })[];
  base: number;
  now: number;
  /** 顯示「條件」欄 */
  numbers?: boolean;
}) {
  const [limit, setLimit] = useState(PAGE);
  const minute = Math.floor(base / 60_000);
  const key = JSON.stringify(conds);
  const rows = useMemo(() => {
    const from = minute * 60_000;
    const all: CondWindow[] = [];
    conds.forEach((c) => {
      for (const w of condWindows(data.zones[c.z]?.w, c, from, limit)) all.push({ ...w, cond: c.n });
    });
    return all.sort((a, b) => a.start - b.start || (a.cond ?? 0) - (b.cond ?? 0)).slice(0, limit);
    // 以條件內容（key）與分鐘為準重算
  }, [data, key, minute, limit]);
  const byN = new Map(conds.map((c) => [c.n, c]));
  return (
    <div className="fx-wx-result">
      <h3 className="fx-wx-subtitle">{title}</h3>
      {rows.length === 0 ? (
        <p className="fx-wx-empty">約 160 天內找不到符合條件的時段，請放寬條件。</p>
      ) : (
        <>
          <div className="fx-wtable-scroll">
            <table className="fx-wtable">
              <thead>
                <tr>
                  {numbers && <th scope="col">條件</th>}
                  <th scope="col">時間範圍</th>
                  <th scope="col">時間範圍（ET）</th>
                  <th scope="col">天氣</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((w) => {
                  const active = w.start <= now && now < w.end;
                  const c = w.cond !== undefined ? byN.get(w.cond) : undefined;
                  return (
                    <tr key={`${w.cond}-${w.start}`} className={active ? 'is-active' : undefined}>
                      {numbers && (
                        <td>
                          <CondLabel data={data} cond={c} n={w.cond ?? 0} />
                        </td>
                      )}
                      <td className="fx-wtable-time">
                        {localStamp(w.start)} - {formatClockSec(w.end)} <span className="muted">({formatSpan(w.end - w.start)})</span>
                        {active && <span className="badge badge-success">進行中</span>}
                      </td>
                      <td className="fx-wtable-time">
                        {etDateText(w.start)} {formatEtHour(etHours(w.start))} - {formatEtHour(etHours(w.end))}{' '}
                        <span className="muted">({Math.round((w.end - w.start) / ET_HOUR_MS)}h)</span>
                      </td>
                      <td>
                        <WeatherPair data={data} prev={w.prev} wx={w.wx} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <button type="button" className="btn btn-ghost fx-more" onClick={() => setLimit((n) => n + PAGE)}>
            載入更多
          </button>
        </>
      )}
    </div>
  );
}

function CondLabel({ data, cond, n }: { data: FishingData; cond?: WeatherCond; n: number }) {
  return (
    <span className="fx-cond-n">
      {cond?.i ? <GameIcon icon={data.items[cond.i]?.i ?? 0} size={24} label={data.items[cond.i]?.n} /> : null}#{n}
    </span>
  );
}

/* ---------- 條件列表 ---------- */
function CondList({
  data,
  now,
  conds,
  setConds,
  share,
  onEdit,
  onAdd,
}: {
  data: FishingData;
  now: number;
  conds: WeatherCond[];
  setConds: (fn: (c: WeatherCond[]) => WeatherCond[]) => void;
  share?: string;
  onEdit: (k: number) => void;
  onAdd: () => void;
}) {
  const toast = useToast();
  const shared = useMemo(() => (share ? decodeConds(share, data) : []), [share, data]);
  const listRef = useRef<HTMLHeadingElement>(null);
  const visible = conds.map((c, k) => ({ ...c, n: k + 1 })).filter((c) => !c.off && !isBlank(c) && data.zones[c.z]?.w);

  const leaveShare = () => {
    window.location.hash = buildHash({ view: 'weather', tab: 'list' });
    listRef.current?.focus();
  };
  const copyShare = async () => {
    const url = `${window.location.origin}${window.location.pathname}${buildHash({ view: 'weather', tab: 'list', share: encodeConds(conds) })}`;
    try {
      await navigator.clipboard.writeText(url);
      toast('已複製分享連結');
    } catch {
      window.prompt('複製這個分享連結：', url);
    }
  };

  return (
    <section className="fx-wx-panel" aria-labelledby="fx-list-title">
      {shared.length > 0 && (
        <div className="fx-share-banner" role="region" aria-label="分享的條件">
          <p>
            這個連結分享了 <strong>{shared.length}</strong> 個天氣條件。
          </p>
          <div className="fx-share-actions">
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setConds((list) => [...list, ...shared]);
                toast(`已加入 ${shared.length} 個條件`);
                leaveShare();
              }}
            >
              加入我的條件列表
            </button>
            {conds.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  if (!window.confirm(`要用分享的 ${shared.length} 個條件取代目前的 ${conds.length} 個條件嗎？`)) return;
                  setConds(() => shared);
                  toast('已取代條件列表');
                  leaveShare();
                }}
              >
                取代目前的列表
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={leaveShare}>
              略過
            </button>
          </div>
        </div>
      )}

      <div className="fx-wx-head">
        <h2 className="fx-wx-title" id="fx-list-title" ref={listRef} tabIndex={-1}>
          條件列表
        </h2>
        <div className="fx-wx-head-actions">
          <button type="button" className="btn btn-ghost btn-sm" onClick={copyShare} disabled={!conds.length}>
            <Share2 size={15} aria-hidden="true" />
            分享
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={!conds.length}
            onClick={() => {
              if (window.confirm(`要清空全部 ${conds.length} 個條件嗎？`)) setConds(() => []);
            }}
          >
            <Trash2 size={15} aria-hidden="true" />
            清空
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={onAdd}>
            <Plus size={15} aria-hidden="true" />
            添加條件
          </button>
        </div>
      </div>

      {conds.length === 0 ? (
        <p className="fx-wx-empty">尚未添加任何條件。點「添加條件」，在地區計算器選好地區與天氣後加入。</p>
      ) : (
        <div className="fx-wtable-scroll">
          <table className="fx-wtable fx-condtable">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">區域</th>
                <th scope="col">地區</th>
                <th scope="col">天氣</th>
                <th scope="col">時間範圍（ET）</th>
                <th scope="col">
                  <span className="sr-only">操作</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {conds.map((c, k) => {
                const zone = data.zones[c.z];
                return (
                  <tr key={k} className={c.off ? 'is-off' : undefined}>
                    <td>
                      <CondLabel data={data} cond={c} n={k + 1} />
                    </td>
                    <td>{zone?.r ?? '—'}</td>
                    <td>{zone?.n ?? `#${c.z}`}</td>
                    <td>
                      <CondWeather data={data} cond={c} />
                    </td>
                    <td className="fx-wtable-time">{c.h === ALL_HOURS ? '-' : hoursText(c.h)}</td>
                    <td>
                      <span className="fx-cond-actions">
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm"
                          aria-pressed={!c.off}
                          aria-label={c.off ? `顯示條件 #${k + 1} 的時段` : `隱藏條件 #${k + 1} 的時段`}
                          title={c.off ? '顯示時段' : '隱藏時段'}
                          onClick={() => setConds((list) => list.map((x, j) => (j === k ? { ...x, off: !x.off || undefined } : x)))}
                        >
                          {c.off ? <EyeOff size={16} /> : <Eye size={16} />}
                        </button>
                        <button type="button" className="icon-btn icon-btn-sm" aria-label={`編輯條件 #${k + 1}`} title="編輯" onClick={() => onEdit(k)}>
                          <Pencil size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn icon-btn-sm fx-btn-danger"
                          aria-label={`刪除條件 #${k + 1}`}
                          title="刪除"
                          onClick={() => {
                            setConds((list) => list.filter((_, j) => j !== k));
                            toast(`已刪除條件 #${k + 1}`);
                          }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="fx-wx-result">
          <h3 className="fx-wx-subtitle">時間窗口</h3>
          <p className="fx-wx-empty">暫無時間窗口。添加有效條件（或打開已隱藏的條件）以查看結果。</p>
        </div>
      ) : (
        <WindowTable data={data} title="時間窗口" conds={visible} base={now} now={now} numbers />
      )}
    </section>
  );
}

function CondWeather({ data, cond }: { data: FishingData; cond: WeatherCond }) {
  if (!cond.p.length && !cond.w.length) return <span className="muted">-</span>;
  const icons = (list: number[]) =>
    list.length ? (
      list.map((w) => <GameIcon key={w} icon={data.weathers[w]?.i ?? 0} size={22} label={data.weathers[w]?.n} className="is-weather" />)
    ) : (
      <span className="muted">不限</span>
    );
  return (
    <span className="fx-wxpair">
      <span className="fx-cond-icons" title={cond.p.map((w) => data.weathers[w]?.n).join('、') || '不限'}>
        {icons(cond.p)}
      </span>
      <span className="fx-wxpair-arrow" aria-label="轉為">
        →
      </span>
      <span className="fx-cond-icons" title={cond.w.map((w) => data.weathers[w]?.n).join('、') || '不限'}>
        {icons(cond.w)}
      </span>
    </span>
  );
}
