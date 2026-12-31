# 規則帳本:視野、設定值、資料集合、面板

由 `rulebook.md` 分出.測試檔簡稱:〔單元〕`test/unit-opts.test.mjs`、〔移動〕`test/unit-mapMover.test.mjs`、〔點〕`test/unit-points.test.mjs`(PL1～PL27、PL43～PL45)與 `test/unit-points-events.test.mjs`(PL28～PL42)、〔主元件〕`test/unit-map.test.mjs`、〔瀏覽器〕`test/e2e-opts.test.mjs`.底圖清單見 `rulebook_basemap.md`,層級範圍見 `rulebook.md`.

## 共同判準

- **逐鍵讀取**:各鍵未給、`null`、無效值皆取預設,不拋錯、不警告(例外見 N3 與底圖之 `url`,底圖分冊 B13);讀取器為 wsemi 之 `getOptReader`(`rd.num`、`rd.int`、`rd.enum`、`rd`),只讀自有屬性,類別實例視為未給.例外為點集合之 `points` 內各點:`normPoint` 先展開為一般物件再讀,故類別實例之自有欄位照用,繼承之鍵與存取器不讀.`opt` 各層與六型集合無此例外.測試:〔單元〕UN4、UN8.
- **不得原樣帶過**:六型集合與點以 `{ ...set, ...正規化結果 }` 組成,凡元件自己會用到之鍵皆須列於正規化結果,不得由 `...set` 帶入;新增鍵時依 N1 逐鍵決定範圍與預設.原樣帶過者只供事件與 slot 取用(使用端自訂之鍵、原始之 `latLng`、`latLngs`、`geojson`、`image`).
- **數字**:數字字串有效;`NaN`、`±Infinity`、`'Infinity'`、`'0x10'`、`'12abc'`、空字串、布林、陣列、物件無效.不得以 `Number(v)`、`parseFloat`、`isnum`、`cdbl`、lodash `isNumber` 直接判定.
- **資料**(座標、影像、geojson、等值線之點)無效者只略過該筆而保留其索引與面板列,`console.warn` 一則,格式 `[w-leaflet-vue] invalid <型>[<索引>].<鍵>: must be …, this set is skipped`,不含輸入值.同一筆同一鍵之同一訊息不重複(`warnBad`),變為有效後又無效者再警告.未給資料者不警告.
- **不改寫**使用端所給之 `opt`,例外只有 `center`、`zoom`(V5)與各集合之 `visible`(S3);不可寫入者不寫,亦不拋錯、不警告.
- 同一鍵只在一處判定:座標 `src/js/latLng.mjs`、geojson `geojsonCheck.mjs`、集合與點 `setOpts.mjs`、圖標 `iconOpts.mjs`、面板 `panelOpts.mjs`、層級 `normalizeZoom.mjs`、顏色與網址 `textOpts.mjs`(N5).皆為內部模組,註解不用 JSDoc 形式.
- 盤點指令:`Grep "isnum|cdbl|isNumber\(|parseFloat|parseInt" src/components src/js`(判準:零命中);`Grep "Number\(|map\(Number\)" src/js src/components`(判準:7 處,`baseMapSetting.mjs`、`iconOpts.mjs`、`latLng.mjs`、`normalizeZoom.mjs` 各一處與 `setOpts.mjs` 兩處(色階之鍵、門檻值)皆先經 `isenum` 或 `iseint` 判定,`Radios.vue` 一處為本元件自己寫入之索引).

## 視野

### V1 `panTo` 之比率

- `ratioHorizontal`、`ratioVertical` 為有限數才位移,`0`、負值、大於 1 照用.本套件算出之緯度夾至 ±90:低層級時視野之緯度範圍大,位移後可能超出.
- 測試:〔瀏覽器〕OV1、OV3.

### V2 座標之判準與拋錯

- 座標為陣列,前兩個元素分別為 -90～90 與任意有限數,可為數字字串;`{ lat, lng }` 與 Leaflet 之 `LatLng` 不收.
- `panTo`、`centerTo` 之 `latLng` 與 `funLatLng` 之回傳值無效者拋 `invalid latLng: must be an array of a latitude between -90 and 90 and a longitude`.順序:地圖未建立即返回(此時座標無效亦不拋)→ 檢查 `latLng` → 算位移 → `funLatLng` → 檢查回傳值 → 移動.
- `funLatLng` 所收之 `latLng`、六個範圍值、`latLngNew` 皆為數字.
- 測試:〔單元〕UV1;〔瀏覽器〕OV2.

### V3 `opt.center`

- 長度須為 2 且符合 V2,否則取預設 `[23.5, 121.1]`,初始與執行期相同.
- 測試:〔主元件〕UW7;〔瀏覽器〕OV4.

### V4 地圖之移動只由一處發出

