# w-leaflet-vue
A wrapper for vue2-leaflet.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![language](https://img.shields.io/badge/vue-2.x-brightgreen.svg)](https://github.com/vuejs/vue) 
[![npm version](http://img.shields.io/npm/v/w-leaflet-vue.svg?style=flat)](https://npmjs.org/package/w-leaflet-vue) 
[![license](https://img.shields.io/npm/l/w-leaflet-vue.svg?style=flat)](https://npmjs.org/package/w-leaflet-vue) 
[![npm download](https://img.shields.io/npm/dt/w-leaflet-vue.svg)](https://npmjs.org/package/w-leaflet-vue) 
[![npm download](https://img.shields.io/npm/dm/w-leaflet-vue.svg)](https://npmjs.org/package/w-leaflet-vue) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-leaflet-vue.svg)](https://www.jsdelivr.com/package/npm/w-leaflet-vue)

## 定位

以 Leaflet 顯示底圖與點線面等圖層之 Vue 2 地圖元件

## 何時用 / 不適用

- 適用:以單一 `opt` 顯示底圖切換、點線面、GeoJSON、影像與等值線圖層,含等值線圖例、指北針、比例尺、縮放與圖層顯隱面板
- 適用:需要點擊、懸浮提示與彈窗的 2D 互動地圖
- 適用:以 OpenFreeMap 等 MapLibre 樣式檔(向量圖磚)作為底圖
- 不適用:要自訂或查詢向量圖徵、3D 地形、三維模型或地球投影者,請用 w-maplibregl-vue
- 不適用:同頁需要許多張向量底圖者;瀏覽器整頁約只允許 16 個 WebGL 內容同時存在(含頁面上其他元件所用者),請改用圖磚型底圖
- 不適用:座標轉換、內插、多邊形運算等地理計算請用 w-gis

## API 一覽

<!-- wpt:api:start files=components/WLeafletVue.vue -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WLeafletVue | [opt], [opt.center], [opt.zoom], [opt.panelBackgroundColor], [opt.panelBaseMaps.show], [opt.panelBaseMaps.baseMaps], [opt.panelBaseMaps.baseMaps[i].name], opt.panelBaseMaps.baseMaps[i].url, [opt.panelBaseMaps.baseMaps[i].type], [opt.panelBaseMaps.baseMaps[i].layers], [opt.panelBaseMaps.baseMaps[i].visible], [opt.panelBaseMaps.baseMaps[i].opacity], [opt.panelBaseMaps.baseMaps[i].colorShade], [opt.panelBaseMaps.baseMaps[i].maxzoom], [opt.panelBaseMaps.baseMaps[i].attribution], [opt.panelBaseMaps.position], [opt.panelBaseMaps.width], [opt.panelBaseMaps.maxWidth], [opt.panelBaseMaps.height], [opt.panelBaseMaps.maxHeight], [opt.panelBaseMaps.stopWheel], [opt.panelLabels.show], [opt.panelLabels.position], [opt.panelLabels.title], [opt.panelLabels.lng], [opt.panelLabels.lat], [opt.panelLabels.zoom], [opt.panelLabels.useItems], [opt.panelLabels.width], [opt.panelLabels.maxWidth], [opt.panelLabels.height], [opt.panelLabels.maxHeight], [opt.panelCompassRose.show], [opt.panelCompassRose.position], [opt.panelCompassRose.size], [opt.panelCompassRose.withPanel], [opt.panelCompassRose.iconSrcLight], [opt.panelCompassRose.iconSrcDark], [opt.panelCompassRose.iconSrc], [opt.panelZoom.show], [opt.panelZoom.position], [opt.panelScale.show], [opt.panelScale.position], [opt.panelItems.show], [opt.panelItems.position], [opt.panelItems.width], [opt.panelItems.maxWidth], [opt.panelItems.height], [opt.panelItems.maxHeight], [opt.panelItems.stopWheel], [opt.panelLegends.show], [opt.panelLegends.position], [opt.panelLegends.width], [opt.panelLegends.maxWidth], [opt.panelLegends.height], [opt.panelLegends.maxHeight], [opt.panelLegends.stopWheel], [opt.pointSets], [opt.pointSets[i].title], [opt.pointSets[i].msg], [opt.pointSets[i].order], [opt.pointSets[i].type], [opt.pointSets[i].lineColor], [opt.pointSets[i].lineWidth], [opt.pointSets[i].fillColor], [opt.pointSets[i].size], [opt.pointSets[i].iconSrc], [opt.pointSets[i].iconSize], [opt.pointSets[i].iconAnchor], [opt.pointSets[i].popupAnchor], [opt.pointSets[i].tooltipAnchor], [opt.pointSets[i].visible], [opt.pointSets[i].points], [opt.pointSets[i].points[j].title], [opt.pointSets[i].points[j].msg], [opt.pointSets[i].points[j].type], [opt.pointSets[i].points[j].lineColor], [opt.pointSets[i].points[j].lineWidth], [opt.pointSets[i].points[j].fillColor], [opt.pointSets[i].points[j].size], [opt.pointSets[i].points[j].id], [opt.pointSets[i].points[j].zIndexOffset], [opt.pointSets[i].points[j].latLng], [opt.pointSets[i].points[j].iconSrc], [opt.pointSets[i].points[j].iconSize], [opt.pointSets[i].points[j].iconAnchor], [opt.pointSets[i].points[j].popupAnchor], [opt.pointSets[i].points[j].tooltipAnchor], [opt.pointSetsClick], [opt.polylineSets], [opt.polylineSets[i].title], [opt.polylineSets[i].msg], [opt.polylineSets[i].order], [opt.polylineSets[i].lineColor], [opt.polylineSets[i].lineColorHover], [opt.polylineSets[i].lineWidth], [opt.polylineSets[i].lineWidthHover], [opt.polylineSets[i].latLngs], [opt.polylineSetsClick], [opt.polylineSets[i].visible], [opt.polygonSets], [opt.polygonSets[i].title], [opt.polygonSets[i].msg], [opt.polygonSets[i].order], [opt.polygonSets[i].lineColor], [opt.polygonSets[i].lineColorHover], [opt.polygonSets[i].lineWidth], [opt.polygonSets[i].lineWidthHover], [opt.polygonSets[i].fillColor], [opt.polygonSets[i].fillColorHover], [opt.polygonSets[i].latLngs], [opt.polygonSetsClick], [opt.polygonSets[i].visible], [opt.geojsonSets], [opt.geojsonSets[i].title], [opt.geojsonSets[i].msg], [opt.geojsonSets[i].order], [opt.geojsonSets[i].lineColor], [opt.geojsonSets[i].lineColorHover], [opt.geojsonSets[i].lineWidth], [opt.geojsonSets[i].lineWidthHover], [opt.geojsonSets[i].fillColor], [opt.geojsonSets[i].fillColorHover], [opt.geojsonSets[i].geojson], [opt.geojsonSetsClick], [opt.geojsonSets[i].visible], [opt.contourSets], [opt.contourSets[i].title], [opt.contourSets[i].msg], [opt.contourSets[i].order], [opt.contourSets[i].gradient], [opt.contourSets[i].getColor], [opt.contourSets[i].lineColor], [opt.contourSets[i].lineColorHover], [opt.contourSets[i].lineWidth], [opt.contourSets[i].lineWidthHover], [opt.contourSets[i].fillOpacity], [opt.contourSets[i].fillOpacityHover], [opt.contourSets[i].changeStyleWhenHover], [opt.contourSets[i].legendNumDig], [opt.contourSets[i].legendTextFormater], [opt.contourSets[i].legendTextExtra], [opt.contourSets[i].legendMsg], [opt.contourSets[i].polygonClipOuter], [opt.contourSets[i].polygonsClipInner], [opt.contourSets[i].polygonsContainInner], [opt.contourSets[i].thresholds], [opt.contourSets[i].points], [opt.contourSetsClick], [opt.contourSets[i].visible], [opt.imageSets], [opt.imageSets[i].title], [opt.imageSets[i].msg], [opt.imageSets[i].order], [opt.imageSets[i].image], [opt.imageSets[i].visible] | 事件:attrib-height |

<!-- wpt:api:end -->

## Example
To view some examples for more understanding, visit examples:

> **all examples:** [web](https://yuda-lyu.github.io/w-leaflet-vue/examples/app.html) [[source code](https://github.com/yuda-lyu/w-leaflet-vue/blob/master/docs/examples/app.html)]

## Installation

### Using npm(ES6 module):
```alias
npm i w-leaflet-vue
```

### In a browser(UMD module):

Add script for vue.
```alias
<script src="https://cdn.jsdelivr.net/npm/vue@2.x/dist/vue.min.js"></script>
```

Add script for w-leaflet-vue.
```alias
<script src="https://yuda-lyu.github.io/w-leaflet-vue/dist/w-leaflet-vue.umd.js"></script>
```

## 用法

以 `opt.pointSets` 畫點圖層(取自 `src/AppPNTPointSets.vue`,只留一組;底圖須能連網):

```vue
<template>
    <w-leaflet-vue style="width:800px; height:500px;" :opt="opt"></w-leaflet-vue>
</template>

<script>
import WLeafletVue from 'w-leaflet-vue'

export default {
    components: { WLeafletVue },
    data: function() {
        return {
            opt: {
                pointSets: [
                    {
                        title: 'pointSet A',
                        msg: 'msg from pointSet A',
                        points: [
                            { title: 'point A-1', msg: 'msg from data A-1', latLng: [24.20, 121.27] },
                            { title: 'point A-2', msg: 'msg from data A-2', latLng: [23.90, 120.97] },
                        ],
                        visible: true,
                    },
                ],
            },
        }
    },
}
</script>
```

自給底圖清單(`opt.panelBaseMaps.baseMaps`),向量型與圖磚型可並列,使用者由面板切換:

```js
let opt = {
    panelBaseMaps: {
        baseMaps: [
            {
                name: 'OpenStreetMap',
                url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                maxzoom: 19, //服務之最大層級, 地圖層級超過時放大該層級之圖磚
                attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap contributors</a>', //來源標示, 顯示於左下角
                colorShade: 'light',
                opacity: 1,
                visible: true,
            },
            {
                name: 'OpenFreeMap(深色)',
                type: 'style', //向量底圖, url為MapLibre樣式檔, 來源標示由服務提供
                url: 'https://tiles.openfreemap.org/styles/dark',
                colorShade: 'dark',
                opacity: 1,
                visible: false,
            },
        ],
    },
}
```

- 需要金鑰或權杖之底圖服務,由使用端自行申請並寫入自給之 `url`,本套件不內建.
- 不用底圖者給空陣列(`baseMaps: []`):不顯示底圖面板,也不請求任何底圖資源.未給 `baseMaps` 時沿用現行清單,首次為內建清單.
- 向量底圖無法顯示時(不支援 WebGL2、樣式檔無法取得等),主控台有一則以 `[w-leaflet-vue]` 開頭之警告,資料圖層與面板照常可用;暫時性之失敗(含單次下載滿 30 秒未完成)會自行再試,尚未顯示成功者亦可再點選該底圖立即重試.已顯示之底圖其後圖磚下載失敗時不警告:向量底圖於移動地圖時即以上一層級之圖磚補上(較粗),該處移出視野再移回或改變縮放層級後恢復原解析度;圖磚與 WMS 底圖則須移出視野再移回,或改變縮放層級;服務之失敗回應可被瀏覽器快取者,移回或切走再切回時仍讀到同一份,須待快取到期或改變縮放層級.
- 使用者縮放、平移後,層級與中心會寫回 `opt.zoom`、`opt.center`;拖曳與觸控雙指縮放途中不寫回,放開而地圖停止後才寫回.`opt` 不可寫入者(如以 `Object.freeze` 凍結,含使用中才凍結者)不寫回亦不拋錯,地圖停在使用者移至之處,其後給予與上次不同之層級或中心時才移動.
- 使用者於面板改選之底圖不寫回 `opt`.其後改變其他設定、父層重繪而清單內容不變者,保留其改選;清單內容有變者,以所給之 `visible` 為準.要回到清單所給之底圖,於父層之 `data` 指派新的陣列(`opt.panelBaseMaps.baseMaps = [...list]`),內容相同亦可;清單於模板或 `computed` 內產生者、凍結者,須改變其內容.
- `attribution` 可用 HTML,顯示前會去除腳本等不安全內容,外觀設定仍保留;內容須由使用端自行確認來源.
- 高度 300 px 上下之矮小地圖,左下角之縮放鈕可能蓋住左上角面板下緣之資料圖層勾選框;可縮小底圖面板(`opt.panelBaseMaps.maxHeight`)或移動縮放鈕(`opt.panelZoom.position`).
- 列印與擷圖含向量底圖,須等底圖載入完成.

### 設定值與資料之檢查

- 各鍵未給、給 `null` 或給無效值時取預設,不拋錯;數字鍵可給數字字串,`NaN`、`Infinity`、`'0x10'` 等無效.`opt.zoom` 為大於 18 之整數者取 18,非正整數取預設 7.各鍵之範圍與預設見 [docs](https://yuda-lyu.github.io/w-leaflet-vue/module-WLeafletVue.html).
- 座標為 `[緯度, 經度]` 陣列,緯度須介於 -90 至 90.某一點、某一組或某張影像之資料無效時,只有它不顯示,面板列仍保留,主控台有一則以 `[w-leaflet-vue]` 開頭之警告,其他資料照常;改為有效後即顯示.
- 底圖缺有效之 `url` 者同此:保留於面板而不顯示,並警告,其他底圖照常.
- 網址(底圖與影像之 `url`、各圖標來源)去除頭尾空白後使用,只有空白者視為無效.顏色只有空白者取預設,其他文字原樣採用,不檢查是否為有效之顏色.
- GeoJSON 集合之樣式由該組之 `lineColor`、`lineWidth`、`fillColor` 給,滑鼠移入時為 `lineColorHover`、`lineWidthHover`、`fillColorHover`,套用於該組之全部圖徵;資料內各圖徵 `properties` 所帶之樣式不採用,各圖徵要用不同樣式者分為多組.
- 標題皆以文字顯示.等值線之 `legendMsg` 與 `legendTextFormater`、`legendTextExtra` 之回傳以 HTML 顯示,可用標記排版;內容含外來文字(使用者輸入、外部資料)者,須先跳脫再給.
- 等值線之 `gradient`、`getColor`、`thresholds`、`polygonClipOuter`、`polygonsClipInner`、`polygonsContainInner` 無效時取預設而照畫,並警告.使用端之 `getColor`、`legendTextFormater`、`legendTextExtra` 拋錯或回傳無效值時,該處取預設之顏色或文字,拋錯者另有警告.
- 未給 `visible` 時,點、折線、多邊形與 GeoJSON 顯示,影像與等值線不顯示.執行期可只改 `visible`;使用者於面板切換後會寫回該組之 `visible`.
- 執行期改變集合之資料後約 0.3 秒更新,其間之多次改變合併為一次;內容相同者不重建圖層,故父層重繪時每次給新物件亦可.

### 圖層之疊放次序

由下而上為底圖、影像、等值線、GeoJSON、多邊形、折線、圓點(`type: 'circle'`)、圖標型之點;同型者(圖標除外)依清單之次序,後者在上.執行期切換顯隱、改變資料後次序不變.圖形重疊處由最上者接收滑鼠移入與點擊.使用端自行以 Leaflet 之 `bringToFront`、`bringToBack` 改變圓點之次序者,其後有圖形加入地圖時回到清單之次序.圖標彼此之先後見 `zIndexOffset`;GeoJSON 之 `Point` 與 `MultiPoint` 以圖標呈現,與圖標型之點同在最上.

### 使用限制

- 大量之點宜用圓點(`type: 'circle'`):單一集合 10 萬圓點實測可畫出、平移、縮放與點選.圖標型之點各為一個圖片元素,由瀏覽器逐一建立與移動,點數多時明顯較慢.
- 圖標型之點,彈窗之位移為所給 `popupAnchor` 之兩倍(Leaflet 之圖標與彈窗各加一次,預設值即依此調校),提示之位移為 `popupAnchor` 加 `tooltipAnchor`.圓點之彈窗與提示皆固定為 `[0, -size/1.5]`.
- `modifyItemsVisible(fun)` 之 `fun` 對每一列回傳 `true` 或 `false`;回傳其他值者該列不變更,並警告一次.
- 整個換掉 `opt`(而非改其內之鍵)後要呼叫元件之方法者(如 `panTo`、`modifyItemsVisible`),先等 `$nextTick`:元件於父層重繪後才收到新物件.
- 集合內之函數(`getColor` 等)請給固定者;每次重繪皆給新函數者視為內容已變,會重建該型圖層.

### 來源標示行之高度(`attrib-height` 事件)

地圖左下角之來源標示行實際高度改變時,元件送出 `attrib-height` 事件,值為高度(單位 px),折行時為多行之高,初始即為 0 者不送.疊在地圖上之自有面板可依此讓位,不必查詢元件內部之 DOM.例如把自有面板放在該行之上:

```vue
<template>
    <div style="position:relative; width:800px; height:500px;">
        <w-leaflet-vue style="width:100%; height:100%;" :opt="opt" @attrib-height="attribHeight=$event"></w-leaflet-vue>
        <div :style="{ position:'absolute', left:'60px', bottom:`${attribHeight+8}px`, zIndex:1000 }">自有面板</div>
    </div>
</template>

<script>
import WLeafletVue from 'w-leaflet-vue'

export default {
    components: { WLeafletVue },
    data: function() {
        return {
            opt: {},
            attribHeight: 0,
        }
    },
}
</script>
```

處理函數內可直接改變其他元素之位置與尺寸.短時間內連續改變時只送最後之高度;處理函數使該行高度又改變者,於下一次重繪後再送出改變後之高度,每次重繪最多送一次;元件銷毀後不再送出.

## Breaking changes

### After 1.1.98

Changes relative to 1.1.98. The names of the option keys, events, methods and slots are the same.

1. **`opt` and sets that are frozen after Vue has made them reactive** (for example `Object.freeze(this.opt)` in the parent) are not written to, the same as those that are frozen from the start: the map stays where the user left it, and what the user shows or hides in the layer panel is kept inside the component. What to change: code that reads `center`, `zoom` or `visible` back from these objects must not freeze them (`Object.seal` keeps the write-back).

Also: circles moved with `bringToFront` or `bringToBack` and then removed, and frozen sets that were shown or hidden in the layer panel and then removed from the list, are released from memory.

### After 1.1.97

Changes relative to 1.1.97. The names of the option keys, events, methods and slots are the same.

1. **The `title` of a contour set is shown as text in the legend**, the same as in the layer panel. `legendMsg` and the values returned by `legendTextFormater` and `legendTextExtra` are shown as HTML, so put markup there. Escape text that comes from other sources before you pass it to them.
2. **Base map selected by the user**:
   - It is kept when other keys of `panelBaseMaps` change while the list stays the same array. Before, the selection went back to the `visible` of the list.
   - Assigning a new array to the list in the `data` of the parent, or replacing `opt` with an object that contains a new array, selects by `visible` again, even if the content is the same. Before, a list with the same content was ignored. To keep the selection, reuse the same array.
   - A list that is created in the template or in a `computed` property, or that is frozen, keeps the selection until its content changes.
3. **`opt.center` and `opt.zoom`**: an `opt` that cannot be written to (for example a frozen one) no longer throws when the user moves the map, and an object literal in the template no longer moves the map back when the parent renders again. The map stays where the user left it until a different center or zoom is given. When the keys are not declared in `opt`, they are now added as reactive properties, so watchers and templates of the parent see them.
4. **Colors and URLs that contain only white space** use the default, and so does an empty `panelBackgroundColor`. White space around a URL is removed. A base map or an image whose `url` is only white space is skipped with one console warning.
5. **Compass rose**: when several base maps are visible, its color follows the `colorShade` of the one on top (the last one in the list that has a `colorShade`). Before, it followed the first one.
6. **`opt.panelLabels.useItems`** only accepts `'lng'`, `'lat'` and `'zoom'`, and other elements are skipped. Before, each of them added a row.

Also fixed: a click in the layer panel right after the sets were replaced, inserted or removed could toggle another set than the one shown in the row. Adding one circle to a set with 10,000 circles takes about one third of the time. GeoJSON whose collections use the same object many times, and sets with a large number of `MultiPolygon` features, no longer block the page while they are checked.

### After 1.1.94

Changes relative to 1.1.94. The names of the option keys, events, methods and slots are the same.

1. **Sets with many points are faster**: each point set is now one component that draws its circles and icons with Leaflet directly. Before, every point had several Vue components, and showing or hiding any layer went through all of them. Measured with 10,000 circles: loading takes about 0.14 s (before: 1.5–1.6 s), toggling another layer 0.03 s (before: 0.5–0.65 s), and moving one point 0.02 s (before: 0.7 s). On a busy computer the same operations took 0.4–0.7 s, 0.1–0.25 s and less than 0.1 s (before: 3.8–5.0 s, more than 1.1 s and more than 1.1 s). With the point slots in use the difference is larger, because the content of every point used to be created in advance.
2. **The limit of about 40,000 points in one set is gone**: a set of 100,000 circles has been tested.
3. **Slots `point-tooltip` and `point-popup`**: the content is created when it opens and destroyed when it closes, so the `created` and `destroyed` hooks of components in the slots now run each time. The slot props are the same.
4. **An open popup of a point**:
   - It stays open when the `title` of its set changes. Before, it closed.
   - It closes when the slot no longer renders anything. Before, an empty popup stayed on the map. Comments (such as a `v-if` that is false) and blank text do not count as content.
   - Changing other points no longer moves it or pans the map.
   - When its point is removed and the next point of the list takes its place, it shows the next point and is placed by the radius of that point. Before, it kept the offset of the removed point.
   - A tooltip or popup without content, or whose slot throws an error, no longer opens, also when it is opened from code with the Leaflet layer.
5. **Keyboard focus on icons**: icons still open the tooltip on focus after their set was hidden and shown again. Before, they stopped doing so.
6. **Code that relied on the internals of this component**:
   - `$refs['feature:<id>']` no longer holds points. Use `popupFeatureById` or `popupPoint` to open the popup of a point.
   - Components in the point slots have a different `$parent` chain. `provide`/`inject`, `$root` and global methods work as before.
   - The element around the slot content no longer has a `data-v-…` attribute.
7. **`popupFeatureById`, `popupPoint`, `popupPolyline` and `popupPolygon`** return `null` when the call does not leave a popup open, for example because the set is hidden or the slot renders nothing. Before, they could return the coordinate of the last time it was open. They still return `undefined` when there is no such feature.
8. **`modifyItemsVisible`**: when the given function returns something that is not `true` or `false`, that item keeps its visibility, with one console warning. Before, the value was converted, so returning nothing hid the item. Return `Boolean(value)` to get the previous behavior.

### After 1.1.93

Changes relative to 1.1.93:

1. **Hover and click below circle points**: polylines, polygons, GeoJSON and contours now receive them when the map also has points of `type: 'circle'`. Before, the canvas of the circles covered the whole map and took every mouse event, so the handlers, tooltips, popups and hover styles of the other layers did not work. Where shapes overlap, only the one on top receives the event.
2. **Stacking order**: it no longer depends on the order in which layers were changed. From bottom to top: contours, GeoJSON, polygons, polylines, circles, icons. Before, a polygon that was hidden and shown again was drawn over the polylines, and an icon in the upper 100 px of the map could be hidden behind a circle.

Also fixed: overlapping images keep the order of the list when one of them is hidden and shown again, and so do overlapping circles of one set when a point becomes valid later. Moving the mouse over a map with many points froze the page while the coordinates panel was shown, because every move rendered all points again. With 10,000 points, 20 moves took about 23 s and now take less than 0.05 s.

### After 1.1.92

Versions later than 1.1.92 check every option and every coordinate, and connect several documented options that had no effect. Changes relative to 1.1.92:

1. **`visible` not given**: point, polyline, polygon and geojson sets are now shown. Set `visible: false` to keep them hidden. Image and contour sets stay hidden, as before.
2. **`panTo` and `centerTo`** throw `invalid latLng: must be an array of a latitude between -90 and 90 and a longitude` for an invalid coordinate (previously `latLng is not an effective array`, or a Leaflet error). The value returned by `funLatLng` is checked in the same way, so returning nothing throws. Before the map exists both methods do nothing, even for an invalid coordinate. `{ lat, lng }` objects are no longer accepted as that return value or as coordinates of points, polylines and polygons.
3. **Numbers**: numeric strings are accepted for numeric options. `NaN`, `±Infinity`, `'0x10'` and out-of-range values fall back to the default, except that an integer `opt.zoom` greater than 18 becomes 18. `panelLegends.maxWidth: null` now means 300, not unlimited, and a non-boolean `changeStyleWhenHover` means `true`.
4. **Invalid data**: an invalid set, point or image is skipped with one console warning instead of throwing or hiding the other sets. Its row in the layer panel stays.
5. **Panels**: panel options given as `null`, `undefined` or an invalid value use their defaults.
6. **Hover and point colors**: the hover keys of polyline, polygon and geojson sets (`lineColorHover`, `lineWidthHover`, `fillColorHover`) and `lineColor` of a single point now take effect. Hover keys that are not given equal the normal style, so geojson sets no longer turn pink on hover.
7. **Click handlers** (`pointSetsClick` and the others) are read when the click happens, so replacing or removing them at runtime works. `funSetsClick` is no longer part of the objects passed to handlers and slots.
8. **Icons**: the icon keys are resolved one by one, first from the point and then from its set. A valid `popupAnchor` or `tooltipAnchor` also applies to the default icon.
9. **Class instances** given as sets or panel options are read as if not given. Use plain objects.
10. **Several base maps with `visible: true`**: all of them are drawn as before, but the base map panel now selects the last one, which is the one on top.
11. **Changing only `visible` at runtime** now takes effect. Assigning a set again with `visible: true` shows it even if the user hid it in the panel.
12. **`panelBaseMaps.baseMaps: []`** now means no base map: no base map panel and no requests. Previously the built-in list was used, or the current list was kept when changed at runtime. Leave the key out to get the built-in list.
13. **Moving the map at runtime**: changing `opt.center` or `opt.zoom` moves the map in one step, and the values written back to `opt` during the animation are no longer intermediate ones. A change made during an animation, or while the user is dragging or pinching, is applied after it, so the last value always wins.
14. **Rows with the same title** in the layer panel are no longer toggled together. Each row toggles only its own set.
15. **Contour options**: an invalid `gradient`, `getColor`, `thresholds`, `polygonClipOuter`, `polygonsClipInner` or `polygonsContainInner` falls back to its default with one console warning. Previously some of them stopped the whole map from rendering. `thresholds` may be given in any order, and a `gradient` that does not start at 0 or end at 1 is extended with its first and last color.
16. **Functions of contour sets**: a field that `legendTextFormater` does not return, or that is not a string or a number, keeps the original text instead of becoming blank. If `getColor`, `legendTextFormater` or `legendTextExtra` throws, the default is used and one console warning is given.
17. **Base map entries**: an entry without a valid `url` stays in the base map panel but is not drawn, with one console warning. Previously it could stop the map from being created. Only `visible: true` counts as visible; an `opacity` outside 0 to 1 means 1.
18. **Timing of updates**: changed sets are drawn about 300 ms after the first change. Previously they were drawn 300 ms after the last change, so a parent that kept re-rendering delayed them forever.
19. **`id`** of points and sets must be a non-empty string or a number. Other values use the default id.

New in the same version: the `attrib-height` event (see above).

### After 1.1.91

Versions later than 1.1.91 change the built-in base maps, which are used when `opt.panelBaseMaps.baseMaps` is not given. Your own `baseMaps` keep working as before, with two exceptions: `type: 'style'` now means a vector base map, and `attribution` and `maxzoom` are now used when they are present.

Changes relative to 1.1.91:

| Item | Before | Now |
| --- | --- | --- |
| Default base map | `Mapbox` satellite tiles | `OpenFreeMap(淺灰)`, a light grey vector map that needs no key |
| Built-in list | `Mapbox`, `OpenStreetMap`, `OpenTopoMap` and three Google maps | `OpenFreeMap(淺灰)`, `OpenFreeMap(明亮)`, `OpenFreeMap(自由)`, `OpenFreeMap(峽灣)`, `OpenFreeMap(深色)`, `OpenStreetMap`, `OpenTopoMap`. The list only contains services that need no key or token. To keep using a removed service, give your own `baseMaps` entry |
| Source line at the bottom left | no text for the base map | shows the source of the visible base map. Raster entries use `baseMaps[i].attribution` (an HTML string, sanitized; use only text from a source you trust); vector entries use the text given by the service. On narrow maps, where the line would overlap the bottom right panels, those panels move up by the height of the line |
| `baseMaps[i].maxzoom` | not available | maximum zoom level of the tile service; deeper map levels scale up the tiles of that level instead of requesting tiles that do not exist |
| `baseMaps[i].type: 'style'` | treated as raster tiles | vector base map; `url` is a MapLibre style file |
| Size of the umd file | 1.77 MB (gzip 0.51 MB) | 3.41 MB (gzip 0.96 MB), because the vector map engine is included |

What to check when the default base map or any vector base map is used:

- **WebGL2** is required. Without it the base map stays empty, one console warning is given, and data layers, panels and raster base maps keep working.
- **Content Security Policy**: allow `worker-src blob:` and `connect-src https://tiles.openfreemap.org` (or the host of your own style file). Raster base maps only need `img-src`.
- **Number of maps**: a browser keeps about 16 WebGL contexts per page, counting those of all other components on the page. Beyond that the oldest one is dropped and its map or component turns blank. Use raster base maps on pages with many maps.
- **Machines without a GPU** (most virtual machines): dragging is less smooth than with raster tiles. Set `visible: true` on `OpenStreetMap` in your own `baseMaps` to start with raster tiles.
- **Printing and capturing the page** include vector base maps; wait until the base map has loaded.

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-leaflet-vue/module-WLeafletVue.html).
