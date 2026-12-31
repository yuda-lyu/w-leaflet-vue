<template>
    <div
        style="display:inline-block; position:relative;"
        v-domresize
        @domresize="resize"
    >


        <!-- 得要關閉zoomControl, 改由l-control-zoom處理才能改位置 -->
        <l-map
            ref="lmap"
            :zoom="viewInit.zoom"
            :min-zoom="zoomRange.min"
            :max-zoom="zoomRange.max"
            :center="viewInit.center"
            :options="{
                preferCanvas: true, //圖徵皆畫於同一畫布, 數量多時較快; 滑鼠移入與移出之事件照常觸發
                zoomControl: false,
                attributionControl: false,
            }"
            @update:zoom="updateZoom"
            @update:center="updateCenter"
            @mousemove="updateLatLng"
            @ready="(mapObject)=>{watchCredit(mapObject);watchOrder(mapObject)}"
        >

            <!-- 貢獻 -->
            <l-control-attribution
                position="bottomleft"
            ></l-control-attribution>

            <!-- 帶v-if之控制項各以固定存在之div包住: 控制項掛載後其元素即被移至地圖角落, 若直接為l-map之子節點,
                 與底圖同時增減時Vue會以已移走之元素為插入位置而拋錯; 控制項不在div內, 不受display:none影響 -->

            <!-- 四向箭頭 -->
            <div style="display:none;">
                <l-control
                    :position="panelCompassRose.position"
                    v-if="panelCompassRose.show"
                >
                    <div
                        class="clsPanel"
                        :style="{
                            background:panelCompassRose.withPanel?panelBackgroundColor:'transparent',
                            boxShadow:panelCompassRose.withPanel?'0 0 15px rgba(0,0,0,0.2)':'none',
                        }"
                    >
                        <img
                            :style="`width:${panelCompassRose.size}px; height:${panelCompassRose.size}px;`"
                            :src="useIconCompassRose"
                        />
                    </div>
                </l-control>
            </div>

            <!-- 比例尺 -->
            <div style="display:none;">
                <l-control-scale
                    :position="panelScale.position"
                    :imperial="false"
                    v-if="panelScale.show"
                ></l-control-scale>
            </div>

            <!-- 縮放按鈕 -->
            <div style="display:none;">
                <l-control-zoom
                    :position="panelZoom.position"
                    v-if="panelZoom.show"
                ></l-control-zoom>
            </div>

            <!-- 控制底圖圖層 -->
            <div style="display:none;">
                <l-control
                    :position="panelBaseMaps.position"
                    v-if="panelBaseMaps.show && panelBaseMaps.baseMaps.length>0"
                >
                    <div
                        class="clsPanel"
                        :style="{
                            background:panelBackgroundColor,
                            padding:'3px 8px',
                        }"
                    >
                        <div
                            :style="{overflow:'auto',...panelBaseMaps.style}"
                            @wheel="handleWheelPanelBaseMaps"
                        >
                            <Radios
                                :items="panelBaseMaps.baseMaps"
                                :keyValue="'visible'"
                                :keyTitle="'name'"
                                @select="selectBaseMap"
                            ></Radios>
                        </div>
                    </div>
                </l-control>
            </div>

            <!-- 控制數據圖層 -->
            <div style="display:none;">
                <l-control
                    :position="panelItems.position"
                    v-if="panelItems.show && items.length>0"
                >
                    <div
                        class="clsPanel"
                        :style="{
                            background:panelBackgroundColor,
                            padding:'3px 8px',
                        }"
                    >
                        <div
                            :style="{overflow:'auto',...panelItems.style}"
                            @wheel="handleWheelPanelItems"
                        >
                            <Checkboxs
                                :style="``"
                                :items="items"
                                :keyValue="'visible'"
                                :keyTitle="'name'"
                                @toggle="toggleItem"
                            ></Checkboxs>
                        </div>
                    </div>
                </l-control>
            </div>

            <!-- 滑鼠座標顯示區 -->
            <div style="display:none;">
                <l-control
                    :position="panelLabels.position"
                    v-if="panelLabels.show"
                >
                    <div
                        class="clsPanel"
                        :style="{
                            background:panelBackgroundColor,
                            padding:'3px 6px',
                        }"
                    >
                        <div :style="{overflow:'auto',...panelLabels.style}">

                            <template v-if="panelLabels.title!==''">

                                <div style="font-size:1.2rem; font-weight:bold; text-align:center;">
                                    <span>{{panelLabels.title}}</span>
                                </div>

                                <div style="border-top:1px solid #b9b9b9; margin:5px 0px;"></div>

                            </template>

                            <table>
                                <tbody>
                                    <tr :key="kitem" v-for="(item,kitem) in panelLabels.useItems">
                                        <td style="text-align:right;">{{panelLabels[item]}}</td>
                                        <td> : </td>
                                        <td>
                                            <!-- 座標隨滑鼠移動而改變, 由子元件讀取而只重繪該格; 於此讀取則每次移動皆重繪整個元件, 點多時嚴重卡頓 -->
                                            <TextLoc
                                                :loc="showLoc"
                                                :item="item"
                                                v-if="item==='lng' || item==='lat'"
                                            ></TextLoc>
                                            <template v-else-if="item==='zoom'">{{zoom}}</template>
                                        </td>
                                    </tr>
                                </tbody>
                            </table>

                        </div>
                    </div>
                </l-control>
            </div>

            <!-- 圖例區 -->
            <div style="display:none;">
                <l-control
                    :position="panelLegends.position"
                    v-if="panelLegends.show && countVisible(contourSets)>0"
                >
                    <div
                        class="clsPanel"
                        :style="{background:panelBackgroundColor}"
                    >
                        <div
                            :style="{display:'flex',alignItems:'flex-start',overflow:'auto',...panelLegends.style}"
                            @wheel="handleWheelPanelLegends"
                        >

                            <template
                                v-for="(contourSet,kcontourSet) in contourSets"
                            >
                                <div
                                    style="white-space:nowrap;"
                                    :key="'contourSet:'+kcontourSet"
                                    v-if="contourSet.visible"
                                >
                                    <div style="padding:4px 6px;">

                                        <div style="margin-bottom:5px;">
                                            <div style="text-align:center;">{{contourSet.title}}</div>
                                            <div style="font-size:0.85rem; text-align:center;" v-html="contourSet.legendMsg"></div>
                                        </div>

                                        <table style="border-collapse:collapse;">
                                            <tbody>
                                                <tr
                                                    :key="'klegend:'+klegend"
                                                    v-for="(legend,klegend) in contourSet.legend"
                                                >

                                                    <td style="height:18px; line-height:18px;">
                                                        <span :style="`opacity:${legend.arrow?1:0};`">
                                                            ▶
                                                        </span>
                                                    </td>

                                                    <td :style="`background:${legend.color}; width:18px; height:18px;`">
                                                    </td>

                                                    <td style="padding-left:5px;"></td>

                                                    <td style="text-align:right; font-size:0.7rem; height:18px; line-height:18px;">
                                                        <span v-html="legend.low"></span>
                                                    </td>

                                                    <td style="padding:0px 2px; text-align:center; font-size:0.7rem; height:18px; line-height:18px;">
                                                        <span v-html="legend.delimiter"></span>
                                                    </td>

                                                    <td style="text-align:left; font-size:0.7rem; height:18px; line-height:18px;">
                                                        <span v-html="legend.up"></span>
                                                    </td>

                                                    <td style="padding-left:3px;"></td>

                                                    <td style="text-align:left; font-size:0.7rem; height:18px; line-height:18px;">
                                                        <span v-html="legend.textExt"></span>
                                                    </td>

                                                </tr>
                                            </tbody>
                                        </table>

                                    </div>
                                </div>
                            </template>

                        </div>
                    </div>
                </l-control>
            </div>

            <!-- tooltip顯示區 -->
            <l-layer-group style="white-space:normal;" ref="refTooltip"></l-layer-group>

            <!-- 圖層 -->
            <l-layer-group
                :key="baseMapSettings[kbaseMap].key"
                v-for="(baseMap,kbaseMap) in panelBaseMaps.baseMaps"
            >

                <!-- wms圖層(LWMSTileLayer), 網址無效者(空字串)不建立圖層, 以下皆同 -->
                <l-w-m-s-tile-layer
                    _layer-type="overlay"
                    _version="1.1.1"
                    format="image/png"
                    transparent
                    :baseUrl="baseMap.url"
                    :layers="baseMap.layers"
                    :opacity="baseMap.opacity"
                    :zIndex="1+kbaseMap"
                    _visible="baseMap.visible"
                    :attribution="baseMapSettings[kbaseMap].attribution"
                    :options="{
                        CQL_FILTER: '',
                        ...baseMapSettings[kbaseMap].options,
                    }"
                    v-if="baseMap.url!=='' && baseMap.type==='wms' && baseMap.visible"
                ></l-w-m-s-tile-layer>

                <!-- 向量圖層(maplibre style), 與圖磚型共用l-tile-layer, 只換建立圖層之函數; 須給key: type執行期變更時不可沿用另一種圖層, url變更時重建 -->
                <l-tile-layer
                    :key="`style:${baseMap.url}`"
                    ref="refVectorLayers"
                    :tileLayerClass="createVectorLayer"
                    :url="baseMap.url"
                    :opacity="baseMap.opacity"
                    :zIndex="1+kbaseMap"
                    :visible="baseMap.visible"
                    :options="baseMapSettings[kbaseMap].options"
                    v-if="baseMap.url!=='' && baseMap.type==='style'"
                ></l-tile-layer>

                <!-- wmts圖層 -->
                <l-tile-layer
                    key="tile"
                    _layer-type="base"
                    :name="baseMap.name"
                    :url="baseMap.url"
                    :opacity="baseMap.opacity"
                    :zIndex="1+kbaseMap"
                    :visible="baseMap.visible"
                    :attribution="baseMapSettings[kbaseMap].attribution"
                    :options="baseMapSettings[kbaseMap].options"
                    v-if="baseMap.url!=='' && baseMap.type===''"
                ></l-tile-layer>

            </l-layer-group>

            <!-- 點陣圖圖層 -->
            <l-layer-group
                :key="'imageSet:'+kimageSet"
                :ref="'group:imageSet:'+kimageSet"
                :name="imageSet.title"
                :visible.sync="imageSet.visible"
                v-for="(imageSet,kimageSet) in imageSets"
            >
                <l-image-overlay
                    :url="imageSet.useUrl"
                    :bounds="imageSet.bounds"
                    v-if="imageSet.bounds"
                ></l-image-overlay>
            </l-layer-group>

            <!-- 等值線圖層 -->
            <l-layer-group
                :key="'contourSet:'+kcontourSet"
                :ref="'group:contourSet:'+kcontourSet"
                :name="contourSet.title"
                :visible.sync="contourSet.visible"
                v-for="(contourSet,kcontourSet) in contourSets"
            >
                <LwContour
                    :points="contourSet.points"
                    :polygonsContainInner="contourSet.polygonsContainInner"
                    :polygonsClipInner="contourSet.polygonsClipInner"
                    :polygonClipOuter="contourSet.polygonClipOuter"
                    :thresholds="contourSet.thresholds"
                    :gradient="contourSet.gradient"
                    :funGetColor="contourSet.getColor"
                    :lineWidth="contourSet.lineWidth"
                    :lineWidthHover="contourSet.lineWidthHover"
                    :lineColor="contourSet.lineColor"
                    :lineColorHover="contourSet.lineColorHover"
                    :fillOpacity="contourSet.fillOpacity"
                    :fillOpacityHover="contourSet.fillOpacityHover"
                    :changeStyleWhenHover="contourSet.changeStyleWhenHover"
                    @refresh="(v)=>{contourRefresh(v,contourSet,kcontourSet)}"
                    @click="(v)=>{clickContour(v,contourSet,kcontourSet,contourSets)}"
                >

                    <template v-slot:tooltip>
                        <slot
                            name="contour-tooltip"
                            :contourSet="contourSet"
                            :contourSets="contourSets"
                        ></slot>
                    </template>

                    <template v-slot:popup>
                        <slot
                            name="contour-popup"
                            :contourSet="contourSet"
                            :contourSets="contourSets"
                        ></slot>
                    </template>

                </LwContour>
            </l-layer-group>

            <!-- geojson圖層 -->
            <l-layer-group
                :key="'geojsonSet:'+kgeojsonSet"
                :ref="'group:geojsonSet:'+kgeojsonSet"
                :name="geojsonSet.title"
                :visible.sync="geojsonSet.visible"
                v-for="(geojsonSet,kgeojsonSet) in geojsonSets"
            >

                <LwGeoJson
                    :geojson="geojsonSet.useGeojson"
                    :wrapStyle="geojsonSet.style"
                    :wrapStyleHover="geojsonSet.styleHover"
                    @click="(ev)=>{clickGeojson(ev,geojsonSet,kgeojsonSet,geojsonSets)}"
                >

                    <template v-slot:tooltip>
                        <slot
                            name="geojson-tooltip"
                            :geojsonSet="geojsonSet"
                            :geojsonSets="geojsonSets"
                        ></slot>
                    </template>

                    <template v-slot:popup>
                        <slot
                            name="geojson-popup"
                            :geojsonSet="geojsonSet"
                            :geojsonSets="geojsonSets"
                        ></slot>
                    </template>

                </LwGeoJson>

            </l-layer-group>

            <!-- 多邊形圖層, 圖徵之ref加前綴: 使用端所給之id可能與元件內部之ref同名 -->
            <l-layer-group
                :key="'polygonSet:'+kpolygonSet"
                :ref="'group:polygonSet:'+kpolygonSet"
                :name="polygonSet.title"
                :visible.sync="polygonSet.visible"
                v-for="(polygonSet,kpolygonSet) in polygonSets"
            >
                <l-polygon
                    :ref="'feature:'+polygonSet.id"
                    :latLngs="polygonSet.useLatLngs"
                    v-bind="polygonSet.style"
                    @mouseenter="(ev)=>{ev.target.setStyle(polygonSet.styleHover)}"
                    @mouseleave="(ev)=>{ev.target.setStyle(polygonSet.style)}"
                    @click="(ev)=>{clickPolygon(ev,polygonSet,kpolygonSet,polygonSets)}"
                >

                    <TooltipRegion>
                        <template v-slot>
                            <slot
                                name="polygon-tooltip"
                                :polygonSet="polygonSet"
                                :polygonSets="polygonSets"
                            ></slot>
                        </template>
                    </TooltipRegion>

                    <PopupRegion>
                        <template v-slot>
                            <slot
                                name="polygon-popup"
                                :polygonSet="polygonSet"
                                :polygonSets="polygonSets"
                            ></slot>
                        </template>
                    </PopupRegion>

                </l-polygon>
            </l-layer-group>

            <!-- 折線圖層 -->
            <l-layer-group
                :key="'polylineSet:'+kpolylineSet"
                :ref="'group:polylineSet:'+kpolylineSet"
                :name="polylineSet.title"
                :visible.sync="polylineSet.visible"
                v-for="(polylineSet,kpolylineSet) in polylineSets"
            >
                <l-polyline
                    :ref="'feature:'+polylineSet.id"
                    :latLngs="polylineSet.useLatLngs"
                    v-bind="polylineSet.style"
                    @mouseenter="(ev)=>{ev.target.setStyle(polylineSet.styleHover)}"
                    @mouseleave="(ev)=>{ev.target.setStyle(polylineSet.style)}"
                    @click="(ev)=>{clickPolyline(ev,polylineSet,kpolylineSet,polylineSets)}"
                >

                    <TooltipRegion>
                        <template v-slot>
                            <slot
                                name="polyline-tooltip"
                                :polylineSet="polylineSet"
                                :polylineSets="polylineSets"
                            ></slot>
                        </template>
                    </TooltipRegion>

                    <PopupRegion>
                        <template v-slot>
                            <slot
                                name="polyline-popup"
                                :polylineSet="polylineSet"
                                :polylineSets="polylineSets"
                            ></slot>
                        </template>
                    </PopupRegion>

                </l-polyline>
            </l-layer-group>

            <!-- 點圖層, 一個集合一個元件, 圓點與圖標由LwPoints直接以Leaflet建立 -->
            <LwPoints
                :key="'pointSet:'+kpointSet"
                :ref="'group:pointSet:'+kpointSet"
                :pointSet="pointSet"
                @click="(ev,point,kpoint)=>{clickPoint(ev,point,kpoint,pointSet,kpointSet,pointSets)}"
                v-for="(pointSet,kpointSet) in pointSets"
            >

                <template
                    v-slot:tooltip="props"
                    v-if="$scopedSlots['point-tooltip']"
                >
                    <slot
                        name="point-tooltip"
                        :point="props.point"
                        :pointSet="props.pointSet"
                    ></slot>
                </template>

                <template
                    v-slot:popup="props"
                    v-if="$scopedSlots['point-popup']"
                >
                    <slot
                        name="point-popup"
                        :point="props.point"
                        :pointSet="props.pointSet"
                    ></slot>
                </template>

            </LwPoints>

        </l-map>

    </div>
