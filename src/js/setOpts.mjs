import cloneDeep from 'lodash-es/cloneDeep.js'
import each from 'lodash-es/each.js'
import get from 'lodash-es/get.js'
import isEqual from 'lodash-es/isEqual.js'
import oc from 'wsemi/src/color.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import isarr from 'wsemi/src/isarr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import isPlainObj from 'wsemi/src/isPlainObj.mjs'
import { isGeojson, isNoneGeojson } from './geojsonCheck.mjs'
import { readIcon } from './iconOpts.mjs'
import { toLatLng, toLatLngs } from './latLng.mjs'
import { isNotBlank, readUrl } from './textOpts.mjs'


//六型資料集合之讀取與正規化(內部用, 不用JSDoc以免被併入對外文件)
//各鍵之範圍、預設與無效時之處置只在此處判定: 未給、null與無效值皆取預設; 不拋錯, 不改寫輸入
//資料(座標、影像、geojson)無效者於結果之skip記其鍵名, 由呼叫端略過該組並警告; 等值線計算與上色用之鍵無效者於bads記其鍵名, 由呼叫端警告


let TAG = 'w-leaflet-vue'


//各型集合未給visible時是否顯示, 其鍵之順序即圖層面板各列之預設順序
let visibleDef = Object.freeze({
    imageSets: false,
    pointSets: true,
    polylineSets: true,
    polygonSets: true,
    geojsonSets: true,
    contourSets: false,
})


//範圍
let nonnegative = Object.freeze({ use: 'nonnegative' })
let positive = Object.freeze({ use: 'positive' })
let ratio = Object.freeze({ use: 'ratio' })
let digits = Object.freeze({ use: 'digits' })
let latitude = Object.freeze({ min: -90, max: 90 })


//使用端所給之集合陣列(原陣列, 非副本), 非陣列視為空陣列
function getSets(opt, type) {
    let sets = get(opt, type, null)
    return isarr(sets) ? sets : []
}


//某組於集合陣列內之索引, 沒有為-1: 索引k仍為該組者優先(可能重複給同一物件); 不是物件者無從分辨, 只看索引k
function findSet(sets, set, k) {
    if (k < sets.length && sets[k] === set) {
        return k
    }
    return isobj(set) ? sets.indexOf(set) : -1
}


//物件之指定鍵能否寫入: 唯讀之鍵(含繼承者)、沒有寫入函數之存取器, 與不可擴充而無此鍵者皆不可, 直接寫入會拋錯
//凍結者與Vue之readonly()所得者一律不可, 直接寫入不一定拋錯: 前者先經Vue轉為響應式才凍結時, 其寫入函數仍會改變原值; 後者Vue只警告而不寫入
function canWrite(obj, key) {
    if (obj.__v_isReadonly || Object.isFrozen(obj)) {
        return false
    }
    let own = Object.getOwnPropertyDescriptor(obj, key)
    let d = own
    for (let o = Object.getPrototypeOf(obj); o && !d; o = Object.getPrototypeOf(o)) {
        d = Object.getOwnPropertyDescriptor(o, key)
    }
    if (d && !d.writable) {
        return Boolean(d.set)
    }
    return Boolean(own) || Object.isExtensible(obj)
}


//顯隱能否寫回該組: 須為與讀取器同一判定之一般物件(類別實例等視為未給)
function isWritable(set) {
    return isPlainObj(set) && canWrite(set, 'visible')
}


//id, 供popupFeatureById等對應圖徵, 為非空字串或數字
function readId(rd, def) {
    return rd('id', def, (v) => isestr(v) || Number.isFinite(v))
}


function readBase(rd, type) {
    return {
        title: rd('title', '', isestr),
        msg: rd('msg', '', isestr),
        order: rd.num('order', null),
        visible: rd('visible', visibleDef[type], isbol),
    }
}


//各型共用之鍵(供圖層面板), 只讀集合本身之鍵, 不讀其內之資料
function readSetBase(type, set) {
    return readBase(getOptReader(TAG, set), type)
}


//線與面之樣式: 未給滑入鍵者同未滑入之值
function readStyles(rd, withFill) {
    let color = rd('lineColor', 'rgba(0,150,255,1)', isNotBlank)
    let weight = rd.num('lineWidth', 3, nonnegative)
    let style = { color, weight }
    let styleHover = {
        color: rd('lineColorHover', color, isNotBlank),
        weight: rd.num('lineWidthHover', weight, nonnegative),
    }
    if (withFill) {
        let fillColor = rd('fillColor', 'rgba(0,150,255,0.25)', isNotBlank)
        style = { ...style, fillColor, fillOpacity: 1 } //vue leaflet預設為0.2得還原
        styleHover = { ...styleHover, fillColor: rd('fillColorHover', fillColor, isNotBlank), fillOpacity: 1 }
    }
    return { style, styleHover }
}


