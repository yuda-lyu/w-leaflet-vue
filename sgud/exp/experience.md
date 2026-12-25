# 累積經驗

本檔為執行工作時特有之累積經驗,留給後續之嘗試、執行與判斷,由agent自行編列、擴充與維護.過長時抽出舊者為`experience_<年月日>.md`,並於本檔註明何時抽出.

## 層級(zoom)

- **地圖層級範圍取自圖層**:`l-map` 未給 `minZoom`、`maxZoom` 時,Leaflet 的 `getMinZoom()`/`getMaxZoom()` 取自圖層(圖層 `minZoom` 預設 0,`TileLayer` 的 `maxZoom` 預設 18);沒有任何底圖時 `getMaxZoom()` 為 `Infinity`.真瀏覽器實測有底圖時為 0～18.一旦 `options.minZoom`/`options.maxZoom` 有值,即覆蓋圖層值.
- **寫回迴路**:vue2-leaflet 於 `moveend` 後(debounce 100ms)發出 `update:zoom`;元件在 `updateZoom` 寫回 `opt.zoom` 與內部 `zoom`,`changeOpt` 再正規化後套回地圖.地圖與正規化的範圍任何不一致,都會讓使用者縮放被拉回(實測:自第 1 級再縮小一次,地圖落在第 7 級而非第 0 級,`opt.zoom` 同為 7).上限不受影響:地圖上限 18 與正規化上限 18 一致,放大到 18 後再放大停在 18.
- **雙指縮放途中地圖被設為他層**:手勢途中地圖為非整數層級.手勢前之平移於其結束後 100 毫秒才回報,落在手勢途中時即回報非整數層級(真瀏覽器,平移後立即雙指縮放,40 輪皆然).套回地圖之路有兩條:`opt.zoom` 被正規化為 7 而 `setZoom(7)`;`opt.center` 寫回後 `changeOpt` 呼叫 `panTo`,Leaflet 之 `setView` 把層級取整,與現層級不同即播放縮放動畫,結束又回報而一再重複.只擋前者時,層級 7 消失,而途中仍一再動畫至最近之整數層級,只看 `opt.zoom` 測不出;須於頁面包住 `setView`、`_animateZoom` 並以 `touchZoom._zooming` 判定.
- **使回報必落於手勢途中**:回報之時點依機器快慢而異.測試扣住 vue2-leaflet 之 100 毫秒計時,於兩指移動途中才放行,並先斷言確曾回報非整數層級.
- **wsemi `ispint` 是「正整數」**:`ispint(0)` 為假,`ispint(Infinity)` 為真(不建議鎖進測試,屬套件實作細節).
- **真瀏覽器取元件實例**:`document.querySelector('.leaflet-container').__vue__` 為 `LMap`(其 `mapObject` 即 Leaflet 地圖),其 `parentElement.__vue__` 為 `WLeafletVue`(可讀 `opt`、`zoom`).縮放按鈕為 `.leaflet-control-zoom-in`/`-out`,到達邊界時帶 `leaflet-disabled`(Playwright 以 `force: true` 點擊).每步等待約 900ms 讓動畫與 debounce 結束再取值.
- **以 Playwright 探測時**:擋掉非本機請求(底圖磁磚)即可,層級邊界取自圖層設定而非磁磚載入;`vue-cli-service serve --port <≥8000> --host 127.0.0.1` 以 detached 背景行程啟動,結束時以 `taskkill /F /T /PID` 終止並以 `netstat` 回驗埠已釋放.
- **共用單例放進 Vue 2 `data`**:會被 Vue 加上響應式 getter/setter(多個實例共用);模組層級的常數物件先 `Object.freeze`(Vue 2 的 `observe` 跳過不可擴充物件).
- **變異測試不動 repo**:於 `./tmp/<案名>/mut/<編號>/` 複製被測檔與測試檔,在副本上套用字串變異並以 mocha 跑副本測試(`wsemi` 等依賴由 repo 根 `node_modules` 向上解析);變異字串須恰出現一次,否則腳本報錯.
- **接線以原始碼文字比對的測試**:脆弱處為標籤截斷、引號與逗號寫法;擷取 `l-map` 開頭標籤時以「雙引號外的第一個 `>`」截斷,並先剝除模板註解.改寫模板屬性寫法時需同步檢查此測試.

