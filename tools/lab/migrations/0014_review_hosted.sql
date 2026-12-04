-- Миграция 0014: review_hosted. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

ALTER TABLE review DROP CONSTRAINT review_case_id_fkey;
ALTER TABLE review DROP CONSTRAINT review_reviewer_id_fkey;
ALTER TABLE task DROP CONSTRAINT task_review_id_fkey;
ALTER TABLE review DROP CONSTRAINT review_status_check;
DROP INDEX IF EXISTS idx_review_case_id;
DROP INDEX IF EXISTS idx_review_reviewer_id;
DROP INDEX IF EXISTS uidx_review_case_id;
ALTER TABLE kno_case ADD COLUMN review_id bigint;
ALTER TABLE kno_case ADD COLUMN review_status text;
ALTER TABLE kno_case ADD COLUMN review_score integer;
ALTER TABLE kno_case ADD COLUMN review_started_on date;
ALTER TABLE kno_case ADD COLUMN review_note text;
ALTER TABLE kno_case ADD COLUMN review_reviewer_id bigint;
ALTER TABLE kno_case ADD COLUMN review_version bigint NOT NULL DEFAULT 0;
CREATE SEQUENCE IF NOT EXISTS kno_case_review_id_seq OWNED BY kno_case.review_id;
CREATE UNIQUE INDEX uidx_kno_case_review_id ON kno_case (review_id);
-- review -> колонки review_* в kno_case (Review хранится в строке Case)
UPDATE kno_case h SET review_id = g.id, review_status = g.status, review_score = g.score, review_started_on = g.started_on, review_note = g.note, review_reviewer_id = g.reviewer_id, review_version = g.row_version FROM review g WHERE h.id = g.case_id;
SELECT setval('kno_case_review_id_seq', COALESCE((SELECT max(review_id) FROM kno_case), 0) + 1, false);
COMMENT ON COLUMN kno_case.review_id IS 'id';
COMMENT ON COLUMN kno_case.review_status IS 'status';
COMMENT ON COLUMN kno_case.review_score IS 'оценка';
COMMENT ON COLUMN kno_case.review_started_on IS 'начата';
COMMENT ON COLUMN kno_case.review_note IS 'вывод';
COMMENT ON COLUMN kno_case.review_reviewer_id IS 'reviewerId';
ALTER TABLE kno_case ADD CONSTRAINT kno_case_review_score_present CHECK (review_status IS NULL OR review_score IS NOT NULL);
ALTER TABLE kno_case ADD CONSTRAINT kno_case_review_started_on_present CHECK (review_status IS NULL OR review_started_on IS NOT NULL);
ALTER TABLE kno_case ADD CONSTRAINT kno_case_review_status_check CHECK (review_status IN ('Open', 'Done'));
ALTER TABLE kno_case ADD CONSTRAINT kno_case_review_reviewer_id_fkey FOREIGN KEY (review_reviewer_id) REFERENCES staff(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE task ADD CONSTRAINT task_review_id_fkey FOREIGN KEY (review_id) REFERENCES kno_case(review_id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX idx_kno_case_review_reviewer_id ON kno_case (review_reviewer_id);
DROP TABLE review CASCADE;
-- права рабочей учётной записи lab_app: удаление — кроме @noDelete, журнал — только чтение и добавление
DO $$ BEGIN EXECUTE format('GRANT USAGE ON SCHEMA %I TO lab_app', current_schema()); END $$;
GRANT SELECT, INSERT, UPDATE ON dict_case_type, unit, staff, board, board_member, board_role, kno_case, task, case_unit_ids, work_calendar, link, region, period, dict_case_kind, dict_channel, outbox, notification TO lab_app;
GRANT DELETE ON unit, staff, board, board_member, board_role, kno_case, task, case_unit_ids, work_calendar, link, region, period, outbox, notification TO lab_app;
REVOKE DELETE, TRUNCATE ON dict_case_type, dict_case_kind, dict_channel FROM lab_app;
GRANT SELECT, INSERT ON journal TO lab_app;
REVOKE UPDATE, DELETE, TRUNCATE ON journal FROM lab_app;
DO $$ BEGIN EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO lab_app', current_schema()); END $$;
