<template>
    <div>
        <l-polygon
            :key="'l-contour-polygonSet:'+kpolygonSet"
            :lat-lngs="polygonSet.latLngs"
            v-bind="polygonSet.style"
            @mouseenter="polygonSet.mouseenter"
            @mouseleave="polygonSet.mouseleave"
            @click="(ev)=>{clickPolygon(ev,polygonSet,kpolygonSet)}"
            v-for="(polygonSet,kpolygonSet) in polygonSets"
        >

            <TooltipRegion>
                <template v-slot>
                    <slot name="tooltip"></slot>
                </template>
            </TooltipRegion>

            <PopupRegion>
                <template v-slot>
                    <slot name="popup"></slot>
                </template>
            </PopupRegion>

        </l-polygon>
    </div>
</template>

<script>
import map from 'lodash-es/map.js'
import isarr from 'wsemi/src/isarr.mjs'
import isestr from 'wsemi/src/isestr.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import oc from 'wsemi/src/color.mjs'
import { LPolygon } from 'vue2-leaflet'
import calcContours from 'w-gis/src/calcContours.mjs'
import PopupRegion from './PopupRegion.vue'
import TooltipRegion from './TooltipRegion.vue'
import { isNotBlank } from '../js/textOpts.mjs'


export default {
    components: {
        LPolygon,
        PopupRegion,
        TooltipRegion,
    },
    props: {
        points: {
            type: Array,
            default: () => [],
        },
        polygonsContainInner: {
            type: Array,
            default: () => [],
        },
        polygonsClipInner: {
            type: Array,
            default: () => [],
        },
        polygonClipOuter: {
            type: Array,
            default: () => [],
        },
        thresholds: {
            type: Array,
            default: () => [],
        },
        gradient: {
            type: Object,
            default: () => {
                return {
                    0: 'rgb(255, 255, 255)',
                    0.2: 'rgb(254, 178, 76)',
                    0.4: 'rgb(252, 78, 42)',
                    0.6: 'rgb(220, 58, 38)',
                    0.8: 'rgb(200, 40, 23)',
                    1: 'rgb(180, 30, 60)',
                }
            },
        },
        funGetColor: {
            type: Function,
            default: null,
        },
        lineWidth: {
            type: Number,
            default: 1,
        },
        lineWidthHover: {
            type: Number,
            default: 3,
        },
        lineColor: {
            type: String,
            default: '',
        },
        lineColorHover: {
            type: String,
            default: '',
        },
        fillOpacity: {
            type: Number,
            default: 0.2,
        },
        fillOpacityHover: {
            type: Number,
            default: 0.5,
        },
        changeStyleWhenHover: {
            type: Boolean,
            default: true,
        },
    },
    data: function() {
        return {
        }
    },
    computed: {

        funColor: function() {
            //console.log('computed funColor')

            let vo = this

            //fun
            let fun = oc.interp(vo.gradient)

            return fun
        },

        polygonSets: function() {
            //console.log('computed polygonSets')

            let vo = this

            //points
            let points = vo.points

            //calc, 無法計算者為null: 點數不足而無法建立三角網格者會拋錯, 其他無法計算者則回傳帶err之物件
            let calc = (opt) => {
                try {
                    let r = calcContours(points, opt)
                    return isarr(r) ? r : null
                }
                catch (err) {
                    return null
                }
            }

            //polygonSets, 無法計算者視為無色帶, 由使用端警告
            let polygonSets = calc({
                containInner: vo.polygonsContainInner,
                clipInner: vo.polygonsClipInner,
                clipOuter: vo.polygonClipOuter,
                thresholds: vo.thresholds,
            })
            // console.log('polygonSets',  cloneDeep(polygonSets))

            //fail, 無法計算之原因: 只給points亦算不出者為points, 否則為門檻值或裁切
            let fail = ''
            if (polygonSets === null) {
                fail = calc({}) === null ? 'points' : 'opt'
                polygonSets = []
            }

            //errColor, 使用端顏色函數所拋之第一個錯誤
            let errColor = null
            let onError = (err) => {
                errColor = errColor || err
            }

            //add style and event
            polygonSets = map(polygonSets, (polygonSet, k) => {
                // console.log(k, 'polygonSet', polygonSet)

                //color
                let color = vo.getColor(k, polygonSets.length - 1, polygonSet, onError)
                // console.log('color', color)

                //lineColor
                let lineColor = color
                if (isestr(vo.lineColor)) {
                    lineColor = vo.lineColor
                }

                //fillColor
                let fillColor = color

                //lineWidth
                let lineWidth = vo.lineWidth

                //fillOpacity
                let fillOpacity = vo.fillOpacity

                //style
                let style = {
                    color: lineColor,
                    weight: lineWidth,
                    fillColor,
                    fillOpacity,
                }

                //lineColorHover
                let lineColorHover = color
                if (isestr(vo.lineColorHover)) {
                    lineColorHover = vo.lineColorHover
                }

                //fillColorHover
                let fillColorHover = color

                //lineWidthHover
                let lineWidthHover = vo.lineWidthHover

                //fillOpacityHover
                let fillOpacityHover = vo.fillOpacityHover

                //styleHover
                let styleHover = {
                    color: lineColorHover,
                    weight: lineWidthHover,
                    fillColor: fillColorHover,
                    fillOpacity: fillOpacityHover,
                }

                return {
                    ...polygonSet,
                    color,
                    style, //需給予, 才能通過v-bind給予初始樣式
                    mouseenter: (ev) => {
                        // console.log('mouseenter', ev)
                        let layer = ev.target

                        //reset style
                        if (vo.changeStyleWhenHover) {
                            layer.setStyle(styleHover)
                        }

                        //triggerEvent
                        vo.triggerEvent('mouseenter', {
                            ev,
                            polygonSet,
                            kpolygonSet: k,
                        })

                    },
                    mouseleave: (ev) => {
                        // console.log('mouseleave', ev)
                        let layer = ev.target

                        //change style
                        if (vo.changeStyleWhenHover) {
                            layer.setStyle(style)
                        }

                        //triggerEvent
                        vo.triggerEvent('mouseleave', {
                            ev,
                            polygonSet,
                            kpolygonSet: k,
                        })

                    },
                }

            })
            // polygonSets = [polygonSets[0]]
            // polygonSets = [polygonSets[1]]
            // console.log('polygonSets for use', cloneDeep(polygonSets))

            //triggerEvent
            vo.triggerEvent('refresh', { polygonSets, fail, errColor })

            return polygonSets
        },

    },
    methods: {

        getColor: function (k, n, polygonSet, onError) {
            // console.log('methods getColor', k, n, polygonSet)

            let vo = this

            //default
            let _c = ''
            if (n > 0) {
                _c = vo.funColor(k / n)
            }
            else {
                _c = vo.funColor(1)
            }

            //c, 使用端之函數拋錯者取預設, 不可於繪製途中拋出而使整個元件停止繪製
            let c = ''
            if (isfun(vo.funGetColor)) {
                try {
                    c = vo.funGetColor({
                        defaultColor: _c,
                        k,
                        n,
                        polygonSet,
                        // thresholds: vo.thresholds,
                    })
                }
                catch (err) {
                    onError(err)
                }
            }
            if (!isNotBlank(c)) {
                c = _c
            }

            return c
        },

        clickPolygon: function(ev, polygonSet, kpolygonSet) {
            // console.log('methods clickPolygon', ev, polygonSet, kpolygonSet)

            let vo = this

            //triggerEvent
            vo.triggerEvent('click', {
                ev,
                polygonSet,
                kpolygonSet,
            })

        },

        triggerEvent: function(evname, data) {
            //console.log('methods triggerEvent', evname, data)

            let vo = this

            //nextTick
            vo.$nextTick(() => {

                //emit
                vo.$emit(evname, data)

            })

        },

    }
}
</script>

<style>
</style>
