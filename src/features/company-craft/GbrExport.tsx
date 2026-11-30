import { Pickaxe } from 'lucide-react';
import { useId, useMemo } from 'react';
import { CopyButton, GameIcon, PopoverButton } from '../../components/ui';
import { usePersistentState } from '../../lib/usePersistentState';
import { fmt } from '../../lib/xiv';
import { isChecked, type RawEntry } from './calc';
import type { CraftData, CraftState } from './types';

type QtyMode = 'total' | 'short';

interface GbrRow {
  itemId: number;
  qty: number;
}

/**
 * 產生 GatherBuddy Reborn「從 TeamCraft 匯入」可讀的文字：每行「數量x 物品名稱」。
 * GBR 以客戶端語言的物品名稱比對，台服版 GBR 與本工具使用同一份台服資料，名稱一致。
 * GBR 的數量是「採到背包內有這麼多為止」，所以預設輸出總需求。
 */
export function toGbrText(data: CraftData, rows: GbrRow[]) {
  return rows.map((r) => `${r.qty}x ${data.items[r.itemId]?.n ?? ''}`).join('\n');
}

/** 可採集的基礎材料（不含改為購買的項目，水晶依選項） */
const isGatherRow = (data: CraftData, r: RawEntry, crystals: boolean) => {
  const it = data.items[r.itemId];
  if (!it?.g || r.bought) return false;
  return crystals || !it.x;
};

/** 已勾選備齊、且需求沒有超過勾選當下數量的項目 */
const isGbrSkipped = (checked: CraftState['checked'], r: RawEntry) => r.net > 0 && isChecked(checked, `raw:${r.itemId}`, r.net);

export function gbrRows(
  data: CraftData,
  raw: RawEntry[],
  checked: CraftState['checked'],
  opts: { mode: QtyMode; crystals: boolean },
): GbrRow[] {
  return raw
    .filter((r) => isGatherRow(data, r, opts.crystals) && !isGbrSkipped(checked, r))
    .map((r) => ({ itemId: r.itemId, qty: opts.mode === 'total' ? r.need : r.net }))
    .filter((r) => r.qty > 0);
}

export function GbrExport({ data, raw, checked }: { data: CraftData; raw: RawEntry[]; checked: CraftState['checked'] }) {
  const anyGatherable = raw.some((r) => data.items[r.itemId]?.g && !r.bought && r.need > 0);
  if (!anyGatherable) return null;
  return (
    <PopoverButton
      icon={Pickaxe}
      label="複製到 GBR"
      title="複製可採集材料，貼到 GatherBuddy Reborn 自動採集清單"
      panelTitle="GBR 採集清單"
    >
      <GbrPanel data={data} raw={raw} checked={checked} />
    </PopoverButton>
  );
}

function GbrPanel({ data, raw, checked }: { data: CraftData; raw: RawEntry[]; checked: CraftState['checked'] }) {
  const [mode, setMode] = usePersistentState<QtyMode>('ff14tool.gbr.mode', () => 'total');
  const [crystals, setCrystals] = usePersistentState<boolean>('ff14tool.gbr.crystals', () => false);
  const name = useId();

  const rows = useMemo(() => gbrRows(data, raw, checked, { mode, crystals }), [data, raw, checked, mode, crystals]);
  const crystalCount = useMemo(
    () => gbrRows(data, raw, checked, { mode, crystals: true }).length - gbrRows(data, raw, checked, { mode, crystals: false }).length,
    [data, raw, checked, mode],
  );
  const hasOwned = raw.some((r) => r.owned > 0 && data.items[r.itemId]?.g);
  const skipped = raw.filter((r) => isGatherRow(data, r, crystals) && isGbrSkipped(checked, r)).length;

  return (
    <>
      <fieldset className="gbr-field">
        <legend>數量</legend>
        <label className="radio">
          <input type="radio" name={name} checked={mode === 'total'} onChange={() => setMode('total')} />
          <span className="radio-dot" aria-hidden="true" />
          <span>
            總需求
            <small>GBR 會採到背包內數量達標為止，背包已有的會自動扣除</small>
          </span>
        </label>
        <label className="radio">
          <input type="radio" name={name} checked={mode === 'short'} onChange={() => setMode('short')} />
          <span className="radio-dot" aria-hidden="true" />
          <span>
            扣除持有後的不足量
            <small>{hasOwned ? '適合持有的材料放在雇員或陸行鳥鞍囊' : '目前沒有填寫採集材料的持有數量'}</small>
          </span>
        </label>
      </fieldset>

      {crystalCount > 0 && (
        <label className="gbr-check">
          <input type="checkbox" checked={crystals} onChange={(e) => setCrystals(e.target.checked)} />
          <span className="check-box" aria-hidden="true" />
          <span>包含碎晶／水晶（{crystalCount} 項）</span>
        </label>
      )}

      {skipped > 0 && <p className="export-summary">已略過勾選備齊的 {skipped} 項</p>}

      <div className="gbr-preview" aria-label="預覽">
        {rows.length === 0 ? (
          <p className="gbr-empty">沒有需要採集的材料</p>
        ) : (
          <ul>
            {rows.map((r) => (
              <li key={r.itemId}>
                <GameIcon icon={data.items[r.itemId]?.i ?? 0} size={20} />
                <span className="gbr-name">{data.items[r.itemId]?.n}</span>
                <span className="gbr-qty">{fmt(r.qty)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ol className="gbr-steps">
        <li>遊戲中開啟 GBR →「自動採集」</li>
        <li>選擇或新增一個清單</li>
        <li>按「從 TeamCraft 匯入」</li>
      </ol>

      <CopyButton
        className="btn btn-primary gbr-copy"
        label={`複製 ${rows.length} 項`}
        disabled={rows.length === 0}
        getText={() => toGbrText(data, rows)}
      />
    </>
  );
}
