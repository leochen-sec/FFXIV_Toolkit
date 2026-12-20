// 下載各工具所需的原始資料
// - thewakingsands/ffxiv-datamining-tc：台服繁中客戶端解包 CSV（名稱、配方、釣場、天氣…）
// - icykoneko/ff14-fish-tracker-app（MIT）：社群整理的釣魚條件（時間、天氣、釣餌、竿型…），遊戲資料裡沒有這些
// - ffxiv-teamcraft/ffxiv-teamcraft（MIT）：每種魚在各釣場可用的釣餌、竿型、提鉤（含沒有特殊條件的普通魚與出海垂釣）、物品的實裝版本
// 用法：node scripts/fetch-data.mjs [台服 CSV 輸出資料夾]
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

const TC_REPO = 'thewakingsands/ffxiv-datamining-tc';
const TC_BRANCH = 'main';
const TC_OUT = resolve(process.argv[2] ?? 'data-raw/tc');

const FISH_REPO = 'icykoneko/ff14-fish-tracker-app';
const FISH_BRANCH = 'master';
const FISH_OUT = resolve('data-raw/fish-tracker');

const TEAMCRAFT_REPO = 'ffxiv-teamcraft/ffxiv-teamcraft';
const TEAMCRAFT_BRANCH = 'staging';
const TEAMCRAFT_OUT = resolve('data-raw/teamcraft');

const SHEETS = [
  // 公會合建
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
  // 釣魚
  'FishingSpot',
  'FishingNoteInfo',
  'GatheringSubCategory',
  'GatheringItemLevelConvertTable',
  'SpearfishingNotebook',
  'GatheringPointBase',
  'Achievement',
  'ExVersion',
  'PlaceName',
  'TerritoryType',
  'Map',
  'MapMarker',
  'Aetheryte',
  'IKDRoute',
  'IKDRouteTable',
  'IKDSpot',
  'IKDFishParam',
  'IKDContentBonus',
  'Weather',
  'WeatherRate',
  'CollectablesShopItem',
  'CollectablesShopRefine',
  'CollectablesShopRewardScrip',
];

/** 記錄資料版本（最新 commit） */
async function writeSource(repo, branch, out) {
  const res = await fetch(`https://api.github.com/repos/${repo}/commits/${branch}`, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ff14-tool-data-fetch' },
  });
  if (!res.ok) return;
  const c = await res.json();
  await writeFile(join(out, '_source.json'), JSON.stringify({ repo, commit: c.sha, date: c.commit?.committer?.date }, null, 2));
  console.log(`${repo} @ ${c.sha.slice(0, 7)} (${c.commit?.committer?.date})`);
}

async function download(url, file) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(file, buf);
  console.log(`  ${file.split(/[\\/]/).pop()}  ${(buf.length / 1024).toFixed(0)} KB`);
}

await mkdir(TC_OUT, { recursive: true });
await writeSource(TC_REPO, TC_BRANCH, TC_OUT);
for (const sheet of SHEETS) {
  await download(`https://raw.githubusercontent.com/${TC_REPO}/${TC_BRANCH}/${sheet}.csv`, join(TC_OUT, `${sheet}.csv`));
}

await mkdir(FISH_OUT, { recursive: true });
await writeSource(FISH_REPO, FISH_BRANCH, FISH_OUT);
await download(`https://raw.githubusercontent.com/${FISH_REPO}/${FISH_BRANCH}/js/app/data.js`, join(FISH_OUT, 'data.js'));

await mkdir(TEAMCRAFT_OUT, { recursive: true });
await writeSource(TEAMCRAFT_REPO, TEAMCRAFT_BRANCH, TEAMCRAFT_OUT);
for (const file of ['fishing-sources', 'spearfishing-sources', 'item-patch', 'patch-names', 'legendary-fish']) {
  await download(
    `https://raw.githubusercontent.com/${TEAMCRAFT_REPO}/${TEAMCRAFT_BRANCH}/libs/data/src/lib/json/${file}.json`,
    join(TEAMCRAFT_OUT, `${file}.json`),
  );
}
