// specscript init <каталог> <имя> <go-модуль> — новый проект на инструментах SpecScript.
// Создаёт пустую модель, профиль, Go-модуль с подключённым runtime и package.json; затем npm install.
// Модель и сценарии наполняются дальше по скиллу specscript:new.

import { existsSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const [dir, name, module] = process.argv.slice(2);
if (!dir || !name || !module || !/^[a-z][a-z0-9-]*$/.test(name)) {
  console.log('specscript init <каталог> <имя> <go-модуль>\n  имя — латиница, цифры, -: billing, room-booking\n  go-модуль — например specdev/room-booking');
  process.exit(1);
}
const root = resolve(dir);

const TOOLS = resolve(fileURLToPath(new URL('..', import.meta.url)));
const rel = (to        , from        ) => relative(from, to) || '.';
// собранный пакет (установлен по версии: scripts/build.mjs пишет package.json: specscript.release) — проект получает ту же версию,
// общий Go-код — из установленного пакета; рабочая копия инструментов — проект ссылается на неё (file:, для разработки инструментов)
const RELEASE                     = JSON.parse(readFileSync(join(TOOLS, 'package.json'), 'utf8')).specscript?.release;
const ns = name.split('-').map(w => w[0].toUpperCase() + w.slice(1)).join('');

function runtimeRequires()         {
  const mod = readFileSync(join(TOOLS, 'runtime', 'go.mod'), 'utf8');
  return [...mod.matchAll(/^require \(\n([\s\S]*?)\n\)/gm)].map(m => `require (\n${m[1]}\n)`).join('\n\n');
}

const files                         = {
  'profile.yaml': `# Профиль архитектуры: технические решения, а не предметная область.

project:
  name: ${name}
  module: ${module}
  model: tsp/main.tsp

storage:
  kind: postgres
  tables: {}

events:
  delivery: outbox
  broker: kafka
  source: ${name}

api:
  kind: http
`,
  'tsp/main.tsp': `import "@specdev/specscript";

using SpecScript;

namespace ${ns};

// Участники: кто выполняет команды.
enum Actor { System }

// Агрегаты, команды, события и ошибки — по скиллу specscript:new.
`,
  'spec/.gitkeep': '',
  'migrations/.gitkeep': '',
  'go/impl/effects.go': `// Package impl — код, который модель не описывает: эффекты команд (порты *Effects из domain/zz_ports.go),
// внешние системы, алгоритмы. Пишется руками (агентом).
package impl

import "${module}/domain"

// Effects — реализация эффектов всех агрегатов.
func Effects() domain.Effects { return domain.Effects{} }
`,
  // зависимости — те же версии, что у runtime: генерируемый код использует pgx и franz-go
  'go/go.mod': `module ${module}

go 1.27

require specdev/specscript v0.0.0

${runtimeRequires()}

replace specdev/specscript => ${RELEASE ? '../node_modules/@specdev/specscript/runtime' : rel(join(TOOLS, 'runtime'), join(root, 'go'))}
`,
  'package.json': JSON.stringify({
    name, private: true, type: 'module',
    scripts: { check: 'specscript check', render: 'specscript render', gen: 'specscript gen', evolve: 'specscript evolve', verify: 'specscript verify' },
    devDependencies: { '@specdev/specscript': RELEASE ?? `file:${rel(TOOLS, root)}` },
  }, null, 2) + '\n',
  '.gitignore': 'node_modules/\n',
  // правила проекта — одни для агентов: AGENTS.md читает OpenCode, CLAUDE.md (Claude Code) подключает его
  'AGENTS.md': readFileSync(join(TOOLS, 'templates', 'project', 'AGENTS.md.tmpl'), 'utf8').replaceAll('{{name}}', name),
  'CLAUDE.md': '@AGENTS.md\n',
  'go/go.sum': readFileSync(join(TOOLS, 'runtime', 'go.sum'), 'utf8'),
};

// каталог может быть непустым (материалы, документы) — но существующие файлы не перезаписываются
const taken = Object.keys(files).filter(f => existsSync(join(root, f)));
if (taken.length) { console.log(`✖ в ${dir} уже есть: ${taken.join(', ')}`); process.exit(1); }

for (const [f, body] of Object.entries(files)) {
  const p = join(root, f);
  mkdirSync(p.slice(0, p.lastIndexOf('/')), { recursive: true });
  writeFileSync(p, body);
}
// SPECSCRIPT_NO_INSTALL=1 — только файлы (проверка сборки до релиза: тега этой версии ещё нет)
if (!process.env.SPECSCRIPT_NO_INSTALL) execFileSync('npm', ['install', '--silent'], { cwd: root, stdio: 'inherit' });
console.log(`Создан проект ${name} в ${dir}. Дальше: скилл specscript:new — сценарии и модель.`);
