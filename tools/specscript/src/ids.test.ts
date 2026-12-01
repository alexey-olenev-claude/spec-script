import { test } from 'node:test';
import assert from 'node:assert/strict';
import { derivedId, nextId, idLooksLike, idNotation, resolveIdText, scenarioUuid, idNumber } from './lib.ts';

// Те же правила проверяет runtime/specrt/ids_test.go: симулятор и Go-тесты считают id созданных одинаково.
test('предсказуемые id: строка — от источника, число и UUID — следующие по порядку', () => {
  assert.equal(derivedId('Unit', ''), 'unit-new');
  assert.equal(derivedId('Unit', 'x'), 'x-r');
  assert.equal(nextId('number', ['1', '2']), '3');
  assert.equal(nextId('number', []), '1');
  assert.equal(nextId('uuid', []), '00000000-0000-7000-8000-000000000001');
  assert.equal(nextId('uuid', [scenarioUuid(4), '0195a000-0000-7000-8000-000000000001']), scenarioUuid(5));   // настоящий UUID в счёт не идёт
  assert.equal(idNumber('uuid', scenarioUuid(12)), 12);
});

test('вид id в сценарии', () => {
  assert.ok(idLooksLike('number', '11') && !idLooksLike('number', 't-1') && !idLooksLike('number', '011'));
  assert.ok(idLooksLike('uuid', '0195a000-0000-7000-8000-000000000001') && !idLooksLike('uuid', '11'));
  assert.ok(idLooksLike('text', 'что угодно'));
});

test('запись «агрегат_число» -> id домена, и внутри текста', () => {
  const ir: any = { aggregates: { KnoCase: { externalId: true }, SubTask: {}, Currency: { key: { column: 'code', kind: 'text' } }, WorkCalendar: { key: { column: 'year', kind: 'number' } } } };
  const n = idNotation(ir, { storage: { keys: 'bigint', idPrefix: { KnoCase: 'case' } } });
  assert.deepEqual(n.prefixes, { KnoCase: 'case', SubTask: 'sub_task', WorkCalendar: 'work_calendar' });   // свой ключ-строка — без префикса, ключ-число — с ним
  assert.deepEqual(resolveIdText(n, { id: 'sub_task_3', caseId: 'case_1', link: '/cases/case_1/sub_task_3', who: 'exp-1', code: 'RUB', list: ['sub_task_10'], n: 5 }),
    { id: '3', caseId: scenarioUuid(1), link: `/cases/${scenarioUuid(1)}/3`, who: 'exp-1', code: 'RUB', list: ['10'], n: 5 });
  assert.equal(resolveIdText(n, 'my_sub_task_3 x-sub_task_3'), 'my_sub_task_3 x-sub_task_3');   // часть другого слова — не id
});
