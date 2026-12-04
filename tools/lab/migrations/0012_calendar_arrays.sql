-- Миграция 0012: calendar_arrays. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- backfill: { WorkCalendar.shortHours: "'{}'" }
-- api: { breaking: ["PublishYearRequest.shortHours: новое обязательное поле запроса"] }

ALTER TABLE work_calendar ADD COLUMN holidays date[];
ALTER TABLE work_calendar ADD COLUMN workdays date[];
ALTER TABLE work_calendar ADD COLUMN short_hours integer[];
-- work_calendar_holidays -> work_calendar.holidays (список — колонкой-массивом)
UPDATE work_calendar r SET holidays = COALESCE((SELECT array_agg(l.value ORDER BY l.pos) FROM work_calendar_holidays l WHERE l.work_calendar_id = r.year), '{}');
-- work_calendar_workdays -> work_calendar.workdays (список — колонкой-массивом)
UPDATE work_calendar r SET workdays = COALESCE((SELECT array_agg(l.value ORDER BY l.pos) FROM work_calendar_workdays l WHERE l.work_calendar_id = r.year), '{}');
UPDATE work_calendar SET short_hours = '{}';
ALTER TABLE work_calendar ALTER COLUMN holidays SET NOT NULL;
ALTER TABLE work_calendar ALTER COLUMN workdays SET NOT NULL;
ALTER TABLE work_calendar ALTER COLUMN short_hours SET NOT NULL;
COMMENT ON COLUMN work_calendar.holidays IS 'holidays';
COMMENT ON COLUMN work_calendar.workdays IS 'workdays';
COMMENT ON COLUMN work_calendar.short_hours IS 'часы сокращённых дней';
DROP TABLE work_calendar_workdays;
DROP TABLE work_calendar_holidays;
-- права рабочей учётной записи lab_app: удаление — кроме @noDelete, журнал — только чтение и добавление
DO $$ BEGIN EXECUTE format('GRANT USAGE ON SCHEMA %I TO lab_app', current_schema()); END $$;
GRANT SELECT, INSERT, UPDATE ON dict_case_type, unit, staff, board, board_member, board_role, task, kno_case, case_unit_ids, work_calendar, link, region, period, dict_case_kind, dict_channel, outbox, notification TO lab_app;
GRANT DELETE ON unit, staff, board, board_member, board_role, task, kno_case, case_unit_ids, work_calendar, link, region, period, outbox, notification TO lab_app;
REVOKE DELETE, TRUNCATE ON dict_case_type, dict_case_kind, dict_channel FROM lab_app;
GRANT SELECT, INSERT ON journal TO lab_app;
REVOKE UPDATE, DELETE, TRUNCATE ON journal FROM lab_app;
DO $$ BEGIN EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO lab_app', current_schema()); END $$;
