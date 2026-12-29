//測試輔助: 於node內以最小DOM替身掛載主元件, 直接載入src而不必建置, 供圖層之更新、次序與生命週期之單元測試
//畫面位置、字體、動畫與真滑鼠由e2e驗證
//w-gis見有window而以注入腳本載入turf, 替身不執行之, 故載入時印一列警告; 等值線不可於此測試
import { installDom } from './miniDom.mjs'
import { hookVue } from './vueHooks.mjs'


//回傳{ L, Vue, open, restore }; urlCmp為主元件之網址, 未給即本套件之src
export async function initUnitMap(urlCmp = new URL('../../src/components/WLeafletVue.vue', import.meta.url).href) {
    let errs = []
    let dom = installDom({ width: 900, height: 600, onFetch: (url) => errs.push(new Error(`fetch ${url}`)) })
    let unhook = hookVue()
    let L = await import('leaflet')
    let Vue = (await import('vue')).default
    Vue.config.productionTip = false
    Vue.config.devtools = false
    Vue.config.errorHandler = (err) => errs.push(err)
    Vue.config.warnHandler = (msg) => errs.push(new Error(msg))
    let W = (await import(urlCmp)).default

    let opened = new Set()

    //open, 掛載一張地圖; slots(h)回傳各插槽; more為父元件之其他選項, 其methods有getOpt者以其回傳值為opt(供每次重繪皆給新物件、凍結者等), 其餘給父元件資料內之opt
    let open = async (opt, slots = () => ({}), more = {}) => {
        let vm = new Vue({
            data: () => ({ show: true, ext: '', opt: { panelBaseMaps: { baseMaps: [] }, ...opt } }),
            ...more,
            render(h) {
                return h('div', this.show ? [h(W, { ref: 'm', props: { opt: this.getOpt ? this.getOpt() : this.opt }, scopedSlots: slots.call(this, h) })] : [])
            },
        }).$mount()
        dom.document.body.appendChild(vm.$el)
        let x = {
            vm,
            errs,
            get m() {
                return vm.$refs.m
            },
            get map() {
                return vm.$refs.m.getMapObject()
            },
            //flush, 立即執行已排定之重建(平時延後300毫秒)並等畫面更新; 各型各自更新畫面, 同實際之計時器
            flush: async () => {
                await Vue.nextTick()
                for (let f of vm.$refs.m ? Object.values(vm.$refs.m.runs) : []) {
                    f.flush()
                    await Vue.nextTick()
                }
                await Vue.nextTick()
                dom.frames()
            },
            set: async (f) => {
                f(vm.opt, vm)
                await x.flush()
            },
            //layers, 地圖上之圓點與圖標; at, 指定座標者
            layers: () => Object.values(x.map._layers).filter((l) => l instanceof L.CircleMarker || l instanceof L.Marker),
            at: (c) => x.layers().find((l) => l.getLatLng().lat === c[0] && l.getLatLng().lng === c[1]),
            //stack, 畫布由下而上之各圖形, 並核對雙向鏈結完整
            stack: () => {
                let r = x.map.getRenderer(new L.CircleMarker([0, 0]))
                let out = []
                let prev = null
                for (let o = r._drawFirst; o; o = o.next) {
                    if ((o.prev || null) !== prev || o.layer._order !== o) throw new Error('畫布之鏈結不完整')
                    out.push(o.layer)
                    prev = o
                }
                if ((r._drawLast || null) !== prev || out.length !== Object.keys(r._layers).length) throw new Error('畫布之鏈結不完整')
                return out
            },
            //fire, 依Leaflet分派滑鼠與鍵盤事件之途徑送出(點擊前先送preclick); dx與dy為滑鼠與該點之距離
            fire: (type, layer, { dx = 0, dy = 0, keyCode } = {}) => {
                let p = x.map.latLngToContainerPoint(layer.getLatLng())
                let el = layer._icon || x.map.getContainer()
                let ev = { type, target: el, keyCode, clientX: p.x + dx, clientY: p.y + dy, preventDefault: () => {}, stopPropagation: () => {} }
                x.map._fireDOMEvent(ev, type, layer._icon ? undefined : [layer])
            },
            //clickMap, 點地圖空白處
            clickMap: () => x.map._fireDOMEvent({ type: 'click', target: x.map.getContainer(), clientX: 1, clientY: 1, preventDefault: () => {}, stopPropagation: () => {} }, 'click'),
            //pops與tips, 開啟中之彈窗與提示之文字
            texts: (Cls) => Object.values(x.map._layers).filter((l) => l instanceof Cls).map((l) => l._contentNode.textContent),
            pops: () => x.texts(L.Popup),
            tips: () => x.texts(L.Tooltip),
            close: () => {
                if (!opened.delete(x)) return
                vm.$destroy()
                dom.document.body.removeChild(vm.$el)
            },
        }
        opened.add(x)
        await x.flush()
        return x
    }

    return {
        L,
        Vue,
        dom,
        errs,
        open,
        restore: () => {
            opened.forEach((x) => x.close()) //案例失敗而未關閉者
            unhook()
            dom.restore()
        },
    }
}