- 規則:元件對地圖之平移與縮放皆由 `src/js/mapMover.mjs` 發出(`changeOpt` 與 `panTo` 呼叫其 `go`).`l-map` 之 `:center`、`:zoom` 綁 `viewInit`,只供建圖,其後不變:`l-map` 監看兩者而各自移動地圖,與另一次移動互相中斷,會停在半路.
- 未到位前之各次移動合併為一個目標,只改其中一項者另一項沿用未到位之目標;使用者以拖曳等操作中斷者放棄目標,其後以地圖現況為準.縮放動畫開始前與進行中、雙指縮放與拖曳途中收到者,待其結束後補做.移動途中元件尺寸改變者重新移動至目標.
- 是否忙碌以動畫與手勢之狀態判定,不以層級是否為整數判定:使用端自行 `flyTo` 而被打斷者停在非整數層級,其後不會再有事件,以層級判定即永遠等待.層級是否已到位以地圖實際採用者(`_limitZoom`)比較:使用端可能改過地圖之層級上下限.
- `opt` 與上次取得或寫回之值相同者不移動(V7);目標與地圖現況相同(同層級而中心相差不足 1 像素)者亦不移動.
- 盤點指令:`Grep "setView|panTo\(|setZoom|flyTo|fitBounds|panBy" src/components src/js`(判準:對 Leaflet 地圖之呼叫只有 `mapMover.mjs` 之 `map.setView` 一處;`WLeafletVue.vue` 之 `panTo` 為公開方法).
- 測試:〔移動〕MM1～MM10、MM12～MM15;〔瀏覽器〕OV5～OV8、OV10～OV13.

### V5 寫回 `opt.center`、`opt.zoom`

- 平移、縮放動畫、雙指縮放(Z4)與拖曳途中不寫回,到位後才寫回,故 `opt` 不出現中途值.寫回集中於 `writeOpt`,`opt` 未給或為 `null` 時不拋錯.
- 以 `$set` 寫入:未宣告該鍵者直接指派時父層無從得知.不可寫入者(凍結、不可擴充而無此鍵、唯讀之鍵含繼承者、只有讀取函數、Vue 之 `readonly()` 所得者)不寫入,不拋錯、不警告;判定於 `setOpts.mjs` 之 `canWrite`,與各集合之 `visible`(S3)共用.
- 凍結者一律不可寫,以 `Object.isFrozen` 判定,不得只看該鍵之寫入函數:先經 Vue 轉為響應式才凍結者仍留有寫入函數,直接寫入不拋錯而改變原值.未凍結而有寫入函數者可寫.不可擴充而沒有自有鍵、或自有鍵皆為不可重設之存取器者,與凍結無從分辨,同為不可寫;Vue 轉過之物件另有可寫之 `__ob__`,只密封者不致被當成凍結.
- 本元件沒有 `update:center`、`update:zoom` 事件:使用端由 `opt` 得知,不可寫入者不得知.
- 盤點指令:`Grep "writeOpt\(|vo\.opt\[|vo\.opt\.\w+ = " src/components/WLeafletVue.vue`(判準:`updateZoom`、`updateCenter` 各一處呼叫,其前皆有 `isMoving` 之檢查,`updateZoom` 另有整數層級之檢查;直接指派零命中).
- 測試:〔主元件〕UW1、UW2、UW6、UW9;〔瀏覽器〕OV5、OV6、OV9、OV11、OV12、OV15;底圖分冊之 BM17、BM17b.

### V6 銷毀

- 規則:元件銷毀時停止地圖之平移、飛行與縮放動畫、拖曳與雙指手勢、拖曳慣性、滾輪與尺寸改變之計時器(`mapMover` 之 `stop`),並取消已排定之重建(`vo.runs`).其後不得有未接住之例外、警告或事件.
- 理由:Leaflet 之 `remove` 不取消縮放動畫等計時器,其到時存取已移除之窗格而拋錯.
- 作法:於 `beforeDestroy` 內執行,父元件之 `beforeDestroy` 早於子元件(含地圖)之移除.新增延遲工作者須同時加入取消.
- 測試:〔移動〕MM11;〔瀏覽器〕OV14(10 種途中卸載)、OS10;底圖分冊 B15.

### V7 使用端之變更以[本次所給與上次所給不同]判定

- 規則:`changeOpt` 以 `readView` 取得正規化後之 `center`、`zoom`,與 `vo.viewGiven`(上次所給)不同,且與地圖現況不同者才移動;兩者分別判定,只有一個改變者另一個維持現況.不得只與地圖現況比較:寫不回 `opt` 者(凍結、模板內之物件字面值)其後仍給原值,而地圖已被使用者移動,會移回.
- 寫回後 `viewGiven` 是否更新依 `opt` 是否為父層資料(有 `__ob__`)而定:父層資料者其後讀到者為寫回之值,故更新,其後再給最初之值者移回;模板與 `computed` 產生者,父層重繪時又為原值,故不更新.
- 已知限制:使用端於使用者移動後,以更早(寫回之前)之座標換新 `opt` 者,與刻意指定該座標無從分辨,地圖移至該座標.拖曳途中收到與拖曳前相同之值者不移動(OV16).
- 測試:〔主元件〕UW3～UW5、UW8;〔瀏覽器〕OV15、OV16.

## 數值與樣式

### N1 各鍵之範圍與預設

