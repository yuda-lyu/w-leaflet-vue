import each from 'lodash-es/each.js'
import isfun from 'wsemi/src/isfun.mjs'


//raise, 群組逐一處理其內各圖層; 沒有疊放次序可調者(圖標)與未顯示者不受影響
let raise = (layer) => {
    if (isfun(layer.eachLayer)) {
        layer.eachLayer(raise)
    }
    else if (isfun(layer.bringToFront)) {
        layer.bringToFront()
    }
}


/**
 * 依所給次序把各圖層內之圖形逐一移到最上, 完成後之疊放次序即為所給次序
 *
 * @param {Array} layers 輸入Leaflet圖層或圖層群組陣列, 由下而上; 影像與圖形分屬不同元素, 須分別給予
 */
let raisePaths = (layers) => {
    each(layers, raise)
}


export default raisePaths
