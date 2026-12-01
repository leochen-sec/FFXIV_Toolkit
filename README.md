# FF14 工具箱

FINAL FANTASY XIV 輔助工具集（繁體中文／台服資料）。第一個工具是 **公會合建計算機**。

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

## 開發

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # 輸出到 dist/
npm test           # 計算引擎不變量檢查（使用真實資料）
```

## 部署

推送到 `main` 分支後，GitHub Actions（`.github/workflows/deploy.yml`）會自動執行測試、建置，並部署到 GitHub Pages。
第一次使用前，需要在 GitHub 倉庫的 **Settings → Pages → Build and deployment → Source** 選擇 **GitHub Actions**。

## 更新遊戲資料

資料取自 [thewakingsands/ffxiv-datamining-tc](https://github.com/thewakingsands/ffxiv-datamining-tc)（台服客戶端解包 CSV）。改版後執行：

```bash
npm run data       # 下載 CSV 到 data-raw/tc，並產生 public/data/company-craft.json
```

也可以分開執行 `npm run data:fetch`、`npm run data:build`。

## 專案結構

```
scripts/
  fetch-data.mjs             下載解包 CSV
  build-company-craft.mjs    CSV → 前端 JSON（專案、配方樹、物品來源）
  test/calc.check.ts         計算引擎檢查
public/data/company-craft.json
src/
  App.tsx                    外框、工具導覽、主題
  components/ui.tsx          共用元件（圖示、步進器、分段控制…）
  features/company-craft/
    calc.ts                  需求展開（拓撲排序、產量進位、持有扣除）
    Catalog.tsx / PlanPane.tsx / ResultsPane.tsx
    share.ts                 分享連結編碼
  styles/tokens.css          設計 tokens（深色／淺色）
```

物品圖示來自 [XIVAPI](https://v2.xivapi.com)。點物品名稱可直接複製名稱（方便貼到市場板或其他工具搜尋）。

FINAL FANTASY XIV © SQUARE ENIX CO., LTD. 本工具為玩家自製，與官方無關。
