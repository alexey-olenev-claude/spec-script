-- Миграция 0008: int_widths. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

ALTER TABLE dict_case_type ALTER COLUMN sort_order TYPE integer;
ALTER TABLE dict_case_type ALTER COLUMN sort_order SET DEFAULT 0;
ALTER TABLE dict_case_kind ALTER COLUMN sort_order TYPE integer;
ALTER TABLE dict_case_kind ALTER COLUMN sort_order SET DEFAULT 0;
ALTER TABLE dict_case_kind ALTER COLUMN level TYPE smallint;
ALTER TABLE dict_channel ALTER COLUMN sort_order TYPE integer;
ALTER TABLE dict_channel ALTER COLUMN sort_order SET DEFAULT 0;
