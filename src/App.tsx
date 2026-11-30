import { Hammer, Moon, Sparkles, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import CompanyCraftPage from './features/company-craft/CompanyCraftPage';
import { STORAGE_KEY as COMPANY_CRAFT_STORAGE_KEY } from './features/company-craft/state';

type Theme = 'dark' | 'light';

/** 預設跟隨系統；使用者手動切換後才記住選擇 */
function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => (document.documentElement.dataset.theme as Theme) || 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0b1020' : '#f4f2ec');
  }, [theme]);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => {
      try {
        if (localStorage.getItem('ff14tool.theme')) return;
      } catch {
        /* ignore */
      }
      setThemeState(mq.matches ? 'light' : 'dark');
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const setTheme = (t: Theme) => {
    setThemeState(t);
    try {
      localStorage.setItem('ff14tool.theme', t);
    } catch {
      /* ignore */
    }
  };
  return [theme, setTheme] as const;
}

const TOOLS = [
  { id: 'company-craft', label: '公會合建', icon: Hammer, ready: true },
  { id: 'more', label: '更多工具', icon: Sparkles, ready: false },
];

export default function App() {
  const [theme, setTheme] = useTheme();

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        跳到主要內容
      </a>
      <header className="app-header">
        <div className="brand">
          <svg className="brand-mark" viewBox="0 0 32 32" aria-hidden="true">
            <defs>
              <linearGradient id="bm" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#f3dc9b" />
                <stop offset="1" stopColor="#b8893a" />
              </linearGradient>
            </defs>
            <path d="M16 3 25 14 16 29 7 14Z" fill="url(#bm)" />
            <path d="M16 3 19.6 14 16 29 12.4 14Z" fill="#fff" opacity=".3" />
          </svg>
          <div className="brand-text">
            <span className="brand-name">FF14 工具箱</span>
            <span className="brand-sub">Eorzea Toolkit</span>
          </div>
        </div>

        <nav className="tool-nav" aria-label="工具">
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              className="tool-tab"
              aria-current={t.ready ? 'page' : undefined}
              disabled={!t.ready}
              title={t.ready ? undefined : '即將推出'}
            >
              <t.icon size={16} aria-hidden="true" />
              <span>{t.label}</span>
              {!t.ready && <span className="soon">即將推出</span>}
            </button>
          ))}
        </nav>

        <button
          type="button"
          className="icon-btn"
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          aria-label={theme === 'dark' ? '切換為淺色主題' : '切換為深色主題'}
          title={theme === 'dark' ? '淺色主題' : '深色主題'}
        >
          {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
        </button>
      </header>

      <main id="main" className="app-main">
        <ErrorBoundary
          resetLabel="清除合建資料"
          onReset={() => {
            try {
              localStorage.removeItem(COMPANY_CRAFT_STORAGE_KEY);
            } catch {
              /* ignore */
            }
          }}
        >
          <CompanyCraftPage />
        </ErrorBoundary>
      </main>
    </div>
  );
}
