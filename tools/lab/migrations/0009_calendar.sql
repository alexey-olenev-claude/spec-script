-- Миграция 0009: calendar. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- api: { breaking: ["CaseView.allowed: тип изменился"] }

CREATE TABLE work_calendar (
  year text PRIMARY KEY,
  status text NOT NULL CONSTRAINT work_calendar_status_check CHECK (status IN ('Active')),
  row_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE work_calendar IS 'Производственный календарь года: id — год. L-61: правило с рабочими днями — и в allowed.';
COMMENT ON COLUMN work_calendar.year IS 'год';
COMMENT ON COLUMN work_calendar.status IS 'status';
COMMENT ON COLUMN work_calendar.row_version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN work_calendar.created_at IS 'когда строка создана';
COMMENT ON COLUMN work_calendar.updated_at IS 'когда строка изменена';
CREATE TABLE work_calendar_holidays (
  work_calendar_id text NOT NULL REFERENCES work_calendar(year) ON DELETE CASCADE,
  pos integer NOT NULL,
  value date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (work_calendar_id, pos)
);
COMMENT ON TABLE work_calendar_holidays IS 'WorkCalendar: holidays';
COMMENT ON COLUMN work_calendar_holidays.value IS 'holidays';
COMMENT ON COLUMN work_calendar_holidays.work_calendar_id IS 'агрегат, которому принадлежит строка списка';
COMMENT ON COLUMN work_calendar_holidays.pos IS 'порядок в списке';
COMMENT ON COLUMN work_calendar_holidays.created_at IS 'когда строка создана';
COMMENT ON COLUMN work_calendar_holidays.updated_at IS 'когда строка изменена';
CREATE TABLE work_calendar_workdays (
  work_calendar_id text NOT NULL REFERENCES work_calendar(year) ON DELETE CASCADE,
  pos integer NOT NULL,
  value date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (work_calendar_id, pos)
);
COMMENT ON TABLE work_calendar_workdays IS 'WorkCalendar: workdays';
COMMENT ON COLUMN work_calendar_workdays.value IS 'workdays';
COMMENT ON COLUMN work_calendar_workdays.work_calendar_id IS 'агрегат, которому принадлежит строка списка';
COMMENT ON COLUMN work_calendar_workdays.pos IS 'порядок в списке';
COMMENT ON COLUMN work_calendar_workdays.created_at IS 'когда строка создана';
COMMENT ON COLUMN work_calendar_workdays.updated_at IS 'когда строка изменена';