| 鍵 | 範圍 | 預設(無效時) | 測試 |
|---|---|---|---|
| 折線、多邊形、geojson 之 `lineWidth` | 大於等於 0 | 3 | UN1、ON1 |
| 同上之 `lineColor`、`fillColor` | 空白以外之文字(N5) | 藍色,見 JSDoc | UN1 |
| 同上之 `lineColorHover`、`lineWidthHover`、`fillColorHover` | 同未滑入者 | 同未滑入之值 | UN1、OS7 |
| 點集合之 `lineWidth`、`size` | 大於等於 0(0 照用) | 1、10 | UN3、ON1 |
| 點之 `lineWidth`、`size` | 大於 0 | 集合之值(0 亦沿用集合) | UN4、ON1 |
| 點之 `type`、`lineColor`、`fillColor` | `'icon'`、`'circle'`;空白以外之文字 | 集合之值 | UN4、ON2 |
| 點集合之 `lineColor`、`fillColor` | 空白以外之文字 | 白色、藍色,見 JSDoc | UN3 |
| `panelBackgroundColor` | 空白以外之文字 | `'rgba(255,255,255,0.95)'` | UT2 |
| 等值線之 `lineWidth`、`lineWidthHover` | 大於等於 0 | 1、3 | UN2、ON4 |
| 等值線之 `fillOpacity`、`fillOpacityHover` | 0～1 | 0.2、0.5 | UN2、ON4 |
| 等值線之 `lineColor`、`lineColorHover` | 空白以外之文字 | `''`,由各階之顏色決定 | UN2、ON4 |
| 等值線之 `changeStyleWhenHover` | 布林 | `true` | UN2、ON4 |
| 等值線之 `legendNumDig` | 整數 0～100 | `null`(不取位) | UN2、ON5 |
| 等值線之 `legendMsg` | 非空字串 | `''` | UN2、ON10 |
| 點與五型集合之 `id`(影像無) | 非空字串或有限數 | 依型別與索引之預設編號 | UN7、ON11 |
| 點之 `title`、`msg` | 非空字串 | `''`,與集合相同 | UN7 |
| 圖標型之點之 `zIndexOffset` | 任意有限數 | `null` | UN7、ON11 |
| 六型之 `order` | 任意有限數 | `null`(排在有給者之後,依原順序) | US1、ON3 |
| 各面板之 `width`、`maxWidth`、`height`、`maxHeight` | 大於等於 0 | 不寫樣式;`panelLegends.maxWidth` 為 300 | UP2、OP2 |
| `panelCompassRose.size` | 大於等於 0 | 120 | UP3、OP3 |

### N2 圖標

- `iconSize` 兩元素皆大於 0;`iconAnchor` 兩元素皆有限數;`popupAnchor`、`tooltipAnchor` 前兩個元素皆有限數.任一元素無效即整個陣列視為未給.
- 點與集合逐鍵取值,點優先.合併後 `iconSrc`、`iconSize`、`iconAnchor` 三者皆有效才用自訂圖標,否則整個用預設圖標(同類套件 `w-maplibregl-vue` 於缺尺寸時以預設尺寸畫自訂圖標,兩者不同).`popupAnchor`、`tooltipAnchor` 有效者一律採用;未給時自訂圖標為 `[0,-高/1.5]`,預設圖標為 `[0,-16]`、`[0,-40/3.5]`.
- 點未自帶任何圖標鍵者共用集合之同一個 `Icon`;圓點之錨點物件依半徑共用.
- 更換圖標時 Leaflet 沿用同一個圖片元素,焦點與其事件監聽皆不變,故不必重新掛上(OT5).改以新元素取代者須一併處理.
- 測試:〔單元〕UN5;〔瀏覽器〕ON6、ON7.

### N3 等值線計算與上色用之鍵

- 無效者取預設而照畫,並各警告一次且寫明該鍵;未給、`null`、空陣列、空物件不警告.其餘等值線之鍵依共同判準(不警告).

| 鍵 | 有效 | 預設 | 正規化 |
|---|---|---|---|
| `gradient` | 一般物件,鍵為 0～1 之數,值為可解析之顏色 | `LwContour.vue` 之色階 | 鍵轉為數字;首末兩鍵之顏色延伸至 0 與 1,否則其外之各階內插不出顏色 |
| `getColor` | 函數 | `null` | 無 |
| `thresholds` | 各元素皆有限數之陣列 | `[]`(自動計算) | 由小到大排序:`calcContours` 遇未排序者得錯誤之色帶 |
| `polygonClipOuter`、`polygonsClipInner`、`polygonsContainInner` | 陣列且各頂點符合 V2 | `[]` | 轉為數字,去除沒有頂點之層:`calcContours` 遇之拋錯 |

- 資料與各鍵皆有效而算不出者(如門檻值或裁切與資料無交集)略過該組:只給 `points` 亦算不出者警告指 `points`,否則警告列出所給之門檻值與裁切鍵,不指為 `points` 無效.
- 測試:〔單元〕UN6;〔瀏覽器〕ON9、ON10.

### N4 使用端給之函數

