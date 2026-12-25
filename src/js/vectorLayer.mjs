import { DomUtil, Layer, Util } from 'leaflet'
import each from 'lodash-es/each.js'
import every from 'lodash-es/every.js'
import filter from 'lodash-es/filter.js'
import flatMap from 'lodash-es/flatMap.js'
import get from 'lodash-es/get.js'
import map from 'lodash-es/map.js'
import mapValues from 'lodash-es/mapValues.js'
import noop from 'lodash-es/noop.js'
import omit from 'lodash-es/omit.js'
import range from 'lodash-es/range.js'
import clearXSS from 'wsemi/src/clearXSS.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import { ensureWorkerUrl, maplibregl } from 'w-maplibregl-vue/src/js/maplibreWorker.mjs'
import createBaseMapRetry, { getCacheMode, setUrlFailed } from './baseMapRetry.mjs'
import { getMainSource, getSourceUrl } from './baseMapSetting.mjs'


//向量底圖圖層(內部用, 不用JSDoc以免被併入對外文件)
//底圖(baseMaps)之type為'style'時, 由l-tile-layer之tileLayerClass呼叫createVectorLayer建立, 其顯示、切換、透明度、疊序走與圖磚型底圖相同之vue2-leaflet機制
//作法同Leaflet之Renderer: 於圖磚層(tilePane)內放一個比視野大一圈(padding)之容器, 平移時隨圖磚層一起移動, 縮放動畫時套用CSS縮放, 由maplibre於其內繪製樣式
//maplibre與Leaflet之層級差1(圖磚512與256), 故zoom減1
//引擎與worker須為同一份, 皆由w-maplibregl-vue供給, 不可另行匯入maplibre-gl


//maplibre之worker無法載入時之錯誤訊息開頭, 該錯誤無其他可供辨識之欄位
let msgWorkerFail = 'Worker failed to load'


//無法顯示之原因, 供警告用; 樣式檔者與w-maplibregl-vue同文
let whyStyle = '樣式檔無法取得或無法套用'
let whySource = '主要來源無法取得'
let whyEngine = '繪圖引擎無法啟動'


//樣式中不採用之設定: Leaflet為麥卡托平面, 帶球面投影、地形或天空時會與資料錯位; 視角由Leaflet決定, 引擎於視角未變更過時會套用樣式自帶者
let styleKeysOmit = ['projection', 'terrain', 'sky', 'center', 'zoom', 'bearing', 'pitch', 'roll']


//圖磚是否仍在下載, 含已下載而等候其字型或圖示者; 點陣圖磚於排隊中即中止者, 引擎不再改其state而一直為loading, 故須另看aborted
let isTileLoading = (tile) => {
    return tile.state === 'loading' && !tile.aborted
}


//來源須下載之網址, 供記錄曾失敗者; GeoJSON來源者, 引擎以連結元素之href正規化後才要求(相對網址、非ASCII、空白、路徑含..等皆改寫), 故以同法轉換, 其餘來源照原字要求
let toRequestUrl = (source) => {
    let url = getSourceUrl(source)
    if (!url || source.type !== 'geojson') {
        return url
    }
    let a = document.createElement('a')
    a.href = url
    return a.href
}


