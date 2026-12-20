# FF14 工具箱

FINAL FANTASY XIV 輔助工具集（繁體中文／台服資料）：**公會合建計算機**、**釣魚時鐘**。

**線上使用：<https://leochen-sec.github.io/FFXIV_Toolkit/>**

## 公會合建計算機

計算部隊工房「公會合建」專案所需的繳納品與完整材料，並追蹤各階段繳納進度。

- **專案目錄**：乙太轉輪、飛空艇、潛水艇、房屋外觀共 162 個專案，可搜尋
  - 飛空艇與潛水艇依船級分組，可一鍵加入「整套」四個部件
  - 乙太轉輪依等級（2級／3級）、房屋依尺寸（小型 S／中型 M／大型 L）分組，這些分組可展開／收攏，狀態會記住；搜尋時自動展開符合項目
- **合建計畫**：可同時規劃多個專案；按部件 → 階段列出每項繳納品（每組數量 × 組數），用 +/− 記錄已繳組數
  - 每個階段可切換「計入計算」，或一鍵「只算目前階段」
- **材料計算**
  - 基礎材料：依來源分組（採集、釣魚、NPC 商店、其他、水晶），可填持有數量、勾選已備齊
  - 製作清單：依製作順序（先做底層）或依職業分組；同一物品有多個配方時可切換，也可「改為購買」不自行製作
  - 繳納品總表、配方樹
  - 填入的持有數量會往下層扣除（例如持有鈷鐵錠會減少鈷鐵礦需求）
- **分享連結**：把計畫、已繳進度與各階段的「計入計算」設定編碼在網址中，貼給公會成員即可載入，算出的材料與分享者相同
- **複製清單**：輸出純文字清單，方便貼到 Discord／LINE
- **複製到 GBR**：把可採集的基礎材料複製成 TeamCraft 格式（每行「數量x 名稱」），在 GatherBuddy Reborn「自動採集」選好清單後按「從 TeamCraft 匯入」即可
  - 數量預設為總需求（GBR 會採到背包數量達標為止），也可改成扣除持有後的不足量；可選擇是否包含碎晶／水晶；已勾選備齊的材料不會列入
- **勾選會記住數量**：勾選「已備齊／已製作」時記下當下數量，之後需求增加（例如加入新專案）會自動取消勾選，避免匯出時漏掉
- **複製到 Artisan**（製作清單分頁）：依製作順序（底層先做）輸出半成品與繳納成品，已勾選完成的會略過
  - 文字清單（每行「數量x 名稱」）：台服版 Artisan 用「從剪貼簿合併清單（Teamcraft匯出/連結）」，原版 Artisan 貼到「Teamcraft匯入」的成品項目欄位
  - Teamcraft 匯入連結：以物品 ID 比對（台服版 Artisan 的「Teamcraft連結」欄位），也能在 Teamcraft 網站開啟
  - 同一物品有多個配方時，預設使用配方 ID 最小的（與 Artisan 匯入時選用的一致）；若在本工具改選其他配方，面板會提醒需在 Artisan 內更換
- 進度、持有數量等狀態自動存在瀏覽器（localStorage）；關閉頁面前會立即存檔，同時開多個分頁會自動同步
- 深色／淺色主題（預設跟隨系統），支援手機、平板、桌機版面

## 釣魚時鐘

網址 `#/fishing`。收錄台服已實裝（目前到 7.3）的 1744 種魚：釣魚筆記 1451 種（含出海垂釣 220 種）、刺魚筆記 289 種，另有 4 種不登錄在筆記的魚。每一種都有釣法（釣餌、竿型、提鉤或刺魚的魚影與速度），其中 1088 種另有時間、天氣等條件資料。

- **釣魚時鐘**：限時魚依「可釣中（先結束的在前）→ 即將出現」排序，每秒倒數剩餘／等待時間
  - 範圍：限時魚（有時間或天氣條件）、魚王、收藏品；可依版本（2.x–7.x）篩選、搜尋魚名／釣場／地區
  - 每列顯示：倒數與平均休眠時長、出現條件（艾歐澤亞時間、前一時段天氣 → 天氣）、釣場與座標、推薦釣法（釣餌 → 以小釣大 → 竿型與提鉤）
  - 可勾選「已釣到」、釘選常看的魚到最上方
  - 點釣場名稱會在新分頁開啟魚類圖鑑中的該釣場
- **魚的詳細資料**（`#/fishing/clock/物品ID`，可直接分享連結）
  - 釣法：推薦釣法、竿型、提鉤、誘餌、釣組、傳承錄、魚眼、最低獲得力、出海垂釣時段、攻略影片連結
  - 所有釣法：各釣場用過的每種釣餌（含以小釣大）與竿型、提鉤、獲得力
  - 漁師之識：需先釣到的魚與數量、目前狀態
  - 收藏品：收藏價值門檻與大地紫票／橙票報酬
  - 釣場地圖、未來 10 個出現時段、平均休眠時長與 7 天內的出現率
  - 物品說明（水族箱、魚拓）與遊戲內釣魚指南