| 函數 | 回傳無效 | 拋錯 |
|---|---|---|
| `legendTextFormater` | `low`、`up`、`delimiter` 不是字串或有限數者,該欄維持原文字 | 維持原文字,警告一次 |
| `legendTextExtra` | 不是字串或有限數者為空字串 | 空字串,警告一次 |
| `getColor` | 不是空白以外之文字者取由 `gradient` 所得之顏色 | 同左,警告一次 |
| `funLatLng`(`panTo`) | 拋錯(V2) | 拋出至呼叫端,地圖不移動 |
| `modifyItemsVisible` 之函數 | 不是布林者該項不變更,六型相同;每個元件只警告一次,不含回傳值 | 拋出至呼叫端 |
| 五型 `*SetsClick` | 不使用回傳值 | 由 Vue 記錄於主控台,不影響地圖 |

- 判準:於繪製途中由元件呼叫者不得拋出,否則整個元件停止繪製;由使用端呼叫之方法內者照常拋出.使用端以 Leaflet 之 `on` 自行掛上之事件處理函數見 D4.
- 測試:〔點〕PL38;〔瀏覽器〕ON12、OV2、OS3、OS6.

### N5 文字、HTML、顏色與網址

- **以文字顯示**:各集合與點之 `title`、底圖之 `name`、面板之標題與標註,皆以 `{{ }}` 輸出.**以 HTML 顯示**者只有等值線圖例之 `legendMsg`、`legendTextFormater` 與 `legendTextExtra` 之回傳,以及底圖之 `attribution`(顯示前經 `clearXSS`);前三者不清理,JSDoc 與 README 須寫明外來文字須先跳脫.同類套件 `w-maplibregl-vue` 須採同一規則.
- 盤點指令:`Grep "v-html|innerHTML|insertAdjacentHTML|outerHTML|bindPopup|bindTooltip|setContent|divIcon" src`(判準:`v-html` 5 處,皆於 `WLeafletVue.vue` 之圖例,1 處為 `legendMsg`,4 處為色階文字;`pointLayers.mjs` 之 `setContent` 1 處,內容為插槽之元素;其餘命中皆為註解).
- **顏色**以 `textOpts.mjs` 之 `isNotBlank` 判定:去除頭尾空白後不為空者原樣採用,不檢查是否為有效之顏色(`gradient` 之顏色須可內插,另依 N3).
- **網址**(底圖與影像之 `url`、點之 `iconSrc`、羅盤之 `iconSrc*`)去除頭尾空白後使用,為空者視為未給.使用端所給之物件不改寫,影像另存於 `useUrl`.
- 空白依 `String.prototype.trim`:半形與全形空白、不換行空白、定位、換行、BOM.不含零寬空白(U+200B),該字元視為一般文字.
- 不屬顏色與網址之字串鍵(`title`、`msg`、`name`、`layers`、`id`、`legendMsg`、`colorShade`、`attribution`)不去除空白.
- 盤點指令:`Grep "(Color|color|Src|url)'.*isestr" src/components src/js`(判準:零命中).
- 測試:〔單元〕UP3、UN1～UN5、UD1;〔主元件〕UT1、UT2;〔清單決定〕BL2;〔瀏覽器〕ON13、OB7.

## 資料集合

### D1 一筆無效只略過該筆

| 資料 | 有效 | 未給(不畫、不警告) | 無效之處置 | 測試 |
|---|---|---|---|---|
| 點之 `latLng` | V2 | `undefined`、`null`、`[]` | 略過該點,`id` 與其餘點之索引不變;每組合計一則,列出點數 | UN4、OD1 |
| 折線、多邊形之 `latLngs` | 各層任一頂點皆符合 V2 | 非陣列、沒有頂點 | 略過該組 | UV2、UD2、OD2 |
| 影像之 `image` | `url` 為空白以外之文字,四至皆有限數,緯度 -90～90 | 無(未給亦警告) | 略過該張 | UD1、OD3 |
| geojson | 交 Leaflet 解析不拋錯,且各位置之前兩值為有限數,第三個以後之值為 `undefined`、`null`、數字或字串 | `undefined`、`null`、`{}` | 略過該組 | UD3、OD4 |
| 等值線之 `points` | w-gis `calcContours` 可算出;夾雜之無效點由其剔除 | 非陣列、`[]` | 無色帶、圖例無色階 | OD5 |

- geojson 之 `FeatureCollection` 與 `GeometryCollection` 至多巢狀 100 層;循環引用以祖先是否含自己判定而為無效,同一物件重複引用者有效.
- 同一物件重複引用者只檢查一次:各清單記下其內之層數(`geojsonCheck.mjs` 之 `getListDepth`),再次遇到時以目前層數加上該層數判定.逐一走訪者,每層引用兩次時耗時隨層數倍增.兼具 `features` 與 `geometries` 之物件,其元素另起一份紀錄.
- 收集 `MultiPolygon` 之座標逐一加入,不於迴圈內重建陣列(耗時隨數量之平方增加),亦不把全部元素一次展開為引數(數量多時溢位).
- 測試:〔單元〕UD5(與逐一走訪者對照)、UD6.

