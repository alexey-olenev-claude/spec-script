-- Миграция 0002: l47_l48. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

ALTER TABLE task ADD COLUMN version bigint;
ALTER TABLE kno_case ADD COLUMN archived_at timestamptz;
COMMENT ON COLUMN task.version IS 'версия';
COMMENT ON COLUMN kno_case.archived_at IS 'в архиве';
