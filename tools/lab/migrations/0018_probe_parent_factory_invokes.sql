-- Миграция 0018: probe_parent_factory_invokes. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

ALTER TABLE probe ADD COLUMN parent_id bigint;
COMMENT ON COLUMN probe.parent_id IS 'parentId';
ALTER TABLE probe ADD CONSTRAINT probe_parent_id_fkey FOREIGN KEY (parent_id) REFERENCES probe(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX idx_probe_parent_id ON probe (parent_id);
