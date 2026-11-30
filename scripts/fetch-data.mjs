// 從 thewakingsands/ffxiv-datamining-tc（台服繁中解包）下載公會合建計算所需的 CSV
// 用法：node scripts/fetch-data.mjs [輸出資料夾]
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const REPO = 'thewakingsands/ffxiv-datamining-tc';
const BRANCH = 'main';
const OUT = resolve(process.argv[2] ?? 'data-raw/tc');

const SHEETS = [
  'CompanyCraftSequence',
  'CompanyCraftPart',
  'CompanyCraftProcess',
  'CompanyCraftSupplyItem',
  'CompanyCraftDraft',
  'CompanyCraftDraftCategory',
  'CompanyCraftType',
  'CraftType',
  'Item',
  'ItemUICategory',
  'Recipe',
  'RecipeLevelTable',
  'SecretRecipeBook',
  'GatheringItem',
  'FishParameter',
  'SpearfishingItem',
  'GilShopItem',
];

await mkdir(OUT, { recursive: true });

// 記錄資料版本（最新 commit）
const commitRes = await fetch(`https://api.github.com/repos/${REPO}/commits/${BRANCH}`, {
  headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ff14-tool-data-fetch' },
});
if (commitRes.ok) {
  const c = await commitRes.json();
  await writeFile(
    join(OUT, '_source.json'),
    JSON.stringify({ repo: REPO, commit: c.sha, date: c.commit?.committer?.date }, null, 2),
  );
  console.log(`source commit ${c.sha.slice(0, 7)} (${c.commit?.committer?.date})`);
}

for (const sheet of SHEETS) {
  const url = `https://raw.githubusercontent.com/${REPO}/${BRANCH}/${sheet}.csv`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${sheet}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(join(OUT, `${sheet}.csv`), buf);
  console.log(`${sheet}.csv  ${(buf.length / 1024).toFixed(0)} KB`);
}
