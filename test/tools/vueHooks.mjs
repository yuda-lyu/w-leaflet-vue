//測試輔助: 使node可直接匯入.vue與.css, 供元件之單元測試直接載入src而不必建置; 回傳還原函數
//.vue以vue自帶之編譯器轉譯, 不處理<style>; .css視為空模組
import fs from 'fs'
import { createRequire, registerHooks } from 'module'
import { fileURLToPath } from 'url'


let { compileTemplate, parse, rewriteDefault } = createRequire(import.meta.url)('vue/compiler-sfc')


function toJs(source, filename) {
    let { script, template } = parse({ source, filename })
    let code = rewriteDefault(script.content, '__cmp')
    if (template) {
        let r = compileTemplate({ source: template.content, filename, isProduction: true })
        if (r.errors.length > 0) throw new Error(`${filename}: ${r.errors.join('; ')}`)
        code += `\n${r.code}\nObject.assign(__cmp, { render, staticRenderFns })`
    }
    return `${code}\nexport default __cmp\n`
}


export function hookVue() {
    let h = registerHooks({
        load: (url, ctx, next) => {
            if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true }
            if (url.endsWith('.vue')) return { format: 'module', source: toJs(fs.readFileSync(fileURLToPath(url), 'utf8'), fileURLToPath(url)), shortCircuit: true }
            return next(url, ctx)
        },
    })
    return () => h.deregister()
}
