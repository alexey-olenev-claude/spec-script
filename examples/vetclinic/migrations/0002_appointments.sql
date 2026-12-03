-- Миграция 0002: appointments. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

CREATE TABLE notification (
  id bigserial PRIMARY KEY,
  seq bigserial NOT NULL,
  recipient text NOT NULL,
  event text NOT NULL,
  text text NOT NULL,
  link text NOT NULL,
  key text NOT NULL,
  withdrawn boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_recipient_seq_idx ON notification (recipient, seq);
CREATE INDEX notification_key_idx ON notification (key);
CREATE TABLE appointment (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT appointment_status_check CHECK (status IN ('Requested', 'Confirmed', 'CheckedIn', 'Completed', 'Cancelled', 'NoShow')),
  number text NOT NULL,
  clinic_id text NOT NULL,
  pet_id bigint NOT NULL,
  owner_id bigint NOT NULL,
  vet_id bigint NOT NULL,
  starts_at timestamptz NOT NULL,
  reason text NOT NULL,
  checked_in_at timestamptz,
  reminded_at timestamptz,
  cancel_reason text,
  version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE appointment IS 'Запись на приём. Запись питомца на приём к врачу филиала. Номер — «ПР-год-номер». У врача на одно время — одна действующая запись. Владелец видит свои записи, персонал — записи своего филиала.';
COMMENT ON COLUMN appointment.id IS 'запись';
COMMENT ON COLUMN appointment.status IS 'статус';
COMMENT ON COLUMN appointment.number IS 'номер';
COMMENT ON COLUMN appointment.clinic_id IS 'филиал';
COMMENT ON COLUMN appointment.pet_id IS 'питомец';
COMMENT ON COLUMN appointment.owner_id IS 'владелец';
COMMENT ON COLUMN appointment.vet_id IS 'врач';
COMMENT ON COLUMN appointment.starts_at IS 'начало';
COMMENT ON COLUMN appointment.reason IS 'причина обращения';
COMMENT ON COLUMN appointment.checked_in_at IS 'пришёл в';
COMMENT ON COLUMN appointment.reminded_at IS 'напоминание отправлено';
COMMENT ON COLUMN appointment.cancel_reason IS 'причина отмены';
COMMENT ON COLUMN appointment.version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN appointment.created_at IS 'когда строка создана';
COMMENT ON COLUMN appointment.updated_at IS 'когда строка изменена';
CREATE OR REPLACE FUNCTION specscript_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'записи таблицы % не удаляются (@noDelete)', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END
$$;
CREATE TRIGGER specscript_no_delete BEFORE DELETE ON appointment FOR EACH ROW EXECUTE FUNCTION specscript_no_delete();
CREATE TRIGGER specscript_no_truncate BEFORE TRUNCATE ON appointment FOR EACH STATEMENT EXECUTE FUNCTION specscript_no_delete();
CREATE UNIQUE INDEX appointment_vet_id_starts_at_key_partial ON appointment (vet_id, starts_at) WHERE status IN ('Requested', 'Confirmed', 'CheckedIn');
CREATE INDEX appointment_clinic_id_starts_at_idx ON appointment (clinic_id, starts_at);
CREATE SEQUENCE appointment_number_seq OWNED BY appointment.number;
ALTER TABLE appointment ADD CONSTRAINT appointment_clinic_id_fk FOREIGN KEY (clinic_id) REFERENCES clinic(code) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE appointment ADD CONSTRAINT appointment_pet_id_fk FOREIGN KEY (pet_id) REFERENCES pet(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE appointment ADD CONSTRAINT appointment_owner_id_fk FOREIGN KEY (owner_id) REFERENCES owner(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE appointment ADD CONSTRAINT appointment_vet_id_fk FOREIGN KEY (vet_id) REFERENCES staff(id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX appointment_clinic_id_idx ON appointment (clinic_id);
CREATE INDEX appointment_pet_id_idx ON appointment (pet_id);
CREATE INDEX appointment_owner_id_idx ON appointment (owner_id);
CREATE INDEX appointment_vet_id_idx ON appointment (vet_id);
CREATE UNIQUE INDEX appointment_number_key ON appointment (number);
