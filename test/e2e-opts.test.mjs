//e2e: 設定、資料集合、面板與地圖移動之行為(規則帳本 rulebook_data.md 與 rulebook_basemap.md B13～B16), 真瀏覽器(無頭)、語意斷言, 無標準圖
//產物由before自當前src建置於test/_tmp, 不讀./dist; 圖資皆為合成替身, 不連外網, 每案結束時斷言沒有未列於替身之請求
//操作: 面板、圖徵之點選與移入、拖曳以真滑鼠; 改opt與呼叫公開方法以程式觸發(使用端之用法)
//環境變數E2E_UMD: 給既有之umd則不建置, 供以改前或刻意改壞之版本重跑同一批案例
import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import launchBrowser, { LAUNCH_HOOK_TIMEOUT_MS } from 'w-package-tools-e2e/src/launchBrowser.mjs'
import { buildUmd } from './tools/toolgCopy.mjs'
import { fulfillJson, genOpt, genStyle, getFiles, openCase, ras } from './tools/e2eBaseMaps.mjs'


let ROOT = fileURLToPath(new URL('../', import.meta.url))
let FD_TMP = path.join(ROOT, 'test', '_tmp', 'e2e-opts')
let MSG_LATLNG = 'invalid latLng: must be an array of a latitude between -90 and 90 and a longitude'
let C0 = [23.5, 121.1]
let NEAR = [24.5, 121.5]
let FAR = [36, 138]
let base = [ras({ visible: true })]

//數值之各種給法: 有效者與其應得之數值; 無效者
let BAD_NUM = [NaN, Infinity, -Infinity, 'Infinity', '0x10', '12abc', '', null, undefined, true, [], {}]
let show = (v) => (typeof v === 'string' ? `'${v}'` : typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v))


//頁面內之工具
let pageTools = () => {
    let L = () => Object.values(window.map()._layers)
    let text = (el) => (el ? el.textContent.trim() : '')
    let boxes = (type) => [...document.querySelectorAll(`.clsPanel input[type=${type}]`)]
    window.P = () => window.vm.$refs.m
    //圖層: 折線與多邊形之元件以id置於$refs(改前之版本點亦然), 點由各點集合之元件以id取得
    window.layer = (id) => {
        let { $refs, pointSets } = window.P()
        let refs = $refs[`feature:${id}`]
        return refs ? refs[0].mapObject : pointSets.map((v, k) => $refs[`group:pointSet:${k}`]?.[0].layers?.getById(id)).find(Boolean)
    }
    window.on = (id) => Boolean(window.layer(id) && window.map().hasLayer(window.layer(id)))
    //畫面上之圖形
    window.shapes = () => ({
        circle: L().filter((l) => l._latlng && l._radius !== undefined).length,
        marker: L().filter((l) => l._latlng && l._icon).length,
        polyline: L().filter((l) => l._latlngs && !l.options.fill && l._latlngs.length).length,
        polygon: L().filter((l) => l._latlngs && l.options.fill && l._latlngs.flat(9).length).length,
        image: L().filter((l) => l._image).length,
    })
    //等值線之各色帶(以框線顏色辨識所屬之集合)
    window.bands = (color) => L().filter((l) => l._latlngs && l.options.fill && l.options.color === color)
    //面板各列之[名稱,是否勾選]
    window.rows = () => boxes('checkbox').map((e) => [text(e.nextElementSibling.firstElementChild), e.checked])
    window.radios = () => boxes('radio').map((e) => [text(e.nextElementSibling), e.checked])
    //目前中心與指定座標相距之像素
    window.off = (c) => {
        let m = window.map()
        let a = m.project(m.getCenter())
        let b = m.project(c)
        return Math.hypot(a.x - b.x, a.y - b.y)
    }
    window.view = (c) => {
        let m = window.map()
        let o = window.vm.opt
        let ll = m.getCenter()
        return {
            zoom: m.getZoom(),
            zoomOpt: o.zoom,
            zoomShow: window.P().zoom,
            off: window.off(c || ll),
            offOpt: Array.isArray(o.center) && Number.isFinite(o.center[0]) && Number.isFinite(o.center[1]) ? window.off(o.center) : null,
            still: !m._animatingZoom && !(m._panAnim && m._panAnim._inProgress),
            center: [ll.lat, ll.lng],
        }
    }
    //記錄父層對opt.center、opt.zoom每次變動
    window.watchOpt = () => {
        window.__log = []
        window.vm.$watch('opt.center', (v) => window.__log.push(['center', v]))
        window.vm.$watch('opt.zoom', (v) => window.__log.push(['zoom', v]))
    }
    //以opt重新掛載, 使其為初始設定
    window.mount = async (opt) => {
        window.vm.show = false
        await window.vm.$nextTick()
        window.vm.opt = opt
        window.vm.show = true
        await window.vm.$nextTick()
    }
    //等條件成立
    window.until = (f, ms = 5000) => new Promise((resolve) => {
        let t0 = Date.now()
        let g = () => (f() || Date.now() - t0 > ms ? resolve(f()) : setTimeout(g, 10))
        g()
    })
    window.pos = (c) => {
        let p = window.map().latLngToContainerPoint(c)
        let r = window.map().getContainer().getBoundingClientRect()
        return [p.x + r.left, p.y + r.top]
    }
}


