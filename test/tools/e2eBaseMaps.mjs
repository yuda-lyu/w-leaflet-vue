//e2e-*之輔助: 測試頁、圖資替身、量測
//頁面以context.route供應(虛擬之http來源, 不開埠), 驗瀏覽器快取者改用本機http伺服器; 圖資皆為合成, 未列於替身之請求一律中止並記於x.leaks, 故不連外網
import fs from 'fs'
import http from 'http'
import path from 'path'
import { PNG } from 'pngjs'


export let ORIGIN = 'http://127.0.0.1:8198'
export let URL_STYLE = 'https://fx.test/s' //合成樣式: 背景色加紅點(GeoJSON, 須經worker)
let cors = { 'access-control-allow-origin': '*' }


//底圖設定物件
export let vec = (o = {}) => ({ name: '向量', type: 'style', url: URL_STYLE, colorShade: 'light', opacity: 1, visible: true, ...o })
export let ras = (o = {}) => ({ name: '圖磚', url: 'https://fx.test/r/{z}/{x}/{y}.png', colorShade: 'light', opacity: 1, visible: false, ...o })
export let wms = (o = {}) => ({ name: 'WMS', type: 'wms', url: 'https://fx.test/w/wms?', layers: 'a', colorShade: '', opacity: 1, visible: true, ...o })

//opt, 預設只留底圖面板
export let genOpt = (baseMaps, o = {}) => ({ center: [23.5, 121.1], zoom: 7, panelLabels: { show: false }, panelBaseMaps: { baseMaps }, ...o })

//資料點(藍), 於視野中心
export let bluePoint = [{ title: 'p', visible: true, size: 24, fillColor: '#0000ff', lineColor: '#0000ff', points: [{ title: 'a', latLng: [23.5, 121.1] }] }]

//合成樣式
export let genStyle = (o = {}) => ({
    version: 8,
    sources: { p: { type: 'geojson', attribution: '<a href="https://ex.test" target="_blank">SYNTH</a>', data: { type: 'FeatureCollection', features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [121.1, 23.5] } }] } } },
    layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eeeeee' } }, { id: 'pt', type: 'circle', source: 'p', paint: { 'circle-radius': 5, 'circle-color': '#ff0000', 'circle-pitch-alignment': 'map' } }],
    ...o,
})

//以服務說明檔(TileJSON)與圖磚供應之樣式, 圖磚為單色PNG
export let styleTile = {
    version: 8,
    sources: { v: { type: 'raster', tileSize: 256, url: 'https://fx.test/tj' } },
    layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eeeeee' } }, { id: 'v', type: 'raster', source: 'v', paint: { 'raster-fade-duration': 0 } }],
}

//以服務說明檔與向量圖磚供應之樣式, 圖磚由worker下載與解析
export let styleVector = {
    version: 8,
    sources: { v: { type: 'vector', url: 'https://fx.test/tj' } },
    layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#eeeeee' } }, { 'id': 'v', 'type': 'fill', 'source': 'v', 'source-layer': 'a', 'paint': { 'fill-color': '#b4dcb4', 'fill-antialias': false } }],
}

//向量圖磚: 圖層a內一個蓋滿全圖磚之多邊形
let bytes = (tag, d) => [tag, d.length, ...d]
export let mvtTile = Buffer.from(bytes(0x1a, [
    0x78, 2, //版本
    ...bytes(0x0a, [97]), //名稱a
    ...bytes(0x12, [0x18, 3, ...bytes(0x22, [9, 0, 0, 26, 128, 64, 0, 0, 128, 64, 255, 63, 0, 15])]), //多邊形: 起點(0,0), 依序右、下、左各4096, 封閉
    0x28, 128, 32, //座標範圍4096
]))

let png = (r, g, b, a = 255) => {
    let p = new PNG({ width: 256, height: 256 })
    for (let i = 0; i < p.data.length; i += 4) p.data.set([r, g, b, a], i)
    return PNG.sync.write(p)
}
export let RGB_TILE = '180,220,180'
export let RGB_WMS = '0,200,0'
export let pngTile = png(180, 220, 180)
let pngWms = png(0, 200, 0)
export let fulfillJson = (route, body) => route.fulfill({ contentType: 'application/json', headers: cors, body: JSON.stringify(body) })
export let fulfillStatus = (route, status) => route.fulfill({ status, headers: cors, body: '' })
export let fulfillTile = (route) => route.fulfill({ contentType: 'image/png', headers: cors, body: pngTile })


