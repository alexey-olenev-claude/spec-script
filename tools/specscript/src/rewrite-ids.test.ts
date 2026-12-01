// node --test src/rewrite-ids.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { derivedId } from './lib.ts';

const script = join(dirname(fileURLToPath(import.meta.url)), 'rewrite-ids.ts');
const status = { type: 'enum', enum: 'S', values: ['Open'] };
const ir = {
  aggregates: {
    Case: { externalId: true, stateField: 'status', initial: 'Open', fields: { id: { type: 'string' }, status, key: { type: 'string' }, unitId: { type: 'ref:Unit', optional: true } },
      examples: { base: { id: 'case-1', key: 'unit-1/7' } },
      commands: { AddTask: { actors: ['Clerk'], from: ['Open'], params: {}, branches: [{ emits: ['TaskAdded'], creates: { aggregate: 'Task', status: 'Open', link: 'caseId' } }] } },
      views: { CasesOfUnit: { actors: ['Clerk'], params: { unitId: { type: 'string' } }, relations: { unit: { aggregate: 'Unit', param: 'unitId' } }, filter: 'true', order: [] } } },
    Task: { stateField: 'status', initial: 'Open', fields: { id: { type: 'string' }, status, caseId: { type: 'ref:Case' } }, examples: { base: { id: 'task-1', caseId: 'case-1' } }, commands: {} },
    Unit: { stateField: 'status', initial: 'Open', fields: { id: { type: 'string' }, status, headIds: { type: 'list', of: { type: 'string' } } }, examples: { base: { id: 'unit-1' } }, commands: {} },
  },
  types: {}, enums: { S: ['Open'] }, events: { TaskAdded: { taskId: { type: 'string' }, caseId: { type: 'ref:Case' } } }, errors: [],
};
const scenarios = `title: Проверка
scenarios:
  - id: add/ok   # комментарий остаётся
    given:
      Unit: { status: Open, headIds: [uh-1] }
      Case: { status: Open, unitId: unit-1 }
    when:
      AddTask: {}
      by: Clerk
      as: uh-1
    then:
      created:
        Task: { status: Open, caseId: case-1 }
      events: [{ TaskAdded: { taskId: case-1-r, caseId: case-1 } }]
      notified: [{ to: uh-1, text: "Задача", link: "/cases/case-1" }]

  - id: list/ok
    given:
      Case: [{ status: Open, unitId: unit-1 }, { id: case-2, status: Open }]
    query:
      CasesOfUnit: { unitId: unit-1 }
      by: Clerk
    then: { ids: [case-1] }
`;
const model = `@sample(#{ id: "case-1", key: "unit-1/7", unitId: "unit-1" })
model Case { id: string; }

@sample(#{ id: "task-1", caseId: "case-1" })
model Task { id: string; }

@sample(#{ id: "unit-1", headIds: #["uh-1"] })
model Unit { id: string; }
`;

test('rewrite-ids: id по модели, созданные — предсказуемые, id в тексте, остальное не трогается', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rewrite-ids-'));
  for (const d of ['out', 'spec', 'tsp']) mkdirSync(join(dir, d));
  writeFileSync(join(dir, 'profile.yaml'), 'project: { name: t, module: t/t, model: tsp/main.tsp }\nstorage: { kind: postgres, keys: bigint }\n');
  writeFileSync(join(dir, 'out/model.ir.json'), JSON.stringify(ir));
  writeFileSync(join(dir, 'spec/a.scenarios.yaml'), scenarios);
  writeFileSync(join(dir, 'tsp/main.tsp'), model);
  const run = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: 'utf8' });

  const dry = run();
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(readFileSync(join(dir, 'spec/a.scenarios.yaml'), 'utf8'), scenarios);   // без --write файлы не меняются

  const r = run('--write');
  assert.equal(r.status, 0, r.stderr);
  const C1 = '0195a000-0000-7000-8000-000000000001', C2 = '0195a000-0000-7000-8000-000000000002';
  const task = derivedId('number', 'Task', C1);
  assert.equal(readFileSync(join(dir, 'tsp/main.tsp'), 'utf8'), model
    .replace('id: "case-1", key: "unit-1/7", unitId: "unit-1"', `id: "${C1}", key: "1/7", unitId: "1"`)
    .replace('id: "task-1", caseId: "case-1"', `id: "1", caseId: "${C1}"`)
    .replace('id: "unit-1", headIds', 'id: "1", headIds'));
  assert.equal(readFileSync(join(dir, 'spec/a.scenarios.yaml'), 'utf8'), scenarios
    .replaceAll('unitId: unit-1', 'unitId: "1"')
    .replace('caseId: case-1 }\n', `caseId: "${C1}" }\n`)
    .replace('taskId: case-1-r, caseId: case-1', `taskId: "${task}", caseId: "${C1}"`)   // id созданного — как у симулятора и Go-тестов
    .replace('link: "/cases/case-1"', `link: "/cases/${C1}"`)
    .replace('{ id: case-2,', `{ id: "${C2}",`)
    .replace('ids: [case-1]', `ids: ["${C1}"]`));
  assert.match(r.stdout, /Заменено внутри текста/);
  // повторный запуск ничего не меняет
  assert.match(run().stdout, /Всего замен: 0/);
});
