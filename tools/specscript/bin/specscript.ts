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
const src = (f: string) => join(TOOLS, 'src', f);

function run(cmd: string, args: string[], quiet = false): void {
  const r = spawnSync(cmd, args, { stdio: quiet ? ['inherit', 'ignore', 'inherit'] : 'inherit', env: { ...process.env, SPEC_TOOLS: TOOLS } });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const node = (f: string, args: string[] = [], quiet = false) => run(process.execPath, [src(f), ...args], quiet);
const gen = (quiet = false) => ['emit-go.ts', 'emit-pg.ts', 'emit-http.ts', 'emit-events.ts', 'render-tech.ts', 'render-html.ts'].forEach(f => node(f, [], quiet));

const [cmd, ...args] = process.argv.slice(2);
switch (cmd) {
  case 'ir': node('tsp-to-ir.ts', args); break;
  case 'check': node('tsp-to-ir.ts'); node('check.ts', args); break;
  case 'render': node('tsp-to-ir.ts', [], true); node('render.ts'); node('render-model.ts'); node('render-tech.ts'); node('render-html.ts'); break;
  case 'gen': node('tsp-to-ir.ts'); gen(); break;
  // --write добавляет миграцию в папку миграций: при storage.migrations.embed встроенный список (go/pg/zz_migrations.go) — заново
  case 'evolve': node('tsp-to-ir.ts', [], true); gen(true); node('evolve.ts', args); if (args[0] === '--write' || args[0] === '--impl') node('emit-pg.ts', [], true); break;
  // разовые переходы проекта: отдельно от команд языка
  case 'migrate': {
    const MIGRATIONS: Record<string, string> = { ids: 'migrate-ids.ts' };
    if (!MIGRATIONS[args[0]]) { console.log(`specscript migrate <${Object.keys(MIGRATIONS).join('|')}> [--write] — разовые переходы проекта, см. README: «Переходы проекта»`); process.exit(args[0] ? 1 : 0); }
    node('tsp-to-ir.ts', [], true); node(MIGRATIONS[args[0]], args.slice(1));
    break;
  }
  case 'verify': run('bash', [join(TOOLS, 'scripts', 'verify.sh'), ...args]); break;
  case 'init': node('init.ts', args); break;
  case 'version': case '--version': {
    const p = JSON.parse(readFileSync(join(TOOLS, 'package.json'), 'utf8'));
    console.log(`${p.version}${p.specscript?.release ? '' : ' (рабочая копия)'}`);
    break;
  }
  default:
    console.log('specscript <ir|check|render|gen|evolve|verify|init|version> — каждый день; specscript migrate — разовые переходы — см. tools/specscript/README.md');
    process.exit(cmd ? 1 : 0);
}
