//unit: 底圖清單之決定(src/js/baseMapList.mjs, 規則帳本 rulebook_basemap.md B13)
//  給陣列即照用, 空陣列為明確之無底圖; 未給或非陣列者, 尚未套用過時用內建清單, 其後沿用現行清單(含空清單); 元素不是物件者略過; 不改寫輸入, 結果不與輸入共用
//  各元素之欄位無效者取預設, 其餘欄位照原樣; bads為所給清單內網址無效者之原序號, 清單非使用端所給者為null
//真瀏覽器之顯示與請求由e2e-opts.test.mjs之OB1～OB4、OB6驗證
import assert from 'assert/strict'
import cloneDeep from 'lodash-es/cloneDeep.js'
import pickBaseMaps from '../src/js/baseMapList.mjs'
import defBaseMaps from '../src/js/defBaseMaps.mjs'


let bm = (name, o = {}) => ({ name, url: `https://fx.test/${name}/{z}/{x}/{y}.png`, visible: true, options: { a: [1] }, ...o })
let norm = (v) => ({ type: '', layers: '', colorShade: '', opacity: 1, ...v })

//現行清單 × 視為未給時應得之清單
let states = {
    '尚未套用過': [undefined, defBaseMaps],
    '已有清單': [[bm('現行', { visible: false })], [bm('現行', { visible: false })]],
    '現行為空清單': [[], []],
}

//各給法 × 應得之清單, null代表視為未給
let gives = {
    '未給 opt': [undefined, null],
    'opt 為 null': [null, null],
    '未給 panelBaseMaps': [{}, null],
    'panelBaseMaps 為 null': [{ panelBaseMaps: null }, null],
    'panelBaseMaps 為字串': [{ panelBaseMaps: 'abc' }, null],
    '未給 baseMaps': [{ panelBaseMaps: { show: true } }, null],
    '繼承鍵': [{ panelBaseMaps: Object.create({ baseMaps: [bm('甲')] }) }, null],
    ...Object.fromEntries([undefined, null, 5, true, 'abc', {}, { 0: bm('甲'), length: 1 }].map((v) => [`baseMaps=${JSON.stringify(v)}`, [{ panelBaseMaps: { baseMaps: v } }, null]])),
    '空陣列': [{ panelBaseMaps: { baseMaps: [] } }, []],
    '非空陣列': [{ panelBaseMaps: { baseMaps: [bm('甲'), bm('乙')] } }, [bm('甲'), bm('乙')]],
    '元素皆非物件': [{ panelBaseMaps: { baseMaps: [null, 5] } }, []],
    '夾雜非物件': [{ panelBaseMaps: { baseMaps: [null, bm('甲'), undefined, 5, 'x', [], bm('乙')] } }, [bm('甲'), bm('乙')]],
}


describe('unit-baseMapList', function() {

    for (let [state, [now, keep]] of Object.entries(states)) {
        for (let [give, [opt, want]] of Object.entries(gives)) {
            it(`BL1 ${state} × ${give}: ${want === null ? '視為未給' : `照用 ${want.length} 筆`}`, function() {
                let snap = cloneDeep([opt, now, defBaseMaps])
                let { baseMaps: r, bads } = pickBaseMaps(opt, now)
                assert.deepEqual(r, (want === null ? keep : want).map(norm))
                assert.deepEqual(bads, want === null ? null : [])
                //改寫結果不影響輸入與內建清單
                r.forEach((v) => {
                    v.visible = 'changed'
                    Object.values(v).filter((c) => c && typeof c === 'object').forEach((c) => {
                        c.changed = true
                    })
                })
                r.push('changed')
                assert.deepEqual([opt, now, defBaseMaps], snap)
            })
        }
    }

    it('BL2 各元素之欄位: 無效者取預設, 網址無效者保留該筆並記其於所給清單內之序號; 其餘欄位照原樣', function() {
        let f = (o) => pickBaseMaps({ panelBaseMaps: { baseMaps: [o] } }).baseMaps[0]
        let bad = [undefined, null, 5, NaN, true, {}, [], ['a'], () => 1]
        for (let [key, def, goods, bads] of [
            ['name', '', [['甲', '甲']], ['', ...bad]],
            ['url', '', [['a', 'a'], [' a b\n', 'a b'], ['\ufeffa', 'a'], ['\u3000a', 'a'], ['\u200ba', '\u200ba']], ['', ' ', '\t\n', '\u3000', '\ufeff', ...bad]],
            ['layers', '', [['0', '0']], ['', ...bad]],
            ['colorShade', '', [['dark', 'dark']], ['', ...bad]],
            ['type', '', [['wms', 'wms'], ['style', 'style']], ['', 'WMS', 'tile', ...bad]],
            ['opacity', 1, [[0, 0], [1, 1], [0.5, 0.5], ['0.5', 0.5], ['0', 0]], [-0.1, 1.1, 100, '', '50%', Infinity, ...bad.filter((v) => v !== 5), 5]],
            ['visible', false, [[true, true], [false, false]], [1, 0, 'true', ...bad.filter((v) => v !== true)]],
        ]) {
            for (let [v, want] of goods) assert.equal(f({ [key]: v })[key], want, `${key}=${String(v)}`)
            for (let v of bads) assert.equal(f({ [key]: v })[key], def, `${key}=${String(v)}`)
            assert.equal(f(Object.create({ [key]: goods[0][0], a: 1 }))[key], def, `${key} 繼承鍵`)
        }
        assert.deepEqual(f(bm('甲', { maxzoom: '17', attribution: 5, abc: { d: 1 } })), norm(bm('甲', { maxzoom: '17', attribution: 5, abc: { d: 1 } })))
        let give = [null, bm('甲'), bm('乙', { url: ' ' }), 'x', { name: '丙' }]
        let r = pickBaseMaps({ panelBaseMaps: { baseMaps: give } })
        assert.deepEqual([r.baseMaps.map((v) => v.name), r.bads], [['甲', '乙', '丙'], [2, 4]])
        assert.deepEqual(pickBaseMaps({}, r.baseMaps), { baseMaps: r.baseMaps, bads: null })
    })

})
