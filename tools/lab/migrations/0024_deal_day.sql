-- Миграция 0024: deal_day. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

CREATE TABLE deal_extra (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT deal_extra_status_check CHECK (status IN ('Active')),
  deal_id bigint NOT NULL,
  amount bigint NOT NULL,
  row_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE deal_extra IS 'Доп. расход сделки — обратная связь (';
COMMENT ON COLUMN deal_extra.id IS 'id';
COMMENT ON COLUMN deal_extra.status IS 'status';
COMMENT ON COLUMN deal_extra.deal_id IS 'dealId';
COMMENT ON COLUMN deal_extra.amount IS 'amount';
COMMENT ON COLUMN deal_extra.row_version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN deal_extra.created_at IS 'когда строка создана';
COMMENT ON COLUMN deal_extra.updated_at IS 'когда строка изменена';
ALTER TABLE deal_extra ADD CONSTRAINT deal_extra_deal_id_fkey FOREIGN KEY (deal_id) REFERENCES deal(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX idx_deal_extra_deal_id ON deal_extra (deal_id);
