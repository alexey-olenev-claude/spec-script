// node исполняет TypeScript сам (без сборки), но импорт без расширения ('./zz_labels') не находит:
// пробуем то же имя с .ts. Только для скриптов (demo.ts); экраны собирает vite.
import { register } from 'node:module'

register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx) } catch (e) {
    if (spec.startsWith('.') && !/\\.[a-z]+$/.test(spec)) return next(spec + '.ts', ctx)
    throw e
  }
}`))
