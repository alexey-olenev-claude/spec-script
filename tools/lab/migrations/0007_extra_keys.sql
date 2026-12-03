-- Миграция 0007: extra_keys. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

ALTER TABLE kno_case DROP CONSTRAINT kno_case_case_type_code_fkey;
ALTER TABLE kno_case DROP CONSTRAINT kno_case_out_channel_fkey;
ALTER TABLE kno_case DROP CONSTRAINT kno_case_out_channel_check;
DROP INDEX IF EXISTS idx_kno_case_case_type_code;
DROP INDEX IF EXISTS idx_kno_case_out_channel;
ALTER TABLE task ADD COLUMN attrs jsonb NOT NULL DEFAULT '{}';
-- task.note -> attrs->'note' (поле — ключом)
UPDATE task SET attrs = attrs || jsonb_build_object('note', note) WHERE note IS NOT NULL;
-- task.version -> attrs->'version' (поле — ключом)
UPDATE task SET attrs = attrs || jsonb_build_object('version', version) WHERE version IS NOT NULL;
-- kno_case.closed_at -> extra->'closed_at' (поле — ключом)
UPDATE kno_case SET extra = extra || jsonb_build_object('closed_at', to_char(closed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) WHERE closed_at IS NOT NULL;
-- kno_case.closed_minutes -> extra->'closed_minutes' (поле — ключом)
UPDATE kno_case SET extra = extra || jsonb_build_object('closed_minutes', closed_minutes) WHERE closed_minutes IS NOT NULL;
-- kno_case.deadline_at -> extra->'deadline_at' (поле — ключом)
UPDATE kno_case SET extra = extra || jsonb_build_object('deadline_at', to_char(deadline_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) WHERE deadline_at IS NOT NULL;
-- kno_case.case_type_code -> extra->'case_type_code' (поле — ключом)
UPDATE kno_case SET extra = extra || jsonb_build_object('case_type_code', case_type_code) WHERE case_type_code IS NOT NULL;
-- kno_case.out_channel -> extra->'out_channel' (поле — ключом)
UPDATE kno_case SET extra = extra || jsonb_build_object('out_channel', out_channel) WHERE out_channel IS NOT NULL;
ALTER TABLE task ALTER COLUMN attrs DROP DEFAULT;
COMMENT ON COLUMN task.attrs IS 'поля агрегата ключами (значения — как в API)';
CREATE INDEX idx_kno_case_deadline_at ON kno_case ((extra->>'deadline_at'));
ALTER TABLE task DROP COLUMN note;
ALTER TABLE task DROP COLUMN version;
ALTER TABLE kno_case DROP COLUMN closed_at;
ALTER TABLE kno_case DROP COLUMN closed_minutes;
ALTER TABLE kno_case DROP COLUMN deadline_at;
ALTER TABLE kno_case DROP COLUMN case_type_code;
ALTER TABLE kno_case DROP COLUMN out_channel;
