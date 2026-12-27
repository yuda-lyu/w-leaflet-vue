//unit: 地圖移動之合併(src/js/mapMover.mjs, 規則帳本 rulebook_data.md V4), 以仿Leaflet行為之替身逐步推進動畫
//  1.setView改層級者, 動畫於下一次重繪才開始; 縮放動畫中之新目標被忽略; 只平移者立即開始, 新的平移會中斷前一次而發出moveend
//  2.真地圖上之行為由e2e-opts.test.mjs之OV5～OV8驗證
import assert from 'assert/strict'
import createMapMover from '../src/js/mapMover.mjs'


let A = [24, 121]
let B = [22, 120]
let C = [10, 10]

//兩中心相距之像素, 替身以座標差為像素, 非座標之代號互異者視為很遠
let px = (a, b) => (a === b ? 0 : Array.isArray(a) && Array.isArray(b) ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 999)

//替身: calls為setView之引數; startZoom、endZoom、endPan由案例逐步推進, animate為false時setView立即到位, max為層級上限
let genMap = ({ zoom = 8, animate = true, max = 18 } = {}) => {
    let fs = {}
    let next = null
    let m = {
        zoom,
        center: C,
        calls: [],
        _animatingZoom: false,
        _mapPane: {},
        _panAnim: null,
        touchZoom: { _zooming: false, _moved: false },
        dragging: { moving: () => m.drag },
        drag: false,
        _limitZoom: (z) => Math.min(Math.round(z), max),
        project: (c) => ({ c, distanceTo: (p) => px(c, p.c) }),
        on: (k, f) => {
            fs[k] = [...(fs[k] || []), f]
        },
        off: (k, f) => {
            fs[k] = fs[k].filter((v) => v !== f)
        },
        fire: (k) => (fs[k] || []).forEach((f) => f()),
        nOn: () => Object.values(fs).flat().length,
        getZoom: () => m.zoom,
        getCenter: () => m.center,
        stopPan: () => {
            if (m._panAnim && m._panAnim._inProgress) {
                m._panAnim._inProgress = false
                m.center = 'half'
                m.fire('moveend')
            }
        },
        setView: (c, z) => {
            m.calls.push([c, z])
            z = m._limitZoom(z)
            m.stopPan()
            next = [c, z]
            if (!animate) {
                if (z !== m.zoom) m.fire('zoomstart')
                ;[m.center, m.zoom] = next
                m.fire('moveend')
            }
            else if (z === m.zoom) m._panAnim = { _inProgress: true }
        },
        endPan: () => {
            m._panAnim._inProgress = false
            m.center = next[0]
            m.fire('moveend')
        },
        startZoom: (c, z) => { //給引數者為使用者之操作
            if (z) next = [c, z]
            m._animatingZoom = true
            m.fire('zoomstart')
        },
        endZoom: () => {
            m._animatingZoom = false
            ;[m.center, m.zoom] = next
            m.fire('moveend')
        },
    }
    return m
}
let tick = () => new Promise((resolve) => setTimeout(resolve, 0))
let gen = (o) => {
    let m = genMap(o)
    return { m, mv: createMapMover(m) }
}


