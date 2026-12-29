import each from 'lodash-es/each.js'
import get from 'lodash-es/get.js'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import isarr from 'wsemi/src/isarr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isstr from 'wsemi/src/isstr.mjs'
import uiRes from '../uiRes.mjs'
import { readUrl } from './textOpts.mjs'


//各面板設定之讀取(內部用, 不用JSDoc以免被併入對外文件)
//逐鍵讀取: 未給、null與無效值皆取預設, 不拋錯, 不改寫輸入, 結果不與輸入共用陣列
//底圖清單另由baseMapList.mjs決定


let TAG = 'w-leaflet-vue'
let positions = ['topleft', 'topright', 'bottomleft', 'bottomright']
let nonnegative = Object.freeze({ use: 'nonnegative' })


//各面板共用: 是否顯示與位置
function readBase(rd, show, position) {
    return {
        show: rd('show', show, isbol),
        position: rd.enum('position', position, positions),
    }
}


//尺寸樣式, 單位px; maxWidthDef為maxWidth之預設, 其餘皆無預設; 無值者不寫樣式
function readStyle(rd, maxWidthDef = null) {
    let style = {}
    each({ width: null, maxWidth: maxWidthDef, height: null, maxHeight: null }, (def, key) => {
        let v = rd.num(key, def, nonnegative)
        if (v !== null) {
            style[key] = `${v}px`
        }
    })
    return style
}


//座標面板可呈現之項目
let labelItems = ['lng', 'lat', 'zoom']


//各面板, 鍵為opt內之鍵名
let panels = {

    panelBaseMaps: (rd) => ({
        ...readBase(rd, true, 'topleft'),
        stopWheel: rd('stopWheel', false, isbol),
        style: readStyle(rd),
    }),

    panelCompassRose: (rd) => ({
        ...readBase(rd, false, 'topright'),
        size: rd.num('size', 120, nonnegative),
        withPanel: rd('withPanel', false, isbol),
        iconSrcLight: readUrl(rd, 'iconSrcLight', uiRes.iconCompassRoseLight),
        iconSrcDark: readUrl(rd, 'iconSrcDark', uiRes.iconCompassRoseDark),
        iconSrc: readUrl(rd, 'iconSrc', null),
    }),

    panelZoom: (rd) => readBase(rd, true, 'bottomleft'),

    panelScale: (rd) => readBase(rd, true, 'bottomright'),

    panelLabels: (rd) => ({
        ...readBase(rd, true, 'topright'),
        title: rd('title', '', isstr),
        useItems: rd('useItems', labelItems, isarr).filter((v) => labelItems.includes(v)), //其他元素略過, 順序與重複照所給
        lng: rd('lng', 'Longitude', isstr),
        lat: rd('lat', 'Latitude', isstr),
        zoom: rd('zoom', 'Zoom', isstr),
        style: readStyle(rd),
    }),

    panelItems: (rd) => ({
        ...readBase(rd, true, 'topleft'),
        stopWheel: rd('stopWheel', false, isbol),
        style: readStyle(rd),
    }),

    panelLegends: (rd) => ({
        ...readBase(rd, true, 'bottomright'),
        stopWheel: rd('stopWheel', false, isbol),
        style: readStyle(rd, 300),
    }),

}


//讀取opt之指定面板
function readPanel(opt, key) {
    return panels[key](getOptReader(TAG, get(opt, key, null)))
}


export default readPanel
