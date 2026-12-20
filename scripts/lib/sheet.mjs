// 讀取 SaintCoinach 三行表頭格式的解包 CSV（第二行是欄位名稱，第四行起是資料）
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'csv-parse/sync';

/** 回傳讀取 src 資料夾內 CSV 的函式；每列提供 key 與 f(欄位名稱) */
export function sheetReader(src) {
  return async function sheet(name, { optional = false } = {}) {
    const file = join(src, `${name}.csv`);
    if (!existsSync(file)) {
      if (optional) return { rows: [], get: () => undefined };
      throw new Error(`缺少 ${file}，請先執行 npm run data:fetch`);
    }
    const text = await readFile(file, 'utf8');
    const records = parse(text, { bom: true, relax_column_count: true });
    const header = records[1];
    const col = new Map();
    header.forEach((h, i) => {
      if (h && !col.has(h)) col.set(h, i);
    });
    const rows = records.slice(3).map((r) => ({
      key: r[0],
      /** 原始欄位（給沒有欄名的欄位用） */
      raw: r,
      f(field) {
        const i = col.get(field);
        if (i === undefined) throw new Error(`${name} 沒有欄位 ${field}`);
        return r[i];
      },
    }));
    const byKey = new Map(rows.map((r) => [r.key, r]));
    return { rows, get: (k) => byKey.get(String(k)) };
  };
}

export const int = (v) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : 0;
};

/** 讀取 fetch-data 記錄的資料版本 */
export async function readSource(dir) {
  const file = join(dir, '_source.json');
  return existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {};
}