## 向量底圖

- **自寫圖層而不用官方之 Leaflet 與 maplibre 接合外掛**:外掛於連續縮放、平移動畫、低層級縮放時與資料錯位達數十至數百 px,三個成因為①縮放結束後於下一幀再校正一次,此時下一次縮放若已開始,校正會蓋掉動畫;②前一次動畫之結果未經瀏覽器重算即套用下一次,過場被略過(於 `zoomstart` 讀 `offsetWidth` 強制重算可解);③以視野西北角之經緯度算動畫終點,低層級時該角超出南北緯 85.05 度而被夾住(改用容器中心).
- **定中心不可用 `map.getCenter()`**:Leaflet 之圖層座標取整,會差 0.5 px 上下;改以容器中心經 `layerPointToLatLng` 反算即為 0.
- **`remove()` 不一定釋放**:maplibre 6 之 `remove()` 內呼叫 `setStyle(null)`;若建構時給過 `transformStyle` 而樣式尚未載入,會改為等樣式載入,畫布、worker、請求一直留著.故建構時不給 `style`、`transformStyle`,再試前先 `setStyle(null)`.驗釋放時以 `WeakRef` 加強制回收數存活之畫布與 WebGL 內容,並看 `page.workers()`,只數 DOM 看不出.
- **引擎與 worker 須同一份**:另行宣告 `maplibre-gl` 時,版本範圍一旦與 `w-maplibregl-vue` 之固定版本錯開就裝出兩份,worker 設在其中一份而另一份畫不出圖徵(只剩背景色,不拋錯).兩者皆由 `w-maplibregl-vue` 之 `maplibreWorker.mjs` 匯入.
- **繪圖緩衝**:maplibre 預設不保留(`preserveDrawingBuffer: false`),列印與以 `drawImage` 擷圖為空白,而瀏覽器截圖正常,故只看截圖測不出.
- **maplibre 之 `error` 事件沒有分類欄位**:樣式檔失敗於 `style.load` 之前;來源說明檔失敗帶 `sourceId` 而無 `tile`;圖磚失敗帶 `tile`(404 視為無資料,不發);圖示檔失敗兩者皆無;worker 失敗亦無,只能以訊息開頭辨識.字型失敗改以本地字型繪製,不發.
- **vue2-leaflet 於圖層群組內**:`attribution` 於執行期變更會拋錯,`options` 變更只合併而拿不掉舊鍵,`undefined`、`null` 之鍵會被去掉.要能變更者納入 `:key` 以重建.
- **逐幀量對齊**:於 `requestAnimationFrame` 後之工作(`MessageChannel`)內讀 `getBoundingClientRect`,即該幀畫出之位置;在 `requestAnimationFrame` 內讀會量到下一幀之前的值.不可直接以資料標記為基準:Leaflet 以 250 毫秒之計時器結束縮放動畫,且前次之計時器未清除,會提早結束下一次動畫;其時標記之過場未走完,而寫入之值與過場終點相同,瀏覽器依規範不取消該過場,標記便繼續走完,連續縮放時偏移達數十 px(實測 70 輪中 14 輪,最大 55 px).底圖於結束時重繪並改寫 `transform`,故已在正確位置(同批每幀最大 0.6 px).基準用之標記須於 `zoomend` 設 `transition: none`、`zoomanim` 時恢復.
- **測試產物自建**:瀏覽器測試把 `src`、`toolg`、`package.json` 複製到 `test/_tmp` 後執行同一支建置腳本,不讀寫 `./dist`,故改 `src` 後不必先編譯即測得到.
- **移除後仍剩一張畫布**:maplibre 終止 worker 時建立一個 `Error` 並留在其 `AbortController` 內,V8 之 `Error` 帶有呼叫堆疊(含當時之 `this`),故最後移除之一張地圖與其畫布元素不被回收,下一次建立地圖時才換掉.以堆積快照之保持路徑查得.至多一張、不累積、WebGL 內容已釋放;測試於頁面設 `Error.stackTraceLimit = 0` 後即為 0,可藉此分辨是否為本套件自己之洩漏.
- **模擬執行期像素比改變**:以 `Emulation.setDeviceMetricsOverride` 只改 `deviceScaleFactor` 時,`devicePixelRatio` 會變而 `matchMedia` 之 `change` 事件不發出;連同寬高反比改變(同瀏覽器縮放)才會發出.Playwright 截圖時會把模擬還原.測試須先斷言瀏覽器確有發出事件,否則分不出是產品未處理或環境未發生.
- **讀取來源標示之文字**:Leaflet 之前綴含圖示,`innerText` 開頭帶一個空白.
- **驗瀏覽器快取不可用 Playwright 之 `route`**:掛上 `route` 即停用 HTTP 快取,失敗回應被快取之情形測不出而全綠.改用本機 http 伺服器(`listen(0)`),以到達伺服器之次數與請求之 `cache-control`(`cache: 'reload'` 者帶 `no-cache`)判定,並先證明瀏覽器確會快取該失敗回應.圖磚同一主機最多同時 6 個連線,其餘排隊,不會全部到達伺服器.同一網址之多個下載由瀏覽器依序進行,前一個取消時排在後面者可能短暫送出,故再試之請求以網址為單位判定,不要求每一次都帶 `no-cache`.
- **失敗之回應也會被快取**:404、503、內容為 HTML 之 200,只要帶 `max-age`(200 者只帶 `Last-Modified` 亦然)即被瀏覽器留用,照預設再試永遠讀到同一份.
- **maplibre 之下載時限須自行計**:引擎不設逾時.各種檔之開始下載皆可由 `transformRequest` 得知,不必另行推算.說明檔完成後須先停止計時,待有圖磚要求才重新計時:背景分頁不繪製、該處無圖磚時皆不會有圖磚要求,否則誤判為逾時.圖磚 404 不發 `error`,只能於 `idle` 停止計時;而次要來源或圖示檔不回應、頁面停止繪製時 `idle` 不會發生,故到期時須再看主要來源是否仍在下載(說明檔看是否已發過 `metadata` 事件,圖磚看其 `state`,已中止者除外).來源之 `loaded()` 不可用:說明檔內容為 `null`、`false`、`0`、空字串時,引擎先設為已載入而不發任何事件,也不報錯,底圖即永遠空白而無警告.`isSourceLoaded()` 於未繪製時恆為假,亦不可用.
- **向量來源之圖磚層級可高於其 `maxzoom`**:引擎為避免切割過粗,`maxzoom` 之後數級仍以更深之圖磚編號運作,而實際下載 `maxzoom` 層級者(`tileID.scaledTo(maxzoom).canonical`).由 `tile.tileID.canonical` 直接組成之網址於這些層級與實際要求者不同,低層級測不出;點陣來源則不會高於 `maxzoom`.
- **事件所帶之圖磚不一定是所下載者**:來源帶 `sparse: true` 時,圖磚 404 後引擎由上一層級起逐級改要求祖先圖磚,成敗之事件皆只帶原圖磚,故無從得知是哪一個祖先,只能一併記錄.
- **GeoJSON 來源載入後取不到其網址**:引擎以下載所得之內容取代之.需要網址者於 `style.load` 時記下(該事件於各來源開始下載後同步發出,皆早於其完成).
- **樣式移除後之錯誤**:引擎對不合規範之樣式逐項發出錯誤.於第一項即 `setStyle(null)` 者,其後各項已無監聽,改以 `console.error` 輸出.只數本套件前綴之訊息測不出,須數主控台全部訊息.
- **繪圖內容遺失**:引擎於 `webglcontextlost` 時清除樣式,`webglcontextrestored` 事件發出前已自行還原當時之樣式(樣式檔已取得者不重新下載).遺失時無樣式者不還原,其間載入之樣式於恢復後只剩黑色畫布而無錯誤訊息.測試以 `WEBGL_lose_context` 重現,該物件須於遺失前取得;留在頁面變數者會使畫布不被回收,量資源前先清掉.
- **測試之服務恢復以請求次數決定**:由測試端輪詢警告出現後才放行者,機器忙時輪詢晚於下一次再試,該次仍為失敗而多一次請求,偶發轉紅.改為替身依樣式檔被請求之次數決定(第 1 次載入失敗、第 2 次起正常),不受輪詢快慢影響.
- **須於計時到期之前操作者不可倚賴時間**:再試、時限之替身把間隔縮短後,「等到警告再切走、再點選、使內容遺失」之操作於機器忙時晚於到期,該次再試已開始,偶發轉紅.加長間隔只是降低機率.改為不依時間到期:於頁面內等到再試已排定即操作,需要其到期者由測試令其到期(`fastRetry` 給 `null`、`failed`、`due`);各案於操作前插入 6 秒延遲仍須全綠.改寫後須以既有之變異重驗:原由等待時間涵蓋之動作(如縮放動畫)不再走完,該處之缺陷即測不出而全綠,須另等其完成之事件.
- **引擎改寫 GeoJSON 來源之網址**:以連結元素之 `href` 正規化後才要求,相對網址、非 ASCII、空白、`..`、協定大寫皆與樣式檔所寫者不同,以原字記錄即對不上而讀到快取之失敗回應.說明檔、圖磚則照原字要求.以全 ASCII 之絕對網址測不出.
- **樣式套用途中拋錯須清除樣式**:引擎把該例外轉為 `error` 事件,而留下未完成之樣式,其後每次重繪都再拋錯,Leaflet 之平移即中斷.須立即 `setStyle(null)`.
- **清除樣式後畫布仍留著前次之畫面**:無樣式時引擎不重繪;以同樣尺寸重設畫布(`resize()`)於 Chrome 亦不清空 WebGL 畫布.改為隱藏畫布,至下一個樣式載入時才恢復.
- **樣式自帶之視角**:引擎之視角仍為初始值(層級 0、經緯度 0;即 Leaflet 層級 1、中心 0,0)時視為未變更過,載入樣式後會跳到樣式自帶之 `center`、`zoom`、`bearing`、`pitch`、`roll`.其他視野不會,故平常測不到.
- **畫布可聚焦**:`interactive: false` 之畫布仍帶 `tabindex="-1"`,點擊後焦點離開 Leaflet 之容器,方向鍵與加減鍵失效而無任何錯誤訊息.
- **圖磚失敗後何時重抓**(實測):maplibre 於地圖移動少許(10 px)時改要求上一層級之圖磚補上,失敗之圖磚自身須移出視野再移回或改變層級才重新要求(向量來源高於 `maxzoom` 時,上一層級所下載者為同一網址).只看畫面顏色分不出是補上或重新取得,須看網址.Leaflet 之圖磚層(含 WMS)移動少許時兩者皆無,須移出視野再移回或改變層級.
- **maplibre 同時下載之點陣圖磚至多 16 個**:次要來源之圖磚皆不回應而占滿時,主要來源之圖磚排不到、不會發出要求,其 `state` 仍為 `loading`.排隊中即移出視野而中止者,引擎略過而不再改其 `state`,一直為 `loading`,判定是否仍在下載須另看 `aborted`;向量圖磚中止時即改為 `unloaded`,以之測不出此差別.模擬次要來源懸置之測試須使其圖磚數少於此值(加大 `tileSize`),否則測到的是主要來源亦未取得.