- 折線與多邊形之層級以第一個非空之陣列子元素判定,不以首值是否為數字判定:後者於首頂點無效時會當成多一層.
- 元素(含點)不是物件者視為 `{}` 而保留其列;`points` 內之 `[緯度,經度]` 陣列照收.
- 繪製用之座標另存(`useLatLng`、`useLatLngs`、`useGeojson`、`bounds`),交給事件與 slot 之物件仍為使用端所給之原值.
- 測試另有:〔瀏覽器〕OD6.

### D2 圖形之疊放次序與滑鼠事件

- 折線、多邊形、geojson(`Point`、`MultiPoint` 除外,二者為圖標)、等值線、圓點皆畫於 `overlayPane` 之同一個畫布.圓點由 D3 直接以 Leaflet 之 `CircleMarker` 建立,其預設即此層;不得改用 vue2-leaflet 之 `l-circle-marker`:其預設之 `markerPane` 會另建一個鋪滿地圖之畫布,其下之圖形收不到滑鼠事件,且蓋住地圖上緣 100 px 內之圖標.
- 由下而上恆為等值線、geojson、多邊形、折線、圓點,同型依清單之次序;圖標在 `markerPane` 而在全部圖形之上.畫布以加入之先後為疊放次序,故任一圖形加入地圖(`layeradd`)後,於同一輪更新完成時由 `watchOrder` 以 `src/js/raisePaths.mjs` 依次序重排一次;畫布於其後之重繪才畫出.影像各為圖元素,恆在畫布之下(`leaflet.css` 之 `z-index`),彼此同樣以加入之先後為次序,另行重排:只顯示影像者不得重排圖形(會重畫整個畫布,並撤銷使用端自行置頂之圖形).
- 同一組之圓點由 D3 之 `bringToFront` 依清單之次序移到最上,不由圖層群組列舉:群組依建立之先後,執行期才變為有效或改為圓點者會列於最後.
- 圖形之改變使畫布排定重繪後,同一輪內又平移、再移除地圖者,Leaflet 不取消該重繪而於其時拋錯:由 `mapMover.mjs` 之 `stop` 使其不動作.
- 各型之圖層群組以 `group:<型>:<序號>` 為 `ref`.新增一種圖形之型別者,模板之位置與 `watchOrder` 之型別清單須一致.
- 測試:〔點〕PL7～PL10;〔瀏覽器〕OZ1～OZ6、OS6.

### D3 點之繪製

- 一個點集合為一個元件(`src/components/LwPoints.vue`),各點由 `src/js/pointLayers.mjs` 直接以 Leaflet 建立(圓點為 `CircleMarker`,圖標為 `Marker`),不逐點建立 Vue 元件或節點.模板、計算屬性不得走訪 `points`.
- 正規化後之 `points` 不逐點轉為響應式(`changePointSets` 以不可重設之屬性存放,Vue 遇此即略過);Leaflet 物件存於元件之 `layers`,不放 `data`.提示與彈窗開啟之點才轉為響應式,使處理函數內改變該點時內容隨之更新.
- 集合之資料改變時依索引逐點比對,只更新有變者(`setLatLng`、`setStyle`、`setRadius`、`setIcon`、`setZIndexOffset`);型式改變或由無效變有效者才新建.集合之顯隱只加入或移除該集合之圖層群組.
- 比對之對象為圖層自己記下之型式與外觀(`isIcon`、`look`、`offset`、`pid`,建立與更新時另存複本),不讀前一份資料:各點交給使用端後可能被改過.盤點指令:`Grep "olds|old\." src/js/pointLayers.mjs`(判準:`olds` 只為圖層清單,`old` 只為 `layer.look`).
- 顯隱與各點同一輪改變者一併處理(`updateLayers`):由顯示變隱藏者先隱藏再更新,由隱藏變顯示者先更新再顯示,皆不因彈窗隨點移動而平移地圖.
- 沒變之點沿用上次之複本(`copyPointSets`)與正規化結果(`pointSetsNorm`),故只改一點時不重新複製與檢查全部之點.使用端可能改過者不沿用:點擊函數呼叫後全部重算,曾開啟提示或彈窗之點自身重算,使其回到 `opt` 所給之值.
- 提示與彈窗:
  - 未給 `point-tooltip`、`point-popup` 者不建立.內容於開啟時才產生,以 `LwPoints` 為父層,故可取得 `provide` 與全域方法;關閉、隱藏、移除該點、銷毀後即銷毀其元件.
  - 沒有內容者不論由何處開啟(滑鼠、鍵盤、公開方法、使用端以圖層或地圖之方法)皆不開啟,亦不關閉他點之彈窗;開啟期間變為沒有內容者關閉.判準於 `LwPoints.vue` 之 `hasNode`,提示與彈窗相同:頂層節點全為註解(非同步元件之佔位除外)或空白文字者為沒有內容;空元素算有內容.插槽拋錯而未曾產生內容者亦為沒有內容;開啟期間拋錯者保留前次之內容.
  - 拖曳地圖途中移入者於拖曳結束後才開啟提示(同 Leaflet),由 `waits` 自行記錄:其間插槽撤掉或沒有內容者取消.
  - 開啟、切換、定位用 Leaflet 既有之方法.本套件把 `popupAnchor` 設為提示與彈窗之 `offset`,而 Leaflet 對圖標另加圖標自己之錨點,故圖標型之彈窗位移為 `popupAnchor` 之兩倍(預設值即依此調校),提示為一倍 `popupAnchor` 加 `tooltipAnchor`;圓點皆為一倍,固定為半徑之 1/1.5.遞補被移除之點者取遞補之點自己之位移.點擊時先通知 `pointSetsClick` 再開啟.
  - 內容更新後只重算位置(`_updatePosition`):`update` 會重新放入內容而使輸入框失去焦點,`setLatLng` 會移動地圖.