//影像, useUrl為載入用之網址, 使用端所給之image不變; bounds為[[緯度下限,經度下限],[緯度上限,經度上限]], 無效為null
function normImageSet(set) {
    let rd = getOptReader(TAG, set)
    let image = getOptReader(TAG, rd('image', null, isobj))
    let useUrl = readUrl(image, 'url', '')
    let vs = [image.num('latMin', null, latitude), image.num('lngMin', null), image.num('latMax', null, latitude), image.num('lngMax', null)]
    let b = useUrl !== '' && !vs.includes(null)
    return {
        ...readBase(rd, 'imageSets'),
        useUrl,
        bounds: b ? [[vs[0], vs[1]], [vs[2], vs[3]]] : null,
        skip: b ? '' : 'image',
    }
}


//折線與多邊形, useLatLngs為繪製用之座標, 使用端所給之latLngs不變
function normShapeSet(type, set, id) {
    let rd = getOptReader(TAG, set)
    let useLatLngs = toLatLngs(rd('latLngs', [], isarr))
    return {
        id: readId(rd, id),
        ...readBase(rd, type),
        ...readStyles(rd, type === 'polygonSets'),
        useLatLngs: useLatLngs || [],
        skip: useLatLngs ? '' : 'latLngs',
    }
}


//geojson, useGeojson為繪製用之資料, 不畫者為空清單; latLngs由各feature之MultiPolygon提取
function normGeojsonSet(set, id) {
    let rd = getOptReader(TAG, set)
    let geojson = rd('geojson', null, () => true)
    let none = isNoneGeojson(geojson)
    let b = !none && isGeojson(geojson)
    let latLngs = []
    each(b ? geojson.features : [], (feature) => {
        if (get(feature, 'geometry.type', '') === 'MultiPolygon') {
            each(feature.geometry.coordinates, (polygon) => {
                latLngs.push(polygon) //逐一加入: 每次展開為新陣列者耗時隨數量之平方增加, 一次展開為引數者數量多時溢位
            })
        }
    })
    return {
        id: readId(rd, id),
        ...readBase(rd, 'geojsonSets'),
        ...readStyles(rd, true),
        latLngs,
        useGeojson: b ? geojson : { type: 'FeatureCollection', features: [] },
        skip: b || none ? '' : 'geojson',
    }
}


function isColor(v) {
    try {
        return (isestr(v) || isPlainObj(v)) && isestr(oc.toRgbaString(v))
    }
    catch (err) { //無法解析者會拋錯
        return false
    }
}


//裁切用之多邊形轉為數字, 並去除各層沒有頂點之元素: calcContours遇之會拋錯
function readClip(v) {
    let clean = (c) => (isarr(c) ? c.map(clean).filter((t) => !isarr(t) || t.length > 0) : c)
    let r = isarr(v) ? toLatLngs(v) : null
    return r === null ? null : clean(r)
}


//等值線計算與上色用之鍵之解析, 無效回傳null
let contourParsers = {

    //色階, 空物件為未給; 鍵轉為數字, 首末兩鍵之顏色延伸至0與1, 否則其外之各階內插不出顏色
    gradient: (v) => {
        let keys = isPlainObj(v) ? Object.keys(v) : null
        if (keys === null || !keys.every((key) => isenum(key, ratio) && isColor(v[key]))) {
            return null
        }
        if (keys.length === 0) {
            return undefined
        }
        keys.sort((a, b) => a - b)
        let r = { 0: v[keys[0]], 1: v[keys[keys.length - 1]] }
        each(keys, (key) => {
            r[Number(key)] = v[key]
        })
        return r
    },

    getColor: (v) => (isfun(v) ? v : null),

    //門檻值, 由小到大排序: 未排序者calcContours會得錯誤之色帶
    thresholds: (v) => (isarr(v) && v.every((t) => isenum(t)) ? v.map(Number).sort((a, b) => a - b) : null),

    polygonClipOuter: readClip,
    polygonsClipInner: readClip,
    polygonsContainInner: readClip,

}


let contourKeys = Object.freeze(Object.keys(contourParsers))


