import isestr from 'wsemi/src/isestr.mjs'


//顏色與網址等文字設定之讀取(內部用, 不用JSDoc以免被併入對外文件)
//空白依String.prototype.trim: 半形與全形空白、不換行空白、定位、換行、BOM; 不含零寬空白


//是否為空白以外之文字; 顏色只以此判定, 不檢查是否為有效之顏色
function isNotBlank(v) {
    return isestr(v) && v.trim() !== ''
}


//由讀取器取得網址並去除頭尾空白, 未給、不是字串或只有空白者取預設
function readUrl(rd, key, def) {
    let v = rd(key, null, isNotBlank)
    return v === null ? def : v.trim()
}


export { isNotBlank, readUrl }
