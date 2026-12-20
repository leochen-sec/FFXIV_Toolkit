import { useEffect, useState } from 'react';
import type { Spot, Zone } from './types';

/** 釣場地圖與位置標記（地圖圖片來自 XIVAPI，點一下以標記為中心放大）；沒有座標或地圖時不顯示 */
export function SpotMap({ spot, zone }: { spot: Spot; zone: Zone }) {
  const [zoom, setZoom] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setZoom(false);
    setFailed(false);
  }, [spot]);
  const [mapId, mapIndex] = zone.m?.split('/') ?? [];
  if (spot.x === undefined || spot.y === undefined || !zone.sf || !mapId || !mapIndex || failed) return null;
  // 地圖座標 1 ~ 41/縮放+1 對應整張地圖
  const pos = {
    left: `${((spot.x - 1) * (zone.sf / 100) * 100) / 41}%`,
    top: `${((spot.y - 1) * (zone.sf / 100) * 100) / 41}%`,
  };
  return (
    <button
      type="button"
      className={`fx-map ${zoom ? 'is-zoom' : ''}`}
      onClick={() => setZoom((z) => !z)}
      aria-label={zoom ? '縮小地圖' : '放大地圖'}
      aria-pressed={zoom}
    >
      <span className="fx-map-inner" style={zoom ? { transformOrigin: `${pos.left} ${pos.top}` } : undefined}>
        <img
          src={`https://v2.xivapi.com/api/asset/map/${mapId}/${mapIndex}`}
          alt={`${zone.n}地圖`}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
        />
        <span className="fx-map-marker" style={pos} aria-hidden="true" />
      </span>
      <span className="fx-map-hint">{zoom ? '點一下縮小' : '點一下放大'}</span>
    </button>
  );
}