//頁面內之工具
let pageTools = () => {
    window.map = () => window.vm.$refs.m && window.vm.$refs.m.getMapObject()
    window.gls = () => (window.map() ? Object.values(window.map()._layers).filter((l) => l._glMap) : [])
    window.wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
    //等向量底圖載入且地圖靜止
    window.idle = async (ms = 20000) => {
        let t0 = Date.now()
        while (Date.now() - t0 < ms) {
            let gs = window.gls()
            if (gs.length && gs.every((l) => l._glMap.style && l._glMap.loaded()) && !window.map()._animatingZoom) break
            await window.wait(30)
        }
        await window.wait(200)
    }
}


//頁面HTML
//  opt給null則不給元件opt; head為其他標頭; tail為元件掛載後之內容; inner為元件標籤內之內容(slot); attrs為元件標籤之其他屬性
export let genHtml = ({ opt, w = 900, h = 600, style = '', head = '', tail = '', inner = '', attrs = '', dir = '/' } = {}) => `<!DOCTYPE html><html><head><meta charset="utf-8">${head}
<script src="${dir}vue.js"></script><script src="${dir}lib.js"></script><script src="${dir}leaflet.js"></script></head>
<body style="margin:0"><div id="app"><div v-if="show" class="box" style="width:${w}px;height:${h}px;${style}"><w-leaflet-vue ref="m" style="width:100%;height:100%" ${opt === null ? '' : ':opt="opt"'} ${attrs}>${inner}</w-leaflet-vue></div></div>${tail}
<script>(${pageTools})();
window.vm=new Vue({el:'#app',components:{'w-leaflet-vue':window['w-leaflet-vue'].default||window['w-leaflet-vue']},data:{show:true,opt:${JSON.stringify(opt || {}).replace(/</g, '\\u003c')}}});
</script></body></html>`


//本機檔案: vue開發版(會印出屬性型別等警告)、本次建置之umd、Leaflet(供測試建立標記)
export let getFiles = (root, fpUmd) => ({
    '/vue.js': path.join(root, 'node_modules/vue/dist/vue.js'),
    '/leaflet.js': path.join(root, 'node_modules/leaflet/dist/leaflet.js'),
    '/lib.js': fpUmd,
})


//記錄頁面建立之WebGL畫布, 供量存活與回收
//maplibre移除最後一張地圖時會為終止worker建立一個Error並留著, V8之Error帶有呼叫堆疊, 因而保住該張地圖之物件(至多一張, 不累積); 不記堆疊即可量到本套件自身是否歸零
let recordGl = () => {
    Error.stackTraceLimit = 0
    window.__cvs = []
    let g = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function(t, ...a) {
        let c = g.call(this, t, ...a)
        if (/webgl/.test(t) && c && !this.__rec) {
            this.__rec = true
            window.__cvs.push({ cv: new WeakRef(this), gl: new WeakRef(c) })
        }
        return c
    }
}


