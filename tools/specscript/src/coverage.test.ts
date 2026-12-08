// node --test src/coverage.test.ts
// Каждый декоратор языка (tsp/specscript.tsp) встречается в примере examples/vetclinic или в проверочном tools/lab:
// новая конструкция без примера и без проверки в verify — не готова.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const T = join(import.meta.dirname, '..');
const tspOf = (dir: string) => readdirSync(dir).filter(f => f.endsWith('.tsp')).map(f => readFileSync(join(dir, f), 'utf8')).join('\n');
const decorators = [...readFileSync(join(T, 'tsp/specscript.tsp'), 'utf8').matchAll(/^extern dec (\w+)\(/gm)].map(m => m[1]);
const uses = (src: string, d: string) => new RegExp(`@${d}\\b`).test(src);

const vet = join(T, '../../examples/vetclinic/tsp'), lab = join(T, '../lab/tsp');

test('каждый декоратор — в examples/vetclinic или tools/lab', { skip: !existsSync(vet) || !existsSync(lab) }, () => {
  const src = tspOf(vet) + '\n' + tspOf(lab);
  assert.deepEqual(decorators.filter(d => !uses(src, d)), []);
});

// Функции и методы CEL, которые переводит Go (cel-go.ts): каждая — хотя бы в одном выражении примера или lab.
test('каждая функция и метод CEL — в examples/vetclinic или tools/lab', { skip: !existsSync(vet) || !existsSync(lab) }, () => {
  const go = readFileSync(join(T, 'src/cel-go.ts'), 'utf8');
  const fns = [...new Set([...go.matchAll(/name === '(\w+)'/g)].map(m => m[1]))];
  const methods = Object.keys(Object.fromEntries([...go.slice(go.indexOf('const STRING_METHODS'), go.indexOf('};', go.indexOf('const STRING_METHODS')))
    .matchAll(/^\s+(\w+):/gm)].map(m => [m[1], 1])));
  const src = tspOf(vet) + '\n' + tspOf(lab);
  const missing = [...fns.filter(f => !new RegExp(`(?<![\\w])${f}\\(`).test(src)), ...methods.filter(m => !new RegExp(`\\.${m}\\(`).test(src)).map(m => `.${m}()`)];
  assert.deepEqual(missing, []);
});
