<template>
    <div>
        <template
            v-for="(item,kitem) in items"
        >
            <div
                style="display:flex; align-items:center; margin:3px 0px;"
                :key="kitem"
                @click="clickItem(kitem)"
            >
                <input
                    ref="refInputs"
                    style="margin:0px 5px 0px 0px; padding:0px; cursor:pointer;"
                    type="radio"
                    :value="item[keyTitle]"
                    :data-ind="kitem"
                    :checked="kitem===select"
                >
                <span style="cursor:pointer;"> {{item[keyTitle]}}</span>
            </div>
        </template>
    </div>
</template>

<script>
import each from 'lodash-es/each.js'
import findLastIndex from 'lodash-es/findLastIndex.js'


//單選清單, 以索引辨識各列(名稱可重複), 點選時送出select事件, 內容為該列之索引, 由使用端改變items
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
    },
    data: function() {
        return {
        }
    },
    computed: {

        select: function() {
            //console.log('computed select')

            let vo = this

            //多列為true時取最後一列, 其疊於最上層而為實際看到者
            return findLastIndex(vo.items, (v) => v[vo.keyValue] === true)
        },

    },
    methods: {

        clickItem: function(ind) {
            // console.log('methods clickItem', ind)

            let vo = this

            //emit
            vo.$emit('select', ind)

            //nextTick, 點在單選鈕上時瀏覽器已自行選取, 而結果與選取前相同者Vue不會更新該鈕, 故須自行同步
            vo.$nextTick(() => {
                each(vo.$refs.refInputs, (el) => {
                    el.checked = Number(el.dataset.ind) === vo.select
                })
            })

        },

    }
}
</script>

<style>
</style>
