-- Миграция 0005: task_parent. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- api: { breaking: ["CaseView.allowed: тип изменился"] }

ALTER TABLE task ADD COLUMN parent_task_id bigint;
COMMENT ON COLUMN task.parent_task_id IS 'parentTaskId';
ALTER TABLE task ADD CONSTRAINT task_parent_task_id_fkey FOREIGN KEY (parent_task_id) REFERENCES task(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX idx_task_parent_task_id ON task (parent_task_id);
