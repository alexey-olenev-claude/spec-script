-- Миграция 0026: journal_of. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- specscript: повторно применима: каждый оператор можно выполнить ещё раз без ошибки (тест миграций это проверяет).

CREATE INDEX IF NOT EXISTS journal_created_idx ON journal USING gin (created jsonb_path_ops);
