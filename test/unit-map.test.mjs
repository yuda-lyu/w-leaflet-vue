//unit: 視野之寫回、底圖面板之選取、圖層面板各列之對應、文字之顯示(規則帳本 rulebook_data.md V5、V7、N1、N5、S3、S4, rulebook_basemap.md B16、B17), 於node內以最小DOM替身掛載主元件
//  父層給opt之各種方式: 父層資料、凍結或唯讀者、模板內之物件字面值(每次重繪皆為新物件)
//  真滑鼠、畫面與實際載入之網址由e2e-opts.test.mjs之OV15、OV16、OP8、OP9、ON13、OB7驗證
import assert from 'assert/strict'
import v8 from 'v8'
import vm from 'vm'
import * as setOpts from '../src/js/setOpts.mjs'
import { initUnitMap } from './tools/unitMap.mjs'


let u = null
let x = null
let readonly = null
let warns = []
let warn = console.warn
//三處相距皆逾一個畫面: 移動一次到位而沒有平移動畫
let C0 = [23.5, 121]
let C1 = [32, 132]
let C2 = [15, 110]

//視野: [緯度, 經度, 層級], 取至小數後2位(地圖以整數像素定位)
let at = () => [x.map.getCenter().lat, x.map.getCenter().lng, x.map.getZoom()].map((v) => Math.round(v * 100) / 100)

//pan, 使用者移動地圖; vue2-leaflet延後才送出update:zoom、update:center、update:bounds, 等到最後一個
let pan = async (c, z) => {
    let done = new Promise((resolve) => x.m.$refs.lmap.$once('update:bounds', resolve))
    x.map.setView(c, z, { animate: false })
    await done
    await x.flush()
}

//openBy, 父層以getOpt之回傳值為opt, 每次重繪皆重新取得; 改data之n即重繪
let openBy = (getOpt, data = {}) => u.open({}, undefined, {
    data: () => ({ show: true, ext: '', opt: {}, n: 0, ...data }),
    methods: {
        getOpt() {
            return { k: this.n, panelBaseMaps: { baseMaps: [] }, ...getOpt.call(this) }
        },
    },
})


