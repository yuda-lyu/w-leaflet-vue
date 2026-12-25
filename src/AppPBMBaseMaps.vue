<template>
    <div>

        <div class="bkh">
            <div style="font-size:1.5rem;">panelBaseMaps.baseMaps</div>
            <a href="//yuda-lyu.github.io/w-leaflet-vue/examples/ex-AppPBMBaseMaps.html" target="_blank" class="item-link">example</a>
            <a href="//github.com/yuda-lyu/w-leaflet-vue/blob/master/docs/examples/ex-AppPBMBaseMaps.html" target="_blank" class="item-link">code</a>
        </div>

        <div class="bkp">

            <div style="display:flex; padding-bottom:40px; overflow-x:auto;">

                <div style="position:relative;">
                    <WLeafletVue
                        style="width:800px; height:500px;"
                        :opt="opt"
                    ></WLeafletVue>
                </div>

                <div style="width:600px; min-width:600px; padding:0px 20px;">

                    <div style="border:1px solid #ddd;">
                        <div style="padding-left:5px; overflow-y:auto; height:500px;">
                            <div id="optjson" style="font-size:10pt;"></div>
                        </div>
                    </div>

                </div>

            </div>

        </div>

    </div>
</template>

<script>
import WLeafletVue from './components/WLeafletVue.vue'
import jv from 'w-jsonview-tree'

export default {
    components: {
        WLeafletVue,
    },
    data: function() {
        return {
            'opt': {
                panelBaseMaps: {
                    baseMaps: [
                        {
                            name: 'OpenStreetMap',
                            url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
                            colorShade: 'light',
                            visible: true,
                            maxzoom: 19,
                            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a> contributors',
                        },
                        {
                            name: 'OpenTopoMap',
                            url: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
                            colorShade: 'light',
                            visible: false,
                            maxzoom: 17,
                            attribution: 'Kartendaten: &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>-Mitwirkende, SRTM | Kartendarstellung: &copy; <a href="https://opentopomap.org" target="_blank">OpenTopoMap</a> (<a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank">CC-BY-SA</a>)',
                        },
                        {
                            name: 'OpenFreeMap(Liberty)', // vector base map: url of a MapLibre style, attribution is provided by the service
                            type: 'style',
                            url: 'https://tiles.openfreemap.org/styles/liberty',
                            colorShade: 'light',
                            visible: false,
                        },
                        // Services that require an access token are not built in. Apply for your own token and give the url here:
                        // {
                        //     name: 'My satellite',
                        //     url: 'https://api.example.com/satellite/{z}/{x}/{y}.png?access_token=YOUR_TOKEN',
                        //     colorShade: 'dark',
                        //     visible: false,
                        //     maxzoom: 22,
                        //     attribution: '&copy; <a href="https://www.example.com/terms" target="_blank">Provider</a>',
                        // },
                    ],
                },
            },
            'action': [
            ],
        }
    },
    mounted: function() {
        let vo = this
        vo.showOptJson()
    },
    watch: {
        opt: {
            handler: function() {
                let vo = this
                vo.showOptJson()
            },
            deep: true,
        },
    },
    methods: {
        showOptJson: function() {
            let vo = this
            jv(vo.opt, document.querySelector('#optjson'), { expanded: true })
        },
    },
}
</script>

<style>
</style>
