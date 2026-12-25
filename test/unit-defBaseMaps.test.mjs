//unit: 內建底圖清單與權杖守門(規則帳本 rulebook_basemap.md B1、B2、B4)
//緣起: 預設底圖曾用需存取權杖之服務, 權杖失效後使用端之底圖整片空白
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import clearXSS from 'wsemi/src/clearXSS.mjs'
import defBaseMaps from '../src/js/defBaseMaps.mjs'


let ROOT = fileURLToPath(new URL('../', import.meta.url))
let FD_TMP = path.join(ROOT, 'test', '_tmp', 'unit-defBaseMaps')


//B1: 名稱、類型、網址、深淺, 順序同此
let LIST = [
    ['OpenFreeMap(淺灰)', 'style', 'https://tiles.openfreemap.org/styles/positron', 'light'],
    ['OpenFreeMap(明亮)', 'style', 'https://tiles.openfreemap.org/styles/bright', 'light'],
    ['OpenFreeMap(自由)', 'style', 'https://tiles.openfreemap.org/styles/liberty', 'light'],
    ['OpenFreeMap(峽灣)', 'style', 'https://tiles.openfreemap.org/styles/fiord', 'dark'],
    ['OpenFreeMap(深色)', 'style', 'https://tiles.openfreemap.org/styles/dark', 'dark'],
    ['OpenStreetMap', undefined, 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', 'light'],
    ['OpenTopoMap', undefined, 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', 'light'],
]


//B2: 權杖樣式, 以字串拼接使本檔不自我命中
let RE_TOKEN = new RegExp('(?:^|[^\\w.])(?:p|s)' + 'k\\.[\\w-]{20,}\\.[\\w-]{10,}')
let RE_PARAM = new RegExp('[?&](?:[\\w-]*(?:' + 'token|key)|ak|tk)' + '=([^\\s&\'"`<>()]+)', 'gi') //參數名以token或key結尾, 或為ak、tk
let RE_PLACEHOLDER = /^(?:YOUR|\{|\$\{|\[|\*|x+$|\.\.\.)/i //佔位: YOUR_TOKEN、{token}、${token}、[token]、***、xxx、...
let RE_BINARY = /\.(?:png|jpe?g|gif|webp|avif|ico|bmp|tiff?|pdf|zip|gz|tgz|7z|rar|woff2?|ttf|otf|eot|mp[34]|webm|ogg|wav|wasm|pbf|mvt|docx|xlsx|pptx|sqlite|db)$/i

//還原網址於HTML與百分號編碼內之寫法
let decode = (line) => line.replace(/&amp;/gi, '&').replace(/%3F/gi, '?').replace(/%26/g, '&').replace(/%3D/gi, '=').replace(/%7B/gi, '{')

let hasToken = (line) => {
    let s = decode(line)
    return RE_TOKEN.test(s) || [...s.matchAll(RE_PARAM)].some((m) => !RE_PLACEHOLDER.test(m[1]))
}

//掃描檔案或資料夾, 回傳檔數與命中處(只有檔名與行號, 不含內容)
let scan = (targets) => {
    let r = { n: 0, hits: [] }
    let walk = (fp) => {
        if (fs.statSync(fp).isDirectory()) {
            fs.readdirSync(fp).filter((n) => n !== '_tmp').forEach((n) => walk(path.join(fp, n)))
            return
        }
        if (RE_BINARY.test(fp)) return
        r.n++
        fs.readFileSync(fp, 'utf8').split(/\r?\n/).forEach((line, i) => {
            if (hasToken(line)) r.hits.push(`${path.basename(fp)}:${i + 1}`)
        })
    }
    targets.forEach(walk)
    return r
}

//範例頁之opt: 執行其<script>, 匯入之元件與套件以空函數代替
let readOpt = (file) => {
    let code = /<script>([\s\S]*?)<\/script>/.exec(fs.readFileSync(path.join(ROOT, 'src', file), 'utf8'))[1]
    let names = [...code.matchAll(/^import (\w+) from .*$/gm)].map((m) => m[1])
    code = code.replace(/^import .*$/gm, '').replace('export default', 'return')
    let gen = new Function(...names, code) //eslint-disable-line no-new-func
    return gen(...names.map(() => () => {})).data().opt
}

let text = (html) => html.replace(/<[^>]*>/g, '').replaceAll('&copy;', '©')


describe('unit-defBaseMaps', function() {

    after(function() {
        fs.rmSync(FD_TMP, { recursive: true, force: true })
    })

    it('DB1 內建清單之名稱、類型、網址、深淺與順序固定, 網址皆以 https:// 開頭且不帶查詢參數', function() {
        assert.deepEqual(defBaseMaps.map((bm) => [bm.name, bm.type, bm.url.split('?')[0], bm.colorShade]), LIST)
        assert.deepEqual(defBaseMaps.filter((bm) => bm.url.includes('?') || !bm.url.startsWith('https://')).map((bm) => bm.name), [])
    })

    it('DB2 恰有 OpenFreeMap(淺灰) 一筆可見, 每筆皆明給 visible 與 opacity', function() {
        assert.deepEqual(defBaseMaps.filter((bm) => bm.visible).map((bm) => bm.name), ['OpenFreeMap(淺灰)'])
        assert.deepEqual(defBaseMaps.filter((bm) => typeof bm.visible !== 'boolean' || bm.opacity !== 1).map((bm) => bm.name), [])
    })

    it('DB3 圖磚型皆有服務之最大層級與來源標示, 文字與連結依服務條款且淨化後不變; 向量型不給這兩欄', function() {
        let tiles = defBaseMaps.filter((bm) => bm.type !== 'style')
        assert.deepEqual(tiles.map((bm) => [bm.name, bm.maxzoom, text(bm.attribution)]), [
            ['OpenStreetMap', 19, '© OpenStreetMap contributors'],
            ['OpenTopoMap', 17, 'Kartendaten: © OpenStreetMap-Mitwirkende, SRTM | Kartendarstellung: © OpenTopoMap (CC-BY-SA)'],
        ])
        let hrefs = (s) => [...s.matchAll(/href="([^"]*)"/g)].map((m) => m[1])
        assert.deepEqual(hrefs(tiles[0].attribution), ['https://www.openstreetmap.org/copyright'])
        assert.deepEqual(hrefs(tiles[1].attribution), ['https://www.openstreetmap.org/copyright', 'https://opentopomap.org', 'https://creativecommons.org/licenses/by-sa/3.0/'])
        for (let bm of tiles) assert.equal(clearXSS(bm.attribution), bm.attribution, bm.name)
        assert.deepEqual(defBaseMaps.filter((bm) => bm.type === 'style' && ('maxzoom' in bm || 'attribution' in bm)).map((bm) => bm.name), [])
    })

    it('DB4 範例頁 AppPBMBaseMaps: 以 OpenStreetMap 為可見, 內建服務之各欄與內建清單相同', function() {
        let bms = readOpt('AppPBMBaseMaps.vue').panelBaseMaps.baseMaps
        assert.deepEqual(bms.map((bm) => [bm.name, bm.visible]), [['OpenStreetMap', true], ['OpenTopoMap', false], ['OpenFreeMap(Liberty)', false]])
        for (let bm of bms) {
            let def = defBaseMaps.find((v) => v.url === bm.url)
            assert.ok(def, `${bm.name} 之網址須與內建清單相同`)
            assert.deepEqual([bm.type, bm.colorShade, bm.maxzoom, bm.attribution], [def.type, def.colorShade, def.maxzoom, def.attribution], bm.name)
        }
    })

    it('DB5 src、test、sgud、README.md 無權杖形狀之字串與帶金鑰參數之網址', function() {
        let r = scan(['src', 'test', 'sgud', 'README.md'].map((f) => path.join(ROOT, f)))
        assert.ok(r.n > 100, `前提: 確有掃描檔案, 實際 ${r.n}`)
        assert.deepEqual(r.hits, [], '命中處(檔名:行號), 內容不印出')
    })

    it('DB6 掃描有鑑別力: 執行期拼接之假權杖各式皆命中, 佔位值與一般程式不命中', function() {
        fs.mkdirSync(FD_TMP, { recursive: true })
        let seg = (n) => 'aZ09_-'.repeat(20).slice(0, n)
        let check = (name, line, hits) => {
            let fp = path.join(FD_TMP, name)
            fs.writeFileSync(fp, `//first\n${line}\n`)
            assert.deepEqual(scan([fp]), { n: 1, hits }, `${name}: ${hits.length ? '須命中' : '不得命中'}`)
        }
        let bads = [
            `let t = '${'p' + 'k.'}${seg(60)}.${seg(22)}'`,
            `let t = '${'s' + 'k.'}${seg(60)}.${seg(22)}'`,
            `url: 'https://a.example/{z}/{x}/{y}.png?access_${'token'}=${seg(12)}'`,
            `url: 'https://a.example/{z}/{x}/{y}.png?a=1&${'key'}=${seg(12)}'`,
            `url: 'https://a.example/?${'api_key'}=YOUR_TOKEN&${'token'}=${seg(12)}'`,
            `https://a.example/?${'API-KEY'}=${seg(12)}`,
            `https://a.example/?${'ak'}=${seg(12)}`,
            `<img src="https://a.example/?a=1&amp;${'token'}=${seg(12)}">`,
            `https://b.example/?u=https%3A%2F%2Fa.example%2F%3F${'token'}%3D${seg(12)}`,
        ]
        bads.forEach((line, i) => check(`bad${i}.mjs`, line, [`bad${i}.mjs:2`]))
        let oks = [
            'https://a.example/{z}/{x}/{y}.png?access_token=YOUR_TOKEN',
            'https://a.example/?key={key}&token=' + '$' + '{token}',
            'https://a.example/?a=1&amp;accessToken={token}&api-key=YOUR_KEY',
            'let key = a ? tokenOf(b) : c.key',
        ]
        oks.forEach((line, i) => check(`ok${i}.mjs`, line, []))
    })

    it('DB7 引擎只由 w-maplibregl-vue 供給: src 不直接匯入 maplibre-gl, 安裝結果只有一份 maplibre-gl', function() {
        let files = []
        let walk = (fd) => fs.readdirSync(fd, { withFileTypes: true }).forEach((e) => {
            let fp = path.join(fd, e.name)
            if (e.isDirectory()) walk(fp)
            else if (/\.(?:vue|mjs|js)$/.test(e.name)) files.push(fp)
        })
        walk(path.join(ROOT, 'src'))
        let find = (re) => files.filter((fp) => re.test(fs.readFileSync(fp, 'utf8'))).map((fp) => path.basename(fp))
        assert.deepEqual(find(/(?:from|import)\s*\(?\s*['"]maplibre-gl/), [])
        assert.deepEqual(find(/from 'w-maplibregl-vue\/src\/js\/maplibreWorker\.mjs'/), ['vectorLayer.mjs'], '前提: 確有匯入站點')
        assert.ok(!('maplibre-gl' in (JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).dependencies || {})))
        assert.ok(!fs.existsSync(path.join(ROOT, 'node_modules/w-maplibregl-vue/node_modules/maplibre-gl')))
    })

    it('DB8 圖層選擇元件之初始選取為清單內之底圖或空字串(不指向已移除之底圖)', function() {
        let pick = /mapLayersBaseNamePick: '([^']*)'/.exec(fs.readFileSync(path.join(ROOT, 'src/components/SelectLayers.vue'), 'utf8'))[1]
        assert.ok(['', ...defBaseMaps.map((bm) => bm.name)].includes(pick), pick)
    })

})
