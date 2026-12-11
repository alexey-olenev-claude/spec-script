import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatSQL, goose, groupByTable, rerunnable, splitSQL, statementKind } from './migration-sql.ts';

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
    'DROP TRIGGER IF EXISTS specscript_no_delete ON pet;\n\nCREATE TRIGGER specscript_no_delete',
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

test('схема целиком — по таблицам: внешний ключ у таблицы, что создаётся позже; функция и триггер — на месте', () => {
  const out = groupByTable(rerunnable([
    'CREATE TABLE owner (id bigint PRIMARY KEY);',
    "COMMENT ON TABLE owner IS 'владелец';",
    'CREATE TABLE pet (id bigint PRIMARY KEY, owner_id bigint);',
    'CREATE SEQUENCE pet_number_seq OWNED BY pet.id;',
    'CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NULL; END $$;',
    'CREATE INDEX pet_owner_idx ON pet (owner_id);',
    "INSERT INTO owner (id) VALUES (1);",
    '-- внешние ключи — после всех таблиц; отложенные',
    'ALTER TABLE pet ADD CONSTRAINT pet_owner_fkey FOREIGN KEY (owner_id) REFERENCES owner (id);',
    "COMMENT ON COLUMN owner.id IS 'номер';",
    'CREATE TRIGGER t BEFORE DELETE ON pet FOR EACH ROW EXECUTE FUNCTION f();',
  ].join('\n') + '\n'));
  const blocks = out.split(/^-- ===== /m).map(b => b.trim());
  assert.deepEqual(blocks.slice(1).map(b => b.split(' =====')[0]), ['owner', 'pet', 'общее'], out);
  const [owner, pet, common] = blocks.slice(1);
  assert.ok(owner.includes("COMMENT ON TABLE owner") && owner.includes("COMMENT ON COLUMN owner.id") && owner.includes('INSERT INTO owner'), owner);
  assert.ok(pet.includes('pet_number_seq') && pet.includes('pet_owner_idx') && pet.includes('pet_owner_fkey'), pet);
  assert.ok(common.indexOf('CREATE OR REPLACE FUNCTION f()') < common.indexOf('CREATE TRIGGER t') && common.indexOf('CREATE OR REPLACE FUNCTION f()') >= 0 && !out.includes('внешние ключи — после всех таблиц'), common);
});

test('пустая строка: между разными видами операторов — одна, между одинаковыми — нет', () => {
  const out = rerunnable([
    'CREATE TABLE pet (id bigint PRIMARY KEY);',
    'CREATE TABLE owner (id bigint PRIMARY KEY);',
    "COMMENT ON TABLE pet IS 'питомец';",
    "COMMENT ON COLUMN pet.id IS 'номер';",
    'CREATE INDEX pet_owner_idx ON pet (owner_id);',
    'ALTER TABLE pet ALTER COLUMN id SET NOT NULL;',
    'INSERT INTO pet (id) VALUES (1);',
    "UPDATE pet SET id = 2 WHERE id = 1;",
  ].join('\n') + '\n');
  assert.equal(out, [
    'CREATE TABLE IF NOT EXISTS pet (id bigint PRIMARY KEY);',
    'CREATE TABLE IF NOT EXISTS owner (id bigint PRIMARY KEY);',
    '',
    "COMMENT ON TABLE pet IS 'питомец';",
    "COMMENT ON COLUMN pet.id IS 'номер';",
    '',
    'CREATE INDEX IF NOT EXISTS pet_owner_idx ON pet (owner_id);',
    '',
    'ALTER TABLE pet ALTER COLUMN id SET NOT NULL;',
    '',
    'INSERT INTO pet (id) VALUES (1) ON CONFLICT DO NOTHING;',
    '',
    "UPDATE pet SET id = 2 WHERE id = 1;",
    '',
  ].join('\n'));
});

test('пустая строка: вид DO-блока — по оператору внутри (ALTER TABLE)', () => {
  const out = rerunnable([
    "COMMENT ON TABLE pet IS 'питомец';",
    'ALTER TABLE pet ADD CONSTRAINT pet_w_check CHECK (id > 0);',
    'CREATE INDEX pet_owner_idx ON pet (owner_id);',
    'CREATE INDEX pet_owner_name_idx ON pet (owner_id, id);',
  ].join('\n') + '\n');
  assert.equal(out, [
    "COMMENT ON TABLE pet IS 'питомец';",
    '',
    "DO $m$ BEGIN\n  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = to_regclass('pet') AND conname = 'pet_w_check') THEN\n    ALTER TABLE pet ADD CONSTRAINT pet_w_check CHECK (id > 0);\n  END IF;\nEND $m$;",
    '',
    'CREATE INDEX IF NOT EXISTS pet_owner_idx ON pet (owner_id);',
    'CREATE INDEX IF NOT EXISTS pet_owner_name_idx ON pet (owner_id, id);',
    '',
  ].join('\n'));
  // вид оператора: DO — по внутреннему; CREATE UNIQUE INDEX и CREATE INDEX — один вид
  assert.equal(statementKind('DO $m$ BEGIN\n  ALTER TABLE x ADD COLUMN y int;\nEND $m$;'), 'ALTER TABLE');
  assert.equal(statementKind('CREATE UNIQUE INDEX x ON y (z);'), statementKind('CREATE INDEX x ON y (z);'));
});

test('пустая строка: повторное форматирование даёт тот же текст; заголовок блока таблиц — отделён', () => {
  const once = formatSQL(groupByTable(rerunnable([
    'CREATE TABLE owner (id bigint PRIMARY KEY);',
    "COMMENT ON TABLE owner IS 'владелец';",
    'CREATE TABLE pet (id bigint PRIMARY KEY, owner_id bigint);',
    'CREATE INDEX pet_owner_idx ON pet (owner_id);',
  ].join('\n') + '\n')));
  assert.equal(formatSQL(once), once);
  assert.ok(once.includes("COMMENT ON TABLE owner IS 'владелец';\n\n-- ===== pet ====="), once);
});

test('goose: пустая строка после StatementEnd и перед комментарием следующего оператора', () => {
  const body = rerunnable([
    '-- функция',
    'CREATE FUNCTION f() RETURNS trigger LANGUAGE plpgsql AS $$\nBEGIN\n  RETURN NULL;\nEND\n$$;',
    '-- дальше',
    'CREATE TABLE pet (id bigint);',
  ].join('\n') + '\n');
  const out = goose('-- Миграция 0002: x.\n', body);
  assert.ok(out.includes('-- +goose StatementEnd\n\n-- дальше\nCREATE TABLE IF NOT EXISTS pet'), out);
});
