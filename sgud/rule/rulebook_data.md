# 規則帳本:視野、設定值、資料集合、面板

由 `rulebook.md` 分出.測試檔簡稱:〔單元〕`test/unit-opts.test.mjs`、〔移動〕`test/unit-mapMover.test.mjs`、〔瀏覽器〕`test/e2e-opts.test.mjs`.底圖清單見 `rulebook_basemap.md`,層級範圍見 `rulebook.md`.

## 共同判準

- **逐鍵讀取**:各鍵未給、`null`、無效值皆取預設,不拋錯、不警告(例外見 N3 與底圖之 `url`,底圖分冊 B13);讀取器為 wsemi 之 `getOptReader`(`rd.num`、`rd.int`、`rd.enum`、`rd`),只讀自有屬性,類別實例視為未給.
- **不得原樣帶過**:六型集合與點以 `{ ...set, ...正規化結果 }` 組成,凡元件自己會用到之鍵皆須列於正規化結果,不得由 `...set` 帶入;新增鍵時依 N1 逐鍵決定範圍與預設.原樣帶過者只供事件與 slot 取用(使用端自訂之鍵、原始之 `latLng`、`latLngs`、`geojson`、`image`).
- **數字**:數字字串有效;`NaN`、`±Infinity`、`'Infinity'`、`'0x10'`、`'12abc'`、空字串、布林、陣列、物件無效.不得以 `Number(v)`、`parseFloat`、`isnum`、`cdbl`、lodash `isNumber` 直接判定.
- **資料**(座標、影像、geojson、等值線之點)無效者只略過該筆而保留其索引與面板列,`console.warn` 一則,格式 `[w-leaflet-vue] invalid <型>[<索引>].<鍵>: must be …, this set is skipped`,不含輸入值.同一筆同一鍵之同一訊息不重複(`warnBad`),變為有效後又無效者再警告.未給資料者不警告.
- **不改寫**使用端所給之 `opt`,例外只有 `center`、`zoom`(V5)與各集合之 `visible`(S3).
- 同一鍵只在一處判定:座標 `src/js/latLng.mjs`、geojson `geojsonCheck.mjs`、集合與點 `setOpts.mjs`、圖標 `iconOpts.mjs`、面板 `panelOpts.mjs`、層級 `normalizeZoom.mjs`.皆為內部模組,註解不用 JSDoc 形式.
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
- 測試:〔瀏覽器〕OV4.

### V4 地圖之移動只由一處發出

- 規則:元件對地圖之平移與縮放皆由 `src/js/mapMover.mjs` 發出(`changeOpt` 與 `panTo` 呼叫其 `go`).`l-map` 之 `:center`、`:zoom` 綁 `viewInit`,只供建圖,其後不變:`l-map` 監看兩者而各自移動地圖,與另一次移動互相中斷,會停在半路.
- 未到位前之各次移動合併為一個目標,只改其中一項者另一項沿用未到位之目標;使用者以拖曳等操作中斷者放棄目標,其後以地圖現況為準.縮放動畫開始前與進行中、雙指縮放與拖曳途中收到者,待其結束後補做.移動途中元件尺寸改變者重新移動至目標.
- 是否忙碌以動畫與手勢之狀態判定,不以層級是否為整數判定:使用端自行 `flyTo` 而被打斷者停在非整數層級,其後不會再有事件,以層級判定即永遠等待.層級是否已到位以地圖實際採用者(`_limitZoom`)比較:使用端可能改過地圖之層級上下限.
- `opt` 與上次取得或寫回之值相同者不移動;目標與地圖現況相同(同層級而中心相差不足 1 像素)者亦不移動.
- 盤點指令:`Grep "setView|panTo\(|setZoom|flyTo|fitBounds|panBy" src/components src/js`(判準:對 Leaflet 地圖之呼叫只有 `mapMover.mjs` 之 `map.setView` 一處;`WLeafletVue.vue` 之 `panTo` 為公開方法).
- 測試:〔移動〕MM1～MM10、MM12～MM15;〔瀏覽器〕OV5～OV8、OV10～OV13.

### V5 寫回 `opt.center`、`opt.zoom`

