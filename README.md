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
- 不適用:要自訂或查詢向量圖徵、3D 地形或地球投影者,請用 w-maplibregl-vue
- 不適用:同頁需要許多張向量底圖者;瀏覽器整頁約只允許 16 個 WebGL 內容同時存在(含頁面上其他元件所用者),請改用圖磚型底圖
- 不適用:座標轉換、內插、多邊形運算等地理計算請用 w-gis

## API 一覽

<!-- wpt:api:start files=components/WLeafletVue.vue -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WLeafletVue | [opt], [opt.center], [opt.zoom], [opt.panelBackgroundColor], [opt.panelBaseMaps.show], [opt.panelBaseMaps.baseMaps], opt.panelBaseMaps.baseMaps[i].name, opt.panelBaseMaps.baseMaps[i].url, [opt.panelBaseMaps.baseMaps[i].type], [opt.panelBaseMaps.baseMaps[i].layers], opt.panelBaseMaps.baseMaps[i].visible, [opt.panelBaseMaps.baseMaps[i].opacity], [opt.panelBaseMaps.baseMaps[i].colorShade], [opt.panelBaseMaps.baseMaps[i].maxzoom], [opt.panelBaseMaps.baseMaps[i].attribution], [opt.panelBaseMaps.position], [opt.panelBaseMaps.width], [opt.panelBaseMaps.maxWidth], [opt.panelBaseMaps.height], [opt.panelBaseMaps.maxHeight], [opt.panelBaseMaps.stopWheel], [opt.panelLabels.show], [opt.panelLabels.position], [opt.panelLabels.title], [opt.panelLabels.lng], [opt.panelLabels.lat], [opt.panelLabels.zoom], [opt.panelLabels.useItems], [opt.panelLabels.width], [opt.panelLabels.maxWidth], [opt.panelLabels.height], [opt.panelLabels.maxHeight], [opt.panelCompassRose.show], [opt.panelCompassRose.position], [opt.panelCompassRose.size], [opt.panelCompassRose.withPanel], [opt.panelCompassRose.iconSrcLight], [opt.panelCompassRose.iconSrcDark], [opt.panelCompassRose.iconSrc], [opt.panelZoom.show], [opt.panelZoom.position], [opt.panelScale.show], [opt.panelScale.position], [opt.panelItems.show], [opt.panelItems.position], [opt.panelItems.width], [opt.panelItems.maxWidth], [opt.panelItems.height], [opt.panelItems.maxHeight], [opt.panelItems.stopWheel], [opt.panelLegends.show], [opt.panelLegends.position], [opt.panelLegends.width], [opt.panelLegends.maxWidth], [opt.panelLegends.height], [opt.panelLegends.maxHeight], [opt.pointSets], [opt.pointSets[i].title], [opt.pointSets[i].msg], [opt.pointSets[i].order], [opt.pointSets[i].lineColor], [opt.pointSets[i].lineWidth], [opt.pointSets[i].fillColor], [opt.pointSets[i].size], [opt.pointSets[i].iconSrc], [opt.pointSets[i].iconSize], [opt.pointSets[i].iconAnchor], [opt.pointSets[i].popupAnchor], [opt.pointSets[i].visible], [opt.pointSets[i].points], [opt.pointSets[i].points[j].title], [opt.pointSets[i].points[j].msg], [opt.pointSets[i].points[j].lineColor], [opt.pointSets[i].points[j].lineWidth], [opt.pointSets[i].points[j].fillColor], [opt.pointSets[i].points[j].size], [opt.pointSets[i].points[j].latLng], [opt.pointSets[i].points[j].iconSrc], [opt.pointSets[i].points[j].iconSize], [opt.pointSets[i].points[j].iconAnchor], [opt.pointSets[i].points[j].popupAnchor], [opt.pointSetsClick], [opt.polylineSets], [opt.polylineSets[i].title], [opt.polylineSets[i].msg], [opt.polylineSets[i].order], [opt.polylineSets[i].lineColor], [opt.polylineSets[i].lineColorHover], [opt.polylineSets[i].lineWidth], [opt.polylineSets[i].lineWidthHover], [opt.polylineSets[i].latLngs], [opt.polylineSetsClick], [opt.polylineSets[i].visible], [opt.polygonSets], [opt.polygonSets[i].title], [opt.polygonSets[i].msg], [opt.polygonSets[i].order], [opt.polygonSets[i].lineColor], [opt.polygonSets[i].lineColorHover], [opt.polygonSets[i].lineWidth], [opt.polygonSets[i].lineWidthHover], [opt.polygonSets[i].fillColor], [opt.polygonSets[i].fillColorHover], [opt.polygonSets[i].latLngs], [opt.polygonSetsClick], [opt.polygonSets[i].visible], [opt.geojsonSets], [opt.geojsonSets[i].title], [opt.geojsonSets[i].msg], [opt.geojsonSets[i].order], [opt.geojsonSets[i].lineColor], [opt.geojsonSets[i].lineColorHover], [opt.geojsonSets[i].lineWidth], [opt.geojsonSets[i].lineWidthHover], [opt.geojsonSets[i].fillColor], [opt.geojsonSets[i].fillColorHover], [opt.geojsonSets[i].geojson], [opt.geojsonSetsClick], [opt.geojsonSets[i].visible], [opt.contourSets], [opt.contourSets[i].order], [opt.contourSets[i].gradient], [opt.contourSets[i].getColor], [opt.contourSets[i].lineColor], [opt.contourSets[i].lineColorHover], [opt.contourSets[i].lineWidth], [opt.contourSets[i].lineWidthHover], [opt.contourSets[i].fillOpacity], [opt.contourSets[i].fillOpacityHover], [opt.contourSets[i].changeStyleWhenHover], [opt.contourSets[i].legendNumDig], [opt.contourSets[i].legendTextFormater], [opt.contourSets[i].legendTextExtra], [opt.contourSets[i].polygonClipOuter], [opt.contourSets[i].polygonsClipInner], [opt.contourSets[i].polygonsContainInner], [opt.contourSets[i].thresholds], [opt.contourSets[i].points], [opt.contourSetsClick], [opt.contourSets[i].visible] |  |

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
- 向量底圖無法顯示時(不支援 WebGL2、樣式檔無法取得等),主控台有一則以 `[w-leaflet-vue]` 開頭之警告,資料圖層與面板照常可用;暫時性之失敗(含單次下載滿 30 秒未完成)會自行再試,尚未顯示成功者亦可再點選該底圖立即重試.已顯示之底圖其後圖磚下載失敗時不警告:向量底圖於移動地圖時即以上一層級之圖磚補上(較粗),該處移出視野再移回或改變縮放層級後恢復原解析度;圖磚與 WMS 底圖則須移出視野再移回,或改變縮放層級;服務之失敗回應可被瀏覽器快取者,移回或切走再切回時仍讀到同一份,須待快取到期或改變縮放層級.
- 使用者縮放、平移後,層級與中心會寫回 `opt.zoom`、`opt.center`;觸控雙指縮放途中不寫回,放開手指而地圖回到整數層級後才寫回.
- `attribution` 可用 HTML,顯示前會去除腳本等不安全內容,外觀設定仍保留;內容須由使用端自行確認來源.
- 高度 300 px 上下之矮小地圖,左下角之縮放鈕可能蓋住左上角面板下緣之資料圖層勾選框;可縮小底圖面板(`opt.panelBaseMaps.maxHeight`)或移動縮放鈕(`opt.panelZoom.position`).
- 列印與擷圖含向量底圖,須等底圖載入完成.

## Breaking changes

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