let VectorLayer = Layer.extend({

    options: {
        padding: 0.1, //容器於四邊各超出視野之比例
        name: '', //底圖名稱, 供警告用
    },

    initialize: function(url, options) {
        this._url = url
        Util.setOptions(this, options)
        this._retry = createBaseMapRetry(() => {
            this._load()
        }, () => {
            this._onTimeout()
        })
        this._onDpr = () => {
            this._draw()
        }
    },

    onAdd: function() {
        this._attrib = ''
        this._start()
    },

    onRemove: function() {
        this._retry.stop()
        if (this._glMap) {
            this._unwatchDpr()
            this._glMap.remove() //釋放WebGL context與worker, 並取消進行中之請求
            this._glMap = null
            this._tiles = [] //圖磚握有引擎之物件, 不放掉則畫布不回收
            DomUtil.remove(this._container)
            this._container = null
        }
    },

    getEvents: function() {
        return {
            move: this._onMove,
            moveend: this._onMoveEnd,
            zoom: this._draw,
            resize: this._draw,
            zoomstart: this._onZoomStart,
            zoomanim: this._onZoomAnim,
        }
    },

    //Leaflet之來源控制項於圖層加入時加上、移除時取下此值, 期間之變更由_syncAttribution增減
    getAttribution: function() {
        return this._attrib
    },

    setOpacity: function(v) {
        this.options.opacity = v
        if (this._container) {
            DomUtil.setOpacity(this._container, v)
        }
        return this
    },

    setZIndex: function(v) {
        this.options.zIndex = v
        if (this._container) {
            this._container.style.zIndex = v
        }
        return this
    },

    //使用者再次點選已選取之底圖: 先前無法顯示者立即重新嘗試, 其餘不動作
    reselect: function() {
        if (!this._map) {
            return
        }
        if (!this._glMap) {
            this._start()
        }
        else if (this._retry.reselect()) {
            this._bWarn = false
        }
    },

    //開始新的顯示嘗試
    _start: function() {
        this._bWarn = false
        if (!isestr(this._url)) {
            this._warn(whyStyle)
        }
        else if (!this._createMap()) {
            this._warn(whyEngine)
        }
        else {
            this._retry.start()
        }
    },

    //建立maplibre地圖, 此時不帶樣式; 回傳是否成功
    _createMap: function() {

        //container, class之leaflet-zoom-animated為縮放動畫之過場; position須以行內樣式設定, 只靠class之leaflet-layer時會被同頁之maplibre樣式表(.maplibregl-map)蓋掉
        this._container = DomUtil.create('div', 'leaflet-gl-layer leaflet-layer leaflet-zoom-animated', this.getPane())
        this._container.style.position = 'absolute'
        this.setOpacity(this.options.opacity)
        this.setZIndex(this.options.zIndex)
        this._view = ''
        this._fitView()

        //worker須早於首次建立地圖; 其失敗除經地圖之error外, 引擎另由全頁共用之派工物件發出, 無監聽時自行以console.error輸出, 故先接住(重複加入同一函數者引擎只留一個)
        ensureWorkerUrl()
        maplibregl.getGlobalDispatcher().on('error', noop)

        let gl
        try {
            gl = new maplibregl.Map({
                container: this._container,
                center: [this._center.lng, this._center.lat],
                zoom: this._zoom - 1,
                interactive: false,
                attributionControl: false,
                canvasContextAttributes: { preserveDrawingBuffer: true }, //不保留時列印與以canvas擷圖(wsemi之domConvertToPic等)底圖為空白, 而圖磚型不會
                maxCanvasSize: [8192, 8192], //maplibre預設上限4096, 畫布為視野之1.2倍寬高, 4K螢幕即會降解析度並警告
                transformConstrain: (center, zoom) => ({ center, zoom }), //Leaflet可看到世界範圍以外, 不限制中心與層級才能對齊
                transformRequest: (url, type) => {
                    this._retry.download(url) //時限由此起算, 不分樣式檔、來源、圖磚、字型或圖示檔
                    return { url, cache: getCacheMode(url) }
                },
            })
        }
        catch (err) {
            //瀏覽器不支援WebGL2時建構即拋錯
            DomUtil.remove(this._container)
            this._container = null
            return false
        }
        this._glMap = gl
        this._watchDpr()

        //畫布帶tabindex而可聚焦, 點擊後焦點即離開Leaflet之容器, 方向鍵與加減鍵失效
        gl.getCanvas().removeAttribute('tabindex')

        gl.on('style.load', () => {
            let style = gl.getStyle()
            setUrlFailed(this._url, false)
            gl.getCanvas().style.visibility = ''
            this._mainSource = getMainSource(style)
            this._sourceUrls = mapValues(style.sources, toRequestUrl) //須於來源尚未載入之此時記下: GeoJSON載入後, 引擎以其內容取代網址
            this._bMeta = false //主要來源之說明檔是否已取得
            this._bTileFail = false
            this._tiles = [] //主要來源下載中之圖磚
            if (!this._mainSource) {
                this._retry.done()
            }
        })
        gl.on('sourcedataloading', (e) => {
            if (e.tile && e.sourceId === this._mainSource) {
                this._tiles = filter(this._tiles, isTileLoading)
                this._tiles.push(e.tile)
            }
        })
        gl.on('sourcedata', (e) => {
            let bMain = e.sourceId === this._mainSource
            if (e.sourceDataType === 'metadata') {
                this._setFailed(false, e.sourceId)
                if (bMain) {
                    this._bMeta = true
                    this._retry.download('') //其後有要求圖磚者另行起算
                }
                this._syncAttribution()
            }
            if (e.tile && e.tile.state === 'loaded') {
                this._setFailed(false, e.sourceId, e.tile)
                if (bMain) {
                    this._retry.done()
                }
            }
        })
        //有監聽error時maplibre不自行輸出console.error, 樣式檔、圖磚、worker等之失敗皆由此
        gl.on('error', (e) => {
            this._onError(e)
        })
        //畫面靜止: 主要來源之圖磚有失敗而無一載入成功者為無法顯示, 無失敗者為該處無資料
        gl.on('idle', () => {
            if (this._bTileFail) {
                this._fail()
            }
            else {
                this._retry.download('')
            }
        })
        //繪圖內容遺失: 引擎隨即清除樣式, 恢復時自行還原當時之樣式(於下列事件之前); 當時無樣式者不還原, 其間另行載入者於恢復後亦無法繪製, 故其間不載入
        gl.on('webglcontextlost', () => {
            this._retry.pause()
        })
        gl.on('webglcontextrestored', () => {
            this._retry.resume()
        })

        return true
    },

    //載入樣式
    //transformStyle不可由建構選項給: 移除地圖時maplibre會帶著它清除樣式, 遇樣式尚未載入者改為等待, 畫布、worker與請求即不釋放
    //重新載入前須先清除樣式, 否則同樣會等待前次之樣式
    _load: function() {
        this._mainSource = null //null代表樣式尚未載入
        this._clearStyle()
        this._glMap.setStyle(this._url, {
            transformStyle: (prev, next) => omit(next, styleKeysOmit),
        })
    },

    //移除樣式; 內容有多項不合規範者, 引擎於移除後仍逐項發出錯誤, 而無監聽時自行以console.error輸出, 故先接住
    _clearStyle: function() {
        if (this._glMap.style) {
            this._glMap.style.on('error', noop)
        }
        this._glMap.setStyle(null)
    },

    //來源或其圖磚(給tile者)之網址, 須與引擎所要求者逐字相同; 說明檔未給圖磚網址者, 其圖磚之失敗歸於說明檔; 非來源者(如圖示檔)為空字串
    //來源帶sparse時, 引擎於圖磚404後逐層改要求其祖先(至minzoom), 而事件只給原圖磚, 不知失敗或成功者為哪一層, 故連同全部祖先
    _getUrls: function(sourceId, tile) {
        let { tiles, minzoom, maxzoom, scheme, sparse } = this._glMap.getSource(sourceId) || {}
        if (!tile || !isearr(tiles) || !every(tiles, isestr)) {
            return [get(this._sourceUrls, sourceId, '')]
        }
        let z = Math.min(tile.tileID.canonical.z, maxzoom) //向量來源於更深之層級時, 引擎下載的是maxzoom層級之圖磚再行切割
        let zs = sparse ? range(z, Math.max(minzoom, 0) - 1) : [z]
        return map(zs, (v) => tile.tileID.scaledTo(v).canonical.url(tiles, this._glMap.getPixelRatio(), scheme))
    },

    //記錄來源或其圖磚(給tile者)之下載失敗(b為true)或成功(b為false)
    _setFailed: function(b, sourceId, tile) {
        each(this._getUrls(sourceId, tile), (url) => {
            setUrlFailed(url, b)
        })
    },

    //目前使底圖無法顯示之下載中網址: 樣式檔, 或主要來源之說明檔、圖磚
    _getLoadingUrls: function() {
        let id = this._mainSource
        if (id === null) {
            return [this._url]
        }
        if (this._bMeta) { //不可看來源之loaded(): 說明檔內容為null、false、0、空字串者, 引擎視為已載入而不發任何事件
            return flatMap(filter(this._tiles, isTileLoading), (tile) => this._getUrls(id, tile))
        }
        return filter(this._getUrls(id), isestr) //直接給圖磚網址者無說明檔
    },

    //滿時限而無檔開始下載: 主要來源仍在下載者為失敗; 已無下載者依其圖磚之結果, 有失敗而無一載入成功者為失敗(次要來源、圖示檔懸置時畫面不會靜止, 故不能只靠idle), 其餘為該處無資料或未繪製
    _onTimeout: function() {
        let urls = this._getLoadingUrls()
        each(urls, (url) => {
            setUrlFailed(url, true)
        })
        if (urls.length > 0 || this._bTileFail) {
            this._fail()
        }
    },

    //只有使底圖無法顯示之錯誤才算失敗, 圖示檔、字型、次要來源與個別圖磚之失敗不算
    _onError: function(e) {
        if (e.error && String(e.error.message).startsWith(msgWorkerFail)) {
            if (!this._retry.isShown()) {
                this._warn(whyEngine)
                this._retry.stop() //多為CSP未放行, 再試無益
            }
            return
        }
        if (this._mainSource === null) {
            setUrlFailed(this._url, true)
            this._fail() //樣式檔無法取得或無法套用
            return
        }
        this._setFailed(true, e.sourceId, e.tile)
        if (e.sourceId === this._mainSource) {
            if (e.tile) {
                this._bTileFail = true //是否全部失敗待畫面靜止時判定
            }
            else {
                this._fail()
            }
        }
    },

    //一次失敗
    _fail: function() {
        let bStyle = this._mainSource === null
        if (bStyle) {
            //取消下載並移除已套用之部分: 套用途中拋錯之樣式於下次重繪時會再拋錯而中斷Leaflet之平移
            this._clearStyle()
            this._glMap.getCanvas().style.visibility = 'hidden' //無樣式時引擎不重繪, 前次畫出者仍留在畫布上
            this._syncAttribution()
        }
        if (this._retry.fail()) {
            this._warn(bStyle ? whyStyle : whySource)
        }
    },

    //每次顯示嘗試(含其後之自動再試)至多一則, 不含網址
    _warn: function(why) {
        if (!this._bWarn) {
            this._bWarn = true
            console.warn(`[w-leaflet-vue] 底圖「${this.options.name}」之${why}, 該底圖暫不顯示; 資料圖層與面板照常可用`)
        }
    },

    //容器之尺寸與位置對齊目前視野, 並記錄容器中心之經緯度與層級; 回傳是否有變更
    _fitView: function() {
        let map = this._map
        let size = map.getSize().multiplyBy(1 + 2 * this.options.padding).round()
        let pos = map.containerPointToLayerPoint(map.getSize().subtract(size).divideBy(2)).round()
        this._zoom = map.getZoom()
        this._center = map.layerPointToLatLng(pos.add(size.divideBy(2))) //取容器中心而非map.getCenter(), 以計入Leaflet對圖層座標取整之差
        let view = [this._zoom, this._center.lat, this._center.lng, size.x, size.y, pos.x, pos.y].join()
        if (view === this._view) {
            return false
        }
        this._view = view
        this._size = size
        this._pos = pos
        this._container.style.width = `${size.x}px`
        this._container.style.height = `${size.y}px`
        DomUtil.setTransform(this._container, pos, 1)
        return true
    },

    //對齊目前視野並立即重繪: 移動容器為即時生效, 而maplibre預設於下一幀才重繪, 兩者須於同一幀內完成才不會錯位
    _draw: function() {
        let gl = this._glMap
        if (!gl || this._map._animatingZoom) { //縮放動畫中由_onZoomAnim處理, 結束時Leaflet會再觸發zoom與moveend
            return
        }
        let size = this._size
        let bDpr = this._dpr !== window.devicePixelRatio
        if (!this._fitView() && !bDpr) {
            return
        }
        if (bDpr) {
            this._watchDpr()
        }
        if (bDpr || !size.equals(this._size)) {
            gl.resize()
        }
        gl.jumpTo({ center: [this._center.lng, this._center.lat], zoom: this._zoom - 1 })
        gl.redraw()
    },

    //平移中容器隨圖磚層移動而保持對齊, 移動量超出容器多出之範圍才重繪(與移動同一幀內完成, 不會露白), 其餘待moveend; 無GPU之機器重繪一次需數十毫秒以上, 不宜逐幀重繪
    _onMove: function() {
        if (!this._glMap) {
            return
        }
        let map = this._map
        let over = this._size.subtract(map.getSize()).divideBy(2)
        let d = map.containerPointToLayerPoint([0, 0]).subtract(over).subtract(this._pos)
        if (Math.abs(d.x) > over.x || Math.abs(d.y) > over.y) {
            this._draw()
        }
    },

    _onMoveEnd: function() {
        this._draw()
        this._retry.moveEnd()
    },

    //連續縮放時, 前次之結果未經瀏覽器重算樣式即開始下一次, 過場會由前次之縮放比例出發而底圖先跳至終點, 故先強制重算
    _onZoomStart: function() {
        if (this._glMap) {
            Util.falseFn(this._container.offsetWidth)
        }
    },

    //縮放動畫之終點, 算式同Leaflet之Renderer._updateTransform
    _onZoomAnim: function(e) {
        if (!this._glMap) {
            return
        }
        let map = this._map
        let scale = map.getZoomScale(e.zoom, this._zoom)
        let pos = map.project(this._center, e.zoom)
            .subtract(this._size.multiplyBy(0.5 * scale))
            .subtract(map._getNewPixelOrigin(e.center, e.zoom))
        DomUtil.setTransform(this._container, pos, scale)
    },

    //監聽裝置像素比之改變(瀏覽器縮放、移到另一台螢幕), 查詢條件為目前之值, 故每次改變後須重新監聽
    _watchDpr: function() {
        this._unwatchDpr()
        this._dpr = window.devicePixelRatio
        this._mqDpr = window.matchMedia(`(resolution: ${this._dpr}dppx)`)
        this._mqDpr.addEventListener('change', this._onDpr)
    },

    _unwatchDpr: function() {
        if (this._mqDpr) {
            this._mqDpr.removeEventListener('change', this._onDpr)
            this._mqDpr = null
        }
    },

    _syncAttribution: function() {
        let rs = []
        each(get(this._glMap.getStyle(), 'sources'), (v, id) => {
            let s = this._glMap.getSource(id).attribution
            if (isestr(s) && rs.indexOf(s) < 0) {
                rs.push(s)
            }
        })
        let attrib = clearXSS(rs.join(', ')) //服務(TileJSON)給之HTML, Leaflet以innerHTML寫入故須先淨化
        let ctrl = this._map.attributionControl
        if (ctrl && attrib !== this._attrib) {
            ctrl.removeAttribution(this._attrib)
            ctrl.addAttribution(attrib)
        }
        this._attrib = attrib
    },

})


//建立向量底圖圖層, 簽章同Leaflet之tileLayer(url, options), 供l-tile-layer之tileLayerClass使用; options只取name、pane、opacity、zIndex
function createVectorLayer(url, options = {}) {
    let { name = '', pane = 'tilePane', opacity = 1, zIndex = 1 } = options
    return new VectorLayer(url, { name, pane, opacity, zIndex })
}


export default createVectorLayer
