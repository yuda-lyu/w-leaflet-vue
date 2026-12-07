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
- 不適用:要向量圖磚樣式、3D 地形或地球投影者,請用 w-maplibregl-vue
- 不適用:座標轉換、內插、多邊形運算等地理計算請用 w-gis

## API 一覽

<!-- wpt:api:start files=components/WLeafletVue.vue -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| WLeafletVue | [opt], [opt.center], [opt.zoom], [opt.panelBackgroundColor], [opt.panelBaseMaps.show], [opt.panelBaseMaps.baseMaps], [opt.panelBaseMaps.position], [opt.panelBaseMaps.width], [opt.panelBaseMaps.maxWidth], [opt.panelBaseMaps.height], [opt.panelBaseMaps.maxHeight], [opt.panelBaseMaps.stopWheel], [opt.panelLabels.show], [opt.panelLabels.position], [opt.panelLabels.title], [opt.panelLabels.lng], [opt.panelLabels.lat], [opt.panelLabels.zoom], [opt.panelLabels.useItems], [opt.panelLabels.width], [opt.panelLabels.maxWidth], [opt.panelLabels.height], [opt.panelLabels.maxHeight], [opt.panelCompassRose.show], [opt.panelCompassRose.position], [opt.panelCompassRose.size], [opt.panelCompassRose.withPanel], [opt.panelCompassRose.iconSrcLight], [opt.panelCompassRose.iconSrcDark], [opt.panelCompassRose.iconSrc], [opt.panelZoom.show], [opt.panelZoom.position], [opt.panelScale.show], [opt.panelScale.position], [opt.panelItems.show], [opt.panelItems.position], [opt.panelItems.width], [opt.panelItems.maxWidth], [opt.panelItems.height], [opt.panelItems.maxHeight], [opt.panelItems.stopWheel], [opt.panelLegends.show], [opt.panelLegends.position], [opt.panelLegends.width], [opt.panelLegends.maxWidth], [opt.panelLegends.height], [opt.panelLegends.maxHeight], [opt.pointSets], [opt.pointSets[i].title], [opt.pointSets[i].msg], [opt.pointSets[i].order], [opt.pointSets[i].lineColor], [opt.pointSets[i].lineWidth], [opt.pointSets[i].fillColor], [opt.pointSets[i].size], [opt.pointSets[i].iconSrc], [opt.pointSets[i].iconSize], [opt.pointSets[i].iconAnchor], [opt.pointSets[i].popupAnchor], [opt.pointSets[i].visible], [opt.pointSets[i].points], [opt.pointSets[i].points[j].title], [opt.pointSets[i].points[j].msg], [opt.pointSets[i].points[j].lineColor], [opt.pointSets[i].points[j].lineWidth], [opt.pointSets[i].points[j].fillColor], [opt.pointSets[i].points[j].size], [opt.pointSets[i].points[j].latLng], [opt.pointSets[i].points[j].iconSrc], [opt.pointSets[i].points[j].iconSize], [opt.pointSets[i].points[j].iconAnchor], [opt.pointSets[i].points[j].popupAnchor], [opt.pointSetsClick], [opt.polylineSets], [opt.polylineSets[i].title], [opt.polylineSets[i].msg], [opt.polylineSets[i].order], [opt.polylineSets[i].lineColor], [opt.polylineSets[i].lineColorHover], [opt.polylineSets[i].lineWidth], [opt.polylineSets[i].lineWidthHover], [opt.polylineSets[i].latLngs], [opt.polylineSetsClick], [opt.polylineSets[i].visible], [opt.polygonSets], [opt.polygonSets[i].title], [opt.polygonSets[i].msg], [opt.polygonSets[i].order], [opt.polygonSets[i].lineColor], [opt.polygonSets[i].lineColorHover], [opt.polygonSets[i].lineWidth], [opt.polygonSets[i].lineWidthHover], [opt.polygonSets[i].fillColor], [opt.polygonSets[i].fillColorHover], [opt.polygonSets[i].latLngs], [opt.polygonSetsClick], [opt.polygonSets[i].visible], [opt.geojsonSets], [opt.geojsonSets[i].title], [opt.geojsonSets[i].msg], [opt.geojsonSets[i].order], [opt.geojsonSets[i].lineColor], [opt.geojsonSets[i].lineColorHover], [opt.geojsonSets[i].lineWidth], [opt.geojsonSets[i].lineWidthHover], [opt.geojsonSets[i].fillColor], [opt.geojsonSets[i].fillColorHover], [opt.geojsonSets[i].geojson], [opt.geojsonSetsClick], [opt.geojsonSets[i].visible], [opt.contourSets], [opt.contourSets[i].order], [opt.contourSets[i].gradient], [opt.contourSets[i].getColor], [opt.contourSets[i].lineColor], [opt.contourSets[i].lineColorHover], [opt.contourSets[i].lineWidth], [opt.contourSets[i].lineWidthHover], [opt.contourSets[i].fillOpacity], [opt.contourSets[i].fillOpacityHover], [opt.contourSets[i].changeStyleWhenHover], [opt.contourSets[i].legendNumDig], [opt.contourSets[i].legendTextFormater], [opt.contourSets[i].legendTextExtra], [opt.contourSets[i].polygonClipOuter], [opt.contourSets[i].polygonsClipInner], [opt.contourSets[i].polygonsContainInner], [opt.contourSets[i].thresholds], [opt.contourSets[i].points], [opt.contourSetsClick], [opt.contourSets[i].visible] |  |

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

以 `opt.pointSets` 畫點圖層(取自 `src/AppPNTPointSets.vue`,只留一組;底圖圖磚須能連網):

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

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-leaflet-vue/module-WLeafletVue.html).
