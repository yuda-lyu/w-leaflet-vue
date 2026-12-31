import each from 'lodash-es/each.js'
import every from 'lodash-es/every.js'
import filter from 'lodash-es/filter.js'
import find from 'lodash-es/find.js'
import findLast from 'lodash-es/findLast.js'
import findLastIndex from 'lodash-es/findLastIndex.js'
import get from 'lodash-es/get.js'
import cloneDeep from 'lodash-es/cloneDeep.js'
import isEqual from 'lodash-es/isEqual.js'
import { CircleMarker, DomEvent, Icon, LayerGroup, Marker, Popup, stamp, Tooltip } from 'leaflet'
import guard, { safeFire } from './guardFire.mjs'


//一個點集合之圖層(內部用, 不用JSDoc以免被併入對外文件)
//直接以Leaflet建立圓點與圖標而不逐點建立Vue元件; 提示與彈窗之內容於開啟時才產生, 關閉後即移除


//圓點: 加入地圖與自行置頂置底後, 其於畫布之次序已非清單之次序, 須通知所屬集合; 自地圖移除後亦須通知
//使用端以同一類別(由事件之ev.target取得)另建者無所屬集合, 不通知
let PointCircle = CircleMarker.extend({

    fire: safeFire(CircleMarker.prototype.fire),

    onRestack: () => {},

    onUnstack: () => {},

    onAdd: function(map) {
        this.onRestack()
        return CircleMarker.prototype.onAdd.call(this, map)
    },

    //地圖之第一個圖形使畫布加入, 其layeradd之處理函數移除元件者, 該圖形尚未取得畫布
    onRemove: function(map) {
        if (this._renderer) {
            CircleMarker.prototype.onRemove.call(this, map)
        }
        this.onUnstack()
    },

    //不在畫布上者(未顯示、已移除)置頂置底沒有作用, 不通知
    bringToFront: function() {
        if (this._order) {
            this.onRestack()
        }
        return CircleMarker.prototype.bringToFront.call(this)
    },

    bringToBack: function() {
        if (this._order) {
            this.onRestack()
        }
        return CircleMarker.prototype.bringToBack.call(this)
    },

})


//圖標: 開啟提示後Leaflet會再讀取所綁定者, 使用端可能已於tooltipopen之處理函數內解除綁定或換成他者
let PointIcon = Marker.extend({

    fire: safeFire(Marker.prototype.fire),

    _setAriaDescribedByOnLayer: function(layer) {
        if (get(this, '_tooltip._container')) {
            Marker.prototype._setAriaDescribedByOnLayer.call(this, layer)
        }
    },

})


//extendOverlay, 提示與彈窗之類別: 沒有內容者不論由何處開啟皆不開啟
let extendOverlay = (Cls) => Cls.extend({

    fire: safeFire(Cls.prototype.fire),

    hasContent: () => true, //由所屬集合給予

    //由圖層開啟者(openPopup、openTooltip、togglePopup等), 回傳是否可開啟
    _prepareOpen: function(latlng) {
        return this.hasContent() && Cls.prototype._prepareOpen.call(this, latlng)
    },

    //由提示與彈窗自身或地圖開啟者(openOn、map.openPopup等), 不可先關閉他點之彈窗
    openOn: function(...args) {
        return this.hasContent() ? Cls.prototype.openOn.apply(this, args) : this
    },

    //直接加入地圖者(addTo、map.addLayer), Leaflet於此之後見地圖已無該圖層即不加入
    beforeAdd: function(map) {
        if (!this.hasContent()) {
            delete map._layers[stamp(this)]
        }
    },

})


//提示與彈窗: 所用之類別, 於圖層上存放之鍵, 以及圖層用以關閉與移動之方法
let kinds = {
    tooltip: { Cls: extendOverlay(Tooltip), key: '_tooltip', close: 'closeTooltip', move: '_moveTooltip' },
    popup: { Cls: extendOverlay(Popup), key: '_popup', close: 'closePopup', move: '_movePopup' },
}


