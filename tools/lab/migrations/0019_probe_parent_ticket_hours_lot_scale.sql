-- Миграция 0019: probe_parent_ticket_hours_lot_scale. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

CREATE TABLE ticket (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT ticket_status_check CHECK (status IN ('New', 'Allocated', 'Closed')),
  name text NOT NULL,
  short_name text NOT NULL,
  deadline_at timestamptz,
  allocated_at timestamptz,
  reminded_at timestamptz,
  hours_spent integer,
  row_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE ticket IS 'Обращение';
COMMENT ON COLUMN ticket.id IS 'id';
COMMENT ON COLUMN ticket.status IS 'status';
COMMENT ON COLUMN ticket.name IS 'наименование';
COMMENT ON COLUMN ticket.short_name IS 'краткое наименование';
COMMENT ON COLUMN ticket.deadline_at IS 'срок';
COMMENT ON COLUMN ticket.allocated_at IS 'выделено';
COMMENT ON COLUMN ticket.reminded_at IS 'напомнено';
COMMENT ON COLUMN ticket.hours_spent IS 'рабочих часов в работе';
COMMENT ON COLUMN ticket.row_version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN ticket.created_at IS 'когда строка создана';
COMMENT ON COLUMN ticket.updated_at IS 'когда строка изменена';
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
ALTER TABLE probe ADD COLUMN parent_id bigint;
COMMENT ON COLUMN probe.parent_id IS 'parentId';
ALTER TABLE probe ADD CONSTRAINT probe_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES probe(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX idx_probe_parent_id ON probe (parent_id);