//開啟一個案例之頁面
//  route為本案之替身(route, url, 案例之物件)=>Promise<Boolean>, 回傳true代表已處置; styles為樣式檔替身(路徑對內容)
export let openCase = async (browser, files, { opt, page: pg = {}, vp = { width: 900, height: 600 }, dsf = 1, touch = false, init = [], route = null, styles = {}, url = `${ORIGIN}/p.html`, pages = {} } = {}) => {
    let x = { reqs: [], aborted: [], leaks: [], errs: [], msgs: [] }
    x.ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: dsf, hasTouch: touch, locale: 'zh-TW' })
    await x.ctx.addInitScript(recordGl)
    for (let [f, a] of init) await x.ctx.addInitScript(f, a)
    await x.ctx.route('**/*', async (r) => {
        let u = new URL(r.request().url())
        if (['data:', 'blob:', 'file:'].includes(u.protocol)) return r.continue()
        if (u.origin === ORIGIN) {
            if (files[u.pathname]) return r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: fs.readFileSync(files[u.pathname]) })
            let html = u.pathname === '/p.html' ? genHtml({ opt, ...pg }) : pages[u.pathname]
            return html ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: html }) : r.fulfill({ status: 404, body: '' })
        }
        x.reqs.push(u.href)
        try {
            if (route && await route(r, u, x)) return
            if (styles[u.pathname]) return await fulfillJson(r, styles[u.pathname])
            if (u.pathname === '/s') return await fulfillJson(r, genStyle())
            if (u.pathname === '/tj') return await fulfillJson(r, { tilejson: '3.0.0', tiles: ['https://fx.test/t/{z}/{x}/{y}.png'], minzoom: 0, maxzoom: 14, attribution: 'TJ' })
            if (u.hostname === 'fx.test' && /^\/[rt]\//.test(u.pathname)) return await fulfillTile(r)
            if (u.hostname === 'fx.test' && u.pathname.startsWith('/w/')) return await r.fulfill({ contentType: 'image/png', headers: cors, body: pngWms })
            x.leaks.push(u.href)
            return await r.abort()
        }
        catch (err) {} //頁面已取消該請求
    })
    x.page = await x.ctx.newPage()
    addTools(x)
    await x.page.goto(url)
    return x
}


//以本機http伺服器開啟一個案例之頁面, 供驗瀏覽器快取: Playwright之route會停用瀏覽器之HTTP快取
//  genCase(來源)回傳{ opt, init, dsf }; serve(路徑, 該路徑第幾次, 來源)回傳[狀態碼, 標頭, 內容], 'hang'為不回應, 未回傳者為404
//  x.hits為各路徑到達伺服器之次數, x.log為依序之[路徑, 請求之cache-control]; 用後須x.close()
export let openCaseHttp = async (browser, files, genCase, serve) => {
    let x = { reqs: [], aborted: [], leaks: [], errs: [], msgs: [], hits: {}, log: [] }
    let html = ''
    let origin = ''
    let sv = http.createServer((q, s) => {
        let p = q.url
        x.hits[p] = (x.hits[p] || 0) + 1
        x.log.push([p, q.headers['cache-control'] || ''])
        let r = p === '/p.html' ? [200, { 'content-type': 'text/html; charset=utf-8' }, html] : files[p] ? [200, { 'content-type': 'text/javascript; charset=utf-8' }, fs.readFileSync(files[p])] : serve(p, x.hits[p], origin) || [404, {}, '']
        if (r === 'hang') return
        s.writeHead(r[0], r[1])
        s.end(r[2])
    })
    await new Promise((resolve) => sv.listen(0, '127.0.0.1', resolve))
    origin = `http://127.0.0.1:${sv.address().port}`
    x.close = async () => {
        await x.ctx.close()
        sv.closeAllConnections()
        await new Promise((resolve) => sv.close(resolve))
    }
    let { opt, init = [], dsf = 1 } = genCase(origin)
    html = genHtml({ opt })
    x.ctx = await browser.newContext({ viewport: { width: 900, height: 600 }, deviceScaleFactor: dsf, locale: 'zh-TW' })
    for (let [f, a] of init) await x.ctx.addInitScript(f, a)
    x.page = await x.ctx.newPage()
    x.page.on('request', (q) => {
        if (/^https?:/.test(q.url()) && !q.url().startsWith(`${origin}/`)) x.leaks.push(q.url())
    })
    addTools(x)
    await x.page.goto(`${origin}/p.html`)
    return x
}


//瀏覽器自行記錄者, 非程式輸出: 下載失敗、CSP擋下worker、顯示驅動程式(截圖時讀取像素所致)
let isBrowserMsg = (s) => /^Failed to load resource|^Creating a worker from .+ violates|GL Driver Message/.test(s)


