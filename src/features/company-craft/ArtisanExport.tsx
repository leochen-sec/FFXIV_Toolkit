import { AlertTriangle, Hammer } from 'lucide-react';
import { useId, useMemo } from 'react';
import { CopyButton, GameIcon, PopoverButton } from '../../components/ui';
import { usePersistentState } from '../../lib/usePersistentState';
import { CRAFTER_JOB_ICON, fmt } from '../../lib/xiv';
import { isChecked, type CraftStep } from './calc';
import type { CraftData, CraftState, Recipe } from './types';

type ExportFormat = 'text' | 'link';

export interface ArtisanRow {
  itemId: number;
  /** 成品數量（製作次數 × 每次產出）；Artisan 匯入時會再除以每次產出換回製作次數 */
  qty: number;
  times: number;
  recipe: Recipe;
  /** 直接繳納的成品（其餘為半成品） */
  final: boolean;
  /** Artisan 依名稱／ID 找配方時會用第一個配方；與本工具選的不同時要提醒 */
  artisanRecipe: Recipe;
}

/** 依製作順序（底層先做）輸出；Artisan 會照清單順序製作 */
export function artisanRows(
  data: CraftData,
  crafts: CraftStep[],
  finals: Set<number>,
  checked: CraftState['checked'],
): ArtisanRow[] {
  return crafts
    .filter((c) => c.times > 0 && !isChecked(checked, `craft:${c.itemId}`, c.times))
    .map((c) => {
      const all = data.recipes[c.itemId] ?? [c.recipe];
      const artisanRecipe = all.reduce((a, b) => (b.id < a.id ? b : a));
      return {
        itemId: c.itemId,
        qty: c.produce,
        times: c.times,
        recipe: c.recipe,
        final: finals.has(c.itemId),
        artisanRecipe,
      };
    });
}

/** Teamcraft「Copy as Text」格式：每行「數量x 物品名稱」，原版與台服版 Artisan 都能讀 */
export const toArtisanText = (data: CraftData, rows: ArtisanRow[]) =>
  rows.map((r) => `${r.qty}x ${data.items[r.itemId]?.n ?? ''}`).join('\n');

/** Teamcraft 匯入連結：base64("物品ID,配方ID,數量;...")；台服版 Artisan 以物品 ID 比對，Teamcraft 網站也能開啟 */
export const toTeamcraftLink = (rows: ArtisanRow[]) =>
  `https://ffxivteamcraft.com/import/${btoa(rows.map((r) => `${r.itemId},${r.recipe.id},${r.qty}`).join(';'))}`;

export function ArtisanExport({
  data,
  crafts,
  finals,
  checked,
}: {
  data: CraftData;
  crafts: CraftStep[];
  finals: Set<number>;
  checked: CraftState['checked'];
}) {
  if (!crafts.some((c) => c.times > 0)) return null;
  return (
    <PopoverButton
      icon={Hammer}
      label="複製到 Artisan"
      title="複製製作清單，匯入 Artisan 自動製作"
      panelTitle="Artisan 製作清單"
    >
      <ArtisanPanel data={data} crafts={crafts} finals={finals} checked={checked} />
    </PopoverButton>
  );
}

function ArtisanPanel({
  data,
  crafts,
  finals,
  checked,
}: {
  data: CraftData;
  crafts: CraftStep[];
  finals: Set<number>;
  checked: CraftState['checked'];
}) {
  const [format, setFormat] = usePersistentState<ExportFormat>('ff14tool.artisan.format', () => 'text');
  const name = useId();
  const rows = useMemo(() => artisanRows(data, crafts, finals, checked), [data, crafts, finals, checked]);
  const finalCount = rows.filter((r) => r.final).length;
  const totalTimes = rows.reduce((n, r) => n + r.times, 0);
  const skipped = crafts.filter((c) => c.times > 0 && isChecked(checked, `craft:${c.itemId}`, c.times)).length;
  const mismatched = rows.filter((r) => r.recipe.id !== r.artisanRecipe.id);

  return (
    <>
      <fieldset className="gbr-field">
        <legend>格式</legend>
        <label className="radio">
          <input type="radio" name={name} checked={format === 'text'} onChange={() => setFormat('text')} />
          <span className="radio-dot" aria-hidden="true" />
          <span>
            文字清單
            <small>每行「數量x 名稱」，台服版與原版 Artisan 都能匯入</small>
          </span>
        </label>
        <label className="radio">
          <input type="radio" name={name} checked={format === 'link'} onChange={() => setFormat('link')} />
          <span className="radio-dot" aria-hidden="true" />
          <span>
            Teamcraft 匯入連結
            <small>以物品 ID 比對（台服版 Artisan），也能直接在 Teamcraft 網站開啟</small>
          </span>
        </label>
      </fieldset>

      <p className="export-summary">
        半成品 {rows.length - finalCount} 項、繳納成品 {finalCount} 項，共製作 {fmt(totalTimes)} 次
        {skipped > 0 && <span>（已略過勾選完成的 {skipped} 項）</span>}
      </p>

      <div className="gbr-preview" aria-label="預覽（依製作順序）">
        {rows.length === 0 ? (
          <p className="gbr-empty">沒有需要製作的項目</p>
        ) : (
          <ul>
            {rows.map((r) => (
              <li key={r.itemId}>
                <GameIcon icon={data.items[r.itemId]?.i ?? 0} size={20} />
                <span className="gbr-name">{data.items[r.itemId]?.n}</span>
                {!r.final && <span className="badge preview-tag">半成品</span>}
                <GameIcon icon={CRAFTER_JOB_ICON(r.recipe.j)} size={16} className="job-icon" label={data.jobs[r.recipe.j]} />
                <span className="gbr-qty">
                  {fmt(r.times)}
                  <small> 次</small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {mismatched.length > 0 && (
        <div className="export-warn" role="note">
          <AlertTriangle size={14} aria-hidden="true" />
          <span>
            {mismatched.map((r) => `${data.items[r.itemId]?.n}（${data.jobs[r.recipe.j]}）`).join('、')}
            ：匯入後 Artisan 會使用預設的
            {[...new Set(mismatched.map((r) => data.jobs[r.artisanRecipe.j]))].join('／')}
            配方，需要時請在 Artisan 內更換。
          </span>
        </div>
      )}

      {format === 'text' ? (
        <ol className="gbr-steps">
          <li>遊戲中開啟 Artisan →「製作清單」</li>
          <li>選擇或新增一個清單</li>
          <li>按「從剪貼簿合併清單（Teamcraft匯出/連結）」</li>
        </ol>
      ) : (
        <ol className="gbr-steps">
          <li>遊戲中開啟 Artisan →「製作清單」→「Teamcraft匯入」</li>
          <li>填寫清單名稱，把連結貼到「Teamcraft連結」</li>
          <li>按「匯入」</li>
        </ol>
      )}
      <p className="export-note">
        {format === 'text'
          ? '原版 Artisan：在「Teamcraft匯入」視窗把文字貼到「成品項目」欄位。'
          : '也可以用「從剪貼簿合併清單」加進現有清單。'}
      </p>

      <CopyButton
        className="btn btn-primary gbr-copy"
        label={format === 'text' ? `複製 ${rows.length} 項` : '複製匯入連結'}
        icon={format === 'link' ? 'link' : 'copy'}
        disabled={rows.length === 0}
        getText={() => (format === 'text' ? toArtisanText(data, rows) : toTeamcraftLink(rows))}
      />
    </>
  );
}
