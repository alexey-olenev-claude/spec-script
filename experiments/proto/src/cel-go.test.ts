// Тесты транслятора CEL -> Go: сужение необязательных полей после has().
// node --test src/cel-go.test.ts

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCelGo, pascal, type Scope } from './cel-go.ts';

const ir = {
  aggregates: { A: { fields: { due: { type: 'plainDate', optional: true }, last: { type: 'plainDate', optional: true }, n: { type: 'int' } }, derived: {} } },
  types: { In: { day: { type: 'plainDate' } } },
  enums: {},
};
const cg = createCelGo(ir, pascal);
const scope: Scope = { self: { go: 'x', type: { k: 'model', name: 'A' } }, input: { go: 'in', type: { k: 'model', name: 'In' } } };
const go = (e: string) => cg.translate(e, scope).code;
const fails = (e: string, msg: string) => assert.throws(() => go(e), (err: Error) => err.message.includes(msg));

test('без has() сравнивать необязательное нельзя', () => {
  fails('input.day > self.due', 'сначала has()');
  fails('has(self.last) && input.day > self.due', 'сначала has()');   // has() другого поля не помогает
  fails('has(self.due) || input.day > self.due', 'сначала has()');    // в || справа поля как раз может не быть
});

test('has(a) && выражение с a', () => {
  assert.equal(go('has(self.due) && input.day > self.due'), '(x.Due != nil) && (in.Day > (*x.Due))');
  assert.equal(go('has(self.due) && has(self.last) && self.last > self.due'), '((x.Due != nil) && (x.Last != nil)) && ((*x.Last) > (*x.Due))');
});

test('!has(a) || выражение с a; отрицание конъюнкции', () => {
  assert.equal(go('!has(self.last) || input.day > self.last'), '(x.Last == nil) || (in.Day > (*x.Last))');
  assert.equal(go('!(has(self.last) && self.last >= input.day)'), '!((x.Last != nil) && ((*x.Last) >= in.Day))');
});

test('has(a) ? выражение с a : без него', () => {
  assert.equal(go('has(self.due) ? self.due > input.day : false'), 'func() bool { if x.Due != nil { return (*x.Due) > in.Day }; return false }()');
  fails('has(self.due) ? true : self.due > input.day', 'сначала has()');
});

test('сужение не выходит за выражение', () => {
  fails('(has(self.due) && true) || input.day > self.due', 'сначала has()');
});
