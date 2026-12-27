# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

分冊:

- `rulebook_basemap.md`:底圖(B1～B15)、向量底圖之狀態表與輸入空間表.
- `rulebook_data.md`:視野(V1～V6)、數值與樣式(N1～N4)、資料集合、疊放次序、點之繪製與顯隱、途中同步呼叫使用端之函數(D1～D4、S1～S6)、面板(P1～P4).

## 層級(zoom)

### Z1 層級範圍只有一個出處

- 規則:地圖可達之層級範圍與元件對 `opt.zoom` 之正規化範圍,皆取自 `src/js/normalizeZoom.mjs` 之 `zoomRange`(凍結物件,目前 1～18).`l-map` 以 `:min-zoom="zoomRange.min"`、`:max-zoom="zoomRange.max"` 取得範圍,`changeOpt` 以 `normalizeZoom` 夾值;不得在他處另寫層級範圍字面值或另行夾值.
- 理由:地圖事件會把層級寫回 `opt.zoom`,`changeOpt` 再正規化並套回地圖;若地圖可達之層級落在正規化範圍外,使用者縮放會被拉回(例:地圖可到第 0 級,而 `ispint(0)` 為假,第 0 級被改成預設 7).不變式:地圖可達之每一層級 z,`normalizeZoom(z) === z`.
- 盤點指令:`Grep "min-zoom|max-zoom|minZoom|maxZoom|normalizeZoom|zoomRange" src`(站點全集如下);另 `Grep "\.(setView|setZoom|fitBounds|flyTo|setMinZoom|setMaxZoom)\(" src/components src/js` 確認改變層級之呼叫只有 `mapMover.mjs` 之 `map.setView` 一處.
- 站點與判準:

| 站點 | 判準 |
|---|---|
| `WLeafletVue.vue` 之 `l-map` 屬性 `:min-zoom`、`:max-zoom` | 已套(綁 `zoomRange`) |
| `WLeafletVue.vue` 之 `changeOpt` 層級段 | 已套(`normalizeZoom`) |
| `WLeafletVue.vue` 之 `updateZoom` | 刻意不夾:範圍由地圖限制;只寫回正整數層級(Z4) |
| `mapMover.mjs` 之 `map.setView` | 已套:層級取自 `changeOpt` 正規化之結果或地圖現值;地圖為非整數層級時不呼叫,待其回到整數層級 |

- 對應測試:`test/unit-zoom.test.mjs` 之「地圖可達層級與元件正規化一致」(接線以原始碼文字比對,屬盤點性質);指令 `node node_modules/mocha/bin/mocha.js --no-parallel test/unit-zoom.test.mjs --timeout 60000`.滾輪、按鈕、鍵盤縮放與外部改 `opt.zoom`(含超出範圍、無效值)之行為由 `test/e2e-basemaps.test.mjs` 之 BM17b 驗;自第 1 級縮小、自第 18 級放大不改變層級者只以真瀏覽器手動驗過.

### Z2 `opt.zoom` 非正整數取預設 7

- 規則:`opt.zoom` 非正整數(含 0、負數、小數、`null`、非數值、`'0x10'`、`'0b11'`、`Infinity`、逾安全整數之 `1e20`)取預設 7(`zoomDef`);數字字串(含 `'1e1'`)有效.
- 對應測試:`test/unit-zoom.test.mjs` 之「normalizeZoom: 非正整數取預設值」.

### Z3 `opt.zoom` 超出範圍夾至邊界

- 規則:`opt.zoom` 為正整數且超出 `zoomRange` 時夾至邊界(如 25 → 18).
- 對應測試:`test/unit-zoom.test.mjs` 之「normalizeZoom: 夾於可用範圍」.

### Z4 雙指縮放途中不寫回 `opt.zoom`、`opt.center`

- 規則:觸控雙指縮放途中兩者皆不寫回,亦不更新元件內部之 `zoom`;手勢結束後地圖回到整數層級,再行回報時寫回.停在非整數層級而沒有手勢與動畫者(使用端自行 `flyTo` 而被打斷)寫回 `opt.center`,不寫回 `opt.zoom`.
- 理由:寫回即觸發 `changeOpt` 而把值套回地圖,手勢中之地圖因此被設為其他層級.兩者各有一條路,缺一不可:寫回 `opt.zoom` 者被 Z2 改為 7;寫回 `opt.center` 者使地圖再次移動,被 Leaflet 取整到最近之層級,並播放縮放動畫.
- 站點與判準:`WLeafletVue.vue` 之 `updateZoom`、`updateCenter` 皆以 `mapMover` 之 `isMoving`(含手勢之狀態)判定,`updateZoom` 另以回報之層級為正整數判定,皆已套;盤點指令 `Grep "writeOpt\(" src/components/WLeafletVue.vue`,每一處呼叫之前皆須有此檢查.平移、縮放動畫與拖曳途中亦不寫回,見 V5.
- 對應測試:`test/e2e-basemaps.test.mjs` 之 BM17(平移後立即雙指縮放);不受影響之其他途徑為 BM17b;停在非整數層級者為 `test/e2e-opts.test.mjs` 之 OV11.

### 已知限制

- 層級範圍改動須同步調整本節與測試;`zoomRange` 為凍結物件,改範圍只改 `normalizeZoom.mjs` 一處.
- 外部以 `getMapObject()` 取得地圖後改成可停在非正整數層級者(如 `zoomSnap` 設小數、`setMinZoom(0)`),停在該類層級期間 `opt.zoom`、`opt.center` 不隨之更新.
- `src/js/normalizeZoom.mjs` 為內部模組,註解不用 JSDoc 形式(`.jsdoc` 之 `includePattern` 含 `.mjs`,JSDoc 會被併入對外文件).
