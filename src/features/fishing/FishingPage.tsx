import { AlertTriangle, BookOpen, CloudSun, Loader2, Ship, Timer } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ToastContext } from '../../lib/toast';
import { useMediaQuery, usePersistentState } from '../../lib/usePersistentState';
import { formatEt } from './eorzea';
import { FishClock } from './FishClock';
import { FishDetail } from './FishDetail';
import { FishLog } from './FishLog';
import { formatClock } from './format';
import { useNow, useStatusCache } from './hooks';
import { STORAGE_KEY, emptyState, migrateState, toggleIn, type FishingState } from './state';
import { buildHash, parseFishingHash, type FishView } from './route';
import { useFishIndex, useFishingData } from './useFishingData';
import { OceanRouteView, OceanSchedule } from './OceanView';
import { WeatherView } from './WeatherView';

const VIEWS: { v: FishView; label: string; short: string; icon: typeof Timer }[] = [
  { v: 'clock', label: '釣魚時鐘', short: '時鐘', icon: Timer },
  { v: 'log', label: '魚類圖鑑', short: '圖鑑', icon: BookOpen },
  { v: 'ocean', label: '出海垂釣', short: '海釣', icon: Ship },
  { v: 'weather', label: '天氣計算器', short: '天氣', icon: CloudSun },
];

