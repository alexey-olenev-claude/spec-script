// Сборка пакета @specdev/specscript для установки в проект по версии: tools/specscript -> dist/.
//   node scripts/build.mjs
// Зачем сборка: Node не выполняет TypeScript из node_modules, а пакет по версии ставится именно туда
// (в разработке проект ссылается на рабочую копию через file: — там исходники .ts выполняются как есть).
// Что делает: .ts -> .js (только убирает типы, код тот же), ссылки на .ts -> .js; остальное копируется.
// В пакете: bin, src, tsp, templates, scripts (verify, pg, kafka), runtime (общий Go-код), README.

import { stripTypeScriptTypes } from 'node:module';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, chmodSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

process.removeAllListeners('warning');   // stripTypeScriptTypes — экспериментальный: предупреждение не нужно
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
// откуда проект ставит пакет: тег npm-v<версия> — дерево этого каталога (scripts/release.sh)
const REPO = 'github:alexey-olenev-claude/spec-script';

// строка целиком — имя файла .ts (импорт './ir.ts', запуск 'emit-go.ts'): в пакете это .js.
// Текст внутри длинных строк (комментарии в сгенерированном коде) не трогается — результат генерации тот же.
const toJs = code => code.replace(/(['"`])((?:\.{1,2}\/)?[\w./-]+)\.ts\1/g, '$1$2.js$1');

rmSync(DIST, { recursive: true, force: true });
for (const dir of ['bin', 'src']) {
  mkdirSync(join(DIST, dir), { recursive: true });
  for (const f of readdirSync(join(ROOT, dir))) {
    if (!f.endsWith('.ts') || f.endsWith('.test.ts')) continue;
    const out = join(DIST, dir, f.replace(/\.ts$/, '.js'));
    writeFileSync(out, toJs(stripTypeScriptTypes(readFileSync(join(ROOT, dir, f), 'utf8'))));
    if (dir === 'bin') chmodSync(out, 0o755);
  }
}
for (const dir of ['tsp', 'templates', 'runtime']) cpSync(join(ROOT, dir), join(DIST, dir), { recursive: true });
writeFileSync(join(DIST, 'tsp', 'specscript.js'), toJs(readFileSync(join(ROOT, 'tsp', 'specscript.js'), 'utf8')));
mkdirSync(join(DIST, 'scripts'));
for (const f of ['verify.sh', 'pg.sh', 'kafka.sh']) {
  writeFileSync(join(DIST, 'scripts', f), readFileSync(join(ROOT, 'scripts', f), 'utf8').replace(/\b([\w-]+)\.ts\b/g, '$1.js'));
  chmodSync(join(DIST, 'scripts', f), 0o755);
}
cpSync(join(ROOT, 'README.md'), join(DIST, 'README.md'));

const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
delete pkg.scripts;
pkg.bin = { specscript: 'bin/specscript.js' };
// признак собранного пакета: по нему specscript init пишет в новый проект эту же версию
pkg.specscript = { release: `${REPO}#npm-v${pkg.version}` };
writeFileSync(join(DIST, 'package.json'), JSON.stringify(pkg, null, 2) + '\n');

const left = readdirSync(join(DIST, 'src')).filter(f => /from '[^']*\.ts'/.test(readFileSync(join(DIST, 'src', f), 'utf8')));
if (left.length) { console.error(`✖ в сборке остались импорты .ts: ${left.join(', ')}`); process.exit(1); }
console.log(`Собрано: dist/ — @specdev/specscript ${pkg.version}`);
