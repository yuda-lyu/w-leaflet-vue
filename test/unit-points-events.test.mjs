//unit: 點圖層於更新、開關提示與彈窗之途中同步呼叫使用端之函數者(規則帳本 rulebook_data.md D3、S3、P4), 於node內以最小DOM替身掛載主元件
//  處理函數內查詢、改資料、移除元件、解除綁定、拋錯; 同一輪之顯隱與其他改動; 沒有內容之插槽; modifyItemsVisible之回傳值; 移動地圖
import assert from 'assert/strict'
import { initUnitMap } from './tools/unitMap.mjs'


let u = null
let x = null
let live = 0 //插槽內尚未銷毀之元件數
let A = [23.5, 121]
let B = [23.6, 121.2]
let C = [23.2, 121.4]
let FAR = [10, 100] //視野外
let SRC = 'data:image/png;base64,AA=='
let TYPES = ['circle', 'icon']

//both, 提示與彈窗之內容皆為元件, 供核對其生命週期; 空標題者沒有內容
let both = (h) => {
    let gen = (tag) => ({ point }) => {
        let cmp = { created: () => live++, destroyed: () => live--, render: (h) => h(tag, point.title) }
        return point.title ? h(cmp) : undefined
    }
    return { 'point-popup': gen('b'), 'point-tooltip': gen('i') }
}

let genPoints = (type) => [{ id: 'a', latLng: A, title: 'a', type }, { id: 'b', latLng: B, title: 'b', type }, { id: 'c', latLng: C, title: 'c', type }]
let genOpt = (type, more = {}) => ({ center: A, zoom: 7, pointSets: [{ points: genPoints(type), visible: true, ...more }] }) //visible須先存在, 其後改變才為Vue所知

//shot, 地圖上之各點, 不計建立之先後
let shot = (x) => ({
    circles: x.stack().map((l) => [l._latlng.lat, l._latlng.lng, l.getRadius(), l.options.fillColor, l.options.weight]),
    icons: x.layers().filter((l) => l._icon).map((l) => JSON.stringify([l._latlng, l.options.icon.options, l.options.zIndexOffset])).sort(),
})

//isSame, 核對各點與以現行設定重新掛載者相同
let isSame = async (msg) => {
    let y = await u.open(JSON.parse(JSON.stringify(x.vm.opt)), both)
    assert.deepEqual(shot(x), shot(y), msg)
    y.close()
}

//quiet, 執行f期間收集console之輸出
let quiet = async (key, f) => {
    let logs = []
    let old = console[key]
    console[key] = (...a) => logs.push(a.join(' '))
    try {
        await f()
    }
    finally {
        console[key] = old
    }
    return logs
}

let msgs = () => u.errs.splice(0).map((e) => e.message)


