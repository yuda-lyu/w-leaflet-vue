//unit: 設定、資料集合與面板之讀取(規則帳本 rulebook_data.md), 對src/js內之純函數
//判準: 數字字串有效; null、空字串、NaN、正負無限、十六進位寫法、布林、陣列、物件皆無效而取預設; 只讀自有屬性, 讀取拋錯者視為未給; 不改寫輸入
import assert from 'assert/strict'
import fs from 'fs'
import cloneDeep from 'lodash-es/cloneDeep.js'
import { descLatLng, needLatLng, toLatLng, toLatLngs } from '../src/js/latLng.mjs'
import { isGeojson, isNoneGeojson } from '../src/js/geojsonCheck.mjs'
import { mergeIcon, readIcon } from '../src/js/iconOpts.mjs'
import readPanel from '../src/js/panelOpts.mjs'
import { findSet, getSets, isWritable, normContourSet, normGeojsonSet, normImageSet, normPoint, normPointSet, normShapeSet, readSetBase, visibleDef } from '../src/js/setOpts.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import uiRes from '../src/uiRes.mjs'


let show = (v) => (typeof v === 'string' ? `'${v}'` : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v))
//任何數值鍵皆無效者
let BAD_NUM = [NaN, Infinity, -Infinity, 'Infinity', '0x10', '0b11', '12abc', '1,234', '', ' ', null, undefined, true, false, [], [5], {}]
let BAD_STR = ['', null, undefined, 5, NaN, true, [], {}]
//顏色與網址另以只有空白者為無效: 半形與全形空白、定位與換行、不換行空白、BOM; 零寬空白不算空白
let BLANKS = [' ', '\u3000', '\t\r\n', '\u00a0', '\ufeff']
let BAD_TEXT = [...BAD_STR, ...BLANKS]
//網址去除頭尾空白, 中間者保留
let urls = (f = (v) => v) => ['x.png', ' x.png', '\ufeffx.png\n', '\u3000x.png\t'].map((v) => [v, f('x.png')]).concat([['a b.png', f('a b.png')], ['\u200bx.png', f('\u200bx.png')]])
//顏色原樣保留, 不檢查是否為有效之顏色
let colors = (f = (v) => v) => ['red', ' red ', '不是顏色'].map((v) => [v, f(v)])
let BAD_BOL = [null, undefined, 0, 1, 'true', 'false', '', [], {}]
//以自有鍵、繼承鍵、讀取拋錯之存取器給予
let own = (key, v) => ({ [key]: v })
let inherit = (key, v) => Object.create({ [key]: v })
let thrower = (key) => Object.defineProperty({}, key, {
    enumerable: true,
    get: () => {
        throw new Error('read')
    },
})
class Opt {
    constructor(key, v) {
        this[key] = v
    }
}

//以一鍵之各種給法驗讀取函數f(物件)=>值: goods為[給值,應得], bads為無效而取def者
let checkKey = (f, key, def, goods, bads) => {
    for (let [v, want] of goods) assert.deepEqual(f(own(key, v)), want, `${key}=${show(v)}`)
    for (let v of bads) assert.deepEqual(f(own(key, v)), def, `${key}=${show(v)}`)
    let v = goods[0][0]
    assert.deepEqual(f(inherit(key, v)), def, `${key} 繼承鍵`)
    assert.deepEqual(f(thrower(key)), def, `${key} 讀取拋錯`)
    assert.deepEqual(f(new Opt(key, v)), def, `${key} 類別實例`)
    for (let o of [undefined, null, 'abc', 5, [], {}]) assert.deepEqual(f(o), def, `整個設定為 ${show(o)}`)
}
let nonneg = [[5, 5], ['6', 6], [0, 0], ['0', 0], [2.5, 2.5], ['1e1', 10], [' 7 ', 7]]


