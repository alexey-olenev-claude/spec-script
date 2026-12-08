-- Миграция 0018: ticket_hours. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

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
