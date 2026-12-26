//測試輔助: 以「副本並指定cwd」執行toolg腳本, 使測試驗到當前src之產物而不讀寫./dist; 建置選項只在toolg腳本內, 測試不另寫
//副本夾內不放node_modules連結: 腳本之匯入由node往上層解析到套件根之node_modules
import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'


//複製套件根之檔案或資料夾到副本夾, 保持相對位置
export function copyToCopy(root, dirCopy, list) {
    for (let rel of list) {
        let to = path.join(dirCopy, rel)
        fs.mkdirSync(path.dirname(to), { recursive: true })
        fs.cpSync(path.join(root, rel), to, { recursive: true })
    }
}


//自當前src建置umd, 回傳其路徑; dirCopy為本測試專用之副本夾, 由呼叫端刪除
export async function buildUmd(root, dirCopy) {
    fs.rmSync(dirCopy, { recursive: true, force: true })
    copyToCopy(root, dirCopy, ['src', 'toolg/gDistRollupComps.mjs', 'package.json'])
    let r = await runNodeInCopy(dirCopy, ['toolg/gDistRollupComps.mjs'])
    let fp = path.join(dirCopy, 'dist', 'w-leaflet-vue.umd.js')
    if (r.code !== 0 || !fs.existsSync(fp)) {
        throw new Error(`建置失敗(${r.code}): ${r.output.slice(-1500)}`)
    }
    return fp
}


//於副本夾執行node腳本, 回傳{ code, output }; 逾時即終止而code為null
export function runNodeInCopy(dirCopy, args, timeoutMs = 280000) {
    return new Promise((resolve, reject) => {
        let p = spawn(process.execPath, args, { cwd: dirCopy, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
        let output = ''
        let add = (b) => {
            output += b.toString()
        }
        p.stdout.on('data', add)
        p.stderr.on('data', add)
        let timer = setTimeout(() => {
            output += `\n[toolgCopy] 逾時 ${timeoutMs}ms, 終止`
            p.kill()
        }, timeoutMs)
        p.on('error', (err) => {
            clearTimeout(timer)
            reject(err)
        })
        p.on('close', (code) => {
            clearTimeout(timer)
            resolve({ code, output })
        })
    })
}
