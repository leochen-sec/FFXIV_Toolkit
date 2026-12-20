import { Check, ExternalLink, MapPin, Pin, PinOff, X } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CopyName, GameIcon } from '../../components/ui';
import {
  ACTION_ICON,
  GIG_LABEL,
  HOOK_LABEL,
  LURE_LABEL,
  TUG_LABEL,
  TUG_MARK,
  formatClock,
  formatDay,
  formatDuration,
  formatEtRange,
  formatPatch,
} from './format';
import { useNow } from './hooks';
import { BaitChain, FishIcon, FishTags, StatusText, TugBadge, WeatherIcons } from './parts';
import type { Fish, FishingData, Spot, Zone } from './types';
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

export function FishDetail({ data, index, fish, caught, pinned, toggleCaught, togglePinned, statusOf, openFish, onClose }: Props) {
  const now = useNow(1000);
  const panel = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const name = data.items[fish.id]?.n ?? `#${fish.id}`;
  const spot = index.spotOf(fish);
  const zone = index.zoneOf(fish);
  const rates = index.ratesOf(fish);
  const st = statusOf(fish, now);
  const text = useFishText(fish.id);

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

  // 時間表與出現率：每分鐘重算一次就夠
  const minute = Math.floor(now / 60_000);
  const schedule = useMemo(() => {
    if (!isConditional(fish)) return undefined;
    const from = minute * 60_000;
    return {
      windows: findWindows(fish, rates, from, 10),
      week: availability(fish, rates, from, 7),
    };
  }, [fish, rates, minute]);

  return createPortal(
    <>
      <div className="fx-scrim" aria-hidden="true" onClick={onClose} />
      <div
        ref={panel}
        className="fx-detail"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onKeyDown={trapTab}
      >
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

        {!index.isOcean(fish) && fish.k && (
          <section className="fx-detail-status" aria-label="目前狀態">
            <StatusText st={st} now={now} fish={fish} />
          </section>
        )}

        <Section title="釣法">
          {fish.k ? (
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
            <p className="muted">
              {index.isOcean(fish) ? '出海垂釣的魚，依航線與時段出現。' : '沒有特殊條件的魚，釣法資料尚未收錄。'}
            </p>
          )}
        </Section>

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
                  <span key={sid} className="badge">
                    {s.n}（{data.zones[s.z].n}）
                  </span>
                );
              })}
            </div>
          )}
        </Section>

        {schedule && (
          <Section title="時間表" aside={schedule.week.count > 0 ? `未來 7 天出現 ${schedule.week.count} 次 · 可釣 ${(schedule.week.ratio * 100).toFixed(1)}% 的時間` : undefined}>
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

        <Section title="釣魚指南">
          {text === undefined ? (
            <p className="muted">載入中…</p>
          ) : text === null ? (
            <p className="muted">說明載入失敗</p>
          ) : text ? (
            <p className="fx-guide">{text}</p>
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
      </div>
    </>,
    document.body,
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

/** 釣場資訊與地圖（地圖圖片來自 XIVAPI，點一下放大） */
function SpotInfo({ spot, zone }: { spot: Spot; zone: Zone }) {
  const [zoom, setZoom] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setZoom(false);
    setFailed(false);
  }, [spot]);
  const hasCoord = spot.x !== undefined && spot.y !== undefined && zone.sf;
  const pos = hasCoord
    ? { left: `${((spot.x! - 1) * (zone.sf! / 100) * 100) / 41}%`, top: `${((spot.y! - 1) * (zone.sf! / 100) * 100) / 41}%` }
    : undefined;
  const [mapId, mapIndex] = zone.m?.split('/') ?? [];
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
            {hasCoord && ` · X ${spot.x!.toFixed(1)}  Y ${spot.y!.toFixed(1)}`}
            {spot.lv > 0 && ` · 釣場等級 ${spot.lv}`}
          </div>
        </div>
      </div>
      {mapId && mapIndex && !failed && pos && (
        <button
          type="button"
          className={`fx-map ${zoom ? 'is-zoom' : ''}`}
          onClick={() => setZoom((z) => !z)}
          aria-label={zoom ? '縮小地圖' : '放大地圖'}
          aria-pressed={zoom}
        >
          <span className="fx-map-inner" style={zoom ? { transformOrigin: `${pos.left} ${pos.top}` } : undefined}>
            <img
              src={`https://v2.xivapi.com/api/asset/map/${mapId}/${mapIndex}`}
              alt={`${zone.n}地圖`}
              loading="lazy"
              decoding="async"
              onError={() => setFailed(true)}
            />
            <span className="fx-map-marker" style={pos} aria-hidden="true" />
          </span>
          <span className="fx-map-hint">{zoom ? '點一下縮小' : '點一下放大'}</span>
        </button>
      )}
    </div>
  );
}
