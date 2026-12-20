import { Check, ExternalLink, MapPin, Pin, PinOff, PlayCircle, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CopyName, GameIcon } from '../../components/ui';
import {
  ACTION_ICON,
  GIG_LABEL,
  HOOK_LABEL,
  LURE_LABEL,
  SPEED_LABEL,
  TUG_LABEL,
  TUG_MARK,
  formatClock,
  formatDay,
  formatDuration,
  formatEtRange,
  formatPatch,
  oceanTimeText,
} from './format';
import { useNow } from './hooks';
import { BaitChain, FishIcon, FishTags, StatusText, TugBadge, WeatherIcons } from './parts';
import { spotHash } from './route';
import { SpotMap } from './SpotMap';
import type { Fish, FishingData, Method, Spot, Zone } from './types';
import { useFishText, type FishIndex } from './useFishingData';
import { availability, findWindows, isConditional, type FishStatus } from './windows';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

interface Props {
  data: FishingData;
  index: FishIndex;
  fish: Fish;
  caught: boolean;
  pinned: boolean;
  toggleCaught: (id: number) => void;
  togglePinned: (id: number) => void;
  statusOf: (f: Fish, now: number) => FishStatus;
  openFish: (id: number) => void;
  onClose: () => void;
}

interface BodyProps extends Props {
  titleId: string;
}

