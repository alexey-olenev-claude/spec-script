// Тесты CEL -> текст для читаемого вида модели.  node --test src/cel-text.test.ts

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { celText } from './cel-text.ts';

test('поля, параметры, сравнения', () => {
  assert.equal(celText('self.paidAmount + input.amount <= self.total'), '`paidAmount` + *amount* ≤ `total`');
  assert.equal(celText("self.status != 'Draft'"), '`status` ≠ «Draft»');
  assert.equal(celText('invoice.status == "Issued"'), '`invoice.status` = «Issued»');
});

test('has, size, in, ?:', () => {
  assert.equal(celText('!has(self.email)'), '`email` не указан');
  assert.equal(celText('size(input.reason) > 0'), '*reason* не пусто');
  assert.equal(celText("self.status in ['Draft', 'Cancelled']"), '`status` ∈ {«Draft», «Cancelled»}');
  assert.equal(celText("input.value == 0 ? 'None' : input.kind"), 'если *value* = 0, то «None», иначе *kind*');
});

test('и внутри или — в скобках; равенство условий', () => {
  assert.equal(celText('self.a == 0 || self.b > 0 && self.c'), '`a` = 0 **или** (`b` > 0 **и** `c`)');
  assert.equal(celText("(self.status == 'Cancelled') == has(self.cancelReason)"), '(`status` = «Cancelled») ⇔ (`cancelReason` указан)');
});

test('списки', () => {
  assert.equal(celText('sum(self.lines.map(l, l.amount))'), 'сумма `amount` по `lines`');
  assert.equal(celText('self.lines.all(l, l.amount >= 0)'), 'для каждого из `lines`: `amount` ≥ 0');
});