//於案例之物件加上記錄與操作之工具
let addTools = (x) => {
    let page = x.page
    page.on('requestfailed', (q) => x.aborted.push(q.url()))
    page.on('pageerror', (e) => x.errs.push(`pageerror: ${e.message}`))
    page.on('console', (m) => {
        if (m.type() === 'error' || m.type() === 'warning') x.msgs.push(m.text())
    })

    //本套件之警告
    x.warns = () => x.msgs.filter((s) => s.startsWith('[w-leaflet-vue]'))
    x.vueErrs = () => x.msgs.filter((s) => s.startsWith('[Vue warn]'))
    //程式輸出而非本套件警告者(引擎、Vue 等)
    x.others = () => x.msgs.filter((s) => !s.startsWith('[w-leaflet-vue]') && !isBrowserMsg(s))
    x.attr = async () => (await page.locator('.leaflet-control-attribution').innerText()).trim()
    x.pick = (name) => page.locator('.clsPanel').getByText(name, { exact: true }).click()
    x.nReq = (s) => x.reqs.filter((v) => (s === URL_STYLE ? v === s : v.includes(s))).length
    x.shot = async () => PNG.sync.read(await page.screenshot())
    x.px = async (px, py) => pixel(await x.shot(), px, py)
    x.pxWait = (px, py, rgb) => x.until(() => x.px(px, py), (v) => v === rgb, 5000) //圖磚淡入等過場結束後之顏色
    x.tiles = () => page.locator('.leaflet-tile-loaded').count()
    //資源: 存活之WebGL內容、未回收之畫布、向量圖層容器、worker
    x.stat = async () => {
        let cdp = x.cdp = x.cdp || await x.ctx.newCDPSession(page)
        for (let i = 0; i < 2; i++) await cdp.send('HeapProfiler.collectGarbage')
        let r = await page.evaluate(() => ({
            gl: window.__cvs.filter((v) => v.gl.deref() && !v.gl.deref().isContextLost()).length,
            canvas: window.__cvs.filter((v) => v.cv.deref()).length,
            layer: document.querySelectorAll('.leaflet-gl-layer').length,
        }))
        return { ...r, worker: page.workers().length }
    }
    //等條件成立, f可於頁面外判斷; 逾時則以末次之值回傳
    x.until = async (f, ok, ms = 20000) => {
        let t0 = Date.now()
        let v = await f()
        while (!ok(v) && Date.now() - t0 < ms) {
            await page.waitForTimeout(100)
            v = await f()
        }
        return v
    }
    //使向量底圖之繪圖內容遺失(同瀏覽器回收WebGL內容、顯示卡重置), 至引擎處置完成
    x.lose = () => page.evaluate(() => {
        let cv = window.gls()[0]._glMap.getCanvas()
        window.__lose = cv.getContext('webgl2').getExtension('WEBGL_lose_context')
        return new Promise((resolve) => {
            cv.addEventListener('webglcontextlost', () => resolve(), { once: true })
            window.__lose.loseContext()
        })
    })
    //恢復繪圖內容, 至引擎處置完成
    x.restore = () => page.evaluate(() => new Promise((resolve) => {
        window.gls()[0]._glMap.getCanvas().addEventListener('webglcontextrestored', () => resolve(), { once: true })
        window.__lose.restoreContext()
    }))
    x.shown = () => x.page.evaluate(() => window.gls().length > 0 && window.gls().every((l) => l._retry.isShown())) //可見之向量底圖皆已顯示
}


export let pixel = (p, x, y) => [...p.data.slice((y * p.width + x) * 4, (y * p.width + x) * 4 + 3)].join(',')

//顏色與預期各分量相差不逾3(半透明疊合之取整)
export let isNear = (rgb, want) => rgb.split(',').every((v, i) => Math.abs(v - want[i]) <= 3)


//符合顏色判準之像素數與重心, box為[x0,y0,x1,y1]
export let blob = (p, f, [x0, y0, x1, y1] = [0, 0, p.width, p.height]) => {
    let n = 0
    let sx = 0
    let sy = 0
    for (let y = Math.max(0, Math.round(y0)); y < Math.min(p.height, y1); y++) {
        for (let x = Math.max(0, Math.round(x0)); x < Math.min(p.width, x1); x++) {
            let i = (y * p.width + x) * 4
            if (f(p.data[i], p.data[i + 1], p.data[i + 2])) {
                n++
                sx += x + 0.5
                sy += y + 0.5
            }
        }
    }
    return { n, x: sx / n, y: sy / n }
}
export let isRed = (r, g, b) => r > 200 && g < 60 && b < 60
export let isBlue = (r, g, b) => b > 200 && r < 60 && g < 60


