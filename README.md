# Valorant 技能點位筆記

記錄特戰英豪角色在各地圖的技能點位（站位 → 落點），附說明、截圖、影片，方便複習。目前收錄 Deadlock（蒂羅）、Waylay（維蕾，進攻突破點位）、Brimstone（布史東，燃彈點位）、Sova（蘇法，偵察箭・震波箭點位）、KAY/O（飛刀・閃光・燃彈點位）、Killjoy（愷宙，奈米機器蟲點位）和 Cypher（瑟符，絆索・牢籠・攝影機點位）。

網址格式是 `#<角色>/<地圖>`，例如 `#waylay/ascent`；舊網址 `#ascent` 會開 Deadlock。

- 線上版（唯讀）：`https://<你的帳號>.github.io/valorant-lineups/`
- 本機版（可編輯）：`npm run dev`

## 第一次設定

```bash
npm install
npm run dev        # 開 http://localhost:5173/valorant-lineups/
```

## 新增 / 編輯點位（只能在本機）

1. `npm run dev`，選地圖，按右上角「＋ 新增點位」
2. 選技能 → 在地圖點**站位** → 點**落點**（可多個）→ 按「完成」
   - Q 聲波感測器：點**放置位置** → 點**看守點**（可略過）
3. 填表單：標題、說明、攻守、包點、標籤、影片、截圖、遊戲版本
   - 截圖：遊戲裡截圖後直接 **Ctrl+V** 貼上，或拖曳圖片進來（自動壓成 webp）
   - 影片：貼 YouTube / Bilibili / TikTok / X 網址；網址裡的 `?t=` 會自動帶入開始秒數，也可以手動填「1:23」
   - 站位 / 落點可以直接在地圖上拖曳調整
4. 儲存後資料寫進 `data/lineups.json`，截圖存在 `public/screenshots/`
5. 點既有點位 →「編輯」可以修改或刪除

## 發布到網路

```bash
git add -A
git commit -m "新增 Ascent 點位"
git push
```

push 到 `main` 後 GitHub Actions 會自動 build 並部署到 GitHub Pages（約 1 分鐘）。

### 第一次部署

1. 在 GitHub 建立公開 repo `valorant-lineups`
2. repo 的 **Settings → Pages → Build and deployment → Source** 選 **GitHub Actions**
3. 本機：
   ```bash
   git remote add origin https://github.com/<你的帳號>/valorant-lineups.git
   git push -u origin main
   ```

repo 名稱如果不是 `valorant-lineups`，要改 [vite.config.ts](vite.config.ts) 裡的 `REPO_NAME`。

## 更新地圖資料

新地圖上線或地圖改版時：

```bash
npm run sync-maps            # 只下載缺少的圖片
npm run sync-maps -- --force # 全部重新下載（地圖圖片改版時用）
```

資料來源是 [valorant-api.com](https://valorant-api.com)，下載後存在 `src/data/game.json` 和 `public/game/`，網站本身不會在執行時呼叫 API。

## 新增其他角色

1. 在 [scripts/sync-maps.mjs](scripts/sync-maps.mjs) 的 `AGENTS` 加一筆（uuid、按鍵對應、投擲型 `throw` 或放置型 `place`）
2. `npm run sync-maps`
3. 上方的角色分頁會自動出現新角色；副標題在 [src/App.tsx](src/App.tsx) 的 `AGENT_SUBTITLE`

## 檔案結構

| 路徑 | 內容 |
| --- | --- |
| `data/lineups.json` | 所有點位資料（座標是 0~1 的比例） |
| `public/screenshots/` | 截圖 |
| `src/data/game.json`、`public/game/` | sync-maps 下載的地圖與角色資料 |
| `src/editor/`、`devApi.ts` | 編輯器與本機存檔 API，只在 `npm run dev` 時存在 |
