import isarr from 'wsemi/src/isarr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import uiRes from '../uiRes.mjs'
import { isNotBlank } from './textOpts.mjs'


//點圖標之讀取與合併(內部用, 不用JSDoc以免被併入對外文件)


//各鍵之判準, 任一元素無效即整個陣列視為未給; 尺寸與定位須恰為2個元素, 彈窗與提示之錨點取前2個元素
let checks = {
    iconSrc: isNotBlank,
    iconSize: (v) => isarr(v) && v.length === 2 && isenum(v[0], { gt: 0 }) && isenum(v[1], { gt: 0 }),
    iconAnchor: (v) => isarr(v) && v.length === 2 && isenum(v[0]) && isenum(v[1]),
    popupAnchor: (v) => isarr(v) && isenum(v[0]) && isenum(v[1]),
    tooltipAnchor: (v) => isarr(v) && isenum(v[0]) && isenum(v[1]),
}


//由集合或點之讀取器取得有效之圖標鍵, 數字字串轉為數字, 網址去除頭尾空白; 皆無效或未給者回傳null
function readIcon(rd) {
    let r = null
    for (let key of Object.keys(checks)) {
        let v = rd(key, null, checks[key])
        if (v !== null) {
            r = r || {}
            r[key] = isarr(v) ? [Number(v[0]), Number(v[1])] : v.trim()
        }
    }
    return r
}


//逐鍵合併點與集合之圖標鍵, 點優先, 回傳Leaflet之Icon設定
//iconSrc、iconSize、iconAnchor三者皆有效才用自訂圖標, 否則整個用預設圖標; 彈窗與提示之錨點有效者一律採用
function mergeIcon(iconSet, iconPoint) {
    let r = { ...iconSet, ...iconPoint }
    let b = Boolean(r.iconSrc && r.iconSize && r.iconAnchor)
    let iconSize = b ? r.iconSize : [24, 40]
    let h = iconSize[1]
    return {
        iconUrl: b ? r.iconSrc : uiRes.iconPoint,
        iconSize,
        iconAnchor: b ? r.iconAnchor : [iconSize[0] / 2, h], //圖左上角相對座標
        popupAnchor: r.popupAnchor || [0, b ? -h / 1.5 : -h / 2.5], //預設圖標之尖端朝下, 錨點較低
        tooltipAnchor: r.tooltipAnchor || [0, b ? -h / 1.5 : -h / 3.5],
    }
}


export { readIcon, mergeIcon }
