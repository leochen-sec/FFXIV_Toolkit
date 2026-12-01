import { CheckCheck, ChevronDown, ClipboardList, FileText, Filter, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { CopyButton, CopyName, GameIcon, ProgressBar, Segmented, Stepper } from '../../components/ui';
import { fmt } from '../../lib/xiv';
import { entryProgress, phaseKey } from './calc';
import { shareUrl } from './share';
import type { CraftData, PhaseState, PlanEntry, Project } from './types';

type UpdateEntry = (uid: string, fn: (e: PlanEntry) => PlanEntry) => void;

/** 某部件的某階段是否所有繳納品都已繳滿 */
function phaseDone(project: Project, phases: PlanEntry['phases'], pi: number, ki: number) {
  const st = phases[phaseKey(pi, ki)];
  return project.parts[pi].phases[ki].items.every(([, , sets], n) => (st?.done?.[n] ?? 0) >= sets);
}

export function PlanPane({
  data,
  plan,
  projectById,
  updateEntry,
  removeEntry,
  clearPlan,
  onBrowse,
}: {
  data: CraftData;
  plan: PlanEntry[];
  projectById: Map<number, Project>;
  updateEntry: UpdateEntry;
  removeEntry: (uid: string) => void;
  clearPlan: () => void;
  onBrowse: () => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="plan">
      <div className="pane-head">
        <h2 className="pane-title">合建計畫</h2>
        <span className="pane-count">{plan.length} 個專案</span>
        <div className="pane-actions">
          {plan.length > 0 && !confirmClear && <CopyButton getText={() => shareUrl(plan)} label="分享連結" icon="link" />}
          {plan.length > 0 &&
            (confirmClear ? (
              <span className="confirm-inline" role="group" aria-label="確認清空">
                <span>清空全部？</span>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => {
                    clearPlan();
                    setConfirmClear(false);
                  }}
                >
                  清空
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(false)}>
                  取消
                </button>
              </span>
            ) : (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmClear(true)}>
                <Trash2 size={15} aria-hidden="true" />
                <span>清空</span>
              </button>
            ))}
        </div>
      </div>

      {plan.length === 0 ? (
        <div className="empty-state">
          <div className="empty-art" aria-hidden="true">
            <ClipboardList size={32} />
          </div>
          <h3>還沒有合建專案</h3>
          <p>從目錄挑選飛空艇、潛水艇、房屋外觀或乙太轉輪，加入後即可追蹤各階段繳納進度並計算所需材料。</p>
          <button type="button" className="btn btn-primary only-compact" onClick={onBrowse}>
            瀏覽專案目錄
          </button>
          <ul className="empty-tips">
            <li>飛空艇、潛水艇可一鍵加入「整套」四個部件</li>
            <li>每組繳納後按 + 記錄，剩餘材料會即時重算</li>
            <li>所有進度自動儲存在這台裝置</li>
          </ul>
        </div>
      ) : (
        <div className="plan-list">
          {plan.map((entry) => {
            const project = projectById.get(entry.projectId);
            if (!project) return null;
            return (
              <ProjectCard
                key={entry.uid}
                data={data}
                project={project}
                entry={entry}
                updateEntry={updateEntry}
                onRemove={() => removeEntry(entry.uid)}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

function ProjectCard({
  data,
  project,
  entry,
  updateEntry,
  onRemove,
}: {
  data: CraftData;
  project: Project;
  entry: PlanEntry;
  updateEntry: UpdateEntry;
  onRemove: () => void;
}) {
  const [partIdx, setPartIdx] = useState(0);
  const item = data.items[project.item];
  const draft = project.draft >= 0 ? data.drafts[project.draft] : undefined;
  const progress = entryProgress(project, entry);
  const phaseCount = project.parts.reduce((n, p) => n + p.phases.length, 0);
  const bodyId = `card-${entry.uid}`;
  const part = project.parts[Math.min(partIdx, project.parts.length - 1)];

  const setPhase = (pi: number, ki: number, fn: (s: PhaseState) => PhaseState) =>
    updateEntry(entry.uid, (e) => {
      const key = phaseKey(pi, ki);
      return { ...e, phases: { ...e.phases, [key]: fn(e.phases[key] ?? {}) } };
    });

  const isPhaseDone = (pi: number, ki: number) => phaseDone(project, entry.phases, pi, ki);

  /** 只計入每個部件的「目前階段」（第一個未完成的階段） */
  const onlyCurrent = () =>
    updateEntry(entry.uid, (e) => {
      const phases = { ...e.phases };
      project.parts.forEach((pt, pi) => {
        // 用更新當下的 e.phases 判斷，不用 render 時的 entry（剛按完 + 立刻點時可能還是舊值）
        const current = pt.phases.findIndex((_, ki) => !phaseDone(project, e.phases, pi, ki));
        pt.phases.forEach((_, ki) => {
          const key = phaseKey(pi, ki);
          phases[key] = { ...phases[key], off: ki !== current };
        });
      });
      return { ...e, phases };
    });

  const includeAll = () =>
    updateEntry(entry.uid, (e) => {
      const phases: PlanEntry['phases'] = {};
      for (const [k, v] of Object.entries(e.phases)) phases[k] = { ...v, off: false };
      return { ...e, phases };
    });

  const resetProgress = () =>
    updateEntry(entry.uid, (e) => {
      const phases: PlanEntry['phases'] = {};
      for (const [k, v] of Object.entries(e.phases)) phases[k] = { off: v.off };
      return { ...e, phases };
    });

  const anyOff = Object.values(entry.phases).some((p) => p.off);
  // 無條件捨去：還差 1 組時不會顯示成 100%
  const pct = Math.floor(progress.ratio * 100);
  const complete = progress.total > 0 && progress.done >= progress.total;

  return (
    <article className={`project-card ${complete ? 'is-complete' : ''}`} aria-label={item?.n}>
      <header className="project-head">
        <button
          type="button"
          className="project-toggle"
          aria-expanded={!entry.collapsed}
          aria-controls={bodyId}
          onClick={() => updateEntry(entry.uid, (e) => ({ ...e, collapsed: !e.collapsed }))}
        >
          <GameIcon icon={item?.i ?? 0} size={40} />
          <span className="project-title">
            <span className="project-name">{item?.n}</span>
            <span className="project-meta">
              {data.types[project.type]}
              <span aria-hidden="true"> · </span>
              {project.parts.length > 1 ? `${project.parts.length} 部件 · ` : ''}
              {phaseCount} 階段
            </span>
          </span>
          <ChevronDown size={18} className="chevron" aria-hidden="true" />
        </button>
        <div className="project-progress">
          <span className="project-pct">
            {pct}
            <small>%</small>
          </span>
          <ProgressBar ratio={progress.ratio} label={`${item?.n} 完成度`} />
          <span className="project-sets">
            {progress.done}/{progress.total} 組
          </span>
        </div>
        <button type="button" className="icon-btn icon-btn-sm danger-hover" onClick={onRemove} aria-label={`移除 ${item?.n}`} title="移除">
          <Trash2 size={16} />
        </button>
      </header>

      {!entry.collapsed && (
        <div className="project-body" id={bodyId}>
          <div className="project-toolbar">
            {draft && (
              <span className="info-chip" title={draft.items.map(([id, n]) => `${data.items[id]?.n} ×${n}`).join('、')}>
                <FileText size={13} aria-hidden="true" />
                需要 {draft.name}
              </span>
            )}
            <span className="toolbar-spacer" />
            <button type="button" className="btn btn-ghost btn-xs" onClick={onlyCurrent} title="只計算每個部件目前進行中的階段">
              <Filter size={13} aria-hidden="true" />
              只算目前階段
            </button>
            {anyOff && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={includeAll}>
                全部計入
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-xs" onClick={resetProgress} title="把已繳組數歸零">
              <RotateCcw size={13} aria-hidden="true" />
              重設進度
            </button>
          </div>

          {project.parts.length > 1 && (
            <Segmented
              label="部件"
              value={partIdx}
              onChange={setPartIdx}
              className="part-tabs"
              options={project.parts.map((pt, pi) => ({
                value: pi,
                label: (
                  <span className="part-tab">
                    {pt.phases.every((_, ki) => isPhaseDone(pi, ki)) && <span className="dot-done" aria-label="已完成" />}
                    {data.types[pt.type]}
                  </span>
                ),
              }))}
            />
          )}

          <div className="phase-list">
            {part.phases.map((phase, ki) => {
              const pi = project.parts.indexOf(part);
              const st = entry.phases[phaseKey(pi, ki)] ?? {};
              const done = isPhaseDone(pi, ki);
              const doneSets = phase.items.reduce((n, [, , sets], i) => n + Math.min(sets, st.done?.[i] ?? 0), 0);
              const totalSets = phase.items.reduce((n, [, , sets]) => n + sets, 0);
              return (
                <section key={phase.id} className={`phase ${st.off ? 'is-off' : ''} ${done ? 'is-done' : ''}`}>
                  <div className="phase-head">
                    <span className="phase-index">階段 {ki + 1}</span>
                    <span className={`phase-status ${done ? 'ok' : ''}`}>{done ? '已完成' : `${doneSets}/${totalSets} 組`}</span>
                    <span className="toolbar-spacer" />
                    <label className="switch">
                      <input
                        type="checkbox"
                        checked={!st.off}
                        onChange={(e) => setPhase(pi, ki, (s) => ({ ...s, off: !e.target.checked }))}
                      />
                      <span className="switch-track" aria-hidden="true" />
                      <span className="switch-label">計入計算</span>
                    </label>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() =>
                        setPhase(pi, ki, (s) => ({ ...s, done: done ? [] : phase.items.map(([, , sets]) => sets) }))
                      }
                    >
                      <CheckCheck size={13} aria-hidden="true" />
                      {done ? '清除' : '全部完成'}
                    </button>
                  </div>
                  <ul className="supply-rows">
                    {phase.items.map(([itemId, qty, sets], n) => {
                      const it = data.items[itemId];
                      const d = Math.min(sets, st.done?.[n] ?? 0);
                      const remain = (sets - d) * qty;
                      return (
                        <li key={n} className={`supply-row ${d >= sets ? 'is-done' : ''}`}>
                          <GameIcon icon={it?.i ?? 0} size={32} />
                          <span className="supply-name">
                            <CopyName name={it?.n ?? `#${itemId}`} className="item-name" />
                            <span className="supply-spec">
                              每組 {qty} 個 × {sets} 組 = {fmt(qty * sets)}
                            </span>
                          </span>
                          <Stepper
                            value={d}
                            max={sets}
                            label={`${it?.n} 已繳組數`}
                            onChange={(v) =>
                              setPhase(pi, ki, (s) => {
                                const arr = phase.items.map((_, i) => s.done?.[i] ?? 0);
                                arr[n] = v;
                                return { ...s, done: arr };
                              })
                            }
                          />
                          <span className="supply-remain">
                            {remain > 0 ? (
                              <>
                                <small>剩</small> <strong>{fmt(remain)}</strong>
                              </>
                            ) : (
                              <span className="ok-text">完成</span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}