</template>

<script>
import map from 'lodash-es/map.js'
import each from 'lodash-es/each.js'
import size from 'lodash-es/size.js'
import omit from 'lodash-es/omit.js'
import find from 'lodash-es/find.js'
import findLast from 'lodash-es/findLast.js'
import flatMap from 'lodash-es/flatMap.js'
import has from 'lodash-es/has.js'
import includes from 'lodash-es/includes.js'
import join from 'lodash-es/join.js'
import keys from 'lodash-es/keys.js'
import pick from 'lodash-es/pick.js'
import reverse from 'lodash-es/reverse.js'
import filter from 'lodash-es/filter.js'
import get from 'lodash-es/get.js'
import isEqual from 'lodash-es/isEqual.js'
import cloneDeep from 'lodash-es/cloneDeep.js'
import mapValues from 'lodash-es/mapValues.js'
import difference from 'lodash-es/difference.js'
import sortBy from 'lodash-es/sortBy.js'
import throttle from 'lodash-es/throttle.js'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import isPlainObj from 'wsemi/src/isPlainObj.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import ispint from 'wsemi/src/ispint.mjs'
import dig from 'wsemi/src/dig.mjs'
import domResize from 'w-component-vue/src/js/domResize.mjs'
import 'leaflet/dist/leaflet.css'
import { Icon, ImageOverlay, Path } from 'leaflet'
import { LMap, LTileLayer, LControl, LControlAttribution, LControlZoom, LControlScale, LLayerGroup, LPolyline, LPolygon, LImageOverlay, LWMSTileLayer } from 'vue2-leaflet'
import LwGeoJson from './LwGeoJson.vue'
import LwContour from './LwContour.vue'
import LwPoints from './LwPoints.vue'
import Radios from './Radios.vue'
import Checkboxs from './Checkboxs.vue'
import PopupRegion from './PopupRegion.vue'
import TooltipRegion from './TooltipRegion.vue'
import TextLoc from './TextLoc.vue'
import normalizeZoom, { zoomRange } from '../js/normalizeZoom.mjs'
import { getBaseMapSetting } from '../js/baseMapSetting.mjs'
import pickBaseMaps from '../js/baseMapList.mjs'
import { mergeIcon } from '../js/iconOpts.mjs'
import { descLatLng, needLatLng, toLatLng } from '../js/latLng.mjs'
import createMapMover from '../js/mapMover.mjs'
import readPanel from '../js/panelOpts.mjs'
import raisePaths from '../js/raisePaths.mjs'
import { visibleDef, contourKeys, getSets, findSet, canWrite, isWritable, readSetBase, normImageSet, normShapeSet, normGeojsonSet, normContourSet, copyPointSets, normPointSet, normPoint } from '../js/setOpts.mjs'
import { isNotBlank } from '../js/textOpts.mjs'
import createVectorLayer from '../js/vectorLayer.mjs'


//改變資料後延遲重建之毫秒數, 自第一次改變起算: 父層持續重繪而每次皆給新物件者, 亦須於此時間後更新
let msDelay = 300


//各鍵無效時之說明, 鍵為集合內之鍵名; 警告不含輸入值
let descNested = `must be nested arrays of points, each ${descLatLng.replace('must be ', '')}`
let descBad = {
    image: 'must be an object of a url, finite lngMin and lngMax, and latMin and latMax between -90 and 90, this image is skipped',
    latLngs: `${descNested}, this set is skipped`,
    geojson: 'must be a valid GeoJSON object, this set is skipped',
    points: 'must be points from which contours can be calculated, this set is skipped',
    gradient: 'must be an object of colors with keys between 0 and 1, the default colors are used',
    getColor: 'must be a function, the default colors are used',
    thresholds: 'must be an array of finite numbers, the thresholds are calculated automatically',
    polygonClipOuter: `${descNested}, this key is ignored`,
    polygonsClipInner: `${descNested}, this key is ignored`,
    polygonsContainInner: `${descNested}, this key is ignored`,
    url: 'must be a non-empty string, no layer is created for this base map',
}


//等值線之使用端函數拋錯時之處置
let descThrow = {
    getColor: 'the default color is used',
    legendTextFormater: 'the original text is used',
    legendTextExtra: 'the text is left empty',
}


//圖例文字可用者: 字串(可為空字串)或有限數
function isText(v) {
    return isstr(v) || isenum(v)
}


//無法寫回visible之組, 其顯隱所存之對照表與鍵: 鍵為該元素, 其前之組增減者仍為同一元素, 為弱參考而使自清單移出者不留存; 不是物件者無從分辨, 鍵為其索引
function pickVisibles({ kpObj, kpInd }, set, k) {
    return isobj(set) ? [kpObj, set] : [kpInd, k]
}


