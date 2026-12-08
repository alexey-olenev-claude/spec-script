-- Миграция 0021: sim_mark. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- api:
--   breaking: ["DealView.allowed: тип изменился", "CreateDealRequest.tag: новое обязательное поле запроса"]

ALTER TABLE pool ADD COLUMN note text;
ALTER TABLE pool ADD COLUMN last_deal_id text;
COMMENT ON COLUMN pool.note IS 'note';
COMMENT ON COLUMN pool.last_deal_id IS 'lastDealId';