//等值線, 資料能否算出等值線由LwContour判定
//gradient未給時為undefined, 由LwContour取預設; lineColor、lineColorHover未給時為空字串, 由LwContour取各階之顏色
function normContourSet(set, id) {
    let rd = getOptReader(TAG, set)
    let r = { gradient: undefined, getColor: null, thresholds: [], polygonClipOuter: [], polygonsClipInner: [], polygonsContainInner: [] }
    let bads = []
    each(contourParsers, (parse, key) => {
        let v = rd(key, null, () => true)
        if (v === null) {
            return
        }
        let t = parse(v)
        if (t === null) {
            bads.push(key)
        }
        else {
            r[key] = t
        }
    })
    return {
        id: readId(rd, id),
        ...readBase(rd, 'contourSets'),
        ...r,
        bads,
        points: rd('points', [], isarr),
        legendMsg: rd('legendMsg', '', isestr),
        lineColor: rd('lineColor', '', isNotBlank),
        lineWidth: rd.num('lineWidth', 1, nonnegative),
        fillOpacity: rd.num('fillOpacity', 0.2, ratio),
        lineColorHover: rd('lineColorHover', '', isNotBlank),
        lineWidthHover: rd.num('lineWidthHover', 3, nonnegative),
        fillOpacityHover: rd.num('fillOpacityHover', 0.5, ratio),
        changeStyleWhenHover: rd('changeStyleWhenHover', true, isbol),
        legendNumDig: rd.int('legendNumDig', null, digits),
        legendTextFormater: rd('legendTextFormater', null, isfun),
        legendTextExtra: rd('legendTextExtra', null, isfun),
    }
}


//複製點集合而與外部脫勾, 內容與前次之複本olds相同之點沿用該複本: 點數多時只複製有變者, 且其後以是否為同一物件即知有無改變
function copyPointSets(sets, olds) {
    return sets.map((set, k) => {
        if (!isPlainObj(set) || !isarr(set.points)) {
            return cloneDeep(set)
        }
        let old = get(olds, [k, 'points'], null)
        let pointsOld = isarr(old) ? old : []
        let r = cloneDeep({ ...set, points: [] })
        r.points = Array.from(set.points, (v, i) => (isEqual(v, pointsOld[i]) ? pointsOld[i] : cloneDeep(v)))
        return r
    })
}


//點集合層級之值, 供各點沿用
function normPointSet(set, id) {
    let rd = getOptReader(TAG, set)
    return {
        base: { id: readId(rd, id), ...readBase(rd, 'pointSets') },
        points: rd('points', [], isarr),
        def: {
            type: rd.enum('type', 'circle', ['icon', 'circle']),
            size: rd.num('size', 10, nonnegative),
            lineColor: rd('lineColor', 'rgba(255,255,255,1)', isNotBlank),
            lineWidth: rd.num('lineWidth', 1, nonnegative),
            fillColor: rd('fillColor', 'rgba(0,150,255,0.65)', isNotBlank),
        },
        icon: readIcon(rd),
    }
}


//點, 各鍵有效才覆蓋集合之值def, size與lineWidth須大於0才覆蓋
//useLatLng為繪製用之座標, 未給或無效為null, 使用端所給之latLng不變; skip為是否有給而無效
//圖標型之icon為點自帶之有效圖標鍵, 皆未給者為null; 圓點型之style為Leaflet之樣式
function normPoint(id, point, def) {

    //p, 點可直接給[緯度,經度]陣列, 其餘非物件者視為未給任何鍵; 類別實例者採用其自有欄位, 與集合及opt各層(視為未給)不同
    let p = {}
    if (isarr(point)) {
        p = { latLng: point.slice(0, 2) }
    }
    else if (isobj(point)) {
        p = { ...point }
    }

    //useLatLng
    let latLng = p.latLng
    let useLatLng = toLatLng(latLng)
    let none = latLng === undefined || latLng === null || (isarr(latLng) && latLng.length === 0)

    let rd = getOptReader(TAG, p)
    let type = rd.enum('type', def.type, ['icon', 'circle'])
    let r = {
        point: {
            ...p,
            id: readId(rd, id),
            type,
            title: rd('title', '', isestr),
            msg: rd('msg', '', isestr),
            useLatLng,
        },
        skip: useLatLng === null && !none,
        icon: null,
        style: null,
    }
    if (type === 'icon') {
        r.icon = readIcon(rd)
        r.point.zIndexOffset = rd.num('zIndexOffset', null)
    }
    else {
        r.style = {
            radius: rd.num('size', def.size, positive),
            fillColor: rd('fillColor', def.fillColor, isNotBlank),
            fillOpacity: 1, //vue leaflet預設為0.2得還原
            color: rd('lineColor', def.lineColor, isNotBlank),
            weight: rd.num('lineWidth', def.lineWidth, positive),
        }
    }

    return r
}


export { visibleDef, contourKeys, getSets, findSet, canWrite, isWritable, readSetBase, normImageSet, normShapeSet, normGeojsonSet, normContourSet, copyPointSets, normPointSet, normPoint }
