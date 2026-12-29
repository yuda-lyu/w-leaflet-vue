//e2e: 底圖之行為(規則帳本 rulebook_basemap.md B3～B12與其輸入空間表、狀態表)與地圖層級之寫回(rulebook.md Z1～Z4), 真瀏覽器(無頭)、語意斷言與畫面取樣, 無標準圖
//產物由before自當前src建置於test/_tmp, 不讀./dist; 圖資皆為合成替身, 不連外網, 每案結束時斷言沒有未列於替身之請求
//操作: 切換底圖以真滑鼠點面板; 改opt、平移與縮放以程式觸發(使用端之用法), 拖曳與滾輪以真滑鼠
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import zlib from 'zlib'
import { fileURLToPath, pathToFileURL } from 'url'
import launchBrowser, { LAUNCH_HOOK_TIMEOUT_MS } from 'w-package-tools-e2e/src/launchBrowser.mjs'
import { buildUmd } from './tools/toolgCopy.mjs'
import { ORIGIN, RGB_TILE, RGB_WMS, URL_STYLE, blob, bluePoint, fulfillJson, fulfillStatus, fulfillTile, genHtml, genOpt, genStyle, getFiles, isBlue, isNear, isRed, measureStill, mvtTile, openCase, openCaseHttp, pixel, pngTile, ras, startTrace, styleTile, styleVector, vec, wms } from './tools/e2eBaseMaps.mjs'


let ROOT = fileURLToPath(new URL('../', import.meta.url))
let FD_TMP = path.join(ROOT, 'test', '_tmp', 'e2e-basemaps')
let warnOf = (why) => `[w-leaflet-vue] 底圖「向量」之${why}, 該底圖暫不顯示; 資料圖層與面板照常可用`
let W_STYLE = warnOf('樣式檔無法取得或無法套用')
let W_SOURCE = warnOf('主要來源無法取得')
let W_ENGINE = warnOf('繪圖引擎無法啟動')
let W_URL = '[w-leaflet-vue] invalid panelBaseMaps.baseMaps[0].url: must be a non-empty string, no layer is created for this base map'
let STAT0 = { gl: 0, canvas: 0, layer: 0, worker: 0 }

//同時可見之底圖容器之鍵值
let isStat0 = (s) => JSON.stringify(s) === JSON.stringify(STAT0)

//計時器之替身, 不真等; 另可以__shift前移現在時刻
//  再試: 記錄原間隔於__delays, 改為delay毫秒
//  單次下載之時限: 為30秒而帶有網址之引數, 進行中者記於__limits, 到期者記於__overs, 給limit者改為limit毫秒
//  delay、limit給null者不依時間到期, 由due使其到期: 須於到期之前操作者一律用此, 否則機器忙時操作晚於到期即偶發轉紅
let fastRetry = ({ delay = 60, limit = 30000 } = {}) => {
    window.__delays = []
    window.__limits = new Map()
    window.__overs = []
    window.__held = new Map()
    window.__shift = 0
    let st = window.setTimeout
    let ct = window.clearTimeout
    let now = Date.now
    let n = 0
    let start = (f, ms) => {
        if (ms !== null) return st(f, ms)
        n--
        window.__held.set(n, f)
        return n
    }
    window.setTimeout = (f, ms, ...a) => {
        if (ms === 30000 && a.length) {
            let id = start(() => {
                window.__limits.delete(id)
                window.__overs.push(a[0])
                f(...a)
            }, limit)
            window.__limits.set(id, a[0])
            return id
        }
        if ([3000, 10000, 30000].includes(ms)) {
            window.__delays.push(ms)
            return start(f, delay)
        }
        return st(f, ms, ...a)
    }
    window.clearTimeout = (id) => {
        window.__limits.delete(id)
        window.__held.delete(id)
        ct(id)
    }
    Date.now = () => now() + window.__shift
}
let getDelays = (x) => x.page.evaluate(() => window.__delays)
let getLimits = (x) => x.page.evaluate(() => [...window.__limits.values()])
let getOvers = (x) => x.page.evaluate(() => window.__overs)
//於頁面內等到第一次失敗而排定再試
let failed = (x) => x.page.waitForFunction(() => window.__delays.length > 0)
//使不依時間到期者到期, 回傳其個數
let due = (x) => x.page.evaluate(() => {
    let fs = [...window.__held.values()]
    window.__held.clear()
    fs.forEach((f) => f())
    return fs.length
})