- 圓點之疊放次序:圓點全部連續且依清單次序時,整段移到最上只改首尾之鏈結(`raiseRun`),工作量與點數無關;已在最上者不動作.個別加入地圖或曾被單獨置頂、置底之圓點記於 `moved`,自地圖移除時即刪去(`onUnstack`),不在畫布上者置頂置底亦不記,故已移除之圓點與其資料不因此留存,亦不使其後之重排改為逐點處理(末端之圓點由使用端自行移除而仍在清單者,尋找末段時略過):皆在清單之末段者(只於最後新增),先把其前之一段移到最上,再逐一處理末段,工作量與新增之點數相當;其餘逐點處理一次.
- 1 萬圓點時於最後新增一點約 24 毫秒(原 72 毫秒,閒置時之中位數).平移結束後占用主執行緒 50～80 毫秒,成本為 Leaflet 重繪 1 萬圓點;`opt` 之深層監看於平移途中不執行,寫回後之走訪亦遠小於重繪,故不更動監看之方式.
- 用到 Leaflet 1.9 之內部:畫布之 `_order`(`{ layer, prev, next }`)、`_drawFirst`、`_drawLast`、`_requestRedraw`、`_bounds`;圖層之 `_tooltip`、`_popup`、`_openPopup`、`_setAriaDescribedByOnLayer`、`_moveTooltip`、`_movePopup`、`_tooltipHandlersAdded`、`_popupHandlersAdded`;提示與彈窗之 `_updatePosition`、`_prepareOpen`;地圖之 `_layers`、`_mapPane`.升版 Leaflet 時先執行 `test/unit-points.test.mjs`(PL7～PL10 逐一核對鏈結之順向與逆向),再執行 `test/e2e-opts.test.mjs`.
- `popupFeatureById` 先依序查各點集合之 `id` 對照表(查詢時才建立),沒有才查 `$refs`(折線、多邊形);`id` 重複者取第一個有效者,跨型別重複者以點為準(ON11).呼叫後彈窗為開啟者回傳其座標,沒有開啟(未顯示、沒有內容)者回傳 `null` 而不取上次之座標,沒有該點者為 `undefined`.
- 盤點指令:`Grep "l-marker|l-circle-marker|v-for=.*points" src`(判準:零命中).
- 測試:〔點〕PL1～PL28、PL32、PL34～PL37、PL43～PL45(PL23 為隨機改動與重新掛載之對照,PL24～PL26 為沿用,PL27 為圖標之比對,PL28 為顯隱與其他改動同輪之各種組合,PL43 為只於最後新增者之工作量,PL44 為個別加入、置頂、置底後之次序,PL45 為移除後不留於 `moved`);〔瀏覽器〕OT1～OT5、ON8、ON11.

### D4 途中同步呼叫使用端之函數

Leaflet 於加入、移除、移動、開關提示與彈窗之途中同步發出事件,使用端之處理函數可能於其時查詢或開啟他點、改資料、移除元件、解除綁定或拋錯.規則:

- 引發事件之前,各狀態(清單、對照表、是否顯示)須已為最後之結果:`update` 先以 `setPoints` 換好清單,再動地圖;新增先於移除,使移除時關閉彈窗之處理函數可開啟新增之點.處理函數依 `id` 開啟尚未輪到更新之點者,`openPopupById` 先更新該點,故回傳之座標為更新後者.
- 會引發事件之步驟一律以 `src/js/guardFire.mjs` 之 `guard` 執行:處理函數拋錯者先記下而使其餘步驟做完,最後才拋出第一個,故錯誤照常回報而圖層與清單不停在半途.處理函數內再呼叫公開方法者不拋出.圖層、提示與彈窗之 `fire` 於其類別以 `safeFire` 包裝,地圖之 `fire` 只於執行期間替換.
- 引發事件之後,先確認元件未移除(`cleared`)、提示與彈窗仍在,才繼續;最後以 `settle` 使內容與畫面一致.

| 站點 | 引發之事件或呼叫 | 處置 |
|---|---|---|
| `pointLayers.mjs` 之 `update` | 各圖層之加入、移除、移動,彈窗隨之關閉或平移地圖 | `guard`、`cleared`、`settle` |
| 同上 `clear` | 移除、關閉 | 同上 |
| 同上 `show`、`showWaits`、`hideTooltip` | 提示與彈窗之開關 | `guard`、`settle` |
| 同上 `getContent` 之 `onChange` | 內容變空而關閉 | `guard` |
| 同上 `handlers.click` | `pointSetsClick` | 由 Vue 之 `$emit` 接住;其後以 `isShown` 判定是否仍開啟 |
| `LwPoints.vue` 之 `createContent` | 插槽與其內元件之生命週期 | 由 Vue 接住;未曾產生內容者不開啟(D3) |
| `mapMover.mjs` 之 `apply`、`stop` | 移動、縮放、拖曳結束 | `guard`;移動途中地圖被移除者不拋錯,`WLeafletVue.vue` 之 `beforeDestroy` 另解除 vue2-leaflet 於 `moveend` 延後執行之工作 |
| `raisePaths.mjs` | 無(`bringToFront` 不發出事件) | 不需處置 |