describe('unit-map', function() {

    before(async function() {
        console.warn = (...a) => warns.push(a.join(' '))
        u = await initUnitMap(process.env.UNIT_CMP) //給改前版主元件之網址即以改前版執行
        readonly = (await import('vue')).readonly //須後於DOM替身: Vue於匯入時判定是否為瀏覽器
    })
    after(function() {
        u.restore()
        console.warn = warn
    })
    beforeEach(function() {
        warns = []
    })
    afterEach(function() {
        let errs = u.errs.splice(0)
        if (x) x.close()
        x = null
        errs.push(...u.errs.splice(0))
        assert.deepEqual(errs.map((e) => e.message), [], '全程(含卸載)無例外與警告')
    })


    describe('視野之寫回', function() {

        it('UW1 未宣告 center、zoom 者: 移動地圖後寫入 opt 且父層得知, 其後再寫入亦同; 只缺一個者另一個照常', async function() {
            for (let opt of [{}, { center: C0 }, { zoom: 7 }]) {
                x = await u.open(opt)
                let hits = []
                x.vm.$watch(() => x.vm.opt.center, (v) => hits.push(['center', ...v]))
                x.vm.$watch(() => x.vm.opt.zoom, (v) => hits.push(['zoom', v]))
                for (let [c, z] of [[C1, 9], [C2, 8]]) {
                    hits = []
                    await pan(c, z)
                    let r = hits.map((v) => (v[0] === 'center' ? ['center', ...v.slice(1).map((t) => Math.round(t * 100) / 100)] : v)).sort()
                    assert.deepEqual(r, [['center', ...c], ['zoom', z]], Object.keys(opt).join())
                    assert.deepEqual(at(), [...c, z])
                }
                x.close()
            }
        })

        it('UW2 不可寫入之 opt(凍結、不可擴充而缺鍵、唯讀鍵、readonly 所得者): 移動地圖後不拋錯亦不警告, opt 不變, 地圖停在使用者移至之處; 可寫之鍵照常寫入', async function() {
            let base = () => ({ center: [...C0], zoom: 7, panelBaseMaps: { baseMaps: [] } })
            let lack = Object.preventExtensions({ zoom: 7, panelBaseMaps: { baseMaps: [] } })
            for (let [name, opt, want] of [
                ['凍結', Object.freeze(base()), [C0, 7]],
                ['不可擴充而缺 center', lack, [undefined, 9]],
                ['center 為唯讀鍵', Object.defineProperty(base(), 'center', { value: C0, writable: false, enumerable: true, configurable: false }), [C0, 9]],
                ['zoom 只有讀取函數', Object.defineProperty(base(), 'zoom', { get: () => 7, enumerable: true, configurable: false }), [C1, 7]],
                ['readonly 所得者', readonly(base()), [C0, 7]],
            ]) {
                x = await u.open({}, undefined, { data: () => ({ show: true, ext: '', opt }) })
                await pan(C1, 9)
                assert.deepEqual([opt.center && opt.center.map((v) => Math.round(v * 100) / 100), opt.zoom], want, name)
                assert.deepEqual(at(), [...C1, 9], name)
                assert.deepEqual([u.errs.map((e) => e.message), warns], [[], []], name)
                x.close()
            }
        })

        it('UW3 不可寫入者其後換成內容相同之新 opt: 地圖不移動; center 或 zoom 與上次所給不同者才移動, 只改一個者另一個維持地圖現況; 給回原值者移回', async function() {
            x = await u.open({}, undefined, { data: () => ({ show: true, ext: '', opt: Object.freeze({ center: C0, zoom: 7, panelBaseMaps: { baseMaps: [] } }) }) })
            let give = async (center, zoom, k) => {
                x.vm.opt = Object.freeze({ center, zoom, k, panelBaseMaps: { baseMaps: [] } })
                await x.flush()
                return at()
            }
            await pan(C1, 9)
            assert.deepEqual(await give([...C0], 7, 1), [...C1, 9], '內容相同')
            assert.deepEqual(await give([...C0], '7', 2), [...C1, 9], '寫法不同而值相同')
            assert.deepEqual(await give(C0, 8, 3), [...C1, 8], '只改 zoom')
            await pan(C1, 9)
            assert.deepEqual(await give(C2, 8, 4), [...C2, 9], '只改 center')
            await pan(C1, 9)
            assert.deepEqual(await give(C0, 7, 5), [...C0, 7], '給回最初之值')
        })

        it('UW4 模板內之物件字面值: 移動地圖後父層重繪不移回; 所給之 center 或 zoom 改變者到位; 其後移動再重繪仍不移回', async function() {
            for (let lack of [false, true]) {
                x = await openBy(function() {
                    return lack && !this.c ? {} : { center: [...this.c], zoom: this.z }
                }, { c: lack ? null : C0, z: 7 })
                let redraw = async (o = {}) => {
                    Object.assign(x.vm, { n: x.vm.n + 1 }, o)
                    await x.flush()
                    return at()
                }
                await pan(C1, 9)
                assert.deepEqual([await redraw(), await redraw()], [[...C1, 9], [...C1, 9]])
                assert.deepEqual(await redraw({ c: C2, z: 8 }), [...C2, 8])
                await pan(C1, 9)
                assert.deepEqual(await redraw(), [...C1, 9])
                assert.deepEqual(await redraw({ z: 10 }), [...C1, 10])
                x.close()
            }
        })

        it('UW5 父層資料內之 opt: 寫回後再給最初之值者移回; 只改其他鍵者不移動; 整個 opt 換新而 center、zoom 同現況者不移動', async function() {
            x = await u.open({ center: C0, zoom: 7 })
            await pan(C1, 9)
            await x.set((opt) => x.vm.$set(opt, 'panelZoom', { show: false }))
            assert.deepEqual(at(), [...C1, 9])
            await x.set((opt, vm) => {
                vm.opt = { ...opt, center: [...opt.center] }
            })
            assert.deepEqual(at(), [...C1, 9])
            await x.set((opt) => {
                opt.center = [...C0]
            })
            assert.deepEqual(at(), [...C0, 9], '只給 center')
            await pan(C1, 8)
            await x.set((opt, vm) => {
                vm.opt = { center: C0, zoom: 7, panelBaseMaps: { baseMaps: [] } }
            })
            assert.deepEqual(at(), [...C0, 7], '整個換新')
        })

        it('UW8 所給之 center、zoom 與上次不同而與地圖現況相同者不要求移動: 使用者拖曳途中收到者, 放開後不被拉回', async function() {
            let give = (center, zoom) => Object.freeze({ center, zoom, panelBaseMaps: { baseMaps: [] } })
            x = await u.open({}, undefined, { data: () => ({ show: true, ext: '', opt: give(C0, 7) }) })
            await pan(C1, 9)
            let c = x.map.getCenter()
            //拖曳途中: Leaflet以dragging.moving()回報
            x.map.dragging.moving = () => true
            x.vm.opt = give([c.lat, c.lng], 9)
            await x.flush()
            x.map.setView(C2, 9, { animate: false })
            delete x.map.dragging.moving
            x.map.fire('moveend')
            await new Promise((resolve) => setTimeout(resolve, 5)) //補做者以0毫秒之計時器排定, 先於此執行
            assert.deepEqual(at(), [...C2, 9])
        })

        it('UW6 canWrite: 唯讀之鍵(含繼承者)、沒有寫入函數之存取器、不可擴充而無此鍵者為 false, 且與實際寫入是否拋錯一致; 凍結者、readonly 所得者一律為 false', function() {
            let { canWrite } = setOpts
            let def = (d, o = {}) => Object.defineProperty(o, 'a', d)
            let get = () => 1
            let set = () => {}
            //bWrite, 直接寫入是否不拋錯; 凍結而有寫入函數者不拋錯
            for (let [name, o, want, bWrite = want] of [
                ['一般', { a: 1 }, true], ['未宣告', {}, true], ['無原型', Object.create(null), true],
                ['密封而有此鍵', Object.seal({ a: 1 }), true], ['密封而無此鍵', Object.seal({}), false], ['不可擴充而有此鍵', Object.preventExtensions({ a: 1 }), true], ['不可擴充而無此鍵', Object.preventExtensions({}), false],
                ['凍結', Object.freeze({ a: 1 }), false], ['唯讀', def({ value: 1 }), false], ['可寫', def({ value: 1, writable: true }), true],
                ['只有讀取函數', def({ get }), false], ['有寫入函數', def({ get, set }), true], ['凍結而有寫入函數', Object.freeze(def({ get, set })), false, true],
                ['密封而有寫入函數, 另有可寫之鍵', Object.seal(def({ get, set }, { b: 1 })), true], ['密封而只有存取器, 與凍結無從分辨', Object.seal(def({ get, set })), false, true],
                ['繼承唯讀', Object.create(def({ value: 1 })), false], ['繼承只有讀取函數', Object.create(def({ get })), false], ['繼承有寫入函數', Object.create(def({ get, set })), true], ['繼承可寫', Object.create({ a: 1 }), true],
                ['不可擴充而繼承可寫', Object.preventExtensions(Object.create({ a: 1 })), false], ['不可擴充而繼承有寫入函數, 另有可寫之鍵', Object.preventExtensions(Object.assign(Object.create(def({ get, set })), { b: 1 })), true],
                ['不可擴充而沒有自有鍵, 與凍結無從分辨', Object.preventExtensions(Object.create(def({ get, set }))), false, true], ['凍結而繼承有寫入函數', Object.freeze(Object.assign(Object.create(def({ get, set })), { b: 1 })), false, true],
                ['自有者可寫而繼承唯讀', def({ value: 1, writable: true }, Object.create(def({ value: 1 }))), true],
            ]) {
                assert.equal(canWrite(o, 'a'), want, name)
                let b = true
                try {
                    o.a = 2
                }
                catch (err) {
                    b = false
                }
                assert.equal(b, bWrite, `${name}: 實際寫入`)
            }
            assert.equal(canWrite(readonly({ a: 1 }), 'a'), false, 'readonly')
        })

        it('UW9 經 Vue 轉為響應式後才凍結之 opt: 移動地圖後不寫回亦不拋錯, 地圖停在使用者移至之處, 其後給予不同者才移動; 只密封者照常寫回', async function() {
            for (let [name, lock, want] of [['凍結', Object.freeze, [...C0, 7]], ['密封', Object.seal, [...C1, 9]]]) {
                x = await u.open({ center: [...C0], zoom: 7 })
                let { opt } = x.vm
                lock(opt)
                assert.deepEqual(['center', 'zoom'].map((key) => typeof Object.getOwnPropertyDescriptor(opt, key).set), ['function', 'function'], '前提: 仍有寫入函數')
                await pan(C1, 9)
                assert.deepEqual([...opt.center.map((v) => Math.round(v * 100) / 100), opt.zoom], want, name)
                assert.deepEqual(at(), [...C1, 9], name)
                await x.set((v, parent) => {
                    parent.opt = { center: [...C2], zoom: 8, panelBaseMaps: { baseMaps: [] } }
                })
                assert.deepEqual(at(), [...C2, 8], `${name}: 換成不同之 opt`)
                assert.deepEqual(warns, [], name)
                x.close()
            }
        })

        it('UW7 center、zoom 未給、為 null 或無效者各取預設 [23.5, 121.1] 與 7', async function() {
            for (let [center, zoom, want] of [
                [undefined, undefined, [23.5, 121.1, 7]], [null, null, [23.5, 121.1, 7]], [[24], 'abc', [23.5, 121.1, 7]], [[24, 'abc'], 0, [23.5, 121.1, 7]],
                [undefined, 9, [23.5, 121.1, 9]], [C1, undefined, [...C1, 7]],
            ]) {
                x = await u.open({ center, zoom })
                assert.deepEqual(at(), want, JSON.stringify([center, zoom]))
                x.close()
            }
        })

    })


    describe('底圖面板之選取', function() {

        //網址給空字串: 保留面板列而不建立圖層, DOM替身不繪圖磚
        let L = (v = 'A') => ['A', 'B', 'C'].map((name) => ({ name, url: '', visible: name === v }))
        let on = () => x.m.panelBaseMaps.baseMaps.filter((v) => v.visible).map((v) => v.name).join()
        let pick = async (k) => {
            x.m.selectBaseMap(k)
            await x.flush()
            assert.equal(on(), 'ABC'[k])
        }
        let literal = (f, data) => openBy(function() {
            return { panelBaseMaps: f.call(this) }
        }, data)

        //使用者改選B後, 使用端之各種給法與其後應顯示者
        let keeps = [
            ['改 opt 之其他鍵', (opt, vm) => vm.$set(opt, 'panelZoom', { show: false }), 'B'],
            ['就地改 panelBaseMaps 之其他鍵', (opt, vm) => vm.$set(opt.panelBaseMaps, 'position', 'topright'), 'B'],
            ['panelBaseMaps 換新而清單為同一陣列', (opt) => {
                opt.panelBaseMaps = { position: 'topright', baseMaps: opt.panelBaseMaps.baseMaps }
            }, 'B'],
            ['opt 換新而清單為同一陣列', (opt, vm) => {
                vm.opt = { panelBaseMaps: { baseMaps: opt.panelBaseMaps.baseMaps } }
            }, 'B'],
            ['移除清單', (opt, vm) => vm.$delete(opt.panelBaseMaps, 'baseMaps'), 'B'],
        ]
        let resets = [
            ['指派內容同原清單之新陣列', (opt) => {
                opt.panelBaseMaps.baseMaps = L()
            }, 'A'],
            ['panelBaseMaps 換新, 清單為新陣列', (opt) => {
                opt.panelBaseMaps = { baseMaps: L() }
            }, 'A'],
            ['opt 換新, 清單為新陣列', (opt, vm) => {
                vm.opt = { panelBaseMaps: { baseMaps: L() } }
            }, 'A'],
            ['指派之新陣列以 C 為可見', (opt) => {
                opt.panelBaseMaps.baseMaps = L('C')
            }, 'C'],
            ['指派之新陣列以 B 為可見(同使用者所選)', (opt) => {
                opt.panelBaseMaps.baseMaps = L('B')
            }, 'B'],
            ['就地改某筆之 visible', (opt) => {
                opt.panelBaseMaps.baseMaps[2].visible = true
            }, 'A,C'],
            ['就地增加一筆', (opt) => opt.panelBaseMaps.baseMaps.push({ name: 'D', url: '' }), 'A'],
        ]

        it('UB1 使用者改選後, 清單沒變者保留改選: 改其他鍵、換新 panelBaseMaps 或 opt 而清單為同一陣列、移除清單', async function() {
            for (let [name, f, want] of keeps) {
                x = await u.open({ panelBaseMaps: { baseMaps: L() } })
                await pick(1)
                for (let i = 0; i < 2; i++) {
                    await x.set(f)
                    assert.equal(on(), want, `${name} 第 ${i + 1} 次`)
                }
                x.close()
            }
        })

        it('UB2 使用者改選後, 於父層資料指派新陣列(內容同原清單亦然)或清單內容改變者: 以所給為準, 其後可再改選與再重設', async function() {
            for (let [name, f, want] of resets) {
                x = await u.open({ panelBaseMaps: { baseMaps: L() } })
                await pick(1)
                await x.set(f)
                assert.equal(on(), want, name)
                await pick(1)
                await x.set((opt, vm) => vm.$set(opt, 'panelZoom', { show: false }))
                assert.equal(on(), 'B', `${name}: 再改選後只改其他鍵`)
                await x.set((opt) => {
                    opt.panelBaseMaps.baseMaps = L()
                })
                assert.equal(on(), 'A', `${name}: 再重設`)
                x.close()
            }
        })

        it('UB3 模板內之清單字面值: 父層重繪不蓋掉改選, 內容改變者以所給為準; 清單取自父層資料者同父層資料', async function() {
            x = await literal(function() {
                return { baseMaps: L(this.v) }
            }, { v: 'A' })
            await pick(1)
            x.vm.n++
            await x.flush()
            assert.equal(on(), 'B', '重繪')
            x.vm.v = 'C'
            await x.flush()
            assert.equal(on(), 'C', '內容改變')
            x.close()

            x = await literal(function() {
                return { position: this.n % 2 ? 'topright' : 'topleft', baseMaps: this.list }
            }, { list: L() })
            await pick(1)
            x.vm.n++
            await x.flush()
            assert.equal(on(), 'B', '清單取自父層資料, 重繪')
            x.vm.list = L()
            await x.flush()
            assert.equal(on(), 'A', '清單取自父層資料, 指派新陣列')
        })

        it('UB4 凍結之清單: 與模板內之字面值無從分辨, 給內容相同之新陣列者保留改選, 內容不同者以所給為準', async function() {
            let freeze = (v) => Object.freeze(L(v))
            x = await u.open({ panelBaseMaps: { baseMaps: freeze() } })
            await pick(1)
            for (let [v, want] of [['A', 'B'], ['C', 'C'], ['A', 'A']]) {
                await x.set((opt) => {
                    opt.panelBaseMaps.baseMaps = freeze(v)
                })
                assert.equal(on(), want)
            }
        })

        it('UB5 同一輪內先重設再點選、先點選再重設: 皆以後者為準; 移除清單後再給原內容者以所給為準', async function() {
            x = await u.open({ panelBaseMaps: { baseMaps: L() } })
            await pick(1)
            x.vm.opt.panelBaseMaps.baseMaps = L()
            x.m.selectBaseMap(2)
            await x.flush()
            assert.equal(on(), 'C', '先重設再點選')
            x.m.selectBaseMap(1)
            x.vm.opt.panelBaseMaps.baseMaps = L()
            await x.flush()
            assert.equal(on(), 'A', '先點選再重設')
            await pick(1)
            await x.set((opt, vm) => vm.$delete(opt.panelBaseMaps, 'baseMaps'))
            assert.equal(on(), 'B')
            await x.set((opt, vm) => vm.$set(opt.panelBaseMaps, 'baseMaps', L()))
            assert.equal(on(), 'A', '移除後再給')
        })

        it('UB6 羅盤之深淺: 取可見之底圖中最上層(清單最後一個)有給 colorShade 者; 皆未給者用深色圖標', async function() {
            let icons = { iconSrcLight: 'data:,light', iconSrcDark: 'data:,dark' }
            for (let [shades, want] of [
                [[['light', true], ['dark', true]], 'light'],
                [[['dark', true], ['light', true]], 'dark'],
                [[['dark', true], ['light', false]], 'light'],
                [[['dark', true], [undefined, true]], 'light'],
                [[['light', false], ['dark', false]], 'dark'],
                [[[undefined, true]], 'dark'],
                [[], 'dark'],
            ]) {
                x = await u.open({ panelCompassRose: { show: true, ...icons }, panelBaseMaps: { baseMaps: shades.map(([colorShade, visible], k) => ({ name: `${k}`, url: '', colorShade, visible })) } })
                assert.equal(x.m.useIconCompassRose, `data:,${want}`, JSON.stringify(shades))
                x.close()
            }
        })

        it('UB7 面板之其他鍵隨 opt 更新, 皆未變者不換物件; url 無效之底圖以其於所給清單之序號警告一次, 改正後又無效者再警告, 移除清單後不警告', async function() {
            let msgs = () => warns.splice(0).filter((v) => v.includes('panelBaseMaps')).map((v) => /invalid (\S+): /.exec(v)[1])
            x = await u.open({ panelBaseMaps: { position: 'bottomright', baseMaps: [{ name: 'A', url: 'data:,a' }, 5, { name: 'D', url: 5 }] } })
            assert.deepEqual(msgs(), ['panelBaseMaps.baseMaps[2].url'])
            let now = x.m.panelBaseMaps
            assert.equal(now.position, 'bottomright')
            await x.set((opt, vm) => vm.$set(opt, 'panelZoom', { show: false }))
            assert.ok(x.m.panelBaseMaps === now, '改其他鍵')
            await x.set((opt) => {
                opt.panelBaseMaps.position = 'topright'
            })
            assert.equal(x.m.panelBaseMaps.position, 'topright')
            assert.deepEqual(msgs(), [], '同一筆只警告一次')
            for (let [url, want] of [['data:,d', []], [' ', ['panelBaseMaps.baseMaps[2].url']]]) {
                await x.set((opt) => {
                    opt.panelBaseMaps.baseMaps[2].url = url
                })
                assert.deepEqual(msgs(), want, JSON.stringify(url))
            }
            await x.set((opt, vm) => vm.$delete(opt.panelBaseMaps, 'baseMaps'))
            assert.deepEqual(msgs(), [], '移除清單')
        })

    })


    describe('圖層面板各列之對應', function() {

        let types = ['imageSets', 'pointSets', 'polylineSets', 'polygonSets', 'geojsonSets', 'contourSets']
        let S = (title, o = {}) => ({ title, visible: true, ...o })
        let ABC = () => ['A', 'B', 'C'].map((v) => S(v))
        //show, 各組之[標題, 是否顯示]: 依序取自opt、面板、內部集合, 三者須一致
        let show = (type) => {
            let vs = [x.vm.opt[type], x.m.items, x.m[type]].map((list) => list.map((v) => [v.title || v.name, v.visible]))
            assert.deepEqual([vs[1], vs[2]], [vs[0], vs[0]], 'opt、面板、內部集合一致')
            return vs[0].map(([t, b]) => `${t}${b ? 1 : 0}`).join()
        }
        //act, 以act改資料後(分別於同一輪內、opt之監看已執行而圖層與面板尚未更新時)點改資料前所見之第k列
        let act = async (type, sets, f, k) => {
            let r = []
            for (let bTick of [false, true]) {
                x = await u.open({ [type]: sets() })
                let item = x.m.items[k]
                f(x.vm.opt[type], (v) => {
                    x.vm.opt[type] = v
                })
                if (bTick) await u.Vue.nextTick()
                x.m.toggleItem(item)
                await x.flush()
                r.push(show(type))
                x.close()
            }
            assert.equal(r[0], r[1], '兩個時機相同')
            return r[0]
        }

        it('UI1 改資料後而圖層尚未重建時點畫面上之舊列: 其前增減、對調、換掉他組者, 切換者皆為所見之該組, 六型相同', async function() {
            for (let type of types) {
                let run = (f, k) => act(type, ABC, f, k)
                assert.equal(await run((v) => v.splice(0, 1), 1), 'B0,C1', `${type} 刪去前一組`)
                assert.equal(await run((v) => v.splice(0, 1), 2), 'B1,C0', `${type} 刪去前一組而點末列`)
                assert.equal(await run((v) => v.unshift(S('N')), 1), 'N1,A1,B0,C1', `${type} 於前插入`)
                assert.equal(await run((v) => v.reverse(), 0), 'C1,B1,A0', `${type} 反序`)
                assert.equal(await run((v) => v.splice(0, 1, S('N')), 1), 'N1,B0,C1', `${type} 換掉前一組`)
                assert.equal(await run((v) => v.splice(0, 2, v[1], S('N')), 1), 'B0,N1,C1', `${type} 移至首位而原位置為新組`)
                assert.equal(await run((v, set) => set(v.slice(1)), 1), 'B0,C1', `${type} 指派去掉前一組之新陣列`)
            }
        })

        it('UI2 所見之該組已不在: 該處為原有之他組者不動作; 整份換成新資料者以同一位置之新組為準; 位置已超出者不動作', async function() {
            let run = (f, k) => act('polylineSets', ABC, f, k)
            assert.equal(await run((v) => v.splice(0, 1), 0), 'B1,C1', '點已刪去之列')
            assert.equal(await run((v) => v.splice(1, 1), 1), 'A1,C1')
            assert.equal(await run((v, set) => set(ABC()), 1), 'A1,B0,C1', '整份換新')
            assert.equal(await run((v, set) => set([S('X'), S('Y', { visible: false })]), 1), 'X1,Y1', '整份換新而顯隱不同')
            assert.equal(await run((v, set) => set([S('X')]), 2), 'X1', '新資料較短')
            assert.equal(await run((v, set) => set([S('X')]), 1), 'X1', '新資料較短, 該位置緊接其末尾')
            assert.equal(await run((v) => v.splice(0, 3), 0), '')
        })

        it('UI3 同一物件重複列出者依位置對應; 不是物件與凍結之組: 切換後之顯隱於其前之組增減後仍屬該組; 其後可寫入者以 opt 之值為準', async function() {
            let same = S('甲')
            x = await u.open({ polylineSets: [same, S('B')] })
            x.vm.opt.polylineSets.push(x.vm.opt.polylineSets[0])
            await x.flush()
            x.m.toggleItem(x.m.items[2])
            await x.flush()
            assert.deepEqual(x.vm.opt.polylineSets.map((v) => v.visible), [false, true, false], '同一物件')
            x.close()

            let ice = Object.freeze({ title: '凍' })
            x = await u.open({ polylineSets: [S('A'), ice, S('B')] })
            let rows = () => x.m.items.map((v) => `${v.name}${v.visible ? 1 : 0}`).join()
            let inner = () => x.m.polylineSets.map((v) => `${v.title}${v.visible ? 1 : 0}`).join()
            x.m.toggleItem(x.m.items[1])
            await x.flush()
            assert.deepEqual([rows(), inner()], ['A1,凍0,B1', 'A1,凍0,B1'])
            await x.set((opt) => opt.polylineSets.splice(0, 1))
            assert.deepEqual([rows(), inner()], ['凍0,B1', '凍0,B1'], '刪去前一組')
            await x.set((opt) => opt.polylineSets.unshift(S('N'), S('M')))
            assert.deepEqual([rows(), inner()], ['N1,M1,凍0,B1', 'N1,M1,凍0,B1'], '於前插入')
            x.m.toggleItem(x.m.items[2])
            await x.flush()
            assert.deepEqual([rows(), inner()], ['N1,M1,凍1,B1', 'N1,M1,凍1,B1'], '再切換')
            await x.set((opt) => opt.polylineSets.splice(0, 1))
            assert.deepEqual([rows(), inner()], ['M1,凍1,B1', 'M1,凍1,B1'], '再切換後刪去前一組')
            assert.deepEqual(ice, { title: '凍' })
            x.close()

            x = await u.open({ polylineSets: [5, 5, S('B')] })
            x.m.toggleItem(x.m.items[1])
            await x.flush()
            assert.deepEqual([rows(), inner()], ['1,0,B1', '1,0,B1'], '不是物件者依位置')
            await x.set((opt) => {
                opt.polylineSets[2].title = 'C'
            })
            assert.deepEqual([rows(), inner()], ['1,0,C1', '1,0,C1'], '不是物件者依位置, 改動他組而重建後')
            x.close()

            //opt凍結者Vue不走訪其內, 該組維持原樣
            let def = (writable) => Object.defineProperty(turn, 'visible', { value: true, enumerable: true, configurable: true, writable })
            let turn = { title: '轉' }
            let sets = [def(false)]
            let give = () => Object.freeze({ polylineSets: sets, panelBaseMaps: { baseMaps: [] } })
            x = await u.open({}, undefined, { data: () => ({ show: true, ext: '', opt: give() }) })
            x.m.toggleItem(x.m.items[0])
            await x.flush()
            assert.equal(rows(), '轉0')
            def(true)
            x.vm.opt = give()
            await x.flush()
            assert.deepEqual([rows(), inner()], ['轉1', '轉1'], '其後可寫入')
        })

        it('UI7 經 Vue 轉為響應式後才凍結之組: 切換後其 visible 不變, 面板與圖層照切換後之顯隱, 其前之組增減後仍屬該組, 六型相同', async function() {
            for (let type of types) {
                x = await u.open({ [type]: ABC() })
                let view = () => [x.m.items, x.m[type]].map((list) => list.map((v) => `${v.title || v.name}${v.visible ? 1 : 0}`).join())
                let ice = Object.freeze(x.vm.opt[type][1])
                assert.equal(typeof Object.getOwnPropertyDescriptor(ice, 'visible').set, 'function', '前提: 仍有寫入函數')
                x.m.toggleItem(x.m.items[1])
                await x.flush()
                assert.deepEqual([ice.visible, ...view()], [true, 'A1,B0,C1', 'A1,B0,C1'], type)
                await x.set((opt) => opt[type].splice(0, 1))
                assert.deepEqual([ice.visible, ...view()], [true, 'B0,C1', 'B0,C1'], `${type}: 刪去前一組`)
                x.close()
            }
        })

        it('UI8 不可寫入之組: 自清單移出後再放回者維持切換後之顯隱; 反覆切換後移出者不留於元件內, 回收記憶體後皆已釋放', async function() {
            x = await u.open({ polylineSets: [S('A')] })
            //run, 加入凍結之組, 切換後移出, 只交回其弱參考
            let run = async (title, bBack) => {
                let ice = Object.freeze({ title, latLngs: [C0, C1] })
                await x.set((opt) => opt.polylineSets.push(ice))
                x.m.toggleItem(x.m.items[1])
                await x.flush()
                assert.equal(show(), 'A1,' + title + '0')
                await x.set((opt) => opt.polylineSets.pop())
                if (bBack) {
                    await x.set((opt) => opt.polylineSets.push(ice))
                    assert.equal(show(), 'A1,' + title + '0', '放回')
                    await x.set((opt) => opt.polylineSets.pop())
                }
                return new WeakRef(ice)
            }
            let show = () => x.m.items.map((v) => `${v.name}${v.visible ? 1 : 0}`).join()
            let refs = []
            for (let i = 0; i < 20; i++) {
                refs.push(await run(`凍${i}`, i === 0))
            }
            v8.setFlagsFromString('--expose-gc')
            let gc = vm.runInNewContext('gc')
            for (let i = 0; i < 3; i++) {
                await new Promise((resolve) => setTimeout(resolve, 0)) //弱參考於取得之該輪內不釋放
                gc()
            }
            assert.deepEqual(refs.map((v, k) => (v.deref() ? k : null)).filter((k) => k !== null), [])
        })

        it('UI4 modifyItemsVisible 之函數內改變資料: 其後各列仍對應至所見之該組, 已不在者不動作', async function() {
            x = await u.open({ polylineSets: ABC(), polygonSets: ABC() })
            let seen = []
            x.m.modifyItemsVisible((item) => {
                if (seen.length === 0) x.vm.opt.polylineSets.splice(0, 2)
                seen.push(item.name)
                return item.name === 'A'
            })
            await x.flush()
            assert.deepEqual(seen, ['A', 'B', 'C', 'A', 'B', 'C'])
            assert.deepEqual([x.vm.opt.polylineSets, x.vm.opt.polygonSets, x.m.polylineSets, x.m.polygonSets].map((list) => list.map((v) => `${v.title}${v.visible ? 1 : 0}`).join()), ['C0', 'A1,B0,C0', 'C0', 'A1,B0,C0'])
        })

        it('UI5 改資料後而圖層尚未重建時點列: 畫面上立即切換者為該組, 其他組不變; 畫面上尚無該組者待重建後才生效', async function() {
            let inner = () => x.m.polylineSets.map((v) => `${v.title}${v.visible ? 1 : 0}`).join()
            for (let [name, f, k, now, end] of [
                ['刪去前一組', (v) => v.splice(0, 1), 1, 'A1,B0,C1', 'B0,C1'],
                ['於前插入', (v) => v.unshift(S('N')), 1, 'A1,B0,C1', 'N1,A1,B0,C1'],
                ['反序', (v) => v.reverse(), 0, 'A0,B1,C1', 'C1,B1,A0'],
            ]) {
                x = await u.open({ polylineSets: ABC() })
                let item = x.m.items[k]
                f(x.vm.opt.polylineSets)
                x.m.toggleItem(item)
                assert.equal(inner(), now, `${name}, 重建前`)
                await x.flush()
                assert.equal(inner(), end, `${name}, 重建後`)
                x.close()
            }
            x = await u.open({ polylineSets: ABC() })
            x.vm.opt.polylineSets.unshift(S('N'))
            x.m.toggleItem(x.m.items[1])
            assert.equal(x.m.items[0].name, 'N', '前提: 點選後面板已有新組')
            x.m.toggleItem(x.m.items[0])
            assert.equal(inner(), 'A1,B0,C1', '新組, 重建前')
            await x.flush()
            assert.equal(inner(), 'N0,A1,B0,C1', '新組, 重建後')
        })

        it('UI6 剛掛載而圖層尚未建立時以 modifyItemsVisible 切換: 不拋錯, 建立後依切換後之顯隱', async function() {
            x = await u.open({ polylineSets: ABC() })
            for (let b of [false, true]) {
                x.vm.show = b
                await u.Vue.nextTick()
            }
            assert.equal(x.m.polylineSets.length, 0, '前提: 圖層尚未建立')
            x.m.modifyItemsVisible((item) => item.name === 'B')
            await x.flush()
            assert.equal(show('polylineSets'), 'A0,B1,C0')
        })

    })


    describe('文字與顏色', function() {

        it('UT3 圖層面板各列之名稱、說明與次序取自各組: 有給 order 者依其值在前, 其餘在後而依型別與清單之次序', async function() {
            x = await u.open({
                polylineSets: [{ title: 'A', msg: '甲' }, { title: 'B', order: 2 }, { title: 'C', order: '1' }],
                polygonSets: [{ title: 'D', msg: '丁', order: 1.5 }, { title: 'E' }],
            })
            assert.deepEqual(x.m.items.map((v) => [v.name, v.msg, v.order]), [['C', '', 1], ['D', '丁', 1.5], ['B', '', 2], ['A', '甲', null], ['E', '', null]])
        })

        it('UT1 圖例之標題以文字顯示; 說明以 HTML 顯示', async function() {
            x = await u.open({ contourSets: [{ title: 'a<b>c</b>', legendMsg: 'm<i>n</i>', visible: true, points: [] }] })
            //替身不解析HTML: 以文字給者為文字節點, 以HTML給者無文字
            let texts = x.vm.$el.textContent
            assert.equal(texts.split('a<b>c</b>').length - 1, 2, '圖層面板與圖例各一處')
            assert.ok(!texts.includes('m<i>'), '說明不為文字節點')
        })

        it('UT2 panelBackgroundColor: 空白以外之文字原樣採用而不檢查是否為有效之顏色, 其餘取預設', async function() {
            let def = 'rgba(255,255,255,0.95)'
            for (let [v, want] of [['red', 'red'], [' red ', ' red '], ['不是顏色', '不是顏色'], ...['', ' ', '\t\n', '\u3000', '\ufeff', null, undefined, 5, {}, []].map((v) => [v, def])]) {
                x = await u.open({ panelBackgroundColor: v })
                assert.equal(x.m.panelBackgroundColor, want, JSON.stringify(v))
                x.close()
            }
        })

    })

})
