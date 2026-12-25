//unit: 底圖選用欄位之正規化與圖層群組之鍵、樣式之主要來源與來源之網址(規則帳本 rulebook_basemap.md B3、B7)
import assert from 'assert/strict'
import { getBaseMapSetting, getMainSource, getSourceUrl, toAttribution, toMaxNativeZoom } from '../src/js/baseMapSetting.mjs'


describe('unit-baseMapSetting', function() {

    it('BS1 maxzoom: 大於等於0之有效數字或數字字串為有效, 小數無條件捨去', function() {
        let cases = [[17, 17], ['17', 17], [0, 0], ['0', 0], [14.7, 14], ['14.7', 14]]
        for (let [v, r] of cases) assert.equal(toMaxNativeZoom(v), r, JSON.stringify(v))
    })

    it('BS2 maxzoom: 負值、非有限數、非數值皆視為未給', function() {
        for (let v of [-1, '-1', NaN, Infinity, -Infinity, '', ' ', null, undefined, true, false, '0x10', 'abc', [], [17], {}, () => 17]) {
            assert.equal(toMaxNativeZoom(v), null, `${typeof v}: ${String(v)}`)
        }
    })

    it('BS3 attribution: 非空字串保留文字與連結, 其餘視為未給', function() {
        assert.equal(toAttribution('&copy; <a href="https://a.example" target="_blank">A</a>'), '&copy; <a href="https://a.example" target="_blank">A</a>')
        for (let v of ['', null, undefined, 5, true, ['a'], { a: 1 }]) assert.equal(toAttribution(v), null, JSON.stringify(v))
    })

    it('BS4 attribution: 去除腳本、事件屬性與 javascript: 連結', function() {
        let r = toAttribution('A<script>window.x=1</script><img src=x onerror="window.x=1"><a href="javascript:window.x=1" onclick="window.x=1">B</a>')
        assert.ok(r.includes('A') && r.includes('B'), r)
        assert.ok(!/<script|onerror|onclick|javascript:/i.test(r), r)
    })

    it('BS5 圖磚型與WMS型: 設定含來源標示與 maxNativeZoom, 未給 maxzoom 時不寫鍵', function() {
        for (let type of [undefined, 'wms']) {
            let s = getBaseMapSetting({ name: 'n', type, maxzoom: '17', attribution: 'A' }, 2)
            assert.deepEqual([s.attribution, s.options], ['A', { maxNativeZoom: 17 }])
            s = getBaseMapSetting({ name: 'n', type, maxzoom: -1, attribution: 5 }, 2)
            assert.deepEqual([s.attribution, s.options], [null, {}])
        }
    })

    it('BS6 鍵: 序號、名稱、來源標示、最大層級之有效值改變者皆不同(未給與字串 null 亦不同); 其他欄位或等價給法改變者相同', function() {
        let base = { name: 'n', url: 'u', visible: true, opacity: 1, maxzoom: 17, attribution: 'A' }
        let key = (o = {}, k = 0) => getBaseMapSetting({ ...base, ...o }, k).key
        let diffs = [key(), key({}, 1), key({ name: 'm' }), key({ maxzoom: 5 }), key({ maxzoom: undefined }), key({ attribution: 'B' }), key({ attribution: undefined }), key({ attribution: 'null' }), key({ name: null }), key({ name: 'null' })]
        assert.equal(new Set(diffs).size, diffs.length)
        for (let o of [{ visible: false }, { opacity: 0.5 }, { url: 'v' }, { colorShade: 'dark' }, { maxzoom: '17' }, { maxzoom: 17.9 }]) assert.equal(key(o), key(), JSON.stringify(o))
    })

    it('BS7 向量型: 來源標示與最大層級不生效亦不影響鍵, 選項帶名稱', function() {
        let s = getBaseMapSetting({ name: 'n', type: 'style', url: 'u', maxzoom: 5, attribution: 'A' }, 0)
        assert.deepEqual(s, { key: getBaseMapSetting({ name: 'n', type: 'style', url: 'u' }, 0).key, attribution: null, options: { name: 'n' } })
    })

    it('BS8 主要來源: 最多圖層引用者; 無來源或非預期輸入為空字串', function() {
        let layers = (...ss) => ({ layers: ss.map((source) => ({ source })) })
        assert.equal(getMainSource(layers(undefined, 'a', 'b', 'b')), 'b')
        assert.equal(getMainSource(layers('a')), 'a')
        for (let v of [layers(undefined), { layers: [] }, {}, undefined, null]) assert.equal(getMainSource(v), '')
    })

    it('BS9 來源之網址: 說明檔、影像(url)或 GeoJSON(data)之網址; 直接給圖磚網址、資料內容或非預期輸入為空字串', function() {
        assert.equal(getSourceUrl({ type: 'vector', url: 'https://a.example/tj' }), 'https://a.example/tj')
        assert.equal(getSourceUrl({ type: 'geojson', data: 'https://a.example/g' }), 'https://a.example/g')
        for (let v of [{ type: 'raster', tiles: ['https://a.example/{z}'] }, { type: 'geojson', data: { type: 'FeatureCollection', features: [] } }, { url: ['a'] }, {}, undefined, null]) assert.equal(getSourceUrl(v), '')
    })

})