- 平移、縮放動畫、雙指縮放(Z4)與拖曳途中不寫回,到位後才寫回,故 `opt` 不出現中途值.寫回集中於 `writeOpt`,`opt` 未給或為 `null` 時不拋錯.
- 盤點指令:`Grep "writeOpt\(|vo\.opt\[|vo\.opt\.\w+ = " src/components/WLeafletVue.vue`(判準:`updateZoom`、`updateCenter` 各一處呼叫,其前皆有 `isMoving` 之檢查,`updateZoom` 另有整數層級之檢查;指派只在 `writeOpt` 內).
- 測試:〔瀏覽器〕OV5、OV6、OV9、OV11、OV12;底圖分冊之 BM17、BM17b.

### V6 銷毀

- 規則:元件銷毀時停止地圖之平移、飛行與縮放動畫、拖曳與雙指手勢、拖曳慣性、滾輪與尺寸改變之計時器(`mapMover` 之 `stop`),並取消已排定之重建(`vo.runs`).其後不得有未接住之例外、警告或事件.
- 理由:Leaflet 之 `remove` 不取消縮放動畫等計時器,其到時存取已移除之窗格而拋錯.
- 作法:於 `beforeDestroy` 內執行,父元件之 `beforeDestroy` 早於子元件(含地圖)之移除.新增延遲工作者須同時加入取消.
- 測試:〔移動〕MM11;〔瀏覽器〕OV14(10 種途中卸載)、OS10;底圖分冊 B15.

## 數值與樣式

### N1 各鍵之範圍與預設

| 鍵 | 範圍 | 預設(無效時) | 測試 |
|---|---|---|---|
| 折線、多邊形、geojson 之 `lineWidth` | 大於等於 0 | 3 | UN1、ON1 |
| 同上之 `lineColor`、`fillColor` | 非空字串 | 藍色,見 JSDoc | UN1 |
| 同上之 `lineColorHover`、`lineWidthHover`、`fillColorHover` | 同未滑入者 | 同未滑入之值 | UN1、OS7 |
| 點集合之 `lineWidth`、`size` | 大於等於 0(0 照用) | 1、10 | UN3、ON1 |
| 點之 `lineWidth`、`size` | 大於 0 | 集合之值(0 亦沿用集合) | UN4、ON1 |
| 點之 `type`、`lineColor`、`fillColor` | `'icon'`、`'circle'`;非空字串 | 集合之值 | UN4、ON2 |
| 等值線之 `lineWidth`、`lineWidthHover` | 大於等於 0 | 1、3 | UN2、ON4 |
| 等值線之 `fillOpacity`、`fillOpacityHover` | 0～1 | 0.2、0.5 | UN2、ON4 |
| 等值線之 `lineColor`、`lineColorHover` | 非空字串 | `''`,由各階之顏色決定 | UN2、ON4 |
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
| `getColor` | 不是非空字串者取由 `gradient` 所得之顏色 | 同左,警告一次 |
| `funLatLng`(`panTo`) | 拋錯(V2) | 拋出至呼叫端,地圖不移動 |
| `modifyItemsVisible` 之函數 | 轉為布林 | 拋出至呼叫端 |
| 五型 `*SetsClick` | 不使用回傳值 | 由 Vue 記錄於主控台,不影響地圖 |

- 判準:於繪製途中由元件呼叫者不得拋出,否則整個元件停止繪製;由使用端呼叫之方法內者照常拋出.
- 測試:〔瀏覽器〕ON12、OV2、OS3、OS6.

## 資料集合

### D1 一筆無效只略過該筆

| 資料 | 有效 | 未給(不畫、不警告) | 無效之處置 | 測試 |
|---|---|---|---|---|
| 點之 `latLng` | V2 | `undefined`、`null`、`[]` | 略過該點,`id` 與其餘點之索引不變;每組合計一則,列出點數 | UN4、OD1 |
| 折線、多邊形之 `latLngs` | 各層任一頂點皆符合 V2 | 非陣列、沒有頂點 | 略過該組 | UV2、UD2、OD2 |
| 影像之 `image` | `url` 非空字串,四至皆有限數,緯度 -90～90 | 無(未給亦警告) | 略過該張 | UD1、OD3 |
| geojson | 交 Leaflet 解析不拋錯,且各位置之前兩值為有限數,第三個以後之值為 `undefined`、`null`、數字或字串 | `undefined`、`null`、`{}` | 略過該組 | UD3、OD4 |
| 等值線之 `points` | w-gis `calcContours` 可算出;夾雜之無效點由其剔除 | 非陣列、`[]` | 無色帶、圖例無色階 | OD5 |

