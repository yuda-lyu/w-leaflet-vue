import each from 'lodash-es/each.js'


//使Leaflet之各步驟不因使用端之事件處理函數拋錯而停在半途(內部用, 不用JSDoc以免被併入對外文件)
//Leaflet(1.9)於加入、移除、開關彈窗、移動地圖之途中同步發出事件而不捕捉: 處理函數拋錯者, 其後之步驟不再執行,
//例如已關閉之彈窗仍記於地圖而不能再開啟, 其餘之圖層不再加入或移除


//guard執行期間所收集之錯誤, 未執行時為null; 各步驟皆為同步, 故各地圖共用
let errs = null


//safeFire, 包裝Leaflet之fire: 於guard執行期間, 處理函數拋出之錯誤只收集而不拋出, 其餘時候行為不變
function safeFire(fire) {
    return function(...args) {
        if (errs === null) {
            return fire.apply(this, args)
        }
        try {
            return fire.apply(this, args)
        }
        catch (err) {
            errs.push(err)
            return this
        }
    }
}


//guard, 依序執行各步驟, 全部執行後才拋出第一個錯誤
//於處理函數內再呼叫者(如更新途中開啟他點之彈窗)不拋出, 併由最外層拋出
//map: 地圖, 其fire只於執行期間換成safeFire; 圖層與彈窗之fire須於其類別先以safeFire包裝
function guard(map, steps) {
    let outer = errs
    let own = outer || []
    let fire = map.fire
    errs = own
    map.fire = safeFire(fire)
    each(steps, (step) => {
        try {
            step()
        }
        catch (err) {
            //處理函數已移除地圖者, Leaflet其後之步驟因窗格已不存在而拋錯, 不需理會
            if (map._mapPane) {
                own.push(err)
            }
        }
    })
    map.fire = fire
    errs = outer
    if (outer === null && own.length > 0) {
        throw own[0]
    }
}


export { safeFire }
export default guard