describe('e2e-opts', function() {
    this.timeout(180000)

    let files = null
    let browser = null
    let xs = []

    //開啟頁面並以opt掛載; opt可含NaN、undefined等JSON不能表示者
    let open = async (opt, o = {}) => {
        let x = await openCase(browser, files, { opt: genOpt(base), ...o })
        xs.push(x)
        x.logs = []
        x.page.on('console', (m) => {
            if (m.type() === 'log') x.logs.push(m.text())
        })
        await x.page.waitForFunction(() => window.vm && window.vm.$refs.m && window.map())
        await x.page.evaluate(pageTools)
        x.run = (f, a) => x.page.evaluate(f, a)
        x.mount = async (v) => {
            await x.run((v) => window.mount(v), v)
            await x.page.waitForFunction(() => window.map())
        }
        //等頁面內之值符合條件並回傳, 逾時則回傳末次之值供斷言
        x.want = async (f, ok, a) => x.until(() => x.run(f, a), ok, 6000)
        //等值深度相等
        x.same = async (f, want, msg = '頁面內之值', a) => {
            let s = JSON.stringify(want)
            assert.deepEqual(await x.want(f, (v) => JSON.stringify(v) === s, a), want, msg)
        }
        //等地圖到位且opt與地圖相符
        x.arrive = async (c, z, msg = '') => {
            let v = await x.want((c) => window.view(c), (v) => v.still && v.off < 1 && v.offOpt < 1 && v.zoom === z && v.zoomOpt === z && v.zoomShow === z, c)
            assert.ok(v.off < 1, `${msg} 地圖中心距目標 ${v.off} px`)
            assert.ok(v.offOpt < 1, `${msg} opt.center 距地圖中心 ${v.offOpt} px`)
            assert.deepEqual([v.zoom, v.zoomOpt, v.zoomShow], [z, z, z], `${msg} 層級`)
            return v
        }
        //opt每次被寫入之值, 只可為所給之目標或到位後之值
        x.checkLog = async (cs, zs) => {
            let log = await x.run((cs) => window.__log.map(([k, v]) => {
                let m = window.map()
                return [k, k === 'zoom' ? v : Math.min(...cs.map((c) => m.project(c).distanceTo(m.project(v))))]
            }), cs)
            assert.deepEqual(log.filter(([k, v]) => k === 'zoom' && !zs.includes(v)), [], 'opt.zoom不得出現中途值')
            assert.deepEqual(log.filter(([k, v]) => k === 'center' && v >= 1.5), [], 'opt.center不得出現中途值(與各目標相距之像素)')
        }
        x.at = (c) => x.run((c) => window.pos(c), c)
        //移至視窗座標: Leaflet之Canvas每32ms只判定一次滑入, 故停後再移1px使其以末次位置判定
        x.move = async (px, py) => {
            await x.page.mouse.move(px + 1, py, { steps: 3 })
            await x.page.waitForTimeout(45)
            await x.page.mouse.move(px, py)
        }
        x.moveTo = async (c, dx = 0, dy = 0) => {
            let [px, py] = await x.at(c)
            await x.move(px + dx, py + dy)
        }
        x.clickAt = async (c, dx = 0, dy = 0) => {
            let [px, py] = await x.at(c)
            await x.page.mouse.click(px + dx, py + dy)
        }
        x.drag = async (dx, dy) => {
            await x.page.mouse.move(500, 300)
            await x.page.mouse.down()
            await x.page.mouse.move(500 + dx, 300 + dy, { steps: 8 })
            await x.page.waitForTimeout(80) //停住才放開, 使無慣性
            await x.page.mouse.up()
        }
        x.noWarn = () => assert.deepEqual(x.warns(), [], '不得警告')
        if (opt) await x.mount(opt)
        return x
    }

    before(async function() {
        this.timeout(LAUNCH_HOOK_TIMEOUT_MS)
        await (await launchBrowser()).close() //首次執行可能須下載瀏覽器
    })

    before(async function() {
        this.timeout(300000)
        files = getFiles(ROOT, process.env.E2E_UMD || await buildUmd(ROOT, FD_TMP))
    })

    after(function() {
        fs.rmSync(FD_TMP, { recursive: true, force: true })
    })

    beforeEach(async function() {
        xs = []
        browser = await launchBrowser()
    })

    afterEach(async function() {
        await browser.close()
        if (this.currentTest.state === 'failed') return
        assert.deepEqual(xs.flatMap((x) => x.leaks), [], '不得有未列於替身之對外請求')
        assert.deepEqual(xs.flatMap((x) => x.errs), [], '不得有未接住之例外')
        assert.deepEqual(xs.flatMap((x) => x.others()), [], '主控台不得有引擎或框架輸出之警告與錯誤')
    })


    describe('地圖移動', function() {

        it('OV1 panTo 之比率: 有限數(可為數字字串、0、負值、大於 1)依比率位移, 其餘視為未給而移至該座標', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            let back = async () => {
                await x.run((c) => {
                    window.vm.opt.center = c
                }, C0)
                await x.arrive(C0, 8, '回到起點')
            }
            for (let key of ['ratioHorizontal', 'ratioVertical']) {
                for (let v of BAD_NUM) {
                    await x.run(([c, k, v]) => window.P().panTo(c, { [k]: v }), [NEAR, key, v])
                    await x.arrive(NEAR, 8, `${key}=${show(v)}`)
                    await back()
                }
            }
            //位移量由視野範圍算出: 水平給r時中心往西移經度範圍之r/2, 垂直給r時往北移緯度範圍之r/2
            for (let [key, v, n] of [['ratioHorizontal', 0.4, 0.4], ['ratioHorizontal', '0.4', 0.4], ['ratioHorizontal', 0, 0], ['ratioHorizontal', -0.4, -0.4], ['ratioHorizontal', 1.5, 1.5], ['ratioVertical', 0.4, 0.4], ['ratioVertical', '0.4', 0.4], ['ratioVertical', -0.4, -0.4]]) {
                let want = await x.run(([c, k, v, n]) => {
                    let b = window.map().getBounds()
                    let w = k === 'ratioHorizontal' ? [c[0], c[1] - (b.getEast() - b.getWest()) * n / 2] : [c[0] + (b.getNorth() - b.getSouth()) * n / 2, c[1]]
                    window.P().panTo(c, { [k]: v })
                    return w
                }, [NEAR, key, v, n])
                await x.arrive(want, 8, `${key}=${show(v)}`)
                if (key === 'ratioHorizontal' && n === 0.4) assert.ok(Math.abs(want[1] - 120.51) < 0.02, `水平 0.4 之經度 ${want[1]}`) //寬900、層級8: 經度範圍4.944
                await back()
            }
        })

        it('OV2 panTo 與 centerTo 之座標: 數字字串有效, funLatLng 所收皆為數字; 無效座標與無效之回傳值拋固定訊息而地圖與 opt 不變, 不印出輸入值', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            let types = await x.run((c) => {
                let r = null
                let funLatLng = (ll, m) => {
                    r = [...ll, m.lngRange, m.latRange, m.lngMin, m.lngMax, m.latMin, m.latMax, m.ratioHorizontal, m.ratioVertical, ...m.latLngNew].map((v) => typeof v)
                    return ['24.5', '121.5'] //回傳值亦可為數字字串
                }
                window.P().panTo(c, { ratioHorizontal: '0.4', ratioVertical: 0.2, funLatLng })
                return r
            }, ['24.5', '121.5'])
            assert.deepEqual([...new Set(types)], ['number'])
            await x.arrive(NEAR, 8, '數字字串')
            let bads = [['0x18', 121], [null, 121], [95, 121], [-90.1, 121], [NaN, 121], [24, Infinity], ['', 121], [true, 121], [24], [], { lat: 24, lng: 121 }, 'abc', null, undefined, 5]
            let call = (kind, v) => x.run(([kind, v]) => {
                try {
                    if (kind === 'panTo') window.P().panTo(v, { ratioHorizontal: 0.4 })
                    if (kind === 'centerTo') window.P().centerTo(v)
                    if (kind === 'funLatLng') window.P().panTo([24, 121], { funLatLng: () => v })
                    return 'no error'
                }
                catch (err) {
                    return err.message
                }
            }, [kind, v])
            let v0 = await x.run(() => [window.vm.opt.center, window.map().getCenter()])
            for (let kind of ['panTo', 'centerTo', 'funLatLng']) {
                for (let v of bads) assert.equal(await call(kind, v), MSG_LATLNG, `${kind} ${show(v)}`)
            }
            assert.deepEqual(await x.run(() => [window.vm.opt.center, window.map().getCenter()]), v0)
            assert.deepEqual(x.logs, [])
            //地圖尚未建立時不動作, 座標無效亦不拋錯
            assert.equal(await x.run(() => {
                let c = window['w-leaflet-vue'].default || window['w-leaflet-vue']
                return String(c.methods.panTo.call({ getMapObject: () => null }, 'abc'))
            }), 'undefined')
        })

        it('OV3 低縮放層級以垂直比率位移而算出之緯度逾 90: 夾至 90 而不拋錯, 寫回後不跳回預設位置', async function() {
            let x = await open(genOpt(base, { zoom: 3 }), { page: { h: 400 } })
            let got = await x.run(() => {
                let r = null
                let funLatLng = (ll, m) => {
                    r = m.latLngNew
                    return m.latLngNew
                }
                window.P().panTo([80, 121.5], { ratioVertical: 0.5, funLatLng })
                return r
            })
            assert.deepEqual(got, [90, 121.5])
            let v = await x.want(() => ({ ...window.view(), opt: window.vm.opt.center }), (v) => v.still && v.offOpt < 1 && v.opt[0] > 80)
            assert.ok(v.opt[0] > 80 && v.opt[0] <= 90, `opt.center 緯度 ${v.opt[0]}`)
            assert.ok(Math.abs(v.opt[1] - 121.5) < 0.2, `opt.center 經度 ${v.opt[1]}`)
        })

        it('OV4 opt.center: 數字字串有效; 無效者(非有限數、緯度逾 90、長度非 2、物件)取預設 [23.5,121.1], 初始與執行期相同', async function() {
            let x = await open(genOpt(base, { zoom: 8, center: ['24', '121'] }))
            await x.arrive([24, 121], 8, '初始給數字字串')
            let bads = [[NaN, 121], [Infinity, 121], [95, 121], [-95, 121], [24, Infinity], ['0x18', 121], [null, 121], [24], [24, 121, 5], [], { lat: 24, lng: 121 }, 'ab', 5, null, undefined]
            for (let v of bads) {
                await x.mount(genOpt(base, { zoom: 8, center: v }))
                let r = await x.run((c) => window.view(c), C0)
                assert.ok(r.off < 1, `初始 ${show(v)} 距預設 ${r.off} px`)
            }
            for (let v of [bads[0], bads[2], bads[6], bads[10]]) {
                await x.run((c) => {
                    window.vm.opt.center = c
                }, NEAR)
                await x.arrive(NEAR, 8, '有效')
                await x.run((c) => {
                    window.vm.opt.center = c
                }, v)
                await x.arrive(C0, 8, `執行期 ${show(v)}`)
            }
        })

        it('OV5 執行期改 opt.center、opt.zoom(近、遠、同時改層級): 皆到位, opt 不出現中途值, 其後拖曳照常寫回', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            for (let [name, c, z] of [['近', NEAR, 8], ['近', [22.6, 120.7], 8], ['遠', FAR, 8], ['近加層級', [35.2, 137.4], 9], ['遠加層級', C0, 8], ['只改層級', C0, 10], ['只改層級逾 4 級', C0, 3]]) {
                await x.run(([c, z]) => {
                    window.watchOpt()
                    window.vm.opt.center = c
                    window.vm.opt.zoom = z
                }, [c, z])
                await x.arrive(c, z, name)
                await x.checkLog([c], [z])
            }
            await x.run(() => {
                window.vm.opt.zoom = 8
            })
            await x.arrive(C0, 8, '拖曳前')
            await x.drag(-120, 60)
            let v = await x.want((c) => window.view(c), (v) => v.still && v.offOpt < 1 && v.off > 100, C0)
            assert.ok(Math.abs(v.off - Math.hypot(120, 60)) < 8, `拖曳後中心移動 ${v.off} px`)
            assert.ok(v.offOpt < 1, '拖曳後寫回 opt.center')
        })

        it('OV6 前一次移動尚未到位又改 center 或 zoom: 平移中、縮放動畫開始前、縮放動畫中, 皆以最後一次之各值為準而到位, opt 不出現中途值', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            //first為第一次之變更, second為第二次之變更; when為第二次之時機
            let A = [24.1, 121.6]
            let B = [22.9, 120.6]
            let cases = [
                ['平移中改 center', { center: A }, 'pan', { center: B }, B, 8],
                ['平移中改 zoom', { center: A }, 'pan', { zoom: 9 }, A, 9],
                ['縮放開始前改 center', { zoom: 9 }, 'tick', { center: B }, B, 9],
                ['縮放開始前改 zoom', { zoom: 9 }, 'tick', { zoom: 7 }, C0, 7],
                ['縮放中改 center', { zoom: 9 }, 'zoom', { center: B }, B, 9],
                ['縮放中改 zoom', { zoom: 9 }, 'zoom', { zoom: 7 }, C0, 7],
                ['縮放中兩者皆改', { center: A, zoom: 9 }, 'zoom', { center: B, zoom: 7 }, B, 7],
            ]
            for (let [name, first, when, second, c, z] of cases) {
                await x.mount(genOpt(base, { zoom: 8, center: C0 }))
                let hit = await x.run(async ([first, when, second]) => {
                    window.watchOpt()
                    let m = window.map()
                    let zoomed = new Promise((resolve) => m.once('zoomanim', () => resolve(true)))
                    Object.assign(window.vm.opt, first)
                    await window.vm.$nextTick()
                    let b = when === 'zoom' ? await zoomed && m._animatingZoom : when === 'pan' ? m._panAnim._inProgress : !m._animatingZoom
                    Object.assign(window.vm.opt, second)
                    return b
                }, [first, when, second])
                assert.ok(hit, `前提: ${name}`)
                await x.arrive(c, z, name)
                await x.checkLog([C0, A, B], [7, 8, 9])
            }
        })

        it('OV7 使用者之操作不被拉回: 拖曳後立即只改 zoom 仍以拖曳後之中心縮放; 程式平移中拖曳則停在拖曳處; 按縮放鈕之同時改 center 兩者皆生效', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            await x.drag(-150, 0)
            let c = await x.run(() => {
                window.vm.opt.zoom = 9 //此時拖曳之結果尚未寫回opt
                let v = window.map().getCenter()
                return [v.lat, v.lng]
            })
            assert.ok(Math.abs(c[1] - C0[1] - 0.824) < 0.05, `拖曳 150 px 之經度差 ${c[1] - C0[1]}`)
            await x.arrive(c, 9, '拖曳後改 zoom')

            await x.mount(genOpt(base, { zoom: 8 }))
            await x.page.mouse.move(500, 300)
            await x.run(() => {
                window.map().options.zoomAnimation = true
                window.vm.opt.center = [25.2, 122.6]
            })
            await x.page.mouse.down()
            await x.page.mouse.move(420, 300, { steps: 6 })
            await x.page.waitForTimeout(80)
            await x.page.mouse.up()
            let v = await x.want(() => window.view(), (v) => v.still && v.offOpt < 1)
            await x.arrive(v.center, 8, '平移中拖曳')

            await x.mount(genOpt(base, { zoom: 8 }))
            await x.run((c) => {
                document.querySelector('.leaflet-control-zoom-in').click()
                window.vm.opt.center = c
            }, NEAR)
            await x.arrive(NEAR, 9, '縮放鈕與改 center')
        })

        it('OV8 平移途中元件尺寸改變: 仍到位', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            await x.run(async (c) => {
                window.vm.opt.center = c
                await window.vm.$nextTick()
                document.querySelector('.box').style.width = '600px'
            }, NEAR)
            await x.want(() => window.map().getSize().x, (v) => v === 600)
            await x.arrive(NEAR, 8, '改寬度')
        })

        it('OV9 未給 opt、opt 為 null: 使用者移動地圖後寫回不拋錯', async function() {
            let x = await open(null, {
                opt: null,
                route: async (r) => {
                    await fulfillJson(r, genStyle())
                    return true
                }
            })
            for (let v of ['未給', null]) {
                if (v === null) {
                    await x.run(() => {
                        window.vm.show = false
                    })
                    await x.run(() => {
                        //以父層綁定null
                        let el = document.createElement('div')
                        document.querySelector('#app').appendChild(el)
                        let C = window['w-leaflet-vue'].default || window['w-leaflet-vue']
                        window.vm2 = new window.Vue({ el, render: (h) => h('div', { style: 'width:900px;height:600px;', attrs: { id: 'nb' } }, [h(C, { ref: 'm', style: 'width:100%;height:100%', props: { opt: null } })]) })
                        window.vm = { $refs: window.vm2.$refs, opt: null }
                    })
                    await x.page.waitForFunction(() => window.map())
                }
                let c0 = await x.run(() => window.map().getCenter())
                await x.drag(-100, 0)
                let r = await x.want(() => window.map().getCenter(), (v) => v.lng > c0.lng)
                assert.ok(r.lng > c0.lng)
                await x.page.waitForTimeout(250) //逾寫回之100毫秒
                assert.deepEqual(x.others(), [], `${v} 寫回`)
            }
        })

    })

    describe('地圖移動: 使用端直接操作地圖、使用者操作與銷毀', function() {

        //等條件成立而不逾時失敗, 供前提之斷言
        let zoomAt = (x, z) => x.want(() => window.map().getZoom(), (v) => v === z)

        it('OV10 使用端改過地圖之層級上限: 超過者停在上限, 其後改 center、zoom 照常到位', async function() {
            for (let animate of [true, false]) {
                let x = await open(genOpt(base, { zoom: 7 }))
                await x.run((b) => {
                    window.map().options.zoomAnimationThreshold = b ? 4 : 0
                    window.map().setMaxZoom(8)
                    window.vm.opt.zoom = 9
                }, animate)
                assert.equal(await zoomAt(x, 8), 8)
                await x.page.waitForTimeout(400)
                await x.run((c) => {
                    window.vm.opt.zoom = 10 //已在上限, 不會移動
                    window.vm.opt.center = c
                }, NEAR)
                await x.arrive(NEAR, 8, `改 center(動畫 ${animate})`)
                await x.run((c) => {
                    window.vm.opt.center = c
                    window.vm.opt.zoom = 6
                }, C0)
                await x.arrive(C0, 6, `改 center 與 zoom(動畫 ${animate})`)
            }
        })

        it('OV11 使用端之飛行被拖曳打斷而停在非整數層級: center 照常寫回, 其後改 center、zoom 照常到位; 飛行途中之新要求亦到位', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            let fly = async () => {
                await x.run(() => window.map().flyTo([25, 122], 10, { duration: 4 }))
                let z = await x.run(() => window.until(() => window.map().getZoom() % 1 && window.map().getZoom()))
                assert.ok(z % 1, `前提: 飛行中之層級 ${z}`)
            }
            await fly()
            await x.drag(-60, 0)
            let v = await x.want(() => window.view(), (v) => v.offOpt < 1)
            assert.ok(v.zoom % 1, `前提: 停在非整數層級 ${v.zoom}`)
            assert.ok(v.offOpt < 1, `opt.center 距地圖中心 ${v.offOpt} px`)
            assert.equal(v.zoomOpt, 8, '非整數層級不寫回 opt.zoom')
            await x.run(() => {
                window.vm.opt.center = [24, 121]
                window.vm.opt.zoom = 9
            })
            await x.arrive([24, 121], 9, '打斷之後')

            await fly()
            await x.run((c) => {
                window.vm.opt.center = c
                window.vm.opt.zoom = 7
            }, C0)
            await x.arrive(C0, 7, '飛行途中')
            await x.page.waitForTimeout(300)
            await x.arrive(C0, 7, '飛行不再繼續')
        })

        it('OV12 按住拖曳途中元件尺寸改變: 不寫回途中之 center, 放開後才寫回; 途中改 center 者於放開後到位', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            let hold = async (w) => {
                await x.page.mouse.move(500, 300)
                await x.page.mouse.down()
                await x.page.mouse.move(400, 300, { steps: 6 })
                assert.equal(await x.run(() => window.map().dragging.moving()), true, '前提: 拖曳中')
                await x.run((w) => {
                    window.watchOpt()
                    document.querySelector('.box').style.width = w
                }, w)
                await x.want(() => `${window.map().getSize().x}px`, (v) => v === w)
                await x.page.waitForTimeout(300) //逾寫回之100毫秒
                assert.deepEqual(await x.run(() => window.__log), [], '按住期間不寫回')
            }
            await hold('700px')
            await x.page.mouse.up()
            let v = await x.want(() => window.view(), (v) => v.still && v.offOpt < 1)
            assert.ok(v.offOpt < 1 && v.center[1] > C0[1] + 0.3, `放開後寫回 ${v.offOpt} px, 經度 ${v.center[1]}`)

            await hold('800px')
            await x.run((c) => {
                window.vm.opt.center = c
            }, NEAR)
            await x.page.waitForTimeout(300)
            assert.ok(await x.run((c) => window.off(c), NEAR) > 20, '按住期間不移動')
            await x.page.mouse.up()
            await x.arrive(NEAR, 8, '放開後')
        })

        it('OV13 目標即為現況者不再移動: 不多發 moveend', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            let n = await x.run(async () => {
                let n = 0
                let m = window.map()
                m.on('moveend', () => n++)
                let zoomed = new Promise((resolve) => m.once('zoomanim', (e) => resolve([e.center.lat, e.center.lng])))
                window.vm.opt.zoom = 9
                let c = await zoomed //縮放後之中心, 因元件尺寸監看時取整至像素而未必恰為opt.center
                window.P().centerTo(c)
                await window.wait(800)
                let r = [n]
                window.P().centerTo(c)
                await window.wait(300)
                return [...r, n, window.map().getZoom()]
            })
            assert.deepEqual(n, [1, 1, 9], '縮放之 1 次; 其後於原處再要求')
        })

        it('OV15 不寫回 opt 者(凍結、模板內之物件字面值)與未宣告 center、zoom 者: 拖曳後其他設定改變或 opt 換成內容相同之新物件, 地圖停在使用者移至之處; 再給其他 center 者到位', async function() {
            let far = (x, msg) => x.want((c) => window.view(c), (v) => v.still && v.off > 100, C0).then((v) => assert.ok(v.still && Math.abs(v.off - 120) < 8, `${msg} 距起點 ${v.off} px`))
            //凍結
            let x = await open()
            let give = (o) => x.run((o) => {
                window.vm.opt = Object.freeze(o)
            }, genOpt(base, { zoom: 8, ...o }))
            await give()
            await x.arrive(C0, 8, '凍結, 起點') //等縮放走完才拖曳
            await x.drag(-120, 0)
            await x.page.waitForTimeout(300) //逾寫回之100毫秒
            await far(x, '凍結, 拖曳後')
            for (let o of [{}, { panelZoom: { show: false } }]) {
                await give(o)
                await x.page.waitForTimeout(300)
                await far(x, '凍結, 換成新物件')
            }
            assert.deepEqual(await x.run(() => [window.vm.opt.center, window.vm.opt.zoom]), [C0, 8], '不改寫')
            await give({ center: FAR })
            assert.ok(await x.want((c) => window.off(c), (v) => v < 1, FAR) < 1, '凍結, 給其他 center')
            x.noWarn()

            //模板內之物件字面值: 改opt.k即使父層重繪而給新物件
            x = await open(null, { opt: null, page: { attrs: `:opt="{ center: opt.c || [23.5, 121.1], zoom: 8, panelZoom: { show: !opt.k }, panelBaseMaps: { baseMaps: [] } }"` } })
            await x.drag(-120, 0)
            await x.page.waitForTimeout(300)
            for (let k of [1, 2]) {
                await x.run((k) => window.vm.$set(window.vm.opt, 'k', k), k)
                await x.page.waitForTimeout(300)
                await far(x, `字面值, 第 ${k} 次重繪`)
            }
            await x.run((c) => window.vm.$set(window.vm.opt, 'c', c), FAR)
            assert.ok(await x.want((c) => window.off(c), (v) => v < 1, FAR) < 1, '字面值, 給其他 center')
            x.noWarn()

            //未宣告: 父層以監看得知
            x = await open(null, { opt: { panelBaseMaps: { baseMaps: base } } })
            await x.run(() => window.watchOpt())
            await x.drag(-120, 0)
            let v = await x.want(() => [window.__log.map((v) => v[0]).sort().join(), window.view().offOpt], (v) => v[0] === 'center,zoom' && v[1] < 1)
            assert.ok(v[0] === 'center,zoom' && v[1] < 1, `未宣告: ${show(v)}`)
            x.noWarn()
        })

        it('OV16 按住拖曳途中父層把 opt 換新而 center 為拖曳前之值(如較晚到達之資料更新): 放開後停在使用者移至之處; 給其他 center 者於放開後到位', async function() {
            let x = await open(genOpt(base, { zoom: 8 }))
            let give = (o) => x.run((o) => {
                window.vm.opt = { ...window.vm.opt, ...JSON.parse(JSON.stringify({ center: window.vm.opt.center })), ...o }
            }, o)
            for (let o of [{ panelZoom: { show: false } }, { center: FAR }]) {
                let c0 = await x.run(() => window.vm.opt.center)
                await x.page.mouse.move(500, 300)
                await x.page.mouse.down()
                await x.page.mouse.move(380, 300, { steps: 6 })
                assert.equal(await x.run(() => window.map().dragging.moving()), true, '前提: 拖曳中')
                await give(o)
                await x.page.waitForTimeout(300)
                assert.ok(await x.run((c) => window.off(c), c0) > 60, '按住期間不移回')
                await x.page.mouse.up()
                if (o.center) {
                    await x.arrive(FAR, 8, '給其他 center')
                    continue
                }
                let v = await x.want((c) => window.view(c), (v) => v.still && v.offOpt < 1 && v.off > 60, c0)
                assert.ok(v.offOpt < 1 && Math.abs(v.off - 120) < 8, `放開後距起點 ${v.off} px, opt.center 距地圖中心 ${v.offOpt} px`)
            }
        })

        it('OV14 於各種動畫與操作途中卸載: 其後沒有未接住之例外', async function() {
            let near = [23.9, 121.5]
            let unmount = (x) => x.run(() => {
                window.vm.show = false
            })
            //各案回傳前已卸載
            let cases = {
                縮放動畫途中: (x) => x.run(async () => {
                    let m = window.map()
                    let zoomed = new Promise((resolve) => m.once('zoomanim', resolve))
                    window.vm.opt.zoom = 9
                    await zoomed
                    await window.wait(20)
                    let b = m._animatingZoom
                    window.vm.show = false
                    return b
                }),
                使用者縮放之動畫途中: (x) => x.run(async () => {
                    let m = window.map()
                    document.querySelector('.leaflet-control-zoom-in').click()
                    await window.until(() => m._animatingZoom)
                    window.vm.show = false
                    return true
                }),
                要求縮放而動畫尚未開始: (x) => x.run(async () => {
                    let m = window.map()
                    window.vm.opt.zoom = 9
                    await window.vm.$nextTick()
                    window.vm.show = false
                    return !m._animatingZoom
                }),
                平移途中: (x) => x.run(async (c) => {
                    let m = window.map()
                    window.vm.opt.center = c
                    await window.vm.$nextTick()
                    await window.wait(60)
                    let b = m._panAnim._inProgress
                    window.vm.show = false
                    return b
                }, near),
                飛行途中: (x) => x.run(async (c) => {
                    window.map().flyTo(c, 9, { duration: 2 })
                    await window.wait(100)
                    window.vm.show = false
                    return true
                }, near),
                按住拖曳途中: async (x) => {
                    await x.page.mouse.move(500, 300)
                    await x.page.mouse.down()
                    await x.page.mouse.move(420, 300, { steps: 5 })
                    let b = await x.run(() => window.map().dragging.moving())
                    await unmount(x)
                    await x.page.mouse.move(380, 300, { steps: 5 })
                    await x.page.mouse.up()
                    return b
                },
                拖曳放開而將慣性滑動: async (x) => {
                    await x.run(() => window.map().once('dragend', () => {
                        window.vm.show = false
                    }))
                    await x.page.mouse.move(500, 300)
                    await x.page.mouse.down()
                    await x.page.mouse.move(300, 300, { steps: 6 })
                    await x.page.mouse.up()
                    return x.run(() => window.vm.show === false)
                },
                滾輪之後: (x) => x.run(() => {
                    let m = window.map()
                    m.getContainer().dispatchEvent(new WheelEvent('wheel', { deltaY: -200, clientX: 400, clientY: 300, bubbles: true, cancelable: true }))
                    let b = m.scrollWheelZoom._timer > 0
                    window.vm.show = false
                    return b
                }),
                視窗改變尺寸之後: (x) => x.run(async () => {
                    let m = window.map()
                    m.invalidateSize({ debounceMoveend: true })
                    document.querySelector('.box').style.width = '700px'
                    m.invalidateSize({ debounceMoveend: true })
                    window.vm.show = false
                    return m._sizeTimer > 0
                }),
                雙指縮放途中: async (x) => {
                    let cdp = await x.ctx.newCDPSession(x.page)
                    let touch = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d ? [{ x: 450 - d, y: 300, id: 0 }, { x: 450 + d, y: 300, id: 1 }] : [] })
                    await touch('touchStart', 60)
                    for (let d of [65, 70, 76]) await touch('touchMove', d)
                    let b = await x.run(() => window.map().touchZoom._moved)
                    //於移動之同一輪內卸載: 地圖已排定下一次重繪之移動
                    await x.run(() => {
                        document.addEventListener('touchmove', () => {
                            window.vm.show = false
                        }, { once: true })
                    })
                    for (let d of [80, 86]) await touch('touchMove', d)
                    await touch('touchEnd')
                    return b
                },
            }
            let bad = {}
            for (let [name, f] of Object.entries(cases)) {
                let x = await open(genOpt(base, { zoom: 8 }), { touch: true })
                assert.equal(await f(x), true, `前提: ${name}`)
                await x.page.waitForTimeout(700) //逾縮放結束之250、尺寸改變之200加寫回之100毫秒
                assert.equal(await x.run(() => document.querySelectorAll('.leaflet-container').length), 0, name)
                if (x.errs.length) bad[name] = x.errs[0]
                await x.ctx.close()
            }
            assert.deepEqual(bad, {})
        })

    })

    describe('資料集合', function() {

        let circle = (points, o = {}) => ({ title: '點', visible: true, points, ...o })
        let square = [[24, 121], [24, 122], [23, 122], [23, 121]]
        let line = [[24, 120], [23, 120.5]]
        let img = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
        let image = (o = {}) => ({ url: img, lngMin: 120.5, lngMax: 121.5, latMin: 23, latMax: 24, ...o })
        let feature = (geometry) => ({ type: 'Feature', properties: {}, geometry })
        let polygonGeo = (o = 0) => ({ type: 'FeatureCollection', features: [feature({ type: 'Polygon', coordinates: [[[120 + o, 23], [120.8 + o, 23], [120.8 + o, 24], [120 + o, 24], [120 + o, 23]]] })] })
        //等值線之點: 5x5格網, 值由左至右遞增
        let grid = () => {
            let ps = []
            for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) ps.push([22.5 + i * 0.5, 120 + j * 0.5, j * 10 + i])
            return ps
        }
        let rows = (x, want, msg) => x.same(() => window.rows(), want, msg)
        let shapes = (x, want, msg) => x.same(() => window.shapes(), { circle: 0, marker: 0, polyline: 0, polygon: 0, image: 0, ...want }, msg)
        let set = (x, f, a) => x.run(f, a)

        it('OD1 點: 座標無效者只略過該點, 其餘照畫且索引與 id 不變, 每組只警告一次; 未給座標者不警告; 事件所得為使用端所給之原值; 其後改為有效即畫出', async function() {
            let bads = [[NaN, 121], { latLng: 'abc' }, { latLng: [null, 121] }, { latLng: [95, 121] }, { latLng: ['0x18', 121] }, { latLng: [24, Infinity] }, { latLng: ['', 121] }, { latLng: { lat: 24, lng: 121 } }, { latLng: [true, 121] }, [24]]
            let nones = [{}, { latLng: null }, { latLng: [] }, null, 'abc', 5]
            let x = await open(genOpt(base, {
                pointSets: [
                    circle([[23, 120], ...bads, ...nones, { title: '末', latLng: ['24', '122'] }]),
                    circle([[22.6, 121.5]], { title: '乙' }),
                    circle(nones, { title: '丙' }),
                ]
            }))
            await x.run(() => {
                window.vm.$set(window.vm.opt, 'pointSetsClick', (m) => {
                    window.__hit = [m.kpoint, m.point.id, m.point.latLng, m.kpointSet]
                })
            })
            await shapes(x, { circle: 3 })
            await rows(x, [['點', true], ['乙', true], ['丙', true]])
            await x.clickAt([24, 122])
            await x.same(() => window.__hit, [17, 'pointSet-0-point-17', ['24', '122'], 0])
            assert.deepEqual(x.warns(), ['[w-leaflet-vue] invalid pointSets[0].points[].latLng: must be an array of a latitude between -90 and 90 and a longitude, 10 of 18 points are skipped'])
            await set(x, () => {
                window.vm.opt.pointSets[0].points[4].latLng = [23.8, 120.4]
            })
            await shapes(x, { circle: 4 })
            assert.equal(await x.run(() => window.on('pointSet-0-point-4')), true)
            assert.equal(x.warns().length, 2, '點數改變者再警告一次')
            await set(x, () => {
                window.vm.opt.pointSets[1].title = '乙2'
            })
            await rows(x, [['點', true], ['乙2', true], ['丙', true]])
            assert.equal(x.warns().length, 2, '無效之情形不變者不再警告')
        })

        it('OD2 折線與多邊形(含 multi 各層): 任一頂點無效只略過該組並警告一次; 數字字串有效; 空陣列與非陣列不畫亦不警告; 其後改為有效即畫出', async function() {
            for (let [type, key] of [['polylineSets', 'polyline'], ['polygonSets', 'polygon']]) {
                let mk = (title, latLngs) => ({ title, visible: true, latLngs })
                let bads = [[[24, 121], [NaN, 121], [23, 122]], [[null, 121], [24, 122], [23, 122]], [[24, 121], [95, 121], [23, 122]], [[24, 121], ['0x18', 121], [23, 122]], [[24, 121], [23, '']], [[24, 121], null], [[24, 121], { lat: 24, lng: 121 }], [square, [[24, 121], [NaN, 122]]], [[square, [[24, 121], [23, null]]]], ['abc'], [[24, 121], []]]
                let nones = [[], [[]], [[], []], undefined, null, 'abc', 5]
                let x = await open(genOpt(base, {
                    [type]: [
                        mk('首', square), mk('字串', square.map((v) => v.map(String))), mk('multi', [square, [], line]),
                        ...bads.map((v, k) => mk(`壞${k}`, v)), ...nones.map((v, k) => mk(`無${k}`, v)), mk('末', line),
                    ]
                }))
                await shapes(x, { [key]: 4 }, type)
                assert.equal((await x.run(() => window.rows())).length, 4 + bads.length + nones.length, '面板列數')
                assert.deepEqual(x.warns(), bads.map((v, k) => `[w-leaflet-vue] invalid ${type}[${k + 3}].latLngs: must be nested arrays of points, each an array of a latitude between -90 and 90 and a longitude, this set is skipped`))
                assert.deepEqual(await x.run((k) => {
                    let v = window.vm.$refs.m[k][1]
                    return [v.latLngs[0], window.layer(v.id)._latlngs.flat(9).map((c) => [c.lat, c.lng])[0]]
                }, type), [['24', '121'], [24, 121]], '使用端之原值不變, 繪製用者為數字')
                await set(x, ([k, v]) => {
                    window.vm.opt[k][3].latLngs = v
                }, [type, square])
                await shapes(x, { [key]: 5 }, `${type} 改為有效`)
                await browser.close()
                browser = await launchBrowser()
            }
        })

        it('OD3 影像: 網址或四至無效者只略過該張而保留面板列, 並警告; 數字字串有效; 其後改為有效即畫出', async function() {
            let bads = [undefined, null, 'abc', {}, image({ url: '' }), image({ url: 5 }), image({ lngMin: NaN }), image({ lngMax: Infinity }), image({ latMin: '0x10' }), image({ latMax: 95 }), image({ latMin: null }), image({ lngMin: undefined })]
            let x = await open(genOpt(base, {
                imageSets: [
                    { title: '首', visible: true, image: image() },
                    ...bads.map((v, k) => ({ title: `壞${k}`, visible: true, image: v })),
                    { title: '字串', visible: true, image: image({ lngMin: '121.6', lngMax: '122', latMin: '22', latMax: '22.5' }) },
                ]
            }))
            await shapes(x, { image: 2 })
            assert.equal((await x.run(() => window.rows())).length, 14)
            assert.deepEqual(x.warns(), bads.map((v, k) => `[w-leaflet-vue] invalid imageSets[${k + 1}].image: must be an object of a url, finite lngMin and lngMax, and latMin and latMax between -90 and 90, this image is skipped`))
            let [w, h] = await x.run(() => {
                let r = document.querySelectorAll('.leaflet-image-layer')[1].getBoundingClientRect()
                return [r.width, r.height]
            })
            assert.ok(Math.abs(w - 0.4 / 360 * 256 * 128) <= 1 && h > 0, `字串四至之影像寬 ${w}`)
            await set(x, (v) => {
                window.vm.opt.imageSets[4].image = v
            }, image({ lngMin: 119, lngMax: 119.5 }))
            await shapes(x, { image: 3 }, '改為有效')
        })

        it('OD4 geojson: 結構或座標無效者只略過該組並警告; 未給、null、{} 不畫亦不警告; 其後改為有效即畫出; 執行期改回 {} 即清除', async function() {
            let P = (coordinates) => ({ type: 'FeatureCollection', features: [feature({ type: 'Point', coordinates })] })
            let bads = [
                { type: 'abc' }, { features: 5 }, { features: [null] }, [], 'abc', 5, { type: 'FeatureCollection' },
                P([NaN, 23]), P([121]), P(null),
                { type: 'LineString', coordinates: [[121, 23], ['a', 24]] },
                { type: 'Polygon', coordinates: [[121, 23], [122, 23]] },
                { type: 'GeometryCollection', geometries: [{ type: 'Point', coordinates: [] }] },
            ]
            let nones = [undefined, null, {}]
            let ok = [polygonGeo(), feature(null), { type: 'FeatureCollection', features: [] }, { type: 'GeometryCollection', geometries: [{ type: 'LineString', coordinates: [['121', '23'], [122, 24]] }] }]
            let x = await open(genOpt(base, { geojsonSets: [...ok, ...bads, ...nones, polygonGeo(1.2)].map((geojson, k) => ({ title: `g${k}`, visible: true, geojson })) }))
            await shapes(x, { polygon: 2, polyline: 1 })
            assert.equal((await x.run(() => window.rows())).length, ok.length + bads.length + nones.length + 1)
            assert.deepEqual(x.warns(), bads.map((v, k) => `[w-leaflet-vue] invalid geojsonSets[${k + ok.length}].geojson: must be a valid GeoJSON object, this set is skipped`))
            await set(x, ([a, b]) => {
                window.vm.opt.geojsonSets[a].geojson = b
                window.vm.opt.geojsonSets[0].geojson = {}
            }, [ok.length, polygonGeo(2.2)])
            await x.same(() => window.shapes().polygon, 2, '一組改為有效, 一組改為空物件')
            await set(x, (b) => {
                window.vm.opt.geojsonSets[0].geojson = b
            }, polygonGeo())
            await x.same(() => window.shapes().polygon, 3)
        })

        it('OD5 等值線: 兩點、單點、全部無效、同值者無色帶與圖例色階而其他圖層照常, 並警告; 未給與空陣列不警告; 夾雜無效點者照算, 共線者不拋錯; 其後改為有效即畫出', async function() {
            let ps = grid()
            let bads = [ps.slice(0, 1), ps.slice(0, 2), [[NaN, 120, 1], ['a', 120, 2], [24, null, 3]], [[23, 120, 5], [24, 120, 5], [24, 121, 5]]]
            let nones = [[], undefined, null, 'abc']
            let line = [[23, 120, 1], [23.5, 120.5, 2], [24, 121, 3]]
            let mk = (points, k) => ({ title: `c${k}`, visible: true, points, lineColor: `rgba(1,2,${k},1)` })
            let x = await open(genOpt(base, { contourSets: [ps, ...bads, ...nones, [...ps, [NaN, 121, 5]], line].map(mk), pointSets: [circle([[23, 120]])] }))
            let nBand = (k) => x.run((c) => window.bands(c).length, `rgba(1,2,${k},1)`)
            await shapes({ same: (f, w, m) => x.same(() => window.shapes().circle, 1, m) }, {}, '其他圖層照常')
            let n = await x.until(() => nBand(0), (v) => v > 1)
            assert.ok(n > 1, `有效者之色帶數 ${n}`)
            assert.equal(await x.until(() => nBand(9), (v) => v === n), n, '夾雜無效點者與未夾雜者相同')
            for (let k = 1; k < 9; k++) assert.equal(await nBand(k), 0, `第 ${k} 組`)
            assert.equal((await x.run(() => window.rows())).length, 12)
            let legends = () => x.run(() => [...document.querySelectorAll('.clsPanel table')].filter((t) => t.closest('div[style*="nowrap"]')).map((t) => t.rows.length))
            assert.deepEqual((await x.until(legends, (v) => v.length === 11 && v[0] === n)).slice(0, 10), [n, ...Array(8).fill(0), n])
            assert.deepEqual(x.warns().sort(), bads.map((v, k) => `[w-leaflet-vue] invalid contourSets[${k + 1}].points: must be points from which contours can be calculated, this set is skipped`))
            await set(x, (v) => {
                window.vm.opt.contourSets[1].points = v
            }, ps)
            assert.equal(await x.until(() => nBand(1), (v) => v === n), n, '改為有效')
        })

        it('OD6 集合之元素不是物件: 視為空物件而保留其列, 其他各組照常; 六型皆不拋錯', async function() {
            let good = {
                imageSets: { title: 'ok', visible: true, image: image() },
                pointSets: circle([[23, 120]], { title: 'ok' }),
                polylineSets: { title: 'ok', visible: true, latLngs: line },
                polygonSets: { title: 'ok', visible: true, latLngs: square },
                geojsonSets: { title: 'ok', visible: true, geojson: polygonGeo(1) },
                contourSets: { title: 'ok', visible: true, points: grid(), lineColor: 'rgba(1,2,3,1)' },
            }
            let opt = genOpt(base)
            for (let k in good) opt[k] = [null, 'abc', 5, good[k]]
            let x = await open(opt)
            await x.same(() => window.shapes().image, 1)
            await x.same(() => [window.shapes().circle, window.shapes().polyline], [1, 1])
            assert.ok(await x.until(() => x.run(() => window.bands('rgba(1,2,3,1)').length), (v) => v > 0) > 0)
            let r = await x.want(() => window.rows(), (v) => v.length === 24)
            let want = Object.keys(good).flatMap((k) => [...Array(3).fill(['', !['imageSets', 'contourSets'].includes(k)]), ['ok', true]])
            assert.deepEqual(r, want, '面板各列與未給 visible 之預設')
            assert.deepEqual(await x.run((ks) => ks.filter((k) => '0' in window.P()[k][1]), Object.keys(good)), [], '字串不得展開為物件之鍵')
            for (let v of ['abc', 5, null, {}]) {
                await x.mount(genOpt(base, { ...Object.fromEntries(Object.keys(good).map((k) => [k, v])), pointSets: [good.pointSets] }))
                await x.same(() => window.shapes().circle, 1, `集合為 ${show(v)}`)
            }
            await x.mount(genOpt(base, { pointSets: [circle('abc', { title: '甲' }), circle(null, { title: '乙' }), good.pointSets] }))
            await shapes(x, { circle: 1 }, 'points 非陣列')
        })

        it('OS1 未給 visible(含 null、非布林): 點、折線、多邊形、geojson 顯示, 影像、等值線不顯示; 勾選與實際一致', async function() {
            let mk = (visible) => genOpt(base, {
                imageSets: [{ title: 'i', image: image(), visible }],
                pointSets: [circle([[23, 120]], { title: 'p', visible })],
                polylineSets: [{ title: 'l', latLngs: line, visible }],
                polygonSets: [{ title: 'g', latLngs: square, visible }],
                geojsonSets: [{ title: 'j', geojson: polygonGeo(1), visible }],
                contourSets: [{ title: 'c', points: grid(), lineColor: 'rgba(1,2,3,1)', visible }],
            })
            let x = await open(mk(undefined))
            for (let v of [undefined, null, 'true', 1]) {
                if (v !== undefined) await x.mount(mk(v))
                await x.same(() => window.rows(), [['i', false], ['p', true], ['l', true], ['g', true], ['j', true], ['c', false]], `visible=${show(v)}`)
                await x.same(() => {
                    let s = window.shapes()
                    return [s.image, s.circle, s.polyline, s.polygon, window.bands('rgba(1,2,3,1)').length]
                }, [0, 1, 1, 2, 0], `visible=${show(v)}`)
            }
        })

        it('OS2 執行期只改 visible、換成內容相同之另一份陣列: 六型之圖層與勾選隨之改變而圖層不重建', async function() {
            let types = { imageSets: 'i', pointSets: 'p', polylineSets: 'l', polygonSets: 'g', geojsonSets: 'j', contourSets: 'c' }
            let opt = genOpt(base, {
                imageSets: [{ title: 'i', image: image(), visible: true }],
                pointSets: [circle([[23, 120]], { title: 'p' })],
                polylineSets: [{ title: 'l', latLngs: line, visible: true }],
                polygonSets: [{ title: 'g', latLngs: square, visible: true, lineColor: 'rgba(9,9,9,1)' }],
                geojsonSets: [{ title: 'j', geojson: polygonGeo(1), visible: true, lineColor: 'rgba(8,8,8,1)' }],
                contourSets: [{ title: 'c', points: grid(), lineColor: 'rgba(1,2,3,1)', visible: true }],
            })
            let x = await open(opt)
            let state = () => x.run(() => {
                let s = window.shapes()
                return { i: s.image > 0, p: s.circle > 0, l: s.polyline > 0, g: window.bands('rgba(9,9,9,1)').length > 0, j: window.bands('rgba(8,8,8,1)').length > 0, c: window.bands('rgba(1,2,3,1)').length > 0 }
            })
            let want = { i: true, p: true, l: true, g: true, j: true, c: true }
            let check = async (msg) => {
                assert.deepEqual(await x.until(state, (v) => JSON.stringify(v) === JSON.stringify(want)), want, msg)
                await x.same(() => Object.fromEntries(window.rows()), want, `${msg} 勾選`)
            }
            await check('初始')
            //圖層物件之識別, 供驗不重建
            await x.run(() => {
                Object.values(window.map()._layers).forEach((l) => {
                    l.__old = true
                })
            })
            for (let [type, k] of Object.entries(types)) {
                for (let b of [false, true]) {
                    await x.run(([type, b]) => {
                        window.vm.opt[type][0].visible = b
                    }, [type, b])
                    want[k] = b
                    await check(`${type} visible=${b}`)
                }
                for (let b of [false, true]) {
                    await x.run(([type, b]) => {
                        window.vm.opt[type] = JSON.parse(JSON.stringify(window.vm.opt[type])).map((v) => ({ ...v, visible: b }))
                    }, [type, b])
                    want[k] = b
                    await check(`${type} 換新陣列 visible=${b}`)
                }
            }
            assert.deepEqual(await x.run(() => Object.values(window.map()._layers).filter((l) => !l.__old).length), 0, '圖層不重建')
            //使用者於面板隱藏後, 再給一次true即顯示
            await x.pick('p')
            want.p = false
            await check('面板隱藏')
            await x.run(() => {
                window.vm.opt.pointSets = [{ ...window.vm.opt.pointSets[0], visible: true }]
            })
            want.p = true
            await check('再次指定 true')
        })

        it('OS3 modifyItemsVisible 與面板之寫回: 未宣告 visible 者父層亦得知, 回傳非布林者該項不變更並只警告一次, 圖層、勾選、opt 三者一致; opt 該筆不是物件者只更新內部', async function() {
            let x = await open(genOpt(base, {
                pointSets: [{ title: 'p', points: [[23, 120]] }, null],
                contourSets: [{ title: 'c', points: grid(), lineColor: 'rgba(1,2,3,1)' }],
            }))
            await x.same(() => window.rows(), [['p', true], ['', true], ['c', false]])
            await x.run(() => {
                window.__log = []
                window.vm.$watch('opt.pointSets', (v) => window.__log.push(v[0].visible), { deep: true })
            })
            let state = () => x.run(() => ({
                rows: window.rows().map((v) => v[1]),
                opt: [window.vm.opt.pointSets[0].visible, window.vm.opt.pointSets[1], window.vm.opt.contourSets[0].visible],
                drawn: [window.shapes().circle > 0, window.bands('rgba(1,2,3,1)').length > 0],
                inner: window.P().pointSets[1].visible,
            }))
            for (let [v, b] of [[true, true], [0, true], [undefined, true], [false, false], [1, false], ['a', false], [true, true]]) {
                await x.run((v) => window.P().modifyItemsVisible(() => v), v)
                let want = { rows: [b, b, b], opt: [b, null, b], drawn: [b, b], inner: b }
                assert.deepEqual(await x.until(state, (r) => JSON.stringify(r) === JSON.stringify(want)), want, `回傳 ${show(v)}`)
            }
            assert.deepEqual(await x.run(() => window.__log), [true, false, true], '父層得知每次改變, 含原未宣告者')
            assert.deepEqual(x.warns(), ['[w-leaflet-vue] invalid return value of the function given to modifyItemsVisible: must be a boolean, the item is not changed'])
            await x.pick('p')
            await x.page.locator('.clsPanel input[type=checkbox]').nth(1).click()
            let want = { rows: [false, false, true], opt: [false, null, true], drawn: [false, true], inner: false }
            assert.deepEqual(await x.until(state, (r) => JSON.stringify(r) === JSON.stringify(want)), want, '面板點選')
            assert.deepEqual(await x.run(() => {
                try {
                    window.P().modifyItemsVisible('abc')
                    return ''
                }
                catch (err) {
                    return err.message
                }
            }), 'fun is not a function')
        })

        it('OS4 同一輪內(或延遲重建期間)換掉、刪減、就地改資料後立即 modifyItemsVisible 或點面板: 以新資料為準, 不把舊資料之顯隱套到新資料', async function() {
            let mk = (names, visible) => names.map((title) => circle([[23, 120]], { title, visible }))
            let x = await open(genOpt(base, { pointSets: mk(['甲', '乙'], true) }))
            let reset = async () => {
                await x.run((v) => {
                    window.vm.opt.pointSets = v
                }, mk(['甲', '乙'], true))
                await rows(x, [['甲', true], ['乙', true]], '重設')
                await shapes(x, { circle: 2 }, '重設')
            }
            let done = async (want, msg) => {
                await rows(x, want, msg)
                await x.same(() => window.vm.opt.pointSets.map((v) => [v.title, v.visible]), want, `${msg} opt`)
                await shapes(x, { circle: want.filter((v) => v[1]).length }, `${msg} 圖層`)
            }
            //modifyItemsVisible: 回呼收到者為新資料
            await reset()
            let seen = await x.run((v) => {
                window.vm.opt.pointSets = v
                let r = []
                window.P().modifyItemsVisible((item, k) => {
                    r.push([item.name, item.visible, k])
                    return item.name === '丙'
                })
                return r
            }, mk(['丙', '丁', '戊'], false))
            assert.deepEqual(seen, [['丙', false, 0], ['丁', false, 1], ['戊', false, 2]])
            await done([['丙', true], ['丁', false], ['戊', false]], '換掉後 modifyItemsVisible')
            //點面板: 換掉資料之同一輪內點第1列, 只切換新資料之該組
            let click = (v, ind) => x.run(([v, ind]) => {
                window.vm.opt.pointSets = v
                document.querySelectorAll('.clsPanel input[type=checkbox]')[ind].click()
            }, [v, ind])
            await reset()
            await click(mk(['丙', '丁'], false), 0)
            await done([['丙', true], ['丁', false]], '換掉後點第 1 列')
            await reset()
            await click(mk(['丙'], false), 1)
            await done([['丙', false]], '新資料已無該列')
            //切換後與畫面原狀相同者, 勾選框亦須正確
            await reset()
            await click(mk(['丙', '丁'], true).map((v) => ({ ...v, visible: false })), 0)
            assert.deepEqual(await x.run(() => window.rows()), [['丙', true], ['丁', false]])
            //監看已執行而尚在延遲重建期間
            await reset()
            await x.run(async (v) => {
                window.vm.opt.pointSets = v
                await window.vm.$nextTick()
                await window.vm.$nextTick()
                document.querySelectorAll('.clsPanel input[type=checkbox]')[1].click()
            }, mk(['丙', '丁'], false))
            await done([['丙', false], ['丁', true]], '延遲重建期間點選')
            //就地改名與顯隱
            await reset()
            seen = await x.run(() => {
                Object.assign(window.vm.opt.pointSets[1], { title: '乙2', visible: false })
                let r = []
                window.P().modifyItemsVisible((item) => {
                    r.push([item.name, item.visible])
                    return !item.visible
                })
                return r
            })
            assert.deepEqual(seen, [['甲', true], ['乙2', false]])
            await done([['甲', false], ['乙2', true]], '就地改')
        })

        it('OS5 顯隱操作不走訪點資料: 讀取各組之鍵而不讀取 points 之元素', async function() {
            let x = await open(genOpt(base, { pointSets: [circle([[23, 120], [23, 121]], { title: '甲' })] }))
            await rows(x, [['甲', true]])
            await shapes(x, { circle: 2 })
            let n = await x.run(() => {
                let n = 0
                let ps = window.vm.opt.pointSets[0].points
                Object.defineProperty(ps, 0, {
                    configurable: true,
                    enumerable: true,
                    get: () => {
                        n++
                        return [23, 120]
                    }
                })
                window.P().modifyItemsVisible(() => false)
                document.querySelector('.clsPanel input[type=checkbox]').click()
                return n
            })
            assert.equal(n, 0)
        })

        it('OS6 五型之點擊函數於點擊當下讀取: 執行期更換、後補、移除皆即時生效; 交給函數之物件不含 funSetsClick', async function() {
            let sets = {
                pointSets: [circle([[23.5, 121.1]], { size: 20 })],
                polylineSets: [{ title: 'l', visible: true, latLngs: [[25, 119], [25, 123]], lineWidth: 9 }],
                polygonSets: [{ title: 'g', visible: true, latLngs: [[22, 119], [22, 120], [21, 120], [21, 119]] }],
                geojsonSets: [{ title: 'j', visible: true, geojson: { type: 'Polygon', coordinates: [[[122, 21], [123, 21], [123, 22], [122, 22], [122, 21]]] } }],
                contourSets: [{ title: 'c', visible: true, points: [[23, 118, 0], [24, 118, 10], [24, 119, 20], [23, 119, 30]] }],
            }
            let x = await open()
            let ats = { pointSets: [23.5, 121.1], polylineSets: [25, 121], polygonSets: [21.5, 119.5], geojsonSets: [21.5, 122.5], contourSets: [23.5, 118.5] }
            await x.mount(genOpt(base, sets))
            await x.want(() => window.shapes(), (v) => v.circle === 1 && v.polyline === 1 && v.polygon > 2)
            for (let [type, c] of Object.entries(ats)) {
                let click = async (name, want) => {
                    await x.run(([type, name]) => {
                        window.__hit = []
                        window.vm.$set(window.vm.opt, `${type}Click`, name && ((m) => {
                            let k = type.slice(0, -1)
                            window.__hit.push([name, m[k].title, 'funSetsClick' in m[k] || 'funSetsClick' in (m.point || {})])
                        }))
                    }, [type, name])
                    await x.clickAt(c)
                    if (want.length) return x.same(() => window.__hit, want, `${type} ${name}`)
                    await x.page.waitForTimeout(150)
                    assert.deepEqual(await x.run(() => window.__hit), want, `${type} ${name}`)
                }
                let title = sets[type][0].title
                await click('A', [['A', title, false]]) //後補
                await click('B', [['B', title, false]]) //更換
                await click(null, []) //移除, 同一位置先前確曾觸發
            }
        })

        it('OS7 滑鼠移入折線、多邊形、geojson: 採用滑入鍵, 移入中移動不變回, 移出後還原; 移入中改樣式者移出後為新樣式; 未給滑入鍵者不變色', async function() {
            let hover = { lineColorHover: 'rgba(255,0,0,1)', lineWidthHover: 7, fillColorHover: 'rgba(0,255,0,1)' }
            let mk = (o) => genOpt(base, {
                panelLabels: {}, //顯示座標, 滑鼠移動時元件才會重繪
                polylineSets: [{ title: 'l', visible: true, latLngs: [[25, 119], [25, 123]], lineWidth: 9, ...o }],
                polygonSets: [{ title: 'g', visible: true, latLngs: [[22, 119], [22, 120], [21, 120], [21, 119]], ...o }],
                geojsonSets: [{ title: 'j', visible: true, geojson: { type: 'Polygon', coordinates: [[[122, 21], [123, 21], [123, 22], [122, 22], [122, 21]]] }, ...o }],
            })
            let x = await open(mk(hover))
            let ats = { polylineSets: [25, 121], polygonSets: [21.5, 119.5], geojsonSets: [21.5, 122.5] }
            let style = (type) => {
                let m = window.map()
                let l = type === 'geojsonSets' ? Object.values(m._layers).filter((v) => v.resetStyle).flatMap((v) => v.getLayers())[0] : window.layer(`${type.slice(0, -1)}-0`)
                return l && [l.options.color, l.options.weight, type === 'polylineSets' ? null : l.options.fillColor]
            }
            let N = 'rgba(0,150,255,1)'
            let F = 'rgba(0,150,255,0.25)'
            for (let [type, c] of Object.entries(ats)) {
                let line = type === 'polylineSets'
                let normal = [N, line ? 9 : 3, line ? null : F]
                let hot = ['rgba(255,0,0,1)', 7, line ? null : 'rgba(0,255,0,1)']
                await x.move(600, 580)
                await x.same(style, normal, `${type} 移入前`, type)
                await x.moveTo(c)
                await x.same(style, hot, `${type} 移入`, type)
                for (let i = 1; i <= 5; i++) { //移入中移動, 座標顯示隨之更新而使元件重繪
                    await x.moveTo(c, i * 3, line ? 0 : i)
                    await x.run(() => window.vm.$nextTick())
                    assert.deepEqual(await x.run(style, type), hot, `${type} 移入中移動`)
                }
                await x.run((type) => {
                    window.vm.$set(window.vm.opt[type][0], 'lineColor', 'rgba(5,5,5,1)')
                }, type)
                await x.want((type) => window.P()[type][0].lineColor, (v) => v === 'rgba(5,5,5,1)', type)
                await x.move(600, 580)
                await x.same(style, ['rgba(5,5,5,1)', normal[1], normal[2]], `${type} 移出後為新樣式`, type)
                await x.moveTo(c)
                await x.same(style, hot, `${type} 再次移入`, type)
                await x.move(600, 580)
            }
            await x.mount(mk({}))
            await x.want(() => window.shapes(), (v) => v.polyline === 1 && v.polygon === 2)
            for (let [type, c] of Object.entries(ats)) {
                let normal = await x.run(style, type)
                await x.move(600, 580)
                await x.moveTo(c)
                await x.page.waitForTimeout(100)
                assert.deepEqual(await x.run(style, type), normal, `${type} 未給滑入鍵`)
            }
        })

        //D2 疊放次序: 各組以框線顏色辨識
        let mix = () => {
            let box = (lat, lng) => [[lat + 0.5, lng], [lat + 0.5, lng + 1], [lat - 0.5, lng + 1], [lat - 0.5, lng]]
            return {
                contourSets: [{ title: 'c', visible: true, points: grid(), lineColor: 'rgb(1,0,0)', lineColorHover: 'rgb(1,0,0)' }],
                geojsonSets: [0, 1].map((k) => ({ title: `j${k}`, visible: true, geojson: polygonGeo(k), lineColor: `rgb(2,${k},0)` })),
                polygonSets: [0, 1].map((k) => ({ title: `g${k}`, visible: true, latLngs: box(23.5, 120.2 + k), lineColor: `rgb(3,${k},0)` })),
                polylineSets: [0, 1].map((k) => ({ title: `l${k}`, visible: true, latLngs: [[23.4 + k * 0.2, 119], [23.4 + k * 0.2, 123]], lineWidth: 5, lineColor: `rgb(4,${k},0)` })),
                pointSets: [0, 1].map((k) => circle([[23.5, 120.5 + k], [23.5, 121 + k]], { title: `p${k}`, size: 24, lineColor: `rgb(5,${k},0)` })),
            }
        }
        //由下而上之各圖形, 相鄰而同組者併為一個
        let stack = () => {
            let cs = []
            let renderer = Object.values(window.map()._layers).find((l) => l._radius !== undefined)._renderer
            for (let o = renderer._drawFirst; o; o = o.next) cs.push(o.layer.options.color)
            return cs.filter((c, k) => c !== cs[k - 1])
        }

        it('OL1 滑鼠於地圖上移動: 座標面板隨之更新, 而元件與各點皆不重繪(點多時每次重繪皆須走訪全部之點)', async function() {
            let x = await open(genOpt(base, { panelLabels: { title: '', useItems: ['lng', 'lat', 'zoom', 'lng'] }, pointSets: [circle([[23.5, 120.5], [23.5, 121]])] }))
            await x.want(() => window.shapes(), (v) => v.circle === 2)
            let cells = () => [...document.querySelectorAll('.clsPanel tr')].map((e) => e.cells[2].textContent.trim())
            await x.run(() => {
                window.__n = 0
                let P = window.P()
                let render = P._render
                P._render = (...a) => {
                    window.__n++
                    return render.apply(P, a)
                }
            })
            let olds = []
            for (let [px, py] of [[500, 300], [620, 340], [700, 250]]) {
                await x.move(px, py)
                let want = await x.run(([px, py]) => {
                    let r = window.map().getContainer().getBoundingClientRect()
                    let ll = window.map().containerPointToLatLng([px - r.left, py - r.top])
                    return [ll.lng, ll.lat].map((v) => v.toFixed(7))
                }, [px, py])
                await x.same(cells, [want[0], want[1], '7', want[0]], `${px},${py}`)
                olds.push(want[0])
            }
            assert.equal(new Set(olds).size, 3)
            assert.equal(await x.run(() => window.__n), 0, '元件重繪次數')
            await x.run(() => { //對照: 計次有效
                window.vm.opt.panelLabels.title = 'T'
            })
            await x.want(() => window.__n, (v) => v > 0)
            assert.ok(await x.run(() => window.__n) > 0)
        })

        it('OZ1 圓點與折線、多邊形、geojson、等值線並存: 各型皆收到移入與點擊, 重疊處由最上之圓點接收; 只有一個畫布', async function() {
            let x = await open(genOpt(base, mix()))
            await x.want(() => window.shapes(), (v) => v.circle === 4 && v.polyline === 2 && v.polygon > 6)
            assert.equal(await x.run(() => document.querySelectorAll('.leaflet-map-pane canvas').length), 1)
            await x.run(() => {
                window.__hit = []
                for (let type of ['contourSets', 'geojsonSets', 'polygonSets', 'polylineSets', 'pointSets']) window.vm.$set(window.vm.opt, `${type}Click`, (m) => window.__hit.push(m[type.slice(0, -1)].title))
                window.__over = []
                Object.values(window.map()._layers).filter((l) => l._latlngs || l._radius !== undefined).forEach((l) => l.on('mouseover', () => window.__over.push(l.options.color)))
            })
            let ats = [['c', [22.7, 121.5], 'rgb(1,0,0)'], ['j0', [23.05 - 0.02, 120.1], 'rgb(2,0,0)'], ['g0', [23.8, 120.7], 'rgb(3,0,0)'], ['l0', [23.4, 119.5], 'rgb(4,0,0)'], ['p0', [23.5, 121], 'rgb(5,0,0)'], ['p1', [23.5, 121.5], 'rgb(5,1,0)']]
            for (let [title, c, color] of ats) {
                await x.move(600, 580)
                await x.run(() => {
                    window.__hit = []
                    window.__over = []
                })
                await x.moveTo(c)
                await x.same(() => window.__over.slice(-1), [color], `${title} 移入`)
                await x.clickAt(c)
                await x.same(() => window.__hit, [title], `${title} 點擊`)
            }
        })

        it('OZ2 執行期切換顯隱、改資料、增加集合: 由下而上恆為等值線、geojson、多邊形、折線、圓點, 同型依清單之次序', async function() {
            let x = await open(genOpt(base, mix()))
            let want = ['rgb(1,0,0)', 'rgb(2,0,0)', 'rgb(2,1,0)', 'rgb(3,0,0)', 'rgb(3,1,0)', 'rgb(4,0,0)', 'rgb(4,1,0)', 'rgb(5,0,0)', 'rgb(5,1,0)']
            await x.want(() => window.shapes(), (v) => v.circle === 4 && v.polyline === 2 && v.polygon > 6)
            await x.same(stack, want, '初始')
            for (let type of ['polygonSets', 'contourSets', 'pointSets', 'geojsonSets', 'polylineSets']) {
                let color = want.find((c) => c.startsWith(`rgb(${{ contourSets: 1, geojsonSets: 2, polygonSets: 3, polylineSets: 4, pointSets: 5 }[type]},0`))
                await x.run((type) => {
                    window.vm.opt[type][0].visible = false
                }, type)
                await x.same(stack, want.filter((c) => c !== color), `${type} 隱藏`)
                await x.run((type) => {
                    window.vm.opt[type][0].visible = true
                }, type)
                await x.same(stack, want, `${type} 再顯示`)
            }
            await x.run((geo) => {
                let o = window.vm.opt
                o.geojsonSets[0].geojson = geo
                o.contourSets[0].thresholds = [0, 5, 10, 20, 30, 40, 50]
                o.polygonSets.push({ title: 'g2', visible: true, latLngs: [[22, 119], [22, 120], [21, 120], [21, 119]], lineColor: 'rgb(3,2,0)' })
                o.pointSets[0].points.push([22, 120])
            }, polygonGeo(0.3))
            await x.same(stack, want.toSpliced(5, 0, 'rgb(3,2,0)'), '改資料並增加集合')
            //重疊處仍由圓點接收
            await x.run(() => {
                window.__hit = []
                for (let type of ['polygonSets', 'pointSets']) window.vm.$set(window.vm.opt, `${type}Click`, (m) => window.__hit.push(m[type.slice(0, -1)].title))
            })
            await x.clickAt([23.5, 120.5])
            await x.same(() => window.__hit, ['p0'], '重疊處')
        })

        it('OZ3 圖標型之點恆在圓點之上: 於地圖上緣重疊者亦然, 點擊由圖標接收', async function() {
            let x = await open(genOpt(base, { pointSets: [circle([], { title: 'i', type: 'icon' }), circle([], { title: 'o', type: 'circle', size: 60 })] }))
            let c = await x.run(() => {
                let ll = window.map().containerPointToLatLng([500, 60])
                return [ll.lat, ll.lng]
            })
            await x.run((c) => {
                window.__hit = []
                window.vm.$set(window.vm.opt, 'pointSetsClick', (m) => window.__hit.push(m.pointSet.title))
                window.vm.opt.pointSets.forEach((v) => {
                    v.points = [c]
                })
            }, c)
            await x.want(() => window.shapes(), (v) => v.circle === 1 && v.marker === 1)
            await x.clickAt(c, 0, -8) //圖標之尖端在該座標, 圖形在其上方
            await x.same(() => window.__hit, ['i'], '圖標處')
            await x.clickAt(c, 0, 20)
            await x.same(() => window.__hit, ['i', 'o'], '圖標以外之圓點處')
        })

        it('OZ4 影像重疊者依清單之次序, 切換顯隱後不變; 只顯示影像者不重排圖形(使用端自行置頂之圖形維持在上)', async function() {
            let urls = ['ff0000', '0000ff'].map((c) => `data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%221%22 height=%221%22%3E%3Crect width=%221%22 height=%221%22 fill=%22%23${c}%22/%3E%3C/svg%3E`)
            let x = await open(genOpt(base, { ...mix(), imageSets: urls.map((url, k) => ({ title: `i${k}`, visible: true, image: image({ url }) })) }))
            let order = () => [...document.querySelectorAll('.leaflet-overlay-pane img')].map((e) => e.getAttribute('src'))
            await x.same(order, urls, '初始')
            await x.want(() => window.shapes(), (v) => v.circle === 4 && v.polygon > 6)
            await x.run(async () => {
                let C = Object.values(window.map()._layers).find((l) => l._radius !== undefined).constructor //與元件同一份 Leaflet: 頁面另載者各自編號而會相撞
                let foreign = new C([23.5, 120.5], { radius: 9, color: 'rgb(9,9,9)' }).addTo(window.map())
                await window.vm.$nextTick()
                await window.vm.$nextTick()
                foreign.bringToFront()
            })
            let top = () => {
                let renderer = Object.values(window.map()._layers).find((l) => l._radius !== undefined)._renderer
                return renderer._drawLast.layer.options.color
            }
            for (let k of [0, 1]) {
                await x.run((k) => {
                    window.vm.opt.imageSets[k].visible = false
                }, k)
                await x.same(order, [urls[1 - k]], `隱藏 ${k}`)
                await x.run((k) => {
                    window.vm.opt.imageSets[k].visible = true
                }, k)
                await x.same(order, urls, `再顯示 ${k}`)
            }
            assert.equal(await x.run(top), 'rgb(9,9,9)')
            //影像恆在圖形之下: 兩者同在overlayPane, 畫布之z-index由leaflet.css給予而大於影像, 不因影像較晚加入而改變
            let zs = await x.run(() => ['canvas', 'img'].map((s) => [...document.querySelectorAll(`.leaflet-overlay-pane ${s}`)].map((e) => Number(getComputedStyle(e).zIndex) || 0)))
            assert.deepEqual([zs[0].length, zs[1].length], [1, 2])
            assert.ok(zs[0][0] > Math.max(...zs[1]), `畫布${zs[0]} 影像${zs[1]}`)
        })

        it('OZ5 同一組之點依清單之次序, 後者在上: 執行期才變為有效、由圖標改為圓點者亦然', async function() {
            let at = [23.5, 121]
            let pt = (k, o) => ({ latLng: at, lineColor: `rgb(5,${k},0)`, ...o })
            let x = await open(genOpt(base, { pointSets: [circle([pt(0, { latLng: null }), pt(1, { type: 'icon' }), pt(2)], { size: 24 })] }))
            await x.want(() => window.shapes(), (v) => v.circle === 1 && v.marker === 1)
            await x.run((at) => {
                window.vm.opt.pointSets[0].points[0].latLng = at
            }, at)
            await x.same(stack, ['rgb(5,0,0)', 'rgb(5,2,0)'], '變為有效')
            await x.run(() => {
                window.vm.opt.pointSets[0].points[1].type = 'circle'
            })
            await x.same(stack, ['rgb(5,0,0)', 'rgb(5,1,0)', 'rgb(5,2,0)'], '改為圓點')
        })

        it('OZ6 顯示圖形後立即平移並移除元件: 已排定之重繪不拋錯', async function() {
            let x = await open(genOpt(base, { polygonSets: [{ title: 'g', visible: false, latLngs: square }], pointSets: [circle([[23.5, 121]])] }))
            await x.want(() => window.shapes(), (v) => v.circle === 1)
            let r = await x.run(async () => {
                let errs = []
                window.addEventListener('error', (ev) => errs.push(ev.message))
                let frame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
                await frame()
                let m = window.map()
                window.P().modifyItemsVisible(() => true)
                await window.vm.$nextTick()
                await window.vm.$nextTick()
                let renderer = Object.values(m._layers).find((l) => l._radius !== undefined)._renderer
                let waiting = Boolean(renderer._redrawRequest)
                m.panBy([16, 0], { animate: false })
                window.vm.show = false
                await window.vm.$nextTick()
                await frame()
                return [waiting, errs]
            })
            assert.deepEqual(r, [true, []])
        })

        it('OS8 同一設定於初始給與、由空白改成、由他種設定改成, 圖形、樣式、面板列與警告皆相同', async function() {
            let icon = { type: 'icon', iconSrc: 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2230%22 height=%2260%22/%3E', iconSize: ['30', 60], iconAnchor: [15, 60] }
            let one = {
                imageSets: [{ title: 'i', visible: true, image: image() }, { title: 'i2', visible: true, image: image({ latMin: NaN }) }],
                pointSets: [circle([[23, 120], [NaN, 120], { latLng: ['23.2', '120.2'], size: 20, lineColor: 'rgba(1,1,1,1)' }], { size: '6' }), circle([[22, 119], { latLng: [22, 120], type: 'circle' }], icon), null],
                polylineSets: [{ title: 'l', latLngs: line, lineWidth: '5' }, { title: 'l2', latLngs: [[null, 1], [2, 3]] }],
                polygonSets: [{ title: 'g', latLngs: square, order: '1' }, { title: 'g2', visible: false, latLngs: square }],
                geojsonSets: [{ title: 'j', geojson: polygonGeo(1), fillColor: 'rgba(9,9,9,0.5)' }, { title: 'j2', geojson: { type: 'x' } }],
                contourSets: [{ title: 'c', visible: true, points: grid(), lineWidth: 2, legendNumDig: 1 }, { title: 'c2', visible: true, points: [[1, 2, 3]] }],
            }
            let two = {
                imageSets: [{ title: 'z', visible: true, image: image({ url: '' }) }],
                pointSets: [circle([[24, 121]], icon), circle([[21, 121], [21, 122]])],
                polylineSets: [{ title: 'z', latLngs: 'abc' }, { title: 'z2', latLngs: line, visible: false }, { title: 'z3', latLngs: line }],
                polygonSets: [{ title: 'z', latLngs: [square, square], lineWidth: 9 }],
                geojsonSets: [],
                contourSets: [{ title: 'z', points: grid() }],
            }
            let state = () => ({
                rows: window.rows(),
                legends: [...document.querySelectorAll('.clsPanel table')].map((t) => t.textContent.replace(/\s+/g, '')),
                layers: Object.values(window.map()._layers).filter((l) => l._latlng || l._latlngs || l._image).map((l) => {
                    let o = l.options
                    let p = l._latlng ? [l._latlng.lat, l._latlng.lng, l._radius] : l._latlngs ? l._latlngs.flat(9).map((v) => [v.lat, v.lng]) : [l._bounds.toBBoxString()]
                    return JSON.stringify([p, o.color, o.weight, o.fillColor, o.fillOpacity, o.icon && [o.icon.options.iconUrl, o.icon.options.iconSize, o.icon.options.popupAnchor]])
                }).sort(),
            })
            let x = await open()
            await x.mount(genOpt(base, one))
            let want = await x.want(state, (v) => v.layers.length > 12 && v.legends.join('').length > 20 && v.rows.length === 13)
            assert.equal(want.rows.length, 13)
            let warns = x.warns().sort()
            assert.equal(warns.length, 5, '影像、點、折線、geojson、等值線各一則')
            for (let [name, from] of [['由空白', {}], ['由他種設定', two]]) {
                await x.mount(genOpt(base, from))
                await x.want(() => window.rows().length, (n) => n === (from === two ? 8 : 0))
                x.msgs.length = 0
                await x.run((v) => {
                    window.vm.opt = v
                }, genOpt(base, one))
                await x.same(state, want, name)
                assert.deepEqual(x.warns().sort(), warns, `${name}之警告`)
            }
        })

        it('OS9 父層每 50 毫秒重繪一次而每次皆給新物件: 初始之圖層、其後只改一次之 visible、名稱與座標皆於一秒內生效; 內容相同者不重建圖層', async function() {
            let x = await open()
            await x.run(async (opt) => {
                window.vm.show = false
                await window.vm.$nextTick()
                let C = window['w-leaflet-vue'].default || window['w-leaflet-vue']
                let el = document.createElement('div')
                document.querySelector('#app').appendChild(el)
                window.vm = new window.Vue({
                    el,
                    data: { tick: 0, title: '甲', visible: true, latLng: [23, 120] },
                    render(h) {
                        let pointSets = [{ title: this.title, visible: this.visible, points: [[...this.latLng], [23, 121]] }]
                        let props = { opt: this.tick >= 0 ? { ...JSON.parse(JSON.stringify(opt)), pointSets } : null }
                        return h('div', { style: 'width:900px;height:600px;' }, [h(C, { ref: 'm', style: 'width:100%;height:100%', props })])
                    },
                })
                setInterval(() => window.vm.tick++, 50)
                window.__state = {
                    shown: () => [window.shapes().circle, window.rows()],
                    named: () => [window.rows(), Object.values(window.map()._layers).filter((l) => l._latlng && l._radius).map((l) => l._latlng.lng).sort()],
                }
            }, genOpt(base))
            //一秒內應成立, 回傳其時之值
            let within = async (name, want, msg) => assert.deepEqual(await x.run(async ([name, want]) => {
                let f = window.__state[name]
                await window.until(() => JSON.stringify(f()) === want, 1000)
                return f()
            }, [name, JSON.stringify(want)]), want, msg)
            await within('shown', [2, [['甲', true]]], '初始')
            let tick0 = await x.run(() => {
                Object.values(window.map()._layers).forEach((l) => {
                    l.__old = true
                })
                window.__sets = window.vm.$refs.m.pointSets
                return window.vm.tick
            })
            await x.page.waitForTimeout(1500)
            assert.ok(await x.run(() => window.vm.tick) - tick0 > 15, '前提: 持續重繪')
            assert.equal(await x.run(() => window.__sets === window.vm.$refs.m.pointSets), true, '內容相同者不重新處理')
            for (let b of [false, true]) {
                await x.run((b) => {
                    window.vm.visible = b
                }, b)
                await within('shown', [b ? 2 : 0, [['甲', b]]], `visible=${b}`)
            }
            assert.equal(await x.run(() => Object.values(window.map()._layers).filter((l) => !l.__old).length), 0, '圖層不重建')
            await x.run(() => {
                window.vm.title = '乙'
                window.vm.latLng = [23.4, 120.6]
            })
            await within('named', [[['乙', true]], [120.6, 121]], '名稱與座標')
        })

        it('OS10 改資料後於延遲重建期間卸載: 不再重建亦不再警告', async function() {
            let x = await open(genOpt(base, { pointSets: [circle([[23, 120]])] }))
            await shapes(x, { circle: 1 })
            await x.run(async (v) => {
                Object.assign(window.vm.opt, v)
                window.vm.opt.pointSets[0].points.push([95, 121])
                await window.vm.$nextTick()
                window.vm.show = false
            }, {})
            await x.page.waitForTimeout(800)
            x.noWarn()
        })

        it('OS11 不是物件之組: 切換後之顯隱只於同一份清單之同一元素沿用, 清單或元素已換者取新資料之預設', async function() {
            let x = await open(genOpt(base, { pointSets: [circle([[23, 120]], { title: 'A', visible: false })] }))
            await x.same(() => window.rows(), [['A', false]])
            //同一輪內換掉清單後, 以modifyItemsVisible所收之值為各列現況; f於頁面內改opt
            let seen = (name) => x.run((name) => {
                let o = window.vm.opt
                let fs = {
                    換清單: () => {
                        o.pointSets = [null]
                    },
                    換元素: () => {
                        o.pointSets.splice(0, 1, 5)
                    },
                    附加: () => {
                        o.pointSets.push(null)
                    },
                    不變: () => {},
                }
                fs[name]()
                let r = []
                window.P().modifyItemsVisible((v) => {
                    r.push(v.visible)
                    return v.visible
                })
                return r
            }, name)
            let hide = async (want) => {
                await x.run(() => window.P().modifyItemsVisible(() => false))
                await x.same(() => window.rows().map((v) => v[1]), want)
                await x.page.waitForTimeout(400) //待延遲重建
                assert.deepEqual(await seen('不變'), want, '同一份清單沿用')
            }
            assert.deepEqual(await seen('換清單'), [true], '不把舊資料之顯隱套到新資料')
            await hide([false])
            assert.deepEqual(await seen('附加'), [false, true], '同一份清單附加新元素')
            await hide([false, false])
            assert.deepEqual(await seen('換清單'), [true], '另一份清單而其元素與前一份相同')
            await hide([false])
            assert.deepEqual(await seen('附加'), [false, true])
            await hide([false, false])
            assert.deepEqual(await seen('換元素'), [true, false], '同一份清單換掉元素')
            await x.page.waitForTimeout(400)
            await x.same(() => window.rows(), [['', true], ['', false]])
        })

        it('OS12 類別實例與凍結之組: 前者視為未給; 兩者皆可切換顯隱而只更新內部, 不寫入該組亦不拋錯, 其後改其他組者沿用', async function() {
            let x = await open()
            await x.run(async (opt) => {
                class S {
                    constructor(v) {
                        Object.assign(this, v)
                    }

                    get visible() {
                        return true
                    }
                }
                opt.pointSets = [new S({ title: '實例', points: [[23, 120]] }), Object.freeze({ title: '凍結', points: [[23, 121]] }), Object.freeze({ title: '凍結2', visible: false, points: [[23, 122]] }), { title: '一般', points: [[24, 121]] }]
                window.__sets = opt.pointSets
                await window.mount(opt)
            }, genOpt(base))
            let state = () => [window.shapes().circle, window.rows(), window.__sets.map((v) => [Object.keys(v).includes('visible'), v.visible])]
            let kept = [[false, true], [false, undefined], [true, false]]
            await x.same(state, [2, [['', true], ['凍結', true], ['凍結2', false], ['一般', true]], [...kept, [false, undefined]]], '初始')
            for (let k of [0, 1, 2]) await x.page.locator('.clsPanel input[type=checkbox]').nth(k).click()
            await x.same(state, [2, [['', false], ['凍結', false], ['凍結2', true], ['一般', true]], [...kept, [false, undefined]]], '點面板')
            await x.run(() => {
                window.vm.$set(window.vm.opt.pointSets[3], 'visible', false)
            })
            await x.same(state, [1, [['', false], ['凍結', false], ['凍結2', true], ['一般', false]], [...kept, [true, false]]], '改另一組之顯隱')
            await x.run(() => {
                window.vm.opt.pointSets[3].points.push([24, 122])
                window.vm.opt.pointSets[3].visible = true
            })
            await x.same(state, [3, [['', false], ['凍結', false], ['凍結2', true], ['一般', true]], [...kept, [true, true]]], '改另一組之資料而重建')
            await x.run(() => window.P().modifyItemsVisible((v, k) => k !== 2))
            await x.same(() => [window.shapes().circle, window.rows().map((v) => v[1])], [3, [true, true, false, true]], 'modifyItemsVisible')
        })

    })

    describe('數值與樣式', function() {

        let circle = (points, o = {}) => ({ title: '點', visible: true, points, ...o })
        let grid = () => {
            let ps = []
            for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) ps.push([22.5 + i * 0.5, 120 + j * 0.5, j * 10 + i])
            return ps
        }
        let square = [[24, 121], [24, 122], [23, 122], [23, 121]]
        let geo = { type: 'Polygon', coordinates: [[[119, 23], [120, 23], [120, 24], [119, 24], [119, 23]]] }
        //無效之線寬、尺寸: 非有限數、負值、非數字
        let bads = [NaN, Infinity, 'Infinity', '0x10', '12abc', '', null, undefined, -9, true, [], {}]

        it('ON1 線寬與點尺寸: 有效者(含數字字串、小數)照用, 集合之 0 照用, 無效者取預設(點 1、其餘 3、尺寸 10); 點之 0 與無效者沿用集合', async function() {
            let cases = [[5, 5], ['4', 4], [2.5, 2.5], [0, 0], ...bads.map((v) => [v, null])]
            let x = await open()
            let read = () => {
                let o = (id) => (window.layer(id) || { options: {} }).options
                return [...[0, 1, 2].map((k) => o(`pointSet-0-point-${k}`)).flatMap((v) => [v.weight, v.radius]), o('polylineSet-0').weight, o('polygonSet-0').weight, (window.P().geojsonSets[0] || { style: {} }).style.weight, window.vm.opt.pointSets.length]
            }
            for (let [v, n] of cases) {
                await x.mount(genOpt(base, {
                    pointSets: [circle([[23, 120], { latLng: [23, 121], lineWidth: 6, size: 14 }, { latLng: [23, 122], lineWidth: v, size: v }], { lineWidth: v, size: v }), circle([])],
                    polylineSets: [{ title: 'l', visible: true, latLngs: square, lineWidth: v }],
                    polygonSets: [{ title: 'g', visible: true, latLngs: square, lineWidth: v }],
                    geojsonSets: [{ title: 'j', visible: true, geojson: geo, lineWidth: v }],
                }))
                let [w, r, s] = [n ?? 1, n ?? 10, n ?? 3]
                await x.same(read, [w, r, 6, 14, w, r, s, s, s, 2], show(v))
            }
            //點之0與無效者沿用集合之有效值
            for (let v of [0, '0', ...bads]) {
                await x.mount(genOpt(base, { pointSets: [circle([{ latLng: [23, 120], lineWidth: v, size: v }], { lineWidth: '7', size: '17' })] }))
                await x.same(() => {
                    let o = (window.layer('pointSet-0-point-0') || { options: {} }).options
                    return [o.weight, o.radius]
                }, [7, 17], `點 ${show(v)}`)
            }
        })

        it('ON2 點之 lineColor、fillColor、type: 點之值有效才覆蓋集合, 無效者沿用集合, 集合亦無效者取預設', async function() {
            let x = await open(genOpt(base, {
                pointSets: [
                    circle([{ latLng: [23, 119], lineColor: 'rgba(1,1,1,1)', fillColor: 'rgba(2,2,2,1)' }, { latLng: [23, 120], lineColor: 5, fillColor: 5, type: 'abc' }, { latLng: [23, 121], type: 'icon' }], { lineColor: 'rgba(3,3,3,1)', fillColor: 'rgba(4,4,4,1)', type: 'circle' }),
                    circle([[24, 119], { latLng: [24, 120], type: 'circle' }], { type: 'icon' }),
                    circle([[25, 119]], { lineColor: '', fillColor: null, type: 5 }),
                ]
            }))
            await x.same(() => ['0-point-0', '0-point-1', '0-point-2', '1-point-0', '1-point-1', '2-point-0'].map((k) => {
                let l = window.layer(`pointSet-${k}`)
                return !l ? null : l._icon ? 'icon' : [l.options.color, l.options.fillColor, l.options.fillOpacity]
            }), [
                ['rgba(1,1,1,1)', 'rgba(2,2,2,1)', 1],
                ['rgba(3,3,3,1)', 'rgba(4,4,4,1)', 1],
                'icon',
                'icon',
                ['rgba(255,255,255,1)', 'rgba(0,150,255,0.65)', 1],
                ['rgba(255,255,255,1)', 'rgba(0,150,255,0.65)', 1],
            ])
        })

        it('ON3 order: 有限數(可為數字字串、負值、小數)依序在前, 未給與無效者依原順序在後, 不改寫 opt; 執行期改 order 亦生效', async function() {
            let mk = (title, order) => circle([], { title, order })
            let x = await open(genOpt(base, {
                pointSets: [mk('A'), mk('B', '2'), mk('C', '1'), mk('D', NaN), mk('E', Infinity), mk('F', '0x1'), mk('G', null), mk('H', -1.5), mk('I', true), mk('J', 1.5), mk('K', '')],
                polylineSets: [mk('L', '0')],
            }))
            await x.same(() => window.rows().map((v) => v[0]).join(''), 'HLCJBADEFGIK')
            assert.equal(await x.run(() => window.vm.opt.pointSets[1].order), '2')
            await x.run(() => {
                window.vm.opt.pointSets[1].order = -5
            })
            await x.same(() => window.rows().map((v) => v[0]).join(''), 'BHLCJADEFGIK', '執行期')
        })

        it('ON4 等值線之線寬、透明度、滑入樣式與 changeStyleWhenHover: 有效者(含數字字串)照用, 無效者取預設(1、0.2、3、0.5、階色、true), 無型別警告', async function() {
            let x = await open()
            let color = 'rgba(1,2,3,1)'
            let styles = async (o) => {
                await x.mount(genOpt(base, { contourSets: [{ title: 'c', visible: true, points: grid(), lineColor: color, ...o }] }))
                await x.want((c) => window.bands(c).length, (n) => n > 0, color)
                return x.run((c) => {
                    let l = window.bands(c)[0]
                    let pick = () => [l.options.weight, l.options.fillOpacity, l.options.color]
                    let a = pick()
                    l.fire('mouseover', { latlng: l.getBounds().getCenter() })
                    let b = pick()
                    l.fire('mouseout', { latlng: l.getBounds().getCenter() })
                    return { a: a.slice(0, 2), b: [b[0], b[1], b[2] === c ? 'same' : b[2] === l.options.fillColor ? 'band' : b[2]], back: String(pick()) === String(a) }
                }, color)
            }
            let all = (v) => ({ lineWidth: v, lineWidthHover: v, fillOpacity: v, fillOpacityHover: v })
            assert.deepEqual(await styles({}), { a: [1, 0.2], b: [3, 0.5, 'band'], back: true }, '未給')
            assert.deepEqual(await styles({ lineWidth: '5', lineWidthHover: '7', fillOpacity: '0.6', fillOpacityHover: '0.9', lineColorHover: 'rgba(9,9,9,1)' }), { a: [5, 0.6], b: [7, 0.9, 'rgba(9,9,9,1)'], back: true }, '數字字串')
            assert.deepEqual(await styles(all(0)), { a: [0, 0], b: [0, 0, 'band'], back: true }, '0')
            assert.deepEqual(await styles(all(1)), { a: [1, 1], b: [1, 1, 'band'], back: true }, '1')
            for (let v of bads) assert.deepEqual(await styles({ ...all(v), lineColorHover: 5 }), { a: [1, 0.2], b: [3, 0.5, 'band'], back: true }, show(v))
            assert.deepEqual(await styles({ fillOpacity: 5, fillOpacityHover: 1.01 }), { a: [1, 0.2], b: [3, 0.5, 'band'], back: true }, '透明度逾 1')
            for (let v of [null, 'false', 0, undefined]) assert.deepEqual((await styles({ changeStyleWhenHover: v })).b, [3, 0.5, 'band'], `changeStyleWhenHover=${show(v)}`)
            assert.deepEqual((await styles({ changeStyleWhenHover: false })).b, [1, 0.2, 'same'], 'changeStyleWhenHover=false')
        })

        it('ON5 legendNumDig: 0～100 之整數(可為數字字串)取至該位數, 無效者不取位', async function() {
            let x = await open()
            let low = async (v) => {
                await x.mount(genOpt(base, { contourSets: [{ title: 'c', visible: true, points: grid(), thresholds: [0.123456, 10.123456, 20.123456], legendNumDig: v }] }))
                return x.want(() => [...document.querySelectorAll('.clsPanel table td:nth-child(4)')].map((e) => e.textContent.trim()).find((s) => s.startsWith('10')), (s) => Boolean(s))
            }
            for (let [v, want] of [[2, '10.12'], ['2', '10.12'], [0, '10'], [2.5, '10.123456'], [-1, '10.123456'], [NaN, '10.123456'], [Infinity, '10.123456'], [101, '10.123456'], ['0x2', '10.123456'], ['', '10.123456'], [null, '10.123456'], [undefined, '10.123456'], [true, '10.123456']]) assert.equal(await low(v), want, show(v))
        })

        it('ON6 圖標: 陣列任一元素無效即視為未給; 點與集合逐鍵取值; 三鍵皆有效才用自訂圖標; 錨點有效者一律採用', async function() {
            let src = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2230%22 height=%2260%22/%3E'
            let def = { size: [24, 40], anchor: [12, 40], popup: [0, -16], tooltip: [0, -40 / 3.5], src: false }
            let own = { size: [30, 60], anchor: [15, 60], popup: [0, -40], tooltip: [0, -40], src: true }
            let full = { iconSrc: src, iconSize: ['30', 60], iconAnchor: [15, '60'] }
            let x = await open()
            let icon = async (set, point) => {
                await x.mount(genOpt(base, { pointSets: [circle([{ latLng: [23.5, 121.1], ...point }], { type: 'icon', ...set })] }))
                return x.want((s) => {
                    let l = window.layer('pointSet-0-point-0')
                    if (!l) return null
                    let o = l.options.icon.options
                    let el = l._icon
                    return { size: [parseFloat(el.style.width), parseFloat(el.style.height)], anchor: o.iconAnchor, popup: o.popupAnchor, tooltip: o.tooltipAnchor, src: el.src === s }
                }, (v) => v !== null, src)
            }
            assert.deepEqual(await icon({}, {}), def, '皆未給')
            assert.deepEqual(await icon(full, {}), own, '集合給三鍵(含數字字串), 錨點取 -高/1.5')
            assert.deepEqual(await icon({}, full), own, '點給三鍵')
            //陣列之各元素與長度
            let vs = [NaN, Infinity, '0x10', '12abc', '', null, undefined, true, [], {}]
            for (let key of ['iconSize', 'iconAnchor']) {
                for (let v of vs) {
                    for (let ind of [0, 1]) {
                        let t = [30, 60]
                        t[ind] = v
                        assert.deepEqual(await icon({ ...full, [key]: t }, {}), def, `${key}[${ind}]=${show(v)}`)
                    }
                }
                for (let t of [[30], [30, 60, 1], 'ab', null, { 0: 30, 1: 60 }]) assert.deepEqual(await icon({ ...full, [key]: t }, {}), def, `${key}=${show(t)}`)
            }
            for (let t of [[0, 60], [30, -1]]) assert.deepEqual(await icon({ ...full, iconSize: t }, {}), def, `iconSize=${show(t)}`)
            assert.deepEqual(await icon({ ...full, iconAnchor: [0, -5] }, {}), { ...own, anchor: [0, -5] }, 'iconAnchor 可為 0 與負值')
            for (let [key, name] of [['popupAnchor', 'popup'], ['tooltipAnchor', 'tooltip']]) {
                for (let v of vs) assert.deepEqual(await icon({ ...full, [key]: [1, v] }, { [key]: [v, 1] }), own, `${key} 含 ${show(v)}`)
                assert.deepEqual(await icon({ [key]: ['3', -4] }, {}), { ...def, [name]: [3, -4] }, `${key} 於預設圖標`)
                assert.deepEqual(await icon({ ...full, [key]: [3, -4] }, { [key]: [5, 6] }), { ...own, [name]: [5, 6] }, `${key} 點優先`)
                assert.deepEqual(await icon({ ...full, [key]: [3, -4] }, { [key]: [5] }), { ...own, [name]: [3, -4] }, `${key} 點無效沿用集合`)
            }
            //逐鍵: 點只給其中一鍵, 其餘取集合
            assert.deepEqual(await icon(full, { iconSize: [50, 70] }), { ...own, size: [50, 70], popup: [0, -70 / 1.5], tooltip: [0, -70 / 1.5] }, '點只給尺寸')
            assert.deepEqual(await icon(full, { iconAnchor: [1, 2] }), { ...own, anchor: [1, 2] }, '點只給定位')
            assert.deepEqual(await icon(full, { iconSize: [NaN, 70], iconSrc: 5 }), own, '點無效沿用集合')
            assert.deepEqual(await icon({ iconSrc: src }, { iconSize: [30, 60] }), def, '合併後缺定位')
        })

        it('ON7 未自帶圖標鍵之點共用集合之圖標; 自訂圖標未給 popupAnchor、tooltipAnchor 時可開彈窗與提示', async function() {
            let src = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2230%22 height=%2260%22/%3E'
            let x = await open(genOpt(base, { pointSets: [circle([[23.5, 121.1], [22, 119], { latLng: [22, 120], iconSize: [40, 40] }], { type: 'icon', iconSrc: src, iconSize: [30, 60], iconAnchor: [15, 60] })] }), {
                page: { inner: '<template v-slot:point-popup="{ point }"><b>彈窗{{ point.id }}</b></template><template v-slot:point-tooltip="{ point }"><i>提示{{ point.id }}</i></template>' },
            })
            await x.same(() => {
                let [a, b, c] = (window.P().pointSets[0] || { points: [] }).points
                return a && [a.icon === b.icon, a.icon === c.icon]
            }, [true, false])
            await x.page.locator('.leaflet-marker-icon').first().hover()
            await x.same(() => (document.querySelector('.leaflet-tooltip') || {}).textContent, '提示pointSet-0-point-0')
            await x.page.locator('.leaflet-marker-icon').first().click()
            await x.same(() => (document.querySelector('.leaflet-popup-content') || { textContent: '' }).textContent.trim(), '彈窗pointSet-0-point-0')
        })

        it('ON8 popupFeatureById: 點之 id 含小數點、中括號者亦可開啟彈窗並回傳座標', async function() {
            let ids = ['a.b', 'a[0]', 'x].y', '站點 1']
            let x = await open(genOpt(base, { pointSets: [circle(ids.map((id, k) => ({ id, latLng: [23 + k * 0.4, 121] })))] }), {
                page: { inner: '<template v-slot:point-popup="{ point }"><b>{{ point.id }}</b></template>' },
            })
            await x.same(() => window.shapes().circle, 4)
            for (let [k, id] of ids.entries()) {
                assert.deepEqual(await x.run((id) => window.P().popupFeatureById(id), id), [23 + k * 0.4, 121], id)
                await x.same(() => [...document.querySelectorAll('.leaflet-popup-content')].map((e) => e.textContent.trim()).pop(), id)
            }
            assert.deepEqual(await x.run(() => window.P().popupPoint({ point: { id: 'a.b' } })), [23, 121])
        })

        it('ON9 等值線之 gradient: 鍵為 0～1 之數、值為可解析之顏色且至少一組者照用, 首末兩鍵之外取最近一鍵之顏色; 其餘取預設並警告一次, 未給與空物件不警告, 其他圖層照常', async function() {
            let x = await open()
            let color = 'rgba(1,2,3,1)'
            let fills = async (gradient, bad = false) => {
                x.msgs.length = 0
                await x.mount(genOpt(base, { contourSets: [{ title: 'c', visible: true, points: grid(), lineColor: color, gradient }], pointSets: [circle([[23, 120]])] }))
                let r = await x.want((c) => ({ fs: window.bands(c).map((l) => l.options.fillColor), circle: window.shapes().circle }), (v) => v.fs.length > 0 && v.circle === 1, color)
                assert.equal(r.circle, 1, `其他圖層 ${show(gradient)}`)
                assert.deepEqual(await x.want((s) => [...document.querySelectorAll('.clsPanel table td')].map((e) => e.style.background).filter((v) => v !== '').length, (n) => n === r.fs.length), r.fs.length, '圖例')
                assert.deepEqual(x.warns(), bad ? ['[w-leaflet-vue] invalid contourSets[0].gradient: must be an object of colors with keys between 0 and 1, the default colors are used'] : [], show(gradient))
                return r.fs
            }
            let def = await fills(undefined)
            assert.deepEqual([def.length > 3, def[0], def[def.length - 1]], [true, 'rgba(255, 255, 255, 1)', 'rgba(180, 30, 60, 1)'], '預設')
            for (let v of [null, {}]) assert.deepEqual(await fills(v), def, show(v))
            let pair = (key, v) => ({ 0: 'red', [key]: v })
            for (let v of [[], ['red', 'blue'], 'red', 5, pair(1, 'nocolor'), pair(1, ''), pair(1, null), pair('50%', 'blue'), pair(2, 'blue'), pair('-0.1', 'blue'), pair('a', 'blue')]) assert.deepEqual(await fills(v, true), def, show(v))
            let red = 'rgba(255, 0, 0, 1)'
            let blue = 'rgba(0, 0, 255, 1)'
            for (let v of [{ 0: 'red', 1: 'blue' }, Object.fromEntries([['0.0', 'red'], ['1e0', 'blue']]), { 0.2: '#ff0000', 0.8: { r: 0, g: 0, b: 255 } }]) {
                let r = await fills(v)
                assert.deepEqual([r[0], r[r.length - 1], r.includes(null)], [red, blue, false], show(v))
            }
            assert.deepEqual([...new Set(await fills({ 0.5: 'red' }))], [red], '只給一組')
        })

        it('ON10 等值線之 thresholds、legendMsg、getColor 與三個裁切多邊形: 門檻值不計順序, 裁切之頂點可為數字字串; 無效者取預設而照畫, 並各警告一次且鍵名正確; 有效而算不出者略過該組, 警告指出所給之鍵而不指為 points', async function() {
            let x = await open()
            let color = 'rgba(1,2,3,1)'
            let bands = async (o, ok = (v) => v.length > 0) => {
                x.msgs.length = 0
                await x.mount(genOpt(base, { contourSets: [{ title: 'c', visible: true, points: grid(), lineColor: color, ...o }], pointSets: [circle([[23, 120]])] }))
                await x.same(() => window.shapes().circle, 1, '其他圖層')
                return x.want(() => window.P().contourSets[0].legend.map((v) => `${v.low}-${v.up}`), ok)
            }
            let area = () => x.run((c) => window.bands(c).map((l) => l.getBounds().toBBoxString()), color)
            let def = await bands({})
            let defArea = await area()
            assert.ok(def.length > 3)
            //無效者與預設相同並警告一次, 未給者不警告
            let same = async (key, vs, desc) => {
                for (let v of vs) {
                    assert.deepEqual(await bands({ [key]: v }), def, `${key}=${show(v)}`)
                    assert.deepEqual(await area(), defArea, `${key}=${show(v)}`)
                    assert.deepEqual(x.warns(), desc ? [`[w-leaflet-vue] invalid contourSets[0].${key}: ${desc}`] : [], `${key}=${show(v)}`)
                }
            }
            //有效而算不出者
            let none = async (o, keys) => {
                assert.deepEqual(await bands(o, () => x.warns().length > 0), [], show(o))
                assert.deepEqual(await x.want(() => window.rows(), (r) => r.length === 2), [['點', true], ['c', true]])
                assert.deepEqual(x.warns(), [`[w-leaflet-vue] no contour of contourSets[0] can be calculated with the given ${keys}, this set is skipped`], show(o))
            }
            for (let thresholds of [[10, 20, 30], ['10', '20', '30'], [30, 10, 20], [20, 10, 30, 10]]) assert.deepEqual(await bands({ thresholds }), ['20-30', '10-20'], show(thresholds))
            await same('thresholds', [null, []])
            await same('thresholds', ['abc', 5, {}, [10, NaN, 30], [10, null], ['a', 'b'], [10, Infinity], [{}, 20], [true, 20], [10, '0x20']], 'must be an array of finite numbers, the thresholds are calculated automatically')
            for (let thresholds of [[20], [20, 20], [9e5, 9e6]]) await none({ thresholds }, 'thresholds')

            let msg = () => x.run(() => document.querySelector('.clsPanel div[style*="nowrap"] div[style*="0.85rem"]').innerHTML)
            await bands({ legendMsg: '<b>說明</b>' })
            assert.equal(await msg(), '<b>說明</b>')
            for (let v of [undefined, null, 5, {}, ['a']]) {
                await bands({ legendMsg: v })
                assert.equal(await msg(), '', `legendMsg=${show(v)}`)
                x.noWarn()
            }
            await same('getColor', [null])
            await same('getColor', ['abc', 5, {}], 'must be a function, the default colors are used')

            let sq = [[23, 120.5], [23, 121.5], [24, 121.5], [24, 120.5]]
            let str = sq.map((v) => v.map(String))
            let far = sq.map(([lat, lng]) => [lat + 20, lng])
            for (let [key, wrap] of [['polygonClipOuter', (v) => v], ['polygonsClipInner', (v) => [v]], ['polygonsContainInner', (v) => [v]]]) {
                let want = await bands({ [key]: wrap(sq) })
                let wantArea = await area()
                assert.ok(key === 'polygonsClipInner' || String([want, wantArea]) !== String([def, defArea]), `前提: ${key} 有作用`)
                for (let v of [wrap(str), [sq, []]]) {
                    assert.deepEqual(await bands({ [key]: v }), want, `${key}=${show(v)}`)
                    assert.deepEqual(await area(), wantArea, `${key}=${show(v)}`)
                    x.noWarn()
                }
                await same(key, [null, [], [[]]])
                await same(key, ['abc', 5, {}, ...[[NaN, 121], [95, 121], [null, 121], null, { lat: 23, lng: 121 }].map((p) => wrap([...sq, p]))], 'must be nested arrays of points, each an array of a latitude between -90 and 90 and a longitude, this key is ignored')
                await x.run(([key, v]) => {
                    window.vm.opt.contourSets[0][key] = v
                }, [key, wrap(sq)])
                await x.same(() => window.P().contourSets[0].legend.map((v) => `${v.low}-${v.up}`), want, `${key} 改為有效`)
                if (key !== 'polygonsClipInner') await none({ [key]: wrap(far) }, key)
            }
            await none({ thresholds: [20], polygonsClipInner: [sq] }, 'thresholds, polygonsClipInner')
        })

        it('ON13 圖例與圖層面板之標題皆以文字顯示, 圖例之說明與額外文字以 HTML 顯示', async function() {
            let x = await open()
            await x.run(async (opt) => {
                opt.contourSets[0].legendTextExtra = () => '<i>註</i>'
                await window.mount(opt)
            }, genOpt(base, { contourSets: [{ title: '高<b>程</b>&amp;', legendMsg: '單位<hr>公尺', visible: true, points: grid() }] }))
            let read = () => {
                let el = document.querySelector('.clsPanel div[style*="nowrap"]')
                let n = (s) => el.querySelectorAll(s).length
                return el && n('tr') > 0 && [el.textContent.includes('高<b>程</b>&amp;'), window.rows()[0][0], n('b'), n('hr'), n('i') === n('tr')]
            }
            await x.same(read, [true, '高<b>程</b>&amp;', 0, 1, true])
            await x.run(() => {
                window.vm.opt.contourSets[0].title = '改<b>名</b>'
            })
            await x.same(() => [...document.querySelectorAll('.clsPanel')].map((el) => el.textContent.split('改<b>名</b>').length - 1).reduce((a, b) => a + b), 2, '兩處之標題')
        })

        it('ON12 等值線之使用端函數: 圖例文字各欄須為字串或數字, 否則該欄維持原文字; 額外文字無效者為空; 顏色非字串與只有空白者取預設; 任一函數拋錯者同上並警告一次, 其他圖層照常', async function() {
            let x = await open()
            let n = 0
            let call = async (key, name) => {
                x.msgs.length = 0
                await x.run(async ([opt, key, name]) => {
                    let fs = {
                        未給: null,
                        正常: { legendTextFormater: ({ low, up }) => ({ low: `<i>${low}</i>`, up: `${up}m`, delimiter: '~' }), legendTextExtra: ({ k, n }) => `${k + 1}/${n}`, getColor: () => 'red' }[key],
                        數字: () => ({ low: 1, up: 0, delimiter: 3 }),
                        空字串: () => ({ low: '', up: '', delimiter: '' }),
                        只給一欄: () => ({ low: '低' }),
                        種類不符: () => ({ low: null, up: {}, delimiter: NaN }),
                        未回傳: () => {},
                        回傳null: () => null,
                        回傳文字: () => '文字',
                        回傳空白: () => ' ',
                        回傳數字: () => 5,
                        拋錯: () => {
                            throw new Error('使用端之錯誤')
                        },
                    }
                    opt.contourSets[0][key] = fs[name]
                    await window.mount(opt)
                }, [genOpt(base, { contourSets: [{ title: 'c', visible: true, points: grid(), legendNumDig: 1 }], pointSets: [circle([[23, 120]])] }), key, name])
                await x.same(() => window.shapes().circle, 1, `${key} ${name} 其他圖層`)
                let r = await x.want(() => [...document.querySelectorAll('.clsPanel div[style*="nowrap"] tr')].map((t) => [t.cells[1].style.background, ...[3, 4, 5, 7].map((k) => t.cells[k].textContent.trim())]), (v) => v.length > 0 && (n === 0 || v.length === n))
                await x.page.waitForTimeout(50)
                return [r, x.warns()]
            }
            let [def, w] = await call('legendTextFormater', '未給')
            n = def.length
            assert.ok(n > 3 && def.every((v) => v[2] === '-' && v[1] !== '' && v[3] !== '' && v[4] === '') && w.length === 0, show(def))
            let fmt = (f) => def.map(([c, low, d, up, ext]) => f({ c, low, d, up, ext }))
            let wants = {
                legendTextFormater: {
                    正常: fmt((v) => [v.c, v.low, '~', `${v.up}m`, '']),
                    數字: fmt((v) => [v.c, '1', '3', '0', '']),
                    空字串: fmt((v) => [v.c, '', '', '', '']),
                    只給一欄: fmt((v) => [v.c, '低', '-', v.up, '']),
                    種類不符: def,
                    未回傳: def,
                    回傳null: def,
                    回傳文字: def,
                    拋錯: def,
                },
                legendTextExtra: {
                    正常: def.map((v, k) => [...v.slice(0, 4), `${n - k}/${n}`]),
                    回傳文字: fmt((v) => [v.c, v.low, '-', v.up, '文字']),
                    回傳數字: fmt((v) => [v.c, v.low, '-', v.up, '5']),
                    只給一欄: def,
                    未回傳: def,
                    回傳null: def,
                    拋錯: def,
                },
                getColor: {
                    正常: fmt((v) => ['red', v.low, '-', v.up, '']),
                    只給一欄: def,
                    回傳空白: def,
                    回傳數字: def,
                    未回傳: def,
                    回傳null: def,
                    拋錯: def,
                },
            }
            let descs = { legendTextFormater: 'the original text is used', legendTextExtra: 'the text is left empty', getColor: 'the default color is used' }
            for (let [key, kp] of Object.entries(wants)) {
                for (let [name, want] of Object.entries(kp)) {
                    let [r, warns] = await call(key, name)
                    assert.deepEqual(r, want, `${key} ${name}`)
                    assert.equal(warns.length, name === '拋錯' ? 1 : 0, `${key} ${name} ${show(warns)}`)
                    if (name === '拋錯') assert.ok(warns[0].startsWith(`[w-leaflet-vue] contourSets[0].${key} throws an error, ${descs[key]}`), warns[0])
                }
            }
        })

        it('ON11 id 與 zIndexOffset: id 須為非空字串或數字, 其餘用預設編號, 與元件內部所用之名稱相同者亦不影響地圖; zIndexOffset 無效者視為未給', async function() {
            let sets = (id) => ({ pointSets: [{ points: [{ id, latLng: [23, 120] }] }], polylineSets: [{ id, latLngs: [[23, 121], [24, 121]] }], polygonSets: [{ id, latLngs: square }] })
            let ids = ['pointSet-0-point-0', 'polylineSet-0', 'polygonSet-0']
            let x = await open(null, { opt: genOpt(base), page: { inner: ['point', 'polyline', 'polygon'].map((v) => `<template v-slot:${v}-popup>${v}</template>`).join('') } })
            let drawn = async (o, msg) => {
                await x.mount(genOpt(base, o))
                await x.same(() => [window.shapes().circle, window.shapes().polyline, window.shapes().polygon], [1, 1, 1], msg)
            }
            for (let v of [undefined, null, '', NaN, {}, ['a'], true]) {
                await drawn(sets(v), `id=${show(v)}`)
                assert.deepEqual(await x.run(() => ['pointSets.0.points.0', 'polylineSets.0', 'polygonSets.0'].map((k) => k.split('.').reduce((o, k) => o[k], window.P()).id)), ids, `id=${show(v)}`)
                assert.deepEqual(await x.run((ids) => ids.map(window.on), ids), [true, true, true])
            }
            for (let v of ['lmap', 'refTooltip', 'refVectorLayers', 7]) {
                await drawn(sets(v), `id=${show(v)}`)
                assert.deepEqual(await x.run((id) => window.P().popupFeatureById(id), v), [23, 120], `id=${show(v)}`)
                await x.run((c) => {
                    window.vm.opt.center = c
                }, NEAR)
                await x.arrive(NEAR, 7, `id=${show(v)}`)
            }
            let z = async (zIndexOffset) => {
                await x.mount(genOpt(base, { pointSets: [circle([{ latLng: [23, 120], zIndexOffset }], { type: 'icon' })] }))
                return x.want(() => {
                    let l = Object.values(window.map()._layers).find((l) => l._icon)
                    return l ? Number(l._icon.style.zIndex) : null
                }, (v) => v !== null)
            }
            let z0 = await z(undefined)
            for (let v of [500, '500', -20]) assert.equal(await z(v), z0 + Number(v), `zIndexOffset=${show(v)}`)
            for (let v of bads.filter((v) => v !== -9)) assert.equal(await z(v), z0, `zIndexOffset=${show(v)}`)
        })

    })

    describe('點之提示與彈窗、大量之點', function() {
        //更新、次序、生命週期與隨機對照另見unit-points.test.mjs; 此處驗真滑鼠與鍵盤、位置、淡出與大量之點

        let circle = (points, o = {}) => ({ title: '點', visible: true, points, ...o })
        let SRC60 = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2230%22 height=%2260%22%3E%3Crect width=%2230%22 height=%2260%22 fill=%22green%22/%3E%3C/svg%3E'
        let inner = '<template v-slot:point-tooltip="{ point }"><div style="padding:4px 8px;">提示{{ point.title }}</div></template><template v-slot:point-popup="{ point, pointSet }"><div style="padding:10px 20px;">彈窗{{ point.title }}{{ point.msg }}@{{ pointSet.title }}<input v-if="point.title===\'a\'" style="width:60px"></div></template>'
        let A = [23.8, 120.2]
        let B = [23.2, 121.8]
        //四種點: 設定、點選處相對於座標之位移、錨點(README之popupAnchor、tooltipAnchor)、彈窗是否指向滑鼠處(Leaflet對半徑逾10之圓點)
        let kinds = {
            小圓: { o: { size: 9 }, d: [0, 0], pop: [0, -6], tip: [0, -6] },
            大圓: { o: { size: 30 }, d: [12, 9], pop: [0, -20], tip: [0, -20], mouse: true },
            預設圖標: { o: { type: 'icon' }, d: [0, -15], pop: [0, -16], tip: [0, -16] },
            自訂圖標: { o: { type: 'icon', iconSrc: SRC60, iconSize: [30, 60], iconAnchor: [15, 60], popupAnchor: [5, -50], tooltipAnchor: [8, -20] }, d: [0, -30], pop: [5, -50], tip: [5, -50] },
        }

        //畫面上未在淡出中之提示與彈窗: 文字與位置
        let shown = () => {
            let r1 = (v) => Math.round(v * 10) / 10
            let get = (s) => [...document.querySelectorAll(s)].filter((e) => e.style.opacity !== '0').map((e) => {
                let r = e.getBoundingClientRect()
                return { text: e.textContent.replace('×', ''), x: r1(r.left + r.width / 2), top: r1(r.top), bottom: r1(r.bottom) }
            })
            return { tips: get('.leaflet-tooltip'), pops: get('.leaflet-popup') }
        }
        let texts = (r) => [r.tips.map((v) => v.text), r.pops.map((v) => v.text)]
        let near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 1.5, `${msg}: ${a} 應為 ${b}`)

        it('OT1 真滑鼠: 移入開提示、移出關閉, 點擊開彈窗、點另一點即換、點空白與關閉鈕及Esc關閉; 彈窗之指向為座標加錨點', async function() {
            for (let [name, { o, d, pop, mouse }] of Object.entries(kinds)) {
                let x = await open(genOpt(base, { pointSets: [circle([{ title: 'a', latLng: A }, { title: 'b', latLng: B }], { title: 's', ...o })] }), { page: { inner } })
                await x.want(() => window.shapes(), (v) => v.circle + v.marker === 2)
                let icon = o.type === 'icon'
                await x.moveTo(A, ...d)
                let r = await x.want(shown, (v) => v.tips.length === 1)
                assert.deepEqual(texts(r), [['提示a'], []], name)
                await x.move(860, 560)
                await x.want(shown, (v) => v.tips.length === 0)
                for (let [t, c] of [['a', A], ['b', B]]) {
                    await x.clickAt(c, ...d)
                    r = await x.want(shown, (v) => v.pops.length === 1 && v.pops[0].text.startsWith(`彈窗${t}`))
                    assert.deepEqual(texts(r), [[`提示${t}`], [`彈窗${t}@s`]], `${name} ${t}`)
                    let [px, py] = await x.at(c)
                    //圖標之錨點由彈窗之位移與圖標各計一次; .leaflet-popup之下緣距指向處20px
                    let n = icon ? 2 : 1
                    near(r.pops[0].x, px + (mouse ? d[0] : 0) + pop[0] * n, `${name} ${t} 彈窗之水平`)
                    near(r.pops[0].bottom, py + (mouse ? d[1] : 0) + pop[1] * n - 20, `${name} ${t} 彈窗之下緣`)
                }
                await x.page.mouse.click(700, 60)
                await x.want(shown, (v) => v.pops.length === 0 && v.tips.length === 0)
                await x.want(() => document.querySelectorAll('.leaflet-popup').length, (v) => v === 0) //淡出結束
                await x.clickAt(A, ...d)
                await x.want(shown, (v) => v.pops.length === 1)
                await x.page.locator('.leaflet-popup-close-button').click()
                await x.want(shown, (v) => v.pops.length === 0)
                if (!icon) { //點擊圖標者焦點在圖標, Leaflet之Esc只於焦點在地圖時有作用
                    await x.clickAt(A, ...d)
                    await x.want(shown, (v) => v.pops.length === 1)
                    await x.page.keyboard.press('Escape')
                    await x.want(shown, (v) => v.pops.length === 0)
                }
                assert.deepEqual(texts(await x.run(shown))[1], [])
                await x.ctx.close()
            }
        })

        it('OT2 於彈窗內輸入文字時改該點與其他點之資料: 內容更新而輸入框仍保有焦點與所輸入之文字, 彈窗依新寬度置中, 地圖不移動', async function() {
            let x = await open(genOpt(base, { pointSets: [circle([{ title: 'a', msg: '', latLng: A }, { title: 'b', latLng: B }], { title: 's', size: 9 })] }), { page: { inner } })
            await x.want(() => window.shapes(), (v) => v.circle === 2)
            await x.clickAt(A)
            await x.want(shown, (v) => v.pops.length === 1)
            await x.page.locator('.leaflet-popup input').click()
            await x.page.keyboard.type('12')
            let c0 = await x.run(() => window.map().getCenter())
            await x.run(() => {
                window.vm.opt.pointSets[0].points[0].msg = '改後之較長說明文字'
                window.vm.opt.pointSets[0].points[1].latLng = [23, 121.5]
            })
            let r = await x.want(shown, (v) => v.pops.length === 1 && v.pops[0].text.includes('較長'))
            near(r.pops[0].x, (await x.at(A))[0], '水平')
            await x.page.keyboard.type('3')
            assert.deepEqual(await x.run(() => [document.activeElement.value, window.map().getCenter()]), ['123', c0])
        })

        it('OT3 鍵盤: 圖標取得焦點開提示、Enter開彈窗、失焦關提示; 關閉後淡出期間仍顯示內容, 其後自畫面移除', async function() {
            let x = await open(genOpt(base, { pointSets: [circle([{ title: 'a', latLng: A }], { title: 's', type: 'icon' })] }), { page: { inner } })
            await x.want(() => window.shapes(), (v) => v.marker === 1)
            await x.page.locator('.leaflet-container').focus()
            await x.page.keyboard.press('Tab')
            await x.want(shown, (v) => v.tips.length === 1)
            assert.ok(await x.run(() => document.activeElement.matches('.leaflet-marker-icon') && document.getElementById(document.activeElement.getAttribute('aria-describedby')).textContent === '提示a'))
            await x.page.keyboard.press('Enter')
            await x.want(shown, (v) => v.pops.length === 1)
            let fade = await x.run(() => {
                window.P().closePopup()
                let e = document.querySelector('.leaflet-popup')
                return [e.style.opacity, e.querySelector('.leaflet-popup-content').textContent]
            })
            assert.deepEqual(fade, ['0', '彈窗a@s'])
            await x.want(() => document.querySelectorAll('.leaflet-popup').length, (v) => v === 0)
            await x.run(() => document.activeElement.blur())
            await x.want(shown, (v) => v.tips.length === 0)
        })

        it('OT5 鍵盤焦點於圖標更換前後皆可開關提示: 焦點在圖標上時更換圖標仍保有焦點, 其後失焦關閉、再取得焦點開啟; 彈窗亦可由鍵盤開啟', async function() {
            let icon = (c) => ({ iconSrc: `data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2230%22 height=%2260%22%3E%3Crect width=%2230%22 height=%2260%22 fill=%22${c}%22/%3E%3C/svg%3E`, iconSize: [30, 60], iconAnchor: [15, 60] })
            let x = await open(genOpt(base, { pointSets: [circle([{ title: 'a', latLng: A }, { title: 'b', latLng: B }], { title: 's', type: 'icon', ...icon('green') })] }), { page: { inner } })
            await x.want(() => window.shapes(), (v) => v.marker === 2)
            let src = () => [...document.querySelectorAll('.leaflet-marker-icon')].map((e) => /fill=%22(\w+)/.exec(e.src)[1])
            await x.run(() => document.querySelector('.leaflet-marker-icon').focus())
            await x.want(shown, (v) => v.tips.length === 1)
            assert.deepEqual(texts(await x.run(shown))[0], ['提示a'], '更換前')
            for (let c of ['blue', 'red']) {
                await x.run((o) => Object.assign(window.vm.opt.pointSets[0], o), icon(c))
                await x.same(src, [c, c], '圖標已更換')
                assert.equal(await x.run(() => document.activeElement === document.querySelector('.leaflet-marker-icon')), true, '仍保有焦點')
                await x.page.keyboard.press('Tab')
                await x.want(shown, (v) => v.tips.length === 1 && v.tips[0].text === '提示b')
                assert.deepEqual(texts(await x.run(shown))[0], ['提示b'], `${c}: 移至下一個圖標`)
                await x.page.keyboard.press('Shift+Tab')
                await x.want(shown, (v) => v.tips.length === 1 && v.tips[0].text === '提示a')
                assert.deepEqual(texts(await x.run(shown))[0], ['提示a'], `${c}: 移回`)
            }
            await x.page.keyboard.press('Enter')
            assert.deepEqual(texts(await x.want(shown, (v) => v.pops.length === 1))[1], ['彈窗a@s'])
        })

        it('OT4 單一集合10萬圓點: 畫得出、可平移縮放, 點選得到該點; 切換折線時不逐點置頂', async function() {
            this.timeout(90000)
            let n = 100000
            let x = await open(genOpt(base, { zoom: 8, polylineSets: [{ title: 'l', latLngs: [[23, 120], [24, 122]] }], pointSets: [] }), { page: { w: 500, h: 400, inner } })
            let t0 = Date.now()
            await x.run((n) => {
                window.vm.opt.pointSets = [{ title: 's', size: 2, lineColor: 'rgb(255,0,0)', fillColor: 'rgb(255,0,0)', points: Array.from({ length: n }, (v, i) => ({ title: `t${i}`, latLng: [22 + (i % 400) / 133, 120 + Math.floor(i / 400) / 100] })) }]
            }, n)
            await x.want(() => window.shapes().circle, (v) => v === n, 30000)
            assert.ok(Date.now() - t0 < 30000)
            //red, 畫布上中央一帶紅色像素之比例
            let red = () => {
                let cv = document.querySelector('.leaflet-overlay-pane canvas')
                let ctx = Object.assign(document.createElement('canvas'), { width: 100, height: 100 }).getContext('2d', { willReadFrequently: true })
                ctx.drawImage(cv, 50 - cv.width / 2, 50 - cv.height / 2)
                let d = ctx.getImageData(0, 0, 100, 100).data
                let k = 0
                for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 60 && d[i + 3] > 100) k++
                return k / 10000
            }
            await x.want(red, (v) => v > 0.1)
            await x.run(() => {
                window.__n = 0
                let P = Object.getPrototypeOf(window.layer('pointSet-0-point-0'))
                while (!Object.prototype.hasOwnProperty.call(P, 'bringToFront') || Object.getPrototypeOf(P).bringToFront) P = Object.getPrototypeOf(P)
                let f = P.bringToFront
                P.bringToFront = function() {
                    window.__n++
                    return f.call(this)
                }
            })
            for (let v of [false, true]) {
                await x.run((v) => {
                    window.vm.$set(window.vm.opt.polylineSets[0], 'visible', v)
                }, v)
                await x.want(() => window.shapes().polyline, (k) => k === (v ? 1 : 0))
            }
            await x.want(() => window.__n, (v) => v > 0)
            assert.equal(await x.run(() => window.__n), 1, '只有折線置頂')
            await x.run(() => {
                window.vm.opt.zoom = 9
                window.vm.opt.center = [23.1, 120.9]
            })
            await x.want(() => window.view([23.1, 120.9]), (v) => v.still && v.zoom === 9 && v.off < 1.5)
            await x.want(red, (v) => v > 0.05)
            await x.drag(60, 40)
            await x.want(() => window.view(), (v) => v.still)
            await x.want(red, (v) => v > 0.05)
            let id = 'pointSet-0-point-40146'
            let c = await x.run((id) => {
                let { lat, lng } = window.layer(id).getLatLng()
                return [lat, lng]
            }, id)
            await x.run((c) => window.map().setView(c, 14, { animate: false }), c)
            await x.clickAt(c)
            await x.want(shown, (v) => v.pops.length === 1)
            assert.deepEqual(texts(await x.run(shown)), [['提示t40146'], ['彈窗t40146@s']])
        })

    })

    describe('面板', function() {

        let circle = (title, o = {}) => ({ title, points: [[23, 120]], ...o })
        let full = (o = {}) => genOpt(base, { pointSets: [circle('甲')], contourSets: [{ title: 'c', visible: true, points: [[23, 120, 0], [24, 120, 10], [24, 121, 20], [23, 121, 30]] }], panelLabels: {}, panelBaseMaps: { baseMaps: base }, ...o })
        //頁面內之工具, 各面板之元素
        let panelTools = () => {
            window.panels = () => {
                let one = (s) => document.querySelector(s)
                let up = (el) => el && el.closest('.leaflet-control')
                let labels = [...document.querySelectorAll('.clsPanel table')].map((e) => e.closest('.clsPanel')).find((e) => /Longitude|Latitude|Zoom/.test(e.textContent))
                return {
                    panelZoom: one('.leaflet-control-zoom'),
                    panelScale: one('.leaflet-control-scale'),
                    panelBaseMaps: up(one('.clsPanel input[type=radio]')),
                    panelItems: up(one('.clsPanel input[type=checkbox]')),
                    panelCompassRose: up(one('.clsPanel img')),
                    panelLabels: up(labels),
                    panelLegends: up(one('.clsPanel div[style*="nowrap"]')),
                }
            }
        }
        let where = () => {
            let r = {}
            for (let [k, el] of Object.entries(window.panels())) r[k] = el ? [...el.parentNode.classList].map((c) => c.replace('leaflet-', '')).join('') : null
            return r
        }
        let openPanel = () => open(full(), { init: [[panelTools]] })
        let pos0 = { panelZoom: 'bottomleft', panelScale: 'bottomright', panelBaseMaps: 'topleft', panelItems: 'topleft', panelCompassRose: null, panelLabels: 'topright', panelLegends: 'bottomright' }

        it('OP1 七個面板之 show 與 position: 未給、null、無效值皆取預設; 有效值照用; 面板設定不是物件(含類別實例)者視為未給', async function() {
            let x = await openPanel()
            await x.same(where, pos0, '未給')
            let all = (v) => Object.fromEntries(Object.keys(pos0).map((k) => [k, k === 'panelBaseMaps' && v && v.constructor === Object ? { ...v, baseMaps: base } : v]))
            for (let v of [undefined, null, 'false', 0, 1, {}]) {
                await x.mount(full(all({ show: v, position: v })))
                await x.same(where, pos0, `show、position=${show(v)}`)
            }
            for (let v of ['abc', 'topLeft', '']) {
                await x.mount(full(all({ position: v })))
                await x.same(where, pos0, `position=${show(v)}`)
            }
            for (let v of ['topright', 'bottomleft', 'topleft', 'bottomright']) {
                await x.mount(full(all({ show: true, position: v })))
                await x.same(where, Object.fromEntries(Object.keys(pos0).map((k) => [k, v])), `position=${v}`)
            }
            await x.mount(full(all({ show: false })))
            await x.same(where, Object.fromEntries(Object.keys(pos0).map((k) => [k, null])), 'show=false')
            //執行期改為null即回到預設
            await x.run(() => {
                for (let k of ['panelZoom', 'panelScale', 'panelItems', 'panelLabels', 'panelLegends', 'panelCompassRose']) window.vm.opt[k] = null
                window.vm.opt.panelBaseMaps.show = null
            })
            await x.same(where, pos0, '執行期改為 null')
            for (let v of [null, 'abc', 5, []]) {
                await x.mount(full({ ...all(v), panelBaseMaps: { baseMaps: base } }))
                await x.same(where, pos0, `面板設定=${show(v)}`)
            }
        })

        it('OP2 四個面板之寬高: 有效者(含 0、小數、數字字串)寫為 px, 無效者不寫樣式, 圖例面板之 maxWidth 預設 300', async function() {
            let x = await openPanel()
            let keys = ['width', 'maxWidth', 'height', 'maxHeight']
            let read = () => {
                let els = window.panels()
                let r = {}
                for (let k of ['panelBaseMaps', 'panelItems', 'panelLabels', 'panelLegends']) r[k] = els[k] && ['width', 'maxWidth', 'height', 'maxHeight'].map((s) => els[k].querySelector('div[style*="overflow"]').style[s]).join()
                return r
            }
            let set = (v) => {
                let o = Object.fromEntries(keys.map((k) => [k, v]))
                return full({ panelBaseMaps: { baseMaps: base, ...o }, panelItems: o, panelLabels: o, panelLegends: o })
            }
            let same = (s, t = s) => ({ panelBaseMaps: s, panelItems: s, panelLabels: s, panelLegends: t })
            for (let [v, s] of [[200, '200px'], ['200', '200px'], [120.5, '120.5px'], [0, '0px']]) {
                await x.mount(set(v))
                await x.same(read, same(Array(4).fill(s).join()), show(v))
            }
            for (let v of [undefined, null, NaN, Infinity, -200, '0x20', '20px', '', true, []]) {
                await x.mount(set(v))
                await x.same(read, same(',,,', ',300px,,'), show(v))
            }
        })

        it('OP3 羅盤尺寸與圖標、stopWheel、座標面板之文字與 useItems: 有效者照用, 無效者取預設', async function() {
            let x = await openPanel()
            let compass = () => {
                let el = document.querySelector('.clsPanel img')
                return el && [el.style.width, el.style.height, el.getBoundingClientRect().width]
            }
            for (let [v, n] of [[80, 80], ['64', 64], [50.5, 50.5], [0, 0], ...[NaN, Infinity, -5, '0x20', '', null, undefined, true].map((v) => [v, 120])]) {
                await x.mount(full({ panelCompassRose: { show: true, size: v } }))
                await x.same(compass, [`${n}px`, `${n}px`, n], show(v))
            }
            let src = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E'
            for (let [o, b] of [[{ iconSrc: src }, true], [{ iconSrcDark: src }, true], [{ iconSrc: 5, iconSrcDark: null, iconSrcLight: '' }, false]]) {
                await x.mount(full({ panelCompassRose: { show: true, ...o } }))
                await x.same((s) => {
                    let el = document.querySelector('.clsPanel img')
                    return el && [el.src === s, el.src.startsWith('data:image')]
                }, [b, true], JSON.stringify(o), src)
            }
            let labels = () => {
                let els = window.panels()
                return els.panelLabels && [...els.panelLabels.querySelectorAll('tr')].map((e) => e.cells[0].textContent.trim()).join()
            }
            for (let [o, want] of [[{}, 'Longitude,Latitude,Zoom'], [{ useItems: ['zoom', 'lat'] }, 'Zoom,Latitude'], [{ title: '甲', useItems: ['title', 'style', 'lat', null] }, 'Latitude'], [{ useItems: 'zoom' }, 'Longitude,Latitude,Zoom'], [{ useItems: null, lng: null, lat: 5, zoom: undefined, title: {} }, 'Longitude,Latitude,Zoom'], [{ lng: '經度 Longitude', lat: '' }, '經度 Longitude,,Zoom']]) {
                await x.mount(full({ panelLabels: o }))
                await x.same(labels, want, JSON.stringify(o))
            }
            //stopWheel: 只有true才攔下滾輪
            for (let [v, b] of [[true, true], [false, false], [null, false], ['true', false], [1, false]]) {
                await x.mount(full({ panelItems: { stopWheel: v }, panelLegends: { stopWheel: v }, panelBaseMaps: { baseMaps: base, stopWheel: v } }))
                await x.want(() => window.panels().panelLegends, (v) => Boolean(v))
                assert.deepEqual(await x.run(() => ['panelItems', 'panelLegends', 'panelBaseMaps'].map((k) => {
                    let n = 0
                    let f = () => n++
                    let c = window.map().getContainer()
                    c.addEventListener('wheel', f)
                    window.panels()[k].querySelector('div[style*="overflow"]').dispatchEvent(new WheelEvent('wheel', { bubbles: true }))
                    c.removeEventListener('wheel', f)
                    return n === 0
                })), [b, b, b], `stopWheel=${show(v)}`)
            }
        })

        it('OP4 圖層面板: 標題相同或未給之各列各自切換, 勾選與實際顯隱逐列一致', async function() {
            let x = await open(genOpt(base, {
                pointSets: [circle('同名'), circle('同名', { points: [[24, 121]] }), { points: [[25, 121]] }, { points: [[25, 122]] }],
                polylineSets: [{ title: '同名', latLngs: [[23, 119], [24, 119]], visible: false }],
            }))
            let state = () => x.run(() => [...document.querySelectorAll('.clsPanel input[type=checkbox]')].map((e) => e.checked))
            let drawn = () => x.run(() => [0, 1, 2, 3].map((k) => window.on(`pointSet-${k}-point-0`)).concat(window.on('polylineSet-0')))
            let want = [true, true, true, true, false]
            for (let k of [null, 1, 3, 4, 0, 1, 2]) {
                if (k !== null) {
                    //輪流點勾選框與其右之文字列
                    let box = x.page.locator('.clsPanel input[type=checkbox]').nth(k)
                    if (k % 2) await box.click()
                    else {
                        let b = await box.boundingBox()
                        await x.page.mouse.click(b.x + b.width + 8, b.y + 5)
                    }
                    want[k] = !want[k]
                }
                assert.deepEqual(await x.until(state, (v) => String(v) === String(want)), want, `點第 ${k} 列之勾選`)
                assert.deepEqual(await x.until(drawn, (v) => String(v) === String(want)), want, `點第 ${k} 列之圖層`)
            }
        })

        it('OP7 圖層面板: 同一輪內改變排序後依序點各列, 切換者為點選時所見之各列', async function() {
            let x = await open(genOpt(base, { pointSets: [circle('甲', { order: 1 }), circle('乙', { order: 2, points: [[24, 121]] }), circle('丙', { order: 3 })] }))
            await x.same(() => window.rows(), [['甲', true], ['乙', true], ['丙', true]])
            await x.run(() => {
                window.vm.opt.pointSets[0].order = 4
                let els = [...document.querySelectorAll('.clsPanel input[type=checkbox]')]
                els[0].click()
                els[1].click()
            })
            await x.same(() => window.rows(), [['乙', false], ['丙', true], ['甲', false]])
            assert.deepEqual(await x.run(() => window.vm.opt.pointSets.map((v) => v.visible !== false)), [false, false, true])
        })

        it('OP8 底圖面板: 點選後父層只改其他設定者保留所選; 父層重新指派清單(內容同原清單亦然)者以所給為準, 單選鈕與圖磚一致', async function() {
            let bms = ['a', 'b'].map((name, k) => ras({ name, url: `https://fx.test/r/${name}/{z}/{x}/{y}.png`, visible: k === 0 }))
            let x = await open(genOpt(bms))
            let state = () => {
                let tiles = Object.values(window.map()._layers).filter((l) => l._url).map((l) => l._url.split('/')[4])
                return [window.radios().filter((v) => v[1]).map((v) => v[0]), tiles]
            }
            await x.same(state, [['a'], ['a']], '初始')
            for (let i = 0; i < 2; i++) {
                await x.page.locator('.clsPanel input[type=radio]').nth(1).click()
                await x.same(state, [['b'], ['b']], '點選後')
                await x.run((v) => window.vm.$set(window.vm.opt.panelBaseMaps, 'position', v), i ? 'topleft' : 'topright')
                await x.page.waitForTimeout(200)
                await x.same(state, [['b'], ['b']], '改面板位置')
                await x.run((v) => {
                    window.vm.opt.panelBaseMaps.baseMaps = v
                }, bms)
                await x.same(state, [['a'], ['a']], '重新指派')
            }
        })

        it('OP9 圖層面板: 刪去前一組或於前插入後, 於畫面更新前點舊列, 切換者為所見之該組, 勾選與圖形一致', async function() {
            let sets = ['甲', '乙', '丙'].map((title, k) => circle(title, { points: [[23 + k * 0.3, 121]] }))
            for (let [f, want] of [
                [(v) => v.splice(0, 1), [['乙', false], ['丙', true]]],
                [(v) => v.unshift({ title: '新', visible: true, points: [[24, 122]] }), [['新', true], ['甲', true], ['乙', false], ['丙', true]]],
            ]) {
                let x = await open(genOpt(base, { pointSets: sets }))
                await x.same(() => window.rows().length, 3)
                await x.run(`(${f})(window.vm.opt.pointSets); document.querySelectorAll('.clsPanel input[type=checkbox]')[1].click()`)
                await x.same(() => window.rows(), want)
                await x.same(() => window.P().pointSets.map((v, k) => [v.title, window.on(`pointSet-${k}-point-0`)]), want, '圖形')
                await x.ctx.close()
            }
        })

        it('OP5 底圖面板: 同名者只選被點之一個; 初始多個 visible 者兩層皆畫而單選鈕選最後一個, 不改寫 opt, 點選後只留一個', async function() {
            let bms = [ras({ name: '同名', url: 'https://fx.test/r/a/{z}/{x}/{y}.png', visible: true }), ras({ name: '同名', url: 'https://fx.test/r/b/{z}/{x}/{y}.png', visible: true }), ras({ name: '丙', url: 'https://fx.test/r/c/{z}/{x}/{y}.png' })]
            let x = await open(genOpt(bms))
            let state = () => x.run(() => {
                let urls = Object.values(window.map()._layers).filter((l) => l._url).map((l) => l._url.split('/')[4])
                return [window.radios().map((v) => v[1]), urls]
            })
            let same = async (want, msg) => assert.deepEqual(await x.until(state, (v) => JSON.stringify(v) === JSON.stringify(want)), want, msg)
            await same([[false, true, false], ['a', 'b']], '初始')
            assert.deepEqual(await x.run(() => window.vm.opt.panelBaseMaps.baseMaps.map((v) => v.visible)), [true, true, false])
            for (let [k, name] of [[0, 'a'], [1, 'b'], [2, 'c'], [2, 'c'], [0, 'a']]) {
                await x.page.locator('.clsPanel input[type=radio]').nth(k).click()
                await same([[0, 1, 2].map((v) => v === k), [name]], `點第 ${k} 個`)
            }
        })

        it('OP6 執行期於同一輪內開關各面板並增減底圖與圖層: 面板、底圖、圖形與直接以該設定掛載者相同', async function() {
            let bms = (names) => names.map((name, k) => ras({ name, url: `https://fx.test/r/${name}/{z}/{x}/{y}.png`, visible: k === 0 }))
            let KS = Object.keys(pos0)
            //各階段: 顯示之面板、底圖、點圖層數
            let steps = [[KS, 'ab', 1], [[], '', 0], [KS, 'abc', 2], [KS.slice(0, 3), '', 1], [KS.slice(3), 'c', 0], [['panelCompassRose'], '', 2], [KS, 'a', 1], [['panelZoom', 'panelLegends'], 'ab', 0], [[], 'ab', 1], [KS, '', 1]]
            let mk = ([ks, bm, n]) => {
                let o = Object.fromEntries(KS.map((k) => [k, { show: ks.includes(k) }]))
                return full({ ...o, panelBaseMaps: { ...o.panelBaseMaps, baseMaps: bms([...bm]) }, pointSets: Array(n).fill(0).map((v, k) => circle(`點${k}`, { visible: true })) })
            }
            let state = () => ({
                panels: Object.entries(window.panels()).filter(([k, el]) => el).map(([k]) => k),
                radios: window.radios(),
                rows: window.rows(),
                tiles: Object.values(window.map()._layers).filter((l) => l._url).map((l) => l._url.split('/')[4]),
                circle: window.shapes().circle,
                controls: document.querySelectorAll('.leaflet-control').length,
            })
            let x = await openPanel()
            let wants = steps.map(([ks, bm, n]) => {
                let panels = KS.filter((k) => ks.includes(k) && (k !== 'panelBaseMaps' || bm !== ''))
                return {
                    panels,
                    radios: panels.includes('panelBaseMaps') ? [...bm].map((v, k) => [v, k === 0]) : [],
                    rows: panels.includes('panelItems') ? [...Array(n).fill(0).map((v, k) => [`點${k}`, true]), ['c', true]] : [],
                    tiles: [...bm].slice(0, 1),
                    circle: n,
                    controls: panels.length + 1, //含來源標示
                }
            })
            for (let [k, v] of steps.entries()) {
                await x.mount(mk(v))
                await x.same(state, wants[k], `直接掛載 第 ${k} 階段`)
            }
            await x.mount(mk(steps[0]))
            for (let [k, v] of steps.entries()) {
                await x.run((v) => {
                    window.vm.opt = v
                }, mk(v))
                await x.same(state, wants[k], `執行期 第 ${k} 階段`)
            }
        })

    })

    describe('底圖清單與來源標示', function() {

        let nReq = (x) => x.reqs.length

        it('OB1 無底圖: 給空陣列(或元素皆不是物件)即無任何底圖圖層、不顯示底圖面板、不請求任何資源, 其他圖層與面板照常; 羅盤為深色', async function() {
            let dark = null
            for (let bms of [base, [], [null, 'abc', 5]]) {
                let x = await open(genOpt(bms, { panelCompassRose: { show: true }, pointSets: [{ title: '點', visible: true, points: [[23.5, 121.1]] }] }), { opt: genOpt(bms) })
                await x.same(() => [window.shapes().circle, window.rows()], [1, [['點', true]]])
                await x.page.waitForTimeout(300)
                let r = await x.run(() => [document.querySelectorAll('.leaflet-tile, .leaflet-gl-layer').length > 0, document.querySelectorAll('.clsPanel input[type=radio]').length, document.querySelector('.clsPanel img').src])
                dark = dark || r[2]
                if (bms !== base) {
                    assert.deepEqual(r, [false, 0, dark], show(bms))
                    assert.equal(nReq(x), 0, `${show(bms)} 之請求數`)
                    await x.drag(-80, 0)
                    await x.page.waitForTimeout(150)
                    assert.equal(nReq(x), 0)
                }
                else assert.deepEqual(r.slice(0, 2), [true, 1])
            }
        })

        it('OB2 執行期逐次改變清單: 空陣列即移除底圖, 未給或非陣列沿用現行清單(含空清單與使用者之選取), 再給清單即恢復', async function() {
            let two = [ras({ name: 'A', url: 'https://fx.test/r/a/{z}/{x}/{y}.png', visible: true }), ras({ name: 'B', url: 'https://fx.test/r/b/{z}/{x}/{y}.png' })]
            let x = await open(genOpt(two))
            let state = () => x.run(() => [window.radios(), Object.values(window.map()._layers).filter((l) => l._url).map((l) => l._url.split('/')[4])])
            let same = async (want, msg) => assert.deepEqual(await x.until(state, (v) => JSON.stringify(v) === JSON.stringify(want)), want, msg)
            let set = (v) => x.run((v) => {
                window.vm.$set(window.vm.opt, 'panelBaseMaps', v)
            }, v)
            let b = [[['A', false], ['B', true]], ['b']]
            await same([[['A', true], ['B', false]], ['a']], '初始')
            await x.pick('B')
            await same(b, '選 B')
            for (let v of [{}, null, undefined, { baseMaps: null }, { baseMaps: 'abc' }, { show: true }]) {
                await set(v)
                await x.run(() => window.vm.$nextTick())
                await same(b, `沿用 ${show(v)}`)
            }
            await set({ baseMaps: [] })
            await same([[], []], '改為空陣列')
            for (let v of [{}, null, { baseMaps: undefined }]) {
                await set(v)
                await x.run(() => window.vm.$nextTick())
                await same([[], []], `空清單沿用 ${show(v)}`)
            }
            await set({ baseMaps: [null, ...two] })
            await same([[['A', true], ['B', false]], ['a']], '再給清單')
            await x.pick('B')
            await same(b, '元素不是物件者略過後之索引')
        })

        it('OB3 初始即未給清單者用內建清單並顯示面板', async function() {
            let x = await open(genOpt([], { panelBaseMaps: {} }), {
                opt: genOpt([]),
                route: async (r) => {
                    await r.abort()
                    return true
                }
            })
            let n = await x.want(() => window.radios().length, (v) => v > 0)
            assert.ok(n > 1, `內建底圖 ${n} 個`)
        })

        it('OB4 同一輪內換掉、縮短、就地改清單後立即點面板: 以新清單為準, 不把舊清單之選取套到新清單', async function() {
            let mk = (names, on) => names.map((name, k) => ras({ name, url: `https://fx.test/r/${name}/{z}/{x}/{y}.png`, visible: k === on }))
            let x = await open(genOpt(mk(['a', 'b'], 0)))
            let state = () => x.run(() => [window.radios(), Object.values(window.map()._layers).filter((l) => l._url).map((l) => l._url.split('/')[4])])
            let same = async (want, msg) => assert.deepEqual(await x.until(state, (v) => JSON.stringify(v) === JSON.stringify(want)), want, msg)
            let click = (v, ind) => x.run(([v, ind]) => {
                window.vm.opt.panelBaseMaps.baseMaps = v
                document.querySelectorAll('.clsPanel input[type=radio]')[ind].click()
            }, [v, ind])
            await same([[['a', true], ['b', false]], ['a']], '初始')
            await click(mk(['c', 'd', 'e'], 0), 1)
            await same([[['c', false], ['d', true], ['e', false]], ['d']], '換掉後點第 2 個')
            await click(mk(['f'], 0), 2)
            await same([[['f', true]], ['f']], '新清單較短')
            await click(mk(['a', 'b'], 1), 0)
            await same([[['a', true], ['b', false]], ['a']], '換掉後點第 1 個')
            await x.run(() => {
                window.vm.opt.panelBaseMaps.baseMaps[1].name = 'b2'
                document.querySelectorAll('.clsPanel input[type=radio]')[1].click()
            })
            await same([[['a', false], ['b2', true]], ['b']], '就地改名')
        })

        it('OB5 attrib-height: 高度改變時送出 px; 初始為 0 者不送, 同一輪只送最後一次, 處理函數又改變高度者於其後補送而不致無限, 銷毀後不送, 無 ResizeObserver 錯誤', async function() {
            let long = (n) => Array(n).fill('資料來源標示').join(' ')
            let bm = (attribution) => [ras({ visible: true, attribution })]
            let openHs = (pg = {}) => open(null, {
                opt: genOpt([]),
                page: { w: 400, attrs: '@attrib-height="(h) => $root.got(h)"', tail: '<script>Vue.prototype.got = (h) => window.got(h)</script>', ...pg },
                init: [[() => {
                    window.__hs = []
                    window.__act = null
                    window.got = (h) => {
                        window.__hs.push([h, document.querySelector('.leaflet-control-attribution').offsetHeight])
                        if (window.__act) window.__act(h)
                    }
                }]]
            })
            let x = await openHs()
            let hs = () => x.run(() => window.__hs)
            let real = () => x.run(() => document.querySelector('.leaflet-control-attribution').offsetHeight)
            let last = async (msg) => {
                let r = await x.until(async () => [(await hs()).at(-1), await real()], ([a, b]) => a && a[0] === b)
                assert.equal(r[0] && r[0][0], r[1], `${msg} 末次送出之高度等於實際高度`)
                return r[1]
            }
            let h0 = await last('初始')
            assert.ok(h0 > 0)
            assert.equal((await hs()).length, 1, '初始只送一次')
            //同一輪改多次只送最後一次
            await x.run((vs) => {
                for (let v of vs) window.vm.opt.panelBaseMaps.baseMaps = v
            }, [bm(long(2)), bm(long(60)), bm(long(12))])
            let h1 = await last('換底圖')
            assert.ok(h1 > h0, `${h0} → ${h1}`)
            //窄化容器使換行
            await x.run(() => {
                document.querySelector('.box').style.width = '220px'
            })
            assert.ok(await last('容器變窄') > h1)
            let all = await hs()
            assert.ok(all.every(([a, b], k) => a === b && (k === 0 || a !== all[k - 1][0])), `每次皆與實際相同且不重複 ${JSON.stringify(all)}`)
            //處理函數使高度又改變: 第一次收到即改寬, 改回原高度亦須補送
            await x.run(() => {
                window.__hs = []
                window.__act = () => {
                    window.__act = null
                    document.querySelector('.box').style.width = '220px'
                }
                document.querySelector('.box').style.width = '400px'
            })
            assert.ok(await x.until(async () => (await hs()).length, (n) => n >= 2) >= 2, '補送')
            await last('處理函數改變高度')
            //處理函數每次都改變高度: 每次重繪至多一次
            let n = await x.run(async () => {
                window.__hs = []
                let b = false
                window.__act = () => {
                    b = !b
                    document.querySelector('.box').style.width = b ? '220px' : '400px'
                }
                document.querySelector('.box').style.width = '400px'
                let frames = 0
                let t0 = performance.now()
                await new Promise((resolve) => {
                    let f = () => {
                        frames++
                        if (performance.now() - t0 > 600) resolve()
                        else requestAnimationFrame(f)
                    }
                    requestAnimationFrame(f)
                })
                window.__act = null
                return [window.__hs.length, frames]
            })
            assert.ok(n[0] >= 2 && n[0] <= n[1] + 2, `送出 ${n[0]} 次, 重繪 ${n[1]} 次`)
            await last('停止改變')
            //只改地圖高度, 來源標示之高度不變: 不重複送出
            await x.run(() => {
                window.__hs = []
                document.querySelector('.box').style.height = '500px'
            })
            await x.page.waitForTimeout(200)
            assert.deepEqual(await hs(), [], '高度不變者不送')
            //尺寸監看通知後、送出前高度又變, 而處理函數改回所通知時之高度: 監看不會再通知, 仍須補送
            let r = await x.run(async () => {
                let box = document.querySelector('.box')
                let el = document.querySelector('.leaflet-control-attribution')
                box.style.width = '400px'
                await window.wait(200)
                window.__hs = []
                window.__act = () => {
                    window.__act = null
                    box.style.width = '220px'
                }
                await new Promise((resolve) => requestAnimationFrame(() => {
                    box.style.width = '220px'
                    setTimeout(() => {
                        box.style.width = '290px'
                        resolve()
                    }, 0)
                }))
                await window.wait(200)
                return [window.__hs.map((v) => v[0]), el.offsetHeight]
            })
            assert.equal(r[0].length, 2, `先送途中之高度再補送 ${JSON.stringify(r)}`)
            assert.notEqual(r[0][0], r[1], '途中之高度與最後不同')
            assert.equal(r[0][1], r[1], '補送者為最後之高度')
            //尚有未送出者時銷毀, 其後不再送出; 元件銷毀時已解除其事件監聽, 故記錄元件所發出者, 並分開記錄銷毀前後
            for (let [how, before] of [['待送出', 0], ['待下一次重繪', 1], ['處理函數內', 1]]) {
                x = await openHs()
                let h = await last(how)
                await x.run((v) => {
                    window.vm.opt.panelBaseMaps.baseMaps = v
                }, bm(long(12)))
                assert.ok(await x.until(real, (v) => v > h) > h && await last(how) > h, how)
                let r = await x.run(async (how) => {
                    let m = window.P()
                    let box = document.querySelector('.box')
                    let el = document.querySelector('.leaflet-control-attribution')
                    let h0 = el.offsetHeight
                    let r = { before: 0, after: 0 }
                    let emit = m.$emit
                    m.$emit = (...a) => {
                        if (a[0] === 'attrib-height') r[m._isBeingDestroyed ? 'after' : 'before']++
                        return emit.apply(m, a)
                    }
                    let hide = () => {
                        window.vm.show = false
                    }
                    if (how === '待送出') { //於元件之尺寸監看之後收到同一次通知, 此時元件已排定送出
                        new ResizeObserver(() => {
                            if (el.offsetHeight !== h0) hide()
                        }).observe(el)
                    }
                    else {
                        window.__act = () => {
                            window.__act = null
                            box.style.width = '400px'
                            if (how === '處理函數內') m.$destroy()
                            else hide()
                        }
                    }
                    box.style.width = '220px'
                    await window.until(() => m._isBeingDestroyed)
                    await window.wait(300)
                    return { ...r, destroyed: m._isDestroyed }
                }, how)
                assert.deepEqual(r, { before, after: 0, destroyed: true }, how)
            }
            //初始為0者不送, 其後出現才送
            x = await openHs({ head: '<style id="hide">.leaflet-control-attribution{display:none}</style>' })
            await x.page.waitForTimeout(400)
            assert.deepEqual([await real(), await hs()], [0, []], '初始為 0')
            await x.run(() => document.querySelector('#hide').remove())
            assert.ok(await last('出現') > 0)
        })

        it('OB7 網址頭尾之空白(含全形空白、BOM)於載入前去除: 底圖、影像、圖標、羅盤; 只有空白之底圖網址視為無效而警告', async function() {
            let svg = (c) => `data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2230%22 height=%2230%22%3E%3Crect width=%2230%22 height=%2230%22 fill=%22${c}%22/%3E%3C/svg%3E`
            let pad = (v) => `\ufeff \u3000${v} \n`
            let url = 'https://fx.test/r/a/{z}/{x}/{y}.png'
            let x = await open(genOpt([ras({ name: '甲', url: pad(url), visible: true }), ras({ name: '乙', url: ' \ufeff' })], {
                imageSets: [{ title: '影像', visible: true, image: { url: pad(svg('red')), latMin: 23, latMax: 24, lngMin: 120, lngMax: 121 } }],
                pointSets: [{ title: '點', visible: true, type: 'icon', iconSrc: pad(svg('blue')), iconSize: [30, 30], iconAnchor: [15, 15], points: [[23, 121.5]] }],
                panelCompassRose: { show: true, iconSrc: pad(svg('green')) },
            }))
            await x.same(() => ({
                tile: Object.values(window.map()._layers).filter((l) => l._url && l.getTileSize).map((l) => l._url),
                image: document.querySelector('.leaflet-image-layer')?.getAttribute('src'),
                icon: document.querySelector('.leaflet-marker-icon')?.getAttribute('src'),
                rose: document.querySelector('.clsPanel img')?.getAttribute('src'),
            }), { tile: [url], image: svg('red'), icon: svg('blue'), rose: svg('green') })
            assert.ok(await x.until(() => x.nReq('https://fx.test/r/a/'), (n) => n > 0) > 0, '圖磚已要求')
            assert.deepEqual(x.reqs.filter((v) => !v.startsWith('https://fx.test/r/')), [], '只有空白之網址不得發出請求')
            assert.deepEqual(x.warns(), ['[w-leaflet-vue] invalid panelBaseMaps.baseMaps[1].url: must be a non-empty string, no layer is created for this base map'])
        })

        it('OB6 底圖各欄位無效者取預設: 網址無效者保留面板列而不建立圖層, 並以其於所給清單之序號警告一次, 其他底圖、圖層與面板照常; 面板之選取與圖層之顯示一致; 不改寫 opt', async function() {
            let x = await open()
            let url = (k) => `https://fx.test/r/${k}/{z}/{x}/{y}.png`
            let warn = (k) => `[w-leaflet-vue] invalid panelBaseMaps.baseMaps[${k}].url: must be a non-empty string, no layer is created for this base map`
            let state = () => ({ radios: window.radios(), tiles: Object.values(window.map()._layers).filter((l) => '_url' in l).map((l) => [l._url.split('/')[4], l.options.opacity]), circle: window.shapes().circle })
            let check = async (bms, [radios, tiles], warns, msg) => {
                x.msgs.length = 0
                await x.mount(genOpt(bms, { pointSets: [{ title: '點', visible: true, points: [[23, 120]] }] }))
                let bms0 = await x.run(() => JSON.stringify(window.vm.opt.panelBaseMaps.baseMaps))
                await x.same(state, { radios, tiles, circle: 1 }, msg)
                assert.deepEqual(x.warns(), warns, msg)
                assert.equal(await x.run(() => JSON.stringify(window.vm.opt.panelBaseMaps.baseMaps)), bms0, `${msg} 不改寫`)
            }
            let good = ras({ name: '好', url: url('a'), visible: true })
            for (let type of [undefined, 'wms', 'style']) {
                for (let v of [undefined, null, '', 5, {}, ['a']]) {
                    let bad = { name: '壞', type, url: v, visible: true }
                    await check([null, bad, good], [[['壞', false], ['好', true]], [['a', 1]]], [warn(1)], `type=${type} url=${show(v)}`)
                }
            }
            await check([{ name: '壞' }, { name: '壞2', visible: true }], [[['壞', false], ['壞2', true]], []], [warn(0), warn(1)], '皆無網址')
            //點選無網址者, 再點選其他
            await check([good, { name: '壞' }], [[['好', true], ['壞', false]], [['a', 1]]], [warn(1)], '點選前')
            for (let [k, want] of [[1, [[['好', false], ['壞', true]], []]], [0, [[['好', true], ['壞', false]], [['a', 1]]]]]) {
                await x.page.locator('.clsPanel input[type=radio]').nth(k).click()
                await x.same(state, { radios: want[0], tiles: want[1], circle: 1 }, `點第 ${k} 個`)
            }
            //執行期補上網址, 再改為無效則再警告
            await x.run((v) => {
                window.vm.opt.panelBaseMaps.baseMaps = v
            }, [ras({ name: '壞', url: url('b'), visible: true })])
            await x.same(state, { radios: [['壞', true]], tiles: [['b', 1]], circle: 1 }, '補上網址')
            assert.equal(x.warns().length, 1)
            await x.run(() => {
                window.vm.opt.panelBaseMaps.baseMaps[0].url = 5
            })
            await x.same(state, { radios: [['壞', true]], tiles: [], circle: 1 }, '改為無效')
            assert.deepEqual(x.warns(), [warn(1), warn(0)])

            //其餘欄位, 皆不警告
            let one = (o) => [ras({ name: '甲', url: url('c'), visible: true, ...o })]
            for (let [v, want] of [[0.5, 0.5], ['0.5', 0.5], [0, 0], ...[undefined, null, -1, 1.5, NaN, 'abc', '', {}, true].map((v) => [v, 1])]) await check(one({ opacity: v }), [[['甲', true]], [['c', want]]], [], `opacity=${show(v)}`)
            for (let v of [undefined, null, 5, {}, ['a'], true]) await check(one({ name: v }), [[['', true]], [['c', 1]]], [], `name=${show(v)}`)
            for (let v of [undefined, null, 5, {}, 'abc', 'WMS']) await check(one({ type: v }), [[['甲', true]], [['c', 1]]], [], `type=${show(v)}`)
            for (let v of [undefined, null, 1, 'true', {}]) await check(one({ visible: v }), [[['甲', false]], []], [], `visible=${show(v)}`)
            for (let v of [undefined, null, 5, {}, ['a']]) {
                await check(one({ type: 'wms', url: url('w'), layers: v }), [[['甲', true]], [['w', 1]]], [], `layers=${show(v)}`)
                assert.equal(await x.run(() => Object.values(window.map()._layers).find((l) => l.wmsParams).wmsParams.layers), '', `layers=${show(v)}`)
            }
        })

    })

})