- geojson 之 `FeatureCollection` 與 `GeometryCollection` 至多巢狀 100 層;循環引用以祖先是否含自己判定而為無效,同一物件重複引用者有效.

- 折線與多邊形之層級以第一個非空之陣列子元素判定,不以首值是否為數字判定:後者於首頂點無效時會當成多一層.
- 元素(含點)不是物件者視為 `{}` 而保留其列;`points` 內之 `[緯度,經度]` 陣列照收.
- 繪製用之座標另存(`useLatLng`、`useLatLngs`、`useGeojson`、`bounds`),交給事件與 slot 之物件仍為使用端所給之原值.
- 測試另有:〔瀏覽器〕OD6.

### D2 圖形之疊放次序與滑鼠事件

- 折線、多邊形、geojson(`Point`、`MultiPoint` 除外,二者為圖標)、等值線、圓點皆畫於 `overlayPane` 之同一個畫布.`l-circle-marker` 須明給 `pane="overlayPane"`:其預設之 `markerPane` 會另建一個鋪滿地圖之畫布,其下之圖形收不到滑鼠事件,且蓋住地圖上緣 100 px 內之圖標.
- 由下而上恆為等值線、geojson、多邊形、折線、圓點,同型依清單之次序;圖標在 `markerPane` 而在全部圖形之上.畫布以加入之先後為疊放次序,故任一圖形加入地圖(`layeradd`)後,於同一輪更新完成時由 `watchOrder` 以 `src/js/raisePaths.mjs` 依次序重排一次;畫布於其後之重繪才畫出.影像各為圖元素,恆在畫布之下(`leaflet.css` 之 `z-index`),彼此同樣以加入之先後為次序,另行重排:只顯示影像者不得重排圖形(會重畫整個畫布,並撤銷使用端自行置頂之圖形).
- 同一組之點須由插槽取其次序(`$slots.default`):圖層群組依建立之先後列舉,執行期才變為有效或改為圓點者會列於最後.
- 圖形之改變使畫布排定重繪後,同一輪內又平移、再移除地圖者,Leaflet 不取消該重繪而於其時拋錯:由 `mapMover.mjs` 之 `stop` 使其不動作.
- 各型之圖層群組以 `group:<型>:<序號>` 為 `ref`.新增一種圖形之型別者,模板之位置與 `watchOrder` 之型別清單須一致.
- 測試:〔瀏覽器〕OZ1～OZ6、OS6.

### S1 `visible` 之預設

- 唯一出處為 `src/js/setOpts.mjs` 之 `visibleDef`:點、折線、多邊形、geojson 為 `true`,影像、等值線為 `false`;非布林視為未給.其鍵之順序即圖層面板各列之預設順序.
- 測試:〔單元〕US1;〔瀏覽器〕OS1.

### S2 只差 `visible` 時不重建

- 六型之監看皆經 `changeSets`:與上次處理之內容相同或只差 `visible` 者(`takeSets` 回傳 `null`),只同步顯隱(`syncSetsVisible`)而不重建圖層,等值線不重算.比對先於複製.
- 各型於第一次改變後 300 毫秒執行(`vo.runs`,lodash `throttle`),已排定者不因再次改變而重新計時,執行時讀當下之 `opt`:父層持續重繪而每次皆給新物件者,每次重新計時即永不更新.
- `opt` 之監看不含六型之鍵,集合只由各自之監看走訪一次.
- 使用端再次指定 `visible: true` 者即顯示,不論使用者是否曾於面板隱藏.
- 測試:〔瀏覽器〕OS2、OS9.

### S3 顯隱之寫回

- 面板點選(`toggleItem`)與 `modifyItemsVisible` 共用 `setItemVisible`:先轉為布林,同步面板列、`opt` 該筆(以 `$set`,使未宣告 `visible` 者之父層亦得知)、內部集合.
- 可寫回與否由 `isWritable` 判定:與讀取器同一判定之一般物件且 `visible` 可改寫.不可寫回者(不是物件、類別實例、凍結者)之顯隱存於內部(`vo.visibles`),只於同一份清單之同一元素沿用,清單或元素已換者取新資料之預設.
- 各組之顯隱只由 `getVisibles` 取得.盤點指令:`Grep "\.visible = |'visible'" src/components/WLeafletVue.vue`(判準:指派只在 `syncSetsVisible`、`setItemVisible`).
- 測試:〔單元〕US3;〔瀏覽器〕OS3、OS11、OS12.

