-- Миграция 0017: probe. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

CREATE TABLE probe (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT probe_status_check CHECK (status IN ('Active')),
  code text NOT NULL,
  note text,
  n integer NOT NULL,
  m integer,
  day date NOT NULL,
  at timestamptz,
  flag boolean NOT NULL,
  kind text NOT NULL CONSTRAINT probe_kind_check CHECK (kind IN ('Complaint', 'Request')),
  extra jsonb NOT NULL,
  owner_id bigint,
  case_id bigint,
  row_version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE probe IS 'Probe';
COMMENT ON COLUMN probe.id IS 'id';
COMMENT ON COLUMN probe.status IS 'status';
COMMENT ON COLUMN probe.code IS 'code';
COMMENT ON COLUMN probe.note IS 'note';
COMMENT ON COLUMN probe.n IS 'n';
COMMENT ON COLUMN probe.m IS 'm';
COMMENT ON COLUMN probe.day IS 'day';
COMMENT ON COLUMN probe.at IS 'at';
COMMENT ON COLUMN probe.flag IS 'flag';
COMMENT ON COLUMN probe.kind IS 'kind';
COMMENT ON COLUMN probe.extra IS 'extra';
COMMENT ON COLUMN probe.owner_id IS 'ownerId';
COMMENT ON COLUMN probe.case_id IS 'caseId';
COMMENT ON COLUMN probe.row_version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN probe.created_at IS 'когда строка создана';
COMMENT ON COLUMN probe.updated_at IS 'когда строка изменена';
ALTER TABLE probe ADD CONSTRAINT probe_kind_fkey FOREIGN KEY (kind) REFERENCES dict_case_kind(code) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE probe ADD CONSTRAINT probe_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES staff(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE probe ADD CONSTRAINT probe_case_id_fkey FOREIGN KEY (case_id) REFERENCES kno_case(id) ON DELETE RESTRICT DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX idx_probe_kind ON probe (kind);
CREATE INDEX idx_probe_owner_id ON probe (owner_id);
CREATE INDEX idx_probe_case_id ON probe (case_id);
