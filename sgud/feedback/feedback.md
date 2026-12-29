# 回饋

- 2026-12-27〔w-maplibregl-vue,行為統一〕`modifyItemsVisible` 之函數回傳非布林時,本套件改為該項不變更並警告一次;同名方法之另兩個地圖套件宜查核是否一致.點之提示與彈窗[沒有內容]之判準(頂層節點全為註解或空白文字)與以 `id` 開啟彈窗之回傳值(沒有開啟為 `null`)亦同.

- 2026-12-26〔w-gis 1.1.83 `calcContours`〕`thresholds` 未由小到大排序時不報錯而少畫色帶(`[5,10,15]` 得兩帶,`[15,5,10]` 只得一帶);裁切多邊形含沒有頂點之層(`[[[]]]`)時拋錯;算不出時有回傳 `{ err }` 與拋錯兩種.本套件已於 `src/js/setOpts.mjs` 先排序與去除空層、於 `LwContour.vue` 兩種皆接住;建議由該套件統一處理.
- 2026-12-27〔自有套件,抽提〕於 node 內直接載入 `.vue` 以測元件者,地圖類三個套件(w-leaflet-vue、w-maplibregl-vue、w-threejs-vue)各自手寫一份:本套件 `test/tools/vueHooks.mjs`(以 `module.registerHooks` 攔截 `.vue` 與 `.css`,用 vue 自帶之編譯器轉譯模板與腳本,約 30 行)可掛載整個主元件而不必建置,另兩者只轉譯模板或只取 `<script>`.建議抽為測試類自有套件之共用函數;DOM 替身(`miniDom.mjs`)依各繪圖庫所需而異,不宜一併抽出.
- 2026-12-29〔自有套件,wsemi〕#4 文字類設定之讀取:「空白以外之文字」(`isestr(v) && v.trim() !== ''`)於兩個地圖套件各寫一份——本套件 `src/js/textOpts.mjs` 之 `isNotBlank`、w-maplibregl-vue 1.0.153 `src/js/numOpts.mjs` 之 `isText`;網址另須去除頭尾空白後使用(本套件之 `readUrl`).`getOptReader` 有整數、數值、列舉、陣列、路徑之讀取而無文字者.建議加文字之讀取(空白視為無效,可選是否去除頭尾空白),兩套件改用.依據:上列兩檔與 wsemi 1.9.129 `src/getOptReader.mjs` 之規則說明.
