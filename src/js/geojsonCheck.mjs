import isarr from 'wsemi/src/isarr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import isobj from 'wsemi/src/isobj.mjs'


//geojson之檢查(內部用, 不用JSDoc以免被併入對外文件)
//走訪順序同Leaflet之L.GeoJSON.addData與geometryToLayer: 交其解析會拋錯者為無效, 避免一組無效而使整個元件停止繪製


//巢狀層數上限(FeatureCollection與GeometryCollection), 逾此者視為無效; 遠多於實際資料, 只為避免過深之資料使遞迴溢位
let depthMax = 100


//各幾何型別之座標層數, 0為位置之陣列
let levels = new Map([
    ['MultiPoint', 0],
    ['LineString', 0],
    ['MultiLineString', 1],
    ['Polygon', 1],
    ['MultiPolygon', 2],
])


//位置[經度,緯度,...], 前兩值須為有限數; 其後之值不用於繪製而Leaflet會讀取並轉為數字, 故物件、函數、Symbol等無效
function isPosition(v) {
    return isarr(v) && isenum(v[0]) && isenum(v[1]) && v.slice(2).every((t) => isNone(t) || typeof t === 'number' || typeof t === 'string')
}


function isCoordinates(v, level) {
    return isarr(v) && v.every((c) => (level === 0 ? isPosition(c) : isCoordinates(c, level - 1)))
}


//未給者Leaflet不畫亦不拋錯(標準允許Feature之geometry為null)
function isNone(v) {
    return v === undefined || v === null
}


//可否再進入一層: 循環引用(祖先含自己)或已達上限者不可
function canNest(v, parents) {
    return parents.length < depthMax && !parents.includes(v)
}


//parents為祖先之FeatureCollection與GeometryCollection
function isGeometry(v, parents) {
    if (!isobj(v)) {
        return false
    }
    if (v.type === 'Point') {
        return isPosition(v.coordinates)
    }
    if (v.type === 'GeometryCollection') {
        let ps = [...parents, v]
        return canNest(v, parents) && isarr(v.geometries) && v.geometries.every((g) => isNone(g) || isGeometry(g, ps))
    }
    return levels.has(v.type) && isCoordinates(v.coordinates, levels.get(v.type))
}


//未給: undefined、null、空物件
function isNoneGeojson(v) {
    return isNone(v) || (isobj(v) && !iseobj(v))
}


//清單內沒有任何幾何之元素, Leaflet直接跳過
function isNoneFeature(f) {
    return !f.geometries && !f.geometry && !f.features && !f.coordinates
}


//是否可交Leaflet繪製
function isGeojson(v, parents = []) {
    if (!isobj(v)) {
        return false
    }
    if (v.features) {
        let ps = [...parents, v]
        return canNest(v, parents) && isarr(v.features) && v.features.every((f) => isobj(f) && (isNoneFeature(f) || isGeojson(f, ps)))
    }
    if (v.type === 'Feature') {
        return isNone(v.geometry) || isGeometry(v.geometry, parents)
    }
    return isGeometry(v, parents)
}


export { isNoneGeojson, isGeojson }
