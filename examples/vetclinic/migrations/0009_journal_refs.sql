-- Миграция 0009: journal_refs. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- specscript: повторно применима: каждый оператор можно выполнить ещё раз без ошибки (тест миграций это проверяет).

ALTER TABLE journal ADD COLUMN IF NOT EXISTS refs jsonb NOT NULL DEFAULT '[]';
CREATE INDEX IF NOT EXISTS journal_refs_idx ON journal USING gin (refs jsonb_path_ops);
