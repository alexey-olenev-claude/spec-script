import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadScenarios } from './lib.ts';

const load = (yaml: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'specscript-scenarios-'));
  try {
    const path = join(dir, 'x.scenarios.yaml');
    writeFileSync(path, `title: Проверка\nsections: { s: { title: Раздел } }\nscenarios:\n${yaml}`);
    return loadScenarios(path);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
};

test('сценарий с when без given: пустое исходное состояние, загрузка не падает', () => {
  const doc = load('  - id: book/register\n    section: s\n    title: Регистрация\n    when: { CreateBook: { title: Тихий Дон }, by: Librarian }\n    then: { created: { Book: { id: book-new } } }\n');
  assert.equal(doc.scenarios.length, 1);
  assert.deepEqual(doc.scenarios[0].given, {});
  assert.ok(doc.scenarios[0].when);
});

test('given.rules остаётся при сценарии с when', () => {
  const doc = load('  - id: book/lend\n    section: s\n    title: Выдача\n    given: { rules: { inStock: false } }\n    when: { LendBook: {}, by: Librarian }\n    then: { error: NoCopy }\n');
  assert.deepEqual((doc.scenarios[0] as any).rules, { inStock: false });
});

test('when и query вместе — ошибка с id сценария', () => {
  assert.throws(() => load('  - id: book/both\n    section: s\n    title: Два\n    when: { LendBook: {}, by: Librarian }\n    query: { Books: {} }\n    then: {}\n'), /book\/both/);
});
