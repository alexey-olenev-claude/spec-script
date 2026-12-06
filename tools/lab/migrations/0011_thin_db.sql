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
