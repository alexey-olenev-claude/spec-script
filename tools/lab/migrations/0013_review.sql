-- Миграция 0013: review. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- api: { breaking: ["CaseView.allowed: тип изменился"] }

CREATE TABLE review (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT review_status_check CHECK (status IN ('Open', 'Done')),
  case_id bigint NOT NULL,
  score integer NOT NULL,
  started_on date NOT NULL,
  note text,
  reviewer_id bigint,
  row_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE review IS 'L-66: проверка заявки — одна на заявку; хранится колонками в строке заявки (storage.tables.Review.hostedIn).';
COMMENT ON COLUMN review.id IS 'id';
COMMENT ON COLUMN review.status IS 'status';
COMMENT ON COLUMN review.case_id IS 'caseId';
COMMENT ON COLUMN review.score IS 'оценка';
COMMENT ON COLUMN review.started_on IS 'начата';
COMMENT ON COLUMN review.note IS 'вывод';
COMMENT ON COLUMN review.reviewer_id IS 'reviewerId';
COMMENT ON COLUMN review.row_version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN review.created_at IS 'когда строка создана';
COMMENT ON COLUMN review.updated_at IS 'когда строка изменена';
ALTER TABLE task ADD COLUMN review_id bigint;
COMMENT ON COLUMN task.review_id IS 'reviewId';
ALTER TABLE review ADD CONSTRAINT review_case_id_fkey FOREIGN KEY (case_id) REFERENCES kno_case(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE review ADD CONSTRAINT review_reviewer_id_fkey FOREIGN KEY (reviewer_id) REFERENCES staff(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE task ADD CONSTRAINT task_review_id_fkey FOREIGN KEY (review_id) REFERENCES review(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX idx_review_case_id ON review (case_id);
CREATE INDEX idx_review_reviewer_id ON review (reviewer_id);
CREATE INDEX idx_task_review_id ON task (review_id);
CREATE UNIQUE INDEX uidx_review_case_id ON review (case_id);
-- права рабочей учётной записи lab_app: удаление — кроме @noDelete, журнал — только чтение и добавление
DO $$ BEGIN EXECUTE format('GRANT USAGE ON SCHEMA %I TO lab_app', current_schema()); END $$;
GRANT SELECT, INSERT, UPDATE ON dict_case_type, unit, staff, board, board_member, board_role, review, task, kno_case, case_unit_ids, work_calendar, link, region, period, dict_case_kind, dict_channel, outbox, notification TO lab_app;
GRANT DELETE ON unit, staff, board, board_member, board_role, review, task, kno_case, case_unit_ids, work_calendar, link, region, period, outbox, notification TO lab_app;
REVOKE DELETE, TRUNCATE ON dict_case_type, dict_case_kind, dict_channel FROM lab_app;
GRANT SELECT, INSERT ON journal TO lab_app;
REVOKE UPDATE, DELETE, TRUNCATE ON journal FROM lab_app;
DO $$ BEGIN EXECUTE format('GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA %I TO lab_app', current_schema()); END $$;
