# 截圖檢查進度

目標：每筆點位都要有截圖，而且要同時有「瞄準」和「效果」。

最後更新：2026-12-22

## 規則

- 截圖說明開頭標角色：`站位：`、`瞄準：`、`效果：`、`補充：`。影片截圖沿用「瞄準畫面…」「落點／效果…」的寫法也算。
- 佈置型（聲波、天羅地網照位置放）原文只有整個包點的小地圖時：小地圖當效果圖，說明寫「放置型，照小地圖位置放即可，不需瞄準」。不必另外找瞄準圖。
- 衝刺類（Waylay 光速、聚合之道）：瞄準＝出發前的視角，效果＝衝到之後的位置。

## 已完成

| 來源 | 筆數 | 做了什麼 |
| --- | --- | --- |
| lineupsvalorant（`*-lv-*`、`lotus-draft-17~21`、`summit-draft-*`） | 121 | 逐張看過，說明加上站位／瞄準／效果標記；corrode-lv-5529 補上原站漏抓的效果圖 |
| esportsdriven Deadlock（`*-ed-*`、`lotus-draft-05~16`） | 95 | 投擲型：原文瞄準圖＋小地圖落點；佈置型：整套小地圖當效果圖（Ascent 另有實際放置畫面） |
| blitz.gg Waylay（`waylay-<map>-0x` 沒截圖的 28 筆） | 28 | 從 blitz 的示範影片截「出發視角」和「到達位置」兩張 |
| 個別修正 | 3 | abyss-bili-16、abyss-bili-19 換成正確時間點；abyss-lv-6001 加反彈點；abyss-ed-11 補小地圖 |
| lineupsvalorant Sova（`sova-<map>-lv-*`） | 341 | 匯入時排成影格表逐筆看過：預設圖 1 站位、圖 2 瞄準、最後一張效果；8 筆順序不同的逐張指定，5 筆沒有效果圖的不收 |
| lineupsvalorant KAY/O（`kayo-<map>-lv-*`） | 214 | 同 Sova 的做法：預設圖 1 站位、倒數第 2 張瞄準、最後一張效果；18 筆順序不同的逐張指定，4 筆沒有效果圖或圖片混亂的不收（4164、2618、3566、8145）。閃光的效果圖多半只看得到爆開位置或被閃到的視角 |

## 還沒做（下次從這裡接）

1. **Deadlock 影片點位 185 筆**（`*-bili-*`、`lotus-draft-01~16` 的影片、YouTube Shorts）
   截圖是用「推估時間點」挑的，抽查前 12 筆就有好幾筆不對：瞄準圖其實已經是效果、效果圖看不出東西。要逐筆重挑。
2. **Waylay xld 點位約 100 筆**（`waylay-*-xld-*`，小绿叮当 B 站）
   第二張多半是飛行中的畫面，不是浸染的效果。影格還沒截完。
3. **Waylay esportsdriven 點位約 27 筆**（`waylay-<map>-01~04` 有站位＋瞄準那些）
   缺效果圖，要另外找來源。
4. **來源本身就缺圖的 6 筆**（lineupsvalorant 原站沒有）
   - 缺瞄準：split-lv-147、split-lv-148、pearl-lv-149、corrode-lv-5529（原站第 2 張圖壞掉）
   - 缺效果：bind-lv-4891、bind-lv-8790

## 檢查方式（重做時用）

- 影片點位：在片段 `start-1 ~ end+4` 秒之間每 1.5 秒截一張，排成一條影格帶，人工挑瞄準和效果兩張。B 站用 puppeteer 開影片 seek 截圖；blitz 的 mp4 直接用 Chrome 播放截 `<video>`。
- lineupsvalorant 原圖：`https://lineupsvalorant.b-cdn.net/static/lineup_images/<id>/<n>.webp`
- esportsdriven 原圖：文章 HTML 裡的 `cdn.esportsdriven.com/media/upload/images/*.large.webp`。`lineups_*` 是瞄準圖，`setup(s)_*` 是小地圖。
- 統計還缺什麼：說明裡沒有「瞄」也沒有「效果／落點」字樣的就是還沒標好。
