<script>
import some from 'lodash-es/some.js'
import trim from 'lodash-es/trim.js'
import { findRealParent } from 'vue2-leaflet'
import createPointLayers from '../js/pointLayers.mjs'


//hasNode, 插槽之各節點是否有可顯示者: 註解(條件為假之分支)與空白文字不算, 非同步元件載入前之佔位註解算
let hasNode = (nodes) => some(nodes, (node) => {
    if (node.isComment) {
        return Boolean(node.asyncFactory)
    }
    return Boolean(node.tag) || trim(node.text) !== ''
})


//一個點集合一個元件, 各點之圖層見pointLayers
//插槽tooltip與popup為提示與彈窗之內容, 參數為point與pointSet
export default {
    props: {
        pointSet: {
            type: Object,
            required: true,
        },
    },
    beforeCreate: function() {
        //不需響應之內部狀態, 於此建立而不放data

        let vo = this

        vo.layers = null //各點之圖層, 其bringToFront與openPopupById供主元件呼叫
    },
    mounted: function() {
        // console.log('mounted')

        let vo = this

        vo.layers = createPointLayers({
            map: findRealParent(vo.$parent).mapObject,
            onClick: (ev, kpoint) => {
                vo.$emit('click', ev, vo.pointSet.points[kpoint], kpoint)
            },
            createContent: vo.createContent,
        })
        vo.updateLayers()

    },
    updated: function() {
        //父層更換插槽時, 開啟中之內容須重新產生

        let vo = this

        vo.layers.refresh()

    },
    beforeDestroy: function() {
        // console.log('beforeDestroy')

        let vo = this

        vo.layers.clear()

    },
    watch: {

        //同一輪內兩者皆變時, 先執行者即一併處理
        'pointSet.points': 'updateLayers',
        'pointSet.visible': 'updateLayers',

    },
    methods: {

        updateLayers: function() {
            // console.log('methods updateLayers')

            let vo = this

            vo.layers.update(vo.pointSet.points, vo.pointSet.visible)

        },

        createContent: function(kind, kpoint, onChange) {
            // console.log('methods createContent', kind, kpoint)

            let vo = this

            //check
            if (!vo.$scopedSlots[kind]) {
                return null
            }

            //vm, 以本元件為父層, 插槽內之元件可取得provide與全域方法; 建構函數取自本元件, 使用端之Vue只有一份
            //點之資料平時不轉為響應式, 開啟者才轉, 處理函數內改變該點時內容隨之更新
            let Vue = vo.$options._base
            //empty, 插槽拋錯而未曾產生內容者亦為沒有內容; 曾產生者, Vue保留前次之畫面
            let empty = true
            let vm = new Vue({
                name: 'LwPointContent',
                parent: vo,
                updated: () => {
                    onChange(empty)
                },
                render: (h) => {
                    let point = vo.pointSet.points[kpoint]
                    let slot = vo.$scopedSlots[kind]
                    let nodes = point && slot ? slot({ point: Vue.observable(point), pointSet: vo.pointSet }) : null
                    empty = !hasNode(nodes)
                    return h('div', nodes)
                },
            }).$mount()

            //check
            if (empty) {
                vm.$destroy()
                return null
            }

            return {
                el: vm.$el,
                refresh: () => vm.$forceUpdate(),
                destroy: () => vm.$destroy(),
            }
        },

    },
    render: function(h) {
        return h()
    },
}
</script>
