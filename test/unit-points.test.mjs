//unit: 點圖層(src/components/LwPoints.vue、src/js/pointLayers.mjs, 規則帳本 rulebook_data.md D2、D3、S2), 於node內以最小DOM替身掛載主元件
//  只改有變之點、疊放次序、提示與彈窗之內容與生命週期、以id取得點、隨機對照; 以次數斷言而不以毫秒斷言
//  畫面位置、淡出、真滑鼠與鍵盤由e2e-opts.test.mjs之OT1～OT4驗證
import assert from 'assert/strict'
import { copyPointSets } from '../src/js/setOpts.mjs'
import { initUnitMap } from './tools/unitMap.mjs'


let u = null
let x = null
let A = [23.5, 121]
let B = [23.6, 121.2]
let C = [23.2, 121.4]
let D = [23.9, 120.8]
let SRC = 'data:image/png;base64,AA=='
let ICON = { iconSrc: SRC, iconSize: [20, 30], iconAnchor: [10, 30] }

//pop與tip, 常用之插槽: 文字為標題與說明, 空標題者沒有內容
let pop = (h) => ({ 'point-popup': ({ point, pointSet }) => (point.title ? h('b', `${point.title}${point.msg}@${pointSet.title}`) : undefined) })
let tip = (h) => ({ 'point-tooltip': ({ point }) => (point.title ? h('i', point.title) : undefined) })
let both = (h) => ({ ...pop(h), ...tip(h) })

//count, 記錄執行f期間各方法之呼叫次數
async function count(f) {
    let { CircleMarker, Marker, Path } = u.L
    let r = {}
    let undo = []
    for (let [P, names] of [[CircleMarker.prototype, ['setLatLng', 'setRadius', 'setStyle', 'onAdd', 'onRemove']], [Path.prototype, ['bringToFront', 'onAdd', 'onRemove']], [Marker.prototype, ['setLatLng', 'setIcon', 'setZIndexOffset', 'onAdd', 'onRemove']]]) {
        for (let k of names) {
            if (!Object.prototype.hasOwnProperty.call(P, k)) continue
            let old = P[k]
            P[k] = function(...a) {
                r[k] = (r[k] || 0) + 1
                return old.apply(this, a)
            }
            undo.push(() => {
                P[k] = old
            })
        }
    }
    try {
        await f()
    }
    finally {
        undo.forEach((g) => g())
    }
    return r
}

//name, 圖形於次序中之名稱: 圓點取其座標之緯度, 其餘取型別
let names = () => x.stack().map((l) => (l._latlng ? l._latlng.lat : l.options.fill ? 'polygon' : 'polyline'))


