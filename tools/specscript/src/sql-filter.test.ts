// node --test src/sql-filter.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sqlFilter } from './sql-filter.ts';

const ir = { aggregates: { Hw: { fields: {
  id: { type: 'string' }, status: { type: 'enum', enum: 'S', values: ['Open', 'Deleted'] }, childId: { type: 'ref:Child' },
  title: { type: 'string' }, due: { type: 'plainDate' }, n: { type: 'int' }, published: { type: 'boolean' },
  doneOn: { type: 'plainDate', optional: true }, tags: { type: 'list', of: { type: 'string' } },
} } } };
const col = (name: string, kind: string, extra: any = {}) => ({ name, path: [name.replace(/_(\w)/g, (_, c) => c.toUpperCase())], kind, nullable: false, ...extra });
const table: any = { name: 'hws', aggregate: 'Hw', role: 'root', indexes: [], columns: [
  col('id', 'text'), col('status', 'text', { enum: 'S', check: ['Open', 'Deleted'] }), col('child_id', 'text'), col('title', 'text'),
  col('due', 'date'), col('n', 'bigint'), col('published', 'boolean'), { ...col('done_on', 'date'), nullable: true },
] };
const view = { params: { childId: { type: 'ref:Child' }, today: { type: 'plainDate' }, title: { type: 'string' }, min: { type: 'int' }, opt: { type: 'string', optional: true } } };
const f = (e: string) => sqlFilter(e, 'Hw', ir, table, view);

test('простые части через && — в SQL, параметры по порядку', () => {
  assert.deepEqual(f("self.childId == input.childId && self.status != 'Deleted' && !self.published && self.due < input.today && input.min <= self.n"),
    { where: ['child_id = $1', "status <> 'Deleted'", 'NOT (published)', 'due < $2', 'n >= $3'], args: ['in.ChildID', 'date(in.Today)', 'in.Min'] });
});

test('остальное — только в Go: связи, списки, has, необязательные, строки с <, необязательный параметр', () => {
  assert.deepEqual(f("child.stages.exists(s, self.id in s.homeworkIds) && has(self.doneOn) && self.title < input.title && 'x' in self.tags && self.childId == input.opt"),
    { where: [], args: [] });
});

test('|| и in со значениями — целиком или никак', () => {
  assert.deepEqual(f("(self.status == 'Open' || self.published) && self.status in ['Open', 'Deleted']"),
    { where: ["(status = 'Open' OR published)", "status IN ('Open', 'Deleted')"], args: [] });
  assert.deepEqual(f("self.status == 'Open' || has(self.doneOn)"), { where: [], args: [] });
});

test('строковый литерал — параметром, а не в тексте SQL', () => {
  assert.deepEqual(f("self.title == \"o'k\""), { where: ['title = $1'], args: ['"o\'k"'] });
});

test('справочник: статус хранится как is_active; числовой ключ сравнивается как id-строка', () => {
  const t: any = { ...table, columns: [
    { ...col('is_active', 'boolean', { enum: 'S', flag: ['Open', 'Deleted'] }), path: ['status'] },
    { ...col('child_id', 'bigint', { idOf: 'Child' }) },
  ] };
  assert.deepEqual(sqlFilter("self.status == 'Open' && self.childId == input.childId", 'Hw', ir, t, view, false, c => `${c.name}::text`),
    { where: ["(CASE WHEN is_active THEN 'Open' ELSE 'Deleted' END) = 'Open'", 'child_id::text = $1'], args: ['in.ChildID'] });
  // без способа прочитать ключ строкой сравнение остаётся в Go
  assert.deepEqual(sqlFilter('self.childId == input.childId', 'Hw', ir, t, view), { where: [], args: [] });
});
