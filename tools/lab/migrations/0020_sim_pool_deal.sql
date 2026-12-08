-- Миграция 0020: sim_pool_deal. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

CREATE TABLE pool (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT pool_status_check CHECK (status IN ('Open')),
  name text NOT NULL,
  free integer NOT NULL,
  wagons integer NOT NULL,
  row_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE pool IS 'Pool';
COMMENT ON COLUMN pool.id IS 'id';
COMMENT ON COLUMN pool.status IS 'status';
COMMENT ON COLUMN pool.name IS 'name';
COMMENT ON COLUMN pool.free IS 'free';
COMMENT ON COLUMN pool.wagons IS 'wagons';
COMMENT ON COLUMN pool.row_version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN pool.created_at IS 'когда строка создана';
COMMENT ON COLUMN pool.updated_at IS 'когда строка изменена';
CREATE TABLE deal (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT deal_status_check CHECK (status IN ('Open')),
  a_id bigint NOT NULL,
  b_id bigint NOT NULL,
  qty integer NOT NULL,
  row_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE deal IS 'Deal';
COMMENT ON COLUMN deal.id IS 'id';
COMMENT ON COLUMN deal.status IS 'status';
COMMENT ON COLUMN deal.a_id IS 'aId';
COMMENT ON COLUMN deal.b_id IS 'bId';
COMMENT ON COLUMN deal.qty IS 'qty';
COMMENT ON COLUMN deal.row_version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN deal.created_at IS 'когда строка создана';
COMMENT ON COLUMN deal.updated_at IS 'когда строка изменена';
ALTER TABLE deal ADD CONSTRAINT deal_a_id_fkey FOREIGN KEY (a_id) REFERENCES pool(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE deal ADD CONSTRAINT deal_b_id_fkey FOREIGN KEY (b_id) REFERENCES pool(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX idx_deal_a_id ON deal (a_id);
CREATE INDEX idx_deal_b_id ON deal (b_id);