/**
 * @vue-prop {Object} opt 輸入資料設定物件，各鍵未給、給null或給無效值時皆取預設而不拋錯，數字鍵可給數字字串(NaN、Infinity、十六進位等寫法無效)；各層設定須為一般物件，類別實例視為未給，惟點集合之points內各點為類別實例者，採用其自有欄位(繼承之鍵不讀取)；顏色之鍵只有空白者取預設，其他文字原樣採用而不檢查是否為有效之顏色；網址之鍵(底圖與影像之url、各圖標來源)去除頭尾空白後使用，只有空白者視為無效
 * @vue-prop {Array} [opt.center=[23.5, 121.1]] 輸入地圖顯示中點陣列，陣列為WGS84[緯度,經度]，緯度須介於-90至90，無效則取預設，使用者移動地圖後之中心會寫回此鍵；opt不可寫入(如凍結)者不寫回亦不拋錯，地圖停在使用者移至之處，其後給予與上次不同之中心才移動，預設[23.5, 121.1]
 * @vue-prop {Number} [opt.zoom=7] 輸入地圖顯示層級整數，可用範圍為1~18，超出範圍則取邊界值，非正整數則取預設，使用者縮放後之層級會寫回此鍵，opt不可寫入者同center，預設7
 * @vue-prop {String} [opt.panelBackgroundColor='rgba(255,255,255,0.95)'] 輸入各顯示資訊區背景顏色字串，未給、不是字串或只有空白者取預設，其他文字原樣採用而不檢查是否為有效之顏色，預設'rgba(255,255,255,0.95)'
 * @vue-prop {Boolean} [opt.panelBaseMaps.show=true] 輸入是否顯示底圖選擇區布林值，預設true
 * @vue-prop {Array} [opt.panelBaseMaps.baseMaps=詳見程式碼] 輸入底圖選擇清單陣列，各元素為底圖設定物件(欄位見下)，面板內為單選，多個底圖之visible皆為true時皆會顯示，而面板選取其中最後一個(疊於最上層者)。給空陣列代表不用底圖，此時不顯示底圖選擇區，亦不請求任何底圖資源；未給或非陣列則沿用現行清單(含空清單)，首次為預設清單；元素不是物件者略過。使用者於面板之改選不寫回此鍵，其後清單內容不變者保留其改選，內容有變者以所給之visible為準；清單內容不變而要回到所給之visible者，於父層之data指派新的陣列即可，於模板或computed內產生者、凍結者則無法與一般重繪分辨，須改變其內容。預設值詳見程式碼的defBaseMaps(免金鑰之公開服務，預設顯示OpenFreeMap(淺灰)；需權杖之服務由使用端自行申請並給網址)。各底圖與WMS依清單順序疊放，排在後面者在上，故WMS疊加層須排在底圖之後，資料圖層恆在其上
 * @vue-prop {String} [opt.panelBaseMaps.baseMaps[i].name=''] 輸入第i個底圖的名稱字串，供面板清單顯示，預設''
 * @vue-prop {String} opt.panelBaseMaps.baseMaps[i].url 輸入第i個底圖的連結字串，未給或非有效字串則不顯示該底圖而保留其面板列，並於主控台警告，不影響其他底圖；依type而異：未給type為圖磚網址樣板，支援{s}、{z}、{x}、{y}；'wms'為服務端點；'style'為MapLibre樣式檔(style JSON)網址
 * @vue-prop {String} [opt.panelBaseMaps.baseMaps[i].type=''] 輸入第i個底圖的來源類型字串，未給代表圖磚，可為'wms'、'style'。'style'為向量底圖，需瀏覽器支援WebGL2，來源標示由服務帶入，attribution與maxzoom不生效，樣式內之球面投影、地形、天空與視角不套用；無法顯示時console.warn一則而資料圖層與面板照常可用，樣式檔或主要來源無法取得者(含單次下載滿30秒未完成)於3、10、30秒後各自動再試一次，其後於移動地圖(距上次嘗試滿30秒)時再試，尚未顯示成功者亦可再次點選該底圖立即重試。預設''
 * @vue-prop {String} [opt.panelBaseMaps.baseMaps[i].layers=''] 輸入第i個底圖(type為'wms')的圖層名稱字串，預設''
 * @vue-prop {Boolean} [opt.panelBaseMaps.baseMaps[i].visible=false] 輸入是否顯示第i個底圖布林值，未顯示者不下載圖資，預設false
 * @vue-prop {Number} [opt.panelBaseMaps.baseMaps[i].opacity=1] 輸入第i個底圖的透明度數字，須介於0至1，預設1
 * @vue-prop {String} [opt.panelBaseMaps.baseMaps[i].colorShade=''] 輸入第i個底圖的色調字串，可為'light'、'dark'，供自動選用玫瑰羅盤圖標之深淺，多個底圖皆顯示時取其中有給者之最後一個(疊於最上層者)，預設''
 * @vue-prop {Number} [opt.panelBaseMaps.baseMaps[i].maxzoom=null] 輸入第i個底圖(圖磚與WMS)服務之最大圖磚層級數字，地圖層級超出時以該級圖磚放大顯示，可給大於等於0之數字或數字字串，小數無條件捨去，其餘視為未給，預設null
 * @vue-prop {String} [opt.panelBaseMaps.baseMaps[i].attribution=null] 輸入第i個底圖(圖磚與WMS)的來源標示字串，可含HTML(顯示前會去除腳本等不安全內容，內容須由使用端自行確認來源)，該底圖顯示時列於地圖左下角，非有效字串視為未給，預設null
 * @vue-prop {String} [opt.panelBaseMaps.position='topleft'] 輸入底圖選擇區位置字串，可選'topleft'、'topright'、'bottomleft'、'bottomright'，預設'topleft'
 * @vue-prop {Number} [opt.panelBaseMaps.width=null] 輸入底圖選擇區寬度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelBaseMaps.maxWidth=null] 輸入底圖選擇區最大寬度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelBaseMaps.height=null] 輸入底圖選擇區高度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelBaseMaps.maxHeight=null] 輸入底圖選擇區最大高度數字，須大於等於0，單位px，預設null
 * @vue-prop {Boolean} [opt.panelBaseMaps.stopWheel=false] 輸入底圖選擇區當過高出現垂直捲軸時，是否可接收捲軸布林值，預設false
 * @vue-prop {Boolean} [opt.panelLabels.show=true] 輸入是否顯示地圖資訊區布林值，預設true
 * @vue-prop {String} [opt.panelLabels.position='topright'] 輸入地圖資訊區位置字串，可選'topleft'、'topright'、'bottomleft'、'bottomright'，預設'topright'
 * @vue-prop {String} [opt.panelLabels.title=''] 輸入地圖資訊區內標題字串，預設''
 * @vue-prop {String} [opt.panelLabels.lng='Longitude'] 輸入地圖資訊區內標注經度字串，預設'Longitude'
 * @vue-prop {String} [opt.panelLabels.lat='Latitude'] 輸入地圖資訊區內標注緯度字串，預設'Latitude'
 * @vue-prop {String} [opt.panelLabels.zoom='Zoom'] 輸入地圖資訊區內標注顯示層級字串，預設'Zoom'
 * @vue-prop {Array} [opt.panelLabels.useItems=['lng','lat','zoom']] 輸入地圖資訊區內呈現項目陣列，各元素給字串，'lng'代表經度，'lat'代表緯度，'zoom'代表顯示層級，其他元素略過，預設['lng','lat','zoom']
 * @vue-prop {Number} [opt.panelLabels.width=null] 輸入地圖資訊區寬度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelLabels.maxWidth=null] 輸入地圖資訊區最大寬度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelLabels.height=null] 輸入地圖資訊區高度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelLabels.maxHeight=null] 輸入地圖資訊區最大高度數字，須大於等於0，單位px，預設null
 * @vue-prop {Boolean} [opt.panelCompassRose.show=false] 輸入是否顯示玫瑰羅盤區布林值，預設false
 * @vue-prop {String} [opt.panelCompassRose.position='topright'] 輸入玫瑰羅盤區位置字串，可選'topleft'、'topright'、'bottomleft'、'bottomright'，預設'topright'
 * @vue-prop {Number} [opt.panelCompassRose.size=120] 輸入玫瑰羅盤區尺寸(長寬)數字，須大於等於0，單位px，預設120
 * @vue-prop {Boolean} [opt.panelCompassRose.withPanel=false] 輸入是否顯示玫瑰羅盤區底部面板布林值，預設false
 * @vue-prop {String} [opt.panelCompassRose.iconSrcLight=詳見程式碼] 輸入淺色系玫瑰羅盤圖標來源字串，可使用base64格式或網址，預設值詳見程式碼
 * @vue-prop {String} [opt.panelCompassRose.iconSrcDark=詳見程式碼] 輸入深色係玫瑰羅盤圖標來源字串，可使用base64格式或網址，預設值詳見程式碼
 * @vue-prop {String} [opt.panelCompassRose.iconSrc=null] 輸入玫瑰羅盤圖標來源字串，若有則直接使用，若為null，此時withPanel為true時使用iconSrcDark，若withPanel為false，再自動依照顯示中最上層之底圖colorShade決定，colorShade為空字串或'light'時使用iconSrcDark，若為'dark'則使用iconSrcLight。預設null
 * @vue-prop {Boolean} [opt.panelZoom.show=true] 輸入是否顯示縮放按鈕區布林值，預設true
 * @vue-prop {String} [opt.panelZoom.position='bottomleft'] 輸入縮放按鈕區位置字串，可選'topleft'、'topright'、'bottomleft'、'bottomright'，預設'bottomleft'
 * @vue-prop {Boolean} [opt.panelScale.show=true] 輸入是否顯示比例尺區布林值，預設true
 * @vue-prop {String} [opt.panelScale.position='bottomright'] 輸入比例尺區位置字串，可選'topleft'、'topright'、'bottomleft'、'bottomright'，預設'bottomright'
 * @vue-prop {Boolean} [opt.panelItems.show=true] 輸入圖層顯隱切換區是否顯示布林值，各列之顯隱與各集合之visible同步，切換後寫回該集合之visible，預設true
 * @vue-prop {String} [opt.panelItems.position='topleft'] 輸入圖層顯隱切換區位置字串，可選'topleft'、'topright'、'bottomleft'、'bottomright'，預設'topleft'
 * @vue-prop {Number} [opt.panelItems.width=null] 輸入圖層顯隱切換區寬度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelItems.maxWidth=null] 輸入圖層顯隱切換區最大寬度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelItems.height=null] 輸入圖層顯隱切換區高度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelItems.maxHeight=null] 輸入圖層顯隱切換區最大高度數字，須大於等於0，單位px，預設null
 * @vue-prop {Boolean} [opt.panelItems.stopWheel=false] 輸入圖層顯隱切換區當過高出現垂直捲軸時，是否可接收捲軸布林值，預設false
 * @vue-prop {Boolean} [opt.panelLegends.show=true] 輸入是否顯示圖例區布林值，預設true
 * @vue-prop {String} [opt.panelLegends.position='bottomright'] 輸入圖例區位置字串，可選'topleft'、'topright'、'bottomleft'、'bottomright'，預設'bottomright'
 * @vue-prop {Number} [opt.panelLegends.width=null] 輸入圖例區寬度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelLegends.maxWidth=300] 輸入圖例區最大寬度數字，須大於等於0，單位px，預設300
 * @vue-prop {Number} [opt.panelLegends.height=null] 輸入圖例區高度數字，須大於等於0，單位px，預設null
 * @vue-prop {Number} [opt.panelLegends.maxHeight=null] 輸入圖例區最大高度數字，須大於等於0，單位px，預設null
 * @vue-prop {Boolean} [opt.panelLegends.stopWheel=false] 輸入圖例區當過高出現垂直捲軸時，是否可接收捲軸布林值，預設false
 * @vue-prop {Array} [opt.pointSets=[]] 輸入點集合陣列，各元素為物件，預設[]
 * @vue-prop {String} [opt.pointSets[i].title=''] 輸入第i個點集合的標題字串，預設為''
 * @vue-prop {String} [opt.pointSets[i].msg=''] 輸入第i個點集合的說明字串，預設為''
 * @vue-prop {Number} [opt.pointSets[i].order=null] 輸入第i個點集合的排序用數字，可為負值與小數，圖層顯隱切換區內有給者由小至大排在未給者之前，預設null
 * @vue-prop {String} [opt.pointSets[i].type='circle'] 輸入第i個點集合的型式字串，可選'circle'(圓點)、'icon'(圖標)，預設'circle'
 * @vue-prop {String} [opt.pointSets[i].lineColor='rgba(255,255,255,1)'] 輸入第i個點集合的框線顏色字串，預設為'rgba(255,255,255,1)'
 * @vue-prop {Number} [opt.pointSets[i].lineWidth=1] 輸入第i個點集合的框線寬度數字，須大於等於0，單位px，預設為1
 * @vue-prop {String} [opt.pointSets[i].fillColor='rgba(0,150,255,0.65)'] 輸入第i個點集合的填充顏色字串，預設為'rgba(0,150,255,0.65)'
 * @vue-prop {Number} [opt.pointSets[i].size=10] 輸入第i個點集合的圓點半徑數字，須大於等於0，單位px，預設10
 * @vue-prop {String} [opt.pointSets[i].iconSrc=詳見程式碼] 輸入第i個點集合的顯示圖標來源字串，可使用base64格式或網址，type為'icon'時使用；iconSrc、iconSize、iconAnchor三者皆須有效才使用自訂圖標，否則一律使用預設圖標，預設為google map的點圖標，預設值詳見程式碼
 * @vue-prop {Array} [opt.pointSets[i].iconSize=[24,40]] 輸入第i個點集合的顯示圖標尺寸陣列，使用[寬,高]，長寬皆須大於0，單位px，任一無效則整個陣列視為未給，預設[24,40]
 * @vue-prop {Array} [opt.pointSets[i].iconAnchor=[12,40]] 輸入第i個點集合的顯示圖標的實際定位位置陣列，由圖標左上角代表實際定位點起算，往左移動為+x，往上移動為+y，x與y單位px，需給予[x,y]，任一無效則整個陣列視為未給，使用自訂圖標時須給予，預設圖標為[12,40]
 * @vue-prop {Array} [opt.pointSets[i].popupAnchor=[0,-iconSize[1]/1.5]] 輸入第i個點集合的顯示popup或tooltip時的指向位置陣列，由實際定位點起算，往右移動為+x，往下移動為+y，x與y單位px，需給予[x,y]，任一無效則整個陣列視為未給，自訂圖標預設[0,-iconSize[1]/1.5]，預設圖標為[0,-16]；圖標之popup實際位移為所給值之兩倍(Leaflet之圖標與popup各加一次，預設值即依此調校)，tooltip為一倍再加tooltipAnchor；圓點不使用此鍵，popup與tooltip皆固定為[0,-size/1.5]
 * @vue-prop {Array} [opt.pointSets[i].tooltipAnchor=[0,-iconSize[1]/1.5]] 輸入第i個點集合的圖標顯示tooltip時另加的指向位置陣列，格式同popupAnchor，自訂圖標預設[0,-iconSize[1]/1.5]，預設圖標為[0,-40/3.5]；圓點不使用此鍵
 * @vue-prop {Boolean} [opt.pointSets[i].visible=true] 輸入是否顯示第i個點集合布林值，預設為true
 * @vue-prop {Array} [opt.pointSets[i].points=[]] 輸入第i個點集合的各點數據陣列，各元素為物件或為緯經度陣列，也就是[{p1},{p2},...]或是[[p1lat,p1lng],[p2lat,p2lng],...]，預設為[]
 * @vue-prop {String} [opt.pointSets[i].points[j].title=''] 輸入第i個點集合的第j個點的標題字串，預設為''
 * @vue-prop {String} [opt.pointSets[i].points[j].msg=''] 輸入第i個點集合的第j個點的說明字串，預設為''
 * @vue-prop {String} [opt.pointSets[i].points[j].type=該集合之type] 輸入第i個點集合的第j個點的型式字串，可選'circle'、'icon'，未給或無效則沿用該集合之type
 * @vue-prop {String} [opt.pointSets[i].points[j].lineColor=該集合之lineColor] 輸入第i個點集合的第j個點的框線顏色字串，未給或無效則沿用該集合之lineColor
 * @vue-prop {Number} [opt.pointSets[i].points[j].lineWidth=該集合之lineWidth] 輸入第i個點集合的第j個點的框線寬度數字，須大於0，單位px，未給或無效則沿用該集合之lineWidth
 * @vue-prop {String} [opt.pointSets[i].points[j].fillColor=該集合之fillColor] 輸入第i個點集合的第j個點的填充顏色字串，未給或無效則沿用該集合之fillColor
 * @vue-prop {Number} [opt.pointSets[i].points[j].size=該集合之size] 輸入第i個點集合的第j個點的圓點半徑數字，須大於0，單位px，未給或無效則沿用該集合之size
 * @vue-prop {String|Number} [opt.pointSets[i].points[j].id='pointSet-i-point-j'] 輸入第i個點集合的第j個點的識別字串或數字，供popupFeatureById等指定該點，空字串與其他型別則取預設；折線與多邊形集合亦可給id，預設為'polylineSet-i'與'polygonSet-i'
 * @vue-prop {Number} [opt.pointSets[i].points[j].zIndexOffset=null] 輸入第i個點集合的第j個點的疊放次序調整數字，值較大者在上，type為'icon'時使用，預設null
 * @vue-prop {Array} [opt.pointSets[i].points[j].latLng=[]] 輸入第i個點集合的第j個點的緯經度座標陣列，也就是給予[lat,lng]，lat須介於-90至90，可為數字字串；未給者不顯示，無效者不顯示並於主控台警告(每個集合合計一則)，皆不影響其他點，預設[]
 * @vue-prop {String} [opt.pointSets[i].points[j].iconSrc=詳見程式碼] 輸入第i個點集合的第j個點的顯示圖標來源字串，可使用base64格式或網址，type為'icon'時使用；iconSrc、iconSize、iconAnchor三者皆須有效才使用自訂圖標，否則一律使用預設圖標；未給或無效之鍵各自沿用該集合之值，預設為google map的點圖標，預設值詳見程式碼
 * @vue-prop {Array} [opt.pointSets[i].points[j].iconSize=[24,40]] 輸入第i個點集合的第j個點的顯示圖標尺寸陣列，使用[寬,高]，長寬皆須大於0，單位px，任一無效則整個陣列視為未給，預設[24,40]
 * @vue-prop {Array} [opt.pointSets[i].points[j].iconAnchor=[12,40]] 輸入第i個點集合的第j個點的顯示圖標的實際定位位置陣列，由圖標左上角代表實際定位點起算，往左移動為+x，往上移動為+y，x與y單位px，需給予[x,y]，任一無效則整個陣列視為未給，使用自訂圖標時須給予，預設圖標為[12,40]
 * @vue-prop {Array} [opt.pointSets[i].points[j].popupAnchor=[0,-iconSize[1]/1.5]] 輸入第i個點集合的第j個點的顯示popup或tooltip時的指向位置陣列，由實際定位點起算，往右移動為+x，往下移動為+y，x與y單位px，需給予[x,y]，任一無效則整個陣列視為未給，自訂圖標預設[0,-iconSize[1]/1.5]，預設圖標為[0,-16]；圖標之popup實際位移為所給值之兩倍(Leaflet之圖標與popup各加一次，預設值即依此調校)，tooltip為一倍再加tooltipAnchor；圓點不使用此鍵，popup與tooltip皆固定為[0,-size/1.5]
 * @vue-prop {Array} [opt.pointSets[i].points[j].tooltipAnchor=[0,-iconSize[1]/1.5]] 輸入第i個點集合的第j個點的圖標顯示tooltip時另加的指向位置陣列，格式同popupAnchor，自訂圖標預設[0,-iconSize[1]/1.5]，預設圖標為[0,-40/3.5]；圓點不使用此鍵
 * @vue-prop {Function} [opt.pointSetsClick=function(){}] 輸入全域點集合的click呼叫函數，可給予函數接收點擊事件，預設為function(){}
 * @vue-prop {Array} [opt.polylineSets=[]] 輸入折線集合陣列，各元素為物件，預設[]
 * @vue-prop {String} [opt.polylineSets[i].title=''] 輸入第i個折線集合的標題字串，預設為''
 * @vue-prop {String} [opt.polylineSets[i].msg=''] 輸入第i個折線集合的說明字串，預設為''
 * @vue-prop {Number} [opt.polylineSets[i].order=null] 輸入第i個折線集合的排序用數字，可為負值與小數，圖層顯隱切換區內有給者由小至大排在未給者之前，預設null
 * @vue-prop {String} [opt.polylineSets[i].lineColor='rgba(0,150,255,1)'] 輸入第i個折線集合的框線顏色字串，預設為'rgba(0,150,255,1)'
 * @vue-prop {String} [opt.polylineSets[i].lineColorHover=lineColor] 輸入滑鼠移入時第i個折線集合的框線顏色字串，未給或無效則同lineColor
 * @vue-prop {Number} [opt.polylineSets[i].lineWidth=3] 輸入第i個折線集合的框線寬度數字，須大於等於0，單位px，預設為3
 * @vue-prop {Number} [opt.polylineSets[i].lineWidthHover=lineWidth] 輸入滑鼠移入時第i個折線集合的框線寬度數字，須大於等於0，單位px，未給或無效則同lineWidth
 * @vue-prop {Array} [opt.polylineSets[i].latLngs=[]] 輸入第i個折線集合的數據陣列，可使用polyline或multiPolyline，各點座標為[lat,lng]，lat須介於-90至90，可為數字字串；任一頂點無效則不顯示該組而保留其面板列，並於主控台警告，不影響其他組，預設[]
 * @vue-prop {Function} [opt.polylineSetsClick=function(){}] 輸入全域折線集合的click呼叫函數，可給予函數接收點擊事件，預設為function(){}
 * @vue-prop {Boolean} [opt.polylineSets[i].visible=true] 輸入是否顯示第i個折線集合布林值，預設為true
 * @vue-prop {Array} [opt.polygonSets=[]] 輸入多邊形集合陣列，各元素為物件，預設[]
 * @vue-prop {String} [opt.polygonSets[i].title=''] 輸入第i個多邊形集合的標題字串，預設為''
 * @vue-prop {String} [opt.polygonSets[i].msg=''] 輸入第i個多邊形集合的說明字串，預設為''
 * @vue-prop {Number} [opt.polygonSets[i].order=null] 輸入第i個多邊形集合的排序用數字，可為負值與小數，圖層顯隱切換區內有給者由小至大排在未給者之前，預設null
 * @vue-prop {String} [opt.polygonSets[i].lineColor='rgba(0,150,255,1)'] 輸入第i個多邊形集合的框線顏色字串，預設為'rgba(0,150,255,1)'
 * @vue-prop {String} [opt.polygonSets[i].lineColorHover=lineColor] 輸入滑鼠移入時第i個多邊形集合的框線顏色字串，未給或無效則同lineColor
 * @vue-prop {Number} [opt.polygonSets[i].lineWidth=3] 輸入第i個多邊形集合的框線寬度數字，須大於等於0，單位px，預設為3
 * @vue-prop {Number} [opt.polygonSets[i].lineWidthHover=lineWidth] 輸入滑鼠移入時第i個多邊形集合的框線寬度數字，須大於等於0，單位px，未給或無效則同lineWidth
 * @vue-prop {String} [opt.polygonSets[i].fillColor='rgba(0,150,255,0.25)'] 輸入第i個多邊形集合的填充顏色字串，預設為'rgba(0,150,255,0.25)'
 * @vue-prop {String} [opt.polygonSets[i].fillColorHover=fillColor] 輸入滑鼠移入時第i個多邊形集合的填充顏色字串，未給或無效則同fillColor
 * @vue-prop {Array} [opt.polygonSets[i].latLngs=[]] 輸入第i個多邊形集合的數據陣列，可使用polygon或multiPolygon，各點座標為[lat,lng]，lat須介於-90至90，可為數字字串；任一頂點無效則不顯示該組而保留其面板列，並於主控台警告，不影響其他組，預設[]
 * @vue-prop {Function} [opt.polygonSetsClick=function(){}] 輸入全域多邊形集合的click呼叫函數，可給予函數接收點擊事件，預設為function(){}
 * @vue-prop {Boolean} [opt.polygonSets[i].visible=true] 輸入是否顯示第i個多邊形集合布林值，預設為true
 * @vue-prop {Array} [opt.geojsonSets=[]] 輸入geojson集合陣列，各元素為物件，預設[]
 * @vue-prop {String} [opt.geojsonSets[i].title=''] 輸入第i個geojson集合的標題字串，預設為''
 * @vue-prop {String} [opt.geojsonSets[i].msg=''] 輸入第i個geojson集合的說明字串，預設為''
 * @vue-prop {Number} [opt.geojsonSets[i].order=null] 輸入第i個geojson集合的排序用數字，可為負值與小數，圖層顯隱切換區內有給者由小至大排在未給者之前，預設null
 * @vue-prop {String} [opt.geojsonSets[i].lineColor='rgba(0,150,255,1)'] 輸入第i個geojson集合的框線顏色字串，預設為'rgba(0,150,255,1)'
 * @vue-prop {String} [opt.geojsonSets[i].lineColorHover=lineColor] 輸入滑鼠移入時第i個geojson集合的框線顏色字串，未給或無效則同lineColor
 * @vue-prop {Number} [opt.geojsonSets[i].lineWidth=3] 輸入第i個geojson集合的框線寬度數字，須大於等於0，單位px，預設為3
 * @vue-prop {Number} [opt.geojsonSets[i].lineWidthHover=lineWidth] 輸入滑鼠移入時第i個geojson集合的框線寬度數字，須大於等於0，單位px，未給或無效則同lineWidth
 * @vue-prop {String} [opt.geojsonSets[i].fillColor='rgba(0,150,255,0.25)'] 輸入第i個geojson集合的填充顏色字串，預設為'rgba(0,150,255,0.25)'
 * @vue-prop {String} [opt.geojsonSets[i].fillColorHover=fillColor] 輸入滑鼠移入時第i個geojson集合的填充顏色字串，未給或無效則同fillColor
 * @vue-prop {Object} [opt.geojsonSets[i].geojson={}] 輸入第i個geojson集合的數據物件，各點座標依GeoJSON標準為[經度,緯度]；{}與null為不顯示，結構或座標無效則不顯示該組而保留其面板列，並於主控台警告，不影響其他組，預設{}
 * @vue-prop {Function} [opt.geojsonSetsClick=function(){}] 輸入全域geojson集合的click呼叫函數，可給予函數接收點擊事件，預設為function(){}
 * @vue-prop {Boolean} [opt.geojsonSets[i].visible=true] 輸入是否顯示第i個geojson集合布林值，預設為true
 * @vue-prop {Array} [opt.contourSets=[]] 輸入等值線集合陣列，各元素為物件，預設[]
 * @vue-prop {String} [opt.contourSets[i].title=''] 輸入第i個等值線集合的標題字串，顯示於圖層顯隱切換區與圖例，皆以文字顯示，預設為''
 * @vue-prop {String} [opt.contourSets[i].msg=''] 輸入第i個等值線集合的說明字串，預設為''
 * @vue-prop {Number} [opt.contourSets[i].order=null] 輸入第i個等值線集合的排序用數字，可為負值與小數，圖層顯隱切換區內有給者由小至大排在未給者之前，預設null
 * @vue-prop {Object} [opt.contourSets[i].gradient=詳見程式碼] 輸入第i個等值線集合的色階(color map)設定物件，鍵範圍0至1，值為對應之顏色(具名色、#rrggbb、rgb、rgba、hsl等)，於各鍵之間則採用內插取色，首末兩鍵之外取該鍵之顏色；任一鍵或顏色無效則整個取預設並於主控台警告，預設值詳見程式碼
 * @vue-prop {Function} [opt.contourSets[i].getColor=null] 輸入第i個等值線集合的顏色函數，傳入物件{ defaultColor, k, n, polygonSet }，defaultColor為由gradient所得之顏色，k為由低至高之色階序號(自0起算)，n為最末色階之序號，polygonSet為該色階之資料；須回傳顏色字串，回傳非有效字串或拋錯則取defaultColor(拋錯另於主控台警告)；給予非函數則取預設並警告，預設null
 * @vue-prop {String} [opt.contourSets[i].lineColor=''] 輸入第i個等值線集合的框線顏色字串，若不輸入則預設為gradient內插所得顏色，預設為''
 * @vue-prop {String} [opt.contourSets[i].lineColorHover=''] 輸入滑鼠移入時第i個等值線集合的框線顏色字串，若不輸入則預設為gradient內插所得顏色，預設為''
 * @vue-prop {Number} [opt.contourSets[i].lineWidth=1] 輸入第i個等值線集合的框線寬度數字，須大於等於0，單位px，預設為1
 * @vue-prop {Number} [opt.contourSets[i].lineWidthHover=3] 輸入滑鼠移入時第i個等值線集合的框線寬度數字，須大於等於0，單位px，預設為3
 * @vue-prop {Number} [opt.contourSets[i].fillOpacity=0.2] 輸入第i個等值線集合的填充透明度數字，須介於0至1，預設為0.2
 * @vue-prop {Number} [opt.contourSets[i].fillOpacityHover=0.5] 輸入滑鼠移入時第i個等值線集合的填充透明度數字，須介於0至1，預設為0.5
 * @vue-prop {Boolean} [opt.contourSets[i].changeStyleWhenHover=true] 輸入第i個等值線集合的是否使用滑鼠移入時切換style效果布林值，非布林值則取預設，預設true
 * @vue-prop {Number} [opt.contourSets[i].legendNumDig=null] 輸入第i個等值線集合的對圖例內數字取小數位數，須為0至100之整數，null代表不取，預設null
 * @vue-prop {Function} [opt.contourSets[i].legendTextFormater=null] 輸入第i個等值線集合的對圖例內各色階的文字內容產生函數，傳入物件{ low, up, legends, index }，low與up為該色階之下限與上限(已依legendNumDig取位)，legends為各色階之資料陣列，index為該色階於legends之序號；須回傳物件{ low, up, delimiter }，各為顯示用之html內容或數字，外來文字須先跳脫，delimiter為兩者間之分隔文字；未回傳之欄、非字串或數字之欄與函數拋錯者(另於主控台警告)維持原文字，delimiter之原文字為'-'；null代表不取，預設null
 * @vue-prop {Function} [opt.contourSets[i].legendTextExtra=null] 輸入第i個等值線集合的對圖例內各色階的文字提供額外文字函數，傳入物件{ k, n, polygonSet }，k為由低至高之色階序號(自0起算)，n為色階數，polygonSet為該色階之資料；須回傳html內容或數字，外來文字須先跳脫，其餘與拋錯者(另於主控台警告)不顯示，預設null
 * @vue-prop {String} [opt.contourSets[i].legendMsg=''] 輸入第i個等值線集合於圖例標題下之說明字串，以HTML顯示，外來文字須先跳脫，預設''
 * @vue-prop {Array} [opt.contourSets[i].polygonClipOuter=[]] 輸入第i個等值線集合的剔除以外之多邊形(polygon，深度為2，例如[[p1lat,p1lng],[p2lat,p2lng],...])陣列，頂點可為數字字串，任一頂點無效則視為未給並於主控台警告，預設[]
 * @vue-prop {Array} [opt.contourSets[i].polygonsClipInner=[]] 輸入第i個等值線集合的剔除以內之複數多邊形(multi-polygon，深度為3，例如[[[p1lat,p1lng]],[[p2lat,p2lng]],...])陣列，無效之處置同polygonClipOuter，預設[]
 * @vue-prop {Array} [opt.contourSets[i].polygonsContainInner=[]] 輸入第i個等值線集合的保留以內之複數多邊形(multi-polygon，深度為3，例如[[[p1lat,p1lng]],[[p2lat,p2lng]],...])陣列，無效之處置同polygonClipOuter，預設[]
 * @vue-prop {Array} [opt.contourSets[i].thresholds=[]] 輸入第i個等值線集合的用等值線門檻值陣列，各元素為有限數或數字字串，不須依序給予；給予空陣列則自動計算各線門檻值，任一元素無效亦同並於主控台警告，預設[]
 * @vue-prop {Array} [opt.contourSets[i].points=[]] 輸入第i個等值線集合的數據陣列，各元素為[緯度,經度,數值]，並自動基於三角網格技術計算等值線；夾雜之無效點自動剔除，無法計算者(如有效點不足3點、數值皆相同，或所給之門檻值、裁切多邊形與數據無交集)不顯示色帶而保留其面板列，並於主控台警告，不影響其他圖層，預設[]
 * @vue-prop {Function} [opt.contourSetsClick=function(){}] 輸入全域等值線集合的click呼叫函數，可給予函數接收點擊事件，預設為function(){}
 * @vue-prop {Boolean} [opt.contourSets[i].visible=false] 輸入是否顯示第i個等值線集合布林值，預設為false
 * @vue-prop {Array} [opt.imageSets=[]] 輸入影像集合陣列，各元素為物件，預設[]
 * @vue-prop {String} [opt.imageSets[i].title=''] 輸入第i個影像集合的標題字串，預設為''
 * @vue-prop {String} [opt.imageSets[i].msg=''] 輸入第i個影像集合的說明字串，預設為''
 * @vue-prop {Number} [opt.imageSets[i].order=null] 輸入第i個影像集合的排序用數字，可為負值與小數，圖層顯隱切換區內有給者由小至大排在未給者之前，預設null
 * @vue-prop {Object} [opt.imageSets[i].image={}] 輸入第i個影像集合的影像物件，含url(影像網址或base64字串)與四至lngMin、lngMax、latMin、latMax(經度為有限數，緯度介於-90至90，可為數字字串)，五者皆為必要，任一未給或無效則不顯示該影像而保留其面板列，並於主控台警告，不影響其他影像，預設{}
 * @vue-prop {Boolean} [opt.imageSets[i].visible=false] 輸入是否顯示第i個影像集合布林值，預設為false
 * @vue-event {Number} attrib-height - 左下角來源標示行之實際高度改變時送出，值為高度(px)，折行時為多行之高，初始即為0者不送，供疊在地圖上之自有面板讓位；處理函數內可直接改變其他元素之位置與尺寸，使該行之高度又改變者，於下一次重繪後再送出改變後之高度，每次重繪最多送一次，元件銷毀後不再送出
 */
