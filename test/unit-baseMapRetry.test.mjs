//unit: 向量底圖無法顯示後之再試(規則帳本 rulebook_basemap.md B7〈狀態表〉), 以假時鐘推進, 不真等
import assert from 'assert/strict'
import { mock } from 'node:test'
import createBaseMapRetry, { getCacheMode, setUrlFailed } from '../src/js/baseMapRetry.mjs'


describe('unit-baseMapRetry', function() {

    let times = [] //每次載入之時刻(秒), 自起算
    let overs = [] //每次逾時之時刻(秒)與網址
    let retry = null

    let sec = () => (Date.now() - 1000000) / 1000

    beforeEach(function() {
        mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000000 })
        times = []
        overs = []
        retry = createBaseMapRetry(() => {
            times.push(sec())
        }, (url) => {
            overs.push([sec(), url])
            retry.fail()
        })
    })

    afterEach(function() {
        mock.timers.reset()
    })

    //逐秒推進; bFail為true時每次載入皆立即失敗
    let pass = (sec, bFail = true) => {
        for (let i = 0; i < sec; i++) {
            let n = times.length
            mock.timers.tick(1000)
            if (bFail && times.length > n) retry.fail()
        }
    }

    it('BR1 開始即載入一次; 持續失敗者於 3、10、30 秒後各再試一次(各自上一次失敗起算), 其後不再自動', function() {
        retry.start()
        assert.deepEqual(times, [0])
        retry.fail()
        pass(200)
        assert.deepEqual(times, [0, 3, 13, 43])
    })

    it('BR2 失敗遲到者自失敗起算; 同一次載入之多個失敗只算一次', function() {
        retry.start()
        pass(5, false)
        assert.equal(retry.fail(), true)
        assert.equal(retry.fail(), false)
        pass(2, false)
        assert.deepEqual(times, [0])
        pass(1, false)
        assert.deepEqual(times, [0, 8])
        pass(100, false)
        assert.deepEqual(times, [0, 8], '載入中不計時')
    })

    it('BR3 顯示成功後取消再試, 其後之失敗與地圖移動皆不動作', function() {
        retry.start()
        retry.fail()
        assert.equal(retry.isShown(), false)
        retry.done()
        assert.equal(retry.isShown(), true)
        assert.equal(retry.fail(), false)
        pass(100, false)
        retry.moveEnd()
        assert.equal(retry.reselect(), false)
        assert.deepEqual(times, [0])
    })

    it('BR4 自動再試用完後, 地圖移動結束且距上次嘗試滿 30 秒者再試一次; 未滿者與自動再試期間不試', function() {
        retry.start()
        retry.fail()
        retry.moveEnd()
        pass(43)
        assert.deepEqual(times, [0, 3, 13, 43])
        pass(29)
        retry.moveEnd()
        assert.equal(times.length, 4, '未滿30秒')
        pass(1)
        retry.moveEnd()
        assert.deepEqual(times, [0, 3, 13, 43, 73])
        retry.fail()
        pass(100)
        assert.equal(times.length, 5, '仍失敗者不再自動')
        retry.moveEnd()
        assert.deepEqual(times.at(-1), 173)
        retry.done()
        assert.equal(retry.isShown(), true)
    })

    it('BR5 再次點選: 等待再試或已停止者立即重新嘗試且次數歸零; 載入中者不動作', function() {
        retry.start()
        assert.equal(retry.reselect(), false)
        retry.fail()
        pass(1)
        assert.equal(retry.reselect(), true)
        assert.deepEqual(times, [0, 1])
        retry.fail()
        pass(200)
        assert.deepEqual(times, [0, 1, 4, 14, 44], '原排定之再試(第3秒)已取消')
        assert.equal(retry.reselect(), true)
        assert.deepEqual(times.at(-1), 201)
    })

    it('BR6 自地圖移除即取消: 等待中之再試不發生, 其後之失敗、移動、點選皆不動作; 重新加入者次數歸零', function() {
        retry.start()
        retry.fail()
        pass(2)
        retry.stop()
        pass(100)
        retry.moveEnd()
        assert.equal(retry.fail(), false)
        assert.equal(retry.reselect(), false)
        assert.deepEqual(times, [0])
        retry.start()
        retry.fail()
        pass(50)
        assert.deepEqual(times, [0, 102, 105, 115, 145])
    })

    it('BR7 時限: 單次下載滿 30 秒未完成即以該網址告知逾時一次, 為一次失敗而依 3、10、30 秒再試; 再試者重新計時', function() {
        retry = createBaseMapRetry(() => {
            times.push(sec())
            retry.download('u')
        }, (url) => {
            overs.push([sec(), url])
            assert.equal(retry.fail(), true)
        })
        retry.start()
        pass(29, false)
        assert.deepEqual(overs, [], '未滿30秒')
        pass(300, false)
        assert.deepEqual(times, [0, 33, 73, 133])
        assert.deepEqual(overs, [[30, 'u'], [63, 'u'], [103, 'u'], [163, 'u']])
    })

    it('BR8 時限: 每開始一次下載即重新起算, 各檔皆慢而單次未逾者不算; 空字串代表目前無下載而不計時', function() {
        retry.start()
        for (let u of ['樣式檔', '說明檔', '圖磚']) {
            retry.download(u)
            pass(20, false)
        }
        assert.deepEqual(overs, [], '合計60秒')
        retry.download('')
        pass(100, false)
        assert.deepEqual(overs, [])
        retry.download('圖磚2')
        pass(100, false)
        assert.deepEqual(overs, [[190, '圖磚2']])
    })

    it('BR9 時限: 顯示成功、失敗、自地圖移除後即不再計時; 非抓取中時告知之下載不計時, 亦不影響已排定之再試', function() {
        for (let end of ['done', 'fail', 'stop']) {
            retry.start()
            retry.download('a')
            retry[end]()
            retry.download('b')
            pass(2, false)
            assert.equal(times.length, 1, end)
            pass(1, false)
            assert.equal(times.length, end === 'fail' ? 2 : 1, end)
            pass(100, false)
            assert.deepEqual(overs, [], end)
            retry.stop()
            times = []
        }
    })

    it('BR10 曾失敗之網址: 其下載越過快取, 成功後恢復預設; 以網址為單位而與哪一次顯示嘗試無關; 空字串不記', function() {
        assert.equal(getCacheMode('https://a.example/1'), 'default')
        setUrlFailed('https://a.example/1', true)
        setUrlFailed('https://a.example/1', true)
        retry.start()
        retry.done()
        retry.stop()
        assert.deepEqual(['https://a.example/1', 'https://a.example/2'].map(getCacheMode), ['reload', 'default'])
        setUrlFailed('https://a.example/2', false)
        assert.equal(getCacheMode('https://a.example/1'), 'reload', '他網址之成功不影響')
        setUrlFailed('https://a.example/1', false)
        assert.equal(getCacheMode('https://a.example/1'), 'default')
        setUrlFailed('', true)
        assert.equal(getCacheMode(''), 'default')
    })

    it('BR11 暫停(繪圖內容遺失)期間到期之自動再試不執行, 恢復時執行一次; 其後之再試間隔照常', function() {
        retry.start()
        retry.fail()
        pass(1)
        retry.pause()
        pass(100)
        assert.deepEqual(times, [0], '第3秒到期而留待')
        retry.resume()
        assert.deepEqual(times, [0, 101])
        retry.fail()
        pass(100)
        assert.deepEqual(times, [0, 101, 111, 141], '次數不因暫停而重算')
    })

    it('BR12 暫停期間地圖移動、再次點選皆不執行, 恢復時合計只執行一次; 再次點選者仍為新的顯示嘗試而次數歸零', function() {
        retry.start()
        retry.fail()
        pass(100)
        assert.deepEqual(times, [0, 3, 13, 43], '前提: 已停止')
        retry.pause()
        retry.moveEnd()
        assert.equal(retry.reselect(), true)
        retry.moveEnd()
        assert.equal(times.length, 4)
        retry.resume()
        assert.deepEqual(times.slice(4), [100])
        retry.fail()
        pass(60)
        assert.deepEqual(times.slice(4), [100, 103, 113, 143])
    })

    it('BR13 暫停時停止進行中下載之計時; 恢復時無留待者不載入, 其後開始之下載照常計時', function() {
        retry.start()
        retry.download('a')
        pass(10, false)
        retry.pause()
        pass(100, false)
        assert.deepEqual(overs, [])
        retry.download('b') //引擎於恢復事件之前即還原樣式
        retry.resume()
        assert.deepEqual(times, [0], '無留待者')
        pass(29, false)
        assert.deepEqual(overs, [])
        pass(1, false)
        assert.deepEqual(overs, [[140, 'b']])
    })

    it('BR14 未到期即恢復者依原時刻再試; 暫停不影響已顯示者', function() {
        retry.start()
        retry.fail()
        retry.pause()
        pass(2, false)
        retry.resume()
        assert.deepEqual(times, [0])
        pass(1, false)
        assert.deepEqual(times, [0, 3])
        retry.done()
        retry.pause()
        retry.resume()
        pass(100, false)
        assert.deepEqual([times, retry.isShown()], [[0, 3], true])
    })

    it('BR15 留待之載入於顯示成功、自地圖移除後即取消; 移除後重新加入者不受先前之暫停影響', function() {
        for (let end of ['done', 'stop']) {
            retry.start()
            retry.fail()
            retry.pause()
            pass(5, false)
            retry[end]()
            retry.resume()
            pass(100, false)
            assert.equal(times.length, 1, end)
            times = []
        }
        retry.start()
        retry.pause()
        retry.stop()
        retry.start()
        assert.equal(times.length, 2, '新圖層之繪圖內容未遺失')
    })

})
