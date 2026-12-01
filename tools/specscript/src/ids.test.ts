import { test } from 'node:test';
import assert from 'node:assert/strict';
import { derivedId, idLooksLike } from './lib.ts';

// Те же значения проверяет runtime/specrt/ids_test.go: симулятор и Go-тесты считают id созданных одинаково.
test('предсказуемые id: число, UUID, строка', () => {
  assert.equal(derivedId('number', 'Task', '7'), '4271123941');
  assert.equal(derivedId('uuid', 'Case', ''), '1dcded2c-6b4c-57db-bb06-3d6247b8b74d');
  assert.equal(derivedId('text', 'Unit', ''), 'unit-new');
  assert.equal(derivedId('text', 'Unit', 'x'), 'x-r');
});

test('вид id в сценарии', () => {
  assert.ok(idLooksLike('number', '11') && !idLooksLike('number', 't-1') && !idLooksLike('number', '011'));
  assert.ok(idLooksLike('uuid', '0195a000-0000-7000-8000-000000000001') && !idLooksLike('uuid', '11'));
  assert.ok(idLooksLike('text', 'что угодно'));
});