export default {
    directives: {
        domresize: domResize(),
    },
    components: {
        LMap,
        LTileLayer,
        LControl,
        LControlAttribution,
        LControlZoom,
        LControlScale,
        LLayerGroup,
        LPolyline,
        LPolygon,
        LImageOverlay,
        LWMSTileLayer,
        LwGeoJson,
        LwContour,
        LwPoints,
        Radios,
        Checkboxs,
        PopupRegion,
        TooltipRegion,
        TextLoc,
    },
    props: {
        opt: {
            type: Object,
            default: () => ({}),
        },
    },
    data: function() {
        return {

            wats: [],

            viewInit: {}, //建立地圖時之center與zoom, 其後不再變更: l-map監看兩者而各自移動地圖, 會與mapMover互相中斷
            center: [], //最近一次自opt取得或寫回opt之center
            zoom: null, //最近一次自opt取得或寫回opt之zoom, 並供地圖資訊區顯示
            zoomRange: zoomRange, //層級可用範圍, 同時給予地圖(l-map之min-zoom與max-zoom)與changeOpt之正規化, 範圍只有一個出處
            panelBackgroundColor: '',
            panelCompassRose: {},
            panelZoom: {},
            panelScale: {},
            panelBaseMaps: {},
            panelItems: {},
            panelLabels: {},
            panelLegends: {},
            showLoc: {
                lat: '',
                lng: '',
            },

            imageSets: [],
            pointSets: [],
            polylineSets: [],
            polygonSets: [],
            geojsonSets: [],
            contourSets: [],

            items: [],
        }
    },
    beforeCreate: function() {
        //不需響應之內部狀態, 於此建立而不放data: 資料量大時不必逐一監看

        let vo = this

        vo.mover = null //地圖之移動, 見mapMover
        vo.viewGiven = {} //上次自opt取得之center與zoom, 見changeOpt
        vo.baseMapsGiven = {} //上次自opt取得之底圖清單, 見changePanelBaseMaps
        vo.setsEff = {} //各型集合上次處理之內容(不含visible)
        vo.setsBuilt = {} //各型集合上次重建時opt內之各元素, 其索引即內部集合之索引
        vo.pointSetsNorm = [] //各點集合上次正規化之結果, 供沒變之點沿用, 見changePointSets
        vo.visibles = {} //各型集合內無法寫回visible者之顯隱, 見getVisibles
        vo.setsOfItem = new WeakMap() //圖層面板各列所對應之集合, 見changeItems
        vo.bads = {} //各型集合與底圖各筆已警告之訊息, 見warnBad
        vo.isBadVisible = false //modifyItemsVisible是否已警告過

        //各型集合各自延遲重建, 已排定者不因再次改變而重新計時, 執行時讀當下之opt
        vo.runs = mapValues(visibleDef, (v, type) => {
            return throttle(() => vo.changeSets(type), msDelay, { leading: false })
        })

    },
    created: function() {
        // console.log('created')

        let vo = this

        //opt之各集合另行監看, 此處不讀取而不重複走訪其資料
        vo.wats.push(vo.$watch(() => pick(vo.opt, difference(keys(vo.opt), keys(visibleDef))), () => {
            vo.changeOpt()
        }, { immediate: true, deep: true }))

    },
    mounted: function() {
        // console.log('mounted')

        let vo = this

        each(visibleDef, (v, type) => {
            vo.wats.push(vo.$watch(`opt.${type}`, vo.runs[type], { immediate: true, deep: true }))
        })

    },
    beforeDestroy: function() {
        // console.log('beforeDestroy')

        let vo = this

        //unwatch
        each(vo.wats, (wat) => {
            wat()
        })

        //cancel, 已排定之重建
        each(vo.runs, (run) => {
            run.cancel()
        })

        //stop, 子元件(含地圖)於此之後才移除
        //由移動途中之事件處理函數移除元件者, Leaflet其後仍送出moveend, vue2-leaflet據以延後執行者會讀取已移除之地圖
        let mover = vo.getMover()
        if (mover) {
            vo.getMapObject().off('moveend', vo.$refs.lmap.debouncedMoveEndHandler)
            mover.stop()
        }

    },
    computed: {

        baseMapColorShade: function() {
            let vo = this

            //baseMaps
            let baseMaps = get(vo, 'panelBaseMaps.baseMaps', [])
            // console.log('baseMaps', baseMaps)

            //colorShade, 清單後者疊於前者之上, 故取有給深淺之可見者中之最後一個
            let baseMap = findLast(baseMaps, (v) => v.visible && isestr(v.colorShade))
            // console.log('baseMap', baseMap)

            return get(baseMap, 'colorShade', '')
        },

        useIconCompassRose: function() {
            let vo = this

            //panel
            let panel = vo.panelCompassRose

            //iconSrc
            if (isestr(panel.iconSrc)) {
                return panel.iconSrc
            }

            //有底部面板或底圖非深色者用深色圖標
            if (panel.withPanel || vo.baseMapColorShade !== 'dark') {
                return panel.iconSrcDark
            }

            return panel.iconSrcLight
        },

        baseMapSettings: function() {
            //各底圖之圖層設定, 鍵同baseMaps之索引; 以computed快取, 因滑鼠移動即會使整個元件重繪, 不可每次重算
            let vo = this
            let kp = {}
            each(vo.panelBaseMaps.baseMaps, (baseMap, kbaseMap) => {
                kp[kbaseMap] = getBaseMapSetting(baseMap, kbaseMap)
            })
            return kp
        },

    },
    methods: {

        createVectorLayer,

        resize: function(msg) {
            // console.log('methods resize', msg)

            let vo = this

            //mapObject
            let mapObject = vo.getMapObject()

            //check
            if (!iseobj(mapObject)) {
                return
            }

            //invalidateSize
            mapObject.invalidateSize()
            // console.log('invalidateSize')

            //resume, 移動途中改變尺寸時動畫之終點會偏移, 須重新移動至目標
            vo.getMover().resume()

        },

        watchCredit: function(mapObject) {
            // console.log('methods watchCredit')

            let vo = this

            //el, 來源標示(左下角)與右下角之面板
            let elMap = mapObject.getContainer()
            let elCredit = mapObject.attributionControl.getContainer()
            let elRight = elMap.querySelector('.leaflet-bottom.leaflet-right')

            //sendHeight, 高度與上次所送者不同才送出attrib-height, 初始視為0
            //以計時器延後: 處理函數若於ResizeObserver之回呼內改變其他元素尺寸, 瀏覽器會發出錯誤; 同一輪內多次改變亦只送最後一次
            //送出後高度又與所送者不同, 為處理函數所致, 於下一次重繪後再檢查: 改回原高度者ResizeObserver不會再通知
            let sent = 0
            let timer = null
            let frame = null
            let stopped = false
            let sendHeight = () => {
                clearTimeout(timer)
                timer = setTimeout(() => {
                    let h = elCredit.offsetHeight
                    if (h === sent) {
                        return
                    }
                    sent = h
                    vo.$emit('attrib-height', h)
                    if (!stopped && elCredit.offsetHeight !== h) {
                        frame = requestAnimationFrame(sendHeight)
                    }
                }, 0)
            }

            //ob, 地圖較窄而兩者會重疊時, 右下角上移來源標示之高度, 不重疊時位置不變
            let ob = new ResizeObserver(() => {
                let b = elCredit.offsetWidth + elRight.offsetWidth > elMap.clientWidth
                elRight.style.marginBottom = b ? `${elCredit.offsetHeight}px` : ''
                sendHeight()
            })
            each([elMap, elCredit, elRight], (el) => {
                ob.observe(el)
            })

            //push
            vo.wats.push(() => {
                stopped = true
                ob.disconnect()
                clearTimeout(timer)
                cancelAnimationFrame(frame)
            })

        },

        watchOrder: function(mapObject) {
            // console.log('methods watchOrder')

            let vo = this

            //getLayer, 點集合由其元件整組依清單次序移到最上, 其餘為圖層群組
            let getLayer = (type, k) => {
                return get(vo.$refs, [`group:${type}:${k}`, 0, type === 'pointSet' ? 'layers' : 'mapObject'])
            }

            //kinds, 影像與圖形各自重排(分屬圖元素與畫布), 各型依模板之次序
            let kinds = [
                { cls: ImageOverlay, types: ['imageSet'], waiting: false },
                { cls: Path, types: ['contourSet', 'geojsonSet', 'polygonSet', 'polylineSet', 'pointSet'], waiting: false },
            ]

            //add, 新加入之圖徵畫於最上, 疊放次序會隨改變之先後而異; 同一輪內全部加入後重排一次, 畫布於其後之重繪才畫出
            let add = (ev) => {
                let kind = find(kinds, (v) => ev.layer instanceof v.cls)
                if (!kind || kind.waiting) {
                    return
                }
                kind.waiting = true
                vo.$nextTick(() => {
                    kind.waiting = false
                    raisePaths(filter(flatMap(kind.types, (type) => map(vo[`${type}s`], (v, k) => getLayer(type, k)))))
                })
            }
            mapObject.on('layeradd', add)

            //push
            vo.wats.push(() => {
                mapObject.off('layeradd', add)
            })

        },

        handleWheelPanelBaseMaps: function(e) {
            // console.log('methods handleWheelPanelBaseMaps', e)

            let vo = this

            //禁止滾輪事件
            if (vo.panelBaseMaps.stopWheel) {
                e.stopPropagation()
                // e.preventDefault()
            }

        },

        handleWheelPanelItems: function(e) {
            // console.log('methods handleWheelPanelItems', e)

            let vo = this

            //禁止滾輪事件
            if (vo.panelItems.stopWheel) {
                e.stopPropagation()
                // e.preventDefault()
            }

        },

        handleWheelPanelLegends: function(e) {
            // console.log('methods handleWheelPanelLegends', e)

            let vo = this

            //禁止滾輪事件
            if (vo.panelLegends.stopWheel) {
                e.stopPropagation()
                // e.preventDefault()
            }

        },

        changePanelBaseMaps: function() {
            // console.log('methods changePanelBaseMaps')

            let vo = this

            //baseMaps, 現行清單之顯隱包含使用者已切換指定之底圖, 使用端未給清單時沿用
            let { opt } = vo
            let now = vo.panelBaseMaps.baseMaps
            let { baseMaps, bads } = pickBaseMaps(opt, now)
            let give = bads ? opt.panelBaseMaps.baseMaps : null

            //warnBads, 沿用現行清單者已警告過
            if (give) {
                vo.keepBads('panelBaseMaps.baseMaps', size(give))
                each(give, (v, k) => {
                    vo.warnBads('panelBaseMaps.baseMaps', k, ['url'], bads.includes(k) ? ['url'] : [])
                })
            }

            //check, 使用端所給之清單沒變者沿用現行清單, 使用者之改選才不被蓋掉; 內容有變, 或內容相同而於父層資料指派了新陣列(重設)者以所給為準
            //父層資料內之陣列為響應式而有__ob__; 模板與computed每次重繪皆產生新陣列, 不為響應式, 不視為重設
            let given = vo.baseMapsGiven
            vo.baseMapsGiven = give ? { give, baseMaps } : {}
            if (give && isEqual(given.baseMaps, baseMaps) && (give === given.give || !give.__ob__)) {
                baseMaps = now
            }

            //panelBaseMaps
            let panelBaseMaps = {
                ...readPanel(opt, 'panelBaseMaps'),
                baseMaps,
            }
            // console.log('panelBaseMaps', panelBaseMaps)

            //save
            if (!isEqual(vo.panelBaseMaps, panelBaseMaps)) {
                vo.panelBaseMaps = panelBaseMaps
            }

        },

        selectBaseMap: function(ind) {
            // console.log('methods selectBaseMap', ind)

            let vo = this

            //mapObject
            let mapObject = vo.getMapObject()

            //layers, 點選前已顯示之向量底圖
            let layers = filter(map(vo.$refs.refVectorLayers, 'mapObject'), (layer) => mapObject.hasLayer(layer))

            //changePanelBaseMaps, opt之監看於下一個微任務才執行, 同一輪內先換清單再點選者須先套用新清單
            vo.changePanelBaseMaps()

            //check, 新清單較短
            let baseMaps = vo.panelBaseMaps.baseMaps
            if (ind >= size(baseMaps)) {
                return
            }

            //單選
            vo.panelBaseMaps.baseMaps = map(baseMaps, (v, k) => {
                return { ...v, visible: k === ind }
            })

            //nextTick, 待切換後仍顯示者即為再次點選, 先前無法顯示者會重新嘗試
            vo.$nextTick(() => {
                each(layers, (layer) => {
                    layer.reselect()
                })
            })

        },

        countVisible: function(arr) {
            let i = 0
            each(arr, (v) => {
                if (v.visible) {
                    i++
                }
            })
            return i
        },

        getMover: function() {
            // console.log('methods getMover')

            let vo = this

            //mapObject
            let mapObject = vo.getMapObject()

            //create, 地圖建立後才有
            if (!vo.mover && iseobj(mapObject)) {
                vo.mover = createMapMover(mapObject)
            }

            return vo.mover
        },

        readView: function() {
            // console.log('methods readView')

            let vo = this

            //zoom, 非正整數取預設值, 並夾於可用範圍
            let zoom = normalizeZoom(get(vo, 'opt.zoom', null))

            //center
            let center = get(vo, 'opt.center', null)
            center = (size(center) === 2 && toLatLng(center)) || [23.5, 121.1]

            return { center, zoom }
        },

        writeOpt: function(key, v) {
            // console.log('methods writeOpt', key, v)

            let vo = this

            //check, opt可為null, 凍結或唯讀者不寫入
            let { opt } = vo
            if (!isobj(opt) || !canWrite(opt, key)) {
                return
            }

            //強制修改外部opt數據, 否則因內部切換而外部數據沒變更時, 會無法偵測變動; 未宣告該鍵者須用$set才能使外部得知
            vo.$set(opt, key, v)

            //viewGiven, opt為父層資料(響應式而有__ob__)者, 其後讀到者即為寫回之值; 模板與computed產生者, 父層重繪時又為原值, 故不更新
            if (opt.__ob__) {
                vo.viewGiven[key] = vo.readView()[key]
            }

        },

        updateZoom: function(v) {
            // console.log('methods updateZoom', v)

            let vo = this

            //check, 雙指縮放途中與使用端自行呼叫flyTo而被打斷者為非整數層級, 寫回會被正規化為預設層級而套回地圖, 故不寫回
            if (!ispint(v)) {
                return
            }

            //check, 移動途中不寫回, 到位後會再收到
            if (vo.getMover().isMoving()) {
                return
            }

            //zoom, 須先於寫回: changeOpt以此判斷是否由外部變更, 相同者不再移動地圖
            vo.zoom = v
            vo.writeOpt('zoom', v)

        },

        updateCenter: function(v) {
            // console.log('methods updateCenter', v)

            let vo = this

            //check, 移動、雙指縮放與拖曳途中不寫回, 到位後會再收到
            if (vo.getMover().isMoving()) {
                return
            }

            //zoom與center常會同時設定, 但外部變更時可能僅只有一個如zoom, 若內部有先變更另一個如center, 但此時外部數據的center沒變更的話, 就會導致外部給予zoom時又重傳舊的center進來, 造成使用者平移的操作被重設, 故center也需要由內部同步變更至外部
            //vo.center須先於寫回: changeOpt以此判斷是否由外部變更, 相同者不再移動地圖
            let center = [v.lat, v.lng]
            vo.center = center
            if (!isEqual(get(vo, 'opt.center'), center)) {
                vo.writeOpt('center', [...center])
            }

        },

        changeOpt: function() {
            // console.log('methods changeOpt')

            let vo = this

            //panelBackgroundColor
            let panelBackgroundColor = get(vo, 'opt.panelBackgroundColor', null)
            if (!isNotBlank(panelBackgroundColor)) {
                panelBackgroundColor = 'rgba(255,255,255,0.95)'
            }
            vo.panelBackgroundColor = panelBackgroundColor

            //center, zoom, 與上次所給不同才是使用端之變更: 寫不回opt者(凍結者、模板內之物件), 其後仍給原值而地圖已移動; 與地圖現況相同者亦不移動
            let given = vo.viewGiven
            let { center, zoom } = vo.viewGiven = vo.readView()
            let bCenter = !isEqual(given.center, center) && !isEqual(vo.center, center)
            let bZoom = given.zoom !== zoom && vo.zoom !== zoom

            //check
            if (bZoom || bCenter) {

                //update, 只改有變更者, 另一個維持地圖現況: 使用者剛拖曳者尚未寫回opt
                if (bCenter) {
                    vo.center = center
                }
                if (bZoom) {
                    vo.zoom = zoom
                }

                //move
                let mover = vo.getMover()
                if (mover) {
                    mover.go(bCenter ? center : null, bZoom ? zoom : null)
                }
                else {
                    vo.viewInit = { center: vo.center, zoom: vo.zoom }
                }

            }

            //default showLoc
            vo.setLoc(vo.center[0], vo.center[1])

            //changePanelBaseMaps
            vo.changePanelBaseMaps()

            //其他面板
            each(['panelCompassRose', 'panelZoom', 'panelScale', 'panelLabels', 'panelItems', 'panelLegends'], (key) => {
                let panel = readPanel(vo.opt, key)
                if (!isEqual(vo[key], panel)) {
                    vo[key] = panel
                }
            })

        },

        changeSets: function(type) {
            // console.log('methods changeSets', type)

            let vo = this

            //fun
            let fun = {
                imageSets: vo.changeImageSets,
                pointSets: vo.changePointSets,
                polylineSets: (sets) => vo.changeShapeSets('polylineSets', sets),
                polygonSets: (sets) => vo.changeShapeSets('polygonSets', sets),
                geojsonSets: vo.changeGeojsonSets,
                contourSets: vo.changeContourSets,
            }[type]

            //takeSets, 與上次相同或只差visible者, 不重建圖層而只同步顯隱
            let sets = vo.takeSets(type)
            if (sets !== null) {
                vo.keepBads(type, size(sets))
                vo[type] = fun(sets)
            }
            vo.setsBuilt[type] = [...getSets(vo.opt, type)] //複製而記下此時之清單: 使用端可就地增減

            //syncSetsVisible
            vo.syncSetsVisible(type)

        },

        takeSets: function(type) {
            // console.log('methods takeSets', type)

            let vo = this

            //sets, 不能檢查數量為0跳出, 否則外部會無法清空數據
            let sets = getSets(vo.opt, type)

            //getEff, 各組之內容不含visible; 類別實例等視為未給者不轉為一般物件
            let getEff = (sets) => map(sets, (v) => (isPlainObj(v) ? omit(v, 'visible') : v))

            //olds
            let olds = vo.setsEff[type] || []

            //copyPointSets, 點數量多, 逐點比對並只複製有變者, 其後之比對不再走訪沒變之點
            let isPoint = type === 'pointSets'
            if (isPoint) {
                sets = copyPointSets(sets, olds)
            }

            //check, 父層持續重繪而每次皆給新物件者會頻繁至此, 故先比對, 有變更才複製
            if (isEqual(olds, getEff(sets))) {
                return null
            }

            //以cloneDeep與外部脫勾, 但值為函數不會脫勾
            if (!isPoint) {
                sets = cloneDeep(sets)
            }
            vo.setsEff[type] = getEff(sets)

            //非物件之元素視為空物件, 保留其索引
            return map(sets, (v) => (isobj(v) ? v : {}))
        },

        keepBads: function(type, n) {
            // console.log('methods keepBads', type, n)

            let vo = this

            //只留現有各筆之警告紀錄
            vo.bads[type] = (vo.bads[type] || []).slice(0, n)

        },

        warnBad: function(type, ind, key, msg, err = null) {
            // console.log('methods warnBad', type, ind, key, msg)

            let vo = this

            //同一筆同一鍵只警告一次, 其後變為有效(msg給空字串)又變為無效才再警告
            let kp = vo.bads[type][ind] || {}
            if (msg !== '' && kp[key] !== msg) {
                console.warn(...filter([`[w-leaflet-vue] ${msg}`, err]))
            }
            vo.bads[type][ind] = { ...kp, [key]: msg }

        },

        warnBads: function(type, ind, names, bads) {
            // console.log('methods warnBads', type, ind, names, bads)

            let vo = this

            //names為該筆所檢查之各鍵名, bads為其中無效者
            each(names, (key) => {
                vo.warnBad(type, ind, key, bads.includes(key) ? `invalid ${type}[${ind}].${key}: ${descBad[key]}` : '')
            })

        },

        getVisibles: function(type) {
            // console.log('methods getVisibles', type)

            let vo = this

            //opt該型各組之顯隱; 無法寫回者以內部之值為準, 只於同一份清單之同一元素沿用, 清單或元素已換者取新資料之預設
            let sets = getSets(vo.opt, type)
            if (get(vo.visibles, [type, 'sets']) !== sets) {
                vo.visibles[type] = { sets, kpObj: new WeakMap(), kpInd: new Map() }
            }

            return map(sets, (v, k) => {
                let [kp, key] = pickVisibles(vo.visibles[type], v, k)
                let r = isWritable(v) ? undefined : kp.get(key)
                return r && r.set === v ? r.visible : readSetBase(type, v).visible
            })
        },

        syncSetsVisible: function(type) {
            // console.log('methods syncSetsVisible', type)

            let vo = this

            each(vo.getVisibles(type), (visible, k) => {
                vo[type][k].visible = visible
            })

            //changeItems
            vo.changeItems()

        },

        changeImageSets: function(sets) {
            // console.log('methods changeImageSets', sets)

            let vo = this

            return map(sets, (set, k) => {
                let { skip, ...r } = normImageSet(set)
                vo.warnBads('imageSets', k, ['image'], [skip])
                return { ...set, ...r }
            })
        },

        changePointSets: function(sets) {
            // console.log('methods changePointSets', sets)

            let vo = this

            //norms
            let norms = vo.pointSetsNorm
            vo.pointSetsNorm = []

            return map(sets, (set, kset) => {

                //r
                let r = normPointSet(set, `pointSet-${kset}`)

                //norm, 集合供各點沿用之值與上次相同者, 沿用上次之結果; iconSet為點未自帶圖標鍵者共用
                let norm = norms[kset]
                if (!norm || !isEqual([norm.def, norm.icon], [r.def, r.icon])) {
                    norm = { def: r.def, icon: r.icon, iconSet: new Icon(mergeIcon(r.icon)), items: [] }
                }

                //iconCircle, 圓點無圖標, 只供彈窗與提示取得錨點, 半徑相同者共用
                let iconCircles = new Map()
                let getIconCircle = (radius) => {
                    if (!iconCircles.has(radius)) {
                        iconCircles.set(radius, new Icon({
                            iconUrl: '',
                            iconSize: [0, 0],
                            iconAnchor: [0, 0],
                            popupAnchor: [0, -radius / 1.5],
                            tooltipAnchor: [0, 0],
                        }))
                    }
                    return iconCircles.get(radius)
                }

                //items, 沒變之點(複本為同一物件, 見takeSets)沿用; 曾開啟提示或彈窗者已轉為響應式並交給插槽, 可能被改過而不沿用
                let items = map(r.points, (v, kpoint) => {
                    let item = norm.items[kpoint]
                    if (item && item.v === v && !item.point.__ob__) {
                        return item
                    }

                    //normPoint
                    let { point, skip, icon, style } = normPoint(`pointSet-${kset}-point-${kpoint}`, v, r.def)

                    if (style === null) {
                        point.icon = icon === null ? norm.iconSet : new Icon(mergeIcon(r.icon, icon))
                    }
                    else {
                        point.style = style
                        point.icon = getIconCircle(style.radius)
                    }

                    return { v, point, skip }
                })
                vo.pointSetsNorm[kset] = { ...norm, items }

                //points
                let points = map(items, 'point')

                //warnBad, 每組合計一次而不逐點
                let nSkip = size(filter(items, 'skip'))
                vo.warnBad('pointSets', kset, 'points', nSkip === 0 ? '' : `invalid pointSets[${kset}].points[].latLng: ${descLatLng}, ${nSkip} of ${size(points)} points are skipped`)

                //points設為不可重新定義, 使Vue不逐點轉為響應式; 開啟提示或彈窗之點才轉, 見LwPoints
                return Object.defineProperty({
                    ...set,
                    ...r.base,
                    points,
                }, 'points', { configurable: false })
            })
        },

        changeShapeSets: function(type, sets) {
            // console.log('methods changeShapeSets', type, sets)

            let vo = this

            return map(sets, (set, k) => {
                let { skip, ...r } = normShapeSet(type, set, `${type.slice(0, -1)}-${k}`)
                vo.warnBads(type, k, ['latLngs'], [skip])
                return { ...set, ...r }
            })
        },

        changeGeojsonSets: function(sets) {
            // console.log('methods changeGeojsonSets', sets)

            let vo = this

            return map(sets, (set, k) => {
                let { skip, ...r } = normGeojsonSet(set, `geojsonSet-${k}`)
                vo.warnBads('geojsonSets', k, ['geojson'], [skip])
                return { ...set, ...r }
            })
        },

        changeContourSets: function(sets) {
            // console.log('methods changeContourSets', sets)

            let vo = this

            //contour會使用legend故不提供popup與tooltip; 能否算出等值線之警告見contourRefresh
            return map(sets, (set, k) => {
                let { bads, ...r } = normContourSet(set, `contourSet-${k}`)
                vo.warnBads('contourSets', k, contourKeys, bads)
                return { ...set, ...r, legend: [] }
            })
        },

        changeItems: function() {
            // console.log('methods changeItems')

            let vo = this

            //items, 直接取自opt而不取內部集合: 使用端剛換掉資料而內部尚未重建者, 面板與modifyItemsVisible亦須以新資料為準
            //只讀各組之鍵, 不讀其內之資料, 故可於每次操作時呼叫
            let items = []
            let kp = {}
            each(visibleDef, (def, type) => {
                let visibles = vo.getVisibles(type)
                let sets = [...getSets(vo.opt, type)] //同setsBuilt須複製
                each(sets, (v, k) => {
                    let { title, msg, order } = readSetBase(type, v)
                    let updatePath = `${type}.${k}.visible`
                    items.push({ name: title, msg, order, visible: visibles[k], updatePath })
                    kp[updatePath] = { type, k, sets }
                })
            })

            //sortBy, 有給order者在前
            let itemsOrder = filter(items, (v) => {
                return v.order !== null
            })
            let itemsOther = filter(items, (v) => {
                return v.order === null
            })
            items = [...sortBy(itemsOrder, 'order'), ...itemsOther]

            //save
            if (!isEqual(vo.items, items)) {
                vo.items = items
            }

            //setsOfItem, 內容相同而沿用原列者亦改記新資料
            each(vo.items, (item) => {
                vo.setsOfItem.set(item, kp[item.updatePath])
            })

        },

        getItemPos: function(item) {
            // console.log('methods getItemPos', item)

            let vo = this

            //該列所對應之集合於目前opt之型別與索引, 已無該組者為null
            //資料改變後延遲重建, 其間畫面上仍為舊列: 其前之組增減者, 同一索引已是另一組, 故以集合本身對應
            let { type, k, sets } = vo.setsOfItem.get(item)
            let news = getSets(vo.opt, type)
            let ind = findSet(news, sets[k], k)

            //已無該集合者: 該索引為新資料之集合時, 視為換掉整份資料而對應至該索引; 為原已列於他列者則不對應
            if (ind < 0 && k < size(news) && !includes(sets, news[k])) {
                ind = k
            }

            return ind < 0 ? null : { type, k: ind }
        },

        setItemVisible: function(item, b) {
            // console.log('methods setItemVisible', item, b)

            let vo = this

            //check, modifyItemsVisible所給函數可能改變資料而已無該組
            let pos = vo.getItemPos(item)
            if (pos === null) {
                return
            }
            let { type, k } = pos

            //對圖層面板做同步
            item.visible = b

            //對外部opt該筆之visible做同步, 否則外部變更數據時會傳入原本的visible造成操作問題; 未宣告visible者須用$set才能使外部得知; 無法寫回者(不是物件、類別實例、凍結者)存於內部
            let setOpt = getSets(vo.opt, type)[k]
            if (!isWritable(setOpt)) {
                let [kp, key] = pickVisibles(vo.visibles[type], setOpt, k)
                kp.set(key, { set: setOpt, visible: b })
            }
            else if (!has(setOpt, 'visible') || setOpt.visible !== b) {
                vo.$set(setOpt, 'visible', b)
            }

            //對內部集合做同步; 外部已換掉資料而內部尚未重建者, 索引可能不同或無該筆, 後者待重建時取自opt
            let ind = findSet(vo.setsBuilt[type] || [], setOpt, k)
            if (ind >= 0) {
                vo[type][ind].visible = b
            }

        },

        toggleItem: function(itemClick) {
            // console.log('methods toggleItem', itemClick)

            let vo = this

            //pos, 點選時所見之該列於目前資料之位置, 須先於changeItems: 其將改記各列所對應之集合
            let pos = vo.getItemPos(itemClick)

            //changeItems, 同一輪內或延遲重建期間已換掉資料者, 先以新資料更新各列
            vo.changeItems()

            //item, 新資料可能已無該組
            if (pos !== null) {
                let item = find(vo.items, { updatePath: `${pos.type}.${pos.k}.visible` })
                vo.setItemVisible(item, !item.visible)
            }

        },

        modifyItemsVisible: function(fun) {
            // console.log('methods modifyItemsVisible')

            let vo = this

            //check
            if (!isfun(fun)) {
                throw new Error('fun is not a function')
            }

            //changeItems, 同一輪內或延遲重建期間已換掉資料者, 先以新資料更新各列
            vo.changeItems()

            //process
            each(vo.items, (v, k) => {
                let b = fun(v, k)
                if (isbol(b)) {
                    vo.setItemVisible(v, b)
                }
                else if (!vo.isBadVisible) {
                    vo.isBadVisible = true
                    console.warn('[w-leaflet-vue] invalid return value of the function given to modifyItemsVisible: must be a boolean, the item is not changed')
                }
            })

        },

        getMapObject: function() {
            // console.log('methods getMapObject')

            let vo = this

            //mapObject
            let mapObject = get(vo, '$refs.lmap.mapObject')

            return mapObject
        },

        panTo: function(latLng, opt = {}) { //供外部用組件ref調用
            // console.log('methods panTo', latLng, opt)

            let vo = this

            //mapObject
            let mapObject = vo.getMapObject()

            //check, 地圖尚未建立時不動作, 此時座標無效亦不拋錯
            if (!iseobj(mapObject)) {
                return
            }

            //latLng
            latLng = needLatLng(latLng)

            //ratioHorizontal為左側起算之水平縮小比率, ratioVertical為上方起算之垂直縮小比率, 非有限數視為未給而不位移
            let rd = getOptReader('w-leaflet-vue', opt)
            let ratioHorizontal = rd.num('ratioHorizontal', undefined)
            let ratioVertical = rd.num('ratioVertical', undefined)

            //funLatLng
            let funLatLng = rd('funLatLng', null, isfun)

            //getBounds
            let bds = mapObject.getBounds()
            // console.log('getBounds', bds)

            //lngRange, latRange
            let lngRange = get(bds, '_northEast.lng') - get(bds, '_southWest.lng')
            let latRange = get(bds, '_northEast.lat') - get(bds, '_southWest.lat')
            // console.log('lngRange', lngRange, 'latRange', latRange)

            //反算以外部latLng為中心之角點座標
            let lngMin = latLng[1] - lngRange / 2
            let lngMax = latLng[1] + lngRange / 2
            let latMin = latLng[0] - latRange / 2
            let latMax = latLng[0] + latRange / 2
            // console.log('lngMin', lngMin, 'lngMax', lngMax)

            //latLngNew, 位移後之緯度夾於有效範圍: 低縮放層級時視野之緯度範圍大, 位移後可能超出
            let latLngNew = [...latLng]
            if (ratioVertical !== undefined) {
                let latMinNew = latMin + latRange * ratioVertical
                latLngNew[0] = Math.min(Math.max((latMinNew + latMax) / 2, -90), 90)
            }
            if (ratioHorizontal !== undefined) {
                let lngMaxNew = lngMax - lngRange * ratioHorizontal
                latLngNew[1] = (lngMin + lngMaxNew) / 2
            }
            // console.log('latLngNew', latLngNew)

            //funLatLng
            if (funLatLng) {
                latLngNew = funLatLng(latLng, {
                    bds,
                    lngRange,
                    latRange,
                    lngMin,
                    lngMax,
                    latMin,
                    latMax,
                    ratioHorizontal,
                    ratioVertical,
                    latLngNew,
                })
            }

            //go
            vo.getMover().go(needLatLng(latLngNew), null)

        },

        centerTo: function(latLng) { //供外部用組件ref調用
            // console.log('methods centerTo', latLng)

            let vo = this

            //panTo
            vo.panTo(latLng)

        },

        closePopup: function() { //關閉popup已由組件自動處理, 僅供外部用組件ref調用
            // console.log('methods closePopup')

            let vo = this

            //mapObject
            let mapObject = vo.getMapObject()

            //check, 可事先檢測與跳出
            if (!iseobj(mapObject)) {
                return
            }

            //closePopup
            try {
                mapObject.closePopup()
            }
            catch (err) {
                // console.log(err)
            }

        },

        callSetsClick: function(type, msg) {
            // console.log('methods callSetsClick', type, msg)

            let vo = this

            //fun, 點擊當下才讀取, 執行期更換、後補、移除皆即時生效
            let fun = get(vo, `opt.${type}Click`, null)
            if (isfun(fun)) {
                fun(msg)
            }

        },

        clickPoint: function(ev, point, kpoint, pointSet, kpointSet, pointSets) {
            // console.log('methods clickPoint', ev, point, kpoint, pointSet, kpointSet, pointSets)

            let vo = this

            //各點交給使用端後可能被改過, 下次改資料時不沿用
            vo.pointSetsNorm = []

            //callSetsClick
            vo.callSetsClick('pointSets', { ev, point, kpoint, pointSet, kpointSet, pointSets })

        },

        popupFeatureById: function(id) {
            // console.log('methods popupFeatureById', id)

            let vo = this

            //latLngPoint, 由各點集合依序查詢, 先於其他型別; 地圖尚未就緒時沒有其元件
            let latLngPoint
            each(vo.pointSets, (v, k) => {
                let layers = get(vo.$refs, [`group:pointSet:${k}`, 0, 'layers'])
                latLngPoint = layers ? layers.openPopupById(id) : undefined
                return latLngPoint === undefined
            })
            if (latLngPoint !== undefined) {
                return latLngPoint
            }

            //refObjects, 直接以鍵取得, id可含小數點與中括號
            let refObjects = vo.$refs[`feature:${id}`]
            // console.log('$refs', vo.$refs)
            // console.log('refObjects', refObjects)

            //refObject
            let refObject = get(refObjects, 0, null)
            // console.log('refObject', refObject)

            //mapObject
            let mapObject = get(refObject, 'mapObject', null)
            // console.log('mapObject', mapObject)

            //check
            if (mapObject === null) {
                console.log('invalid mapObject')
                return
            }

            //openPopup
            try {
                mapObject.openPopup()
            }
            catch (err) {
                // console.log(err)
            }

            //latLng, 本次沒有開啟(沒有內容、未顯示)者為null, 不可取上次開啟之座標
            let latLng = null
            let popup = mapObject._popup
            if (popup && popup.isOpen()) {
                let r = popup.getLatLng()
                latLng = [r.lat, r.lng]
            }
            // console.log('latLng', latLng)

            return latLng
        },

        popupFeature: function(type, params) {
            // console.log('methods popupFeature', type, params)

            let vo = this

            //id
            let id = get(params, `${type}.id`, '')
            // console.log('id', id)

            //popupFeatureById
            let latLng = vo.popupFeatureById(id)

            return latLng
        },

        popupPoint: function(params) { //點擊出現popup已由組件處理, 不再需要用函數呼叫, 僅供外部用組件ref調用
            // console.log('methods popupPoint', params)

            let vo = this

            //popupFeature
            let latLng = vo.popupFeature('point', params)

            return latLng
        },

        popupPolyline: function(params) { //點擊出現popup已由組件處理, 不再需要用函數呼叫, 僅供外部用組件ref調用
            // console.log('methods popupPolyline', params)

            let vo = this

            //popupFeature
            let latLng = vo.popupFeature('polylineSet', params)

            return latLng
        },

        popupPolygon: function(params) { //點擊出現popup已由組件處理, 不再需要用函數呼叫, 僅供外部用組件ref調用
            // console.log('methods popupPolygon', params)

            let vo = this

            //popupFeature
            let latLng = vo.popupFeature('polygonSet', params)

            return latLng
        },

        clickPolyline: function(ev, polylineSet, kpolylineSet, polylineSets) {
            // console.log('methods clickPolyline', ev, polylineSet, kpolylineSet, polylineSets)

            let vo = this

            //callSetsClick
            vo.callSetsClick('polylineSets', { ev, polylineSet, kpolylineSet, polylineSets })

        },

        clickPolygon: function(ev, polygonSet, kpolygonSet, polygonSets) {
            // console.log('methods clickPolygon', ev, polygonSet, kpolygonSet, polygonSets)

            let vo = this

            //callSetsClick
            vo.callSetsClick('polygonSets', { ev, polygonSet, kpolygonSet, polygonSets })

        },

        parseGeojsonData: function(ev, geojsonSet, kgeojsonSet, geojsonSets) {

            //latLng, msg
            let ll = ev.latlng
            let latLng = [ll.lat, ll.lng]

            //msg
            let msg = {
                ev,
                lat: get(latLng, 0, null),
                lng: get(latLng, 1, null),
                latLngs: geojsonSet.latLngs, //latLngs由features的mutlipolygon提取
                geojsonSet,
                kgeojsonSet,
                geojsonSets,
            }

            return { latLng, msg }
        },

        clickGeojson: function(ev, geojsonSet, kgeojsonSet, geojsonSets) {
            // console.log('methods clickGeojson', ev, geojsonSet, kgeojsonSet, geojsonSets)

            let vo = this

            //parseGeojsonData
            let { msg } = vo.parseGeojsonData(ev, geojsonSet, kgeojsonSet, geojsonSets)

            //callSetsClick
            vo.callSetsClick('geojsonSets', msg)

        },

        parseContourData: function(ev, polygonSet, kpolygonSet, contourSet, kcontourSet, contourSets) {

            //latLng, msg
            let ll = ev.latlng
            let latLng = [ll.lat, ll.lng]

            //msg
            let msg = {
                ev,
                lat: get(latLng, 0, null),
                lng: get(latLng, 1, null),
                latLngs: polygonSet.latLngs,
                polygonSet,
                kpolygonSet,
                contourSet,
                kcontourSet,
                contourSets,
            }

            return { latLng, msg }
        },

        clickContour: function({ ev, polygonSet, kpolygonSet }, contourSet, kcontourSet, contourSets) {
            // console.log('methods clickContour', ev, polygonSet, kpolygonSet, contourSet, kcontourSet, contourSets)

            let vo = this

            //parseContourData
            let { msg } = vo.parseContourData(ev, polygonSet, kpolygonSet, contourSet, kcontourSet, contourSets)

            //callSetsClick
            vo.callSetsClick('contourSets', msg)

        },

        setLoc: function(lat, lng) {
            // console.log('methods setLoc', lat, lng)

            let vo = this

            //showLoc, 就地改值而不換新物件: 換新物件會使讀取該物件之整個元件重繪
            vo.showLoc.lat = dig(lat, 7)
            vo.showLoc.lng = dig(lng, 7)

        },

        updateLatLng: function(e) {
            //console.log('methods updateLatLng', e)

            let vo = this

            vo.setLoc(e.latlng.lat, e.latlng.lng)

        },

        contourRefresh: function(data, contourSet, kcontourSet) {
            // console.log('methods contourRefresh', data, contourSet, kcontourSet)

            let vo = this

            //warnBads, 無法計算之原因, 未給資料者不警告; 只給points可算出者, 為所給之門檻值或裁切所致
            let fail = size(contourSet.points) === 0 ? '' : data.fail
            let given = filter(['thresholds', 'polygonClipOuter', 'polygonsClipInner', 'polygonsContainInner'], (key) => size(contourSet[key]) > 0)
            vo.warnBads('contourSets', kcontourSet, ['points'], [fail])
            vo.warnBad('contourSets', kcontourSet, 'opt', fail === 'opt' ? `no contour of contourSets[${kcontourSet}] can be calculated with the given ${join(given, ', ')}, this set is skipped` : '')

            //callFun, 呼叫使用端之函數, 拋錯者視為未回傳並記錄第一個錯誤
            let errs = { getColor: data.errColor, legendTextFormater: null, legendTextExtra: null }
            let callFun = (key, msg) => {
                try {
                    return isfun(contourSet[key]) ? contourSet[key](msg) : undefined
                }
                catch (err) {
                    errs[key] = errs[key] || err
                }
            }

            //legends
            let legends = map(data.polygonSets, 'range')

            function getText(k, range) {
                // let t = range.text
                let low = range.low
                let up = range.up
                if (contourSet.legendNumDig !== null) {
                    low = dig(range.low, contourSet.legendNumDig)
                    up = dig(range.up, contourSet.legendNumDig)
                }

                //各欄不是字串或數字者維持原文字
                let r = callFun('legendTextFormater', { low, up, legends, index: k })
                return mapValues({ low, up, delimiter: '-' }, (v, key) => {
                    let t = get(r, key)
                    return isText(t) ? t : v
                })
            }

            //legend
            let legend = map(data.polygonSets, (v, k) => {

                //legendTextExtra
                let textExt = callFun('legendTextExtra', {
                    k,
                    n: size(data.polygonSets),
                    polygonSet: v,
                })
                if (!isText(textExt)) {
                    textExt = ''
                }

                //r
                let r = {
                    ...getText(k, v.range),
                    textExt,
                    color: v.color,
                    arrow: false,
                    index: k,
                }

                return r
            })

            //reverse
            legend = reverse(legend)

            //warnBad, 使用端函數拋錯, 每組每個函數只警告一次
            each(errs, (err, key) => {
                vo.warnBad('contourSets', kcontourSet, `${key}()`, err === null ? '' : `contourSets[${kcontourSet}].${key} throws an error, ${descThrow[key]}`, err)
            })

            //save
            contourSet.legend = legend

        },

    },
}
</script>

<style scoped>

.clsPanel {
    display:flex;
    padding:3px;
    box-shadow:0 0 15px rgba(0,0,0,0.2);
    border-radius:5px;
    font-size: 0.8rem;
    font-family:'Microsoft JhengHei','Avenir','Helvetica';
}

::v-deep .leaflet-popup-content {
    margin:0px;
}
::v-deep .leaflet-popup-content-wrapper {
    border-radius:5px;
}

::v-deep .leaflet-tooltip {
    padding:0px;
    white-space:normal;
}

::v-deep .leaflet-control-scale {
    background-color: transparent;
    padding: 0px;
    border-radius: 0px;
    border: 0px;
    border-bottom: 1px solid #fff;
    border-left: 1px solid #ccc;
    border-right: 1px solid #ccc;
}
::v-deep .leaflet-control-scale-line {
    padding: 4px 5px 2px 5px;
    text-shadow: 1px 1px 1px #000;
    font-size: 0.75rem;
    color: #fff;
    background-color: rgba(150,150,150,0.5);
    border: 0px;
    border-bottom: 2px solid #666;
    border-left: 2px solid #666;
    border-right: 2px solid #666;
}

::v-deep .leaflet-control-scale.leaflet-control {
    position: relative;
}

</style>