//靜止時之對齊: 於視野5處放向量紅點, 以畫面像素重心比對Leaflet對同一經緯度算出之位置, 回傳最大偏移(CSS px); 有紅點找不到則為Infinity
export let measureStill = async (x, dsf = 1) => {
    let pts = await x.page.evaluate(async () => {
        await window.idle()
        let m = window.map()
        let g = window.gls()[0]._glMap
        let s = m.getSize()
        let ps = [[0.12, 0.45], [0.5, 0.5], [0.88, 0.7], [0.4, 0.85], [0.85, 0.12]].map((v) => [Math.round(s.x * v[0]), Math.round(s.y * v[1])])
        let ls = ps.map((p) => m.containerPointToLatLng(p))
        g.getSource('p').setData({ type: 'FeatureCollection', features: ls.map((l) => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: [((l.lng + 180) % 360 + 360) % 360 - 180, l.lat] } })) })
        await new Promise((resolve) => {
            g.once('idle', resolve)
            setTimeout(resolve, 8000)
        })
        await window.idle()
        let r = m.getContainer().getBoundingClientRect()
        return ls.map((l) => m.latLngToContainerPoint(l)).map((p) => [p.x + r.left, p.y + r.top])
    })
    let p = await x.shot()
    return Math.max(...pts.map(([cx, cy]) => {
        let c = blob(p, isRed, [(cx - 14) * dsf, (cy - 14) * dsf, (cx + 14) * dsf, (cy + 14) * dsf])
        return c.n ? Math.hypot(c.x / dsf - cx, c.y / dsf - cy) : Infinity
    }))
}


//動作中之對齊: 每幀繪製後(MessageChannel之工作內)量底圖與Leaflet標記對同一經緯度之位置差
//  標記於zoomend時取消其過場: Leaflet以計時器結束動畫, 其時標記之過場可能未走完而會繼續走, 偏移可達數十px, 為標記自身所致而非底圖錯位, 不取消即不能作為基準
//  startTrace後以trace(ms)取得逐幀[時刻, 偏移px, 視野邊緣未被底圖覆蓋之寬度px]
export let startTrace = (x) => x.page.evaluate(async () => {
    await window.idle()
    let L = window.L
    let g = window.gls()[0]._glMap
    let ps = [[23.5, 121.1], [24.3, 122.2], [22.8, 119.7]]
    let mks = ps.map((p) => L.marker(p, { icon: L.divIcon({ className: '', html: '<i></i>', iconSize: [0, 0], iconAnchor: [0, 0] }) }).addTo(window.map()))
    let transition = (v) => () => mks.forEach((m) => {
        m.getElement().style.transition = v
    })
    window.map().on('zoomend', transition('none')).on('zoomanim', transition(''))
    let last = null //底圖最近一次繪製時之投影
    let rec = () => {
        last = ps.map((p) => g.project([p[1], p[0]]))
    }
    g.on('render', rec)
    g.redraw()
    window.trace = (ms) => new Promise((resolve) => {
        let rs = []
        let t0 = performance.now()
        let ch = new MessageChannel()
        let next = () => requestAnimationFrame(() => ch.port2.postMessage(0))
        ch.port1.onmessage = () => {
            let r = g.getCanvas().getBoundingClientRect()
            let v = window.map().getContainer().getBoundingClientRect()
            let k = r.width / g.getCanvas().clientWidth
            let ds = mks.map((m, i) => {
                let e = m.getElement().getBoundingClientRect()
                return Math.hypot(r.left + last[i].x * k - e.left, r.top + last[i].y * k - e.top)
            })
            let t = performance.now() - t0
            rs.push([Math.round(t), Math.round(Math.max(...ds) * 100) / 100, Math.round(Math.max(r.left - v.left, r.top - v.top, v.right - r.right, v.bottom - r.bottom, 0))])
            if (t < ms) next()
            else resolve(rs)
        }
        next()
    })
})
