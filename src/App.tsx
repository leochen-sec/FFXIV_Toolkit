import { Fish, Hammer, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import CompanyCraftPage from './features/company-craft/CompanyCraftPage';
import { STORAGE_KEY as COMPANY_CRAFT_STORAGE_KEY } from './features/company-craft/state';
import FishingPage from './features/fishing/FishingPage';
import { STORAGE_KEY as FISHING_STORAGE_KEY } from './features/fishing/state';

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

type ToolId = 'company-craft' | 'fishing';

const TOOLS: { id: ToolId; label: string; icon: typeof Hammer; hash: string; title: string }[] = [
  { id: 'company-craft', label: '公會合建', icon: Hammer, hash: '#/craft', title: '公會合建計算機' },
  { id: 'fishing', label: '釣魚', icon: Fish, hash: '#/fishing', title: '釣魚時鐘' },
];

const LAST_TOOL_KEY = 'ff14tool.lastTool';

/** 網址 #/fishing… → 釣魚；其他（含公會合建的分享連結 #plan=…）→ 公會合建。沒有網址時開啟上次使用的工具 */
function toolFromHash(hash: string): ToolId {
  if (hash.startsWith('#/fishing')) return 'fishing';
  if (hash && hash !== '#') return 'company-craft';
  try {
    return localStorage.getItem(LAST_TOOL_KEY) === 'fishing' ? 'fishing' : 'company-craft';
  } catch {
    return 'company-craft';
  }
}

function useTool() {
  const [tool, setTool] = useState<ToolId>(() => toolFromHash(window.location.hash));
  useEffect(() => {
    const on = () => setTool(toolFromHash(window.location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(LAST_TOOL_KEY, tool);
    } catch {
      /* ignore */
    }
    // 公會合建沒有自己設定標題，切換回來時還原
    if (tool === 'company-craft') document.title = '公會合建計算機 · FF14 工具箱';
  }, [tool]);
  return tool;
}

export default function App() {
  const [theme, setTheme] = useTheme();
  const tool = useTool();

  return (
    <div className="app" data-tool={tool}>
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          // 網址的 hash 用來切換工具，跳到主要內容改用聚焦，不要改網址
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
      >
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
            <a key={t.id} href={t.hash} className="tool-tab" aria-current={tool === t.id ? 'page' : undefined} title={t.title}>
              <t.icon size={16} aria-hidden="true" />
              <span>{t.label}</span>
            </a>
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

      <main id="main" className="app-main" tabIndex={-1}>
        {tool === 'company-craft' ? (
          <ErrorBoundary
            key="company-craft"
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
        ) : (
          <ErrorBoundary
            key="fishing"
            resetLabel="清除釣魚資料"
            onReset={() => {
              try {
                localStorage.removeItem(FISHING_STORAGE_KEY);
              } catch {
                /* ignore */
              }
            }}
          >
            <FishingPage />
          </ErrorBoundary>
        )}
      </main>
    </div>
  );
}
