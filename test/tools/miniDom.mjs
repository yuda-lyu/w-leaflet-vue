//測試輔助: 於node內供Leaflet與Vue使用之最小DOM替身, 只含兩者用到之部分
//  少於真瀏覽器者: 不排版(元素尺寸一律由案例指定)、不解析innerHTML、畫布只記錄所畫之圓而不判定像素; 位置與外觀由e2e驗證
//installDom須先於匯入leaflet與vue, 故兩者以動態import取得; 結束時呼叫所回傳之函數還原全域, 平行模式下同一行程會接著跑其他測試檔


class Node {

    constructor(type) {
        this.nodeType = type
        this.childNodes = []
        this.parentNode = null
    }

    get firstChild() {
        return this.childNodes[0] || null
    }

    get nextSibling() {
        let r = this.parentNode ? this.parentNode.childNodes : []
        return r[r.indexOf(this) + 1] || null
    }

    hasChildNodes() {
        return this.childNodes.length > 0
    }

    insertBefore(node, ref) {
        if (node.parentNode) node.parentNode.removeChild(node)
        let i = ref ? this.childNodes.indexOf(ref) : this.childNodes.length
        this.childNodes.splice(i, 0, node)
        node.parentNode = this
        return node
    }

    appendChild(node) {
        return this.insertBefore(node, null)
    }

    removeChild(node) {
        let i = this.childNodes.indexOf(node)
        if (i < 0) throw new Error('removeChild: 不是子節點')
        this.childNodes.splice(i, 1)
        node.parentNode = null
        return node
    }

    contains(node) {
        for (let p = node; p; p = p.parentNode) if (p === this) return true
        return false
    }

    get textContent() {
        return this.nodeType === 1 ? this.childNodes.map((v) => (v.nodeType === 8 ? '' : v.textContent)).join('') : this.data
    }

    set textContent(s) {
        if (this.nodeType !== 1) this.data = String(s)
        else {
            this.childNodes.forEach((v) => {
                v.parentNode = null
            })
            this.childNodes = []
            if (s !== '') this.appendChild(text(s))
        }
    }

}


//各元素之可視尺寸, 由installDom給予
let size = { width: 0, height: 0 }


class Element extends Node {

    constructor(tag) {
        super(1)
        this.tagName = tag.toUpperCase()
        this.className = ''
        this.style = {}
        this.attrs = {}
        this.fs = {}
        this.offsetWidth = 0
        this.offsetHeight = 0
        this.clientWidth = size.width
        this.clientHeight = size.height
        this.clientLeft = 0
        this.clientTop = 0
    }

    //不解析: 不含標籤者即為文字, 含標籤者只清除原有之子節點並保留字串
    get innerHTML() {
        return this.html || ''
    }

    set innerHTML(s) {
        this.textContent = String(s).includes('<') ? '' : s
        this.html = s
    }

    setAttribute(k, v) {
        this.attrs[k] = String(v)
        if (k === 'class') this.className = String(v)
        if (k === 'id') this.id = String(v)
    }

    getAttribute(k) {
        return k in this.attrs ? this.attrs[k] : null
    }

    removeAttribute(k) {
        delete this.attrs[k]
    }

    hasAttribute(k) {
        return k in this.attrs
    }

    //只支援以標籤與類名組成之單一選擇器, 如img.leaflet-marker-icon
    querySelectorAll(sel) {
        let [tag, ...cls] = sel.split('.')
        return this.childNodes.filter((v) => v.nodeType === 1).flatMap((v) => {
            let names = v.className.split(' ')
            let b = (tag === '' || v.tagName === tag.toUpperCase()) && cls.every((s) => names.includes(s))
            return [...(b ? [v] : []), ...v.querySelectorAll(sel)]
        })
    }

    querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null
    }

    getElementsByTagName(tag) {
        return this.querySelectorAll(tag)
    }

    getBoundingClientRect() {
        return { left: 0, top: 0, width: this.offsetWidth, height: this.offsetHeight }
    }

    addEventListener(k, f) {
        this.fs[k] = [...(this.fs[k] || []), f]
    }

    removeEventListener(k, f) {
        this.fs[k] = (this.fs[k] || []).filter((v) => v !== f)
    }

    //send, 只送給本元素之監聽者, 不冒泡
    send(k, ev = {}) {
        (this.fs[k] || []).forEach((f) => f({ type: k, target: this, preventDefault: () => {}, stopPropagation: () => {}, ...ev }))
    }

    getContext() {
        this.ctx = this.ctx || genCtx()
        return this.ctx
    }

}


function text(s) {
    let r = new Node(3)
    r.data = String(s)
    return r
}


//畫布: arcs為畫出之圓[x, y, 半徑, 填色, 線色, 線寬], 於fill或stroke時以當下之樣式記錄
function genCtx() {
    let now = []
    let ctx = {
        arcs: [],
        beginPath: () => {
            now = [] //折線與多邊形不記錄
        },
        arc: (x, y, r) => {
            now = [x, y, r]
            ctx.arcs.push(now)
        },
        fill: () => {
            now[3] = ctx.fillStyle
        },
        stroke: () => {
            now[4] = ctx.strokeStyle
            now[5] = ctx.lineWidth
        },
    }
    for (let k of ['closePath', 'moveTo', 'lineTo', 'save', 'restore', 'translate', 'scale', 'setTransform', 'clearRect', 'rect', 'clip', 'setLineDash', 'drawImage']) ctx[k] = () => {}
    return ctx
}


//已要求之重繪, 同一行程之各測試檔共用: Leaflet只匯入一次, 其所用之requestAnimationFrame為首次安裝者
let fs = new Map()
let id = 0


//回傳{ document, frames, restore }: frames()執行已要求之重繪, restore()還原全域; 測試不得連網, 有下載要求即呼叫onFetch而不送出
export function installDom({ width = 0, height = 0, onFetch = () => {} } = {}) {
    size = { width, height }
    let olds = {}
    let set = (k, v) => {
        olds[k] = Object.getOwnPropertyDescriptor(globalThis, k)
        Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true })
    }
    fs.clear()
    let win = new Element('window')
    let document = new Element('document')
    Object.assign(document, {
        createElement: (s) => new Element(s),
        createElementNS: (ns, s) => new Element(s),
        createTextNode: text,
        createComment: (s) => Object.assign(new Node(8), { data: s }),
        createEvent: () => ({ timeStamp: 0 }),
        documentElement: new Element('html'),
        head: new Element('head'),
        body: new Element('body'),
    })
    document.appendChild(document.documentElement)
    document.documentElement.appendChild(document.head)
    document.documentElement.appendChild(document.body)
    //Leaflet以樣式鍵之有無判定瀏覽器能力
    Object.assign(document.documentElement.style, { transform: '', transition: '', userSelect: '' })
    set('window', globalThis)
    set('document', document)
    set('navigator', { userAgent: 'miniDom', platform: 'miniDom' })
    set('devicePixelRatio', 1)
    set('getComputedStyle', (el) => el.style)
    set('fetch', (url) => {
        onFetch(String(url))
        return Promise.reject(new Error('no network'))
    })
    set('addEventListener', (k, f) => win.addEventListener(k, f))
    set('removeEventListener', (k, f) => win.removeEventListener(k, f))
    set('ResizeObserver', class {

        observe() {}

        disconnect() {}

    })
    set('requestAnimationFrame', (f) => {
        id++
        fs.set(id, f)
        return id
    })
    set('cancelAnimationFrame', (i) => fs.delete(i))
    return {
        document,
        frames: () => {
            let r = [...fs.values()]
            fs.clear()
            r.forEach((f) => f(0))
        },
        restore: () => {
            for (let [k, d] of Object.entries(olds)) {
                if (d) Object.defineProperty(globalThis, k, d)
                else delete globalThis[k]
            }
        },
    }
}
