-- Миграция 0004: minutes. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

ALTER TABLE kno_case ADD COLUMN closed_minutes bigint;
COMMENT ON COLUMN kno_case.closed_minutes IS 'минут от закрытия до архива';
