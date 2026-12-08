// Рабочие часы и замена по выражению в симуляторе — те же случаи, что runtime/specrt/workcal_test.go (TestWorkHours, TestReplace).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addWorkHours, workHoursBetween, replaceAll, setWorkCalendar, celValue, NoWorkCalendarError } from './lib.ts';

const years: Record<number, { holidays: string[]; workdays: string[] }> = {
  2026: { holidays: ['2026-11-04', '2026-12-31'], workdays: ['2026-11-07'] },
  2027: { holidays: ['2027-01-01', '2027-01-04'], workdays: [] },
};
const MSK = 'Europe/Moscow';

test('addWorkHours, workHoursBetween: сутки рабочего дня в поясе проекта', () => {
  setWorkCalendar(y => years[y]);
  const add: [string, number, string][] = [
    ['2026-11-13T12:00:00Z', 36, '2026-11-17T00:00:00Z'],   // пт 15:00 МСК + 36: пт 9, сб и вс пропущены, пн 24, вт 03:00 МСК
    ['2026-11-13T12:00:00Z', 9, '2026-11-13T21:00:00Z'],    // ровно до конца пятницы — 24:00 пятницы
    ['2026-11-14T09:00:00Z', 1, '2026-11-15T22:00:00Z'],    // старт в субботу — с 00:00 понедельника
    ['2026-11-03T12:00:00Z', 12, '2026-11-05T00:00:00Z'],   // 04.11 — праздник
    ['2026-11-06T12:00:00Z', 24, '2026-11-07T12:00:00Z'],   // рабочая суббота
    ['2026-12-30T12:00:00Z', 12, '2027-01-05T00:00:00Z'],   // через Новый год
    ['2026-11-17T00:00:00Z', -36, '2026-11-13T12:00:00Z'],  // назад
    ['2026-11-15T09:00:00Z', -1, '2026-11-13T20:00:00Z'],   // назад из воскресенья — от конца пятницы
    ['2026-11-14T09:00:00Z', 0, '2026-11-14T09:00:00Z'],
  ];
  for (const [m, n, want] of add) assert.equal(addWorkHours(m, n, MSK), want, `addWorkHours(${m}, ${n})`);
  const between: [string, string, number][] = [
    ['2026-11-13T12:00:00Z', '2026-11-17T00:00:00Z', 36],
    ['2026-11-17T00:00:00Z', '2026-11-13T12:00:00Z', -36],
    ['2026-11-13T12:00:00Z', '2026-11-16T20:59:59Z', 32],
    ['2026-11-14T09:00:00Z', '2026-11-15T20:00:00Z', 0],
    ['2026-12-30T12:00:00Z', '2027-01-05T00:00:00Z', 12],
  ];
  for (const [a, b, want] of between) assert.equal(workHoursBetween(a, b, MSK), want, `workHoursBetween(${a}, ${b})`);
  assert.throws(() => addWorkHours('2025-12-31T12:00:00Z', 1, MSK), NoWorkCalendarError);
  // через CEL (пояс проекта — UTC без profile.yaml): сутки по UTC
  assert.equal(celValue('addWorkHours(now, 36)', { now: '2026-11-13T15:00:00Z' }), '2026-11-17T03:00:00Z');
  assert.equal(celValue('workHoursBetween(self.at, now) >= 24', { now: '2026-11-16T15:00:00Z', self: { at: '2026-11-13T15:00:00Z' } }), true);
  setWorkCalendar(() => undefined);
});

test('replace: все совпадения, замена как есть, пустые совпадения — как в Go', () => {
  assert.equal(replaceAll('ООО «Ромашка»', '^(ООО|АО|ПАО|ОАО)[ ]*', ''), '«Ромашка»');
  assert.equal(replaceAll('«Ромашка»', '[«»"]', ''), 'Ромашка');
  assert.equal(replaceAll('a-b-c', '-', '$1'), 'a$1b$1c');
  assert.equal(replaceAll('baaac', 'a*', '-'), '-b-c-');
  assert.equal(replaceAll('жёлтый', '', '·'), '·ж·ё·л·т·ы·й·');
  assert.equal(celValue(`input.name.replace('^(ООО|АО|ПАО|ОАО)[ ]*', '').replace('[«»"]', '').trim()`, { input: { name: 'ПАО «Север» ' } }), 'Север');
});
