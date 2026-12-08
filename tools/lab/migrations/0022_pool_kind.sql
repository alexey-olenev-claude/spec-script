-- Миграция 0022: pool_kind. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- backfill:
--   Pool.kind: "'Request'"
--   Deal.level: "0"

ALTER TABLE pool ADD COLUMN kind text;
ALTER TABLE deal ADD COLUMN level integer;
UPDATE pool SET kind = 'Request';
UPDATE deal SET level = 0;
ALTER TABLE pool ALTER COLUMN kind SET NOT NULL;
ALTER TABLE deal ALTER COLUMN level SET NOT NULL;
COMMENT ON COLUMN pool.kind IS '(0.13.2) поле-перечисление со строкой справочника: сделка читает его через связь — a.kindRow.level';
COMMENT ON COLUMN deal.level IS 'level';
ALTER TABLE pool ADD CONSTRAINT pool_kind_check CHECK (kind IN ('Complaint', 'Request'));
ALTER TABLE pool ADD CONSTRAINT pool_kind_fkey FOREIGN KEY (kind) REFERENCES dict_case_kind(code) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX idx_pool_kind ON pool (kind);
