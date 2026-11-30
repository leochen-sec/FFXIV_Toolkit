/** XIVAPI v2 圖示網址；hr 為 2 倍解析度版本 */
export function iconUrl(icon: number, hr = true): string {
  const folder = String(Math.floor(icon / 1000) * 1000).padStart(6, '0');
  const file = String(icon).padStart(6, '0');
  return `https://v2.xivapi.com/api/asset?path=ui/icon/${folder}/${file}${hr ? '_hr1' : ''}.tex&format=png`;
}

/** 製作職業（CraftType 0-7 → ClassJob 8-15）的去背剪影圖示 */
export const CRAFTER_JOB_ICON = (craftType: number) => 62008 + craftType;

const nf = new Intl.NumberFormat('zh-TW');
export const fmt = (n: number) => nf.format(n);

export const garlandUrl = (itemId: number) => `https://garlandtools.org/db/#item/${itemId}`;
