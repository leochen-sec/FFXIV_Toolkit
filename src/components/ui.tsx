import { Check, Copy, Link2, Minus, Plus, X, type LucideIcon } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { useToast } from '../lib/toast';
import { iconUrl } from '../lib/xiv';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

/* ---------- 彈出面板（桌機貼齊按鈕右側；手機改為底部面板） ---------- */
export function PopoverButton({
  icon: Icon,
  label,
  title,
  panelTitle,
  panelClassName = '',
  children,
}: {
  icon: LucideIcon;
  label: string;
  title?: string;
  panelTitle: string;
  panelClassName?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; right: number; maxH: number } | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const titleId = useId();

  // 面板以 portal 掛到 body、用 fixed 定位在按鈕下方，避免被捲動區或窗格裁切
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = trigger.current?.getBoundingClientRect();
      if (!r) return;
      const top = r.bottom + 6;
      // clientWidth 不含捲軸寬度，fixed 定位的 right 也是從這裡算
      const vw = document.documentElement.clientWidth;
      setPos({ top, right: Math.max(8, vw - r.right), maxH: Math.max(240, window.innerHeight - top - 12) });
    };
    // 後方內容捲動時直接關閉（按鈕可能被捲出可視範圍，面板跟著跑會飄出畫面）；面板自己內部的捲動不算
    const onScroll = (e: Event) => {
      if (e.target instanceof Node && panel.current?.contains(e.target)) return;
      setOpen(false);
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [open]);

  // 開啟時把焦點移進面板（面板在 body 尾端，不移的話 Tab 要繞完整頁才到得了）；
  // 關閉時若焦點還在面板內或已遺失，就還給觸發按鈕
  useEffect(() => {
    if (!open) return;
    panel.current?.focus({ preventScroll: true });
    return () => {
      const active = document.activeElement;
      // preventScroll：因捲動而關閉時，不要把清單捲回按鈕的位置
      if (!active || active === document.body || panel.current?.contains(active)) trigger.current?.focus({ preventScroll: true });
    };
  }, [open]);

  /** 焦點留在面板內：Tab／Shift+Tab 到頭時繞回另一端 */
  const trapTab = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'Tab' || !panel.current) return;
    const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    if (items.length === 0) return;
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === panel.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  // 點外面或按 Esc 關閉，Esc 時焦點回到按鈕
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!anchor.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="popover-anchor" ref={anchor}>
      <button
        ref={trigger}
        type="button"
        className="btn btn-ghost btn-sm"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        title={title}
      >
        <Icon size={15} aria-hidden="true" />
        <span>{label}</span>
      </button>
      {open &&
        createPortal(
          <>
            <div className="popover-scrim" aria-hidden="true" onClick={() => setOpen(false)} />
            <div
              ref={panel}
              className={`popover ${panelClassName}`}
              id={panelId}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              onKeyDown={trapTab}
              style={
                pos
                  ? ({ '--pop-top': `${pos.top}px`, '--pop-right': `${pos.right}px`, '--pop-max-h': `${pos.maxH}px` } as CSSProperties)
                  : undefined
              }
            >
              <div className="popover-head">
                <span className="popover-title" id={titleId}>
                  <Icon size={16} aria-hidden="true" />
                  {panelTitle}
                </span>
                <button type="button" className="icon-btn icon-btn-sm" onClick={() => setOpen(false)} aria-label="關閉">
                  <X size={16} />
                </button>
              </div>
              {children}
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}

/* ---------- 遊戲圖示 ---------- */
export function GameIcon({ icon, size = 32, label, className = '' }: { icon: number; size?: number; label?: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`game-icon ${className}`} style={{ width: size, height: size }}>
      {!failed && icon > 0 ? (
        <img
          src={iconUrl(icon, size > 24)}
          width={size}
          height={size}
          alt={label ?? ''}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="game-icon-fallback" aria-hidden="true" />
      )}
    </span>
  );
}

