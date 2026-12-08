-- Миграция 0018: label. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

CREATE TABLE label (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT label_status_check CHECK (status IN ('Active')),
  name text NOT NULL,
  color text NOT NULL,
  row_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE label IS 'Label';
COMMENT ON COLUMN label.id IS 'id';
COMMENT ON COLUMN label.status IS 'status';
COMMENT ON COLUMN label.name IS 'name';
COMMENT ON COLUMN label.color IS 'color';
COMMENT ON COLUMN label.row_version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN label.created_at IS 'когда строка создана';
COMMENT ON COLUMN label.updated_at IS 'когда строка изменена';
