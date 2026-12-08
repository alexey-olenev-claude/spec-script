#!/usr/bin/env node
// spec — инструменты SpecScript для проекта. Запускается из корня проекта (там profile.yaml).
//   specscript ir        модель -> IR (out/model.ir.json)
//   specscript check     IR + проверка сценариев, матрица состояние × команда
//   specscript render    читаемый вид: out/README.md (содержание), model.md, scenarios.md, schema.md, api.md
//   specscript gen       генерация Go (domain, tests, pg, api, kafka)
//   specscript evolve    разница схемы и API с последней миграцией; specscript evolve --write <имя>
//   specscript migrate <переход> [--write]   разовые переходы проекта (не каждодневные команды): без --write — отчёт
//       ids — на числовые ключи: переписать id в сценариях и образцах
//   specscript verify    всё целиком: модель, сценарии, генерация, go test, Postgres, Kafka, детерминизм
//   specscript init <каталог> <имя> <go-модуль>   новый проект
//   specscript version   версия инструментов

import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const TOOLS = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = (f        ) => join(TOOLS, 'src', f);

function run(cmd        , args          , quiet = false)       {
  const r = spawnSync(cmd, args, { stdio: quiet ? ['inherit', 'ignore', 'inherit'] : 'inherit', env: { ...process.env, SPEC_TOOLS: TOOLS } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const node = (f        , args           = [], quiet = false) => run(process.execPath, [src(f), ...args], quiet);
const gen = (quiet = false) => ['emit-go.js', 'emit-pg.js', 'emit-http.js', 'emit-events.js', 'render-tech.js', 'render-html.js'].forEach(f => node(f, [], quiet));

const [cmd, ...args] = process.argv.slice(2);
switch (cmd) {
  case 'ir': node('tsp-to-ir.js', args); break;
  case 'check': node('tsp-to-ir.js'); node('check.js', args); break;
  case 'render': node('tsp-to-ir.js', [], true); node('render.js'); node('render-model.js'); node('render-tech.js'); node('render-html.js'); break;
  case 'gen': node('tsp-to-ir.js'); gen(); break;
  // --write добавляет миграцию в папку миграций: при storage.migrations.embed встроенный список (go/pg/zz_migrations.go) — заново
  case 'evolve': node('tsp-to-ir.js', [], true); gen(true); node('evolve.js', args); if (args[0] === '--write' || args[0] === '--impl') node('emit-pg.js', [], true); break;
  // разовые переходы проекта: отдельно от команд языка
  case 'migrate': {
    const MIGRATIONS                         = { ids: 'migrate-ids.js' };
    if (!MIGRATIONS[args[0]]) { console.log(`specscript migrate <${Object.keys(MIGRATIONS).join('|')}> [--write] — разовые переходы проекта, см. README: «Переходы проекта»`); process.exit(args[0] ? 1 : 0); }
    node('tsp-to-ir.js', [], true); node(MIGRATIONS[args[0]], args.slice(1));
    break;
  }
  case 'verify': run('bash', [join(TOOLS, 'scripts', 'verify.sh'), ...args]); break;
  case 'init': node('init.js', args); break;
  case 'version': case '--version': {
    const p = JSON.parse(readFileSync(join(TOOLS, 'package.json'), 'utf8'));
    console.log(`${p.version}${p.specscript?.release ? '' : ' (рабочая копия)'}`);
    break;
  }
  default:
    console.log('specscript <ir|check|render|gen|evolve|verify|init|version> — каждый день; specscript migrate — разовые переходы — см. tools/specscript/README.md');
    process.exit(cmd ? 1 : 0);
}