- 盤點指令:`Grep "removeLayer|addLayer|setLatLng|\.remove\(|\.close|openPopup|openTooltip|setView|_stop\(|_clearHandlers" src/js`(判準:各站點皆於 `guard` 之步驟內,或由其內之步驟呼叫).
- 不在此列:使用者關閉彈窗(點空白處、點另一圖形、按 Esc、按關閉鈕)之步驟由 Leaflet 自己執行,處理函數拋錯或移除元件之結果同 Leaflet.
- 測試:〔點〕PL29～PL31、PL33、PL39～PL42;〔移動〕MM16.

### S1 `visible` 之預設

- 唯一出處為 `src/js/setOpts.mjs` 之 `visibleDef`:點、折線、多邊形、geojson 為 `true`,影像、等值線為 `false`;非布林視為未給.其鍵之順序即圖層面板各列之預設順序.
- 測試:〔單元〕US1;〔瀏覽器〕OS1.

### S2 只差 `visible` 時不重建

- 六型之監看皆經 `changeSets`:與上次處理之內容相同或只差 `visible` 者(`takeSets` 回傳 `null`),只同步顯隱(`syncSetsVisible`)而不重建圖層,等值線不重算.比對先於複製.
- 各型於第一次改變後 300 毫秒執行(`vo.runs`,lodash `throttle`),已排定者不因再次改變而重新計時,執行時讀當下之 `opt`:父層持續重繪而每次皆給新物件者,每次重新計時即永不更新.
- `opt` 之監看不含六型之鍵,集合只由各自之監看走訪一次.
- 使用端再次指定 `visible: true` 者即顯示,不論使用者是否曾於面板隱藏.
- 點集合於此之後另依 D3 逐點比對;「重建」於點集合指重新正規化,圖層物件沿用.
- 測試:〔點〕PL3;〔瀏覽器〕OS2、OS9.

### S3 顯隱之寫回

- 面板點選(`toggleItem`)與 `modifyItemsVisible` 共用 `setItemVisible`:只收布林(N4),同步面板列、`opt` 該筆(以 `$set`,使未宣告 `visible` 者之父層亦得知)、內部集合.
- 可寫回與否由 `isWritable` 判定:與讀取器同一判定之一般物件且 `visible` 可寫入(`canWrite`,V5).不可寫回者(不是物件、類別實例、凍結者)之顯隱存於內部(`vo.visibles`),以元素本身為鍵(不是物件者以索引),其前之組增減後仍屬該組;清單或元素已換者取新資料之預設.元素為弱參考(`WeakMap`),自清單移出者不因此留存,移出後又放回者沿用切換後之顯隱.存放處與鍵只由 `pickVisibles` 決定.
- 各組之顯隱只由 `getVisibles` 取得.盤點指令:`Grep "\.visible = |'visible'" src/components/WLeafletVue.vue`(判準:指派只在 `syncSetsVisible`、`setItemVisible`).
- 測試:〔單元〕US3;〔主元件〕UI3、UI7、UI8、UW6;〔瀏覽器〕OS3、OS11、OS12.

### S4 換掉資料之同一輪內操作

- 面板各列(`changeItems`)直接取自 `opt`,`toggleItem`、`modifyItemsVisible` 於操作前先更新各列,故同一輪內或延遲重建期間換掉、刪減、就地改資料者以新資料為準,不把舊資料之顯隱套到新資料.
- 面板之列、`opt` 之各組、內部集合三者以**組之物件本身**對應,不以索引:其前之組增減後,同一索引已是另一組.`setsOfItem` 記各列當時所指之組,`setsBuilt` 記內部集合重建時之各組,皆為清單之淺複本(使用端可就地增減);查找由 `getItemPos` 與 `findSet` 執行.
- 該組已不在而同一位置為新資料之組者(整份換掉),對應至該位置;同一位置為原已列於他列之組、或位置已超出者不動作.同一物件重複列出、不是物件之元素,以索引對應.
- 盤點指令:`Grep "updatePath" src/components`(判準:只用於組成各列之鍵與以 `getItemPos` 之結果查列,不得拆解出索引).
- 每次操作只讀各組之鍵,工作量與組數成正比,不讀其內之點.
- 底圖之同一規則見底圖分冊 B14.
- 測試:〔單元〕UD7;〔主元件〕UI1～UI6;〔瀏覽器〕OS4、OS5、OP9.

### S5 點擊函數

