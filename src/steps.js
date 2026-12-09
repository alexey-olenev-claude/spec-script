// Шаги генерации — один список для specscript (render, gen, evolve) и verify (scripts/verify.sh: specscript steps).
// Каждый шаг — отдельный процесс node src/<шаг>; модель (out/model.ir.json) к этому времени уже собрана.
export const RENDER = ['render.js', 'render-model.js', 'render-tech.js', 'render-html.js'];   // читаемый вид
export const GEN = ['emit-go.js', 'emit-pg.js', 'emit-http.js', 'emit-events.js', 'emit-app.js', 'render-tech.js', 'render-html.js'];   // код и тех. документы
export const ALL = [...new Set([...RENDER.slice(0, 2), ...GEN])];   // всё (verify)
