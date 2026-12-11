import { test } from 'node:test';
import assert from 'node:assert/strict';
import { projectOf } from './rel.ts';

const prof = (p: Record<string, unknown>) => ({ project: { name: 'demo', module: 'demo/service', ...p } }) as any;

test('project.app: по умолчанию go/app генерируется, false — у проекта своя точка запуска', () => {
  assert.equal(projectOf(prof({})).app, true);
  assert.equal(projectOf(prof({ app: true })).app, true);
  assert.equal(projectOf(prof({ app: false })).app, false);
});

test('project.app: не boolean — ошибка профиля', () => {
  assert.throws(() => projectOf(prof({ app: 'нет' })), /project\.app/);
});
