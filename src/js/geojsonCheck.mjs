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


//各函數以下回傳其內之巢狀層數(沒有清單者為0), 無效為-1
//ctx: parents為祖先之FeatureCollection與GeometryCollection; features、geometries各為已驗過之清單與其層數, 多處引用同一物件者只走訪一次


function newCtx(parents = new Set()) {
    return { parents, features: new Map(), geometries: new Map() }
}


//清單, key為其元素所在之鍵, 亦為該物件之身分: 循環引用(祖先含自己)或逾上限者無效
//兼具兩種清單者, 其元素另行記錄: 其外已驗過者可能以另一身分包含該物件
function getListDepth(v, key, ctx, getDepth) {
    let { parents } = ctx
    if (parents.has(v)) {
        return -1
    }
    let n = ctx[key].get(v)
    if (n === undefined) {
        if (parents.size >= depthMax || !isarr(v[key])) {
            return -1
        }
        let sub = v.features && v.geometries ? newCtx(parents) : ctx
        parents.add(v)
        n = 1
        let b = v[key].every((t) => {
            let m = getDepth(t, sub)
            n = Math.max(n, m + 1)
            return m >= 0
        })
        parents.delete(v)
        if (!b) {
            return -1
        }
        ctx[key].set(v, n)
    }
    return parents.size + n <= depthMax ? n : -1
}


function getGeometryDepth(v, ctx) {
    if (!isobj(v)) {
        return -1
    }
    if (v.type === 'GeometryCollection') {
        return getListDepth(v, 'geometries', ctx, (g, c) => (isNone(g) ? 0 : getGeometryDepth(g, c)))
    }
    let b = v.type === 'Point' ? isPosition(v.coordinates) : levels.has(v.type) && isCoordinates(v.coordinates, levels.get(v.type))
    return b ? 0 : -1
}


//未給: undefined、null、空物件
function isNoneGeojson(v) {
    return isNone(v) || (isobj(v) && !iseobj(v))
}


//清單內沒有任何幾何之元素, Leaflet直接跳過
function isNoneFeature(f) {
    return !f.geometries && !f.geometry && !f.features && !f.coordinates
}


function getGeojsonDepth(v, ctx) {
    if (!isobj(v)) {
        return -1
    }
    if (v.features) {
        return getListDepth(v, 'features', ctx, (f, c) => (isobj(f) && isNoneFeature(f) ? 0 : getGeojsonDepth(f, c)))
    }
    if (v.type === 'Feature') {
        return isNone(v.geometry) ? 0 : getGeometryDepth(v.geometry, ctx)
    }
    return getGeometryDepth(v, ctx)
}


//是否可交Leaflet繪製
function isGeojson(v) {
    return getGeojsonDepth(v, newCtx()) >= 0
}


export { isNoneGeojson, isGeojson }
