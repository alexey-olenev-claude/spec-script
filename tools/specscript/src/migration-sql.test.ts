import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goose, rerunnable, splitSQL } from './migration-sql.ts';

test('операторы: «;» в строках, комментариях и телах $$ не делит', () => {
  const { stmts } = splitSQL(`-- шапка; не оператор\nCOMMENT ON TABLE a IS 'x; y';\nCREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  RETURN NULL;\nEND\n$$;\nDO $m$ BEGIN PERFORM 1; END $m$;\n`);
  assert.deepEqual(stmts.map(s => s.sql.split(/\s/)[0]), ['COMMENT', 'CREATE', 'DO']);
  assert.equal(stmts[0].lead, '-- шапка; не оператор\n');
});

test('повторно применимо: CREATE, DROP, колонки, триггер, INSERT', () => {
  const out = rerunnable([
    'CREATE TABLE pet (id bigint PRIMARY KEY);',
    'CREATE UNIQUE INDEX pet_chip_key ON pet (chip);',
    'CREATE INDEX IF NOT EXISTS pet_owner_idx ON pet (owner_id);',
    'CREATE SEQUENCE pet_number_seq;',
    'CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;',
    'CREATE TRIGGER specscript_no_delete BEFORE DELETE ON pet FOR EACH ROW EXECUTE FUNCTION f();',
    'DROP TABLE visit_note;',
    'DROP INDEX IF EXISTS pet_name_idx;',
    'ALTER TABLE pet ADD COLUMN chip text, ADD COLUMN extra jsonb NOT NULL DEFAULT \'{}\', DROP COLUMN legacy;',
    'ALTER TABLE pet ALTER COLUMN chip SET NOT NULL;',
    "INSERT INTO dict_species (code, title) VALUES ('dog', 'собака');",
    "UPDATE pet SET chip = '' WHERE chip IS NULL;",
    'ALTER TABLE pets DROP CONSTRAINT pets_owner_fkey;',
  ].join('\n') + '\n');
  for (const s of [
    'CREATE TABLE IF NOT EXISTS pet (id bigint PRIMARY KEY);',
    'CREATE UNIQUE INDEX IF NOT EXISTS pet_chip_key ON pet (chip);',
    'CREATE INDEX IF NOT EXISTS pet_owner_idx ON pet (owner_id);',
    'CREATE SEQUENCE IF NOT EXISTS pet_number_seq;',
    'CREATE OR REPLACE FUNCTION f()',
    'DROP TRIGGER IF EXISTS specscript_no_delete ON pet;\nCREATE TRIGGER specscript_no_delete',
    'DROP TABLE IF EXISTS visit_note;',
    "ALTER TABLE pet ADD COLUMN IF NOT EXISTS chip text, ADD COLUMN IF NOT EXISTS extra jsonb NOT NULL DEFAULT '{}', DROP COLUMN IF EXISTS legacy;",
    'ALTER TABLE IF EXISTS pets DROP CONSTRAINT IF EXISTS pets_owner_fkey;',
    'ALTER TABLE pet ALTER COLUMN chip SET NOT NULL;',
    "VALUES ('dog', 'собака') ON CONFLICT DO NOTHING;",
    "UPDATE pet SET chip = '' WHERE chip IS NULL;",
  ]) assert.ok(out.includes(s), `нет: ${s}\n---\n${out}`);
  assert.ok(!out.includes('IF NOT EXISTS IF NOT EXISTS'));
});

test('повторно применимо: ограничения, переименования, смена типа — с проверкой по каталогу', () => {
  const out = rerunnable([
    'ALTER TABLE pet ADD COLUMN w int, ADD CONSTRAINT pet_w_check CHECK (w > 0), ALTER COLUMN w SET NOT NULL;',
    'ALTER TABLE pet ADD CONSTRAINT pet_owner_fkey FOREIGN KEY (owner_id) REFERENCES owner (id);',
    'ALTER TABLE pet RENAME COLUMN nick TO name;',
    'ALTER TABLE pets RENAME TO pet;',
    'ALTER TABLE pet RENAME CONSTRAINT pets_pkey TO pet_pkey;',
    'ALTER INDEX pets_name_idx RENAME TO pet_name_idx;',
    'ALTER TABLE vaccination ALTER COLUMN due_on TYPE timestamptz USING (due_on + time \'23:59:59\') AT TIME ZONE \'Europe/Moscow\';',
    'ALTER TABLE pet ALTER COLUMN w TYPE bigint;',
  ].join('\n') + '\n');
  for (const s of [
    'ALTER TABLE pet ADD COLUMN IF NOT EXISTS w int;',
    "IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = to_regclass('pet') AND conname = 'pet_w_check') THEN\n    ALTER TABLE pet ADD CONSTRAINT pet_w_check CHECK (w > 0);",
    'ALTER TABLE pet ALTER COLUMN w SET NOT NULL;',
    "conname = 'pet_owner_fkey'",
    "attname = 'nick' AND NOT attisdropped) AND NOT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = to_regclass('pet') AND attname = 'name'",
    "IF to_regclass('pets') IS NOT NULL AND to_regclass('pet') IS NULL THEN\n    ALTER TABLE pets RENAME TO pet;",
    "conname = 'pets_pkey'",
    "to_regclass('pets_name_idx') IS NOT NULL",
    "attname = 'due_on') <> 'timestamptz'::regtype THEN",
    'ALTER TABLE pet ALTER COLUMN w TYPE bigint;',
  ]) assert.ok(out.includes(s), `нет: ${s}\n---\n${out}`);
  // порядок действий одного ALTER сохраняется: колонка — до ограничения, NOT NULL — после
  assert.ok(out.indexOf('ADD COLUMN IF NOT EXISTS w') < out.indexOf('pet_w_check') && out.indexOf('pet_w_check') < out.indexOf('SET NOT NULL'));
});

test('goose: «-- +goose Up» перед первым оператором, тела с «;» — в StatementBegin/End', () => {
  const body = rerunnable([
    '-- журнал',
    'CREATE TABLE journal (id bigint,\n  note text);',
    'CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  RETURN NULL;\nEND\n$$;',
    'ALTER TABLE pet ADD CONSTRAINT pet_w_check CHECK (w > 0);',
    "COMMENT ON TABLE pet IS 'питомец';",
  ].join('\n') + '\n');
  const out = goose('-- Миграция 0002: x.\n-- решения\n', body);
  const lines = out.split('\n');
  assert.equal(lines.indexOf('-- +goose Up'), 2, out);
  assert.equal(out.match(/StatementBegin/g)?.length, 2, out);   // функция и DO-блок ограничения
  assert.equal(out.match(/StatementBegin/g)?.length, out.match(/StatementEnd/g)?.length);
  assert.ok(out.includes("-- +goose StatementBegin\nCREATE OR REPLACE FUNCTION f()"), out);
  assert.ok(!/StatementBegin\nCREATE TABLE/.test(out) && !/StatementBegin\nCOMMENT/.test(out), out);
  // проверка формата из проекта на goose: тело $$ вне блока — ошибка
  let block = false;
  for (const l of lines) {
    const t = l.trim();
    if (t === '-- +goose StatementBegin') block = true;
    else if (t === '-- +goose StatementEnd') block = false;
    else if (!t.startsWith('--') && (l.split('$$').length - 1 === 1) && !block && !t.endsWith('$$;')) assert.fail(`тело вне блока: ${l}`);
  }
});
