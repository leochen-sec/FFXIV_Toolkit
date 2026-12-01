import { AlertTriangle, Calculator, ClipboardList, LayoutGrid, Link2, Loader2 } from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ToastContext } from '../../lib/toast';
import { usePersistentState } from '../../lib/usePersistentState';
import { calculate, isChecked } from './calc';
import { clearSharedHash, decodePlan, readSharedCode } from './share';
import { STORAGE_KEY, emptyState, migrateState, newUid } from './state';
import { Catalog } from './Catalog';
import { PlanPane } from './PlanPane';
import { ResultsPane, type ResultsActions } from './ResultsPane';
import type { CraftState, ItemPref, PlanEntry } from './types';
import { useCraftData, useCraftIndex } from './useCraftData';

type View = 'catalog' | 'plan' | 'results';

const uid = newUid;

export default function CompanyCraftPage() {
  const { state: load, retry } = useCraftData();
  const data = load.status === 'ready' ? load.data : undefined;
  const index = useCraftIndex(data);

  const [state, setState] = usePersistentState<CraftState>(STORAGE_KEY, emptyState, migrateState);
  const [view, setView] = useState<View>('plan');
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 2200);
  }, []);
  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  // ---- 狀態操作 ----
  const addProjects = useCallback(
    (ids: number[]) => {
      setState((s) => ({
        ...s,
        plan: [...s.plan, ...ids.map((projectId): PlanEntry => ({ uid: uid(), projectId, phases: {} }))],
      }));
      if (data && index) {
        const first = data.items[index.projectById.get(ids[0])?.item ?? 0]?.n;
        showToast(ids.length > 1 ? `已加入 ${first} 等 ${ids.length} 個專案` : `已加入 ${first}`);
      }
    },
    [setState, data, index, showToast],
  );

  const updateEntry = useCallback(
    (id: string, fn: (e: PlanEntry) => PlanEntry) =>
      setState((s) => ({ ...s, plan: s.plan.map((e) => (e.uid === id ? fn(e) : e)) })),
    [setState],
  );
  const removeEntry = useCallback((id: string) => setState((s) => ({ ...s, plan: s.plan.filter((e) => e.uid !== id) })), [setState]);
  const clearPlan = useCallback(() => setState((s) => ({ ...s, plan: [], checked: {} })), [setState]);

  const actions: ResultsActions = useMemo(
    () => ({
      setOwned: (itemId, n) =>
        setState((s) => {
          const owned = { ...s.owned };
          if (n > 0) owned[itemId] = n;
          else delete owned[itemId];
          return { ...s, owned };
        }),
      setPref: (itemId, pref: ItemPref) =>
        setState((s) => {
          const prefs = { ...s.prefs };
          if (!pref.buy && pref.recipe === undefined) delete prefs[itemId];
          else prefs[itemId] = pref;
          return { ...s, prefs };
        }),
      toggleChecked: (key, qty) =>
        setState((s) => {
          const checked = { ...s.checked };
          if (isChecked(checked, key, qty)) delete checked[key];
          else checked[key] = qty;
          return { ...s, checked };
        }),
      clearOwned: () => setState((s) => ({ ...s, owned: {} })),
    }),
    [setState],
  );

  // ---- 分享連結匯入 ----
  const [incoming, setIncoming] = useState<PlanEntry[] | null>(null);
  const planLength = useRef(state.plan.length);
  planLength.current = state.plan.length;
  useEffect(() => {
    if (!index) return;
    const check = () => {
      const code = readSharedCode();
      if (!code) return;
      clearSharedHash();
      const shared = decodePlan(code, new Set(index.projectById.keys()), uid);
      if (!shared) return showToast('分享連結無效');
      if (planLength.current === 0) {
        setState((s) => ({ ...s, plan: shared, checked: {} }));
        showToast(`已載入分享的計畫（${shared.length} 個專案）`);
      } else {
        setIncoming(shared);
      }
    };
    check();
    window.addEventListener('hashchange', check);
    return () => window.removeEventListener('hashchange', check);
  }, [index, setState, showToast]);

  // ---- 計算（延遲計算讓輸入保持流暢）----
  const deferred = useDeferredValue(state);
  const result = useMemo(
    () => (data && index ? calculate(data, deferred, index.projectById) : undefined),
    [data, index, deferred],
  );

  const planCount = useMemo(() => {
    const m = new Map<number, number>();
    for (const e of state.plan) m.set(e.projectId, (m.get(e.projectId) ?? 0) + 1);
    return m;
  }, [state.plan]);

  if (load.status === 'loading') {
    return (
      <div className="page-status" role="status">
        <Loader2 className="spin" size={28} aria-hidden="true" />
        <p>載入合建資料中…</p>
      </div>
    );
  }
  if (load.status === 'error' || !data || !index || !result) {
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

  const rawCount = result.raw.filter((r) => r.net > 0).length;

  return (
    <ToastContext.Provider value={showToast}>
      <div className="cc-layout" data-view={view}>
        <aside className="pane pane-catalog" aria-label="專案目錄">
          <Catalog
            data={data}
            index={index}
            planCount={planCount}
            onAdd={(ids) => {
              addProjects(ids);
            }}
          />
        </aside>

        <div className="cc-switch" role="tablist" aria-label="檢視">
          <button type="button" role="tab" aria-selected={view !== 'results'} onClick={() => setView('plan')}>
            <ClipboardList size={16} aria-hidden="true" /> 合建計畫 <span className="segmented-count">{state.plan.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={view === 'results'} onClick={() => setView('results')}>
            <Calculator size={16} aria-hidden="true" /> 材料計算 <span className="segmented-count">{rawCount}</span>
          </button>
        </div>

        <section className="pane pane-plan" aria-label="合建計畫">
          {incoming && (
            <div className="share-banner" role="alert">
              <Link2 size={18} aria-hidden="true" />
              <span className="share-banner-text">
                收到分享的計畫（{incoming.length} 個專案），要怎麼處理？
              </span>
              <span className="share-banner-actions">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => {
                    setState((s) => ({ ...s, plan: incoming, checked: {} }));
                    setIncoming(null);
                  }}
                >
                  取代目前計畫
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    setState((s) => ({ ...s, plan: [...s.plan, ...incoming] }));
                    setIncoming(null);
                  }}
                >
                  加到後面
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setIncoming(null)}>
                  忽略
                </button>
              </span>
            </div>
          )}
          <PlanPane
            data={data}
            plan={state.plan}
            projectById={index.projectById}
            updateEntry={updateEntry}
            removeEntry={removeEntry}
            clearPlan={clearPlan}
            onBrowse={() => setView('catalog')}
          />
        </section>

        <section className="pane pane-results" aria-label="材料計算">
          <ResultsPane
            data={data}
            result={result}
            state={state}
            projectById={index.projectById}
            actions={actions}
            stale={deferred !== state}
          />
        </section>
      </div>

      <nav className="mobile-nav" aria-label="主要檢視">
        {(
          [
            { v: 'catalog', label: '目錄', icon: LayoutGrid, badge: undefined },
            { v: 'plan', label: '計畫', icon: ClipboardList, badge: state.plan.length },
            { v: 'results', label: '材料', icon: Calculator, badge: rawCount },
          ] as const
        ).map((t) => (
          <button key={t.v} type="button" aria-current={view === t.v ? 'page' : undefined} onClick={() => setView(t.v)}>
            <span className="mobile-nav-icon">
              <t.icon size={20} aria-hidden="true" />
              {!!t.badge && <span className="mobile-nav-badge">{t.badge}</span>}
            </span>
            {t.label}
          </button>
        ))}
      </nav>

      <div className={`toast ${toast ? 'is-visible' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </ToastContext.Provider>
  );
}
