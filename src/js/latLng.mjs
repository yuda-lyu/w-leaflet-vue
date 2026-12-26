import isarr from 'wsemi/src/isarr.mjs'
import isenum from 'wsemi/src/isenum.mjs'


//座標判定之單一來源(內部用, 不用JSDoc以免被併入對外文件)
//座標為陣列[緯度,經度], 緯度介於-90至90, 經度為有限數, 皆可為數字字串; { lat, lng }物件與Leaflet之LatLng不收


//座標無效時之說明, 供拋錯與警告共用
let descLatLng = 'must be an array of a latitude between -90 and 90 and a longitude'


//折線與多邊形座標之巢狀層數上限: multi-polygon為3層, 其餘為保留; 逾此者視為無效, 使循環引用之陣列不致無限遞迴
let levelMax = 8


//座標轉為數字陣列[緯度,經度], 無效回傳null; 不改寫輸入
function toLatLng(v) {
    if (!isarr(v) || !isenum(v[0], { min: -90, max: 90 }) || !isenum(v[1])) {
        return null
    }
    return [Number(v[0]), Number(v[1])]
}


//同toLatLng, 無效則拋錯, 訊息不含輸入值
function needLatLng(v) {
    let r = toLatLng(v)
    if (r === null) {
        throw new Error(`invalid latLng: ${descLatLng}`)
    }
    return r
}


//折線與多邊形之座標(含multi之各層)轉為數字, 任一頂點無效回傳null; 不改寫輸入
//非陣列、沒有任何頂點者回傳空陣列, 代表沒有要畫的東西而非無效
//層級以第一個非空之陣列子元素判定: 其首元素為陣列即多一層. 不以首值是否為數字判定, 否則首頂點無效時會被當成多一層
function toLatLngs(v, level = 0) {

    //check
    if (!isarr(v)) {
        return level === 0 ? [] : null
    }
    if (level > levelMax) {
        return null
    }

    //first, 第一個非空之陣列子元素
    let first = v.find((c) => isarr(c) && c.length > 0)

    //沒有頂點, 但夾有非陣列之元素者為無效
    if (!first) {
        return v.every(isarr) ? [] : null
    }

    //fun
    let fun = isarr(first[0]) ? (c) => toLatLngs(c, level + 1) : toLatLng

    //r, 遇到無效即停止
    let r = []
    for (let c of v) {
        let t = fun(c)
        if (t === null) {
            return null
        }
        r.push(t)
    }

    return r
}


export { descLatLng, toLatLng, needLatLng, toLatLngs }
