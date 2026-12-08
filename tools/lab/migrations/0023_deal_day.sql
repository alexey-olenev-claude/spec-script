-- Миграция 0023: deal_day. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

ALTER TABLE deal ADD COLUMN day date;
COMMENT ON COLUMN deal.day IS 'day';