/* ---------- 數量步進器 ---------- */
export function Stepper({
  value,
  min = 0,
  max,
  onChange,
  label,
  size = 'md',
}: {
  value: number;
  min?: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  const clamp = (v: number) => Math.max(min, Math.min(max, v));
  return (
    <div className={`stepper stepper-${size}`} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(clamp(value - 1))} disabled={value <= min} aria-label={`${label}：減少`}>
        <Minus size={14} aria-hidden="true" />
      </button>
      <span className="stepper-value" aria-live="polite">
        <strong>{value}</strong>
        <span className="stepper-max">/{max}</span>
      </span>
      <button type="button" onClick={() => onChange(clamp(value + 1))} disabled={value >= max} aria-label={`${label}：增加`}>
        <Plus size={14} aria-hidden="true" />
      </button>
    </div>
  );
}

/* ---------- 持有數量輸入 ---------- */
export function OwnedInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const id = useId();
  const [text, setText] = useState(value ? String(value) : '');
  useEffect(() => setText(value ? String(value) : ''), [value]);
  const commit = (t: string) => {
    const n = Math.max(0, Math.floor(Number(t.replace(/[^\d]/g, '')) || 0));
    onChange(n);
    setText(n ? String(n) : '');
  };
  return (
    <span className="owned-input">
      <label htmlFor={id} className="owned-label">
        持有
      </label>
      <input
        id={id}
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        value={text}
        placeholder="0"
        aria-label={label}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') setText(value ? String(value) : '');
        }}
      />
    </span>
  );
}

/* ---------- 複製到剪貼簿 ---------- */
export function CopyButton({
  getText,
  label = '複製清單',
  icon = 'copy',
  className = 'btn btn-ghost btn-sm',
  disabled = false,
  onCopied,
}: {
  getText: () => string;
  label?: string;
  icon?: 'copy' | 'link';
  className?: string;
  disabled?: boolean;
  onCopied?: () => void;
}) {
  const [status, setStatus] = useState<'idle' | 'done' | 'failed'>('idle');
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const onClick = async () => {
    let ok = false;
    try {
      ok = await copyText(getText());
    } catch {
      ok = false; // 產生文字時出錯也視為失敗
    }
    setStatus(ok ? 'done' : 'failed');
    if (ok) onCopied?.();
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), ok ? 1600 : 3200);
  };
  return (
    <button
      type="button"
      className={`${className} ${status === 'done' ? 'is-done' : ''} ${status === 'failed' ? 'is-failed' : ''}`}
      onClick={onClick}
      disabled={disabled}
      title={status === 'failed' ? '瀏覽器不允許存取剪貼簿，請確認權限後再試一次' : undefined}
    >
      {status === 'done' ? (
        <Check size={15} aria-hidden="true" />
      ) : status === 'failed' ? (
        <X size={15} aria-hidden="true" />
      ) : icon === 'link' ? (
        <Link2 size={15} aria-hidden="true" />
      ) : (
        <Copy size={15} aria-hidden="true" />
      )}
      <span aria-live="polite">{status === 'done' ? '已複製' : status === 'failed' ? '複製失敗' : label}</span>
    </button>
  );
}

/* ---------- 物品名稱：點一下複製 ---------- */
export function CopyName({ name, className = '' }: { name: string; className?: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className={`copy-name ${className}`}
      aria-label={`複製「${name}」`}
      title="點一下複製名稱"
      onClick={async () => {
        const ok = await copyText(name);
        toast(ok ? `已複製「${name}」` : '複製失敗：瀏覽器不允許存取剪貼簿');
      }}
    >
      {name}
    </button>
  );
}

/** 寫入剪貼簿；Clipboard API 不能用時退回 execCommand，兩者都失敗回傳 false */
async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* 退回舊方法 */
  }
  const previous = document.activeElement as HTMLElement | null;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.appendChild(ta);
  ta.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    ta.remove();
    previous?.focus({ preventScroll: true }); // 焦點回到原本的按鈕（例如彈出面板內）
  }
}

/* ---------- 分段控制 ---------- */
export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  className = '',
}: {
  value: T;
  options: { value: T; label: ReactNode; count?: number }[];
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div className={`segmented ${className}`} role="tablist" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          className="segmented-item"
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined && <span className="segmented-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/* ---------- 進度條 ---------- */
export function ProgressBar({ ratio, label }: { ratio: number; label: string }) {
  // 無條件捨去，只有真的完成（ratio = 1）才顯示 100% 與完成樣式
  const pct = Math.floor(ratio * 100);
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
      <div className={`progress-fill ${ratio >= 1 ? 'is-complete' : ''}`} style={{ transform: `scaleX(${ratio})` }} />
    </div>
  );
}