describe('unit-points-events', function() {

    before(async function() {
        u = await initUnitMap(process.env.UNIT_CMP) //給改前版主元件之網址即以改前版執行
    })
    after(function() {
        u.restore()
    })
    afterEach(function() {
        let errs = msgs()
        if (x) x.close()
        x = null
        errs.push(...msgs())
        let n = live
        live = 0
        assert.deepEqual([errs, n], [[], 0], '全程(含卸載)無例外與警告, 插槽內之元件皆已銷毀')
    })

    describe('同一輪之顯隱與其他改動', function() {

        //各項改動, 以及原開啟彈窗之第一點於改動後(維持顯示者)彈窗之內容
        let acts = {
            不變: [() => {}, ['a']],
            移到視野外: [(s) => {
                s.points[0].latLng = FAR
            }, ['a']],
            略為移動: [(s) => {
                s.points[0].latLng = [23.51, 121]
            }, ['a']],
            改型式: [(s) => {
                s.points[0].type = s.points[0].type === 'icon' ? 'circle' : 'icon'
            }, []],
            改為無效: [(s) => {
                s.points[0].latLng = null
            }, []],
            改說明: [(s) => {
                s.points[0].title = 'a2'
            }, ['a2']],
            刪除該點而由下一點遞補: [(s) => s.points.splice(0, 1), ['b']],
            刪除他點: [(s) => s.points.pop(), ['a']],
            全部刪除: [(s) => {
                s.points = []
            }, []],
            新增: [(s) => s.points.push({ id: 'd', latLng: [23.7, 121.3], title: 'd' }), ['a']],
            移動兼增刪與改型式: [(s) => {
                s.points[0].latLng = FAR
                s.points[1].type = 'icon'
                s.points.splice(2, 1, { id: 'd', latLng: [23.7, 121.3] }, { id: 'e', latLng: C })
            }, ['a']],
        }

        for (let type of TYPES) {
            it(`PL28 ${type}: 顯隱與移動、改型式、增刪、改內容同一輪發生: 最終與重新掛載相同, 不移動地圖, 隱藏者彈窗關閉而維持顯示者照舊`, async function() {
                for (let [name, [act, pops]] of Object.entries(acts)) {
                    for (let [v0, v1] of [[true, false], [false, true], [false, false], [true, true]]) {
                        let msg = `${name} ${v0}→${v1}`
                        x = await u.open(genOpt(type, { visible: v0 }), both)
                        if (v0) x.fire('click', x.at(A))
                        assert.deepEqual([x.pops(), x.tips()], v0 ? [['a'], ['a']] : [[], []], msg)
                        let evs = []
                        x.map.on('autopanstart movestart moveend popupopen popupclose', (ev) => evs.push(ev.type))
                        await x.set((opt) => {
                            opt.pointSets[0].visible = v1
                            act(opt.pointSets[0])
                        })
                        let want = v0 && v1 ? pops : []
                        assert.deepEqual([x.pops(), x.tips(), live], [want, want, want.length * 2], msg)
                        if (v0 && v1 && act === acts.移到視野外[0]) assert.ok(evs.includes('autopanstart'), '對照: 維持顯示者, 彈窗隨點移到視野外時會移動地圖')
                        else if (!v0 || !v1 || !name.startsWith('移動兼')) assert.deepEqual(evs, v0 && want.length === 0 ? ['popupclose'] : [], msg)
                        await isSame(msg)
                        //其後仍可顯示與開啟
                        await x.set((opt) => {
                            opt.pointSets[0].visible = true
                            opt.pointSets[0].points = genPoints(type)
                        })
                        if (x.pops().length === 0) x.fire('click', x.at(A))
                        assert.deepEqual([x.layers().length, x.pops()], [3, ['a']], `${msg} 之後`)
                        x.close()
                        assert.deepEqual([msgs(), live], [[], 0], msg)
                    }
                }
            })
        }

    })

    describe('更新途中之事件處理函數', function() {

        //各種改動, 其後各點之查詢結果: 座標為可開啟, null為有該點而未開啟, undefined為沒有該點
        let acts = {
            刪最後一點: ['c', (opt) => opt.pointSets[0].points.pop(), { a: A, b: B, c: undefined }],
            刪第一點: ['a', (opt) => opt.pointSets[0].points.shift(), { a: undefined, b: B, c: C }],
            刪開啟中以外之點: ['b', (opt) => opt.pointSets[0].points.shift(), { a: undefined, b: B, c: C }],
            只留一點: ['b', (opt) => opt.pointSets[0].points.splice(1, 2), { a: A, b: undefined, c: undefined }],
            改型式: ['a', (opt) => {
                opt.pointSets[0].points[0].type = opt.pointSets[0].points[0].type === 'icon' ? 'circle' : 'icon'
            }, { a: A, b: B, c: C }],
            改為無效: ['b', (opt) => {
                opt.pointSets[0].points[1].latLng = null
            }, { a: A, b: undefined, c: C }],
            刪一點增一點: ['c', (opt) => {
                opt.pointSets[0].points.pop()
                opt.pointSets[0].points.unshift({ id: 'd', latLng: [23.7, 121.3], title: 'd' })
            }, { a: A, b: B, c: undefined, d: [23.7, 121.3] }],
            隱藏: ['a', (opt) => {
                opt.pointSets[0].visible = false
            }, { a: null, b: null, c: null }],
            隱藏兼刪點: ['a', (opt) => {
                opt.pointSets[0].visible = false
                opt.pointSets[0].points.shift()
            }, { a: undefined, b: null, c: null }],
            移除集合: ['a', (opt) => opt.pointSets.pop(), { a: undefined, b: undefined, c: undefined }],
        }
        let evs = ['popupclose', 'tooltipclose', 'layerremove', 'layeradd', 'move']

        for (let type of TYPES) {
            it(`PL29 ${type}: 處理函數內以四個公開方法查詢: 皆不拋錯, 仍在之點可開啟並回傳座標, 已移除者為undefined, 未顯示者為null; 結束後地圖上之點正確`, async function() {
                let seen = new Set()
                for (let [name, [id, act, want]] of Object.entries(acts)) {
                    for (let ev of evs) {
                        let msg = `${name} ${ev}`
                        x = await u.open(genOpt(type), both)
                        x.m.popupFeatureById(id)
                        x.fire('mouseover', x.m.$refs['group:pointSet:0'][0].layers.getById(id))
                        let results = []
                        let busy = false
                        let f = (e) => {
                            if (busy || (e.layer && e.layer.kpoint === undefined)) return
                            busy = true
                            for (let k of Object.keys(want)) {
                                let r = x.m.popupFeatureById(k)
                                results.push([k, r])
                                assert.deepEqual([x.m.popupPoint({ point: { id: k } }), x.m.popupPolyline({ polylineSet: { id: 'zz' } }), x.m.popupPolygon({ polygonSet: { id: 'zz' } })], [r, undefined, undefined])
                            }
                            busy = false
                        }
                        if (ev === 'move') x.layers().forEach((l) => l.on(ev, f))
                        else x.map.on(ev, f)
                        await quiet('log', () => x.set((opt) => act(opt)))
                        for (let [k, r] of results) {
                            seen.add(ev)
                            //新增與改型式之點尚未加入地圖者為null, 其餘即使尚未輪到更新亦為更新後之座標
                            let isMid = r === null && want[k] && ['layeradd', 'move'].includes(ev)
                            if (!isMid) assert.deepEqual(r, want[k], `${msg} ${k}`)
                        }
                        assert.deepEqual(msgs(), [], msg)
                        x.map.off(ev, f)
                        await isSame(msg)
                        assert.equal(live, x.pops().length + x.tips().length, `${msg} 內容之元件`)
                        x.close()
                    }
                }
                assert.deepEqual([...seen].sort(), [...evs].sort(), '各事件皆有觸發')
            })
        }

        it('PL30 處理函數拋錯: 該輪之更新仍做完, 錯誤照常回報一次; 其後彈窗照常開關', async function() {
            let n = 0
            for (let type of TYPES) {
                for (let [name, [id, act]] of Object.entries(acts)) {
                    for (let ev of ['popupclose', 'tooltipclose', 'layerremove', 'layeradd', '點之remove', '點之popupclose', '點之add', '彈窗之remove', '全部']) {
                        let msg = `${type} ${name} ${ev}`
                        x = await u.open(genOpt(type), both)
                        x.m.popupFeatureById(id)
                        let layer = x.map._popup._source
                        x.fire('mouseover', layer)
                        let isOn = true
                        let isHit = false
                        let f = () => {
                            if (!isOn) return
                            isHit = true
                            throw new Error('使用端')
                        }
                        if (ev === '全部') {
                            x.map.on('popupclose tooltipclose layerremove layeradd', f)
                            x.layers().forEach((l) => l.on('remove add move popupclose tooltipclose', f))
                        }
                        else if (ev === '彈窗之remove') x.map._popup.on('remove', f)
                        else if (ev.startsWith('點之')) layer._events[ev.slice(2)] = [{ fn: f }, ...(layer._events[ev.slice(2)] || [])] //先於內部之監聽者
                        else x.map.on(ev, f)
                        await x.set((opt) => act(opt))
                        assert.deepEqual(msgs(), isHit ? ['使用端'] : [], msg)
                        n += isHit ? 1 : 0
                        isOn = false
                        await isSame(msg)
                        assert.equal(live, x.pops().length + x.tips().length, `${msg} 內容之元件`)
                        //還原後各點照常
                        await x.set((opt) => {
                            opt.pointSets = genOpt(type).pointSets
                        })
                        for (let [k, c] of [['a', A], ['b', B], ['c', C]]) assert.deepEqual([x.m.popupFeatureById(k), x.pops()], [c, [k]], msg)
                        x.clickMap()
                        assert.deepEqual(x.pops(), [], msg)
                        x.close()
                    }
                }
            }
            assert.ok(n > 100, `確有觸發之情形: ${n}`)
        })

        //sites, 會同步引發事件之各處: [引發之事件, 事前之準備, 動作]
        let get0 = (id) => x.m.$refs['group:pointSet:0'][0].layers.getById(id)
        let sites = {
            加入: ['layeradd', () => {}, () => x.set((opt) => opt.pointSets[0].points.push({ id: 'd', latLng: [23.7, 121.3], title: 'd' }))],
            移除: ['layerremove', () => {}, () => x.set((opt) => opt.pointSets[0].points.pop())],
            移除而關閉彈窗: ['popupclose', () => x.m.popupFeatureById('c'), () => x.set((opt) => opt.pointSets[0].points.pop())],
            移除而關閉提示: ['tooltipclose', () => x.fire('mouseover', get0('c')), () => x.set((opt) => opt.pointSets[0].points.pop())],
            移動而平移地圖: ['autopanstart', () => x.m.popupFeatureById('a'), () => x.set((opt) => {
                opt.pointSets[0].points[0].latLng = FAR
            })],
            隱藏: ['popupclose', () => x.m.popupFeatureById('a'), () => x.set((opt) => {
                opt.pointSets[0].visible = false
            })],
            顯示: ['layeradd', () => x.set((opt) => {
                opt.pointSets[0].visible = false
            }), () => x.set((opt) => {
                opt.pointSets[0].visible = true
            })],
            移除集合: ['popupclose', () => x.m.popupFeatureById('a'), () => x.set((opt) => opt.pointSets.pop())],
            內容變空: ['popupclose', () => x.m.popupFeatureById('a'), () => x.set((opt) => {
                opt.pointSets[0].points[0].title = ''
            })],
            移入: ['tooltipopen', () => {}, () => x.fire('mouseover', get0('a'))],
            移出: ['tooltipclose', () => x.fire('mouseover', get0('a')), () => x.fire('mouseout', get0('a'))],
            點擊而開啟提示: ['tooltipopen', () => {}, () => x.fire('click', get0('a'))],
            點擊而開啟彈窗: ['popupopen', () => {}, () => x.fire('click', get0('a'))],
            依id開啟另一點而關閉前一彈窗: ['popupclose', () => x.m.popupFeatureById('b'), () => x.m.popupFeatureById('a')],
            依id開啟: ['popupopen', () => {}, () => x.m.popupFeatureById('a')],
            拖曳結束後開啟提示: ['tooltipopen', () => {
                x.map.dragging.moving = () => true
                x.fire('mouseover', get0('a'))
                x.map.dragging.moving = () => false
            }, () => x.map.fire('moveend')],
            呼叫點擊函數: ['', () => {}, () => x.fire('click', get0('a'))],
            呼叫提示之插槽: ['', () => {}, () => x.fire('mouseover', get0('a'))],
            呼叫彈窗之插槽: ['', () => {}, () => x.m.popupFeatureById('a')],
        }
        //uses, 處理函數內所做之事, 以及由使用者操作或公開方法引發者是否拋出錯誤
        let uses = {
            改資料: () => {
                x.vm.opt.pointSets = [{ points: [{ id: 'a', latLng: A, title: 'n' }, { id: 'e', latLng: C, title: 'e', type: 'icon' }] }]
            },
            查詢: () => {
                for (let id of ['a', 'b', 'c', 'zz']) {
                    x.m.popupFeatureById(id)
                    x.m.popupPoint({ point: { id } })
                }
            },
            移除元件: () => x.m.$destroy(),
            解除綁定: () => x.layers().forEach((l) => l.unbindPopup().unbindTooltip()),
            拋錯: () => {
                throw new Error('使用端')
            },
        }

        for (let [use, fun] of Object.entries(uses)) {
            it(`PL31 會同步引發事件之各處, 處理函數內${use}: 不停在半途, 其後照常`, async function() {
                for (let type of TYPES) {
                    for (let [site, [ev, before, act]] of Object.entries(sites)) {
                        let msg = `${type} ${site}`
                        let n = 0
                        let isOn = false
                        let hit = () => {
                            if (isOn && n++ === 0) fun()
                        }
                        let slots = (h) => Object.fromEntries(Object.entries(both(h)).map(([k, f]) => [k, (v) => {
                            if (site.endsWith('插槽')) hit()
                            return f(v)
                        }]))
                        x = await u.open({ ...genOpt(type), pointSetsClick: site === '呼叫點擊函數' ? hit : () => {} }, slots)
                        await before()
                        isOn = true
                        if (ev) x.map.on(ev, hit)
                        let thrown = []
                        await quiet('log', async() => {
                            try {
                                await act()
                            }
                            catch (err) {
                                thrown.push(err.message)
                            }
                        })
                        assert.ok(n > 0, `${msg} 有觸發`)
                        //錯誤: 改資料中者由Vue回報, 使用者操作者照常拋出, 公開方法不拋出
                        let errs = [...msgs(), ...thrown]
                        assert.deepEqual(errs, use === '拋錯' && !site.startsWith('依id') ? ['使用端'] : [], msg)
                        if (use === '移除元件') {
                            assert.equal(live, 0, `${msg} 內容之元件`)
                            x.close()
                            continue
                        }
                        await x.flush()
                        await isSame(msg)
                        assert.equal(live, x.pops().length + x.tips().length, `${msg} 內容之元件`)
                        //其後照常
                        await x.set((opt) => {
                            opt.pointSets = genOpt(type).pointSets
                        })
                        x.clickMap()
                        for (let [k, c] of [['b', B], ['a', A]]) {
                            x.fire('click', x.at(c))
                            assert.deepEqual(x.pops(), [k], `${msg} 之後`)
                            x.fire('mouseout', x.at(c))
                        }
                        assert.deepEqual([x.tips(), live], [[], 1], `${msg} 之後`)
                        x.close()
                        assert.deepEqual([msgs(), live], [[], 0], msg)
                    }
                }
            })
        }

    })

    describe('使用端改過之點與解除綁定', function() {

        it('PL32 點擊函數內改過該點之型式、圖標、樣式、id與座標: 彈窗照常, 其後改資料時依圖層現況更新, 與重新掛載相同', async function() {
            let icon = { iconSrc: SRC, iconSize: [20, 30], iconAnchor: [10, 30] }
            let muts = {
                型式: (p) => {
                    p.type = p.type === 'icon' ? 'circle' : 'icon'
                },
                移除圖標: (p) => {
                    p.icon = null
                },
                圖標內容: (p) => {
                    p.icon.options.iconUrl = 'new'
                },
                樣式: (p) => {
                    p.style = null
                },
                樣式內容: (p) => {
                    if (p.style) Object.assign(p.style, { fillColor: 'red', weight: 9, radius: 9 })
                },
                次序調整數字: (p) => {
                    p.zIndexOffset = 9
                },
                座標: (p) => {
                    p.useLatLng = null
                },
                識別字: (p) => {
                    p.id = 'zz'
                },
            }
            //其後之改動: 含改成與使用端所改者相同之值
            let nexts = {
                同所改: (p) => Object.assign(p, { type: p.type === 'icon' ? 'circle' : 'icon' }),
                同樣式: (p) => Object.assign(p, { fillColor: 'red', lineWidth: 9, size: 9, zIndexOffset: 9 }),
                同圖標: (p) => Object.assign(p, { iconSrc: 'new' }),
                移動: (p) => Object.assign(p, { latLng: [23.51, 121] }),
            }
            for (let type of TYPES) {
                for (let [name, mut] of Object.entries(muts)) {
                    for (let [next, change] of Object.entries(nexts)) {
                        let msg = `${type} ${name} ${next}`
                        x = await u.open({
                            pointSets: [{ points: [{ id: 'a', latLng: A, title: 'a', type, ...icon, fillColor: 'blue', lineWidth: 1, size: 3 }, { id: 'b', latLng: B, type }] }],
                            pointSetsClick: ({ point }) => mut(point),
                        }, both)
                        x.fire('click', x.at(A))
                        assert.deepEqual([x.pops(), x.tips()], [['a'], ['a']], msg)
                        assert.deepEqual(x.m.popupFeatureById('a'), A, msg)
                        await x.set((opt) => {
                            change(opt.pointSets[0].points[0])
                        })
                        assert.deepEqual(msgs(), [], msg)
                        await isSame(msg)
                        x.close()
                    }
                }
            }
        })

        it('PL33 開啟之事件內解除綁定或換成使用端自己之彈窗: 原操作不拋錯, 開啟中者仍隨內容更新並於移除時關閉; 再次開啟沿用原物件而不重複', async function() {
            let opens = {
                點擊: () => x.fire('click', x.at(A)),
                依id: () => x.m.popupFeatureById('a'),
                移入: () => x.fire('mouseover', x.at(A)),
                聚焦: () => x.at(A)._icon.send('focus'),
                Enter: () => x.fire('keypress', x.at(A), { keyCode: 13 }),
            }
            for (let type of TYPES) {
                for (let [name, open] of Object.entries(opens)) {
                    if (type === 'circle' && ['聚焦', 'Enter'].includes(name)) continue
                    let msg = `${type} ${name}`
                    x = await u.open(genOpt(type), both)
                    let layer = x.at(A)
                    let news = { popup: [], tooltip: [] }
                    let f = (ev) => {
                        let kind = ev.type.slice(0, -4)
                        news[kind].push(ev[kind])
                        if (kind === 'popup') layer.unbindPopup()
                        else layer._tooltip = null //unbindTooltip會先關閉, 此處為只解除而未關閉者
                    }
                    layer.on('popupopen tooltipopen', f)
                    let r = open()
                    if (name === '依id') assert.equal(r, null, '已解除綁定')
                    let now = () => [x.pops(), x.tips()]
                    let old = now()
                    assert.ok(old.flat().length > 0, msg)
                    await x.set((opt) => {
                        opt.pointSets[0].points[0].title = 'a2'
                    })
                    assert.deepEqual(now(), old.map((r) => r.map(() => 'a2')), `${msg} 內容更新`)
                    open()
                    let isToggle = type === 'icon' && ['點擊', 'Enter'].includes(name) //圖標再點即關
                    assert.deepEqual(now(), old.map((r, k) => r.filter(() => k === 1 || !isToggle).map(() => 'a2')), `${msg} 再次開啟不重複`)
                    assert.ok(Object.values(news).every((r) => new Set(r).size <= 1), `${msg} 沿用原物件`)
                    await x.set((opt) => opt.pointSets[0].points.splice(0, 1, { id: 'a', latLng: A, title: '', type }))
                    assert.deepEqual([now(), live], [[[], []], 0], `${msg} 內容變空`)
                    await x.set((opt) => {
                        opt.pointSets[0].points[0].title = 'a3'
                    })
                    open()
                    assert.deepEqual(now(), old.map((r) => r.map(() => 'a3')), msg)
                    await x.set((opt) => opt.pointSets.pop())
                    assert.deepEqual([now(), live], [[[], []], 0], `${msg} 移除`)
                    x.close()
                }
                //換成使用端自己者
                x = await u.open(genOpt(type), both)
                let layer = x.at(A)
                layer.once('tooltipopen', () => {
                    layer._tooltip = new u.L.Tooltip()
                })
                x.fire('mouseover', layer)
                assert.deepEqual(x.tips(), ['a'])
                await x.set((opt) => opt.pointSets.pop())
                assert.deepEqual([x.tips(), live], [[], 0])
                x.close()
            }
        })

    })

    describe('使用端直接使用提示與彈窗之物件', function() {

        let bad = () => {
            throw new Error('使用端')
        }

        it('PL42 於指定位置開啟、以同一類別另建、其自身之處理函數拋錯、隱藏途中開啟、移除該點之圖層: 皆同Leaflet, 圖標與提示以aria-describedby相連', async function() {
            for (let type of TYPES) {
                x = await u.open(genOpt(type), both)
                let [a, b] = [x.at(A), x.at(B)]

                //於指定位置開啟, 首次開啟後才可由圖層取得提示與彈窗
                x.fire('click', a)
                x.fire('mouseout', a)
                let at = [23.51, 121.1]
                a.openPopup(at)
                let { lat, lng } = a.getPopup().getLatLng()
                assert.deepEqual([[lat, lng], x.pops()], [at, ['a']], type)

                //彈窗自身之處理函數拋錯: 前一彈窗照常關閉, 後一彈窗照常開啟
                a.getPopup().once('remove', bad)
                assert.deepEqual([x.m.popupFeatureById('b'), x.pops(), live], [B, ['b'], 1], type)

                //更新途中送出之事件, 其處理函數拋錯者仍可接續呼叫, 錯誤照常回報
                let r = null
                b.once('own', bad)
                x.map.once('tooltipopen', () => {
                    r = b.fire('own')
                })
                assert.throws(() => x.fire('mouseover', a), /使用端/)
                assert.deepEqual([r === b, x.tips()], [true, ['a']], type)
                if (type === 'icon') assert.equal(a._icon.getAttribute('aria-describedby'), a.getTooltip().getElement().getAttribute('id'))

                //以同一類別另建者不屬於任何點, 照常開啟
                for (let kind of ['Popup', 'Tooltip']) {
                    let own = new (a[`get${kind}`]().constructor)()
                    own.setLatLng(C).setContent('自建').openOn(x.map)
                    assert.ok(own.isOpen(), `${type} ${kind}`)
                    own.remove()
                }

                //移除該點之圖層: 提示與彈窗隨之關閉
                a.openPopup()
                a.openTooltip()
                assert.deepEqual([x.pops(), x.tips()], [['a'], ['a']], type)
                a.remove()
                assert.deepEqual([x.pops(), x.tips(), live], [[], [], 0], type)

                //隱藏途中於視野外開啟: 不開啟亦不移動地圖
                let evs = []
                x.map.on('autopanstart', (ev) => evs.push(ev.type))
                b.openPopup()
                x.map.once('popupclose', () => b.openPopup(FAR))
                await x.set((opt) => {
                    opt.pointSets[0].visible = false
                })
                assert.deepEqual([x.pops(), evs, live], [[], [], 0], type)
                await x.set((opt) => {
                    opt.pointSets[0].visible = true
                })
                b.openPopup(FAR)
                assert.deepEqual([x.pops(), evs], [['b'], ['autopanstart']], '對照: 顯示中者')
                x.close()
            }
        })

    })

    describe('沒有內容者不開啟', function() {

        it('PL34 使用端以任何方式開啟沒有內容或未顯示之點: 不開啟, 亦不關閉他點之彈窗; 有內容者照常', async function() {
            let opens = {
                'layer.openPopup': (l) => l.openPopup(),
                'layer.togglePopup': (l) => l.togglePopup(),
                'layer.openTooltip': (l) => l.openTooltip(),
                'layer.toggleTooltip': (l) => l.toggleTooltip(),
                'popup.openOn': (l) => l.getPopup().openOn(x.map),
                'popup.addTo': (l) => l.getPopup().addTo(x.map),
                'tooltip.openOn': (l) => l.getTooltip().openOn(x.map),
                'tooltip.addTo': (l) => l.getTooltip().addTo(x.map),
                'map.openPopup': (l) => x.map.openPopup(l.getPopup()),
                'map.openTooltip': (l) => x.map.openTooltip(l.getTooltip()),
                'map.addLayer': (l) => x.map.addLayer(l.getPopup()),
                'popupFeatureById': () => x.m.popupFeatureById('a'),
            }
            for (let type of TYPES) {
                for (let [name, open] of Object.entries(opens)) {
                    let msg = `${type} ${name}`
                    x = await u.open(genOpt(type), both)
                    let l = x.at(A)
                    x.fire('click', l)
                    x.fire('mouseout', l)
                    x.clickMap()
                    assert.deepEqual([x.pops(), x.tips(), live], [[], [], 0], msg)
                    open(l)
                    assert.deepEqual([...x.pops(), ...x.tips()], ['a'], `${msg} 有內容`)
                    x.fire('mouseout', l)
                    await x.set((opt) => {
                        opt.pointSets[0].points[0].title = ''
                    })
                    x.fire('click', x.at(B))
                    x.fire('mouseout', x.at(B))
                    let keep = x.map._popup
                    let evs = []
                    x.map.on('popupopen popupclose tooltipopen tooltipclose', (ev) => evs.push(ev.type))
                    open(l)
                    assert.deepEqual([x.pops(), x.tips(), evs, x.map._popup === keep, live], [['b'], [], [], true, 1], `${msg} 沒有內容`)
                    await x.set((opt) => {
                        opt.pointSets[0].points[0].title = 'a'
                        opt.pointSets[0].visible = false
                    })
                    evs = []
                    open(l)
                    assert.deepEqual([x.pops(), x.tips(), evs, live], [[], [], [], 0], `${msg} 未顯示`)
                    assert.deepEqual([l.getPopup().getContent()(), live], ['', 0], '未顯示者之內容為空')
                    x.close()
                }
            }
        })

        it('PL35 拖曳地圖途中移入後: 撤掉插槽、改為沒有內容、隱藏、移除者於拖曳結束後不開啟; 撤掉後恢復者已取消; 其餘照常開啟, 途中之其他移動不算結束', async function() {
            let ends = {
                照常: [() => {}, ['a']],
                換插槽: [(opt, vm) => {
                    vm.ext = '換'
                }, ['a']],
                撤掉插槽: [(opt, vm) => {
                    vm.ext = '無'
                }, []],
                改為沒有內容: [(opt) => {
                    opt.pointSets[0].points[0].title = ''
                }, []],
                隱藏: [(opt) => {
                    opt.pointSets[0].visible = false
                }, []],
                刪點: [(opt) => {
                    opt.pointSets[0].points = []
                }, []],
                移除集合: [(opt) => opt.pointSets.pop(), []],
            }
            for (let type of TYPES) {
                for (let [name, [act, want]] of Object.entries(ends)) {
                    let msg = `${type} ${name}`
                    x = await u.open(genOpt(type), function(h) {
                        return this.ext === '無' ? {} : both(h)
                    })
                    let moving = true
                    x.map.dragging.moving = () => moving
                    let nums = () => x.map._events.moveend.length
                    let n = nums()
                    let opens = 0
                    x.map.on('tooltipopen', () => opens++)
                    x.fire('mouseover', x.at(A))
                    assert.deepEqual([x.tips(), live, nums()], [[], 0, n + 1], msg)
                    await x.set(act)
                    if (name === '移除集合') assert.equal(nums(), n, `${msg} 已解除監聽`)
                    x.map.fire('moveend')
                    assert.deepEqual([x.tips(), opens, live], [[], 0, 0], `${msg} 尚未結束`)
                    moving = false
                    x.map.fire('moveend')
                    assert.deepEqual([x.tips(), opens, live, nums()], [want, want.length, want.length, n], msg)
                    x.map.fire('moveend')
                    assert.equal(opens, want.length, `${msg} 只開啟一次`)
                    x.close()
                }
            }
            //撤掉後於拖曳結束前恢復
            x = await u.open(genOpt('circle'), function(h) {
                return this.ext === '無' ? {} : both(h)
            })
            let moving = true
            x.map.dragging.moving = () => moving
            for (let c of [A, B]) x.fire('mouseover', x.at(c))
            await x.set((opt, vm) => {
                vm.ext = '無'
            })
            await x.set((opt, vm) => {
                vm.ext = ''
            })
            x.fire('mouseover', x.at(C))
            moving = false
            x.map.fire('moveend')
            assert.deepEqual([x.tips(), live], [['c'], 1])
            //下次拖曳時重新等待; 同一次拖曳中再次移入同一點者立即開啟
            x.fire('mouseout', x.at(C))
            moving = true
            x.fire('mouseover', x.at(C))
            assert.deepEqual(x.tips(), [])
            x.fire('mouseover', x.at(C))
            assert.deepEqual(x.tips(), ['c'])
        })

        it('PL36 插槽只有註解與空白文字者視為沒有內容, 提示與彈窗相同: 首次開啟、開啟期間變空、變空後又有內容', async function() {
            let Wait = () => new Promise(() => {})
            let nodes = {
                有: (h) => [h('b', '有')],
                文字: () => ['字'],
                數字零: () => [0],
                空元素: (h) => [h('b')],
                註解與文字: (h) => [h(), '字'],
                非同步: (h) => [h(), h(Wait)],
            }
            let nones = {
                單一註解: (h) => h(),
                兩個註解: (h) => [h(), h()],
                空字串: () => '',
                空字串節點: () => ['', ''],
                空白: () => [' \n\t'],
                註解與空白: (h) => [h(), ' ', h()],
                空陣列: () => [],
                無: () => undefined,
            }
            let kinds = { popup: [(l) => x.fire('click', l), () => x.pops()], tooltip: [(l) => x.fire('mouseover', l), () => x.tips()] }
            for (let type of TYPES) {
                for (let [kind, [open, texts]] of Object.entries(kinds)) {
                    let start = async (key) => {
                        x = await u.open(genOpt(type), function(h) {
                            return { [`point-${kind}`]: () => ({ ...nodes, ...nones })[this.ext || key](h) }
                        })
                    }
                    let to = (ext) => x.set((opt, vm) => {
                        vm.ext = ext
                    })
                    for (let key of Object.keys(nodes)) {
                        await start(key)
                        open(x.at(A))
                        assert.equal(texts().length, 1, `${type} ${kind} ${key}`)
                        x.close()
                    }
                    for (let key of Object.keys(nones)) {
                        let msg = `${type} ${kind} ${key}`
                        await start(key)
                        open(x.at(A))
                        assert.deepEqual(texts(), [], `${msg} 首次`)
                        await to('有')
                        assert.deepEqual(texts(), [], `${msg} 不自行開啟`)
                        open(x.at(A))
                        assert.deepEqual(texts(), ['有'], `${msg} 有內容後`)
                        await to(key)
                        assert.deepEqual(texts(), [], `${msg} 開啟期間變空`)
                        open(x.at(A))
                        assert.deepEqual(texts(), [], `${msg} 變空後`)
                        await to('有')
                        open(x.at(A))
                        assert.deepEqual(texts(), ['有'], `${msg} 又有內容`)
                        x.close()
                    }
                }
            }
        })

    })

    describe('插槽拋錯', function() {

        it('PL41 插槽拋錯者視為沒有內容而不開啟, 錯誤由Vue回報; 開啟期間拋錯者保留前次之內容; 恢復後照常', async function() {
            for (let type of TYPES) {
                let isBad = true
                x = await u.open(genOpt(type), (h) => {
                    let slots = both(h)
                    let wrap = (f) => (msg) => {
                        if (isBad) throw new Error('插槽')
                        return f(msg)
                    }
                    return { 'point-popup': wrap(slots['point-popup']), 'point-tooltip': wrap(slots['point-tooltip']) }
                })
                let now = () => [x.pops(), x.tips(), live]
                let isReported = () => {
                    let r = msgs()
                    return r.length > 0 && r.every((v) => v === '插槽')
                }
                x.fire('click', x.at(A))
                assert.deepEqual([now(), x.m.popupFeatureById('a'), isReported()], [[[], [], 0], null, true], type)
                isBad = false
                x.fire('click', x.at(A))
                assert.deepEqual([now(), msgs()], [[['a'], ['a'], 2], []], type)
                isBad = true
                await x.set((opt) => {
                    opt.pointSets[0].points[0].title = 'a2'
                })
                assert.deepEqual([now(), isReported()], [[['a'], ['a'], 2], true], type)
                isBad = false
                await x.set((opt) => {
                    opt.pointSets[0].points[0].title = 'a3'
                })
                assert.deepEqual([now(), msgs()], [[['a3'], ['a3'], 2], []], type)
                x.close()
            }
        })

    })

    describe('公開方法', function() {

        it('PL37 popupFeatureById 本次沒有開啟者回傳null而非上次之座標: 點、折線、多邊形之隱藏與沒有內容; 已開啟者回傳座標', async function() {
            let slots = (h) => ({
                ...both(h),
                'polyline-popup': ({ polylineSet }) => h('b', polylineSet.title),
                'polygon-popup': ({ polygonSet }) => h('b', polygonSet.title),
            })
            let shape = { latLngs: [A, B, C], title: 's' }
            x = await u.open({ ...genOpt('circle'), polylineSets: [{ id: 'l', ...shape }], polygonSets: [{ id: 'g', ...shape }] }, slots)
            let ids = { a: 'pointSets', l: 'polylineSets', g: 'polygonSets' }
            for (let [id, type] of Object.entries(ids)) {
                let first = x.m.popupFeatureById(id)
                assert.ok(first && first.every(Number.isFinite), id)
                assert.deepEqual(x.m.popupFeatureById(id), first, `${id} 已開啟`)
                assert.equal(x.pops().length, 1)
                await x.set((opt) => {
                    x.vm.$set(opt[type][0], 'visible', false)
                })
                assert.deepEqual([x.m.popupFeatureById(id), x.pops()], [null, []], `${id} 隱藏後`)
                await x.set((opt) => {
                    opt[type][0].visible = true
                })
                assert.deepEqual([x.m.popupFeatureById(id), x.pops().length], [first, 1], `${id} 再顯示`)
            }
            await x.set((opt) => {
                opt.pointSets[0].points[0].title = ''
            })
            assert.equal(x.m.popupFeatureById('a'), null, '沒有內容')
            //開啟之處理函數拋錯者仍回傳座標
            x.map.on('popupopen', () => {
                throw new Error('使用端')
            })
            assert.deepEqual([x.m.popupFeatureById('b'), x.pops()], [B, ['b']])
        })

        it('PL38 modifyItemsVisible 之函數回傳非布林: 六型之該項皆不變更, 只警告一次且不含回傳值; 回傳布林者照常', async function() {
            let types = ['imageSets', 'pointSets', 'polylineSets', 'polygonSets', 'geojsonSets', 'contourSets']
            let gen = (visible) => ({
                imageSets: [{ title: 'i', visible, image: { url: SRC, latMin: 23, latMax: 24, lngMin: 120, lngMax: 121 } }],
                pointSets: [{ title: 'p', visible, points: [A] }],
                polylineSets: [{ title: 'l', visible, latLngs: [A, B] }],
                polygonSets: [{ title: 'g', visible, latLngs: [A, B, C] }],
                geojsonSets: [{ title: 'j', visible, geojson: null }],
                contourSets: [{ title: 'c', visible, points: [] }],
            })
            let now = () => [x.vm.opt, x.m].map((v) => types.map((type) => v[type][0].visible)).concat([x.m.items.map((v) => v.visible)])
            let all = (b) => [1, 2, 3].map(() => types.map(() => b))
            for (let old of [true, false]) {
                x = await u.open(gen(old))
                assert.deepEqual(now(), all(old))
                let warns = await quiet('warn', async () => {
                    for (let v of [undefined, null, 0, 1, '', 'SECRET', 'true', {}, [], new Boolean(true), Promise.resolve(true)]) { // eslint-disable-line no-new-wrappers
                        x.m.modifyItemsVisible(() => v)
                        await x.flush()
                        assert.deepEqual(now(), all(old), `原為${old}而回傳${String(v)}`)
                    }
                    let got = []
                    x.m.modifyItemsVisible((v, k) => {
                        got.push([v, k])
                        return !old
                    })
                    await x.flush()
                    assert.deepEqual([now(), got.length], [all(!old), 6])
                    assert.ok(got.every(([v, k], i) => k === i && v === x.m.items[k]), '函數收到各項與其索引')
                    x.m.modifyItemsVisible((v, k) => (k % 2 === 0 ? old : undefined))
                    await x.flush()
                    assert.deepEqual(now(), all(0).map((r) => r.map((v, k) => (k % 2 === 0 ? old : !old))), '各項各自判定')
                })
                assert.deepEqual(warns, ['[w-leaflet-vue] invalid return value of the function given to modifyItemsVisible: must be a boolean, the item is not changed'])
                x.close()
            }
        })

        it('PL39 panTo 途中之處理函數拋錯、查詢、改資料與解除綁定、移除元件: 拋錯者照常拋出而地圖仍到位, 其後可再移動; 移除者不拋錯', async function() {
            let wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
            let near = [23.6, 121.1] //以動畫平移
            let settle = async () => {
                for (let k = 0; k < 60 && x.m.getMover().isMoving(); k++) {
                    x.dom.frames()
                    await wait(20)
                }
                let c = x.map.getCenter()
                return [c.lat.toFixed(1), c.lng.toFixed(1)].map(Number)
            }
            let run = (f) => {
                try {
                    f()
                    return ''
                }
                catch (err) {
                    return err.message
                }
            }
            for (let to of [FAR, near]) {
                for (let ev of ['movestart', 'move', 'moveend']) {
                    let msg = `${to} ${ev}`
                    let opt = genOpt('circle')
                    opt.pointSets[0].points[1].title = ''
                    x = Object.assign(await u.open(opt, both), { dom: u.dom })
                    let n = 0
                    let f = () => {
                        n++
                        throw new Error('使用端')
                    }
                    let isSync = to === FAR || ev === 'movestart'
                    if (isSync) {
                        x.map.once(ev, f)
                        assert.deepEqual([run(() => x.m.panTo(to)), n], ['使用端', 1], msg)
                        assert.deepEqual(await settle(), to, `${msg} 仍到位`)
                        assert.equal(run(() => x.m.panTo(A)), '', msg)
                        assert.deepEqual(await settle(), A, `${msg} 其後可再移動`)
                    }
                    //查詢與移除元件
                    x.map.once(ev, () => {
                        n = [x.m.popupFeatureById('b'), x.m.popupFeatureById('zz')]
                    })
                    await quiet('log', async () => {
                        assert.equal(run(() => x.m.panTo(to)), '', msg)
                        assert.deepEqual([await settle(), n], [to, [null, undefined]], `${msg} 查詢`)
                    })
                    //改資料與解除綁定
                    x.map.once(ev, () => {
                        x.layers().forEach((l) => l.unbindPopup().unbindTooltip())
                        x.vm.opt.pointSets[0].points[0].title = 'n'
                    })
                    assert.equal(run(() => x.m.panTo(A)), '', msg)
                    assert.deepEqual(await settle(), A, `${msg} 改資料`)
                    await x.flush()
                    x.fire('click', x.at(A))
                    assert.deepEqual([x.pops(), x.tips(), msgs()], [['n'], ['n'], []], `${msg} 改資料`)
                    //移除元件: 以動畫平移者於最後一格移除, 其後Leaflet仍送出moveend
                    let isGone = false
                    let map = x.map
                    let last = false
                    assert.equal(run(() => {
                        map.on(ev, () => {
                            if (isGone || (!isSync && !last)) return
                            isGone = true
                            x.m.$destroy()
                        })
                        x.m.panTo(to)
                        last = true
                        if (!isSync) {
                            map._panAnim._startTime -= 1000
                            x.dom.frames()
                        }
                    }), '', `${msg} 移除元件`)
                    assert.ok(isGone && !map._mapPane, `${msg} 確已移除`)
                    x.close()
                }
            }
            await wait(150) //延後執行之工作若未取消, 於此期間拋錯而使本案失敗
        })

        it('PL40 平移途中卸載, 其moveend之處理函數拋錯: 仍完成卸載, 其後無殘留之工作', async function() {
            x = await u.open(genOpt('circle'), both)
            let map = x.map
            x.m.panTo([23.6, 121.1])
            assert.ok(x.m.getMover().isMoving())
            map.once('moveend', () => {
                throw new Error('使用端')
            })
            x.vm.show = false
            await u.Vue.nextTick()
            assert.deepEqual([msgs(), map._mapPane, map._animatingZoom], [['使用端'], undefined, false])
            u.dom.frames()
        })

    })

})