function useFishingRoute() {
  const [route, setRoute] = useState(() => parseFishingHash(window.location.hash));
  useEffect(() => {
    const on = () => setRoute(parseFishingHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

export default function FishingPage() {
  const { state: load, retry } = useFishingData();
  const data = load.status === 'ready' ? load.data : undefined;
  const index = useFishIndex(data);
  const route = useFishingRoute();
  const [state, setState] = usePersistentState<FishingState>(STORAGE_KEY, emptyState, migrateState);
  const statusOf = useStatusCache(index, data);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // ---- 導覽：開啟詳細資料時新增一筆瀏覽紀錄，按返回鍵即可關閉 ----
  const openedInApp = useRef(false);
  const go = useCallback((view: FishView) => {
    openedInApp.current = false;
    window.location.hash = buildHash({ view });
    window.scrollTo({ top: 0 });
  }, []);
  // 開啟／關閉詳細資料時保留目前的頁面（含釣場頁的釣場 ID）
  const openFish = useCallback((id: number) => {
    const cur = parseFishingHash(window.location.hash);
    if (cur.fish !== undefined) {
      // 詳細資料內切換到另一條魚：取代目前紀錄，關閉後回到列表
      history.replaceState(null, '', buildHash({ ...cur, fish: id }));
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    } else {
      openedInApp.current = true;
      window.location.hash = buildHash({ ...cur, fish: id });
    }
  }, []);
  const closeFish = useCallback(() => {
    if (openedInApp.current) {
      openedInApp.current = false;
      history.back();
    } else {
      history.replaceState(null, '', buildHash({ ...parseFishingHash(window.location.hash), fish: undefined }));
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  }, []);

  // ---- 狀態操作 ----
  const toggleCaught = useCallback((id: number) => setState((s) => ({ ...s, caught: toggleIn(s.caught, id) })), [setState]);
  const setCaughtMany = useCallback(
    (ids: number[], caught: boolean) =>
      setState((s) => {
        const set = new Set(s.caught);
        for (const id of ids) {
          if (caught) set.add(id);
          else set.delete(id);
        }
        return { ...s, caught: [...set] };
      }),
    [setState],
  );
  const togglePinned = useCallback(
    (id: number) => {
      setState((s) => ({ ...s, pinned: toggleIn(s.pinned, id) }));
      if (data) {
        const name = data.items[id]?.n;
        showToast(state.pinned.includes(id) ? `已取消釘選「${name}」` : `已釘選「${name}」到時鐘最上方`);
      }
    },
    [setState, data, showToast, state.pinned],
  );
  const setClock = useCallback((fn: (c: FishingState['clock']) => FishingState['clock']) => setState((s) => ({ ...s, clock: fn(s.clock) })), [setState]);
  const setLog = useCallback((fn: (c: FishingState['log']) => FishingState['log']) => setState((s) => ({ ...s, log: fn(s.log) })), [setState]);
  const setWeather = useCallback(
    (fn: (w: FishingState['weather']) => FishingState['weather']) => setState((s) => ({ ...s, weather: fn(s.weather) })),
    [setState],
  );

  // 寬螢幕的圖鑑釣場頁把詳細資料放在右側面板，其他情況用彈出面板
  const wide = useMediaQuery('(min-width: 1280px)');
  const inlineDetail = wide && route.view === 'log' && route.spot !== undefined;
  const detailFish = route.fish !== undefined && !inlineDetail ? index?.fishById.get(route.fish) : undefined;
  const caughtSet = useMemo(() => new Set(state.caught), [state.caught]);

  const spotName =
    route.view === 'log' && route.spot !== undefined
      ? data?.spots[route.spot]?.n
      : route.view === 'ocean' && route.route !== undefined
        ? data?.ocean?.routes[route.route]?.n
        : undefined;
  useEffect(() => {
    const label = VIEWS.find((v) => v.v === route.view)?.label;
    document.title = `${spotName ? `${spotName} · ` : ''}${label} · FF14 工具箱`;
  }, [route.view, spotName]);

  if (load.status === 'loading') {
    return (
      <div className="page-status" role="status">
        <Loader2 className="spin" size={28} aria-hidden="true" />
        <p>載入釣魚資料中…</p>
      </div>
    );
  }
  if (load.status === 'error' || !data || !index) {
    return (
      <div className="page-status" role="alert">
        <AlertTriangle size={28} aria-hidden="true" />
        <p>資料載入失敗{load.status === 'error' ? `（${load.error}）` : ''}</p>
        <button type="button" className="btn btn-primary" onClick={retry}>
          重新載入
        </button>
      </div>
    );
  }

  return (
    <ToastContext.Provider value={showToast}>
      <div className="fx-page">
        <div className="fx-subbar">
          <div className="fx-subbar-inner">
            <nav className="segmented fx-views" aria-label="釣魚工具">
              {VIEWS.map((t) => (
                <a
                  key={t.v}
                  href={buildHash({ view: t.v })}
                  className="segmented-item"
                  aria-current={route.view === t.v ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    go(t.v);
                  }}
                >
                  <t.icon size={16} aria-hidden="true" />
                  {t.label}
                </a>
              ))}
            </nav>
            <EorzeaClock />
          </div>
        </div>

        <div className="fx-content">
          {route.view === 'clock' && (
            <FishClock
              data={data}
              index={index}
              state={state}
              setClock={setClock}
              toggleCaught={toggleCaught}
              togglePinned={togglePinned}
              statusOf={statusOf}
              openFish={openFish}
            />
          )}
          {route.view === 'log' && (
            <FishLog
              data={data}
              index={index}
              state={state}
              setLog={setLog}
              toggleCaught={toggleCaught}
              setCaughtMany={setCaughtMany}
              togglePinned={togglePinned}
              statusOf={statusOf}
              openFish={openFish}
              closeFish={closeFish}
              spotId={route.spot}
              fishId={route.fish}
              wide={wide}
            />
          )}
          {route.view === 'weather' && (
            <WeatherView data={data} index={index} weather={state.weather} setWeather={setWeather} tab={route.tab ?? 'forecast'} share={route.share} />
          )}
          {route.view === 'ocean' &&
            (route.route !== undefined ? (
              <OceanRouteView data={data} index={index} routeId={route.route} openFish={openFish} />
            ) : (
              <OceanSchedule data={data} />
            ))}

          <p className="fx-credit">
            釣魚條件資料：
            <a href="https://github.com/icykoneko/ff14-fish-tracker-app" target="_blank" rel="noreferrer">
              FFX|V Fish Tracker
            </a>
            （
            <a href={`${import.meta.env.BASE_URL}data/LICENSE-fish-tracker.txt`} target="_blank" rel="noreferrer">
              MIT 授權
            </a>
            ）· 釣餌、竿型與提鉤：
            <a href="https://github.com/ffxiv-teamcraft/ffxiv-teamcraft" target="_blank" rel="noreferrer">
              FFXIV Teamcraft
            </a>
            （
            <a href={`${import.meta.env.BASE_URL}data/LICENSE-teamcraft.txt`} target="_blank" rel="noreferrer">
              MIT 授權
            </a>
            ）· 名稱、釣場、收藏品：台服客戶端資料 · 時間表依遊戲天氣演算法計算 · 地圖：XIVAPI
          </p>
        </div>
      </div>

      {detailFish && (
        <FishDetail
          data={data}
          index={index}
          fish={detailFish}
          caught={caughtSet.has(detailFish.id)}
          pinned={state.pinned.includes(detailFish.id)}
          toggleCaught={toggleCaught}
          togglePinned={togglePinned}
          statusOf={statusOf}
          openFish={openFish}
          onClose={closeFish}
        />
      )}

      <nav className="mobile-nav fx-mobile-nav" aria-label="釣魚工具">
        {VIEWS.map((t) => (
          <button key={t.v} type="button" aria-current={route.view === t.v ? 'page' : undefined} onClick={() => go(t.v)}>
            <span className="mobile-nav-icon">
              <t.icon size={20} aria-hidden="true" />
            </span>
            {t.short}
          </button>
        ))}
      </nav>

      <div className={`toast ${toast ? 'is-visible' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </ToastContext.Provider>
  );
}

/** 艾歐澤亞時間與本地時間 */
function EorzeaClock() {
  const now = useNow(1000);
  return (
    <div className="fx-clock-face">
      <span className="fx-clock-et" title="艾歐澤亞時間">
        <span className="fx-clock-label" aria-hidden="true">ET</span>
        <span className="sr-only">艾歐澤亞時間</span>
        {formatEt(now)}
      </span>
      <span className="fx-clock-lt" title="本地時間">
        <span className="fx-clock-label" aria-hidden="true">LT</span>
        <span className="sr-only">本地時間</span>
        {formatClock(now)}
      </span>
    </div>
  );
}
