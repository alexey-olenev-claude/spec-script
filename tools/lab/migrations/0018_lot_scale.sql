-- Миграция 0018: lot_scale. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

CREATE TABLE lot (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT lot_status_check CHECK (status IN ('Open', 'Shipped')),
  wagons integer NOT NULL,
  norm bigint NOT NULL,
  tons bigint NOT NULL,
  moisture integer,
  price bigint NOT NULL,
  row_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE lot IS 'Партия груза: числа с фиксированной точкой — вес в сотых тонны (6000 = 60,00 т), влажность в десятых процента. Хранятся и считаются целыми: вес партии — вагоны × норма вагона (норма уже в сотых).';
COMMENT ON COLUMN lot.id IS 'id';
COMMENT ON COLUMN lot.status IS 'status';
COMMENT ON COLUMN lot.wagons IS 'вагонов';
COMMENT ON COLUMN lot.norm IS 'норма вагона (т); хранится целым: значение × 100';
COMMENT ON COLUMN lot.tons IS 'вес (т); хранится целым: значение × 100';
COMMENT ON COLUMN lot.moisture IS 'влажность (%); хранится целым: значение × 10';
COMMENT ON COLUMN lot.price IS 'цена за тонну (коп.)';
COMMENT ON COLUMN lot.row_version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN lot.created_at IS 'когда строка создана';
COMMENT ON COLUMN lot.updated_at IS 'когда строка изменена';