describe('unit-opts', function() {

    describe('座標', function() {

        it('UV1 toLatLng: 前兩個元素為 -90～90 與任意有限數, 可為數字字串, 回傳數字之新陣列; 其餘回傳 null; needLatLng 拋固定訊息', function() {
            for (let [v, want] of [[[24, 121], [24, 121]], [['24', '121.5'], [24, 121.5]], [[90, 181], [90, 181]], [[-90, -500], [-90, -500]], [[0, 0], [0, 0]], [[24, 121, 'x'], [24, 121]]]) {
                assert.deepEqual(toLatLng(v), want)
                assert.deepEqual(needLatLng(v), want)
                assert.notEqual(toLatLng(v), v)
            }
            let bads = [...BAD_NUM.map((v) => [v, 121]), ...BAD_NUM.map((v) => [24, v]), [90.001, 121], [-90.001, 121], [24], [], { lat: 24, lng: 121 }, { 0: 24, 1: 121, length: 2 }, 'ab', '24,121', 5, null, undefined, true, () => [24, 121]]
            for (let v of bads) {
                assert.equal(toLatLng(v), null, show(v))
                assert.throws(() => needLatLng(v), { message: 'invalid latLng: must be an array of a latitude between -90 and 90 and a longitude' }, show(v))
            }
            assert.equal(descLatLng, 'must be an array of a latitude between -90 and 90 and a longitude')
        })

        it('UV2 toLatLngs: 各層皆轉為數字且空陣列保留; 任一頂點無效回傳 null; 沒有頂點或非陣列回傳空陣列; 首頂點無效不致被當成多一層; 循環引用不致無限遞迴; 不改寫輸入', function() {
            let a = [['24', '121'], [24, 122], [23, 122]]
            let A = [[24, 121], [24, 122], [23, 122]]
            for (let [v, want] of [[a, A], [[a], [A]], [[a, []], [A, []]], [[[], a], [[], A]], [[[a], [a, a]], [[A], [A, A]]], [[], []], [[[]], []], [[[], []], []], [[[[]]], [[]]]]) {
                let v0 = cloneDeep(v)
                assert.deepEqual(toLatLngs(v), want, show(v))
                assert.deepEqual(v, v0)
            }
            for (let v of ['abc', 5, null, undefined, {}, true]) assert.deepEqual(toLatLngs(v), [], show(v))
            for (let p of [[NaN, 121], [null, 121], ['', 121], [95, 121], [24], [], null, 'abc', { lat: 24, lng: 121 }]) {
                for (let k of [0, 1, 2]) {
                    let t = [...A]
                    t[k] = p
                    for (let v of [t, [t], [A, t], [[A], [t]]]) assert.equal(toLatLngs(v), null, show(v))
                }
            }
            assert.equal(toLatLngs(['abc']), null)
            assert.equal(toLatLngs([[], 'abc']), null)
            let loop = []
            loop.push(loop)
            assert.equal(toLatLngs(loop), null)
        })

    })

    describe('面板', function() {

        let bases = { panelBaseMaps: [true, 'topleft'], panelCompassRose: [false, 'topright'], panelZoom: [true, 'bottomleft'], panelScale: [true, 'bottomright'], panelLabels: [true, 'topright'], panelItems: [true, 'topleft'], panelLegends: [true, 'bottomright'] }
        let read = (panel, key) => (o) => readPanel({ [panel]: o }, panel)[key]

        it('UP1 七個面板之 show、position, 與 stopWheel、withPanel: 只收布林與四個角落', function() {
            for (let [panel, [show, position]] of Object.entries(bases)) {
                checkKey(read(panel, 'show'), 'show', show, [[!show, !show], [show, show]], BAD_BOL)
                let ps = ['topleft', 'topright', 'bottomleft', 'bottomright'].filter((v) => v !== position)
                checkKey(read(panel, 'position'), 'position', position, [...ps, position].map((v) => [v, v]), [...BAD_STR, 'abc', 'TopLeft', 'top left'])
                for (let opt of [undefined, null, 'abc', {}]) assert.deepEqual([readPanel(opt, panel).show, readPanel(opt, panel).position], [show, position], `opt=${String(opt)}`)
            }
            for (let panel of ['panelBaseMaps', 'panelItems', 'panelLegends']) checkKey(read(panel, 'stopWheel'), 'stopWheel', false, [[true, true], [false, false]], BAD_BOL)
            checkKey(read('panelCompassRose', 'withPanel'), 'withPanel', false, [[true, true], [false, false]], BAD_BOL)
        })

        it('UP2 四個面板之寬高: 大於等於 0 者寫為 px, 無效者不寫樣式, 圖例面板之 maxWidth 預設 300', function() {
            let bads = [...BAD_NUM, -1, '-1', '20px']
            for (let panel of ['panelBaseMaps', 'panelItems', 'panelLabels', 'panelLegends']) {
                let def = panel === 'panelLegends' ? { maxWidth: '300px' } : {}
                for (let key of ['width', 'maxWidth', 'height', 'maxHeight']) checkKey(read(panel, 'style'), key, def, nonneg.map(([v, n]) => [v, { ...def, [key]: `${n}px` }]), bads)
            }
        })

        it('UP3 羅盤尺寸與圖標(網址去除頭尾空白)、座標面板之文字與 useItems; useItems 不與輸入共用', function() {
            checkKey(read('panelCompassRose', 'size'), 'size', 120, nonneg, [...BAD_NUM, -1])
            for (let [key, def] of [['iconSrc', null], ['iconSrcLight', uiRes.iconCompassRoseLight], ['iconSrcDark', uiRes.iconCompassRoseDark]]) checkKey(read('panelCompassRose', key), key, def, urls(), BAD_TEXT)
            for (let [key, def] of [['title', ''], ['lng', 'Longitude'], ['lat', 'Latitude'], ['zoom', 'Zoom']]) checkKey(read('panelLabels', key), key, def, [['甲', '甲'], ['', '']], BAD_STR.filter((v) => v !== ''))
            checkKey(read('panelLabels', 'useItems'), 'useItems', ['lng', 'lat', 'zoom'], [[['zoom'], ['zoom']], [[], []], [['zoom', 'lat', 'zoom'], ['zoom', 'lat', 'zoom']], [['title', 'lat', 'x', null, 5, {}, ['lng'], 'zoom'], ['lat', 'zoom']], [['title'], []]], ['zoom', null, undefined, {}, 5])
            let useItems = ['lat']
            assert.notEqual(read('panelLabels', 'useItems')({ useItems }), useItems)
            assert.notEqual(read('panelLabels', 'useItems')({}), read('panelLabels', 'useItems')({}))
        })

        it('UP4 七個面板所讀取之鍵, 與主元件之 JSDoc 及 README 之 API 表所列者相同', function() {
            let text = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
            let doc = text('src/components/WLeafletVue.vue').split('\n').filter((v) => v.includes('@vue-prop')).map((v) => v.split(/[=\]]/)[0])
            let api = text('README.md').split('\n').find((v) => v.startsWith('| WLeafletVue |'))
            for (let panel of Object.keys(bases)) {
                let keys = new Set()
                let note = (o, key) => {
                    keys.add(key)
                    return undefined
                }
                readPanel({ [panel]: new Proxy({}, { getOwnPropertyDescriptor: note }) }, panel)
                let want = [...keys].filter((key) => typeof key === 'string' && key !== 'debug').sort() //debug為讀取器自身之鍵, 本元件未提供
                let pick = (list) => list.map((v) => v.split(`[opt.${panel}.`)[1]).filter((v) => v && !v.startsWith('baseMaps')).map((v) => v.trim()).sort()
                assert.ok(want.includes('show') && want.includes('position'), `前提: ${panel} 之鍵 ${want.join()}`)
                assert.deepEqual(pick(doc), want, `JSDoc 之 ${panel}`)
                assert.deepEqual(pick(api.split(']').filter((v) => v.includes(`[opt.${panel}.`))), want, `README 之 ${panel}`)
            }
        })

    })

    describe('資料集合', function() {

        let types = Object.keys(visibleDef)
        let norm = {
            imageSets: normImageSet,
            pointSets: (set) => normPointSet(set).base,
            polylineSets: (set) => normShapeSet('polylineSets', set),
            polygonSets: (set) => normShapeSet('polygonSets', set),
            geojsonSets: normGeojsonSet,
            contourSets: normContourSet,
        }

        it('US1 六型之 title、msg、order、visible: 面板用與圖層用之讀取結果相同; 未給 visible 者影像與等值線為 false, 其餘為 true', function() {
            assert.deepEqual(types, ['imageSets', 'pointSets', 'polylineSets', 'polygonSets', 'geojsonSets', 'contourSets'])
            assert.deepEqual(types.filter((v) => !visibleDef[v]), ['imageSets', 'contourSets'])
            for (let type of types) {
                for (let f of [norm[type], (set) => readSetBase(type, set)]) {
                    checkKey((o) => f(o).visible, 'visible', visibleDef[type], [[!visibleDef[type], !visibleDef[type]], [visibleDef[type], visibleDef[type]]], BAD_BOL)
                    checkKey((o) => f(o).order, 'order', null, [[2, 2], ['3', 3], [0, 0], [-1.5, -1.5], ['-2', -2]], BAD_NUM)
                    checkKey((o) => f(o).title, 'title', '', [['甲', '甲']], BAD_STR)
                    checkKey((o) => f(o).msg, 'msg', '', [['乙', '乙']], BAD_STR)
                }
            }
        })

        it('US3 isWritable: 顯隱可寫回者為一般物件且 visible 可改寫', function() {
            let sealed = Object.seal({ visible: true })
            for (let v of [{}, { visible: false }, Object.create(null), sealed, Object.defineProperty({}, 'visible', { get: () => true, set: () => {} })]) assert.equal(isWritable(v), true, show(v))
            let bads = [undefined, null, 5, 'abc', [], () => 1, new Opt('visible', true), Object.create({ visible: true, a: 1 }), new Map(), Object.freeze({ visible: true }), Object.freeze({}), Object.preventExtensions({}), thrower('visible')]
            bads.forEach((v, k) => assert.equal(isWritable(v), false, String(k)))
        })

        it('US2 getSets: 陣列照回原陣列, 其餘視為空陣列', function() {
            let sets = [null, 5]
            assert.equal(getSets({ pointSets: sets }, 'pointSets'), sets)
            for (let v of [undefined, null, {}, 'abc', 5]) assert.deepEqual(getSets({ pointSets: v }, 'pointSets'), [])
            for (let v of [undefined, null, 'abc']) assert.deepEqual(getSets(v, 'pointSets'), [])
        })

        it('UN1 線與面之樣式: 線寬大於等於 0, 顏色為空白以外之文字而原樣保留; 未給滑入鍵者同未滑入之值', function() {
            let fs = { polylineSets: false, polygonSets: true, geojsonSets: true }
            for (let [type, fill] of Object.entries(fs)) {
                let f = norm[type]
                let bads = [...BAD_NUM, -1]
                checkKey((o) => [f(o).style.weight, f(o).styleHover.weight], 'lineWidth', [3, 3], nonneg.map(([v, n]) => [v, [n, n]]), bads)
                checkKey((o) => [f(o).style.weight, f(o).styleHover.weight], 'lineWidthHover', [3, 3], nonneg.map(([v, n]) => [v, [3, n]]), bads)
                checkKey((o) => [f(o).style.color, f(o).styleHover.color], 'lineColor', Array(2).fill('rgba(0,150,255,1)'), colors((v) => [v, v]), BAD_TEXT)
                checkKey((o) => [f(o).style.color, f(o).styleHover.color], 'lineColorHover', Array(2).fill('rgba(0,150,255,1)'), colors((v) => ['rgba(0,150,255,1)', v]), BAD_TEXT)
                assert.deepEqual(f({ lineWidth: 5, lineColor: 'red', lineWidthHover: -1, lineColorHover: 5 }).styleHover.weight, 5)
                if (fill) {
                    let d = 'rgba(0,150,255,0.25)'
                    checkKey((o) => [f(o).style.fillColor, f(o).styleHover.fillColor], 'fillColor', [d, d], colors((v) => [v, v]), BAD_TEXT)
                    checkKey((o) => [f(o).style.fillColor, f(o).styleHover.fillColor], 'fillColorHover', [d, d], colors((v) => [d, v]), BAD_TEXT)
                    assert.deepEqual([f({}).style.fillOpacity, f({}).styleHover.fillOpacity], [1, 1])
                }
                else assert.deepEqual(Object.keys(f({}).style), ['color', 'weight'])
            }
        })

        it('UN2 等值線各鍵', function() {
            let f = (key) => (o) => normContourSet(o)[key]
            for (let [key, def] of [['lineWidth', 1], ['lineWidthHover', 3]]) checkKey(f(key), key, def, nonneg, [...BAD_NUM, -1])
            for (let [key, def] of [['fillOpacity', 0.2], ['fillOpacityHover', 0.5]]) checkKey(f(key), key, def, [[0.7, 0.7], ['0.7', 0.7], [0, 0], [1, 1]], [...BAD_NUM, -0.1, 1.01, 5])
            for (let key of ['lineColor', 'lineColorHover']) checkKey(f(key), key, '', colors(), BAD_TEXT)
            checkKey(f('changeStyleWhenHover'), 'changeStyleWhenHover', true, [[false, false], [true, true]], BAD_BOL)
            checkKey(f('legendNumDig'), 'legendNumDig', null, [[2, 2], ['2', 2], [0, 0], [100, 100]], [...BAD_NUM, -1, 2.5, 101, '2.5'])
            let fun = () => 1
            for (let key of ['legendTextFormater', 'legendTextExtra']) checkKey(f(key), key, null, [[fun, fun]], ['abc', 5, {}, null])
            let points = [[24, 121, 1]]
            checkKey(f('points'), 'points', [], [[points, points]], ['abc', 5, {}, null])
            checkKey(f('legendMsg'), 'legendMsg', '', [['<b>甲</b>', '<b>甲</b>']], BAD_STR)
        })

        it('UN6 等值線之計算與上色用鍵: 無效取預設並記其鍵名; 未給、null、空物件與空陣列不記; 門檻值轉為數字並由小到大排序; 色階之鍵轉為數字, 首末兩鍵之顏色延伸至 0 與 1; 裁切之空層去除', function() {
            let f = (key) => (o) => normContourSet(o)[key]
            let bads = (key, v) => normContourSet({ [key]: v }).bads
            let check = (key, def, goods, nones, wrongs) => {
                checkKey(f(key), key, def, goods, [...nones, ...wrongs])
                for (let v of [...goods.map((v) => v[0]), ...nones]) assert.deepEqual(bads(key, v), [], `${key}=${show(v)}`)
                for (let v of wrongs) assert.deepEqual(bads(key, v), [key], `${key}=${show(v)}`)
            }
            let fun = () => 'red'
            check('getColor', null, [[fun, fun]], [undefined, null], ['abc', 5, 0, '', false, {}, []])

            check('thresholds', [], [[[1, 2], [1, 2]], [['30', 10, ' 20 '], [10, 20, 30]], [[20], [20]], [[5, -1, 5], [-1, 5, 5]]], [undefined, null, []], ['abc', 5, 0, '', false, {}, [1, NaN], ...BAD_NUM.map((v) => [1, v])])
            let thresholds = [3, '1']
            normContourSet({ thresholds })
            assert.deepEqual(thresholds, [3, '1'], '不改寫輸入')

            let blue = { r: 0, g: 0, b: 255 }
            check('gradient', undefined, [
                [{ 0: 'red', 1: 'blue' }, { 0: 'red', 1: 'blue' }],
                [{ '0.0': '#f00', ' 0.5 ': blue, '1e0': 'rgba(1,2,3,0.5)' }, { 0: '#f00', 0.5: blue, 1: 'rgba(1,2,3,0.5)' }],
                [{ 0.8: 'blue', 0.2: 'red' }, { 0: 'red', 0.2: 'red', 0.8: 'blue', 1: 'blue' }],
                [{ 0.5: 'red' }, { 0: 'red', 0.5: 'red', 1: 'red' }],
            ], [undefined, null, {}], [[], ['red', 'blue'], 'red', 5, new Opt(0, 'red'), new Map([[0, 'red']]), { a: 'red' }, { 0: 'red', 2: 'blue' }, { '-0.1': 'red' }, { '': 'red' }, { NaN: 'red' }, ...['nocolor', 'rgb(300,0,0)', '#ggg', '', null, undefined, 5, {}, [], NaN, true, () => 'red'].map((v) => ({ 0: 'red', 1: v }))])

            let sq = [[23, '120'], [23, 121], [24, 121]]
            let Sq = [[23, 120], [23, 121], [24, 121]]
            for (let key of ['polygonClipOuter', 'polygonsClipInner', 'polygonsContainInner']) {
                check(key, [], [[sq, Sq], [[sq], [Sq]], [[[sq], [sq, sq]], [[Sq], [Sq, Sq]]], [[sq, []], [Sq]], [[[sq, []], [[]], []], [[Sq]]]], [undefined, null, [], [[]], [[], [[]]]], ['abc', 5, 0, '', false, {}, [[NaN, 121]], [[...sq, [95, 121]]], [sq, 5], ['abc']])
            }
            let r = normContourSet({ gradient: 5, getColor: 5, thresholds: 5, polygonClipOuter: 5, polygonsClipInner: 5, polygonsContainInner: 5, points: 5, legendMsg: 5 })
            assert.deepEqual(r.bads.sort(), ['getColor', 'gradient', 'polygonClipOuter', 'polygonsClipInner', 'polygonsContainInner', 'thresholds'])
        })

        it('UN3 點集合: 尺寸大於等於 0 預設 10、線寬大於等於 0 預設 1、型式與顏色', function() {
            let f = (key) => (o) => normPointSet(o).def[key]
            checkKey(f('size'), 'size', 10, nonneg, [...BAD_NUM, -1])
            checkKey(f('lineWidth'), 'lineWidth', 1, nonneg, [...BAD_NUM, -1])
            checkKey(f('type'), 'type', 'circle', [['icon', 'icon'], ['circle', 'circle']], [...BAD_STR, 'abc', 'Icon'])
            checkKey(f('lineColor'), 'lineColor', 'rgba(255,255,255,1)', colors(), BAD_TEXT)
            checkKey(f('fillColor'), 'fillColor', 'rgba(0,150,255,0.65)', colors(), BAD_TEXT)
            checkKey((o) => normPointSet(o).points, 'points', [], [[[5], [5]]], ['abc', 5, {}, null])
        })

        it('UN4 點: 有效才覆蓋集合, 尺寸與線寬須大於 0; 座標無效者標示略過而未給者不標示, 所給之 latLng 原樣保留; 點可直接給陣列, 非物件視為空物件', function() {
            let def = { type: 'circle', size: 11, lineWidth: 4, lineColor: 'c1', fillColor: 'c2' }
            let f = (key) => (o) => normPoint('p', o, def).style[key]
            let positive = nonneg.filter((v) => v[1] > 0)
            //點以展開之副本讀取: 陣列視為座標, 類別實例之自有鍵亦讀取, 故另行列出
            let check = (key, k, d, goods, bads) => {
                for (let [v, want] of goods) assert.deepEqual(f(key)(own(k, v)), want, `${k}=${show(v)}`)
                for (let v of bads) assert.deepEqual(f(key)(own(k, v)), d, `${k}=${show(v)}`)
                assert.deepEqual(f(key)(inherit(k, goods[0][0])), d)
            }
            check('radius', 'size', 11, positive, [...BAD_NUM, 0, '0', -1])
            check('weight', 'lineWidth', 4, positive, [...BAD_NUM, 0, '0', -1])
            check('color', 'lineColor', 'c1', colors(), BAD_TEXT)
            check('fillColor', 'fillColor', 'c2', colors(), BAD_TEXT)
            assert.equal(f('fillOpacity')({}), 1)
            for (let v of [...BAD_STR, 'abc']) {
                assert.equal(normPoint('p', { type: v }, def).point.type, 'circle')
                assert.equal(normPoint('p', { type: v }, { ...def, type: 'icon' }).point.type, 'icon')
            }
            let r = normPoint('p', { type: 'icon', iconSize: ['3', 4] }, def)
            assert.deepEqual([r.style, r.icon, r.point.type], [null, { iconSize: [3, 4] }, 'icon'])
            assert.deepEqual([normPoint('p', { type: 'icon' }, def).icon, normPoint('p', {}, def).icon], [null, null])
            //座標
            for (let [v, useLatLng, skip] of [[['24', 121], [24, 121], false], [[24, 121, 3], [24, 121], false], [[NaN, 121], null, true], ['abc', null, true], [{ lat: 1, lng: 2 }, null, true], [5, null, true], ['', null, true], [[24], null, true], [[], null, false], [null, null, false], [undefined, null, false]]) {
                let point = { latLng: v, a: 1 }
                let t = normPoint('p', point, def)
                assert.deepEqual([t.point.useLatLng, t.skip, t.point.a, t.point.id], [useLatLng, skip, 1, 'p'], show(v))
                assert.equal(t.point.latLng, v)
                assert.deepEqual(point, { latLng: v, a: 1 })
            }
            assert.deepEqual(normPoint('p', ['24', 121, 7], def).point, { id: 'p', latLng: ['24', 121], type: 'circle', title: '', msg: '', useLatLng: [24, 121] })
            assert.deepEqual([normPoint('p', [24], def).skip, normPoint('p', [], def).skip], [true, false])
            for (let v of [null, undefined, 5, 'abc', true]) assert.deepEqual(normPoint('p', v, def), { point: { id: 'p', type: 'circle', title: '', msg: '', useLatLng: null }, skip: false, icon: null, style: { radius: 11, fillColor: 'c2', fillOpacity: 1, color: 'c1', weight: 4 } }, show(v))
        })

        it('UN8 類別實例: 點採用其自有欄位, 繼承之鍵與存取器不讀取; 集合視為未給', function() {
            class Point {
                constructor() {
                    this.latLng = [23, 121]
                    this.title = '甲'
                }

                get msg() {
                    return '乙'
                }
            }
            Point.prototype.size = 99
            let def = normPointSet({}).def
            let r = normPoint('p', new Point(), def)
            assert.deepEqual([r.point.useLatLng, r.point.title, r.point.msg, r.style.radius, r.skip], [[23, 121], '甲', '', def.size, false])
            let set = normPointSet(new Opt('points', [[23, 121]]))
            assert.deepEqual([set.points, set.base.title], [[], ''])
        })

        it('UN7 點之 title、msg 與集合同一讀法; id 為非空字串或有限數, 其餘用預設編號, 點與集合皆同; 圖標之 zIndexOffset 為有限數', function() {
            let def = normPointSet({ type: 'icon' }).def
            let f = (key) => (v) => normPoint('p', { [key]: v }, def).point[key]
            for (let key of ['title', 'msg']) {
                assert.equal(f(key)('<b>甲</b>'), '<b>甲</b>')
                for (let v of BAD_STR) assert.equal(f(key)(v), '', `${key}=${show(v)}`)
                assert.equal(normPoint('p', inherit(key, '甲'), def).point[key], '')
            }
            for (let [v, want] of [[5, 5], ['-3', -3], [0, 0], [1.5, 1.5]]) assert.equal(f('zIndexOffset')(v), want)
            for (let v of BAD_NUM) assert.equal(f('zIndexOffset')(v), null, show(v))
            let ids = [[v => f('id')(v), 'p'], ...['pointSets', 'polylineSets', 'polygonSets', 'geojsonSets', 'contourSets'].map((type) => [(v) => (type === 'pointSets' ? normPointSet({ id: v }, '預設').base : type === 'geojsonSets' ? normGeojsonSet({ id: v }, '預設') : type === 'contourSets' ? normContourSet({ id: v }, '預設') : normShapeSet(type, { id: v }, '預設')).id, '預設'])]
            for (let [g, d] of ids) {
                for (let v of ['自訂', 'a.b[0]', 5, 0, '5']) assert.equal(g(v), v)
                for (let v of ['', null, undefined, NaN, Infinity, true, [], ['a'], {}, () => 1]) assert.equal(g(v), d, show(v))
            }
        })

        it('UN5 圖標: 逐鍵判定, 任一元素無效即視為未給; 點優先; 三鍵皆有效才用自訂圖標; 錨點之預設', function() {
            let f = (o) => readIcon(getOptReader('t', o))
            for (let key of ['iconSize', 'iconAnchor', 'popupAnchor', 'tooltipAnchor']) {
                let pos = key === 'iconSize'
                let exact = pos || key === 'iconAnchor'
                let goods = [[[30, '60'], [30, 60]], [[1.5, 2], [1.5, 2]], ...(pos ? [] : [[[0, -5], [0, -5]]]), ...(exact ? [] : [[[1, 2, 3], [1, 2]]])]
                let bads = [...BAD_NUM.map((v) => [v, 5]), ...BAD_NUM.map((v) => [5, v]), [5], [], 'ab', 5, null, { 0: 1, 1: 2, length: 2 }, ...(exact ? [[1, 2, 3]] : []), ...(pos ? [[0, 5], [5, 0], [-1, 5], [5, -1]] : [])]
                checkKey(f, key, null, goods.map(([v, want]) => [v, { [key]: want }]), bads)
            }
            checkKey(f, 'iconSrc', null, urls((v) => ({ iconSrc: v })), BAD_TEXT)
            let def = { iconUrl: uiRes.iconPoint, iconSize: [24, 40], iconAnchor: [12, 40], popupAnchor: [0, -16], tooltipAnchor: [0, -40 / 3.5] }
            let set = { iconSrc: 'a.png', iconSize: [30, 60], iconAnchor: [1, 2] }
            let own = { iconUrl: 'a.png', iconSize: [30, 60], iconAnchor: [1, 2], popupAnchor: [0, -40], tooltipAnchor: [0, -40] }
            for (let args of [[null], [null, null], [{}]]) assert.deepEqual(mergeIcon(...args), def)
            assert.deepEqual(mergeIcon(set), own)
            assert.deepEqual(mergeIcon(null, set), own)
            for (let key of Object.keys(set)) assert.deepEqual(mergeIcon({ ...set, [key]: undefined }), def, `缺 ${key}`)
            assert.deepEqual(mergeIcon({ popupAnchor: [3, 4], tooltipAnchor: [5, 6] }), { ...def, popupAnchor: [3, 4], tooltipAnchor: [5, 6] })
            assert.deepEqual(mergeIcon({ ...set, popupAnchor: [3, 4] }, { iconSize: [9, 15], popupAnchor: [7, 8] }), { ...own, iconSize: [9, 15], popupAnchor: [7, 8], tooltipAnchor: [0, -10] })
        })

        it('UD1 影像: 網址為空白以外之文字(載入時去除頭尾空白)且四至皆有效才有 bounds, 可為數字字串; 其餘標示略過', function() {
            let image = { url: 'a.png', latMin: 23, latMax: 24, lngMin: 120, lngMax: 121 }
            let f = (o) => {
                let r = normImageSet({ image: o })
                return [r.bounds, r.skip]
            }
            let ok = [[[23, 120], [24, 121]], '']
            assert.deepEqual(f(image), ok)
            assert.deepEqual(f({ ...image, latMin: '23', latMax: '24', lngMin: '120', lngMax: '121' }), ok)
            assert.deepEqual(f({ ...image, latMin: -90, latMax: 90, lngMin: -500, lngMax: 0 }), [[[-90, -500], [90, 0]], ''])
            let no = [null, 'image']
            for (let key of Object.keys(image)) {
                for (let v of key === 'url' ? BAD_TEXT : BAD_NUM) assert.deepEqual(f({ ...image, [key]: v }), no, `${key}=${show(v)}`)
                if (key.startsWith('lat')) for (let v of [90.1, -90.1]) assert.deepEqual(f({ ...image, [key]: v }), no, `${key}=${v}`)
            }
            for (let v of [undefined, null, 'abc', 5, [], {}]) assert.deepEqual(f(v), no, show(v))
            for (let [url, want] of urls()) assert.equal(normImageSet({ image: { ...image, url } }).useUrl, want, show(url))
            assert.equal(normImageSet({ image: null }).useUrl, '')
        })

        it('UD2 折線與多邊形: useLatLngs 為繪製用, 無效者為空陣列並標示略過', function() {
            for (let type of ['polylineSets', 'polygonSets']) {
                let f = (latLngs) => {
                    let r = normShapeSet(type, { latLngs })
                    return [r.useLatLngs, r.skip]
                }
                assert.deepEqual(f([['24', 121], [23, 121]]), [[[24, 121], [23, 121]], ''])
                assert.deepEqual(f([[24, 121], [NaN, 121]]), [[], 'latLngs'])
                for (let v of [undefined, null, 'abc', [], [[]]]) assert.deepEqual(f(v), [[], ''], show(v))
            }
        })

        it('UD3 geojson: 可交 Leaflet 繪製者為有效; 未給、null、{} 不標示略過; latLngs 取自 MultiPolygon', function() {
            let P = [121, 23]
            let geo = (type, coordinates) => ({ type, coordinates })
            let F = (geometry) => ({ type: 'Feature', geometry })
            let FC = (features) => ({ type: 'FeatureCollection', features })
            let goods = [
                geo('Point', P), geo('Point', ['121', '23', 5]), geo('MultiPoint', [P]), geo('LineString', [P, P]), geo('MultiLineString', [[P], []]), geo('Polygon', [[P, P]]), geo('MultiPolygon', [[[P]]]), geo('LineString', []),
                F(geo('Point', P)), F(null), F(undefined), FC([]), FC([F(null), F(geo('Point', P)), {}, FC([F(geo('Point', P))])]),
                ...[undefined, null, 5, NaN, '高程', ''].map((v) => geo('Point', [...P, v])), geo('LineString', [[...P, 1, 'a', null]]),
                { type: 'GeometryCollection', geometries: [geo('Point', P), null, { type: 'GeometryCollection', geometries: [] }] }, F({ type: 'GeometryCollection', geometries: [] }),
            ]
            let bads = [
                geo('Point', [121]), geo('Point', null), geo('Point'), geo('Point', [null, 23]), geo('Point', [NaN, 23]), geo('Point', [121, Infinity]), geo('Point', ['', 23]), geo('Point', [true, 23]), geo('Point', ['0x10', 23]),
                ...[{}, { valueOf: null, toString: null }, [], [1], true, () => 1, Symbol('a')].flatMap((v) => [geo('Point', [...P, v]), geo('Point', [...P, 1, v])]), F(geo('Polygon', [[[...P, {}]]])),
                geo('MultiPoint', P), geo('LineString', P), geo('MultiLineString', [P]), geo('Polygon', [P]), geo('MultiPolygon', [[P]]), geo('LineString', 'abc'), geo('point', P), geo('constructor', P), geo('Abc', P),
                F(geo('Point', [])), F({}), F('abc'), F(5), FC(5), FC({}), FC([null]), FC(['abc']), FC([F(geo('Polygon', [P]))]), { type: 'FeatureCollection' }, { type: 'GeometryCollection' }, { type: 'GeometryCollection', geometries: [5] }, { type: 'GeometryCollection', geometries: [geo('Point', [])] },
                [], 'abc', 5, true,
            ]
            for (let v of goods) assert.equal(isGeojson(v), true, show(v))
            for (let v of [...bads, undefined, null, {}]) assert.equal(isGeojson(v), false, show(v))
            for (let v of [undefined, null, {}]) assert.equal(isNoneGeojson(v), true)
            for (let v of [...bads, ...goods]) assert.equal(isNoneGeojson(v), false, show(v))
            let loop = FC([])
            loop.features.push(loop)
            assert.equal(isGeojson(loop), false)
            let loop2 = { type: 'GeometryCollection', geometries: [] }
            loop2.geometries.push(loop2)
            assert.equal(isGeojson(loop2), false)
            //巢狀: 100層以內有效, 循環引用於任一層皆無效, 同一物件重複引用者有效
            let nest = (n, wrap, v) => Array.from({ length: n }).reduce((r) => wrap(r), v)
            let GC = (g) => ({ type: 'GeometryCollection', geometries: [g] })
            let p = geo('Point', P)
            for (let [name, wrap, v] of [['GeometryCollection', GC, p], ['FeatureCollection', (f) => FC([f]), F(p)]]) {
                for (let [n, want] of [[17, true], [100, true], [101, false]]) assert.equal(isGeojson(nest(n, wrap, v)), want, `${name} ${n} 層`)
            }
            let inner = GC(p)
            inner.geometries.push(GC(inner))
            assert.equal(isGeojson(F(GC(inner))), false)
            let same = GC(p)
            assert.equal(isGeojson({ type: 'GeometryCollection', geometries: [same, same, GC(same)] }), true)
            //集合
            let f = (geojson) => {
                let r = normGeojsonSet({ geojson })
                return [r.useGeojson, r.latLngs, r.skip]
            }
            for (let v of [undefined, null, {}]) assert.deepEqual(f(v), [FC([]), [], ''])
            for (let v of bads) assert.deepEqual(f(v), [FC([]), [], 'geojson'], show(v))
            let m = FC([F(geo('MultiPolygon', [[[P]], [[P, P]]])), F(geo('Point', P)), F(geo('MultiPolygon', [[[P, P, P]]]))])
            assert.deepEqual(f(m), [m, [[[P]], [[P, P]], [[P, P, P]]], ''])
            assert.equal(f(m)[0], m)
        })

        it('UD4 各函數皆不改寫輸入(深度凍結仍可執行)', function() {
            let freeze = (v) => {
                if (typeof v === 'object' && v !== null) Object.values(Object.freeze(v)).forEach(freeze)
                return v
            }
            let set = freeze({ title: 'a', order: '1', visible: null, type: 'icon', iconSize: ['1', 2], latLngs: [['24', 121], [24, NaN]], points: [['24', 121]], image: { url: 'a' }, geojson: { type: 'FeatureCollection', features: [{ type: 'Feature', geometry: null }] }, lineWidth: '5' })
            for (let type of types) norm[type](set)
            normPoint('p', freeze({ latLng: ['24', 121], iconSize: ['1', 2] }), freeze(normPointSet(set).def))
            for (let panel of ['panelBaseMaps', 'panelCompassRose', 'panelLabels', 'panelLegends']) readPanel(freeze({ [panel]: { width: '5', useItems: ['lat'] } }), panel)
        })

        it('UD5 geojson 之各層引用同一物件: 每個清單只讀取一次, 深度 30 層於 10 毫秒內完成; 判定與逐一走訪者相同(含循環引用、超過 100 層、兼具兩種清單者)', function() {
            let n = 0
            let list = (type, key, v) => Object.defineProperty({ type }, key, {
                enumerable: true,
                get: () => {
                    n++
                    return [v, v]
                },
            })
            let GC = (v) => list('GeometryCollection', 'geometries', v)
            let FC = (v) => list('FeatureCollection', 'features', v)
            let nest = (k, wrap, v) => Array.from({ length: k }).reduce((r) => wrap(r), v)
            let point = { type: 'Point', coordinates: [121, 23] }
            let feature = { type: 'Feature', geometry: point }
            for (let [name, wrap, v] of [['GeometryCollection', GC, point], ['FeatureCollection', FC, feature]]) {
                for (let [k, want] of [[14, true], [14, false]]) {
                    n = 0
                    assert.equal(isGeojson(nest(k, wrap, want ? v : { type: 'Point', coordinates: [121] })), want, name)
                    assert.ok(n <= k * 10, `${name} ${k} 層讀取清單 ${n} 次`)
                }
                let ms = Infinity
                for (let i = 0; i < 5 && ms >= 10; i++) {
                    let geojson = nest(30, wrap, v)
                    let t0 = performance.now()
                    assert.equal(isGeojson(geojson), true)
                    ms = Math.min(ms, performance.now() - t0)
                }
                assert.ok(ms < 10, `${name} 30 層費時 ${ms} 毫秒`)
                //同一物件先後用於不同深度: 各處皆須計其所在之深度
                let s = nest(60, wrap, v)
                for (let [k, want] of [[39, true], [40, false]]) {
                    for (let vs of [[s, nest(k, wrap, s)], [nest(k, wrap, s), s]]) {
                        let top = name === 'FeatureCollection' ? { type: name, features: vs } : { type: name, geometries: vs }
                        assert.equal(isGeojson(top), want, `${name} 合計 ${61 + k} 層`)
                    }
                }
                //每層兩個不同之清單, 皆引用下一層之兩個: 不同清單所含之同一物件亦只讀取一次
                let multi = (vs) => (name === 'FeatureCollection' ? { type: name, features: vs } : { type: name, geometries: vs })
                let count2 = 0
                let pair = (vs) => [0, 1].map(() => {
                    let r = multi(vs)
                    let key = name === 'FeatureCollection' ? 'features' : 'geometries'
                    return Object.defineProperty(r, key, {
                        get: () => {
                            count2++
                            return vs
                        },
                    })
                })
                let vs = [v]
                for (let i = 0; i < 14; i++) vs = pair(vs)
                assert.equal(isGeojson(multi(vs)), true)
                assert.ok(count2 <= 14 * 2 * 10, `${name} 每層兩個清單讀取 ${count2} 次`)
                //空清單與只含沒有幾何之元素者各計一層: 位於第100層有效, 第101層無效, 已於較淺處驗過者亦同
                let nones = name === 'FeatureCollection' ? [{}, { type: 'Feature', geometry: null, coordinates: [121, 23] }] : [null]
                for (let e of [multi([]), ...nones.map((t) => multi([t]))]) {
                    let chain = (k) => Array.from({ length: k }).reduce((r) => multi([r]), e)
                    for (let [k, want] of [[98, true], [99, false]]) {
                        assert.equal(isGeojson(multi([chain(k)])), want, `${name} 空清單位於第 ${k + 2} 層`)
                        assert.equal(isGeojson(multi([e, chain(k)])), want, `${name} 空清單先用於第 2 層, 再位於第 ${k + 2} 層`)
                    }
                }
            }

            //oracle, 依規則逐一走訪而不記錄
            let isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v)
            let isNone = (v) => v === undefined || v === null
            let geometry = (v, ps) => {
                if (!isObj(v)) return false
                if (v.type === 'GeometryCollection') return ps.length < 100 && !ps.includes(v) && Array.isArray(v.geometries) && v.geometries.every((g) => isNone(g) || geometry(g, [...ps, v]))
                return v.type === 'Point' && v.coordinates.length === 2
            }
            let whole = (v, ps = []) => {
                if (!isObj(v)) return false
                if (v.features) return ps.length < 100 && !ps.includes(v) && Array.isArray(v.features) && v.features.every((f) => isObj(f) && ((!f.geometries && !f.geometry && !f.features && !f.coordinates) || whole(f, [...ps, v])))
                if (v.type === 'Feature') return isNone(v.geometry) || geometry(v.geometry, ps)
                return geometry(v, ps)
            }
            //固定種子之隨機結構: 各節點隨機引用其他節點(含自己與祖先)
            let seed = 7
            let rand = (k) => {
                seed = (seed * 1103515245 + 12345) % 2147483648
                return Math.floor(seed / 65536) % k
            }
            let count = [0, 0]
            for (let i = 0; i < 4000; i++) {
                let nodes = Array.from({ length: 2 + rand(5) }, () => [
                    { type: 'GeometryCollection', geometries: [] },
                    { type: 'FeatureCollection', features: [] },
                    { type: 'GeometryCollection', geometries: [], features: [] },
                    { type: 'Feature', geometry: null },
                    point,
                ][rand(5)]).map((v) => (v === point ? v : { ...v, ...(v.geometries ? { geometries: [] } : {}), ...(v.features ? { features: [] } : {}) }))
                nodes.forEach((v, k) => {
                    //多往後引用而少往前, 使有效與循環者皆有
                    let pick = () => (rand(8) === 0 ? nodes[rand(nodes.length)] : nodes[k + 1 + rand(3)] || point)
                    for (let key of ['geometries', 'features']) {
                        if (v[key]) v[key].push(...Array.from({ length: rand(4) }, pick))
                    }
                    if (v.type === 'Feature') v.geometry = rand(4) === 0 ? null : pick()
                })
                let want = whole(nodes[0])
                count[want ? 1 : 0]++
                assert.equal(isGeojson(nodes[0]), want, `第 ${i} 組`)
            }
            assert.ok(Math.min(...count) > 400, `無效與有效之組數 ${count}`)
        })

        it('UD7 findSet: 索引 k 仍為該組者優先, 否則為該物件首次出現之索引; 不是物件者只看索引 k; 沒有者為 -1, 含索引 k 等於長度而該組未給者', function() {
            let a = {}
            let b = {}
            for (let [sets, set, k, want] of [
                [[a, b, a], a, 2, 2], [[a, b, a], a, 0, 0], [[a, b, a], a, 1, 0], [[a, b], b, 0, 1], [[b], a, 0, -1], [[], a, 0, -1],
                [['x', 'y'], 'y', 1, 1], [['x', 'y'], 'y', 0, -1], [['x'], 'x', 1, -1], [[null], null, 0, 0], [[a], null, 0, -1],
                [[a], undefined, 1, -1], [[], undefined, 0, -1], [[undefined], undefined, 0, 0],
            ]) assert.equal(findSet(sets, set, k), want, `${sets.length} 組, 索引 ${k}, 預期 ${want}`)
        })

        it('UD6 geojson 之 latLngs: 數量多時逐一收集, 一筆含 20 萬個與 4 萬筆各一個皆依序且不溢位', function() {
            let rings = Array.from({ length: 200000 }, (v, k) => [[[k % 180, 0]]])
            let mk = (features) => ({ geojson: { type: 'FeatureCollection', features: features.map((coordinates) => ({ type: 'Feature', geometry: { type: 'MultiPolygon', coordinates } })) } })
            let same = (a, b) => a.length === b.length && a.every((v, k) => v === b[k])
            assert.ok(same(normGeojsonSet(mk([rings])).latLngs, rings), '一筆含 20 萬個')
            let some = rings.slice(0, 40000)
            let set = mk(some.map((v) => [v]))
            let ms = Infinity
            for (let i = 0; i < 5 && ms >= 700; i++) {
                let t0 = performance.now()
                let { latLngs } = normGeojsonSet(set)
                ms = Math.min(ms, performance.now() - t0)
                assert.ok(same(latLngs, some), '4 萬筆各一個')
            }
            assert.ok(ms < 700, `4 萬筆費時 ${ms} 毫秒(隨數量之平方增加者逾 1 秒)`)
        })

    })

})
