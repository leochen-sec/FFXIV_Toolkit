// 一條魚的卡片列（釣場頁的魚列表使用）
import { Check, ExternalLink, Pin, PinOff } from 'lucide-react';
import { formatDuration, formatPatch, oceanTimeText } from './format';
import { downtimeOf } from './hooks';
import { BaitChain, Conditions, FishIcon, FishTags, StatusText } from './parts';
import { spotHash } from './route';
import type { Fish, FishingData } from './types';
import type { FishIndex } from './useFishingData';
import { isConditional, type FishStatus } from './windows';

/** 一條魚的列：狀態、條件、釣場、釣法。showSpot 為 false 時不顯示釣場欄（釣場頁使用） */
export function FishRow({
  data,
  index,
  fish,
  st,
  now,
  caught,
  pinned,
  toggleCaught,
  togglePinned,
  openFish,
  showSpot = true,
}: {
  data: FishingData;
  index: FishIndex;
  fish: Fish;
  st: FishStatus;
  now: number;
  caught: boolean;
  pinned: boolean;
  toggleCaught: (id: number) => void;
  togglePinned: (id: number) => void;
  openFish: (id: number) => void;
  showSpot?: boolean;
}) {
  const name = data.items[fish.id]?.n ?? `#${fish.id}`;
  const spot = index.spotOf(fish);
  const zone = index.zoneOf(fish);
  // 出海垂釣的魚依航線與時段出現，不適用時間／天氣倒數
  const ocean = index.isOcean(fish);
  const downtime = !ocean && isConditional(fish) ? downtimeOf(fish, index.ratesOf(fish), now) : undefined;
  return (
    <article className={`fx-row ${showSpot ? '' : 'no-spot'} ${st.open ? 'is-open' : ''} ${caught ? 'is-caught' : ''}`} aria-label={name}>
      <div className="fx-row-actions">
        <label className="check" title={caught ? '取消已釣到' : '標記為已釣到'}>
          <input type="checkbox" checked={caught} onChange={() => toggleCaught(fish.id)} aria-label={`${name}：已釣到`} />
          <span className="check-box" aria-hidden="true" />
        </label>
        <button
          type="button"
          className={`icon-btn icon-btn-sm fx-pin ${pinned ? 'is-on' : ''}`}
          onClick={() => togglePinned(fish.id)}
          aria-pressed={pinned}
          aria-label={pinned ? `取消釘選${name}` : `釘選${name}`}
          title={pinned ? '取消釘選' : '釘選到最上方'}
        >
          {pinned ? <PinOff size={15} /> : <Pin size={15} />}
        </button>
      </div>

      <button type="button" className="fx-row-fish" onClick={() => openFish(fish.id)} aria-label={`${name}：查看詳細資料`}>
        <FishIcon data={data} id={fish.id} size={40} />
        <span className="fx-row-name">
          <span className="fx-name">
            {name}
            {caught && <Check size={14} className="fx-caught-mark" aria-label="已釣到" />}
          </span>
          <span className="fx-row-sub">
            <span className="fx-patch">{formatPatch(fish.v)}</span>
            <FishTags data={data} fish={fish} compact />
          </span>
        </span>
      </button>

      <div className="fx-row-status">
        {ocean ? <span className="status status-always">出海垂釣時出現</span> : <StatusText st={st} now={now} fish={fish} />}
        {downtime !== undefined && <span className="status-downtime">平均休眠 {formatDuration(downtime)}</span>}
      </div>

      <div className="fx-row-cond">
        {ocean ? <span className="muted">出海垂釣 · {oceanTimeText(fish.ot)}</span> : <Conditions data={data} fish={fish} />}
      </div>

      {showSpot && (
        <a
          className="fx-row-spot"
          href={spotHash(fish.s[0])}
          target="_blank"
          rel="noopener"
          title="在新分頁開啟釣場資訊"
          aria-label={`${spot.n}，${zone.n}（在新分頁開啟釣場資訊）`}
        >
          <span className="fx-spot-name">
            {spot.n}
            <ExternalLink size={12} className="fx-spot-ext" aria-hidden="true" />
          </span>
          <span className="fx-zone-name">
            {zone.n}
            {spot.x !== undefined && (
              <span className="fx-coord">
                {' '}
                ({spot.x.toFixed(1)}, {spot.y?.toFixed(1)})
              </span>
            )}
          </span>
        </a>
      )}

      <div className="fx-row-bait">
        <BaitChain data={data} fish={fish} fishById={index.fishById} size={26} />
      </div>
    </article>
  );
}
