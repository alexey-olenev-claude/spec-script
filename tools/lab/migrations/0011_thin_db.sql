-- Миграция 0011: thin_db. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

DROP FUNCTION IF EXISTS staff_key(text);
DROP FUNCTION IF EXISTS kno_case_key(uuid);
DROP TRIGGER IF EXISTS specscript_no_delete ON dict_case_type;
DROP TRIGGER IF EXISTS specscript_no_truncate ON dict_case_type;
DROP TRIGGER IF EXISTS specscript_no_delete ON dict_case_kind;
DROP TRIGGER IF EXISTS specscript_no_truncate ON dict_case_kind;
DROP TRIGGER IF EXISTS specscript_no_delete ON dict_channel;
DROP TRIGGER IF EXISTS specscript_no_truncate ON dict_channel;
DROP TRIGGER IF EXISTS specscript_journal_rows ON journal;
DROP TRIGGER IF EXISTS specscript_journal_truncate ON journal;
DROP FUNCTION IF EXISTS specscript_journal_immutable();
DROP FUNCTION IF EXISTS specscript_no_delete();
-- права рабочей учётной записи lab_app: удаление — кроме @noDelete, журнал — только чтение и добавление
GRANT USAGE ON SCHEMA lab TO lab_app;
GRANT SELECT, INSERT, UPDATE ON dict_case_type, unit, staff, board, board_member, board_role, task, kno_case, case_unit_ids, work_calendar, work_calendar_holidays, work_calendar_workdays, link, region, period, dict_case_kind, dict_channel, outbox, notification TO lab_app;
GRANT DELETE ON unit, staff, board, board_member, board_role, task, kno_case, case_unit_ids, work_calendar, work_calendar_holidays, work_calendar_workdays, link, region, period, outbox, notification TO lab_app;
REVOKE DELETE, TRUNCATE ON dict_case_type, dict_case_kind, dict_channel FROM lab_app;
GRANT SELECT, INSERT ON journal TO lab_app;
REVOKE UPDATE, DELETE, TRUNCATE ON journal FROM lab_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA lab TO lab_app;