- **魚類圖鑑**（版面參考魚糕的釣魚筆記）
  - 左側：釣魚筆記／刺魚筆記的「大區域 → 地區 → 釣場」列表（順序與遊戲相同），顯示每一層的收集進度；可搜尋、展開／收起全部，「編輯」模式可勾選整個大區域、地區或釣場標記為已釣到
  - 中間：選取的釣場（`#/fishing/log/spot/釣場ID`）——魚列表（倒數、平均休眠、限制條件、釣法）、魚餌表（每種釣餌可釣到哪些魚與竿型）、地區天氣、地圖；沒選釣場時顯示釣魚成就進度：專研釣魚筆記、願者上鉤、淨界太公、太公仙路、曉月太公、太公封神、黃金太公（門檻取自台服成就資料）
  - 右側：寬螢幕時點魚會在右側顯示詳細資料，不遮住列表；平板與手機改為彈出面板，手機的釣場列表收在「釣場列表」按鈕裡
- **釣場地圖**（比照魚糕）：整張地區地圖上以圓圈標出釣場範圍與名稱，並標出最近的以太之光與平面直線距離（公尺）；「距離」顯示連線與說明，放大鏡以釣場為中心放大（縮放滑桿、拖曳、滾輪、雙指縮放、方向鍵），也可全螢幕
- **天氣預報**：所有地區的前一時段、目前與之後 6 個時段天氣，可釘選常用地區
- **天氣條件搜尋**：指定地區、天氣、前一時段天氣與艾歐澤亞時間範圍，列出接下來符合的時段
- 時段計算使用遊戲的天氣演算法；以魚糕（fish.ffmomola.com）顯示的時間表逐秒比對過（`npm test`）
- 魚糕的咬鉤時間、脫鉤統計與玩家攻略是它自己收集的資料，沒有開放授權的來源，因此不提供

## 開發

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 輸出到 dist/
npm test           # 合建計算引擎、釣魚時段引擎檢查（使用真實資料）
```

## 部署

推送到 `main` 分支後，GitHub Actions（`.github/workflows/deploy.yml`）會自動執行測試、建置，並部署到 GitHub Pages。
第一次使用前，需要在 GitHub 倉庫的 **Settings → Pages → Build and deployment → Source** 選擇 **GitHub Actions**。

## 更新遊戲資料

- 遊戲資料取自 [thewakingsands/ffxiv-datamining-tc](https://github.com/thewakingsands/ffxiv-datamining-tc)（台服客戶端解包 CSV）
- 釣魚條件（時間、天氣、推薦釣法…）遊戲資料裡沒有，取自 [FFX|V Fish Tracker App](https://github.com/icykoneko/ff14-fish-tracker-app)（MIT，授權文字見 `public/data/LICENSE-fish-tracker.txt`）；只保留台服已實裝的魚，名稱一律使用台服資料
- 各釣場可用的釣餌、竿型、提鉤、最低獲得力、出海垂釣時段與物品實裝版本取自 [FFXIV Teamcraft](https://github.com/ffxiv-teamcraft/ffxiv-teamcraft)（MIT，授權文字見 `public/data/LICENSE-teamcraft.txt`），用來補上 Fish Tracker 沒收錄的普通魚與出海垂釣魚

改版後執行：

```bash
npm run data       # 下載資料到 data-raw/，並產生 public/data/ 下的 JSON
```

也可以分開執行 `npm run data:fetch`、`npm run data:build`。

## 專案結構

```
scripts/
  fetch-data.mjs             下載解包 CSV 與 Fish Tracker 資料
  build-company-craft.mjs    CSV → 前端 JSON（專案、配方樹、物品來源）
  build-fishing.mjs          CSV + Fish Tracker + Teamcraft → fishing.json（魚、釣法、釣場、地區天氣機率、收藏品）與 fishing-text.json（物品說明、釣魚指南）
  lib/sheet.mjs              解包 CSV 讀取
  test/calc.check.ts         合建計算引擎檢查
  test/fishing.check.ts      釣魚時段引擎檢查
public/data/
src/
  App.tsx                    外框、工具導覽、主題
  components/ui.tsx          共用元件（圖示、步進器、分段控制…）
  features/company-craft/
    calc.ts                  需求展開（拓撲排序、產量進位、持有扣除）
    Catalog.tsx / PlanPane.tsx / ResultsPane.tsx
    share.ts                 分享連結編碼
  features/fishing/
    eorzea.ts                艾歐澤亞時間、天氣演算法
    windows.ts               魚的出現時段（時間 × 天氣 × 前一時段天氣）
    route.ts                 網址路由（#/fishing/…）
    FishClock.tsx / FishDetail.tsx / FishLog.tsx / SpotView.tsx / WeatherView.tsx
  styles/tokens.css          設計 tokens（深色／淺色）
```

物品圖示與地圖來自 [XIVAPI](https://v2.xivapi.com)。點物品名稱可直接複製名稱（方便貼到市場板或其他工具搜尋）。

FINAL FANTASY XIV © SQUARE ENIX CO., LTD. 本工具為玩家自製，與官方無關。