describe('unit-mapMover', function() {

    it('MM1 只平移: 以現有層級移動一次, 到位後不再移動', async function() {
        let { m, mv } = gen()
        assert.equal(mv.isMoving(), false)
        mv.go(A, null)
        assert.equal(mv.isMoving(), true)
        m.endPan()
        await tick()
        assert.equal(mv.isMoving(), false)
        mv.resume()
        assert.deepEqual([m.calls, m.center], [[[A, 8]], A])
    })

    it('MM2 平移中再平移、再只改層級: 以最後一次之各值為準, 不以半路之中心為準', async function() {
        let { m, mv } = gen()
        mv.go(A, null)
        mv.go(B, null)
        mv.go(null, 9)
        assert.deepEqual(m.calls, [[A, 8], [B, 8], [B, 9]])
        m.startZoom()
        m.endZoom()
        await tick()
        assert.deepEqual([m.center, m.zoom, mv.isMoving(), m.calls.length], [B, 9, false, 3])
    })

    it('MM3 縮放動畫開始前與進行中收到者, 待其結束後補做一次', async function() {
        for (let when of ['before', 'during']) {
            let { m, mv } = gen()
            mv.go(null, 9)
            assert.equal(mv.isMoving(), true, '動畫尚未開始亦為移動中')
            if (when === 'during') m.startZoom()
            mv.go(A, null)
            mv.go(null, 7)
            mv.go(B, null)
            assert.deepEqual(m.calls, [[C, 9]], when)
            if (when === 'before') m.startZoom()
            m.endZoom()
            assert.equal(mv.isMoving(), true, '補做之前仍為移動中')
            assert.equal(m.calls.length, 1, '不於Leaflet之事件內補做')
            await tick()
            assert.deepEqual(m.calls.slice(1), [[B, 7]])
            m.startZoom()
            m.endZoom()
            await tick()
            assert.deepEqual([m.center, m.zoom, mv.isMoving(), m.calls.length], [B, 7, false, 2])
        }
    })

    it('MM4 使用者操作後未到位之目標即放棄: 其後只改層級以當下之中心為準', async function() {
        let { m, mv } = gen()
        mv.go(A, null)
        m.stopPan() //使用者按住拖曳
        m.center = 'drag'
        m.fire('moveend')
        await tick()
        assert.equal(mv.isMoving(), false)
        mv.resume()
        assert.equal(m.calls.length, 1)
        mv.go(null, 9)
        assert.deepEqual(m.calls[1], ['drag', 9])
    })

    it('MM5 平移中使用者縮放: 縮放結束後補回該平移, 層級為使用者之層級', async function() {
        let { m, mv } = gen()
        mv.go(A, null)
        m.startZoom('user', 9)
        assert.equal(mv.isMoving(), true)
        m._panAnim._inProgress = false
        m.endZoom()
        await tick()
        assert.deepEqual(m.calls, [[A, 8], [A, 9]])
        m.endPan()
        assert.equal(mv.isMoving(), false)
    })

    it('MM6 沒有未到位之目標時, 使用者之縮放與移動不引起任何移動', async function() {
        let { m, mv } = gen()
        m.startZoom('user', 9)
        assert.equal(mv.isMoving(), true)
        m.endZoom()
        await tick()
        assert.deepEqual([m.calls, mv.isMoving(), m.center], [[], false, 'user'])
    })

    it('MM7 雙指縮放途中(含剛好為整數層級之瞬間)收到之目標, 待手勢與其後之縮放動畫結束才移動; 手指按下而未移動者不算', async function() {
        for (let zoom of [8.3, 8]) {
            let { m, mv } = gen({ zoom })
            m.touchZoom = { _zooming: true, _moved: false }
            assert.equal(mv.isMoving(), false)
            m.touchZoom._moved = true
            assert.equal(mv.isMoving(), true)
            mv.go(A, null)
            m.fire('moveend')
            await tick()
            assert.deepEqual(m.calls, [])
            m.touchZoom._zooming = false //放開手指, 縮放至整數層級
            m.startZoom('user', 9)
            m.endZoom()
            await tick()
            assert.deepEqual(m.calls, [[A, 9]])
        }
    })

    it('MM8 立即到位者(距離過遠或不用動畫)不留目標', async function() {
        let { m, mv } = gen({ animate: false })
        mv.go(A, 5)
        assert.equal(mv.isMoving(), false)
        mv.go(null, 9)
        mv.resume()
        await tick()
        assert.deepEqual(m.calls, [[A, 5], [A, 9]])
        m.center = 'drag'
        mv.go(null, 6)
        assert.deepEqual(m.calls[2], ['drag', 6])
        mv.go(B, 5)
        m.center = 'drag2' //到位後未經resume而使用者即拖曳
        mv.go(null, 7)
        assert.deepEqual(m.calls[4], ['drag2', 7])
    })

    it('MM9 平移中尺寸改變: resume 重新移動至目標', function() {
        let { m, mv } = gen()
        mv.go(A, null)
        mv.resume()
        assert.deepEqual(m.calls, [[A, 8], [A, 8]])
        m.endPan()
        mv.resume()
        assert.equal(m.calls.length, 2)
    })

    it('MM10 平移或縮放動畫途中尺寸改變: Leaflet 於 invalidateSize 內發出之 moveend 不使目標被放棄', async function() {
        let { m, mv } = gen()
        mv.go(A, null)
        m.fire('moveend')
        mv.resume()
        assert.deepEqual(m.calls, [[A, 8], [A, 8]])

        let r = gen()
        r.mv.go(A, 9)
        r.m.startZoom()
        r.m.fire('moveend')
        r.mv.resume()
        assert.equal(r.m.calls.length, 1)
        r.m.endZoom()
        await tick()
        assert.deepEqual([r.m.calls, r.mv.isMoving()], [[[A, 9]], false], '縮放結束即已到位')
    })

    it('MM11 stop: 解除監聽, 停止地圖之動畫與使用者操作所排定之工作; 已排定之補做與其後之移動皆不執行', async function() {
        let cancelled = []
        globalThis.cancelAnimationFrame = (id) => cancelled.push(id)
        let { m, mv } = gen()
        let late = 0
        let timer = () => setTimeout(() => late++, 0)
        Object.assign(m, {
            _stop: m.stopPan,
            _clearHandlers: () => { //拖曳途中解除者, Leaflet視為放開而發出moveend
                m.drag = false
                m.fire('moveend')
            },
            panBy: () => late++,
            scrollWheelZoom: { _timer: timer() },
            _sizeTimer: timer(),
        })
        let canvas = { _clear: () => late++, _draw: () => late++ }
        let path = { _draw: () => late++ }
        m.eachLayer = (f) => [path, canvas].forEach(f)
        assert.equal(m.nOn(), 2)
        mv.go(null, 9)
        m.startZoom()
        mv.go(A, null)
        m.endZoom()
        Object.assign(m, { _animatingZoom: true, _panAnim: { _inProgress: true, off: () => cancelled.push('平移之監聽') }, drag: true, touchZoom: { _zooming: true, _moved: true, _animRequest: 7 } })
        mv.stop()
        assert.equal(mv.isMoving(), true, '補做尚未執行, 不寫回途中之視野')
        assert.equal(m.panBy([1, 1]), m)
        canvas._clear() //已排定之重繪到時
        canvas._draw()
        assert.equal(late, 0)
        path._draw()
        assert.equal(late, 1, '畫布以外者不變')
        late = 0
        await tick()
        mv.go(B, 5)
        assert.deepEqual([m.nOn(), m.calls, late, cancelled], [0, [[C, 9]], 0, [7, '平移之監聽']])
        assert.deepEqual([m._animatingZoom, m._panAnim._inProgress, m.touchZoom._zooming, m.drag], [false, false, false, false])
    })

    it('MM12 使用端改過地圖之層級上下限: 以地圖實際採用之層級判定, 到位後不停在等待, 其後之要求照常執行', async function() {
        let r = gen({ zoom: 7, max: 8 })
        r.mv.go(null, 9)
        assert.deepEqual([r.m.calls, r.mv.isMoving()], [[[C, 8]], true])
        r.m.startZoom()
        r.m.endZoom()
        assert.equal(r.mv.isMoving(), false)
        r.mv.go(null, 10)
        assert.equal(r.mv.isMoving(), false, '已在上限')
        r.mv.go(A, null)
        r.m.endPan()
        assert.deepEqual([r.m.calls.slice(1), r.m.center, r.mv.isMoving()], [[[A, 8]], A, false])

        r = gen({ zoom: 7, max: 8, animate: false })
        r.mv.go(A, 9)
        assert.deepEqual([r.m.center, r.m.zoom, r.mv.isMoving()], [A, 8, false])
    })

    it('MM13 停在非整數層級而沒有動畫與手勢: 視為已停止, 舊目標已放棄, 新要求立即執行', async function() {
        let { m, mv } = gen()
        mv.go(A, null)
        m.stopPan() //使用端自行flyTo
        m.zoom = 8.3
        m.center = 'fly'
        m.fire('moveend') //被拖曳打斷
        await tick()
        assert.equal(mv.isMoving(), false)
        mv.resume()
        assert.equal(m.calls.length, 1, '舊目標不得補做')
        mv.go(null, 9)
        assert.deepEqual(m.calls[1], ['fly', 9])
        m.startZoom()
        m.endZoom()
        m.zoom = 8.3
        mv.go(A, null)
        assert.deepEqual(m.calls[2], [A, 8], '未指定層級者取整')
    })

    it('MM14 目標與現況相同(同層級且中心相差不足 1 像素)者不移動; 平移途中者仍移動', async function() {
        let { m, mv } = gen()
        for (let [c, z] of [[C, 8], [C, null], [null, 8], [[10.7, 10.7], 8]]) {
            mv.go(c, z)
            assert.deepEqual([m.calls, mv.isMoving()], [[], false], JSON.stringify([c, z]))
        }
        mv.go([11, 10], null)
        assert.equal(m.calls.length, 1, '相差 1 像素')
        mv.go(C, null)
        assert.equal(m.calls.length, 2, '平移途中')
        m.endPan()

        //縮放途中要求之中心即為縮放後之中心: 結束後不再移動
        m.startZoom(A, 9)
        mv.go(A, null)
        m.endZoom()
        await tick()
        assert.deepEqual([m.calls.length, mv.isMoving()], [2, false])
    })

    it('MM15 拖曳進行中視為移動中: 收到之目標待放開才移動', async function() {
        let { m, mv } = gen()
        m.drag = true
        assert.equal(mv.isMoving(), true)
        mv.go(A, null)
        m.fire('moveend') //拖曳途中尺寸改變
        await tick()
        assert.deepEqual(m.calls, [])
        m.drag = false
        m.center = 'drag'
        m.fire('moveend')
        await tick()
        assert.deepEqual(m.calls, [[A, 8]])
    })

    it('MM16 移動途中使用端之處理函數拋錯: 照常拋出一次, 而移動仍做完並記下狀態; 地圖自身拋錯者亦照常拋出, 地圖已移除者不拋出', async function() {
        let { m, mv } = gen()
        mv.go(A, null)
        let isOn = true
        m.on('moveend', () => {
            if (isOn) throw new Error('使用端')
        })
        let fire = m.fire
        assert.throws(() => mv.go(null, 9), /^Error: 使用端$/, '改層級時中斷平移而發出moveend')
        assert.equal(m.fire, fire, '地圖之fire已還原')
        isOn = false
        assert.equal(mv.isMoving(), true, '縮放尚未開始亦為移動中')
        m.startZoom()
        m.endZoom()
        await tick()
        assert.deepEqual([m.center, m.zoom, mv.isMoving(), m.calls.length], [A, 9, false, 2])
        //其後使用者之縮放仍視為使用者之操作, 不誤認為自己所發
        mv.go(B, null)
        m.startZoom(C, 8)
        m._panAnim._inProgress = false
        m.endZoom()
        await tick()
        assert.deepEqual(m.calls.slice(2), [[B, 9], [B, 8]])
        //地圖自身拋錯
        m.setView = () => {
            throw new Error('地圖')
        }
        m.endPan()
        assert.throws(() => mv.go(A, null), /^Error: 地圖$/)
        delete m._mapPane
        assert.doesNotThrow(() => mv.go(C, null))
    })

})
