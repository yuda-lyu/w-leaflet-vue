<template>
    <div>
        <template
            v-for="(item,kitem) in items"
        >
            <div
                style="display:flex; margin:3px 0px; cursor:pointer;"
                :key="kitem"
                @click="clickItem(item)"
            >
                <input
                    ref="refInputs"
                    style="margin:0px 5px 0px 0px; padding:0px; height:20px;"
                    type="checkbox"
                    :value="item[keyTitle]"
                    :data-ind="kitem"
                    :checked="item[keyValue]===true"
                >
                <div>
                    <div style="">{{item[keyTitle]}}</div>
                    <div style="font-size:0.6rem; opacity:0.6;" v-if="item[keyMsg]!==''">{{item[keyMsg]}}</div>
                </div>
            </div>
        </template>
    </div>
</template>

<script>
import each from 'lodash-es/each.js'


//多選清單, 名稱可重複, 點選時送出toggle事件, 內容為點選時所見之該筆item(排序可能於同一輪內改變, 故不送序號), 由使用端改變items
export default {
    components: {
    },
    props: {
        items: {
            type: Array,
            default: () => [],
        },
        keyValue: {
            type: String,
            default: 'value',
        },
        keyTitle: {
            type: String,
            default: 'title',
        },
        keyMsg: {
            type: String,
            default: 'msg',
        },
    },
    data: function() {
        return {
        }
    },
    methods: {

        clickItem: function(item) {
            // console.log('methods clickItem', item)

            let vo = this

            //emit
            vo.$emit('toggle', item)

            //nextTick, 點在勾選框上時瀏覽器已自行切換, 而結果與切換前相同者Vue不會更新該框, 故須自行同步
            vo.$nextTick(() => {
                each(vo.$refs.refInputs, (el) => {
                    el.checked = vo.items[el.dataset.ind][vo.keyValue] === true
                })
            })

        },

    }
}
</script>

<style>
</style>