describe('e2e-basemaps', function() {
    this.timeout(180000)

    let files = null
    let browser = null
    let xs = [] //本案開啟之頁面
    let closes = [] //本案結束時須關閉者

    let open = async (o) => {
        let x = await openCase(browser, files, o)
        xs.push(x)
        await x.page.waitForFunction(() => window.vm && window.vm.$refs.m && window.map())
        return x
    }
    let openHttp = async (genCase, serve) => {
        let x = await openCaseHttp(browser, files, genCase, serve)
        xs.push(x)
        closes.push(x.close)
        await x.page.waitForFunction(() => window.vm && window.vm.$refs.m && window.map())
        return x
    }
    let idle = (x) => x.page.evaluate(() => window.idle())
    let zoomOf = (x) => x.page.evaluate(() => ({ map: window.map().getZoom(), opt: window.vm.opt.zoom, inner: window.vm.$refs.m.zoom }))
    let mount = (x, b) => x.page.evaluate((v) => {
        window.vm.show = v
    }, b)

    before(async function() {
        this.timeout(LAUNCH_HOOK_TIMEOUT_MS)
        await (await launchBrowser()).close() //首次執行可能須下載瀏覽器
    })

    before(async function() {
        this.timeout(300000)
        files = getFiles(ROOT, await buildUmd(ROOT, FD_TMP))
    })

    after(function() {
        fs.rmSync(FD_TMP, { recursive: true, force: true })
    })

    beforeEach(async function() {
        xs = []
        closes = []
        browser = await launchBrowser()
    })

    afterEach(async function() {
        for (let f of closes) await f()
        await browser.close()
        assert.deepEqual(xs.flatMap((x) => x.leaks), [], '不得有未列於替身之對外請求')
        assert.deepEqual(xs.flatMap((x) => x.errs), [], '不得有未接住之例外')
        if (this.currentTest.state !== 'failed') assert.deepEqual(xs.flatMap((x) => x.others()), [], '主控台不得有引擎或框架輸出之警告與錯誤')
    })

    it('BM1 不給 opt: 預設顯示 OpenFreeMap(淺灰), 左下角列出服務之來源; 未顯示之底圖不發請求, 切換後才載入', async function() {
        let credit = '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>'
        let x = await open({
            opt: null,
            styles: { '/styles/positron': genStyle({ sources: { p: { ...genStyle().sources.p, attribution: credit } } }) },
            route: async (r, u) => u.hostname === 'tile.openstreetmap.org' && (await fulfillTile(r), true),
        })
        await idle(x)
        assert.deepEqual(x.reqs, ['https://tiles.openfreemap.org/styles/positron'])
        assert.equal(await x.attr(), 'Leaflet | OpenFreeMap © OpenMapTiles Data from OpenStreetMap')
        assert.equal(await x.page.locator('.leaflet-control-attribution a[target=_blank]').count(), 3)
        assert.deepEqual(await x.page.locator('.clsPanel input[type=radio]').evaluateAll((es) => es.map((e) => [e.value, e.checked])), ['淺灰', '明亮', '自由', '峽灣', '深色'].map((n) => [`OpenFreeMap(${n})`, n === '淺灰']).concat([['OpenStreetMap', false], ['OpenTopoMap', false]]))
        assert.ok(blob(await x.shot(), isRed).n > 0, '樣式之圖徵須畫出')
        await x.pick('OpenStreetMap')
        await x.until(() => x.tiles(), (n) => n > 0)
        assert.equal(await x.attr(), 'Leaflet | © OpenStreetMap contributors')
        assert.ok(x.reqs.slice(1).every((u) => /^https:\/\/tile\.openstreetmap\.org\/7\/\d+\/\d+\.png$/.test(u)), '其後之請求皆為 OpenStreetMap 圖磚')
        assert.deepEqual([x.warns(), x.vueErrs()], [[], []])
    })

    it('BM2 靜止對齊: 初始、縮放、改尺寸、隱藏後顯示、低高層級、越過180度、各裝置像素比, 偏移皆不逾 0.3 px', async function() {
        let x = await open({ opt: genOpt([vec()]) })
        let run = (f, a) => x.page.evaluate(f, a).then(() => x.page.waitForTimeout(500))
        let box = (o) => run((v) => Object.assign(document.querySelector('.box').style, v), o)
        let view = (lat, lng, z) => run((v) => window.map().setView([v[0], v[1]], v[2], { animate: false }), [lat, lng, z])
        let steps = {
            '初始': () => {},
            '放大': () => run(() => window.map().zoomIn()),
            '容器變窄(寬高皆奇數)': () => box({ width: '621px', height: '433px' }), //奇數時視野中心與圖層座標差半 px, 以map.getCenter()定中心者會偏移
            '隱藏後顯示': async () => {
                await box({ display: 'none' })
                await box({ display: '', width: '900px', height: '600px' })
            },
            '層級1': () => view(20, 121, 1),
            '層級18': () => view(25.045, 121.535, 18),
            '越過180度': async () => {
                await view(-17, 179.9, 6)
                await run(() => window.map().panBy([900, 0], { animate: false }))
            },
        }
        let r = {}
        for (let [k, f] of Object.entries(steps)) {
            await f()
            r[k] = await measureStill(x)
        }
        await x.ctx.close()
        for (let dsf of [1.25, 1.5, 2]) {
            let y = await open({ opt: genOpt([vec()]), dsf })
            r[`像素比${dsf}`] = await measureStill(y, dsf)
            await y.ctx.close()
        }
        assert.deepEqual(Object.entries(r).filter(([, v]) => !(v <= 0.3)), [], JSON.stringify(r))
    })

    it('BM2b 樣式帶球面投影、地形、天空、視角(中心、層級、方位、傾斜、側滾)時仍以平面繪製而對齊; 畫布逾 maplibre 預設上限(4096)時不降解析度', async function() {
        let dem = { type: 'raster-dem', tileSize: 256, tiles: ['https://fx.test/t/{z}/{x}/{y}.png'] }
        let x = await open({
            opt: genOpt([vec()], { center: [20, 100], zoom: 2 }),
            styles: { '/s': genStyle({ sources: { ...genStyle().sources, dem }, projection: { type: 'globe' }, terrain: { source: 'dem' }, sky: { 'sky-color': '#ff00ff' } }) },
        })
        assert.ok(await measureStill(x) <= 1)
        assert.deepEqual(await x.page.evaluate(() => {
            let s = window.gls()[0]._glMap.getStyle()
            return ['projection', 'terrain', 'sky'].filter((k) => s[k] !== undefined)
        }), [])
        await x.ctx.close()
        //世界視野: 引擎之視角仍為其初始值(層級0、經緯度0), 視為未變更過而採用樣式自帶者
        for (let view of [{ center: [121, 23.5], zoom: 6 }, { bearing: 45, pitch: 40, roll: 20 }]) {
            x = await open({ opt: genOpt([vec()], { center: [0, 0], zoom: 1 }), styles: { '/s': { ...genStyle(), ...view } } })
            assert.ok(await measureStill(x) <= 0.3, `樣式自帶視角: ${Object.keys(view)}`)
            await x.ctx.close()
        }
        x = await open({ opt: genOpt([vec()]), vp: { width: 1900, height: 400 }, page: { w: 1900, h: 400 }, dsf: 2 })
        await idle(x)
        assert.equal(await x.page.evaluate(() => {
            let c = window.gls()[0]._glMap.getCanvas()
            return c.width / c.clientWidth
        }), 2)
        assert.deepEqual(x.warns(), [])
    })

    it('BM3 動作中逐幀對齊: 平移動畫、寬度過場、低層級連續放大、雙指縮放, 每幀偏移皆不逾 2 px; 平移中底圖恆蓋滿視野', async function() {
        let x = await open({ opt: genOpt([vec()]), touch: true })
        await startTrace(x)
        let r = {}
        let act = async (k, ms, f) => {
            let p = x.page.evaluate((v) => window.trace(v), ms)
            await f()
            let rs = await p
            r[k] = { frames: rs.length, max: Math.max(...rs.map((v) => v[1])), end: rs.at(-1)[1], bare: Math.max(...rs.map((v) => v[2])) }
            await x.page.waitForTimeout(300)
        }
        await act('平移動畫', 1000, () => x.page.evaluate(() => window.map().panBy([260, 140], { duration: 0.5 })))
        await act('寬度過場', 1200, () => x.page.evaluate(() => Object.assign(document.querySelector('.box').style, { transition: 'width 0.6s linear', width: '640px' })))
        await x.page.evaluate(() => window.map().setView([20, 121], 1, { animate: false }))
        await act('低層級連續放大', 2200, () => x.page.evaluate(() => {
            //前次動畫一結束即再放大, 其間瀏覽器未重算樣式, 為連續滾輪時底圖先跳至終點之成因
            let m = window.map()
            let n = 1
            m.on('zoomend', () => {
                if (n < 4) {
                    n++
                    m.zoomIn()
                }
            })
            m.zoomIn()
        }))
        assert.equal(await x.page.evaluate(() => window.map().getZoom()), 5)
        await x.page.evaluate(() => window.map().setView([23.5, 121.1], 7, { animate: false }))
        let cdp = await x.ctx.newCDPSession(x.page)
        let touch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d ? [{ x: 320 - d, y: 300, id: 0 }, { x: 320 + d, y: 300, id: 1 }] : [] })
        for (let [k, a, b] of [['雙指放大', 60, 170], ['雙指縮小', 170, 60]]) {
            await act(k, 1500, async () => {
                await touch('touchStart', a)
                for (let i = 1; i <= 15; i++) {
                    await touch('touchMove', a + (b - a) * i / 15)
                    await x.page.waitForTimeout(16)
                }
                await touch('touchEnd')
            })
        }
        assert.deepEqual(Object.entries(r).filter(([, v]) => !(v.frames >= 5 && v.max <= 2 && v.end <= 1)), [], JSON.stringify(r))
        assert.equal(r['平移動畫'].bare, 0, '平移量超出容器預留之邊時須即時重繪')
    })

    it('BM17 平移後立即雙指縮放: 手勢途中地圖不被設為其他層級, 結束後 opt.zoom、opt.center 等於地圖', async function() {
        let x = await open({ opt: genOpt([ras({ visible: true })], { zoom: 9 }), touch: true })
        await x.page.evaluate(() => {
            //sets為手勢途中地圖被設定之層級, emits為手勢途中地圖回報之層級
            let map = window.map()
            window.__sets = []
            window.__emits = []
            for (let k of ['setView', '_animateZoom']) {
                let f = map[k]
                map[k] = function(c, z, ...a) {
                    if (map.touchZoom._zooming) window.__sets.push([k, z])
                    return f.call(this, c, z, ...a)
                }
            }
            document.querySelector('.leaflet-container').__vue__.$on('update:zoom', (z) => {
                if (map.touchZoom._zooming) window.__emits.push(z)
            })
            //vue2-leaflet於移動結束後100毫秒才回報, 扣住而由report使其回報, 使必落於手勢途中
            let st = window.setTimeout
            window.__held = []
            window.__hold = false
            window.setTimeout = (f, ms, ...a) => (window.__hold && ms === 100 ? (window.__held.push(f), 0) : st(f, ms, ...a))
            window.report = () => {
                window.__hold = false
                window.__held.splice(0).forEach((f) => f())
            }
        })
        let cdp = await x.ctx.newCDPSession(x.page)
        let touch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d ? [{ x: 450 - d, y: 300, id: 0 }, { x: 450 + d, y: 300, id: 1 }] : [] })
        for (let [a, b, want] of [[170, 75, 8], [60, 130, 10]]) { //兩指距離之比例為0.44、2.17, 自第9級起為7.8、10.1
            await x.page.evaluate(() => {
                window.vm.opt.zoom = 9
            })
            assert.equal((await x.until(() => zoomOf(x), (v) => v.map === 9)).map, 9)
            await x.page.waitForTimeout(500) //等前次之回報
            await x.page.evaluate(() => {
                window.__emits = []
                window.__hold = true
                window.map().panBy([60, 40], { animate: false })
            })
            await touch('touchStart', a)
            for (let i = 1; i <= 15; i++) {
                await touch('touchMove', a + (b - a) * i / 15)
                await x.page.waitForTimeout(30)
                if (i !== 5) continue
                await x.page.waitForFunction(() => !Number.isInteger(window.map().getZoom())) //Leaflet於下一幀才套用兩指之位置
                await x.page.evaluate(() => window.report())
            }
            let [sets, emits] = await x.page.evaluate(() => [window.__sets, window.__emits])
            await touch('touchEnd')
            assert.ok(emits.some((z) => !Number.isInteger(z)), `前提: 手勢途中地圖曾回報非整數層級(${emits})`)
            assert.deepEqual(sets, [], '手勢途中地圖不得被設定層級')
            let r = await x.until(() => zoomOf(x), (v) => v.map === want && v.opt === want && v.inner === want)
            assert.deepEqual(r, { map: want, opt: want, inner: want })
            let far = await x.until(() => x.page.evaluate(() => window.map().distance(window.map().getCenter(), window.vm.opt.center)), (v) => v < 1)
            assert.ok(far < 1, `opt.center 與地圖中心相距 ${far} 公尺`)
        }
    })

    it('BM17b 滾輪、縮放按鈕、鍵盤縮放: opt.zoom 隨之更新而不被拉回; 外部改 opt.zoom: 地圖隨之, 超出範圍者夾至邊界, 無效者取 7', async function() {
        let x = await open({ opt: genOpt([ras({ visible: true })]) })
        let want = async (k, z) => {
            await x.until(() => zoomOf(x), (v) => v.map === z && v.opt === z && v.inner === z)
            await x.page.waitForTimeout(400) //逾寫回之100毫秒與縮放動畫之250毫秒, 仍為該層級即未被拉回
            assert.deepEqual(await zoomOf(x), { map: z, opt: z, inner: z }, k)
        }
        let set = (v) => x.page.evaluate((s) => {
            window.vm.opt.zoom = s
        }, v)
        await x.page.mouse.move(600, 400)
        await x.page.mouse.wheel(0, -120)
        await want('滾輪放大', 8)
        await x.page.mouse.wheel(0, 120)
        await want('滾輪縮小', 7)
        await x.page.locator('.leaflet-control-zoom-in').click()
        await want('按鈕放大', 8)
        await x.page.locator('.leaflet-control-zoom-out').click()
        await want('按鈕縮小', 7)
        await x.page.mouse.click(600, 400)
        await x.page.keyboard.press('+')
        await want('鍵盤放大', 8)
        await x.page.keyboard.press('-')
        await want('鍵盤縮小', 7)
        for (let [v, z] of [[12, 12], [1, 1], [18, 18], [10, 10], [25, 18]]) {
            await set(v)
            await want(`外部給 ${v}`, z) //夾至邊界者, 地圖移到該層級後亦寫回
        }
        for (let v of [8.5, 0, -3, 'abc', null, undefined, NaN, [], {}, true]) {
            await set(12)
            await want('外部給 12', 12)
            await set(v)
            await want(`外部給 ${typeof v} ${v}`, 7)
        }
    })

    it('BM4 來回切換 10 次與反覆掛載 5 次不累積; 停在圖磚型或卸載後, 畫布、WebGL 內容、容器、worker 皆歸零', async function() {
        let x = await open({ opt: genOpt([vec(), ras()]) })
        await idle(x)
        for (let i = 0; i < 10; i++) {
            await x.pick('圖磚')
            await x.pick('向量')
            await idle(x)
        }
        let s = await x.until(x.stat, (v) => v.canvas === 1)
        assert.deepEqual({ gl: s.gl, canvas: s.canvas, layer: s.layer }, { gl: 1, canvas: 1, layer: 1 })
        assert.ok(s.worker > 0, '前提: 顯示向量底圖時有 worker')
        await x.pick('圖磚')
        assert.deepEqual(await x.until(x.stat, isStat0), STAT0)
        await x.pick('向量')
        for (let i = 0; i < 5; i++) {
            await x.page.evaluate(() => {
                window.vm.show = false
            })
            await x.page.evaluate(async () => {
                window.vm.show = true
                await window.vm.$nextTick()
                await window.wait(60)
            })
        }
        await x.page.evaluate(() => {
            window.vm.show = false
        })
        assert.deepEqual(await x.until(x.stat, isStat0), STAT0)
        assert.deepEqual([x.warns(), x.vueErrs()], [[], []])
    })

    //樣式未到時之切換與銷毀: 三種樣式回應 × 兩種離開
    for (let [name, ms, status] of [['一直不回應', Infinity, 0], ['延遲1.5秒才到', 1500, 200], ['延遲1秒才回404', 1000, 404]]) {
        for (let leave of ['切走', '卸載元件']) {
            it(`BM5 樣式檔${name}, 其間${leave}: 請求取消, 資源歸零, 其後不印警告`, async function() {
                let x = await open({
                    opt: genOpt([vec(), ras()]),
                    init: [[fastRetry]],
                    route: async (r, u) => {
                        if (u.href !== URL_STYLE) return false
                        if (ms === Infinity) return true
                        await new Promise((resolve) => setTimeout(resolve, ms))
                        await (status === 200 ? fulfillJson(r, genStyle()) : fulfillStatus(r, status))
                        return true
                    },
                })
                let go = async (b) => {
                    if (leave === '切走') await x.pick(b ? '向量' : '圖磚')
                    else await mount(x, b)
                }
                await x.until(() => x.nReq(URL_STYLE), (n) => n === 1)
                for (let i = 2; i <= 6; i++) {
                    await go(false)
                    await go(true)
                    await x.until(() => x.nReq(URL_STYLE), (n) => n === i)
                }
                await go(false)
                assert.deepEqual(await x.until(x.stat, isStat0), STAT0)
                await x.page.waitForTimeout(ms === Infinity ? 300 : ms + 300) //原應到達之時刻之後
                assert.equal(x.aborted.filter((u) => u === URL_STYLE).length, 6, '每次離開皆須取消進行中之請求')
                assert.equal(x.nReq(URL_STYLE), 6)
                assert.deepEqual(x.warns(), [])
                assert.deepEqual([await getDelays(x), await getLimits(x)], [[], []], '無殘留之計時')
                assert.deepEqual(await x.stat(), STAT0)
            })
        }
    }

    //時限不依時間到期者(limit給null): 等到count所計之下載皆已送出而不再增加, 才使其到期; count可為非同步, 前提未成立時回傳0
    //以縮短之時限使其到期者, 機器忙時尚未到達預期之階段即到期, 或再試後之載入亦逾時而多一次再試, 偶發轉紅
    let expire = async (x, count) => {
        let n = 0
        let nSame = 0
        await x.until(async () => {
            let m = await count()
            nSame = m > 0 && m === n ? nSame + 1 : 0
            n = m
            return nSame
        }, (v) => v >= 6)
        assert.equal(await due(x), 1, '前提: 計時中')
    }
    //主要來源之圖磚皆已有結果(無下載中者)
    let isTilesEnd = (x) => x.page.evaluate(() => window.gls().every((v) => v._tiles && v._tiles.length > 0 && v._tiles.every((t) => t.state !== 'loading')))

    it('BM5b 樣式檔一直不回應而未離開: 滿 30 秒視為失敗而取消請求, 警告一則, 3、10、30 秒後各再試一次; 恢復後再次點選即顯示; 等待再試期間切走: 取消再試', async function() {
        let hang = true
        let x = await open({ opt: genOpt([vec(), ras()]), init: [[fastRetry, { limit: null }]], route: async (r, u) => hang && u.href === URL_STYLE })
        let nAbort = () => x.aborted.filter((u) => u === URL_STYLE).length
        for (let i = 1; i <= 4; i++) {
            await expire(x, () => (x.nReq(URL_STYLE) === i ? i : 0))
            await x.until(nAbort, (n) => n === i)
        }
        await x.page.waitForTimeout(600)
        assert.deepEqual([x.nReq(URL_STYLE), nAbort(), await getDelays(x), x.warns()], [4, 4, [3000, 10000, 30000], [W_STYLE]])
        hang = false
        await x.pick('向量')
        await x.until(x.shown, (v) => v)
        await x.page.waitForTimeout(600)
        assert.deepEqual([await x.attr(), await getLimits(x), x.warns().length], ['Leaflet | SYNTH', [], 1], '顯示後不再計時')
        await x.ctx.close()

        x = await open({ opt: genOpt([vec(), ras()]), init: [[fastRetry, { delay: null }]], route: async (r, u) => u.href === URL_STYLE && (await fulfillStatus(r, 503), true) })
        await failed(x)
        await x.pick('圖磚')
        assert.deepEqual(await x.until(x.stat, isStat0), STAT0)
        assert.deepEqual([await due(x), await getDelays(x), x.nReq(URL_STYLE), x.warns()], [0, [3000], 1, [W_STYLE]], '切走後不再試')
    })

    //主要來源之下載時限
    let isTj = (u) => u.pathname === '/tj'
    let isTile = (u) => u.pathname.startsWith('/t/')
    let levelOf = (p) => Number(p.split('/')[2]) //圖磚路徑之層級
    let sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    for (let [name, is] of [['服務說明檔', isTj], ['全部圖磚', isTile]]) {
        it(`BM5c ${name}一直不回應: 滿 30 秒視為失敗, 警告一則, 自動再試而於恢復後顯示; 期間離開: 請求與計時皆取消, 不警告`, async function() {
            let x = await open({
                opt: genOpt([vec(), ras()]),
                styles: { '/s': styleTile },
                init: [[fastRetry, { limit: null }]],
                route: async (r, u, y) => is(u) && y.nReq(URL_STYLE) === 1, //第一次載入者皆不回應
            })
            await expire(x, () => x.reqs.filter((v) => is(new URL(v))).length)
            await x.until(x.shown, (v) => v)
            assert.deepEqual([x.warns(), await getDelays(x), x.nReq(URL_STYLE), await x.attr()], [[W_SOURCE], [3000], 2, 'Leaflet | TJ'])
            assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE)
            await x.ctx.close()
            for (let leave of ['切走', '卸載元件']) {
                x = await open({ opt: genOpt([vec(), ras()]), styles: { '/s': styleTile }, init: [[fastRetry, { limit: null }]], route: async (r, u) => is(u) })
                await x.until(() => getLimits(x), (v) => v.length === 1 && is(new URL(v[0])))
                await (leave === '切走' ? x.pick('圖磚') : mount(x, false))
                assert.deepEqual([await getLimits(x), await x.until(x.stat, isStat0)], [[], STAT0], leave)
                assert.ok(await x.until(() => x.aborted.filter((v) => is(new URL(v))).length, (n) => n > 0) > 0, '請求已取消')
                assert.deepEqual([x.warns(), await getDelays(x), x.nReq(URL_STYLE)], [[], [], 1], leave)
                await x.ctx.close()
            }
        })
    }

    it('BM5c 主要來源之說明檔為 200 而內容為 null、false、0、空字串: 滿 30 秒視為失敗, 警告一則, 自動再試而於恢復後顯示; 等待再試期間再次點選即重新嘗試', async function() {
        for (let [style, body] of [[styleTile, null], [styleTile, false], [styleTile, 0], [styleTile, ''], [styleVector, null]]) {
            let name = `${style.sources.v.type} ${JSON.stringify(body)}`
            let route = async (r, u, y) => {
                if (isTj(u) && y.nReq(URL_STYLE) === 1) await fulfillJson(r, body)
                else if (isTile(u) && style === styleVector) await r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: mvtTile })
                else return false
                return true
            }
            let x = await open({ opt: genOpt([vec()]), styles: { '/s': style }, init: [[fastRetry, { limit: null }]], route })
            await expire(x, () => x.nReq('/tj'))
            await x.until(x.shown, (v) => v)
            assert.deepEqual([await x.shown(), x.warns(), await getOvers(x), await getDelays(x), x.nReq(URL_STYLE)], [true, [W_SOURCE], ['https://fx.test/tj'], [3000], 2], name)
            assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE, name)
            await x.ctx.close()
            if (body !== null) continue
            x = await open({ opt: genOpt([vec()]), styles: { '/s': style }, init: [[fastRetry, { limit: null, delay: null }]], route })
            await expire(x, () => x.nReq('/tj'))
            await failed(x)
            await x.pick('向量')
            await x.until(x.shown, (v) => v)
            assert.deepEqual([await x.shown(), x.warns(), x.nReq(URL_STYLE)], [true, [W_SOURCE], 2], `${name}: 再次點選`)
            await x.ctx.close()
        }
        //前次載入已取得說明檔(而圖磚皆失敗)者, 再試時重新判定
        let x = await open({ opt: genOpt([vec()]), styles: { '/s': styleTile }, init: [[fastRetry, { limit: null }]], route: async (r, u, y) => (isTile(u) && y.nReq(URL_STYLE) === 1 && (await fulfillStatus(r, 500), true)) || (isTj(u) && y.nReq(URL_STYLE) === 2 && (await fulfillJson(r, null), true)) })
        await expire(x, () => (x.nReq(URL_STYLE) === 2 ? x.nReq('/tj') - 1 : 0))
        await x.until(x.shown, (v) => v)
        assert.deepEqual([await x.shown(), x.warns(), await getOvers(x), await getDelays(x), x.nReq(URL_STYLE)], [true, [W_SOURCE], ['https://fx.test/tj'], [3000, 10000], 3], '再試時內容為 null')
    })

    it('BM5c 逾時後才到之回應: 樣式檔者不套用(待再試), 主要來源者照常顯示而取消再試', async function() {
        for (let [url, shown] of [['/s', false], ['/tj', true]]) {
            let release = null
            let gate = new Promise((resolve) => {
                release = resolve
            })
            let x = await open({ opt: genOpt([vec(), ras()]), styles: { '/s': styleTile }, init: [[fastRetry, { limit: null, delay: null }]], route: async (r, u, y) => u.pathname === url && y.nReq(url) === 1 && (await gate, false) })
            await expire(x, () => x.nReq(url))
            await failed(x)
            release()
            await (shown ? x.until(x.shown, (v) => v) : x.page.waitForTimeout(1500))
            assert.deepEqual([await x.shown(), await due(x)], [shown, shown ? 0 : 1], url)
            await x.until(x.shown, (v) => v)
            assert.deepEqual([await x.shown(), x.nReq(URL_STYLE), x.warns().length], [true, shown ? 1 : 2, 1], url)
            await x.ctx.close()
        }
    })

    it('BM5c 各檔皆慢而單次未逾時限(合計已逾): 不算失敗; 該處圖磚皆 404、背景分頁不繪製而未要求圖磚: 不計時亦不警告', async function() {
        let slow = async (r, u) => {
            if (u.hostname === 'fx.test') await sleep(4000)
            return false
        }
        //三階段(樣式檔、說明檔、圖磚)合計12秒而逾時限, 單次則距時限6秒, 機器忙時仍不逾
        let x = await open({ opt: genOpt([vec()]), styles: { '/s': styleTile }, init: [[fastRetry, { limit: 10000 }]], route: slow })
        await x.until(x.shown, (v) => v, 60000)
        assert.deepEqual([await x.shown(), x.warns(), x.nReq(URL_STYLE), await getLimits(x)], [true, [], 1, []])
        await x.ctx.close()

        x = await open({ opt: genOpt([vec()]), styles: { '/s': styleTile }, init: [[fastRetry]], route: async (r, u) => isTile(u) && (await fulfillStatus(r, 404), true) })
        await idle(x)
        assert.ok(x.nReq('/t/') > 0)
        assert.deepEqual([await x.until(() => getLimits(x), (v) => v.length === 0), await x.shown(), x.warns(), await getDelays(x)], [[], false, [], []], '該處無資料')
        await x.ctx.close()

        let noFrame = () => {
            window.requestAnimationFrame = () => 0
        }
        x = await open({ opt: genOpt([vec()]), styles: { '/s': styleTile }, init: [[fastRetry], [noFrame]] })
        await x.until(x.attr, (v) => v.includes('TJ'))
        assert.deepEqual([await x.until(() => getLimits(x), (v) => v.length === 0), x.nReq('/t/'), x.warns()], [[], 0, []], '不繪製')
    })

    //主要來源以外之懸置: 次要來源之圖磚(e)、圖示檔
    let isE = (u) => u.pathname.startsWith('/e/')
    let isSprite = (u) => u.pathname.startsWith('/spr')
    //次要來源之圖磚較大而數量少: 引擎同時下載之圖磚有上限(16個), 皆懸置時主要來源之圖磚即排不到
    let styleExtra = { ...styleTile, sources: { ...styleTile.sources, e: { type: 'raster', tileSize: 1024, tiles: ['https://fx.test/e/{z}/{x}/{y}.png'] } }, layers: [...styleTile.layers, { id: 'v2', type: 'raster', source: 'v' }, { id: 'e', type: 'raster', source: 'e' }] }
    let styleSprite = { ...styleTile, sprite: 'https://fx.test/spr' }

    it('BM5c 主要來源已無下載(該處圖磚皆 404)而時限到期: 次要來源之圖磚懸置、圖示檔懸置、頁面停止繪製, 皆不算失敗, 不警告、不再試', async function() {
        let stoppable = () => {
            let f = window.requestAnimationFrame
            window.requestAnimationFrame = (g) => (window.__hide ? 0 : f.call(window, g))
        }
        for (let [name, style, isHang] of [['次要來源之圖磚懸置', styleExtra, isE], ['圖示檔懸置', styleSprite, isSprite], ['停止繪製', styleTile, null]]) {
            let x = await open({
                opt: genOpt([vec()]),
                styles: { '/s': style },
                init: [[fastRetry, { limit: null }], [stoppable]],
                route: async (r, u) => {
                    if (isHang && isHang(u)) return true
                    if (!isTile(u)) return false
                    if (!isHang) {
                        await r.request().frame().evaluate(() => {
                            window.__hide = true
                        })
                    }
                    await fulfillStatus(r, 404)
                    return true
                },
            })
            await expire(x, async () => (await isTilesEnd(x) ? x.reqs.length : 0))
            assert.equal((await getOvers(x)).length, 1, `${name}: 前提為時限到期`)
            assert.ok(x.nReq('/t/') > 0 && (!isHang || x.reqs.some((v) => isHang(new URL(v)))), `${name}: 前提為圖磚已要求`)
            await x.page.waitForTimeout(500)
            assert.deepEqual([x.warns(), await getDelays(x), await getLimits(x), await x.shown(), x.nReq(URL_STYLE)], [[], [], [], false, 1], name)
            await x.ctx.close()
        }
    })

    it('BM5c 主要來源之圖磚皆 500 而次要來源之圖磚或圖示檔懸置(畫面不會靜止): 時限到期時為一次失敗, 警告一則, 自動再試而於恢復後顯示', async function() {
        for (let [name, style, isHang] of [['次要來源之圖磚懸置', styleExtra, isE], ['圖示檔懸置', styleSprite, isSprite]]) {
            let x = await open({ opt: genOpt([vec()]), styles: { '/s': style }, init: [[fastRetry, { limit: null }]], route: async (r, u, y) => isHang(u) || (isTile(u) && y.nReq(URL_STYLE) === 1 && (await fulfillStatus(r, 500), true)) })
            await expire(x, async () => (await isTilesEnd(x) ? x.reqs.length : 0))
            await x.until(x.shown, (v) => v)
            assert.deepEqual([await x.shown(), x.warns(), await getDelays(x), x.nReq(URL_STYLE)], [true, [W_SOURCE], [3000], 2], name)
            await x.ctx.close()
        }
    })

    //以點陣圖磚測: 引擎同時下載者至多16個, 排隊中即中止者之state一直為loading; 向量圖磚中止時即改為unloaded, 測不出
    it('BM5c 主要來源之圖磚下載中與排隊中即移到無圖磚之處而中止, 其後時限到期(圖示檔懸置): 不算失敗, 不警告、不再試', async function() {
        let x = await open({
            opt: genOpt([vec()]),
            styles: { '/s': { ...styleSprite, sources: { v: { ...styleTile.sources.v, tileSize: 128 } } } },
            init: [[fastRetry, { limit: null }]],
            route: async (r, u) => {
                if (isTj(u)) await fulfillJson(r, { tilejson: '3.0.0', tiles: ['https://fx.test/t/{z}/{x}/{y}'], minzoom: 0, maxzoom: 14, bounds: [118, 20, 125, 27] })
                return isTj(u) || isTile(u) || isSprite(u)
            },
        })
        //等有圖磚排隊即移開
        await x.page.waitForFunction(() => window.gls().some((v) => v._tiles && v._tiles.length > 16))
        await x.page.evaluate(() => window.map().setView([-40, -60], 7, { animate: false }))
        let isAborted = () => x.page.evaluate(() => window.gls()[0]._tiles.some((v) => v.aborted && v.state === 'loading'))
        await expire(x, async () => (await isAborted() ? x.reqs.length : 0))
        assert.equal((await getOvers(x)).length, 1, '前提為時限到期')
        assert.ok(await isAborted(), '前提為有排隊中即中止者')
        await x.page.waitForTimeout(500)
        assert.deepEqual([x.warns(), await getDelays(x), await getLimits(x), await x.shown(), x.nReq(URL_STYLE)], [[], [], [], false, 1])
    })

    it('BM5c 主要來源之說明檔不回應而圖示檔、次要來源之說明檔或圖磚其後才開始下載: 時限由最後開始下載者起算, 到期時為主要來源之失敗', async function() {
        let e = { type: 'raster', tileSize: 1024, url: 'https://fx.test/tj2' }
        let styleE = { ...styleExtra, sources: { ...styleTile.sources, e } }
        for (let [name, style, is] of [['圖示檔', styleSprite, (u) => u.pathname === '/spr.png'], ['次要來源之說明檔', styleE, (u) => u.pathname === '/tj2'], ['次要來源之圖磚', styleE, isE]]) {
            let x = await open({
                opt: genOpt([vec()]),
                styles: { '/s': style },
                init: [[fastRetry, { limit: null }]],
                route: async (r, u, y) => {
                    if (isSprite(u)) return true
                    if (isTj(u)) return y.nReq(URL_STYLE) === 1
                    if (isE(u)) await fulfillTile(r)
                    else if (u.pathname === '/tj2') {
                        if (name === '次要來源之說明檔' && y.nReq(URL_STYLE) === 1) return true
                        await sleep(500)
                        await fulfillJson(r, { tilejson: '3.0.0', tiles: ['https://fx.test/e/{z}/{x}/{y}.png'], minzoom: 0, maxzoom: 14 })
                    }
                    else return false
                    return true
                },
            })
            //計時中者只有最後開始下載之一檔
            await expire(x, async () => {
                let urls = await getLimits(x)
                return urls.length === 1 && is(new URL(urls[0])) ? x.reqs.length : 0
            })
            await x.until(x.shown, (v) => v)
            let overs = await getOvers(x)
            assert.ok(overs.length === 1 && is(new URL(overs[0])), `${name}: ${overs}`)
            assert.deepEqual([await x.shown(), x.warns(), await getDelays(x), x.nReq(URL_STYLE)], [true, [W_SOURCE], [3000], 2], name)
            await x.ctx.close()
        }
    })

    it('BM5c 向量圖磚與其字型各慢而單次未逾時限(合計已逾): 不算失敗; 圖磚已到而其字型一直不回應: 滿 30 秒視為失敗, 自動再試而於恢復後顯示', async function() {
        let style = { ...styleVector, glyphs: 'https://fx.test/g/{fontstack}/{range}.pbf', layers: [...styleVector.layers, { 'id': 'txt', 'type': 'symbol', 'source': 'v', 'source-layer': 'a', 'layout': { 'text-field': 'ABC', 'text-font': ['F'], 'symbol-placement': 'point' } }] }
        for (let [name, ms, limit, want] of [['皆慢', 5000, 9000, [[], 1]], ['字型懸置', 0, null, [[W_SOURCE], 2]]]) { //皆慢者合計10秒而逾時限, 單次則距時限4秒
            let x = await open({
                opt: genOpt([vec()]),
                styles: { '/s': style },
                init: [[fastRetry, { limit }]],
                route: async (r, u, y) => {
                    let bGlyph = u.pathname.startsWith('/g/')
                    if (!isTile(u) && !bGlyph) return false
                    await sleep(ms)
                    if (name === '字型懸置' && bGlyph && y.nReq(URL_STYLE) === 1) return true
                    await r.fulfill({ headers: { 'access-control-allow-origin': '*' }, body: bGlyph ? Buffer.alloc(0) : mvtTile })
                    return true
                },
            })
            if (limit === null) await expire(x, () => x.nReq('/g/'))
            await x.until(x.shown, (v) => v, 60000)
            assert.ok(x.nReq('/g/') > 0, '前提: 有要求字型')
            assert.deepEqual([await x.shown(), x.warns(), x.nReq(URL_STYLE)], [true, ...want], name)
            await x.ctx.close()
        }
    })

    it('BM5c 主要來源之說明檔懸置而次要來源照常載入(其說明檔較晚完成亦不停止計時): 滿 30 秒仍為失敗而再試; 只有主要來源之說明檔於再試時越過快取', async function() {
        let style = { ...styleExtra, sources: { ...styleExtra.sources, f: { type: 'raster', tileSize: 256, url: 'https://fx.test/tj2' } }, layers: [...styleExtra.layers, { id: 'f', type: 'raster', source: 'f' }] }
        let recFetch = () => {
            window.__fetch = []
            let f = window.fetch
            window.fetch = (q, o) => {
                window.__fetch.push([q.url || q, q.cache])
                return f(q, o)
            }
        }
        let nEnd = 0 //已回應之次要來源說明檔
        let x = await open({
            opt: genOpt([vec()]),
            styles: { '/s': style },
            init: [[fastRetry, { limit: null }], [recFetch]],
            route: async (r, u, y) => {
                if (isTj(u) && y.nReq(u.href) === 1) return true
                if (isE(u)) await fulfillTile(r)
                else if (u.pathname === '/tj2') {
                    await sleep(1000)
                    await fulfillJson(r, { tilejson: '3.0.0', tiles: ['https://fx.test/f/{z}/{x}/{y}.png'], minzoom: 20, maxzoom: 22 }) //目前層級無圖磚, 其後不再有下載
                    nEnd++
                }
                else return false
                return true
            },
        })
        await expire(x, () => (nEnd > 0 ? x.reqs.length : 0))
        await x.until(x.shown, (v) => v)
        assert.deepEqual([await x.shown(), x.warns(), await getDelays(x), x.nReq(URL_STYLE)], [true, [W_SOURCE], [3000], 2])
        let rs = await x.page.evaluate(() => window.__fetch)
        assert.ok(rs.filter(([u]) => u.includes('/e/')).length > new Set(rs.map(([u]) => u).filter((u) => u.includes('/e/'))).size, '前提: 次要來源之圖磚於再試時重新要求')
        assert.deepEqual(rs.filter(([, cache]) => cache === 'reload').map(([u]) => u), ['https://fx.test/tj'])
    })

    //持續失敗
    let styleBad = { version: 8, sources: {}, layers: [{ id: 'a', type: 'nosuch' }, { id: 'b' }] }
    let fails = {
        '不支援WebGL': {
            why: W_ENGINE,
            init: [[() => {
                let g = HTMLCanvasElement.prototype.getContext
                HTMLCanvasElement.prototype.getContext = function(t, ...a) {
                    return /webgl/.test(t) ? null : g.call(this, t, ...a)
                }
            }]],
        },
        '樣式檔404': { why: W_STYLE, route: (r, u) => u.href === URL_STYLE && fulfillStatus(r, 404).then(() => true) },
        '樣式檔連線中斷': { why: W_STYLE, route: (r, u) => u.href === URL_STYLE && r.abort('connectionrefused').then(() => true) },
        '樣式檔不是JSON': { why: W_STYLE, route: (r, u) => u.href === URL_STYLE && r.fulfill({ headers: { 'access-control-allow-origin': '*' }, contentType: 'text/html', body: '<html>x' }).then(() => true) },
        '樣式檔內容無效': { why: W_STYLE, styles: { '/s': styleBad } },
        '服務說明檔500': { why: W_SOURCE, styles: { '/s': styleTile }, route: (r, u) => u.pathname === '/tj' && fulfillStatus(r, 500).then(() => true) },
        '圖磚全部500': { why: W_SOURCE, styles: { '/s': styleTile }, route: (r, u) => u.pathname.startsWith('/t/') && fulfillStatus(r, 500).then(() => true) },
        'worker被CSP擋下': { why: W_ENGINE, once: true, init: [[fastRetry]], styles: { '/s': styleVector }, page: { head: '<meta http-equiv="Content-Security-Policy" content="worker-src \'none\'">' } },
        '網址為空字串': { why: W_URL, url: '', noLayer: true },
        '網址未給': { why: W_URL, url: undefined, noLayer: true },
    }
    for (let [name, c] of Object.entries(fails)) {
        it(`BM6 ${name}: 給一則說明原因之警告; 資料點照常, 平移、縮放、改尺寸、切換底圖皆可用`, async function() {
            let x = await open({ ...c, url: undefined, opt: genOpt([vec('url' in c ? { url: c.url } : {}), ras()], { pointSets: bluePoint }) })
            await x.until(() => x.warns().length, (n) => n > 0)
            await x.page.waitForTimeout(500)
            assert.deepEqual([x.warns(), x.others()], [[c.why], []], '主控台只有一則')
            if (c.once) {
                await x.until(() => x.page.evaluate(() => window.gls()[0]._glMap.areTilesLoaded()), (v) => !v)
                assert.equal(await x.page.evaluate(() => window.gls()[0]._glMap.areTilesLoaded()), false, '前提: 有圖磚等不到')
                assert.deepEqual([x.nReq(URL_STYLE), await getDelays(x), await getLimits(x)], [1, [], []], '再試無益者不自動再試, 亦不因時限而再試')
            }
            let nBlue = async () => blob(await x.shot(), isBlue).n
            assert.ok(await nBlue() > 100, '資料點須畫出')
            await x.page.mouse.move(600, 400)
            await x.page.mouse.down()
            await x.page.mouse.move(520, 360, { steps: 5 })
            await x.page.mouse.up()
            await x.page.evaluate(() => window.map().zoomIn())
            await x.page.waitForTimeout(500)
            await x.page.evaluate(() => {
                document.querySelector('.box').style.width = '800px'
            })
            await x.pick('圖磚')
            assert.ok(await x.until(x.tiles, (n) => n > 0) > 0, '可切到圖磚型底圖')
            assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE)
            assert.equal(await x.page.locator('.leaflet-gl-layer').count(), 0)
            assert.ok(await nBlue() > 100, '資料點仍在')
            assert.equal(x.warns().length, 1, '同一次顯示嘗試不重複警告')
            await x.pick('向量')
            if (!c.noLayer) {
                await x.until(() => x.warns().length, (n) => n > 1)
            }
            await x.page.waitForTimeout(300)
            assert.deepEqual([x.warns(), x.others()], [c.noLayer ? [c.why] : [c.why, c.why], []], '再次顯示仍失敗者再給一則; 網址無效者不建立圖層, 同一份資料只警告一次')
        })
    }

    //暫時失敗後恢復
    let temps = {
        '樣式檔': { is: (u) => u.href === URL_STYLE },
        '樣式檔內容': { is: (u) => u.href === URL_STYLE, bad: (r) => fulfillJson(r, styleBad) },
        '服務說明檔': { is: isTj, styles: { '/s': styleTile }, why: W_SOURCE },
        '全部圖磚': { is: isTile, styles: { '/s': styleTile }, why: W_SOURCE },
    }
    for (let [name, c] of Object.entries(temps)) {
        it(`BM7 ${name}暫時失敗: 3 秒後自動再試而恢復顯示, 只警告一則; 切走後資源歸零`, async function() {
            //服務於第二次載入時恢復, 由替身依載入次數決定: 再試之間隔已縮短, 待頁面印出警告才恢復者可能趕不及第二次載入
            let x = await open({ opt: genOpt([vec(), ras()]), init: [[fastRetry]], styles: c.styles, route: async (r, u, y) => y.nReq(URL_STYLE) === 1 && c.is(u) && (await (c.bad ? c.bad(r) : fulfillStatus(r, 503)), true) })
            await x.until(x.shown, (v) => v)
            await idle(x)
            assert.deepEqual(await getDelays(x), [3000])
            assert.equal(await x.px(700, 100), c.styles ? RGB_TILE : '238,238,238')
            assert.equal(await x.attr(), `Leaflet | ${c.styles ? 'TJ' : 'SYNTH'}`)
            assert.deepEqual([x.warns(), x.others()], [[c.why || W_STYLE], []], '主控台只有一則')
            await x.pick('圖磚')
            assert.deepEqual(await x.until(x.stat, isStat0), STAT0)
        })
    }

    it('BM7b 持續失敗: 依 3、10、30 秒各自動再試一次後停止, 全程一則警告; 其後移動地圖(滿30秒)、再次點選皆可恢復', async function() {
        let bad = true
        let x = await open({ opt: genOpt([vec(), ras()]), init: [[fastRetry]], route: async (r, u) => u.href === URL_STYLE && bad && (await fulfillStatus(r, 503), true) })
        let n = () => x.nReq(URL_STYLE)
        let pan = () => x.page.evaluate(async () => {
            window.map().panBy([40, 0], { animate: false })
            await window.wait(200)
        })
        await x.until(n, (v) => v === 4)
        await x.page.waitForTimeout(500)
        assert.deepEqual([n(), await getDelays(x), x.warns()], [4, [3000, 10000, 30000], [W_STYLE]])
        await pan()
        assert.equal(n(), 4, '距上次嘗試未滿 30 秒')
        await x.page.evaluate(() => {
            window.__shift += 30000
        })
        await pan()
        await x.page.waitForTimeout(300)
        assert.deepEqual([n(), x.warns()], [5, [W_STYLE]], '移動後再試一次, 仍失敗者不重複警告')
        await x.pick('向量')
        await x.until(n, (v) => v === 9)
        await x.page.waitForTimeout(300)
        assert.deepEqual([n(), x.warns()], [9, [W_STYLE, W_STYLE]], '再次點選為新的顯示嘗試, 重新自動再試')
        bad = false
        await x.pick('向量')
        await idle(x)
        assert.deepEqual([n(), await x.attr()], [10, 'Leaflet | SYNTH'])
        await x.pick('向量')
        await x.page.evaluate(() => {
            window.__shift += 30000
        })
        await pan()
        await x.page.waitForTimeout(300)
        assert.equal(n(), 10, '已顯示者再次點選與移動皆不重新載入')
    })

    it('BM7c 不支援WebGL時切到向量底圖只警告一則; 再次點選則重新嘗試', async function() {
        let x = await open({ opt: genOpt([vec({ visible: false }), ras({ visible: true })]), init: fails['不支援WebGL'].init })
        await x.pick('向量')
        await x.page.waitForTimeout(300)
        assert.deepEqual(x.warns(), [W_ENGINE])
        await x.pick('向量')
        await x.page.waitForTimeout(300)
        assert.deepEqual(x.warns(), [W_ENGINE, W_ENGINE])
    })

    it('BM7d 部分資源失敗而底圖可見(圖示檔404、單一圖磚500、次要來源500): 不警告、不重新載入', async function() {
        let k = 0
        let extra = { type: 'raster', tileSize: 256, url: 'https://fx.test/tj2' }
        let cases = {
            '圖示檔404': [{ ...styleTile, sprite: 'https://fx.test/spr' }, (u) => u.pathname.startsWith('/spr'), 404],
            '單一圖磚500': [styleTile, (u) => u.pathname.startsWith('/t/') && k++ === 3, 500],
            '次要來源500': [{ ...styleTile, sources: { e: extra, ...styleTile.sources }, layers: [...styleTile.layers, { id: 'v2', type: 'raster', source: 'v' }, { id: 'e', type: 'raster', source: 'e' }] }, (u) => u.pathname === '/tj2', 500],
        }
        for (let [name, [style, is, status]] of Object.entries(cases)) {
            let nBad = 0
            let x = await open({ opt: genOpt([vec()]), init: [[fastRetry]], styles: { '/s': style }, route: async (r, u) => is(u) && (nBad++, await fulfillStatus(r, status), true) })
            await idle(x)
            await x.page.waitForTimeout(400)
            assert.ok(nBad > 0, `${name}: 前提為確有失敗之請求`)
            let p = await x.shot()
            assert.ok([[100, 500], [700, 100], [800, 500]].filter((v) => pixel(p, ...v) === RGB_TILE).length >= 2, `${name}: 底圖須可見`)
            assert.deepEqual([x.warns(), x.nReq(URL_STYLE), await getDelays(x)], [[], 1, []], name)
            await x.ctx.close()
        }
    })

    it('BM7e 已顯示後主要來源之圖磚全部失敗: 不警告、不重新載入樣式; 服務恢復後於原處移動少許即以上一層級之圖磚補上, 移出視野再移回則重新要求失敗之圖磚', async function() {
        let bad = false
        let x = await open({ opt: genOpt([vec()]), init: [[fastRetry]], styles: { '/s': styleTile }, route: async (r, u) => bad && isTile(u) && (await fulfillStatus(r, 500), true) })
        let pan = async (n) => {
            await x.page.evaluate((v) => window.map().panBy([v, 0], { animate: false }), n)
            await idle(x)
            await x.page.waitForTimeout(300)
        }
        //移動並回傳其間要求之圖磚網址
        let panTiles = async (n) => {
            let k = x.reqs.length
            await pan(n)
            return x.reqs.slice(k).filter((u) => isTile(new URL(u)))
        }
        await idle(x)
        assert.equal(await x.shown(), true)
        bad = true
        let fails = await panTiles(3000)
        assert.ok(fails.length > 0)
        assert.equal(await x.px(700, 100), '238,238,238', '前提: 該處圖磚皆失敗')
        bad = false
        let ups = await panTiles(10)
        assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE)
        assert.ok(ups.some((u) => levelOf(new URL(u).pathname) === levelOf(new URL(fails[0]).pathname) - 1) && !ups.some((u) => fails.includes(u)), JSON.stringify([fails, ups]))
        await pan(3000)
        assert.ok((await panTiles(-3000)).some((u) => fails.includes(u)))
        assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE)
        assert.deepEqual([x.warns(), await getDelays(x), x.nReq(URL_STYLE)], [[], [], 1])
    })

    it('BM7h 主要來源之圖磚先失敗, 再試時為該處無資料(皆 404): 不再視為失敗, 停止再試', async function() {
        let x = await open({ opt: genOpt([vec()]), init: [[fastRetry]], styles: { '/s': styleTile }, route: async (r, u, y) => isTile(u) && (await fulfillStatus(r, y.nReq(URL_STYLE) === 1 ? 500 : 404), true) })
        await x.until(() => x.nReq(URL_STYLE), (n) => n === 2)
        await idle(x)
        await x.page.waitForTimeout(500)
        assert.deepEqual([x.nReq(URL_STYLE), x.warns(), await getDelays(x), await getLimits(x), await x.shown()], [2, [W_SOURCE], [3000], [], false])
    })

    it('BM7f 樣式檔套用途中引擎拋錯: 同樣式檔失敗而警告一則並自動再試; 其間平移、縮放不拋錯, 資料點隨地圖移動; 恢復後自動顯示', async function() {
        let x = await open({ opt: genOpt([vec({ visible: false }), vec({ name: '另一', url: 'https://fx.test/s2' })], { pointSets: bluePoint }), init: [[fastRetry, { delay: null }]], styles: { '/s2': genStyle() } })
        await idle(x)
        await x.page.evaluate(() => {
            let p = window.gls()[0]._glMap.style.constructor.prototype
            let f = p._createLayers
            window.__fix = () => {
                p._createLayers = f
            }
            p._createLayers = () => {
                throw new Error('fx')
            }
        })
        await x.pick('向量')
        await failed(x)
        await x.page.mouse.move(600, 400)
        await x.page.mouse.down()
        await x.page.mouse.move(500, 340, { steps: 5 })
        await x.page.waitForTimeout(200)
        await x.page.mouse.up()
        await x.page.waitForTimeout(400)
        let b = blob(await x.shot(), isBlue)
        assert.ok(b.n > 100 && Math.hypot(b.x - 350, b.y - 240) < 3, `資料點之位置: ${b.x},${b.y}`)
        let bEnd = await x.page.evaluate(() => Promise.race([window.wait(5000), new Promise((resolve) => {
            window.map().once('zoomend', () => resolve(true))
            window.map().zoomIn()
        })]))
        assert.equal(bEnd, true, '縮放須走完: 引擎於縮放中拋錯者, Leaflet 之縮放即中斷')
        assert.deepEqual([await x.shown(), x.warns(), await getDelays(x)], [false, [W_STYLE], [3000]])
        await x.page.evaluate(() => window.__fix())
        assert.equal(await due(x), 1)
        await x.until(x.shown, (v) => v)
        await idle(x)
        assert.deepEqual([await x.px(700, 100), x.warns().length], ['238,238,238', 1])
        assert.ok(await measureStill(x) <= 0.3)
    })

    it('BM7g 主要來源失敗後, 再試時樣式檔亦失敗: 前次畫出之背景與來源標示一併清除, 只警告一則', async function() {
        let release = null
        let gate = new Promise((resolve) => {
            release = resolve
        })
        let style = { ...styleTile, sources: { ...styleTile.sources, ...genStyle().sources }, layers: [...styleTile.layers, genStyle().layers[1]] }
        let x = await open({
            opt: genOpt([vec()]),
            init: [[fastRetry]],
            styles: { '/s': style },
            route: async (r, u, y) => {
                if (isTj(u) || (u.href === URL_STYLE && y.nReq(URL_STYLE) > 1 && (await gate, true))) {
                    await fulfillStatus(r, 503)
                    return true
                }
                return false
            },
        })
        await x.until(() => x.nReq(URL_STYLE), (n) => n === 2)
        assert.deepEqual([await x.px(700, 100), await x.attr()], ['238,238,238', 'Leaflet | SYNTH'], '前提: 樣式之其他部分已可見')
        release()
        await x.until(() => x.nReq(URL_STYLE), (n) => n === 4)
        await x.page.waitForTimeout(400)
        assert.deepEqual([await x.px(700, 100), await x.attr(), x.warns()], ['221,221,221', 'Leaflet', [W_SOURCE]])
    })

    it('BM8 執行期改 opacity、center、zoom 不重建; 改 url、type、整份清單則重建, 選取與畫面正確', async function() {
        let x = await open({ opt: genOpt([vec(), ras()]), styles: { '/s2': genStyle({ layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0000c8' } }] }) } })
        await idle(x)
        let set = (f) => x.page.evaluate(`{ let a = vm.opt.panelBaseMaps.baseMaps; (${f})(a, vm.opt) }`).then(() => x.page.waitForTimeout(700))
        let same = () => x.page.evaluate(() => window.__gl === window.gls()[0]._glMap)
        await x.page.evaluate(() => {
            window.__gl = window.gls()[0]._glMap
        })
        await set('(a) => { a[0].opacity = 0.5 }')
        assert.ok(await same(), '改 opacity 不重建')
        assert.equal(await x.page.locator('.leaflet-gl-layer').evaluate((e) => e.style.opacity), '0.5')
        await set('(a, o) => { a[0].opacity = 1; o.center = [24.1, 120.7]; o.zoom = 8 }')
        assert.ok(await same(), '改 center、zoom 不重建')
        assert.ok(await measureStill(x) <= 1)
        await set('(a) => { a[0].url = \'https://fx.test/s2\' }')
        await idle(x)
        assert.equal(await same(), false)
        assert.equal(await x.px(700, 100), '0,0,200', '改 url 後顯示新樣式')
        await set('(a, o) => { o.panelBaseMaps = { baseMaps: [{ ...a[0], type: undefined, url: a[1].url }, a[1]] } }')
        await x.until(x.tiles, (n) => n > 0)
        assert.deepEqual([await x.pxWait(700, 100, RGB_TILE), await x.page.locator('.leaflet-gl-layer').count()], [RGB_TILE, 0], '改為圖磚型')
        await set(`(a, o) => { o.panelBaseMaps = { baseMaps: [{ ...a[0], type: 'style', url: '${URL_STYLE}' }, a[1]] } }`)
        await idle(x)
        assert.deepEqual([await x.px(700, 100), await x.attr()], ['238,238,238', 'Leaflet | SYNTH'], '改回向量型')
        await set('(a, o) => { o.panelBaseMaps = { baseMaps: [{ ...a[1], name: \'新\', visible: true }] } }')
        await x.until(x.tiles, (n) => n > 0)
        await x.page.evaluate(() => {
            window.__gl = null
        })
        assert.deepEqual(await x.until(x.stat, isStat0), STAT0, '整份清單換掉後向量底圖釋放')
        assert.equal(await x.attr(), 'Leaflet')
        assert.deepEqual([x.warns(), x.vueErrs()], [[], []])
    })

    it('BM8b 疊序依清單順序, 資料恆在其上; 同頁載入 maplibre 樣式表時兩個向量底圖同時可見', async function() {
        let x = await open({ opt: genOpt([vec(), wms({ attribution: 'W', maxzoom: 5 })], { pointSets: bluePoint }) })
        await idle(x)
        await x.until(() => x.px(700, 100), (v) => v === RGB_WMS)
        assert.deepEqual([await x.px(700, 100), await x.px(450, 300)], [RGB_WMS, '0,0,255'], 'WMS 在向量底圖之上, 資料點在 WMS 之上')
        assert.deepEqual((await x.attr()).split(/ \| |, /).sort(), ['Leaflet', 'SYNTH', 'W'], '兩者之來源皆列出')
        let widths = x.reqs.filter((u) => u.includes('/w/')).map((u) => new URL(u).searchParams.get('bbox').split(',').map(Number)).map((b) => Math.round(Math.log2(40075016.68 / (b[2] - b[0]))))
        assert.deepEqual([...new Set(widths)], [5], 'WMS 之 maxzoom: 層級 7 之地圖只取層級 5 之範圍')
        await x.ctx.close()
        let css = `<style>${fs.readFileSync(path.join(ROOT, 'node_modules/maplibre-gl/dist/maplibre-gl.css'), 'utf8')}</style>`
        x = await open({
            opt: genOpt([vec(), vec({ name: '向量2', url: 'https://fx.test/s2', opacity: 0.5 })]),
            styles: { '/s2': genStyle({ sources: { p: genStyle().sources.p, q: genStyle().sources.p }, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#0000ff' } }] }) },
            page: { tail: css },
        })
        await idle(x)
        let p = await x.shot()
        assert.deepEqual([pixel(p, 700, 100), pixel(p, 700, 560)], ['119,119,246', '119,119,246'], '兩者疊合, 位置不受樣式表影響')
        assert.equal(await x.attr(), 'Leaflet | SYNTH', '同一樣式之多個來源、不同底圖之間, 相同者只列一次')
        for (let b of [false, true]) {
            await x.page.evaluate((v) => {
                window.vm.opt.panelBaseMaps.baseMaps[0].visible = v
            }, b)
            assert.equal(await x.until(() => x.page.locator('.leaflet-gl-layer').count(), (n) => n === (b ? 2 : 1)), b ? 2 : 1)
        }
        await idle(x)
        assert.equal(await x.px(700, 100), '119,119,246', '隱藏後再顯示者為後加入, 疊序仍依清單')
    })

    it('BM8c 圖磚型與 WMS 之疊序依清單順序而不論先後加入, 圖磚型之透明度生效', async function() {
        let cases = {
            '圖磚型在前': [[ras({ visible: true, opacity: 0.5 }), wms({ opacity: 0.5 })], [100, 210, 100]],
            'WMS在前': [[wms(), ras({ visible: true, opacity: 0.5 })], [90, 210, 90]],
        }
        for (let [name, [baseMaps, want]] of Object.entries(cases)) {
            let x = await open({ opt: genOpt(baseMaps) })
            let rgb = () => x.until(() => x.px(700, 100), (v) => isNear(v, want), 5000)
            let v = await rgb()
            assert.ok(isNear(v, want), `${name}: ${v}`)
            for (let k of [0, 1]) {
                for (let b of [false, true]) {
                    await x.page.evaluate(([i, e]) => {
                        window.vm.opt.panelBaseMaps.baseMaps[i].visible = e
                    }, [k, b])
                    if (!b) assert.ok(!isNear(await x.until(() => x.px(700, 100), (c) => !isNear(c, want), 5000), want), '前提: 已隱藏')
                }
                v = await rgb()
                assert.ok(isNear(v, want), `${name}, 第${k}個隱藏後再顯示: ${v}`)
            }
            await x.ctx.close()
        }
    })

    it('BM9 來源標示: 載入前後、切換、執行期變更皆隨之更新; 服務與使用端給之 HTML 皆不執行腳本', async function() {
        let evil = (n) => `<b>${n}</b><img src="x" onerror="window.__xss=1"><a href="javascript:window.__xss=1" onclick="window.__xss=1">${n}2</a><script>window.__xss=1</script>`
        let hold = null
        let x = await open({
            init: [[() => {
                Object.defineProperty(window, '__xss', { get: () => 0, set: () => sessionStorage.setItem('xss', '1') }) //淨化後之連結為空網址, 點擊即重新載入頁面, 故記於不隨頁面消失之處
            }]],
            opt: genOpt([vec(), ras({ attribution: evil('R') })]),
            styles: { '/s': genStyle({ sources: { p: { ...genStyle().sources.p, attribution: evil('S') } } }) },
            route: async (r, u) => u.href === URL_STYLE && !hold && (await new Promise((resolve) => {
                hold = resolve
            }), false),
        })
        await x.until(() => hold, (v) => v)
        assert.equal(await x.attr(), 'Leaflet')
        hold()
        await idle(x)
        assert.ok(/^Leaflet \| S/.test(await x.attr()) && (await x.attr()).includes('S2'), await x.attr())
        let click = async () => {
            assert.equal(await x.page.locator('.leaflet-control-attribution [onerror], .leaflet-control-attribution [onclick], .leaflet-control-attribution script, .leaflet-control-attribution [href^=javascript]').count(), 0)
            await Promise.all([x.page.waitForEvent('load'), x.page.locator('.leaflet-control-attribution a').last().click()])
            await idle(x)
        }
        await click()
        await x.pick('圖磚')
        assert.ok(/^Leaflet \| R/.test(await x.attr()) && !(await x.attr()).includes('S2'), await x.attr())
        await click()
        assert.equal(await x.page.evaluate(() => sessionStorage.getItem('xss')), null)
        let set = (v) => x.page.evaluate((s) => {
            window.vm.$set(window.vm.opt.panelBaseMaps.baseMaps[0], 'visible', false)
            window.vm.$set(window.vm.opt.panelBaseMaps.baseMaps[1], 'visible', true)
            window.vm.$set(window.vm.opt.panelBaseMaps.baseMaps[1], 'attribution', s === null ? undefined : s)
        }, v)
        for (let [v, r] of [['A', 'Leaflet | A'], ['B', 'Leaflet | B'], [null, 'Leaflet'], ['A', 'Leaflet | A']]) {
            await set(v)
            assert.equal(await x.until(x.attr, (s) => s === r), r)
        }
        assert.deepEqual(x.vueErrs(), [])
    })

    for (let [w, h] of [[900, 600], [480, 640], [360, 640]]) {
        it(`BM9b 來源標示於 ${w}x${h} 不超出地圖, 不被縮放鈕、比例尺、圖例遮住`, async function() {
            let x = await open({
                vp: { width: w, height: h },
                page: { w, h },
                opt: { center: [23.5, 121.1], zoom: 7, pointSets: bluePoint.map((v) => ({ ...v, title: '觀測站之名稱稍長者' })) },
                styles: { '/styles/positron': genStyle({ sources: { p: { ...genStyle().sources.p, attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> <a href="https://www.openmaptiles.org/" target="_blank">&copy; OpenMapTiles</a> Data from <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' } } }) },
                route: async (r, u) => /openstreetmap\.org|opentopomap\.org/.test(u.hostname) && (await fulfillTile(r), true),
            })
            await idle(x)
            //逐行文字框取左、中、右三點, 其最上層元素須為來源標示自身
            let check = () => x.page.evaluate(() => {
                let e = document.querySelector('.leaflet-control-attribution')
                let m = window.map().getContainer().getBoundingClientRect()
                let g = document.createRange()
                g.selectNodeContents(e)
                let bad = []
                for (let r of g.getClientRects()) {
                    if (r.left < m.left || r.right > m.right || r.top < m.top || r.bottom > m.bottom) bad.push(`超出: ${[r.left, r.top, r.right, r.bottom].map(Math.round)}`)
                    for (let k of [0.02, 0.5, 0.98]) {
                        let t = document.elementFromPoint(r.left + r.width * k, (r.top + r.bottom) / 2)
                        if (!t || !e.contains(t)) bad.push(`被遮: ${Math.round(r.left + r.width * k)},${Math.round((r.top + r.bottom) / 2)} ${t && t.className}`)
                    }
                }
                return bad
            })
            let up = () => x.page.evaluate(() => getComputedStyle(document.querySelector('.leaflet-bottom.leaflet-right')).marginBottom)
            for (let name of ['OpenFreeMap(淺灰)', 'OpenStreetMap', 'OpenTopoMap']) {
                await x.pick(name)
                await x.page.waitForTimeout(200)
                assert.deepEqual(await check(), [], name)
                if (w === 900) assert.equal(await up(), '0px', '不重疊時右下角之面板位置不變')
            }
        })
    }

    it('BM10 執行期改 maxzoom: 請求之圖磚層級隨之改變, 未變更之圖層不重建', async function() {
        let x = await open({ opt: genOpt([ras({ visible: true, maxzoom: 9 }), vec({ name: '另一' })], { zoom: 12 }) })
        let zs = async (set) => {
            x.reqs.length = 0
            await set()
            await x.until(() => x.nReq('/r/'), (n) => n > 0)
            await x.page.waitForTimeout(400)
            return [...new Set(x.reqs.filter((u) => u.includes('/r/')).map((u) => u.split('/')[4]))]
        }
        let set = (v) => () => x.page.evaluate((s) => window.vm.$set(window.vm.opt.panelBaseMaps.baseMaps[0], 'maxzoom', s === null ? undefined : s), v)
        await idle(x)
        assert.deepEqual([...new Set(x.reqs.filter((u) => u.includes('/r/')).map((u) => u.split('/')[4]))], ['9'])
        await x.page.evaluate(() => {
            window.__gl = window.gls()[0]._glMap
        })
        assert.deepEqual(await zs(set('5')), ['5'])
        assert.deepEqual(await zs(set(null)), ['12'])
        assert.ok(await x.page.evaluate(() => window.__gl === window.gls()[0]._glMap), '另一底圖不重建')
        x.reqs.length = 0
        let look = () => x.page.evaluate(() => {
            let rs = Object.values(window.map()._layers).filter((l) => l._url && l._url.includes('/r/'))
            window.__ras = window.__ras || rs[0]
            return [rs.length, rs[0] === window.__ras, rs[0].getContainer().style.opacity]
        })
        assert.deepEqual(await look(), [1, true, '1'])
        await x.page.evaluate(() => window.vm.$set(window.vm.opt.panelBaseMaps.baseMaps[0], 'opacity', 0.5))
        await x.page.waitForTimeout(500)
        assert.deepEqual([await look(), x.reqs], [[1, true, '0.5'], []], '只改透明度者為同一圖層物件, 不重抓圖磚')
    })

    it('BM11 執行期裝置像素比由 1 改為 2(容器尺寸不變): 畫布解析度即時加倍, 移除後不再監聽', async function() {
        let x = await open({
            opt: genOpt([vec(), ras()]),
            init: [[() => { //計目前之監聽數
                window.__nMq = 0
                for (let [k, n] of [['addEventListener', 1], ['removeEventListener', -1]]) {
                    let f = MediaQueryList.prototype[k]
                    MediaQueryList.prototype[k] = function(...a) {
                        window.__nMq += n
                        return f.apply(this, a)
                    }
                }
            }]],
        })
        await idle(x)
        let look = () => x.page.evaluate(() => {
            let c = window.gls()[0]._glMap.getCanvas()
            return [window.devicePixelRatio, c.width / c.clientWidth]
        })
        assert.deepEqual(await look(), [1, 1])
        let cdp = await x.ctx.newCDPSession(x.page)
        let dpr = async (v) => { //同瀏覽器縮放: 視窗之CSS寬高反比改變, 固定像素大小之地圖不變
            await cdp.send('Emulation.setDeviceMetricsOverride', { width: Math.round(900 / v), height: Math.round(600 / v), deviceScaleFactor: v, mobile: false })
            await x.page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))) //change事件於繪製下一幀時發出
        }
        await x.page.evaluate(() => {
            window.__ev = 0
            window.__mq = window.matchMedia('(resolution: 1dppx)')
            window.__mq.addEventListener('change', () => window.__ev++)
        })
        await dpr(2)
        assert.equal(await x.until(() => x.page.evaluate(() => window.__ev), (v) => v > 0, 5000), 1, '前提: 瀏覽器有發出事件')
        assert.deepEqual(await x.until(look, (v) => v[1] === 2, 5000), [2, 2], '不須移動地圖')
        await dpr(1.5)
        assert.deepEqual(await x.until(look, (v) => v[1] === 1.5, 5000), [1.5, 1.5], '第二次改變亦生效')
        await dpr(2)
        await x.until(look, (v) => v[1] === 2, 5000)
        await x.pick('圖磚')
        await dpr(1)
        assert.equal(await x.page.evaluate(() => window.__nMq), 1, '只餘本案自己之監聽')
        assert.deepEqual(await x.until(x.stat, isStat0), STAT0)
    })

    it('BM12 頁面來源: file://、沙箱框架、帶最小 CSP 之頁面皆能顯示向量底圖(圖徵須經 worker)', async function() {
        let html = genHtml({ opt: genOpt([vec()]) })
        let csp = (self) => `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${self} 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; worker-src blob:; connect-src https://fx.test; img-src data:">`
        let frame = (attr) => `<!DOCTYPE html><body style="margin:0"><iframe sandbox="allow-scripts" style="width:900px;height:600px;border:0" ${attr}></iframe>`
        let fps = getFiles(ROOT, files['/lib.js'])
        for (let [k, fp] of Object.entries(fps)) fs.copyFileSync(fp, path.join(FD_TMP, k.slice(1)))
        let local = (name, head) => {
            fs.writeFileSync(path.join(FD_TMP, name), genHtml({ opt: genOpt([vec()]), dir: './', head }))
            return pathToFileURL(path.join(FD_TMP, name)).href
        }
        let cases = {
            'file://': { url: local('a.html') },
            'file://加CSP': { url: local('b.html', csp('file:')) },
            '沙箱框架src': { url: `${ORIGIN}/f.html`, pages: { '/f.html': frame('src="p.html"') }, opt: genOpt([vec()]), frame: true },
            '沙箱框架srcdoc': { url: `${ORIGIN}/f.html`, pages: { '/f.html': frame(`srcdoc="${html.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`) }, frame: true },
            '沙箱框架加CSP': { url: `${ORIGIN}/f.html`, pages: { '/f.html': frame('src="p.html"') }, opt: genOpt([vec()]), page: { head: csp(ORIGIN) }, frame: true },
            'http加CSP': { opt: genOpt([vec()]), page: { head: csp(`'self'`) } },
        }
        for (let [name, { frame, ...c }] of Object.entries(cases)) {
            let x = await openCase(browser, files, c)
            xs.push(x)
            let n = await x.until(async () => blob(await x.shot(), isRed).n, (v) => v > 30, 30000)
            assert.ok(n > 30, `${name}: 紅點像素 ${n}; ${x.msgs.slice(0, 3)}`)
            assert.deepEqual(x.warns(), [], name)
            await x.ctx.close()
        }
    })

    it('BM13 擷圖與列印: 地圖靜止後以 drawImage 複製畫布、列印為 PDF, 皆含底圖', async function() {
        let x = await open({ opt: genOpt([vec()]) })
        await idle(x)
        let n = await x.page.evaluate(async () => {
            await window.wait(500)
            let s = window.gls()[0]._glMap.getCanvas()
            let c = Object.assign(document.createElement('canvas'), { width: s.width, height: s.height })
            let g = c.getContext('2d')
            g.drawImage(s, 0, 0)
            let d = g.getImageData(0, 0, c.width, c.height).data
            let n = 0
            for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) n++
            return n / (d.length / 4)
        })
        assert.equal(n, 1, '畫布須全不透明')
        //PDF內之點陣圖(未壓縮後為RGB)須有一張含紅點
        let s = (await x.page.pdf({ printBackground: true, width: '1000px', height: '700px' })).toString('latin1')
        let reds = [...s.matchAll(/\/Subtype \/Image[\s\S]*?stream\r?\n/g)].map((m) => {
            let buf = Buffer.from(s.slice(m.index + m[0].length, s.indexOf('endstream', m.index)), 'latin1')
            let d
            try {
                d = zlib.inflateSync(buf)
            }
            catch (err) {
                return 0
            }
            let k = 0
            for (let i = 0; i + 2 < d.length; i += 3) if (isRed(d[i], d[i + 1], d[i + 2])) k++
            return k
        })
        assert.ok(Math.max(0, ...reds) > 30, `列印內容須含底圖之紅點: ${reds}`)
    })

    //失敗回應可被瀏覽器快取: 失敗與成功之回應皆帶max-age, 樣式檔除其為對象者外不快取而用以計載入次數
    let fresh = { 'cache-control': 'public, max-age=600' }
    let html200 = [200, { ...fresh, 'content-type': 'text/html' }, '<html>x']
    let json = (o, h = fresh) => [200, { ...h, 'content-type': 'application/json' }, JSON.stringify(o)]
    let targets = {
        '樣式檔': [[404, fresh, ''], [503, fresh, ''], html200, json(styleBad)],
        '服務說明檔': [[404, fresh, ''], [503, fresh, ''], html200, json({ tilejson: '3.0.0' })],
        '圖磚': [[503, fresh, ''], html200],
        '向量圖磚': [[503, fresh, ''], html200],
        'GeoJSON來源之資料檔': [[503, fresh, ''], html200],
        'GeoJSON來源之資料檔(檔名含中文)': [[503, fresh, '']],
        '影像來源之圖檔': [[503, fresh, ''], html200],
    }
    let kind = (p) => (p === '/s' ? '樣式檔' : p === '/tj' ? '服務說明檔' : p.startsWith('/f/') ? '整檔' : p.startsWith('/t/') ? '圖磚' : '')
    let nHit = (x, k) => Object.keys(x.hits).filter((p) => kind(p) === k).reduce((n, p) => n + x.hits[p], 0)
    //以整個檔為內容之來源, 皆蓋滿視野而與圖磚同色; name為檔名, 引擎對GeoJSON之網址先正規化才要求
    let geojson = {
        name: 'a.json',
        style: (url) => ({ version: 8, sources: { v: { type: 'geojson', data: url } }, layers: [styleVector.layers[0], { id: 'v', type: 'fill', source: 'v', paint: styleVector.layers[1].paint }] }),
        res: json({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[100, 10], [140, 10], [140, 40], [100, 40], [100, 10]]] } }),
    }
    let wholes = {
        'GeoJSON來源之資料檔': geojson,
        'GeoJSON來源之資料檔(檔名含中文)': { ...geojson, name: '資料.json' },
        '影像來源之圖檔': {
            name: 'a.png',
            style: (url) => ({ ...styleTile, sources: { v: { type: 'image', url, coordinates: [[100, 40], [140, 40], [140, 10], [100, 10]] } } }),
            res: [200, fresh, pngTile],
        },
    }
    //對象於前nBad次載入時為失敗之回應; zoom為地圖層級, tj為服務說明檔之其他內容, zMiss以上(含)之圖磚恆為404, tail為圖磚網址之末段, dsf為裝置像素比, id為來源之識別碼
    let openCache = async (target, bad, { delay = 60, limit = 30000, nBad = 1, zoom = 7, tj = { maxzoom: 14 }, zMiss = Infinity, tail = '', dsf = 1, id = 'v' } = {}) => {
        let bVector = target === '向量圖磚'
        let whole = wholes[target]
        let k0 = bVector ? '圖磚' : whole ? '整檔' : target
        let nLoad = 0
        let x = await openHttp((o) => ({ opt: genOpt([vec({ url: `${o}/s` }), ras({ url: `${o}/r/{z}/{x}/{y}.png` })], { zoom }), init: [[fastRetry, { delay, limit }]], dsf }), (p, n, o) => {
            if (p.startsWith('/r/')) return [200, {}, pngTile]
            let k = kind(p)
            if (k === '樣式檔') nLoad++
            if (k === '圖磚' && levelOf(p) >= zMiss) return [404, fresh, '']
            if (k === k0 && nLoad <= nBad) return bad
            if (k === '樣式檔') {
                let v = (bVector ? styleVector : styleTile)
                let s = whole ? whole.style(`${o}/f/${whole.name}`) : { ...v, sources: { v: { ...v.sources.v, url: `${o}/tj` } } }
                if (id !== 'v') s = { ...s, sources: { [id]: s.sources.v }, layers: s.layers.map((l) => (l.source === 'v' ? { ...l, source: id } : l)) }
                return json(s, target === '樣式檔' ? fresh : { 'cache-control': 'no-store' })
            }
            if (k === '服務說明檔') return json({ tilejson: '3.0.0', tiles: [`${o}/t/{z}/{x}/{y}${tail}`], minzoom: 0, ...tj })
            if (k === '整檔') return whole.res
            return k && [200, fresh, bVector ? mvtTile : pngTile]
        })
        x.nTarget = () => nHit(x, k0)
        x.recover = () => {
            nBad = 0
        }
        x.fail = () => {
            nBad = Infinity
        }
        //首次載入到達伺服器之圖磚路徑, 與其中於再試時又到達者之[路徑, cache-control]
        x.retried = () => {
            let k = x.log.map(([p]) => p).lastIndexOf('/s')
            let firsts = x.log.slice(0, k).map(([p]) => p).filter((p) => kind(p) === '圖磚')
            return [firsts, x.log.slice(k).filter(([p]) => firsts.includes(p))]
        }
        return x
    }
    it('BM14 前提: 瀏覽器會快取帶 max-age 之失敗回應, 照預設再取得者為同一份而不到達伺服器', async function() {
        let x = await openCache('樣式檔', [503, fresh, ''], { delay: null, nBad: Infinity })
        let rs = await x.page.evaluate(async () => {
            let rs = []
            for (let cache of ['default', 'default', 'reload']) rs.push((await fetch('/s', { cache })).status)
            return rs
        })
        assert.deepEqual([rs, x.hits['/s']], [[503, 503, 503], 2], '伺服器只收到首次與 reload')
    })

    let at17 = { zoom: 17 } //高於來源之最大層級(14): 引擎下載的是第14級之圖磚
    for (let [target, bads, o = {}] of [...Object.entries(targets), ['向量圖磚', targets['向量圖磚'], at17]]) {
        it(`BM14 ${o.zoom ? `層級${o.zoom}之` : ''}${target}之失敗回應可被快取(${bads.map((v) => (v[0] === 200 ? `200 ${v[1]['content-type'].split('/')[1]}` : v[0])).join('、')}): 自動再試時越過快取而恢復; 其後照預設讀快取`, async function() {
            for (let bad of bads) {
                let name = `${bad[0]} ${bad[2]}`
                let x = await openCache(target, bad, o)
                await x.until(x.shown, (v) => v, 8000)
                assert.deepEqual([await x.shown(), await getDelays(x), x.warns().length], [true, [3000], 1], name)
                await idle(x)
                assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE, name)
                if (target.endsWith('圖磚')) assert.equal(nHit(x, '服務說明檔'), 1, '未曾失敗之網址, 再試時照預設讀快取')
                let n = x.nTarget()
                await x.pick('圖磚')
                await x.pick('向量')
                await x.until(x.shown, (v) => v, 8000)
                await idle(x)
                assert.deepEqual([await x.shown(), x.nTarget(), x.warns().length], [true, n, 1], `${name}: 成功後恢復預設`)
                await x.close()
            }
        })
    }

    //帶sparse之來源: 引擎於圖磚404後逐層改要求其祖先(至minzoom); 各列為圖磚之層級、失敗者之層級, 其間皆404
    for (let [name, zTile, zBad, o] of [
        ['圖磚 404 而其祖先失敗', 6, 4, { tj: { maxzoom: 14, sparse: true } }],
        ['層級 17(高於來源之最大層級)且為 tms, 圖磚 404 而其祖先失敗', 14, 12, { zoom: 17, tj: { minzoom: -1, maxzoom: 14, scheme: 'tms', sparse: true } }],
        ['圖磚自身失敗', 6, 6, { tj: { maxzoom: 14, sparse: true } }],
        ['圖磚 404 而只有最小層級之祖先失敗', 6, 4, { tj: { minzoom: 4, maxzoom: 14, sparse: true } }],
    ]) {
        it(`BM14 向量來源帶 sparse, ${name}, 其回應可被快取(503、不回應): 自動再試時越過快取而恢復; 其後照預設讀快取`, async function() {
            for (let bad of [targets['向量圖磚'][0], 'hang']) {
                let x = await openCache('向量圖磚', bad, { limit: null, zMiss: zBad + 1, ...o })
                if (bad === 'hang') await expire(x, () => x.log.filter(([p]) => kind(p) === '圖磚' && levelOf(p) === zBad).length)
                await x.until(x.shown, (v) => v)
                let [firsts, rs] = x.retried()
                let how = bad === 'hang' ? '不回應' : bad[0]
                let info = `${how} ${JSON.stringify([firsts, rs])}`
                assert.deepEqual([Math.max(...firsts.map(levelOf)), Math.min(...firsts.map(levelOf))], [zTile, zBad], `前提: ${info}`)
                assert.ok(rs.some(([p]) => levelOf(p) === zBad) && rs.every(([p]) => rs.some(([q, h]) => q === p && h === 'no-cache')), info)
                assert.deepEqual([await x.shown(), x.warns(), await getDelays(x)], [true, [W_SOURCE], [3000]], info)
                await idle(x)
                assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE, info)
                let n = x.nTarget()
                await x.pick('圖磚')
                await x.pick('向量')
                await x.until(x.shown, (v) => v, 8000)
                await idle(x)
                assert.deepEqual([await x.shown(), x.nTarget()], [true, n], `${how}: 成功後恢復預設`)
                await x.close()
            }
        })
    }

    it('BM14 次要來源之說明檔、圖磚(含帶 sparse 而圖磚 404 者之祖先)之失敗回應可被快取: 不影響顯示而不再試, 其後之載入越過快取而取得; 成功後照預設讀快取', async function() {
        let raster = [{ type: 'raster', tileSize: 1024 }, styleExtra.layers.at(-1)]
        let sparse = [{ type: 'vector' }, { ...styleVector.layers[1], id: 'e', source: 'e' }]
        for (let [name, [source, layer], is] of [['說明檔', raster, (p) => p === '/tj2'], ['圖磚', raster, (p) => p.startsWith('/e/')], ['圖磚 404 者之祖先', sparse, (p) => p.startsWith('/e/5/')]]) {
            let nLoad = 0
            let x = await openHttp((o) => ({ opt: genOpt([vec({ url: `${o}/s` }), ras({ url: `${o}/r/{z}/{x}/{y}.png` })]), init: [[fastRetry]] }), (p, n, o) => {
                if (p === '/s') {
                    nLoad++
                    return json({ ...styleExtra, sources: { v: { ...styleTile.sources.v, url: `${o}/tj` }, e: { ...source, url: `${o}/tj2` } }, layers: [...styleExtra.layers.slice(0, -1), layer] }, { 'cache-control': 'no-store' })
                }
                if (is(p) && nLoad === 1) return [503, fresh, '']
                if (p === '/tj') return json({ tilejson: '3.0.0', tiles: [`${o}/t/{z}/{x}/{y}`], minzoom: 0, maxzoom: 14 })
                if (p === '/tj2') return json({ tilejson: '3.0.0', tiles: [`${o}/e/{z}/{x}/{y}`], minzoom: 0, maxzoom: 14, sparse: source.type === 'vector' })
                if (source.type === 'vector' && p.startsWith('/e/')) return levelOf(p) === 6 ? [404, fresh, ''] : [200, fresh, mvtTile]
                return [200, fresh, pngTile]
            })
            let rs = []
            for (let i = 0; i < 3; i++) {
                let k = i > 0 ? x.log.length : 0 //首次載入於頁面開啟時即已開始
                if (i > 0) {
                    await x.pick('圖磚')
                    await x.pick('向量')
                }
                await x.until(x.shown, (v) => v)
                await idle(x)
                rs.push(x.log.slice(k).filter(([p]) => is(p)))
            }
            let fails = rs[0].map(([p]) => p)
            let again = rs[1].filter(([p]) => fails.includes(p))
            assert.ok(fails.length > 0 && rs[0].every(([p, h], i) => h === '' || fails.indexOf(p) < i), `${name}: 各網址之第一次照預設: ${rs[0]}`)
            assert.ok(again.length > 0 && again.every(([, h]) => h === 'no-cache'), `${name}: 失敗後越過快取: ${rs[1]}`)
            assert.deepEqual([rs[2], nLoad, x.warns(), await getDelays(x)], [[], 3, [], []], `${name}: 成功後照預設`)
            await x.close()
        }
    })

    it('BM14 失敗回應可被快取而於等待再試期間離開: 切走再切回、卸載再掛載(新建之圖層)皆越過快取而顯示', async function() {
        for (let [target, bad] of [['樣式檔', targets['樣式檔'][0]], ['服務說明檔', targets['服務說明檔'][0]], ['圖磚', targets['圖磚'][0]]]) {
            for (let leave of ['切走', '卸載']) {
                let x = await openCache(target, bad, { delay: null })
                await failed(x)
                x.recover()
                if (leave === '切走') {
                    await x.pick('圖磚')
                    await x.pick('向量')
                }
                else {
                    await mount(x, false)
                    await mount(x, true)
                }
                await x.until(x.shown, (v) => v, 8000)
                assert.deepEqual([await x.shown(), x.warns().length], [true, 1], `${target}, ${leave}`)
                await x.close()
            }
        }
    })

    it('BM14 來源識別碼含點、方括號者(a.b、a[0]): 其資料檔、圖磚之失敗回應可被快取時, 再試亦越過快取而恢復', async function() {
        for (let id of ['a.b', 'a[0]']) {
            for (let target of ['GeoJSON來源之資料檔', '圖磚']) {
                let x = await openCache(target, [503, fresh, ''], { id })
                await x.until(x.shown, (v) => v)
                assert.deepEqual([await x.shown(), await getDelays(x), x.warns().length], [true, [3000], 1], `${id} ${target}`)
                assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE, `${id} ${target}`)
                await x.close()
            }
        }
    })

    it('BM14 逾時者亦為曾失敗: 再試時對同一網址越過快取(請求帶 no-cache), 首次則否', async function() {
        for (let [target, o, bad = 'hang'] of [['樣式檔', {}], ['服務說明檔', {}], ['服務說明檔', {}, json(null)], ['圖磚', {}], ['向量圖磚', {}], ['向量圖磚', at17]]) {
            let x = await openCache(target, bad, { limit: null, ...o })
            await expire(x, x.nTarget)
            await x.until(x.shown, (v) => v)
            assert.deepEqual([await x.shown(), x.warns().length], [true, 1], target)
            if (target.endsWith('圖磚')) {
                let [firsts, rs] = x.retried()
                //逐一網址判定: 同一網址之多個下載由瀏覽器依序進行, 首次載入取消時, 排在後面者可能於取消前短暫送出(不帶no-cache)
                let bads = rs.map(([p]) => p).filter((p) => !rs.some(([q, h]) => q === p && h === 'no-cache'))
                assert.ok(firsts.length > 0 && rs.length > 0 && bads.length === 0, `${target}: ${JSON.stringify([firsts, rs])}`)
                await idle(x)
                let n = x.nTarget()
                await x.pick('圖磚')
                await x.pick('向量')
                await x.until(x.shown, (v) => v, 8000)
                await idle(x)
                assert.deepEqual([await x.shown(), x.nTarget()], [true, n], `${target}: 成功後恢復預設`)
                await x.close()
                continue
            }
            let k = x.log.map(([p]) => p).lastIndexOf('/s') //第二次載入之起點
            let has = (list) => list.some(([p, h]) => kind(p) === target && h === 'no-cache')
            assert.deepEqual([x.hits['/s'], has(x.log.slice(0, k)), has(x.log.slice(k))], [2, false, true], target)
            await x.close()
        }
    })

    //引擎於層級z所需之圖磚中, 蓋住視野中心者之路徑
    let centerTile = (z, max, bTms) => {
        let n = 2 ** Math.min(z, max)
        let lat = 23.5 / 180 * Math.PI
        let y = Math.floor((1 - Math.asinh(Math.tan(lat)) / Math.PI) / 2 * n)
        return `/t/${Math.log2(n)}/${Math.floor((121.1 + 180) / 360 * n)}/${bTms ? n - 1 - y : y}`
    }
    for (let [name, target, tj, o = {}] of [
        ['向量來源', '向量圖磚', { maxzoom: 10 }],
        ['向量來源且為 tms', '向量圖磚', { maxzoom: 10, scheme: 'tms' }],
        ['向量來源而未給最大層級', '向量圖磚', {}],
        ['點陣來源', '圖磚', { maxzoom: 10 }],
        ['點陣來源且為 tms', '圖磚', { maxzoom: 10, scheme: 'tms' }],
        ['點陣來源而未給最大層級', '圖磚', {}],
        ['向量來源, 裝置像素比 2 而圖磚網址含 {ratio}', '向量圖磚', { maxzoom: 10 }, { dsf: 2, tail: '{ratio}' }],
    ]) {
        it(`BM14 所記之曾失敗網址與伺服器收到者相同: ${name}, 圖磚層級為${tj.maxzoom ? '最大層級之 -1、+0、+1、+2、+3' : ' 13 至 17'}: 再試時同一網址皆越過快取`, async function() {
            let max = tj.maxzoom || Infinity
            for (let z of [-1, 0, 1, 2, 3].map((d) => (tj.maxzoom || 14) + d)) {
                let x = await openCache(target, targets[target][0], { zoom: target === '向量圖磚' ? z + 1 : z, tj, ...o }) //向量圖磚為512px, 其層級較地圖少1
                await x.until(x.shown, (v) => v, 8000)
                let [firsts, rs] = x.retried()
                let info = `${z}: ${JSON.stringify([firsts, rs])}`
                assert.ok(firsts.includes(centerTile(z, max, tj.scheme === 'tms') + (o.dsf === 2 ? '@2x' : '')), `前提: ${info}`)
                assert.ok(rs.length > 0 && rs.every(([, h]) => h === 'no-cache'), info)
                assert.deepEqual([await x.shown(), x.warns().length, await getDelays(x)], [true, 1, [3000]], info)
                await x.close()
            }
        })
    }

    it('BM14 已顯示後失敗之圖磚(回應帶 max-age)亦為曾失敗: 服務恢復後移出視野再移回, 越過快取而取得', async function() {
        for (let target of ['圖磚', '向量圖磚']) {
            let x = await openCache(target, targets[target][0], { nBad: 0 })
            let pan = async (n) => {
                await x.page.evaluate((v) => window.map().panBy([v, 0], { animate: false }), n)
                await idle(x)
                await x.page.waitForTimeout(300)
            }
            await x.until(x.shown, (v) => v)
            x.fail()
            let n = x.log.length
            await pan(3000)
            let fails = x.log.slice(n).map(([p]) => p).filter((p) => kind(p) === '圖磚')
            assert.equal(await x.px(700, 100), '238,238,238', '前提: 該處圖磚皆失敗')
            x.recover()
            await pan(3000)
            n = x.log.length
            await pan(-3000)
            let rs = x.log.slice(n).filter(([p]) => fails.includes(p))
            assert.ok(rs.length > 0 && rs.every(([, h]) => h === 'no-cache'), `${target}: ${JSON.stringify([fails, rs])}`)
            assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE, target)
            assert.deepEqual([x.warns(), await getDelays(x), x.hits['/s']], [[], [], 1], target)
            await x.close()
        }
    })

    it('BM15 點擊、拖曳地圖後以方向鍵平移、加號鍵縮放: 向量型與圖磚型之經度與層級變化相同', async function() {
        let r = {}
        for (let [name, baseMap] of [['圖磚型', ras({ visible: true })], ['向量型', vec()]]) {
            let x = await open({ opt: genOpt([baseMap]) })
            await (name === '向量型' ? idle(x) : x.until(x.tiles, (n) => n > 0))
            //等視野靜止後之[經度, 層級]
            let view = () => x.page.evaluate(async () => {
                let m = window.map()
                let get = () => [m.getCenter().lng, m.getZoom()]
                let v = get()
                for (let n = 0; n < 10; n++) {
                    await window.wait(50)
                    if (String(get()) !== String(v)) n = -1
                    v = get()
                }
                return v
            })
            let acts = {
                '點擊': () => x.page.mouse.click(600, 400),
                '拖曳': async () => {
                    await x.page.mouse.move(600, 400)
                    await x.page.mouse.down()
                    await x.page.mouse.move(520, 400, { steps: 5 })
                    await x.page.waitForTimeout(200)
                    await x.page.mouse.up()
                },
            }
            r[name] = {}
            for (let [act, f] of Object.entries(acts)) {
                await f()
                let vs = [await view()]
                for (let key of ['ArrowRight', '+']) {
                    await x.page.keyboard.press(key)
                    vs.push(await view())
                }
                r[name][act] = vs.slice(1).map((v, i) => [Math.round((v[0] - vs[i][0]) * 1000) / 1000, v[1] - vs[i][1]])
            }
        }
        let [a, b] = Object.values(r['圖磚型'])
        assert.ok(a[0][0] > 0 && a[1][1] === 1 && b[0][0] > 0 && b[1][1] === 1, `前提: ${JSON.stringify(r)}`)
        assert.deepEqual(r['向量型'], r['圖磚型'])
    })

    //繪圖內容遺失(瀏覽器回收 WebGL 內容、顯示卡重置)後恢復
    let openTiles = (is, o = {}) => {
        let bad = true
        let route = async (r, u) => bad && is(u) && (await fulfillStatus(r, 503), true)
        return open({ opt: genOpt([vec(), ras()], { pointSets: bluePoint }), init: [[fastRetry, o]], styles: { '/s': styleTile }, route }).then((x) => ({
            ...x,
            recover: () => {
                bad = false
            },
        }))
    }
    let isNever = () => false

    it('BM16 無法顯示而待再試期間繪圖內容遺失: 到期之再試留待恢復後執行, 只載入一次而畫面正確', async function() {
        for (let [name, is, nTj] of [['樣式檔', (u) => u.href === URL_STYLE, 1], ['服務說明檔', isTj, 2], ['全部圖磚', isTile, 2]]) {
            let x = await openTiles(is, { delay: null })
            await failed(x)
            await x.lose()
            x.recover()
            assert.equal(await due(x), 1, `${name}: 再試於遺失期間到期`)
            await x.page.waitForTimeout(500)
            assert.deepEqual([x.nReq(URL_STYLE), await getDelays(x), await x.shown()], [1, [3000], false], `${name}: 遺失期間不載入`)
            await x.restore()
            await x.until(x.shown, (v) => v, 8000)
            await idle(x)
            assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE, name)
            assert.deepEqual([await x.shown(), x.nReq(URL_STYLE), x.nReq('/tj'), x.warns().length, x.others()], [true, 2, nTj, 1, []], name)
            await x.ctx.close()
        }
    })

    it('BM16 已停止再試者於繪圖內容遺失期間移動地圖(滿30秒)、再次點選: 皆留待恢復後執行, 合計載入一次而畫面正確', async function() {
        let x = await openTiles((u) => u.href === URL_STYLE)
        await x.until(() => x.nReq(URL_STYLE), (n) => n === 4)
        await x.page.waitForTimeout(300)
        await x.lose()
        x.recover()
        await x.page.evaluate(() => {
            window.__shift += 30000
            window.map().panBy([40, 0], { animate: false })
        })
        await x.pick('向量')
        await x.page.waitForTimeout(500)
        assert.equal(x.nReq(URL_STYLE), 4, '遺失期間不載入')
        await x.restore()
        await x.until(x.shown, (v) => v, 8000)
        await idle(x)
        assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE)
        assert.deepEqual([x.nReq(URL_STYLE), x.nReq('/tj'), x.warns(), x.others()], [5, 1, [W_STYLE], []])
    })

    it('BM16 未失敗而繪圖內容遺失再恢復: 由引擎還原而不重新下載樣式檔, 其間之平移、縮放、改尺寸於恢復後生效而對齊', async function() {
        let x = await open({ opt: genOpt([vec()]), init: [[fastRetry]] })
        await idle(x)
        await x.lose()
        await x.page.evaluate(async () => {
            window.map().panBy([60, 20], { animate: false })
            window.map().setZoom(8, { animate: false })
            document.querySelector('.box').style.width = '860px'
            await window.wait(300)
        })
        await x.restore()
        await idle(x)
        assert.ok(await measureStill(x) <= 0.3)
        assert.deepEqual([await x.px(700, 100), await x.shown(), await x.attr()], ['238,238,238', true, 'Leaflet | SYNTH'])
        await x.ctx.close()

        x = await openTiles(isNever)
        await x.until(x.shown, (v) => v)
        await x.lose()
        await x.restore()
        await idle(x)
        assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE)
        assert.deepEqual([x.nReq(URL_STYLE), x.warns(), await getDelays(x), await getLimits(x), x.others()], [1, [], [], [], []])
    })

    it('BM16 載入中(樣式檔、圖磚未到)而繪圖內容遺失再恢復: 照常顯示, 不警告; 遺失期間不計時', async function() {
        for (let [name, url] of [['樣式檔', '/s'], ['圖磚', '/t/']]) {
            let hang = true
            let x = await open({ opt: genOpt([vec()]), init: [[fastRetry, { limit: null }]], styles: { '/s': styleTile }, route: async (r, u) => hang && u.pathname.startsWith(url) })
            await x.until(() => x.nReq(url), (n) => n > 0)
            assert.equal((await getLimits(x)).length, 1, '前提: 計時中')
            await x.lose()
            hang = false
            await x.page.waitForTimeout(300)
            assert.deepEqual(await getLimits(x), [], name)
            await x.restore()
            await x.until(x.shown, (v) => v, 8000)
            await idle(x)
            assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE, name)
            assert.deepEqual([x.warns(), await getOvers(x), await getDelays(x), x.others()], [[], [], [], []], name)
            await x.ctx.close()
        }
    })

    it('BM16 說明檔已取得而圖磚未到時繪圖內容遺失, 恢復後引擎重新下載之說明檔不回應: 滿時限視為一次失敗, 警告一則, 自動再試而顯示', async function() {
        let x = await open({ opt: genOpt([vec()]), init: [[fastRetry, { limit: null }]], styles: { '/s': styleTile }, route: async (r, u, y) => (isTile(u) && y.nReq('/tj') === 1) || (isTj(u) && y.nReq('/tj') === 2) })
        await x.until(() => x.nReq('/t/'), (n) => n > 0)
        await x.lose()
        await x.restore()
        assert.deepEqual(await x.until(() => getLimits(x), (v) => v[0] === 'https://fx.test/tj'), ['https://fx.test/tj'], '前提: 恢復後說明檔下載中')
        assert.equal(await due(x), 1)
        await x.until(x.shown, (v) => v)
        assert.deepEqual([await x.shown(), x.warns(), await getOvers(x), await getDelays(x), x.nReq(URL_STYLE), x.nReq('/tj')], [true, [W_SOURCE], ['https://fx.test/tj'], [3000], 2, 3])
        await idle(x)
        assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE)
    })

    it('BM16 繪圖內容遺失期間切走再切回: 新圖層照常顯示; 遺失期間切走或卸載: 資源歸零', async function() {
        let x = await openTiles(isNever)
        await x.until(x.shown, (v) => v)
        await x.lose()
        await x.pick('圖磚')
        await x.pick('向量')
        await x.until(x.shown, (v) => v, 8000)
        await idle(x)
        assert.equal(await x.pxWait(700, 100, RGB_TILE), RGB_TILE)
        assert.deepEqual([x.nReq(URL_STYLE), x.warns(), x.others()], [2, [], []])
        for (let leave of ['切走', '卸載']) {
            await x.lose()
            await x.page.evaluate(() => {
                window.__lose = null
            })
            await (leave === '切走' ? x.pick('圖磚') : mount(x, false))
            assert.deepEqual(await x.until(x.stat, isStat0), STAT0, leave)
            if (leave === '切走') {
                await x.pick('向量')
                await x.until(x.shown, (v) => v, 8000)
            }
        }
        assert.deepEqual([x.warns(), x.others()], [[], []])
    })

})
