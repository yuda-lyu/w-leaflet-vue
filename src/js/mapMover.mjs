import isfun from 'wsemi/src/isfun.mjs'
import guard from './guardFire.mjs'


//地圖視野之移動(內部用, 不用JSDoc以免被併入對外文件), 元件對地圖之平移與縮放皆只由此處發出
//map: Leaflet之地圖
//回傳物件: go為移動, isMoving為是否尚未到位, resume為尺寸改變後補回未到位之移動, stop為停止使用並停止地圖之一切動畫, 須於移除地圖前呼叫
//
//Leaflet之特性:
//  1.setView改變層級時, 動畫於下一次重繪才開始, 其間再次setView會各動各的
//  2.縮放動畫進行中, 新的縮放目標會被忽略, 只改中心之平移則於動畫結束時被蓋回
//  3.平移動畫進行中再次移動, 前一次停在半路, 故只改層級時不可以當下之中心為準
//  4.移除地圖時不取消縮放動畫、拖曳慣性、滾輪與尺寸改變之計時器, 其到時會存取已移除之窗格而拋錯; 畫布之重繪已排定而其間又因移動立即重畫者, 亦不取消
//因此未到位前之各次移動合併為一個目標; 縮放動畫開始前與進行中、使用者以雙指縮放或拖曳途中收到者, 待其結束後補做
function createMapMover(map) {

    let target = null //未到位之目標{ center, zoom }, 其值為null代表不指定
    let calling = false //正於setView之內, 其間之事件為自己所發
    let starting = false //已要求縮放而動畫尚未開始
    let waiting = false //須待縮放或使用者之操作結束後補做
    let timer = null //已排定之補做
    let stopped = false

    //是否正在平移
    function isPanning() {
        return Boolean(map._panAnim && map._panAnim._inProgress)
    }

    //是否正在縮放, 或使用者以雙指縮放或拖曳途中
    //雙指縮放以手勢之狀態判定而不以層級是否為整數判定: 使用端自行呼叫flyTo而被打斷者停在非整數層級, 其後不會再有事件
    function isBusy() {
        let { touchZoom, dragging } = map
        return starting || map._animatingZoom || (touchZoom._zooming && touchZoom._moved) || dragging.moving()
    }

    //是否已在該中心與層級, 中心相差不足1像素者畫面相同
    function isAt(center, zoom) {
        return map.getZoom() === zoom && map.project(map.getCenter()).distanceTo(map.project(center)) < 1
    }

    //套用目標
    function apply() {

        //check
        if (stopped || !target) {
            return
        }
        waiting = isBusy()
        if (waiting) {
            return
        }

        //center, zoom, 層級以Leaflet實際採用者為準: 使用端可能改過地圖之層級上下限
        let center = target.center || map.getCenter()
        let zoom = map._limitZoom(target.zoom === null ? map.getZoom() : target.zoom)

        //check, 已到位者不再移動
        if (!isPanning() && isAt(center, zoom)) {
            target = null
            return
        }

        //setView, 其間同步引發事件: 使用端之處理函數拋錯者, 仍須完成移動並記下狀態
        calling = true
        guard(map, [
            () => map.setView(center, zoom),
            () => {
                calling = false

                //層級尚未改變者, 為等待下一次重繪開始動畫
                starting = map.getZoom() !== zoom
                if (!starting && !isPanning()) {
                    target = null
                }
            },
        ])

    }

    //縮放開始: 若非自己所要求, 而自己尚有未到位之平移, 則該平移於縮放結束時會被蓋回, 須補做
    function onZoomstart() {
        if (calling) {
            return
        }
        if (!starting && target) {
            waiting = true
        }
        starting = false
    }

    //移動結束: 已到位, 或使用者以拖曳等操作中斷而放棄目標
    function onMoveend() {
        if (calling || isBusy() || isPanning()) {
            return
        }
        if (waiting) {
            clearTimeout(timer)
            timer = setTimeout(apply, 0) //待Leaflet本次之事件處理完
        }
        else {
            target = null
        }
    }

    map.on('zoomstart', onZoomstart)
    map.on('moveend', onMoveend)

    return {

        //移動至指定之中心與層級, 給null者維持現況(尚有未到位之目標者維持該目標)
        go: (center, zoom) => {
            target = {
                center: center || (target && target.center) || null,
                zoom: zoom || (target && target.zoom) || null,
            }
            apply()
        },

        isMoving: () => Boolean(waiting || isBusy() || isPanning()),

        resume: apply,

        stop: () => {
            stopped = true
            clearTimeout(timer)
            map.off('zoomstart', onZoomstart)
            map.off('moveend', onMoveend)

            //結束拖曳與動畫會同步引發moveend等, 使用端之處理函數拋錯者, 其餘仍須停止
            guard(map, [

                //使用者之操作: 結束拖曳與雙指縮放, 取消其已排定之工作; 拖曳慣性於下一次重繪才平移而無從取消, 故使平移不動作
                () => {
                    let { touchZoom, scrollWheelZoom } = map
                    map._clearHandlers()
                    map.panBy = () => map
                    touchZoom._zooming = false
                    cancelAnimationFrame(touchZoom._animRequest)
                    clearTimeout(scrollWheelZoom._timer)
                },

                //地圖之動畫: 平移、飛行、縮放, 與尺寸改變後之通知
                () => {
                    map._stop()
                    if (map._panAnim) {
                        map._panAnim.off() //由平移最後一格之處理函數移除元件者, 其後仍會送出結束
                    }
                    map._animatingZoom = false
                    clearTimeout(map._sizeTimer)
                },

                //畫布已排定之重繪: 使其到時不動作
                () => {
                    map.eachLayer((layer) => {
                        if (isfun(layer._clear) && isfun(layer._draw)) {
                            layer._clear = layer._draw = () => {}
                        }
                    })
                },

            ])

        },

    }
}


export default createMapMover