//把畫布上由first至last之連續一段整段移到最上, 只改首尾之鏈結而不走訪各圓點
//Leaflet(1.9)之Canvas以雙向鏈結記疊放次序: 圖層之_order為{ layer, prev, next }, 首末節點記於_drawFirst與_drawLast, 重繪時由首至末畫出
function raiseRun(first, last) {
    let renderer = first._renderer
    let a = first._order
    let b = last._order

    //check, 已在最上
    if (b.next === null) {
        return
    }

    //自原處取下
    b.next.prev = a.prev
    if (a.prev) {
        a.prev.next = b.next
    }
    else {
        renderer._drawFirst = b.next
    }

    //接於最後
    a.prev = renderer._drawLast
    renderer._drawLast.next = a
    b.next = null
    renderer._drawLast = b

    //重繪整張畫布, 同一輪內多次要求只畫一次
    renderer._requestRedraw({ options: {}, _pxBounds: renderer._bounds })
}


//map: 地圖
//onClick(ev, kpoint): 點擊時呼叫, 先於提示與彈窗之開啟
//createContent(kind, kpoint, onChange): 產生該點提示或彈窗之內容{ el, refresh, destroy }, 沒有內容時回傳null; 內容更新後呼叫onChange(是否已無內容)
//
//圖層之加入、移除、移動與彈窗之開關皆同步引發事件, 其處理函數可能查詢或開啟他點、移除元件、解除綁定或拋錯:
//  1.引發事件之前, 各狀態(清單、是否顯示)須已為最後之結果
//  2.各步驟以guard執行, 拋錯者不影響其餘步驟; 其後以settle使內容與畫面一致
//  3.引發事件之後, 須先確認元件未移除、提示與彈窗仍在, 才繼續
function createPointLayers({ map, onClick, createContent }) {

    let group = new LayerGroup()
    let points = null
    let layers = [] //索引同points, 沒有有效座標之點為null
    let layerById = null //id與圖層之對照表, 查詢時才建立
    let first = null //清單次序之首末圓點
    let last = null
    let moved = new Set() //上次依清單排序後, 個別加入地圖或置頂置底而仍在地圖上之圓點; 其餘於畫布上為連續一段且依清單次序
    let shown = false //集合是否顯示
    let cleared = false
    let contents = { tooltip: new Map(), popup: new Map() } //開啟中之內容, 鍵為圖層
    let waits = new Set() //拖曳地圖途中移入而待其結束後開啟提示之圖層

    let onRestack = function() {
        moved.add(this)
    }

    let onUnstack = function() {
        moved.delete(this)
    }

    let isCircle = (layer) => Boolean(layer) && !layer.isIcon

    //isShown, 移除途中之圖層仍有_map, 故以地圖之清單為準
    let isShown = (layer) => shown && map.hasLayer(layer)

    //getContent, 取得開啟中之內容, 尚無者產生, 沒有內容或未顯示者為null
    let getContent = (kind, layer) => {
        if (!isShown(layer)) {
            return null
        }
        let content = contents[kind].get(layer)
        if (!content) {
            content = createContent(kind, layer.kpoint, (empty) => {
                let overlay = layer.overlays[kind]
                if (empty) {
                    guard(map, [() => overlay.close()])
                }
                else if (overlay._map) {
                    //內容之寬高已變, 只重算位置: 用update會重新放入內容而使輸入框失去焦點, 用setLatLng會移動地圖
                    overlay._updatePosition()
                }
            })
            if (content) {
                contents[kind].set(layer, content)
            }
        }
        return content
    }

    //dropContent, 只移除元件而保留畫面, 供淡出期間顯示
    let dropContent = (kind, layer) => {
        let content = contents[kind].get(layer)
        if (content) {
            contents[kind].delete(layer)
            content.destroy()
        }
    }

    //settle, 使內容與畫面一致: 圖層已不顯示者關閉, 未開啟者(如地圖移動中)移除其內容
    let settle = () => {
        each(contents, (kp, kind) => {
            kp.forEach((content, layer) => {
                let overlay = get(layer.overlays, kind)
                if (overlay && !isShown(layer)) {
                    overlay.close()
                }
                if (!overlay || !overlay.isOpen()) {
                    dropContent(kind, layer)
                }
            })
        })
    }

    //bindOverlay, 同bindTooltip與bindPopup, 但不掛開啟用之事件: 開啟前須先確認該點有內容
    //overlays另記所建立者: 使用端解除綁定後, 開啟中者仍須能更新與關閉, 再開啟時沿用
    let bindOverlay = (kind, layer) => {
        let { Cls, key, close, move } = kinds[kind]
        layer.overlays = layer.overlays || {}
        if (!layer.overlays[kind]) {
            let overlay = new Cls({ maxWidth: 'auto' })
            overlay.hasContent = () => Boolean(getContent(kind, layer))
            overlay.setContent(() => get(getContent(kind, layer), 'el', '')) //使用端可於未顯示時自行取得內容
            overlay.on('remove', () => dropContent(kind, layer))
            layer.overlays[kind] = overlay
        }
        layer[key] = layer.overlays[kind]
        layer[`${key}HandlersAdded`] = true //setIcon會再呼叫bindPopup, 使其不另掛事件
        layer.on({ remove: layer[close], move: layer[move] })
    }

    //show, 有內容才以fun開啟, 開啟、切換與定位皆用Leaflet既有之方法
    let show = (kind, layer, fun) => {
        if (!getContent(kind, layer)) {
            return
        }
        let { key } = kinds[kind]
        if (!layer[key]) {
            bindOverlay(kind, layer)
        }
        layer[key].options.offset = layer.offset
        guard(map, [fun, settle])
    }

    //showTooltip, 拖曳地圖途中移入者待其結束後才開啟, 同Leaflet之_openTooltip; 自行記錄而可於沒有內容時取消
    let showTooltip = (layer) => {
        show('tooltip', layer, () => {
            if (map.dragging.moving() && !waits.has(layer)) {
                waits.add(layer)
                map.on('moveend', showWaits)
                return
            }
            layer.openTooltip()
        })
    }

    //showWaits, 其間因他故引發之moveend, 拖曳尚未結束
    let showWaits = () => {
        if (map.dragging.moving()) {
            return
        }
        map.off('moveend', showWaits)
        let list = [...waits]
        waits.clear()
        guard(map, list.map((layer) => () => showTooltip(layer)))
    }

    let hideTooltip = (layer) => {
        guard(map, [() => layer.closeTooltip()])
    }

    //handlers, 各點共用
    let handlers = {
        click: (ev) => {
            let layer = ev.target
            onClick(ev, layer.kpoint)
            guard(map, [
                () => showTooltip(layer),
                () => show('popup', layer, () => layer._openPopup(ev)),
            ])
        },
        mouseover: (ev) => {
            showTooltip(ev.target)
        },
        mouseout: (ev) => {
            hideTooltip(ev.target)
        },
    }

    //handlersIcon, 圖標另可由鍵盤操作
    let focusIcon = function() {
        show('tooltip', this, () => this.openTooltip())
    }
    let blurIcon = function() {
        hideTooltip(this)
    }
    let handlersIcon = {
        ...handlers,
        keypress: (ev) => {
            if (ev.originalEvent.keyCode === 13) {
                show('popup', ev.target, () => ev.target._openPopup(ev))
            }
        },
        add: (ev) => {
            DomEvent.on(ev.target.getElement(), { focus: focusIcon, blur: blurIcon }, ev.target)
        },
    }

    //copyIcon, 圖層所用之圖標為複本: 各點交給使用端後可能被改過; 各點多共用同一圖標, 同一圖標只複製一次
    let icons = new WeakMap()
    let copyIcon = (icon) => {
        if (!icons.has(icon)) {
            icons.set(icon, new Icon(cloneDeep(icon.options)))
        }
        return icons.get(icon)
    }

    //getLook, 該點之外觀, 記於圖層供下次比對, 同為複本
    let getLook = (point) => {
        return point.type === 'icon' ? { icon: copyIcon(point.icon), zIndexOffset: point.zIndexOffset } : { ...point.style }
    }

    //createLayer
    let createLayer = (point, kpoint) => {
        let layer = null
        let isIcon = point.type === 'icon'
        let look = getLook(point)
        if (isIcon) {
            layer = new PointIcon(point.useLatLng, { icon: look.icon, zIndexOffset: look.zIndexOffset || 0 })
            layer.on(handlersIcon)
        }
        else {
            layer = new PointCircle(point.useLatLng, look)
            layer.onRestack = onRestack
            layer.onUnstack = onUnstack
            layer.on(handlers)
        }
        return Object.assign(layer, { kpoint, isIcon, point, look })
    }

    //isSameIcon, 同一對只比對一次
    let pair = {}
    let isSameIcon = (a, b) => {
        if (pair.a !== a || pair.b !== b) {
            pair = { a, b, same: a === b || isEqual(a.options, b.options) }
        }
        return pair.same
    }

    //changeLayer, 只更新有變者
    let changeLayer = (layer, point) => {
        let { lat, lng } = layer.getLatLng()
        if (lat !== point.useLatLng[0] || lng !== point.useLatLng[1]) {
            layer.setLatLng(point.useLatLng)
        }
        if (layer.point === point) {
            return
        }
        let look = getLook(point)
        let old = layer.look
        layer.point = point
        layer.look = look
        if (layer.isIcon) {
            if (!isSameIcon(old.icon, look.icon)) {
                layer.setIcon(look.icon)
            }
            if (old.zIndexOffset !== look.zIndexOffset) {
                layer.setZIndexOffset(look.zIndexOffset || 0)
            }
            return
        }
        let { radius, ...style } = look
        let { radius: radiusOld, ...styleOld } = old
        if (!isEqual(styleOld, style)) {
            layer.setStyle(style)
        }
        if (radiusOld !== radius) {
            layer.setRadius(radius)
        }
    }

    //setPoints, 換好清單而不動地圖: 依索引逐點對應, 型式改變或由無效變有效者才新建
    let setPoints = (pointsNew) => {
        points = pointsNew
        layers = points.map((point, k) => {
            if (!point.useLatLng) {
                return null
            }
            let layer = layers[k]
            if (!layer || layer.isIcon !== (point.type === 'icon')) {
                layer = createLayer(point, k)
            }
            layer.pid = String(point.id)
            layer.offset = copyIcon(point.icon).options.popupAnchor
            return layer
        })
        layerById = null
        first = find(layers, isCircle) || null
        last = findLast(layers, isCircle) || null
    }

    //update, 改變各點與顯隱
    //由顯示變隱藏者先隱藏, 由隱藏變顯示者最後才顯示, 故更新時不因彈窗隨點移動而移動地圖
    let update = (pointsNew, visible) => {

        //olds, 內容相同者不逐點處理
        let olds = layers
        if (points !== pointsNew) {
            setPoints(pointsNew)
        }
        let news = layers
        let isChanged = news !== olds
        shown = visible

        guard(map, [
            () => {
                if (!visible) {
                    map.removeLayer(group)
                }
            },

            //錨點須先於座標之更新
            () => {
                each(contents, (kp, kind) => {
                    kp.forEach((content, layer) => {
                        layer.overlays[kind].options.offset = layer.offset
                    })
                })
            },

            //更新與新增, 先於移除: 移除時關閉彈窗, 其處理函數可開啟新增之點
            () => {
                each(isChanged ? news : [], (layer, k) => {
                    if (cleared) {
                        return false
                    }
                    if (layer && layer === olds[k]) {
                        changeLayer(layer, pointsNew[k])
                    }
                    else if (layer) {
                        group.addLayer(layer)
                    }
                })
            },

            //移除, 開啟中之提示與彈窗隨之關閉
            () => {
                each(isChanged ? olds : [], (layer, k) => {
                    if (cleared) {
                        return false
                    }
                    if (layer && layer !== news[k]) {
                        group.removeLayer(layer)
                    }
                })
            },

            () => {
                if (visible && !cleared) {
                    map.addLayer(group)
                }
            },

            settle,
        ])
    }

    //bringToFront, 依清單次序移到最上; 個別加入地圖或置頂置底者皆在清單末段(如只於最後新增點)時, 其前者整段移動, 否則逐點處理一次
    let bringToFront = () => {
        if (first === null || !map.hasLayer(group)) {
            return
        }

        //end, news, 清單末段之個別加入者, 與其前之最後一個圓點; 使用端自行自地圖移除者仍在清單而不在畫布上, 略過
        let end = last
        let news = []
        if (moved.size > 0 || !last._order) {
            let isOn = (layer) => isCircle(layer) && Boolean(layer._order)
            let k = findLastIndex(layers, (layer) => isOn(layer) && !moved.has(layer))
            end = k < 0 ? null : layers[k]
            news = filter(layers.slice(k + 1), isOn)
        }

        if (end && news.length === moved.size && first._order) {

            //已依序在最上者不動, 只重繪新加入者之範圍; 否則重繪整張畫布
            let order = end._order
            let b = every(news, (layer) => {
                order = order.next
                return order !== null && order.layer === layer
            })
            if (!b || order.next !== null) {
                raiseRun(first, end)
                each(news, (layer) => {
                    layer.bringToFront()
                })
            }

        }
        else {
            each(layers, (layer) => {
                if (isCircle(layer)) {
                    layer.bringToFront()
                }
            })
        }
        moved.clear()

    }

    //getById, id重複者取第一個
    let getById = (id) => {
        if (layerById === null) {
            layerById = new Map()
            each(layers, (layer) => {
                if (layer && !layerById.has(layer.pid)) {
                    layerById.set(layer.pid, layer)
                }
            })
        }
        return layerById.get(String(id)) || null
    }

    //openPopupById, 回傳彈窗之[緯度,經度], 沒有開啟(沒有內容、未顯示)者為null, 沒有該點為undefined
    let openPopupById = (id) => {
        let layer = getById(id)
        if (!layer) {
            return undefined
        }
        let point = points[layer.kpoint]
        if (layer.point !== point) {
            changeLayer(layer, point) //由更新途中之處理函數呼叫而尚未輪到該點者, 先更新才開啟
        }
        try {
            show('popup', layer, () => layer.openPopup())
        }
        catch (err) {
            //使用端之事件處理函數拋錯而彈窗已開啟, 同折線與多邊形不拋出
        }
        let popup = layer._popup
        if (!isShown(layer) || !popup || !popup.isOpen()) { //隱藏途中正在關閉之彈窗, 於popupclose之處理函數內仍為開啟
            return null
        }
        let { lat, lng } = popup.getLatLng()
        return [lat, lng]
    }

    //refresh, 插槽已改變: 重新產生開啟中之內容; 待開啟而已無內容者取消
    let refresh = () => {
        each(contents, (kp) => {
            kp.forEach((content) => content.refresh())
        })
        waits.forEach((layer) => {
            if (!getContent('tooltip', layer)) {
                waits.delete(layer)
            }
        })
        settle()
    }

    //clear, 地圖可能已先移除
    let clear = () => {
        cleared = true
        shown = false
        layers = []
        layerById = null
        first = null
        moved.clear()
        waits.clear()
        map.off('moveend', showWaits)
        guard(map, [() => group.remove(), settle])
    }

    return { update, bringToFront, getById, openPopupById, refresh, clear }
}


export default createPointLayers
