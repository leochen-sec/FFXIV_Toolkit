// 釣場地圖（比照魚糕）：整張地區地圖、釣場範圍圓圈與名稱、最近的以太之光與直線距離，
// 放大鏡（縮放滑桿、拖曳、滾輪、雙指縮放）與全螢幕
import { Maximize2, Minimize2, Ruler, ZoomIn, ZoomOut } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { GameIcon } from '../../components/ui';
import type { Spot, Zone } from './types';

/** 以太之光的地圖圖示 */
const AETHERYTE_ICON = 60453;
const MAX_SCALE = 8;
/** 按放大鏡時以釣場為中心放大的倍率 */
const FOCUS_SCALE = 3;

/** 地圖座標 → 佔地圖寬度的比例 */
const fraction = (coord: number, sizeFactor: number) => ((coord - 1) * (sizeFactor / 100)) / 41;
/** 釣場範圍（遊戲資料的 Radius）→ 佔地圖寬度的比例；與 Fish Tracker 的換算相同，大小與遊戲地圖上的圓圈相符 */
const radiusFraction = (radius: number) => (radius * 50 * 2 * Math.PI) / 2048 / 2048;

interface View {
  /** 縮放倍率 */
  s: number;
  /** 平移（像素） */
  x: number;
  y: number;
}

/** 限制縮放範圍，並讓地圖永遠蓋滿顯示區 */
function clampView(v: View, size: number): View {
  const s = Math.min(MAX_SCALE, Math.max(1, v.s));
  const min = size - size * s;
  return { s, x: Math.min(0, Math.max(min, v.x)), y: Math.min(0, Math.max(min, v.y)) };
}

/** 有座標與地圖的釣場才顯示；出海垂釣（船上）不顯示 */
export function SpotMap({ spot, zone }: { spot: Spot; zone: Zone }) {
  const [mapId, mapIndex] = zone.m?.split('/') ?? [];
  if (spot.x === undefined || spot.y === undefined || !zone.sf || !mapId || !mapIndex || zone.o) return null;
  return <MapViewer key={`${spot.n}:${spot.z}`} spot={spot} zone={zone} src={`https://v2.xivapi.com/api/asset/map/${mapId}/${mapIndex}`} />;
}

