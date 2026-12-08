// Шаги генерации — один список для specscript (render, gen, evolve) и verify (scripts/verify.sh: specscript steps).
// Каждый шаг — отдельный процесс node src/<шаг>; модель (out/model.ir.json) к этому времени уже собрана.
export const RENDER = ['render.ts', 'render-model.ts', 'render-tech.ts', 'render-html.ts'];   // читаемый вид
export const GEN = ['emit-go.ts', 'emit-pg.ts', 'emit-http.ts', 'emit-events.ts', 'emit-app.ts', 'render-tech.ts', 'render-html.ts'];   // код и тех. документы
export const ALL = [...new Set([...RENDER.slice(0, 2), ...GEN])];   // всё (verify)
