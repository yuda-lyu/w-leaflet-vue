import cloneDeep from 'lodash-es/cloneDeep.js'
import each from 'lodash-es/each.js'
import get from 'lodash-es/get.js'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import isarr from 'wsemi/src/isarr.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isobj from 'wsemi/src/isobj.mjs'
import defBaseMaps from './defBaseMaps.mjs'
import { readUrl } from './textOpts.mjs'


//單一底圖之各欄位: 未給與無效值皆取預設, url去除頭尾空白, 無效者為空字串而不建立圖層; maxzoom與attribution見baseMapSetting.mjs, 其餘欄位照原樣
function normBaseMap(baseMap) {
    let rd = getOptReader('w-leaflet-vue', baseMap)
    let r = { url: readUrl(rd, 'url', '') }
    each(['name', 'layers', 'colorShade'], (key) => {
        r[key] = rd(key, '', isestr)
    })
    r.type = rd.enum('type', '', ['wms', 'style'])
    r.opacity = rd.num('opacity', 1, { use: 'ratio' })
    r.visible = rd('visible', false, isbol)
    return r
}


//決定底圖清單(內部用, 不用JSDoc以免被併入對外文件), 不改寫輸入
//opt.panelBaseMaps.baseMaps給陣列即照用, 空陣列為明確之無底圖; 未給或非陣列者沿用現行清單baseMapsNow(含空清單), 尚未套用過(非陣列)時用內建清單
//回傳物件: baseMaps為清單之副本, 元素不是物件者略過, 索引以略過後者為準; bads為使用端所給清單內url無效者之序號(以略過前者為準), 清單非使用端所給者為null
function pickBaseMaps(opt, baseMapsNow) {
    let rd = getOptReader('w-leaflet-vue', get(opt, 'panelBaseMaps', null))
    let give = rd('baseMaps', null, isarr)
    let baseMaps = []
    let bads = []
    each(give || (isarr(baseMapsNow) ? baseMapsNow : defBaseMaps), (v, k) => {
        if (!isobj(v)) {
            return
        }
        let baseMap = { ...v, ...normBaseMap(v) }
        if (baseMap.url === '') {
            bads.push(k)
        }
        baseMaps.push(cloneDeep(baseMap))
    })
    return { baseMaps, bads: give ? bads : null }
}


export default pickBaseMaps