function MapViewer({ spot, zone, src }: { spot: Spot; zone: Zone; src: string }) {
  const sf = zone.sf ?? 100;
  const fx = fraction(spot.x!, sf);
  const fy = fraction(spot.y!, sf);
  const rf = spot.r ? radiusFraction(spot.r) : 0.015;
  const aeth = spot.a && zone.ae?.[spot.a[0]];
  const ax = aeth ? fraction(aeth[1], sf) : 0;
  const ay = aeth ? fraction(aeth[2], sf) : 0;
  const meters = spot.a?.[1];

  const viewport = useRef<HTMLDivElement>(null);
  const sizeRef = useRef(0);
  const [size, setSize] = useState(0);
  const [view, setView] = useState<View>({ s: 1, x: 0, y: 0 });
  const [zoomUi, setZoomUi] = useState(false);
  const [showDist, setShowDist] = useState(false);
  const [full, setFull] = useState(false);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const hintId = useId();
  const interactive = zoomUi || full;

  // 顯示區大小（正方形）；改變時維持目前看到的範圍
  useLayoutEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const prev = sizeRef.current;
      if (w === prev) return;
      sizeRef.current = w;
      setSize(w);
      if (prev) setView((v) => clampView({ s: v.s, x: (v.x * w) / prev, y: (v.y * w) / prev }, w));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const zoomTo = useCallback((s: number, cx: number, cy: number) => {
    setView((v) => {
      const next = Math.min(MAX_SCALE, Math.max(1, s));
      const k = next / v.s;
      return clampView({ s: next, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }, sizeRef.current);
    });
  }, []);
  const zoomBy = useCallback((factor: number, cx: number, cy: number) => {
    setView((v) => {
      const next = Math.min(MAX_SCALE, Math.max(1, v.s * factor));
      const k = next / v.s;
      return clampView({ s: next, x: cx - (cx - v.x) * k, y: cy - (cy - v.y) * k }, sizeRef.current);
    });
  }, []);
  const focusSpot = (s: number) => {
    const w = sizeRef.current;
    setView(clampView({ s, x: w / 2 - fx * w * s, y: w / 2 - fy * w * s }, w));
  };

  const toggleZoom = () => {
    if (zoomUi) {
      setZoomUi(false);
      setView({ s: 1, x: 0, y: 0 });
    } else {
      setZoomUi(true);
      focusSpot(FOCUS_SCALE);
    }
  };

  // 縮放模式或全螢幕時，滾輪用來縮放（React 的 wheel 事件是被動的，無法取消捲動，所以直接掛原生事件）
  useEffect(() => {
    const el = viewport.current;
    if (!el || !interactive) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * 0.0015), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [interactive, zoomBy]);

  // 全螢幕：Esc 離開，並鎖住後方頁面捲動
  useEffect(() => {
    if (!full) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setFull(false);
      }
    };
    document.addEventListener('keydown', onKey, true);
    document.documentElement.classList.add('fx-scroll-lock');
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.documentElement.classList.remove('fx-scroll-lock');
    };
  }, [full]);

  // 拖曳移動與雙指縮放
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; mx: number; my: number } | null>(null);
  const local = (e: ReactPointerEvent) => {
    const rect = viewport.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };
  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!interactive) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, local(e));
    pinch.current = null;
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    const pos = local(e);
    pointers.current.set(e.pointerId, pos);
    const pts = [...pointers.current.values()];
    if (pts.length === 1) {
      const dx = pos.x - prev.x;
      const dy = pos.y - prev.y;
      setView((v) => clampView({ ...v, x: v.x + dx, y: v.y + dy }, sizeRef.current));
    } else if (pts.length === 2) {
      const [a, b] = pts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const last = pinch.current;
      if (last && last.dist > 0) {
        zoomBy(dist / last.dist, mx, my);
        setView((v) => clampView({ ...v, x: v.x + mx - last.mx, y: v.y + my - last.my }, sizeRef.current));
      }
      pinch.current = { dist, mx, my };
    }
  };
  const onPointerUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    pointers.current.delete(e.pointerId);
    pinch.current = null;
  };

  // 鍵盤：＋／－ 縮放、方向鍵移動、0 回到整張地圖
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const w = sizeRef.current;
    const step = w * 0.1;
    const keys: Record<string, () => void> = {
      '+': () => zoomBy(1.25, w / 2, w / 2),
      '=': () => zoomBy(1.25, w / 2, w / 2),
      '-': () => zoomBy(0.8, w / 2, w / 2),
      '0': () => setView({ s: 1, x: 0, y: 0 }),
      ArrowLeft: () => setView((v) => clampView({ ...v, x: v.x + step }, w)),
      ArrowRight: () => setView((v) => clampView({ ...v, x: v.x - step }, w)),
      ArrowUp: () => setView((v) => clampView({ ...v, y: v.y + step }, w)),
      ArrowDown: () => setView((v) => clampView({ ...v, y: v.y - step }, w)),
    };
    const fn = keys[e.key];
    if (!fn || !interactive) return;
    e.preventDefault();
    fn();
  };

  // 疊加層位置（顯示區像素）
  const px = (f: number, offset: number) => f * size * view.s + offset;
  const sx = px(fx, view.x);
  const sy = px(fy, view.y);
  const r = Math.max(6, rf * size * view.s);
  const axs = px(ax, view.x);
  const ays = px(ay, view.y);

  return (
    <figure className={`fx-mapv ${full ? 'is-full' : ''}`}>
      <figcaption className="fx-mapv-caption">
        <span className="fx-mapv-caption-name">
          {spot.n}
          <span className="muted">{zone.n}</span>
        </span>
        <span className="fx-mapv-caption-coord">
          X {spot.x!.toFixed(1)}　Y {spot.y!.toFixed(1)}
        </span>
      </figcaption>

      <div className="fx-mapv-frame">
        <div
          ref={viewport}
          className={`fx-mapv-viewport ${interactive ? 'is-interactive' : ''}`}
          tabIndex={interactive ? 0 : -1}
          role={interactive ? 'application' : 'img'}
          aria-label={`${zone.n}地圖，標示${spot.n}的位置${aeth && meters !== undefined ? `，最近的以太之光是${aeth[0]}，直線距離 ${meters} 公尺` : ''}`}
          aria-describedby={interactive ? hintId : undefined}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
        >
          {size > 0 && (
            <>
              <div
                className="fx-mapv-stage"
                style={{ width: size, height: size, transform: `translate(${view.x}px, ${view.y}px) scale(${view.s})` }}
              >
                <img
                  src={src}
                  alt=""
                  draggable={false}
                  decoding="async"
                  onLoad={() => setStatus('ready')}
                  onError={() => setStatus('error')}
                />
              </div>
              <svg className="fx-mapv-svg" width={size} height={size} aria-hidden="true">
                {showDist && aeth && <line x1={sx} y1={sy} x2={axs} y2={ays} className="fx-mapv-line" />}
                <circle cx={sx} cy={sy} r={r} className="fx-mapv-area" />
              </svg>
              <span className="fx-mapv-label fx-mapv-label-spot" style={{ left: sx, top: sy - r - 4 }} aria-hidden="true">
                {spot.n}
              </span>
              {aeth && (
                <>
                  <span className="fx-mapv-aeth" style={{ left: axs, top: ays }} aria-hidden="true">
                    <GameIcon icon={AETHERYTE_ICON} size={26} className="is-weather" />
                  </span>
                  <span className="fx-mapv-label fx-mapv-label-aeth" style={{ left: axs, top: ays - 16 }} aria-hidden="true">
                    {aeth[0]}
                    {meters !== undefined && <span className="fx-mapv-dist">{meters} 公尺</span>}
                  </span>
                </>
              )}
            </>
          )}
          {status !== 'ready' && <span className="fx-mapv-status">{status === 'error' ? '地圖載入失敗' : '地圖載入中…'}</span>}
        </div>

        {/* 左上：距離說明 */}
        {aeth && meters !== undefined && (
          <div className="fx-mapv-tools fx-mapv-tools-left">
            <button type="button" className={`fx-mapv-btn ${showDist ? 'is-on' : ''}`} onClick={() => setShowDist((v) => !v)} aria-pressed={showDist}>
              <Ruler size={14} aria-hidden="true" />
              距離
            </button>
            {showDist && (
              <div className="fx-mapv-pop" role="note">
                <strong>
                  到{aeth[0]} {meters} 公尺
                </strong>
                <span>從釣場中心到以太之光的平面直線距離，不計高低差。</span>
              </div>
            )}
          </div>
        )}

        {/* 右上：縮放與全螢幕 */}
        <div className="fx-mapv-tools fx-mapv-tools-right">
          {zoomUi && (
            <input
              type="range"
              className="fx-mapv-slider"
              min={1}
              max={MAX_SCALE}
              step={0.1}
              value={view.s}
              onChange={(e) => zoomTo(Number(e.target.value), sizeRef.current / 2, sizeRef.current / 2)}
              aria-label="地圖縮放"
            />
          )}
          <button
            type="button"
            className={`fx-mapv-btn fx-mapv-icon ${zoomUi ? 'is-on' : ''}`}
            onClick={toggleZoom}
            aria-pressed={zoomUi}
            aria-label={zoomUi ? '回到整張地圖' : '放大釣場'}
            title={zoomUi ? '回到整張地圖' : '放大釣場'}
          >
            {zoomUi ? <ZoomOut size={16} /> : <ZoomIn size={16} />}
          </button>
          <button
            type="button"
            className="fx-mapv-btn fx-mapv-icon"
            onClick={() => setFull((v) => !v)}
            aria-pressed={full}
            aria-label={full ? '離開全螢幕' : '全螢幕'}
            title={full ? '離開全螢幕（Esc）' : '全螢幕'}
          >
            {full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>

        {interactive && (
          <p className="fx-mapv-hint" id={hintId}>
            拖曳移動 · 滾輪或雙指縮放 · 方向鍵與 ＋／－ 也可操作
          </p>
        )}
      </div>
    </figure>
  );
}