/** 魚的詳細資料內容（彈出面板與圖鑑右側面板共用） */
function FishDetailBody({ data, index, fish, caught, pinned, toggleCaught, togglePinned, statusOf, openFish, onClose, titleId }: BodyProps) {
  const now = useNow(1000);
  const name = data.items[fish.id]?.n ?? `#${fish.id}`;
  const spot = index.spotOf(fish);
  const zone = index.zoneOf(fish);
  const rates = index.ratesOf(fish);
  const st = statusOf(fish, now);
  const text = useFishText(fish.id);

  // 時間表與出現率：每分鐘重算一次就夠
  const minute = Math.floor(now / 60_000);
  const schedule = useMemo(() => {
    if (!isConditional(fish)) return undefined;
    const from = minute * 60_000;
    const windows = findWindows(fish, rates, from, 10);
    let gap = 0;
    for (let i = 0; i + 1 < windows.length; i++) gap += windows[i + 1].start - windows[i].end;
    return {
      windows,
      week: availability(fish, rates, from, 7),
      /** 平均休眠時長 */
      downtime: windows.length > 1 ? gap / (windows.length - 1) : undefined,
    };
  }, [fish, rates, minute]);
  const ocean = index.isOcean(fish);

  return (
    <>
      <header className="fx-detail-head">
        <FishIcon data={data} id={fish.id} size={56} />
        <div className="fx-detail-title">
          <h2 id={titleId}>
            <CopyName name={name} />
          </h2>
          <div className="fx-detail-meta">
            <span className="fx-patch">版本 {formatPatch(fish.v)}</span>
            {fish.lv && (
              <span>
                等級 {fish.lv[0]}
                {fish.lv[1] > 0 && <span className="stars">{'★'.repeat(fish.lv[1])}</span>}
              </span>
            )}
            {!fish.lg && <span className="badge" title="這種魚不會登錄在釣魚筆記或刺魚筆記，不計入專研釣魚筆記成就">不計入釣魚筆記</span>}
          </div>
          <FishTags data={data} fish={fish} />
        </div>
        <button type="button" className="icon-btn icon-btn-sm fx-detail-close" onClick={onClose} aria-label="關閉">
          <X size={18} />
        </button>
      </header>

      <div className="fx-detail-actions">
        <button type="button" className={`btn btn-sm ${caught ? 'btn-caught' : 'btn-ghost'}`} onClick={() => toggleCaught(fish.id)} aria-pressed={caught}>
          <Check size={15} aria-hidden="true" />
          {caught ? '已釣到' : '標記為已釣到'}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => togglePinned(fish.id)} aria-pressed={pinned}>
          {pinned ? <PinOff size={15} aria-hidden="true" /> : <Pin size={15} aria-hidden="true" />}
          {pinned ? '取消釘選' : '釘選到時鐘'}
        </button>
      </div>

      {!ocean && fish.k && (
        <section className="fx-detail-status" aria-label="目前狀態">
          <StatusText st={st} now={now} fish={fish} />
        </section>
      )}

      <Section title={fish.gig ? '刺魚' : '釣法'} aside={fish.k ? undefined : '依玩家回報整理（Teamcraft）'}>
        {fish.b || fish.gig ? (
          <>
            <div className="fx-bait-full">
              <BaitChain data={data} fish={fish} fishById={index.fishById} size={32} names />
            </div>
            <dl className="fx-facts">
              {fish.tug && (
                <Fact label="竿型">
                  <TugBadge tug={fish.tug} /> {TUG_LABEL[fish.tug]}（{TUG_MARK[fish.tug]}）
                </Fact>
              )}
              {fish.h && (
                <Fact label="提鉤">
                  <GameIcon icon={fish.h === 'p' ? ACTION_ICON.precision : ACTION_ICON.powerful} size={22} />
                  {HOOK_LABEL[fish.h]}
                </Fact>
              )}
              {fish.gig && <Fact label="刺魚">{GIG_LABEL[fish.gig]}</Fact>}
              {fish.spd !== undefined && <Fact label="游動速度">{SPEED_LABEL[fish.spd]}</Fact>}
              {fish.lure && (
                <Fact label="誘餌">
                  <GameIcon icon={fish.lure === 'a' ? ACTION_ICON.ambitious : ACTION_ICON.modest} size={22} />
                  {LURE_LABEL[fish.lure]}
                </Fact>
              )}
              {fish.snag && (
                <Fact label="釣組">
                  <GameIcon icon={ACTION_ICON.snag} size={22} />
                  需要
                </Fact>
              )}
              {fish.fk && (
                <Fact label="傳承錄">
                  <GameIcon icon={data.items[fish.fk]?.i ?? 0} size={22} />
                  {data.items[fish.fk]?.n}
                </Fact>
              )}
              {fish.eye && fish.t && (
                <Fact label="魚眼">
                  <GameIcon icon={ACTION_ICON.fishEyes} size={22} />
                  可無視時間條件
                </Fact>
              )}
              {fish.mg && <Fact label="最低獲得力">{fish.mg}</Fact>}
              {ocean && <Fact label="出海垂釣時段">{oceanTimeText(fish.ot)}</Fact>}
              {fish.vid && (
                <Fact label="攻略影片">
                  <a className="fx-inline-link" href={fish.vid} target="_blank" rel="noreferrer">
                    <PlayCircle size={15} aria-hidden="true" />
                    觀看影片
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                </Fact>
              )}
            </dl>
            {fish.pr && (
              <div className="fx-intuition">
                <div className="fx-intuition-head">
                  <GameIcon icon={ACTION_ICON.intuition} size={24} />
                  <span>
                    漁師之識{fish.it ? `（持續 ${formatDuration(fish.it * 1000)}）` : ''}：先釣到
                  </span>
                </div>
                <ul>
                  {fish.pr.map(([id, n]) => (
                    <li key={id}>
                      <button type="button" className="fx-link-fish" onClick={() => openFish(id)}>
                        <FishIcon data={data} id={id} size={28} />
                        <span>{data.items[id]?.n}</span>
                      </button>
                      <span className="fx-times">× {n}</span>
                      <PredatorStatus fish={index.fishById.get(id)} statusOf={statusOf} now={now} />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        ) : (
          <p className="muted">釣法資料尚未收錄。</p>
        )}
      </Section>

      {fish.m && fish.m.length > 0 && (
        <Section title="所有釣法" aside={`已知 ${fish.m.length} 種組合 · 依玩家回報整理（Teamcraft）`}>
          <MethodTable data={data} methods={fish.m} fishById={index.fishById} />
        </Section>
      )}

      {fish.cv && (
        <Section title="收藏品">
          <table className="fx-table">
            <thead>
              <tr>
                <th scope="col">收藏價值</th>
                <th scope="col">報酬</th>
              </tr>
            </thead>
            <tbody>
              {fish.cv.map((value, i) => (
                <tr key={i}>
                  <td>
                    {['低', '中', '高'][i]}：{value} 以上
                  </td>
                  <td>
                    {fish.cr ? (
                      <span className="fx-reward">
                        <GameIcon icon={data.items[fish.cr[0]]?.i ?? 0} size={20} label={data.items[fish.cr[0]]?.n} />
                        {data.items[fish.cr[0]]?.n} × {fish.cr[i + 1]}
                      </span>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {isConditional(fish) && (
        <Section title="出現條件">
          <dl className="fx-facts">
            <Fact label="時間">{fish.t ? `艾歐澤亞 ${formatEtRange(fish.t)}` : '全天'}</Fact>
            {fish.pw && (
              <Fact label="前一時段天氣">
                <WeatherNames data={data} ids={fish.pw} />
              </Fact>
            )}
            <Fact label="天氣">{fish.w ? <WeatherNames data={data} ids={fish.w} /> : '任意'}</Fact>
          </dl>
        </Section>
      )}

      <Section title="釣場">
        <SpotInfo spot={spot} zone={zone} />
        {fish.s.length > 1 && (
          <div className="fx-other-spots">
            <span className="muted">也會出現在：</span>
            {fish.s.slice(1).map((sid) => {
              const s = data.spots[sid];
              return (
                <a key={sid} className="badge badge-btn" href={spotHash(sid)} target="_blank" rel="noopener" title="在新分頁開啟釣場資訊">
                  {s.n}（{data.zones[s.z].n}）
                </a>
              );
            })}
          </div>
        )}
      </Section>

      {schedule && (
        <Section
          title="時間表"
          aside={[
            schedule.downtime !== undefined && `平均休眠 ${formatDuration(schedule.downtime)}`,
            schedule.week.count > 0 && `未來 7 天出現 ${schedule.week.count} 次`,
            schedule.week.count > 0 && `可釣 ${(schedule.week.ratio * 100).toFixed(1)}% 的時間`,
          ]
            .filter(Boolean)
            .join(' · ')}
        >
          {schedule.windows.length ? (
            <table className="fx-table">
              <thead>
                <tr>
                  <th scope="col">開始</th>
                  <th scope="col">持續</th>
                  <th scope="col">之後休眠</th>
                </tr>
              </thead>
              <tbody>
                {schedule.windows.map((w, i) => {
                  const next = schedule.windows[i + 1];
                  const active = w.start <= now && now < w.end;
                  return (
                    <tr key={w.start} className={active ? 'is-active' : undefined}>
                      <td>
                        <span className="fx-day">{formatDay(w.start, now)}</span> {formatClock(w.start)}
                        {active && <span className="badge badge-success">進行中</span>}
                      </td>
                      <td>{formatDuration(w.end - w.start)}</td>
                      <td className="muted">{next ? formatDuration(next.start - w.end) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <p className="muted">130 天內找不到符合條件的時段。</p>
          )}
        </Section>
      )}

      <Section title="資料">
        {text === undefined ? (
          <p className="muted">載入中…</p>
        ) : text === null ? (
          <p className="muted">說明載入失敗</p>
        ) : text.guide || text.desc ? (
          <div className="fx-texts">
            {text.desc && (
              <div>
                <h4>物品說明</h4>
                <p className="fx-guide">{text.desc}</p>
              </div>
            )}
            {text.guide && (
              <div>
                <h4>釣魚指南</h4>
                <p className="fx-guide">{text.guide}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="muted">沒有說明文字</p>
        )}
      </Section>

      <footer className="fx-detail-links">
        <a href={`https://www.garlandtools.org/db/#item/${fish.id}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
          Garland Tools <ExternalLink size={13} aria-hidden="true" />
        </a>
        <a href={`https://ffxivteamcraft.com/db/zh/item/${fish.id}`} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
          Teamcraft <ExternalLink size={13} aria-hidden="true" />
        </a>
      </footer>
    </>
  );
}

/** 彈出面板（手機、平板與釣魚時鐘使用）：焦點留在面板內，Esc 或點背景關閉 */
export function FishDetail(props: Props) {
  const { fish, onClose } = props;
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();

  // 開啟時焦點移進面板，關閉時還給原本的按鈕
  const opener = useRef<Element | null>(null);
  useEffect(() => {
    opener.current = document.activeElement;
    return () => {
      const el = opener.current;
      if (el instanceof HTMLElement && el.isConnected) el.focus({ preventScroll: true });
    };
  }, []);
  useEffect(() => {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollTo({ top: 0 });
  }, [fish.id]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const trapTab = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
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

  return createPortal(
    <>
      <div className="fx-scrim" aria-hidden="true" onClick={onClose} />
      <div ref={panel} className="fx-detail" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} onKeyDown={trapTab}>
        <FishDetailBody {...props} titleId={titleId} />
      </div>
    </>,
    document.body,
  );
}

/** 圖鑑右側的詳細資料面板（寬螢幕）：不遮住列表，可以一邊看列表一邊切換魚 */
export function FishDetailPanel(props: Props) {
  const panel = useRef<HTMLElement>(null);
  const titleId = useId();
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
    panel.current?.focus({ preventScroll: true });
  }, [props.fish.id]);
  return (
    <section ref={panel} className="fx-detail fx-detail-panel" aria-labelledby={titleId} tabIndex={-1}>
      <FishDetailBody {...props} titleId={titleId} />
    </section>
  );
}

function Section({ title, aside, children }: { title: string; aside?: string; children: ReactNode }) {
  return (
    <section className="fx-detail-section">
      <h3>
        {title}
        {aside && <span className="fx-section-aside">{aside}</span>}
      </h3>
      {children}
    </section>
  );
}

/** 所有已知的釣法，依釣場分組 */
function MethodTable({ data, methods, fishById }: { data: FishingData; methods: Method[]; fishById: Map<number, Fish> }) {
  const bySpot = new Map<number, Method[]>();
  for (const m of methods) {
    if (!bySpot.has(m[0])) bySpot.set(m[0], []);
    bySpot.get(m[0])!.push(m);
  }
  const multi = bySpot.size > 1;
  return (
    <table className="fx-table fx-methods">
      <thead>
        <tr>
          <th scope="col">釣餌</th>
          <th scope="col">竿型</th>
          <th scope="col">提鉤</th>
          <th scope="col">獲得力</th>
        </tr>
      </thead>
      {[...bySpot].map(([sid, list]) => {
        const s = data.spots[sid];
        return (
          <tbody key={sid}>
            {multi && (
              <tr className="fx-methods-spot">
                <th colSpan={4} scope="colgroup">
                  <a href={spotHash(sid)} target="_blank" rel="noopener" title="在新分頁開啟釣場資訊">
                    {s.n}
                    <span className="muted">（{data.zones[s.z].n}）</span>
                  </a>
                </th>
              </tr>
            )}
            {list.map((m) => {
              const bait = data.items[m[1]];
              return (
                <tr key={m.join(',')}>
                  <td>
                    <span className="fx-method-bait">
                      <GameIcon icon={bait?.i ?? 0} size={24} label={bait?.n} />
                      <span>{bait?.n ?? `#${m[1]}`}</span>
                      {fishById.has(m[1]) && <span className="badge">以小釣大</span>}
                      {m[4] === 1 && <span className="badge">釣組</span>}
                    </span>
                  </td>
                  <td>{m[2] ? <TugBadge tug={m[2]} /> : <span className="muted">—</span>}</td>
                  <td>{m[3] ? HOOK_LABEL[m[3]] : <span className="muted">—</span>}</td>
                  <td>{m[5] > 0 ? m[5] : <span className="muted">—</span>}</td>
                </tr>
              );
            })}
          </tbody>
        );
      })}
    </table>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="fx-fact">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function WeatherNames({ data, ids }: { data: FishingData; ids: number[] }) {
  return (
    <span className="fx-weather-names">
      {ids.map((w) => (
        <span key={w} className="fx-weather-name">
          <WeatherIcons data={data} ids={[w]} size={20} />
          {data.weathers[w]?.n}
        </span>
      ))}
    </span>
  );
}

function PredatorStatus({ fish, statusOf, now }: { fish: Fish | undefined; statusOf: (f: Fish, now: number) => FishStatus; now: number }) {
  if (!fish || !isConditional(fish)) return null;
  const st = statusOf(fish, now);
  if (!st.window) return null;
  return st.open ? (
    <span className="badge badge-success">可釣 · 剩 {formatDuration(st.window.end - now)}</span>
  ) : (
    <span className="badge">{formatDuration(st.window.start - now)}後</span>
  );
}

/** 釣場名稱、地區、座標與地圖 */
function SpotInfo({ spot, zone }: { spot: Spot; zone: Zone }) {
  return (
    <div className="fx-spot">
      <div className="fx-spot-text">
        <MapPin size={16} aria-hidden="true" />
        <div>
          <div className="fx-spot-name">
            {spot.n}
            {spot.sp && <span className="badge">刺魚</span>}
          </div>
          <div className="muted">
            {zone.r !== zone.n ? `${zone.r} · ` : ''}
            {zone.n}
            {spot.x !== undefined && spot.y !== undefined && ` · X ${spot.x.toFixed(1)}  Y ${spot.y.toFixed(1)}`}
            {spot.lv > 0 && ` · 釣場等級 ${spot.lv}`}
          </div>
        </div>
      </div>
      <SpotMap spot={spot} zone={zone} />
    </div>
  );
}
