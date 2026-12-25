import countBy from 'lodash-es/countBy.js'
import filter from 'lodash-es/filter.js'
import get from 'lodash-es/get.js'
import keys from 'lodash-es/keys.js'
import map from 'lodash-es/map.js'
import maxBy from 'lodash-es/maxBy.js'
import clearXSS from 'wsemi/src/clearXSS.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import isestr from 'wsemi/src/isestr.mjs'


//底圖(baseMaps)各元素之選用欄位正規化(內部用, 不用JSDoc以免被併入對外文件)
//放獨立檔而不放vectorLayer.mjs, 係因後者匯入Leaflet與maplibre-gl而不能於Node載入


//服務之最大圖磚層級: 大於等於0之有效數字或數字字串, 小數無條件捨去; 其餘視為未給而回傳null
export function toMaxNativeZoom(v) {
    if (!isenum(v, { use: 'nonnegative' })) {
        return null
    }
    return Math.floor(Number(v))
}


//來源標示: 非空字串經淨化後回傳(Leaflet以innerHTML寫入), 其餘視為未給而回傳null(l-tile-layer之attribution型別為字串, null代表未給)
export function toAttribution(v) {
    if (!isestr(v)) {
        return null
    }
    let r = clearXSS(v)
    return isestr(r) ? r : null
}


//單一底圖之圖層設定
//  key: 圖層群組之鍵, 含來源標示與最大層級使其執行期變更時重建圖層(vue2-leaflet於圖層群組內無法更新此兩者); 以JSON組成, 未給之null與字串'null'才不同鍵
//  attribution: 圖磚型與WMS型之來源標示
//  options: 傳給Leaflet圖層之選項
//向量型(type為'style')之來源與層級由樣式檔帶入, 兩欄不生效, 故不納入鍵以免無謂重建
export function getBaseMapSetting(baseMap, kbaseMap) {
    let name = get(baseMap, 'name')
    if (get(baseMap, 'type') === 'style') {
        return { key: JSON.stringify([kbaseMap, name]), attribution: null, options: { name } }
    }
    let maxNativeZoom = toMaxNativeZoom(get(baseMap, 'maxzoom'))
    let attribution = toAttribution(get(baseMap, 'attribution'))
    return {
        key: JSON.stringify([kbaseMap, name, maxNativeZoom, attribution]),
        attribution,
        options: maxNativeZoom === null ? {} : { maxNativeZoom },
    }
}


//樣式之主要來源: 最多圖層引用者, 其無法載入時底圖即無法顯示; 無任何來源時回傳空字串
export function getMainSource(style) {
    let kp = countBy(filter(map(get(style, 'layers'), 'source'), isestr))
    return maxBy(keys(kp), (id) => kp[id]) || ''
}


//樣式之單一來源須下載之網址: 服務說明檔(TileJSON)、影像或GeoJSON; 直接給圖磚網址或資料內容者無須下載而回傳空字串
export function getSourceUrl(source) {
    let url = get(source, 'url') || get(source, 'data')
    return isestr(url) ? url : ''
}
