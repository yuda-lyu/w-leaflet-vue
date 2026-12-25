//向量底圖無法顯示後之再試(內部用, 不用JSDoc以免被併入對外文件)
//狀態與事件之對照見 sgud/rule/rulebook_basemap.md〈狀態表〉; 本檔只管何時載入與是否越過快取, 不涉及地圖與網路, 故可於Node以假時鐘測試


//失敗後自動再試之間隔(毫秒), 各自上一次失敗起算, 次數即陣列長度
let retryDelays = [3000, 10000, 30000]


//自動再試用完後, 地圖移動結束時再試之最短間隔(毫秒), 自上次嘗試起算
let retryMoveGap = 30000


//單次下載之時限(毫秒), 滿而未完成者視為一次失敗
let downloadTimeout = 30000


//曾失敗而其後未再下載成功之網址, 全頁共用; 其下載須越過瀏覽器快取: 失敗之回應亦可能被快取(例: 帶max-age之404, 只帶Last-Modified之200 HTML), 照預設再試只會讀到同一份
let failedUrls = new Set()


//記錄網址之下載失敗(b為true)或成功(b為false), 空字串不動作
export function setUrlFailed(url, b) {
    if (b && url) {
        failedUrls.add(url)
    }
    else {
        failedUrls.delete(url)
    }
}


//下載該網址時之快取模式(fetch之cache)
export function getCacheMode(url) {
    return failedUrls.has(url) ? 'reload' : 'default'
}


//load為重新載入一次之函數; 其結果由呼叫端以done(已顯示)或fail(無法顯示)告知
//timeout為單次下載滿時限時呼叫之函數, 引數為該下載之網址, 由呼叫端處置後以fail告知
function createBaseMapRetry(load, timeout) {
    let state = 'off' //'off'(未抓)、'loading'(抓取中)、'shown'(成功)、'waiting'(失敗待再試)、'stopped'(失敗停止)
    let nFail = 0 //本次顯示嘗試已失敗之次數
    let timeTry = 0 //上次載入之時刻
    let timer = null //抓取中為時限, 失敗待再試時為再試
    let bPause = false //暫停中, 不載入
    let bHold = false //暫停期間有須執行之載入, 待恢復後執行

    let to = (s) => {
        clearTimeout(timer)
        bHold = false
        state = s
    }

    let run = () => {
        if (bPause) {
            bHold = true
            return
        }
        to('loading')
        timeTry = Date.now()
        load()
    }

    //開始下載一個網址, 重新起算時限; 空字串代表目前無下載進行中, 不計時
    let download = (url) => {
        if (state !== 'loading') {
            return
        }
        clearTimeout(timer)
        if (url) {
            timer = setTimeout(timeout, downloadTimeout, url)
        }
    }

    //開始新的顯示嘗試
    let start = () => {
        nFail = 0
        run()
    }

    //本次載入無法顯示: 排定再試, 用完則停止; 回傳是否為新的失敗, 同一次載入之其後失敗不計
    let fail = () => {
        if (state !== 'loading') {
            return false
        }
        if (nFail < retryDelays.length) {
            to('waiting')
            timer = setTimeout(run, retryDelays[nFail])
        }
        else {
            to('stopped')
        }
        nFail++
        return true
    }

    //已顯示; 等待再試或已停止時亦可能發生(圖磚全部失敗後, 移到他處而載入成功)
    let done = () => {
        to('shown')
    }

    //地圖移動結束
    let moveEnd = () => {
        if (state === 'stopped' && Date.now() - timeTry >= retryMoveGap) {
            run()
        }
    }

    //使用者再次點選已選取之底圖, 回傳是否重新嘗試
    let reselect = () => {
        if (state !== 'waiting' && state !== 'stopped') {
            return false
        }
        start()
        return true
    }

    //自地圖移除, 或再試無益而不再嘗試
    let stop = () => {
        to('off')
        bPause = false
    }

    //暫停(繪圖內容遺失): 其間到期、移動、再次點選之載入皆留待恢復後執行; 引擎已放棄進行中之下載, 故停止計時
    let pause = () => {
        bPause = true
        if (state === 'loading') {
            clearTimeout(timer)
        }
    }

    let resume = () => {
        bPause = false
        if (bHold) {
            run()
        }
    }

    let isShown = () => {
        return state === 'shown'
    }

    return { start, download, fail, done, moveEnd, reselect, stop, pause, resume, isShown }
}


export default createBaseMapRetry