### S4 換掉資料之同一輪內操作

- 面板各列(`changeItems`)直接取自 `opt`,`toggleItem`、`modifyItemsVisible` 於操作前先更新各列,故同一輪內或延遲重建期間換掉、刪減、就地改資料者以新資料為準,不把舊資料之顯隱套到新資料.以型別與索引對應,新資料已無該組者不動作.
- 每次操作只讀各組之鍵,工作量與組數成正比,不讀其內之點.
- 底圖之同一規則見底圖分冊 B14.
- 測試:〔瀏覽器〕OS4、OS5.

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

- 七個面板皆由 `readPanel` 讀取,唯一出處為 `panelOpts.mjs`.`show`、`stopWheel`、`withPanel` 只收布林;`position` 只收四個角落;`title`、`lng`、`lat`、`zoom` 為字串(可為空字串);`iconSrc*` 為非空字串;`useItems` 為陣列.
- 測試:〔單元〕UP1～UP3;〔瀏覽器〕OP1～OP3.

### P2 清單各列之識別

- 規則:名稱可重複,不得以名稱辨識.圖層面板(`Checkboxs.vue`)送出點選時所見之該筆 `item`(`toggle`),以其型別與索引(`updatePath`)對應:各列依 `order` 排序,同一輪內排序改變時,畫面序號所指者已不同.底圖面板(`Radios.vue`)送出索引(`select`):底圖清單不排序,索引即為其識別(底圖分冊 B14).由使用端改變清單.
- 單選有多筆為真時選最後一筆(疊於最上層者),不改寫 `opt`.
- 點選後須自行同步各框之 `checked`:瀏覽器已自行切換,而結果與點選前相同者 Vue 不會更新該框.
- 測試:〔瀏覽器〕OP4、OP5、OP7、OS4.

### P3 帶 `v-if` 之控制項以固定之元素包住

- 規則:`l-map` 內帶 `v-if` 之 `l-control`、`l-control-scale`、`l-control-zoom` 各以一個固定存在、不帶 `v-if` 之 `<div style="display:none;">` 包住,`l-map` 之無鍵子節點數量與順序因而固定.
- 理由:控制項掛載後其元素即移至地圖角落,已不在原父層.直接為 `l-map` 之子節點時,同一輪內控制項與底圖同時增減,Vue 會以已移走之元素為插入位置而拋 `NotFoundError`,面板與底圖停在半套狀態.
- 站點全集:`WLeafletVue.vue` 七處(四向箭頭、比例尺、縮放按鈕、底圖、圖層、座標、圖例);來源標示不帶 `v-if`,不包.
- 測試:〔瀏覽器〕OP6、OB2.

### P4 座標面板之更新不得重繪整個元件

- 滑鼠座標存於 `showLoc`,由 `setLoc` 就地改值,只由子元件 `src/components/TextLoc.vue` 讀取.模板或計算屬性直接讀 `showLoc.lng`、`showLoc.lat`,或以新物件取代 `showLoc`,皆使每次滑鼠移動重繪整個元件連同全部之點:1 萬點時移動 20 次占用主執行緒約 23 秒.
- 推廣:隨滑鼠移動、拖曳、動畫而連續改變之值,皆須由只含該值之子元件讀取.
- 測試:〔瀏覽器〕OL1(元件重繪次數為 0,並以改面板標題為對照).

### 其他

- 圖徵之 `ref` 為 `feature:` 加 `id`,`popupFeatureById` 直接以鍵取 `$refs`:`id` 可含小數點與中括號,亦不致與元件內部之 `ref`(如 `lmap`)同名而使元件取不到地圖.測試:〔瀏覽器〕ON8、ON11.
- `preferCanvas: true` 不得更改:圖徵數量多時較快.

## 已知限制

- 單一點集合之點數有上限:實測 40,000 點可畫,45,000 點時 Vue 於整理子節點時拋 `RangeError: Maximum call stack size exceeded`,元件停在前一畫面.每點於模板內為圖標與圓點兩個 `v-if` 節點,皆計入其上限.
- 點之 tooltip 位移取 `popupAnchor`(`TooltipPoint.vue`),圖標型另加 `tooltipAnchor`;計算方式沿用.
- `opt` 內之鍵為會拋錯之存取器者,於複製資料時即拋錯,不在逐鍵讀取之保護範圍.