- 五型之 `*SetsClick` 於點擊當下自 `opt` 讀取,不存入集合與點.影像不提供點擊.
- 盤點指令:`Grep "SetsClick|funSetsClick|}Click" src/components/WLeafletVue.vue`(判準:動態組成鍵名只有一處,於 `callSetsClick` 內;其餘為 `callSetsClick` 之定義與呼叫,及 JSDoc;`funSetsClick` 零命中).
- 測試:〔瀏覽器〕OS6.

### S6 滑入樣式

- 折線、多邊形、等值線以 `mouseenter`、`mouseleave` 對圖層 `setStyle`;移入中改樣式者移出後為新樣式.
- geojson(`LwGeoJson.vue`)之 `optionsStyle` 須為固定之函數,依滑鼠是否在內回傳樣式:每次重繪皆給新函數時,vue2-leaflet 會重新套用樣式,滑鼠移動即重繪而使滑入樣式閃爍.
- 測試:〔瀏覽器〕OS7、ON4.

## 面板

### P1 逐鍵讀取

- 七個面板皆由 `readPanel` 讀取,唯一出處為 `panelOpts.mjs`.`show`、`stopWheel`、`withPanel` 只收布林;`position` 只收四個角落;`title`、`lng`、`lat`、`zoom` 為字串(可為空字串);`iconSrc*` 為網址(N5);`useItems` 為陣列,元素只收 `lng`、`lat`、`zoom`(`panelOpts.mjs` 之 `labelItems`),其餘略過,順序與重複照所給(同 w-maplibregl-vue).
- `stopWheel` 只有底圖、圖層、圖例三個面板讀取.各面板所讀取之鍵須與 JSDoc、README 之 API 表所列者相同,由 UP4 逐面板比對.
- 測試:〔單元〕UP1～UP4;〔瀏覽器〕OP1～OP3.

### P2 清單各列之識別

- 規則:名稱可重複,不得以名稱辨識.圖層面板(`Checkboxs.vue`)送出點選時所見之該筆 `item`(`toggle`),以其所指之組對應(S4):各列依 `order` 排序,同一輪內排序改變時,畫面序號所指者已不同.底圖面板(`Radios.vue`)送出索引(`select`):底圖清單不排序,索引即為其識別(底圖分冊 B14).由使用端改變清單.
- 單選有多筆為真時選最後一筆(疊於最上層者),不改寫 `opt`.
- 點選後須自行同步各框之 `checked`:瀏覽器已自行切換,而結果與點選前相同者 Vue 不會更新該框.
- 測試:〔主元件〕UT3;〔瀏覽器〕OP4、OP5、OP7、OS4.

### P3 帶 `v-if` 之控制項以固定之元素包住

- 規則:`l-map` 內帶 `v-if` 之 `l-control`、`l-control-scale`、`l-control-zoom` 各以一個固定存在、不帶 `v-if` 之 `<div style="display:none;">` 包住,`l-map` 之無鍵子節點數量與順序因而固定.
- 理由:控制項掛載後其元素即移至地圖角落,已不在原父層.直接為 `l-map` 之子節點時,同一輪內控制項與底圖同時增減,Vue 會以已移走之元素為插入位置而拋 `NotFoundError`,面板與底圖停在半套狀態.
- 站點全集:`WLeafletVue.vue` 七處(四向箭頭、比例尺、縮放按鈕、底圖、圖層、座標、圖例);來源標示不帶 `v-if`,不包.
- 測試:〔瀏覽器〕OP6、OB2.

### P4 座標面板之更新不得重繪整個元件

- 滑鼠座標存於 `showLoc`,由 `setLoc` 就地改值,只由子元件 `src/components/TextLoc.vue` 讀取.模板或計算屬性直接讀 `showLoc.lng`、`showLoc.lat`,或以新物件取代 `showLoc`,皆使每次滑鼠移動重繪整個元件.點由各點之 Vue 元件繪製時(D3 之前),1 萬點移動 20 次占用主執行緒約 23 秒.
- 推廣:隨滑鼠移動、拖曳、動畫而連續改變之值,皆須由只含該值之子元件讀取.
- 測試:〔瀏覽器〕OL1(元件重繪次數為 0,並以改面板標題為對照).

### 其他

- 折線、多邊形、geojson、等值線之 `ref` 為 `feature:` 加 `id`,`popupFeatureById` 直接以鍵取 `$refs`(點見 D3):`id` 可含小數點與中括號,亦不致與元件內部之 `ref`(如 `lmap`)同名而使元件取不到地圖.測試:〔瀏覽器〕ON8、ON11.
- `preferCanvas: true` 不得更改:圖徵數量多時較快.

## 已知限制

- 圖標型之點各為一個圖片元素,其建立與移動之時間由瀏覽器決定,點數多時以圓點為宜.
- 點之 tooltip 位移取 `popupAnchor`,圖標型另加 `tooltipAnchor`;計算方式沿用.
- geojson 之各層大量引用同一物件者(如 30 層各引用兩次),檢查雖快,而比對內容是否相同與 Leaflet 之繪製仍逐一走訪,層數多時頁面停止回應.一般之 GeoJSON 檔案由 JSON 解析而來,不會有共用之物件.
- `opt` 內之鍵為會拋錯之存取器者,於複製資料時即拋錯,不在逐鍵讀取之保護範圍.
