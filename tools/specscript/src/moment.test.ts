import { test } from 'node:test';
import assert from 'node:assert/strict';
import { momentOf, dateOf, endOfDay, DEFAULT_AT } from './lib.ts';

// Те же значения проверяет runtime/specrt/moment_test.go: симулятор и Go считают моменты одинаково.
test('момент: строка домена (UTC, до секунды), дата и конец дня в поясе', () => {
  assert.equal(momentOf('2026-11-03T10:00:00.700+03:00'), '2026-11-03T07:00:00Z');
  assert.equal(momentOf('2026-11-03'), '2026-11-03');                 // дата — не момент: как есть
  assert.equal(momentOf('2026-11-03T10:00:00'), '2026-11-03T10:00:00'); // без пояса — не момент
  assert.equal(dateOf('2026-11-03T21:30:00Z', 'Europe/Moscow'), '2026-11-04');
  assert.equal(endOfDay('2026-11-23', 'Europe/Moscow'), '2026-11-23T20:59:59Z');
  assert.equal(endOfDay('2026-11-23', 'UTC'), '2026-11-23T23:59:59Z');
  assert.equal(DEFAULT_AT, '2026-01-01T06:00:00Z');
});