describe('unit-points', function() {

    before(async function() {
        u = await initUnitMap(process.env.UNIT_CMP) //給改前版主元件之網址即以改前版執行
    })
    after(function() {
        u.restore()
    })
    afterEach(function() {
        let errs = u.errs.splice(0)
        if (x) x.close()
        x = null
        errs.push(...u.errs.splice(0))
        assert.deepEqual(errs.map((e) => e.message), [], '全程(含卸載)無例外與警告')
    })

    describe('只改有變之點', function() {

        it('PL1 改一點之座標、顏色、半徑、圖標、次序調整數字: 各只呼叫該項一次, 其餘各點與全部圖層物件不變', async function() {
            x = await u.open({ pointSets: [{ size: 4, points: [A, B, { latLng: C, type: 'icon' }, { latLng: D, type: 'icon' }] }] })
            let olds = x.layers()
            let p = (k) => x.vm.opt.pointSets[0].points[k]
            let P = (o, k, v) => x.vm.$set(o, k, v)
            let cases = [
                ['座標', () => x.vm.opt.pointSets[0].points.splice(0, 1, { latLng: [23.51, 121] }), { setLatLng: 1 }],
                ['填色', () => P(p(0), 'fillColor', 'red'), { setStyle: 1 }],
                ['線寬', () => P(p(0), 'lineWidth', 3), { setStyle: 1 }],
                ['半徑', () => P(p(0), 'size', 7), { setRadius: 1 }],
                ['圖標座標', () => P(p(2), 'latLng', [23.21, 121.4]), { setLatLng: 1 }],
                ['自訂圖標', () => Object.entries(ICON).forEach(([k, v]) => P(p(2), k, v)), { setIcon: 1 }],
                ['次序調整數字', () => P(p(3), 'zIndexOffset', 50), { setZIndexOffset: 1 }],
                ['說明', () => P(p(1).latLng ? p(1) : p(0), 'msg', 'm'), {}],
            ]
            for (let [name, f, want] of cases) {
                let r = await count(() => x.set(f))
                if (r.setStyle) delete r.setRadius //Leaflet之setStyle自行呼叫setRadius
                assert.deepEqual(r, want, name)
            }
            let l = x.layers()
            assert.deepEqual(l.map((v, k) => v === olds[k]), [true, true, true, true])
            assert.deepEqual([l[0].getLatLng().lat, l[0].options.fillColor, l[0].options.weight, l[0].getRadius()], [23.51, 'red', 3, 7])
            assert.deepEqual([l[1].options.fillColor, l[1].options.weight, l[1].getRadius()], ['rgba(0,150,255,0.65)', 1, 4])
            assert.deepEqual([l[2].getLatLng().lat, l[2].options.icon.options.iconUrl, l[3].options.zIndexOffset], [23.21, SRC, 50])
        })

        it('PL2 集合之半徑改為0: 照用0而不沿用原半徑; 次序調整數字移除後回到0', async function() {
            x = await u.open({ pointSets: [{ size: 9, lineColor: 'red', points: [A, { latLng: B, type: 'icon', zIndexOffset: 9 }] }] })
            assert.deepEqual([x.at(A).getRadius(), x.at(B).options.zIndexOffset], [9, 9])
            await x.set((opt) => {
                opt.pointSets = [{ size: 0, lineColor: 'blue', points: [A, { latLng: B, type: 'icon' }] }]
            })
            assert.deepEqual([x.at(A).getRadius(), x.at(A).options.color, x.at(B).options.zIndexOffset], [0, 'blue', 0])
            x.close()
            x = await u.open({ pointSets: [{ points: [{ latLng: A, type: 'icon' }] }] })
            assert.equal(x.at(A).options.zIndexOffset, 0)
        })

        it('PL27 圖標之比對: 自帶圖標與集合所給者內容相同時不換圖標, 相異者才換; 只改次序調整數字者不換', async function() {
            let icons = [{ latLng: A, iconSrc: SRC }, { latLng: B, iconSize: [9, 9] }]
            x = await u.open({ pointSets: [{ type: 'icon', ...ICON, points: icons }] })
            let size = () => x.at(B).options.icon.options.iconSize
            let sets = [
                ['改用集合之圖標', () => [A, B], [20, 30]],
                ['改為自帶圖標', () => icons.map((v) => ({ ...v })), [9, 9]],
            ]
            for (let [name, f, want] of sets) {
                assert.deepEqual([await count(() => x.set((opt) => {
                    opt.pointSets[0].points = f()
                })), size()], [{ setIcon: 1 }, want], name)
            }
            assert.deepEqual(await count(() => x.set((opt) => x.vm.$set(opt.pointSets[0].points[1], 'zIndexOffset', 7))), { setZIndexOffset: 1 })
            x.close()
            x = await u.open({ pointSets: [{ type: 'icon', ...ICON, points: [A, B] }] })
            assert.equal(x.at(A).options.icon, x.at(B).options.icon, '共用集合之圖標者只複製一次')
        })

        it('PL3 內容相同之另一份資料、只改visible、使用端自行移動過之點: 相同者不呼叫任何更新, 顯隱只加入與移除該集合, 被移動者於下次改資料時回到原位', async function() {
            let gen = () => [{ points: [A, B] }, { points: [C, { latLng: D, type: 'icon' }] }]
            let lines = () => [{ latLngs: [A, B] }]
            x = await u.open({ pointSets: gen(), polylineSets: lines() })
            let sets = [x.m.pointSets, x.m.polylineSets]
            assert.deepEqual(await count(() => x.set((opt) => {
                opt.pointSets = gen()
                opt.polylineSets = lines()
            })), {})
            assert.deepEqual([x.m.pointSets === sets[0], x.m.polylineSets === sets[1]], [true, true], '內容相同者不重新處理')
            let olds = x.layers()
            assert.deepEqual(await count(() => x.set((opt) => x.vm.$set(opt.pointSets[1], 'visible', false))), { onRemove: 2 })
            assert.deepEqual(x.layers().map((l) => l.getLatLng().lat), [A[0], B[0]])
            await x.set((opt) => {
                opt.pointSets[1].visible = true
            })
            assert.deepEqual(new Set(x.layers()), new Set(olds), '顯隱後仍為原圖層')
            x.at(A).setLatLng([20, 120])
            await x.set((opt) => x.vm.$set(opt.pointSets[0], 'title', 'z'))
            assert.ok(x.at(A))
        })

        it('PL4 型式改變、有效變無效、無效變有效、增刪: 只新建或移除該點, 其餘之圖層物件不變', async function() {
            x = await u.open({ pointSets: [{ points: [{ latLng: A }, { latLng: B }, { latLng: C }] }] })
            let set = (k, key, v) => x.set((opt) => x.vm.$set(opt.pointSets[0].points[k], key, v))
            let [a, b, c] = x.layers()
            assert.deepEqual(await count(() => set(1, 'type', 'icon')), { onRemove: 1, onAdd: 1 })
            assert.ok(x.at(B)._icon && x.at(A) === a && x.at(C) === c && x.at(B) !== b)
            assert.deepEqual(await count(() => set(1, 'latLng', null)), { onRemove: 1 })
            assert.equal(x.layers().length, 2)
            await set(1, 'type', 'circle')
            assert.equal((await count(() => set(1, 'latLng', B))).onAdd, 1)
            assert.equal(x.layers().length, 3)
            assert.deepEqual(await count(() => x.set((opt) => opt.pointSets[0].points.pop())), { onRemove: 1 })
            assert.ok(!x.at(C) && x.at(A) === a)
            await x.set((opt) => {
                opt.pointSets[0].points = []
            })
            assert.deepEqual([x.layers().length, x.stack().length], [0, 0])
            await x.set((opt) => {
                opt.pointSets[0].points = [D]
            })
            assert.ok(x.at(D))
        })

        it('PL5 隱藏期間改資料: 不畫出, 顯示後為新資料', async function() {
            x = await u.open({ pointSets: [{ visible: false, points: [{ latLng: A }, { latLng: B, type: 'icon' }] }] })
            assert.equal(x.layers().length, 0)
            await x.set((opt) => {
                opt.pointSets[0].points = [{ latLng: C, size: 3 }, { latLng: D, type: 'icon' }, { latLng: A }]
            })
            assert.equal(x.layers().length, 0)
            await x.set((opt) => {
                opt.pointSets[0].visible = true
            })
            assert.ok(x.at(C) && x.at(D) && x.at(A) && x.at(C).getRadius() === 3 && x.layers().length === 3)
        })

        it('PL6 各點之資料不逐點轉為響應式; 交給點擊函數之集合各鍵照常列舉', async function() {
            let got = null
            x = await u.open({
                pointSetsClick: (m) => {
                    got = m
                },
                pointSets: [{ title: 's', points: [{ latLng: A, data: { v: 1 } }, B] }]
            })
            let set = x.m.pointSets[0]
            assert.deepEqual(['__ob__' in set.points, '__ob__' in set.points[0], '__ob__' in set.points[0].data, '__ob__' in set], [false, false, false, true])
            x.fire('click', x.at(B))
            assert.deepEqual([got.kpoint, got.kpointSet, got.point === set.points[1], got.pointSet === set, got.pointSets === x.m.pointSets, got.ev.target === x.at(B)], [1, 0, true, true, true, true])
            assert.deepEqual(Object.keys(got).sort(), ['ev', 'kpoint', 'kpointSet', 'point', 'pointSet', 'pointSets'])
            assert.deepEqual(Object.keys(got.pointSet).sort(), ['id', 'msg', 'order', 'points', 'title', 'visible'])
        })

    })

    describe('沒變之點沿用上次之結果', function() {

        it('PL24 copyPointSets: 與外部脫勾, 內容相同之點沿用前次之複本而不重新複製; 非陣列之points與非物件之集合照原樣複製', function() {
            let f = () => {}
            let sets = [{ title: 's', ext: { a: [1] }, points: [{ latLng: [1, 2], ext: { b: 1 }, f }, [3, 4], null, undefined] }, null, { points: 'abc' }, { points: null }]
            let a = copyPointSets(sets, [])
            assert.deepEqual(a, sets)
            assert.deepEqual(Object.keys(a[0]), ['title', 'ext', 'points'], '各鍵之次序不變')
            assert.ok(a[0].ext !== sets[0].ext && a[0].points[0] !== sets[0].points[0] && a[0].points[0].ext !== sets[0].points[0].ext && a[0].points[1] !== sets[0].points[1])
            sets[0].points[0] = { latLng: [1, 2], ext: { b: 1 }, f }
            sets[0].points[1][0] = 5
            sets[2].points = [[7, 8]]
            sets[3].points = [[9, 9]]
            let b = copyPointSets(sets, a)
            assert.deepEqual(b, sets)
            assert.deepEqual(a[0].points[1], [3, 4])
            assert.ok(b[0].points[0] === a[0].points[0] && b[0].points[1] !== a[0].points[1] && b[0].ext !== a[0].ext)
            let n = 0
            let ext = {
                get v() {
                    n++
                    return 1
                },
            }
            copyPointSets([{ points: [{ ext }] }], [])
            assert.equal(n, 1, '各點只複製一次')
        })

        it('PL25 改一點: 其餘之點沿用; 集合供各點沿用之值改變者全部重算; 略過之點數照計', async function() {
            let warns = []
            let warn = console.warn
            console.warn = (s) => warns.push(s)
            try {
                x = await u.open({ pointSets: [{ points: [{ latLng: A }, { latLng: B, type: 'icon' }, { latLng: ['x', 1] }, { latLng: C }] }] })
                let points = () => x.m.pointSets[0].points
                let same = (old) => points().map((p, k) => p === old[k])
                let old = points()
                await x.set((opt) => {
                    opt.pointSets[0].points[3].latLng = D
                })
                assert.deepEqual([same(old), points()[3].useLatLng], [[true, true, true, false], D])
                old = points()
                await x.set((opt) => x.vm.$set(opt.pointSets[0], 'title', '改名'))
                assert.deepEqual(same(old), [true, true, true, true], '名稱與各點無關')
                await x.set((opt) => x.vm.$set(opt.pointSets[0], 'fillColor', 'red'))
                assert.deepEqual([same(old), x.at(A).options.fillColor], [[false, false, false, false], 'red'])
                await x.set((opt) => x.vm.$set(opt.pointSets[0], 'popupAnchor', [1, 2]))
                assert.deepEqual(x.at(B).options.icon.options.popupAnchor, [1, 2])
                await x.set((opt) => opt.pointSets[0].points.push({ latLng: 'bad' }))
                assert.deepEqual(warns.map((s) => s.match(/\d+ of \d+ points/)[0]), ['1 of 4 points', '2 of 5 points'])
            }
            finally {
                console.warn = warn
            }
        })

        it('PL26 使用端於點擊函數或插槽內改過之點: 下次改資料時(即使只改其他點)回到opt所給之值', async function() {
            let got = []
            x = await u.open({
                pointSets: [{ title: 's', points: [{ latLng: A, title: 'a', msg: '1', ext: { v: 1 } }, { latLng: B, title: 'b' }] }],
                pointSetsClick: ({ point }) => {
                    got.push([point.msg, point.ext && point.ext.v])
                    point.msg = '改'
                    if (point.ext) point.ext.v = 2
                },
            })
            let move = (c) => x.set((opt) => {
                opt.pointSets[0].points[1].latLng = c
            })
            x.fire('click', x.at(A))
            await move(C)
            x.fire('click', x.at(A))
            assert.deepEqual(got, [['1', 1], ['1', 1]], '沒有插槽')
            got = []
            x.fire('click', x.at(C))
            await x.set((opt) => {
                opt.pointSets[0].points[0].latLng = D
            })
            x.fire('click', x.at(C))
            assert.deepEqual(got, [['', undefined], ['', undefined]], '只改單層之值')
            x.close()
            let point0 = null
            x = await u.open({ pointSets: [{ title: 's', points: [{ latLng: A, title: 'a', msg: '1' }, { latLng: B, title: 'b' }] }] }, (h) => ({
                'point-popup': ({ point }) => {
                    point0 = point0 || point
                    return h('b', point.msg)
                },
            }))
            x.m.popupFeatureById('pointSet-0-point-0')
            point0.msg = '改'
            await u.Vue.nextTick()
            assert.deepEqual(x.pops(), ['改'])
            await move(C)
            assert.deepEqual(x.pops(), ['1'], '有插槽而未經點擊')
        })

    })

    describe('疊放次序', function() {

        it('PL7 多點時切換折線與多邊形: 不逐點置頂, 只改兩個圓點之鏈結, 圓點仍在上且依清單次序; 隱藏後不重排', async function() {
            let points = Array.from({ length: 1000 }, (v, i) => [22 + i / 1000, 121])
            let icon = { latLng: D, type: 'icon' } //首末為圖標者, 圓點仍整段移動
            x = await u.open({ pointSets: [{ points: [icon, ...points, icon] }], polylineSets: [{ latLngs: [A, B] }], polygonSets: [{ latLngs: [A, B, C] }] })
            let want = ['polygon', 'polyline', ...points.map((v) => v[0])]
            assert.deepEqual(names(), want)
            let links = () => new Map(x.stack().filter((l) => l._latlng).map((l) => [l, [l._order.prev, l._order.next]]))
            for (let type of ['polylineSets', 'polygonSets']) {
                await x.set((opt) => x.vm.$set(opt[type][0], 'visible', false))
                let olds = links()
                let r = await count(() => x.set((opt) => {
                    opt[type][0].visible = true
                }))
                assert.ok(r.bringToFront <= 2, `只有折線與多邊形置頂: ${r.bringToFront}`)
                assert.deepEqual(names(), want, type)
                let n = [...links()].filter(([l, v]) => v.some((o, k) => o !== olds.get(l)[k])).length
                assert.ok(n <= 2, `改變鏈結之圓點數 ${n}`)
            }
        })

        it('PL8 整段置頂後重繪整張畫布: 圓點依次序重新畫出', async function() {
            x = await u.open({ pointSets: [{ points: [A, B] }, { points: [C] }], polylineSets: [{ visible: false, latLngs: [[23.4, 120.9], [23.5, 121]] }] })
            let ctx = x.map.getRenderer(x.at(A))._ctx
            ctx.arcs = []
            await x.set((opt) => {
                opt.polylineSets[0].visible = true
            })
            let y = (c) => x.map.latLngToLayerPoint(c).y
            assert.deepEqual(ctx.arcs.map((v) => v[1]), [A, B, C].map(y))
        })

        it('PL9 圓點被單獨置頂、置底、移除後加回、以同一類別另建圓點: 其後加入圖形時皆回到清單之次序, 另建者在最下', async function() {
            x = await u.open({ pointSets: [{ points: [A, B] }, { points: [C, { latLng: D, type: 'icon' }] }], polylineSets: [{ latLngs: [A, B] }] })
            let toggle = async () => {
                for (let v of [false, true]) {
                    await x.set((opt) => x.vm.$set(opt.polylineSets[0], 'visible', v))
                }
            }
            let want = ['polyline', A[0], B[0], C[0]]
            let acts = {
                置頂: () => x.at(A).bringToFront(),
                置底: () => x.at(B).bringToBack(),
                移除後加回: () => {
                    let l = x.at(A)
                    l.remove()
                    x.map.addLayer(l)
                },
            }
            for (let [name, f] of Object.entries(acts)) {
                f()
                await toggle()
                assert.deepEqual(names(), want, name)
                await toggle()
                assert.deepEqual(names(), want, `${name}後再切換`)
            }
            let Circle = x.at(A).constructor
            let l = new Circle([20, 120], { radius: 5 })
            x.map.addLayer(l)
            assert.ok(l.bringToBack() === l && l.bringToFront() === l, '同Leaflet可接續呼叫')
            await toggle()
            assert.deepEqual(names(), [20, ...want])
            x.at(B).remove() //已移除者不拋錯, 其餘照常
            await toggle()
            assert.deepEqual(names(), [20, 'polyline', A[0], C[0]])
        })

        it('PL10 集合內為無效點、圖標與圓點夾雜, 首末圓點增減或改型式: 次序恆依清單', async function() {
            let points = [{ latLng: null }, { latLng: A, type: 'icon' }, { latLng: B }, { latLng: C }, { latLng: D }, { latLng: A, type: 'icon' }]
            x = await u.open({ pointSets: [{ points }, { points: [[25, 121]] }], polylineSets: [{ latLngs: [A, B] }] })
            let run = async (f, want) => {
                await x.set(f)
                for (let v of [false, true]) {
                    await x.set((opt) => x.vm.$set(opt.polylineSets[0], 'visible', v))
                }
                assert.deepEqual(names(), ['polyline', ...want, 25])
            }
            let set = (k, key, v) => (opt) => x.vm.$set(opt.pointSets[0].points[k], key, v)
            await run(() => {}, [B[0], C[0], D[0]])
            await run(set(2, 'type', 'icon'), [C[0], D[0]])
            await run(set(4, 'latLng', null), [C[0]])
            await run(set(0, 'latLng', [21, 121]), [21, C[0]])
            await run(set(2, 'type', 'circle'), [21, B[0], C[0]])
            await run((opt) => opt.pointSets[0].points.splice(0, 6), [])
        })

        it('PL43 只於最後新增圓點: 不逐點置頂, 沒有他種圖形者只重繪新增者之範圍, 有者重繪一次整張畫布; 次序恆依清單', async function() {
            let points = Array.from({ length: 300 }, (v, i) => [23 + i / 1000, 121])
            for (let polylineSets of [[], [{ latLngs: [A, B] }]]) {
                x = await u.open({ pointSets: [{ points: [{ latLng: D, type: 'icon' }, ...points] }], polylineSets })
                let ctx = x.map.getRenderer(x.at(points[0]))._ctx
                let news = []
                for (let cs of [[[20, 124]], [[20.5, 125], [20.6, 125.1]]]) { //同一輪之重繪範圍併為一個矩形, 故兩點相鄰
                    ctx.arcs = []
                    let r = await count(() => x.set((opt) => opt.pointSets[0].points.push(...cs, { latLng: null }, { latLng: C, type: 'icon' })))
                    news.push(...cs)
                    let n = polylineSets.length
                    assert.deepEqual([r.onAdd, r.setLatLng || 0], [cs.length + 1, 0])
                    assert.ok((r.bringToFront || 0) <= (n ? 1 + cs.length : 0), `置頂 ${r.bringToFront} 次`)
                    assert.equal(ctx.arcs.length, n ? points.length + news.length : cs.length, '畫出之圓點數')
                    assert.deepEqual(names(), [...(n ? ['polyline'] : []), ...points.map((v) => v[0]), ...news.map((v) => v[0])])
                }
                x.close()
            }
            //原只有一個圓點, 且為清單之首
            x = await u.open({ pointSets: [{ points: [A] }] })
            let r = await count(() => x.set((opt) => opt.pointSets[0].points.push([20, 124])))
            assert.deepEqual([r.onAdd, r.bringToFront || 0, names()], [1, 0, [A[0], 20]], '原只有一個圓點')
        })

        it('PL44 個別加入或置頂置底之圓點於清單之前段、中段、末段, 其上另有他組或使用端自建之圓點者: 其後之次序皆依清單', async function() {
            let base = [[21, 121], [22, 121], [23, 121], [24, 121]]
            let own = () => {
                let l = new (x.at(base[1]).constructor)([10, 120], { radius: 5 })
                x.map.addLayer(l)
            }
            let push = (...cs) => (opt) => opt.pointSets[0].points.push(...cs)
            for (let [name, acts, f, want] of [
                ['末段新增兩點', null, push([25, 121], [26, 121]), [21, 22, 23, 24, 25, 26, 31]],
                ['前段插入', null, (opt) => opt.pointSets[0].points.unshift([20, 121]), [20, 21, 22, 23, 24, 31]],
                ['中段插入', null, (opt) => opt.pointSets[0].points.splice(2, 0, [20, 121]), [21, 22, 20, 23, 24, 31]],
                ['末點置底而於其後新增', () => x.at(base[3]).bringToBack(), push([25, 121]), [21, 22, 23, 24, 25, 31]],
                ['首點置頂而於末段新增', () => x.at(base[0]).bringToFront(), push([25, 121]), [21, 22, 23, 24, 25, 31]],
                ['全部置底', () => base.forEach((c) => x.at(c).bringToBack()), push([25, 121]), [21, 22, 23, 24, 25, 31]],
                ['末點自地圖移除', () => x.at(base[3]).remove(), push([25, 121]), [21, 22, 23, 25, 31]],
                ['末點置頂後自地圖移除', () => x.at(base[3]).bringToFront().remove(), push([25, 121]), [21, 22, 23, 25, 31]],
                ['首點自地圖移除', () => x.at(base[0]).remove(), push([25, 121]), [22, 23, 24, 25, 31]],
                ['使用端自建一圓點', own, push([25, 121]), [10, 21, 22, 23, 24, 25, 31]],
                ['末兩點由無效變為有效, 先後相反', null, async (opt) => {
                    opt.pointSets[0].points.push({ latLng: null }, { latLng: null })
                    await x.flush()
                    x.vm.$set(opt.pointSets[0].points[5], 'latLng', [26, 121])
                    await x.flush()
                    x.vm.$set(opt.pointSets[0].points[4], 'latLng', [25, 121])
                }, [21, 22, 23, 24, 25, 26, 31]],
            ]) {
                for (let bAbove of [true, false]) {
                    x = await u.open({ pointSets: [{ points: [...base] }, ...(bAbove ? [{ points: [[31, 121]] }] : [])] })
                    if (acts) acts()
                    await f(x.vm.opt)
                    await x.flush()
                    let w = bAbove ? want : want.filter((v) => v !== 31)
                    assert.deepEqual(names(), w, `${name}${bAbove ? ', 其上有另一組' : ''}`)
                    await x.set((opt) => opt.pointSets[0].points.push([40, 121]))
                    assert.deepEqual(names(), [...w.filter((v) => v !== 31), 40, ...(bAbove ? [31] : [])], `${name}: 再新增一點`)
                    x.close()
                }
            }
        })

        it('PL45 個別置頂置底之圓點, 自地圖移除後不留於集合之紀錄, 其後加入圖形時不逐點置頂; 隱藏期間置頂者不記錄', async function() {
            let points = Array.from({ length: 200 }, (v, i) => [22 + i / 1000, 121])
            //setsOf, 執行f期間加入該圖層之各個Set, 即集合內部之紀錄
            let setsOf = (layer, f) => {
                let r = []
                let proto = Set.prototype
                let { add } = proto
                proto.add = function(v) {
                    if (v === layer) r.push(this)
                    return add.call(this, v)
                }
                try {
                    f()
                }
                finally {
                    proto.add = add
                }
                return r
            }
            let P = (opt) => opt.pointSets[0].points
            for (let act of ['bringToFront', 'bringToBack']) {
                for (let [name, remove, n] of [
                    ['刪去末點', (opt) => P(opt).splice(199, 1), 199],
                    ['改為無效座標', (opt) => P(opt).splice(199, 1, { latLng: null }), 199],
                    ['改為圖標', (opt) => P(opt).splice(199, 1, { latLng: points[199], type: 'icon' }), 199],
                    ['使用端自地圖移除', () => x.at(points[199]).remove(), 199],
                    ['隱藏該組', (opt) => x.vm.$set(opt.pointSets[0], 'visible', false), 0],
                    ['移除該組', (opt) => opt.pointSets.splice(0, 1), 0],
                ]) {
                    x = await u.open({ pointSets: [{ points: [...points] }], polylineSets: [{ visible: false, latLngs: [A, B] }] })
                    let l = x.at(points[199])
                    let olds = setsOf(l, () => l[act]())
                    assert.deepEqual(olds.map((v) => v.has(l)), [true], '前提: 已記錄')
                    await x.set(remove)
                    assert.deepEqual(olds.map((v) => v.size), [0], `${act}, ${name}`)
                    if (n === 0) {
                        assert.deepEqual(setsOf(l, () => l[act]()).filter((v) => v.has(l)).length, 0, `${act}, ${name}: 未顯示時`)
                    }
                    let r = await count(() => x.set((opt) => {
                        opt.polylineSets[0].visible = true
                    }))
                    assert.ok(r.bringToFront <= 1, `${act}, ${name}: 置頂 ${r.bringToFront} 次`)
                    assert.deepEqual(names(), ['polyline', ...points.slice(0, n).map((v) => v[0])], `${act}, ${name}`)
                    x.close()
                }
            }
        })

    })

    describe('提示與彈窗', function() {

        it('PL11 沒給插槽: 不建立提示與彈窗, 點擊仍通知並傳到地圖; 公開方法回傳null', async function() {
            let n = []
            x = await u.open({ pointSetsClick: ({ kpoint }) => n.push(kpoint), pointSets: [{ points: [A, { latLng: B, type: 'icon' }] }] })
            x.map.on('click', () => n.push('map'))
            for (let c of [A, B]) {
                x.fire('mouseover', x.at(c))
                x.fire('click', x.at(c))
                x.fire('mouseout', x.at(c))
                assert.ok(!x.at(c).getPopup() && !x.at(c).getTooltip())
            }
            assert.deepEqual(Object.keys(x.m.$refs['group:pointSet:0'][0].$scopedSlots), [], '沒給者不轉交空插槽')
            x.at(B)._icon.send('focus')
            x.at(B)._icon.send('blur')
            x.fire('keypress', x.at(B), { keyCode: 13 })
            assert.deepEqual([n, x.pops(), x.tips(), x.m.popupPoint({ point: { id: 'pointSet-0-point-0' } })], [[0, 'map', 1], [], [], null], '圖標之點擊不傳到地圖(Leaflet之bubblingMouseEvents)')
        })

        it('PL12 圓點與圖標之提示: 移入開啟、移出關閉、點擊亦開啟; 圖標取得焦點開啟、失焦關閉; 沒有內容之點不開啟', async function() {
            x = await u.open({ pointSets: [{ points: [{ latLng: A, title: 'a' }, { latLng: B, title: 'b', type: 'icon' }, { latLng: C }] }] }, tip)
            for (let [c, s] of [[A, 'a'], [B, 'b']]) {
                x.fire('mouseover', x.at(c))
                assert.deepEqual(x.tips(), [s])
                x.fire('mouseout', x.at(c))
                assert.deepEqual(x.tips(), [])
                x.fire('click', x.at(c))
                assert.deepEqual([x.tips(), x.pops()], [[s], []], '只給提示插槽者點擊不開彈窗')
                x.fire('mouseout', x.at(c))
            }
            x.fire('mouseover', x.at(C))
            assert.deepEqual([x.tips(), x.at(C).getTooltip()], [[], undefined])
            x.at(B)._icon.send('focus')
            assert.deepEqual(x.tips(), ['b'])
            x.at(B)._icon.send('blur')
            assert.deepEqual(x.tips(), [])
            //隱藏後再顯示, 圖標元素為新建者
            for (let v of [false, true]) await x.set((opt) => x.vm.$set(opt.pointSets[0], 'visible', v))
            x.at(B)._icon.send('focus')
            assert.deepEqual(x.tips(), ['b'])
            x.close()
            x = await u.open({ pointSets: [{ title: 's', points: [{ latLng: A, title: 'a' }] }] }, (h) => ({ 'point-tooltip': ({ point, pointSet }) => h('i', `${point.title}@${pointSet.title}`) }))
            x.fire('mouseover', x.at(A))
            assert.deepEqual(x.tips(), ['a@s'], '提示插槽之參數')
        })

        it('PL13 彈窗之開關: 點另一點即換、圓點再點仍開、圖標再點即關、點空白關閉、圖標按Enter切換而其他鍵無作用; 沒有內容者不開啟且點擊傳到地圖', async function() {
            x = await u.open({ pointSets: [{ title: 's', points: [{ latLng: A, title: 'a' }, { latLng: B, title: 'b', type: 'icon' }, { latLng: C }] }] }, pop)
            let click = (c) => {
                x.fire('click', x.at(c))
                return x.pops()
            }
            assert.deepEqual([click(A), click(A), click(B), click(B), click(B), click(A)], [['a@s'], ['a@s'], ['b@s'], [], ['b@s'], ['a@s']])
            x.clickMap()
            assert.deepEqual(x.pops(), [])
            let n = 0
            x.map.on('click', () => n++)
            assert.deepEqual([click(C), n, click(A), n], [[], 1, ['a@s'], 1])
            let key = (keyCode) => {
                x.fire('keypress', x.at(B), { keyCode })
                return x.pops()
            }
            assert.deepEqual([key(32), key(13), key(13)], [['a@s'], ['b@s'], []])
        })

        it('PL14 點擊函數先於彈窗開啟: 函數內改該點之說明即為彈窗之內容, 開啟後再改亦隨之更新', async function() {
            let p = null
            x = await u.open({
                pointSetsClick: ({ point }) => {
                    p = point
                    p.msg = '1'
                    assert.deepEqual(x.pops(), [])
                },
                pointSets: [{ title: 's', points: [{ latLng: A, title: 'a' }] }]
            }, pop)
            x.fire('click', x.at(A))
            assert.deepEqual(x.pops(), ['a1@s'])
            p.msg = '2'
            await u.Vue.nextTick()
            assert.deepEqual(x.pops(), ['a2@s'])
        })

        it('PL15 開啟期間改內容、座標、錨點與集合名稱: 維持開啟, 內容更新並移到新座標; 改其他點者不移動; 內容改為無即關閉', async function() {
            x = await u.open({ pointSets: [{ title: 's', points: [{ latLng: A, title: 'a', size: 12 }, { latLng: B, title: 'b' }, { latLng: C, title: 'c', type: 'icon' }] }] }, both)
            let set = (k, key, v) => x.set((opt) => x.vm.$set(opt.pointSets[0].points[k], key, v))
            let pos = () => {
                let { lat, lng } = x.map._popup.getLatLng()
                return [lat, lng].map((v) => Math.round(v * 1e6) / 1e6)
            }
            for (let [k, c] of [[0, A], [2, C]]) {
                x.fire('mouseover', x.at(c))
                x.fire('click', x.at(c), { dx: k === 0 ? 6 : 0 })
                let popup = x.map._popup
                let old = pos()
                let title = 'abc'[k]
                await set(k, 'msg', '改')
                assert.deepEqual([x.pops(), pos()], [[`${title}改@s`], old])
                await x.set((opt) => {
                    opt.pointSets[0].title = `t${k}`
                })
                assert.deepEqual(x.pops(), [`${title}改@t${k}`])
                let n = 0
                x.map.on('move', () => n++)
                await set(1, 'latLng', [23, 121 + k / 10])
                assert.deepEqual([pos(), n], [old, 0], '其他點改變者不移動彈窗與地圖')
                await set(k, 'latLng', [23.3, 121.3])
                assert.deepEqual([pos(), x.at([23.3, 121.3]).getTooltip().getLatLng().lat, x.map._popup === popup], [[23.3, 121.3], 23.3, true])
                assert.deepEqual([x.pops().length, x.tips()], [1, [title]])
                await set(k, 'title', '')
                assert.deepEqual([x.pops(), x.tips()], [[], []])
                await set(k, 'title', title)
                await set(k, 'latLng', c)
                await x.set((opt) => {
                    opt.pointSets[0].title = 's'
                })
            }
        })

        it('PL16 錨點: 圓點為半徑之1/1.5, 圖標為其popupAnchor; 開啟期間改變者立即採用', async function() {
            x = await u.open({ pointSets: [{ points: [{ latLng: A, title: 'a', size: 9 }, { latLng: B, title: 'b', type: 'icon', ...ICON, popupAnchor: [3, -7] }] }] }, both)
            let offs = (l) => [l.getPopup().options.offset, l.getTooltip().options.offset]
            let set = (k, key, v) => x.set((opt) => x.vm.$set(opt.pointSets[0].points[k], key, v))
            x.fire('click', x.at(A))
            assert.deepEqual(offs(x.at(A)), [[0, -6], [0, -6]])
            let bottom = () => parseFloat(x.at(A).getPopup()._container.style.bottom)
            let b0 = bottom()
            await set(0, 'size', 12)
            assert.deepEqual([offs(x.at(A)), bottom() - b0], [[[0, -8], [0, -8]], 2])
            x.fire('click', x.at(B))
            assert.deepEqual(offs(x.at(B)), [[3, -7], [3, -7]])
            await set(1, 'popupAnchor', [4, -9])
            assert.deepEqual(offs(x.at(B)), [[4, -9], [4, -9]])
            x.fire('click', x.at(B))
            assert.deepEqual(x.pops(), [], '換圖標後再點仍只切換一次')
            await set(1, 'popupAnchor', [5, -9])
            x.fire('click', x.at(B))
            assert.deepEqual([x.pops().length, offs(x.at(B))[0]], [1, [5, -9]], '關閉期間改變者於開啟時採用')
            assert.equal(x.at(B).getPopup().options.maxWidth, 'auto', '內容之寬度不設上限')
            x.close()
            x = await u.open({ pointSets: [{ type: 'icon', ...ICON, points: [{ latLng: A, popupAnchor: [1, 2] }] }] })
            let { iconUrl, iconSize, popupAnchor } = x.at(A).options.icon.options
            assert.deepEqual([iconUrl, iconSize, popupAnchor], [SRC, [20, 30], [1, 2]], '點只給部分圖標鍵者, 其餘沿用集合所給')
        })

        it('PL17 內容之元件: 開啟時才建立, 可取得provide、全域方法與根元件, 事件照常; 關閉、隱藏、刪點、改型式、移除集合、卸載後皆銷毀', async function() {
            let life = []
            let hits = []
            u.Vue.prototype.$t = function(k) {
                return `${k}${this.$root === x.vm}`
            }
            let Child = {
                inject: ['token'],
                props: ['name'],
                created() {
                    life.push(1)
                },
                destroyed() {
                    life.push(-1)
                },
                render(h) {
                    return h('span', `${this.name}${this.token}${this.$t('k')}`)
                },
            }
            let slot = (h) => ({ point }) => h(Child, { props: { name: point.title }, on: { hit: (v) => hits.push(v) } })
            let live = () => life.reduce((a, b) => a + b, 0)
            x = await u.open({ pointSets: [{ points: [{ latLng: A, title: 'a' }, { latLng: B, title: 'b', type: 'icon' }] }, { points: [C] }] }, (h) => ({ 'point-popup': slot(h), 'point-tooltip': slot(h) }), { provide: { token: '父' } })
            assert.deepEqual(life, [])
            let ends = {
                點空白: () => x.clickMap(),
                closePopup: () => x.m.closePopup(),
                隱藏: () => x.set((opt) => x.vm.$set(opt.pointSets[0], 'visible', false)),
                改型式: () => x.set((opt) => opt.pointSets[0].points.forEach((v) => x.vm.$set(v, 'type', v.type === 'icon' ? 'circle' : 'icon'))),
                改為無效: () => x.set((opt) => opt.pointSets[0].points.forEach((v) => {
                    v.latLng = null
                })),
                刪點: () => x.set((opt) => {
                    opt.pointSets[0].points = []
                }),
                移除集合: () => x.set((opt) => opt.pointSets.splice(0, 2)),
                卸載: () => x.set((opt, vm) => {
                    vm.show = false
                }),
            }
            for (let [name, f] of Object.entries(ends)) {
                for (let c of [A, B]) {
                    await x.set((opt) => {
                        opt.pointSets = [{ points: [{ latLng: A, title: 'a' }, { latLng: B, title: 'b', type: 'icon' }] }, { points: [C] }]
                    })
                    x.fire('click', x.at(c))
                    let s = c === A ? 'a父ktrue' : 'b父ktrue'
                    assert.deepEqual([live(), x.pops(), x.tips()], [2, [s], [s]], name)
                    x.map._popup._contentNode.childNodes[0].childNodes[0].__vue__.$emit('hit', name)
                    x.at(c).closeTooltip()
                    assert.equal(live(), 1, '提示關閉即銷毀')
                    if (!['點空白', 'closePopup'].includes(name)) x.at(c).openTooltip()
                    await f()
                    assert.equal(live(), 0, `${name} ${c === A ? '圓點' : '圖標'}`)
                    if (name === '卸載') {
                        await x.set((opt, vm) => {
                            vm.show = true
                        })
                    }
                }
            }
            assert.deepEqual(hits, Object.keys(ends).flatMap((s) => [s, s]))
            delete u.Vue.prototype.$t
        })

        it('PL18 插槽內引用父層資料、執行期增減插槽: 開啟中之內容隨之更新, 移除插槽即關閉', async function() {
            x = await u.open({ pointSets: [{ points: [{ latLng: A, title: 'a' }] }] }, function(h) {
                let ext = this.ext
                return ext === '無' ? {} : { 'point-popup': ({ point }) => h('b', `${point.title}${ext}`) }
            })
            x.fire('click', x.at(A))
            assert.deepEqual(x.pops(), ['a'])
            await x.set((opt, vm) => {
                vm.ext = '乙'
            })
            assert.deepEqual(x.pops(), ['a乙'])
            await x.set((opt, vm) => {
                vm.ext = '無'
            })
            assert.deepEqual(x.pops(), [])
            x.fire('click', x.at(A))
            assert.deepEqual(x.pops(), [])
            await x.set((opt, vm) => {
                vm.ext = '丙'
            })
            x.fire('click', x.at(A))
            assert.deepEqual(x.pops(), ['a丙'])
        })

        it('PL19 使用端於點擊函數內取得之圖層: 可自行開啟, 內容為該點之內容; 換圖標後點擊仍只切換一次', async function() {
            let t = null
            x = await u.open({
                pointSetsClick: ({ ev }) => {
                    t = ev.target
                },
                pointSets: [{ title: 's', points: [{ latLng: A, title: 'a', type: 'icon' }] }]
            }, pop)
            x.fire('click', x.at(A))
            x.clickMap()
            t.openPopup()
            assert.deepEqual(x.pops(), ['a@s'])
            t.closePopup()
            t.setIcon(new u.L.Icon({ iconUrl: SRC, iconSize: [9, 9] }))
            x.fire('click', t)
            assert.deepEqual(x.pops(), ['a@s'])
            x.fire('click', t)
            assert.deepEqual(x.pops(), [])
            await x.set((opt) => {
                opt.pointSets[0].points[0].title = ''
            })
            t.openPopup()
            assert.deepEqual(x.pops(), [], '已無內容者由使用端開啟亦不開啟')
        })

        it('PL20 拖曳地圖途中移入: 提示於移動結束後才開啟, 期間不留下內容之元件', async function() {
            let n = 0
            x = await u.open({ pointSets: [{ points: [{ latLng: A, title: 'a' }] }] }, (h) => ({ 'point-tooltip': ({ point }) => h({ created: () => n++, destroyed: () => n--, render: (h) => h('i', 'a') }) }))
            let moving = true
            x.map.dragging = { moving: () => moving, disable: () => {} }
            x.fire('mouseover', x.at(A))
            assert.deepEqual([x.tips(), n], [[], 0])
            moving = false
            x.map.fire('moveend')
            assert.deepEqual([x.tips(), n], [['a'], 1])
            x.fire('mouseout', x.at(A))
            assert.deepEqual([x.tips(), n], [[], 0])
            x.at(A).getTooltip().getContent()()
            assert.equal(n, 1, '使用端自行取得內容而未開啟')
            await x.set((opt) => {
                opt.pointSets = []
            })
            assert.equal(n, 0, '移除集合時一併銷毀')
        })

    })

    describe('以id取得點', function() {

        it('PL21 popupFeatureById、popupPoint: 開啟並回傳座標; 重複者取第一個有效者; 數字與字串相同; 沒有該點回傳undefined; 沒有內容、未顯示者回傳null', async function() {
            x = await u.open({
                pointSets: [
                    { title: 's', points: [{ latLng: null, id: 'k', title: 'z' }, { latLng: A, id: 'k', title: 'a' }, { latLng: B, id: 'k', title: 'b' }, { latLng: C, id: 5, title: 'c' }, { latLng: D, id: 'none' }] },
                    { title: 't', points: [{ latLng: D, id: 'k', title: 'd' }, { latLng: D, id: 'l', title: 'l' }, { latLng: D, id: 'm', title: 'm' }] },
                    { title: 'v', visible: false, points: [{ latLng: D, id: 'hide', title: 'h' }] },
                ],
                polylineSets: [{ id: 'l', visible: false, latLngs: [A, B] }, { id: 'line', latLngs: [A, B] }],
            }, pop)
            let logs = []
            let log = console.log
            console.log = (s) => logs.push(s)
            try {
                let go = (id) => [x.m.popupFeatureById(id), x.pops()]
                assert.deepEqual(go('k'), [A, ['a@s']])
                assert.deepEqual(go('5'), [C, ['c@s']])
                assert.deepEqual(go(5), [C, ['c@s']])
                assert.deepEqual([x.m.popupPoint({ point: { id: 'm' } }), x.pops()], [D, ['m@t']])
                assert.deepEqual(go('none'), [null, ['m@t']])
                assert.deepEqual(go('hide'), [null, ['m@t']])
                assert.deepEqual([go('l'), go('line')[0], logs], [[D, ['l@t']], null, []], '與折線之id相同者以點為準; 折線有該圖層而沒有彈窗插槽')
                assert.deepEqual([go('zz')[0], x.m.popupPoint({}), logs], [undefined, undefined, ['invalid mapObject', 'invalid mapObject']])
                await x.set((opt) => {
                    opt.pointSets[0].points[1].id = 'new'
                })
                assert.deepEqual([go('k'), go('new')], [[B, ['b@s']], [A, ['a@s']]], '改id後以新者為準')
                x.close()
                logs = []
                let early = []
                x = await u.open({ pointSets: [{ points: [{ latLng: A, id: 'k' }] }] }, pop, {
                    mounted() {
                        early.push(this.$refs.m.popupFeatureById('k'))
                    },
                })
                assert.deepEqual([early, logs], [[undefined], ['invalid mapObject']], '地圖尚未就緒時視為沒有該點')
                x.vm.opt.pointSets.push({ points: [{ latLng: B, id: 'n' }] })
                await u.Vue.nextTick()
                x.m.runs.pointSets.flush()
                assert.deepEqual([x.m.pointSets.length, x.m.popupFeatureById('n')], [2, undefined], '新增之集合已處理而畫面尚未更新')
                await x.flush()
                assert.deepEqual(x.m.popupFeatureById('n'), null, '該點沒有內容')
            }
            finally {
                console.log = log
            }
        })

    })

    describe('移除與隨機對照', function() {

        it('PL22 移除集合後: 地圖之圖層與事件監聽數回到未加入前; 改資料中之卸載不拋錯', async function() {
            x = await u.open({ pointSets: [{ points: [A] }] }, both)
            let nums = () => [Object.keys(x.map._layers).length, Object.entries(x.map._events).filter(([k, v]) => v.length > 0).map(([k, v]) => `${k}${v.length}`).sort().join(), x.map.getPane('markerPane').childNodes.length]
            let old = nums()
            await x.set((opt) => opt.pointSets.push({ points: [{ latLng: B, title: 'b' }, { latLng: C, title: 'c', type: 'icon' }] }))
            x.fire('click', x.at(B))
            x.fire('click', x.at(C))
            assert.notDeepEqual(nums(), old)
            await x.set((opt) => opt.pointSets.pop())
            assert.deepEqual(nums(), old)
            x.vm.opt.pointSets[0].points.push(B)
            x.vm.show = false
            await u.Vue.nextTick()
            await assert.rejects(fetch('https://example.com/a'), /no network/)
            assert.deepEqual(u.errs.splice(0).map((e) => e.message), ['fetch https://example.com/a'], '測試之守門: 各案若有下載要求即轉紅')
        })

        it('PL23 隨機改動300輪: 圖形、樣式、次序與彈窗, 皆與直接以該設定掛載者相同', async function() {
            //固定種子之亂數
            let seed = 1670
            let rnd = () => {
                seed = (seed * 1103515245 + 12345) % 2147483648
                return seed / 2147483648
            }
            let int = (n) => Math.floor(rnd() * n)
            let pick = (r) => r[int(r.length)]
            let genPoint = () => ({ latLng: rnd() < 0.15 ? null : [22 + int(300) / 100, 120 + int(200) / 100], type: pick(['circle', 'circle', 'icon']), title: pick(['a', 'b', '']), msg: `${int(5)}`, size: 1 + int(6), fillColor: pick(['red', 'blue']), lineWidth: 1 + int(3), zIndexOffset: pick([null, 10, 20]), ...(rnd() < 0.3 ? { ...ICON, popupAnchor: [int(5), 0 - int(9)] } : {}) })
            let genSet = () => ({ title: pick(['甲', '乙']), visible: rnd() < 0.8, size: 2 + int(4), points: Array.from({ length: int(6) }, genPoint) })
            let genLine = () => ({ visible: rnd() < 0.7, latLngs: [[22 + rnd(), 120], [24, 121 + rnd()]] })
            let acts = [
                (opt) => pick(opt.pointSets).points.push(genPoint()),
                (opt) => pick(opt.pointSets).points.splice(int(4), 1),
                (opt) => pick(opt.pointSets).points.splice(int(4), 1, genPoint()),
                (opt) => pick(opt.pointSets).points.splice(int(3), 0, genPoint()),
                (opt) => {
                    let s = pick(opt.pointSets)
                    s.visible = !s.visible
                },
                (opt) => {
                    let s = pick(opt.polylineSets)
                    s.visible = !s.visible
                },
                ...['latLng', 'type', 'fillColor', 'size', 'lineWidth', 'zIndexOffset', 'title', 'msg'].map((key) => (opt) => {
                    let p = pick(pick(opt.pointSets).points)
                    if (p) p[key] = genPoint()[key]
                }),
                (opt) => {
                    pick(opt.pointSets).size = 2 + int(4)
                },
                (opt) => {
                    opt.pointSets.splice(int(3), 1, genSet())
                },
                (opt) => {
                    opt.pointSets.length < 4 ? opt.pointSets.push(genSet()) : opt.pointSets.pop()
                },
            ]
            let shot = (x) => ({
                stack: x.stack().map((l) => (l._latlng ? [l._latlng.lat, l._latlng.lng, l.getRadius(), l._radius, l.options.fillColor, l.options.color, l.options.weight, l.options.fillOpacity] : l._latlngs.length)),
                icons: x.m.pointSets.map((s, k) => s.points.map((p, i) => {
                    let l = x.m.$refs[`group:pointSet:${k}`][0].layers.getById(p.id)
                    return l && l._icon ? [l._latlng.lat, l._latlng.lng, l.options.icon.options, l.options.zIndexOffset, l._icon.style.zIndex, l._icon.src, i] : null
                })),
            })
            let kinds = { 有彈窗: 0, 無彈窗: 0, 維持開啟: 0 }
            for (let i = 0; i < 300; i++) {
                if (i % 30 === 0) {
                    if (x) x.close()
                    x = await u.open({ pointSets: [genSet(), genSet(), genSet()], polylineSets: [genLine(), genLine()] }, both)
                }
                let popup = x.map._popup && x.map._popup._map ? x.map._popup : null
                //開啟或關閉彈窗
                let layers = x.layers()
                let act = int(4)
                if (act === 0 && layers.length > 0) x.fire('click', pick(layers))
                if (act === 1) x.clickMap()
                let source = x.map._popup && x.map._popup._map ? x.map._popup._source : null
                //同一輪內至多三項改動
                await x.set((opt) => {
                    for (let k = 0; k <= int(3); k++) pick(acts)(opt)
                })
                let y = await u.open(JSON.parse(JSON.stringify(x.vm.opt)), both)
                assert.deepEqual(shot(x), shot(y), `第${i}輪之圖形`)
                //彈窗: 原開啟者之圖層仍在且仍有內容即維持開啟, 內容與位置同重新掛載後直接開啟該點者
                let want = []
                let k = source ? x.m.$refs : {}
                let set = source ? x.m.pointSets.findIndex((s, i) => s.points.some((p) => k[`group:pointSet:${i}`][0].layers.getById(p.id) === source)) : -1
                if (set >= 0 && source._map) {
                    let p = x.m.pointSets[set].points[source.kpoint]
                    y.m.popupPoint({ point: { id: p.id } })
                    want = y.pops()
                }
                assert.deepEqual(x.pops(), want, `第${i}輪之彈窗`)
                if (want.length > 0) {
                    let at = (x) => [x.map._popup._source.getLatLng(), x.map._popup.options.offset]
                    assert.deepEqual(at(x), at(y), `第${i}輪之彈窗位置`)
                    if (source._radius === undefined || source._radius <= 10) assert.deepEqual({ ...x.map._popup.getLatLng() }, { ...y.map._popup.getLatLng() })
                }
                kinds[want.length > 0 ? '有彈窗' : '無彈窗']++
                if (popup && popup === x.map._popup && popup._map) kinds.維持開啟++
                y.close()
            }
            assert.ok(Object.values(kinds).every((n) => n >= 20), `各種情形皆有相當數量: ${JSON.stringify(kinds)}`)
        })

    })

})
