<template>
    <div>

        <!-- optionsStyle須給固定之函數: 每次重繪皆給新函數時, vue2-leaflet會重新套用樣式, 滑鼠移動即重繪而使滑入樣式閃爍 -->
        <l-geo-json
            :geojson="geojson"
            ref="refGeojson"
            :optionsStyle="getStyle"
            @mouseover="(ev)=>{funMouseEnter(ev)}"
            @mouseout="(ev)=>{funMouseLeave(ev)}"
            @click="(ev)=>{funClick(ev);$emit('click',ev)}"
        ></l-geo-json>

        <l-layer-group ref="refTooltip">
            <TooltipRegion>
                <template v-slot>
                    <slot name="tooltip"></slot>
                </template>
            </TooltipRegion>
        </l-layer-group>

        <l-layer-group ref="refPopup">
            <PopupRegion>
                <template v-slot>
                    <slot name="popup"></slot>
                </template>
            </PopupRegion>
        </l-layer-group>

    </div>
</template>

<script>
import { LGeoJson, LLayerGroup } from 'vue2-leaflet'
import PopupRegion from './PopupRegion.vue'
import TooltipRegion from './TooltipRegion.vue'


export default {
    components: {
        LGeoJson,
        LLayerGroup,
        PopupRegion,
        TooltipRegion,
    },
    props: {
        geojson: {
            type: Object,
            default: () => ({}),
        },
        wrapStyle: {
            type: Object,
            default: () => ({}),
        },
        wrapStyleHover: {
            type: Object,
            default: () => ({}),
        },
    },
    data: function() {
        return {

            mouseIn: false,
            latLngPopup: [],

        }
    },
    watch: {

        geojson: function() {
            //圖形將重建, 滑鼠移入須重新偵測
            this.mouseIn = false
        },

        wrapStyle: function() {
            this.changeStyle()
        },

        wrapStyleHover: function() {
            this.changeStyle()
        },

        mouseIn: function() {
            this.changeStyle()
        },

    },
    methods: {

        getStyle: function() {
            //console.log('methods getStyle')

            let vo = this

            return vo.mouseIn ? vo.wrapStyleHover : vo.wrapStyle
        },

        changeStyle: function() {
            //console.log('methods changeStyle')

            let vo = this

            vo.$refs.refGeojson.mapObject.setStyle(vo.getStyle)

        },

        funClick: function(ev) {
            // console.log('methods funClick', ev)

            let vo = this

            //latLng
            let ll = ev.latlng
            let latLng = [ll.lat, ll.lng]
            // console.log('latLng', latLng)

            //openPopup
            try {
                vo.$refs.refPopup.mapObject.openPopup(latLng)
            }
            catch (err) {
                // console.log(err)
            }

        },

        funMouseEnter: function(ev) {
            // console.log('methods funMouseEnter', ev)

            let vo = this

            vo.mouseIn = true

            //openTooltip
            try {
                vo.$refs.refTooltip.mapObject.openTooltip(ev.latlng)
            }
            catch (err) {
                console.log(err)
            }

        },

        funMouseLeave: function(ev) {
            // console.log('methods funMouseLeave', ev)

            let vo = this

            vo.mouseIn = false

            //closeTooltip
            try {
                vo.$refs.refTooltip.mapObject.closeTooltip()
            }
            catch (err) {
                console.log(err)
            }

        },

    },
}
</script>
