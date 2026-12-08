-- Миграция 0005: visits. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- api:
--   breaking: ["AppointmentView.allowed: тип изменился"]

CREATE TABLE dict_diagnosis (
  code text PRIMARY KEY,
  is_active boolean NOT NULL DEFAULT TRUE,
  title text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  description text,
  valid_from date,
  valid_to date,
  version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE dict_diagnosis IS 'Диагноз. Диагноз — значения добавляет администратор сети. Код — латиницей: otitis, dermatitis.';
COMMENT ON COLUMN dict_diagnosis.code IS 'код';
COMMENT ON COLUMN dict_diagnosis.is_active IS 'действует';
COMMENT ON COLUMN dict_diagnosis.title IS 'название';
COMMENT ON COLUMN dict_diagnosis.sort_order IS 'порядок';
COMMENT ON COLUMN dict_diagnosis.description IS 'описание';
COMMENT ON COLUMN dict_diagnosis.valid_from IS 'действует с';
COMMENT ON COLUMN dict_diagnosis.valid_to IS 'действует по';
COMMENT ON COLUMN dict_diagnosis.version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN dict_diagnosis.created_at IS 'когда строка создана';
COMMENT ON COLUMN dict_diagnosis.updated_at IS 'когда строка изменена';
CREATE TABLE dict_vaccine (
  code text PRIMARY KEY,
  is_active boolean NOT NULL DEFAULT TRUE,
  title text NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  description text,
  valid_from date,
  valid_to date,
  version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE dict_vaccine IS 'Вакцина. Вакцина — значения добавляет администратор сети. Код — латиницей: rabies, dhpp.';
COMMENT ON COLUMN dict_vaccine.code IS 'код';
COMMENT ON COLUMN dict_vaccine.is_active IS 'действует';
COMMENT ON COLUMN dict_vaccine.title IS 'название';
COMMENT ON COLUMN dict_vaccine.sort_order IS 'порядок';
COMMENT ON COLUMN dict_vaccine.description IS 'описание';
COMMENT ON COLUMN dict_vaccine.valid_from IS 'действует с';
COMMENT ON COLUMN dict_vaccine.valid_to IS 'действует по';
COMMENT ON COLUMN dict_vaccine.version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN dict_vaccine.created_at IS 'когда строка создана';
COMMENT ON COLUMN dict_vaccine.updated_at IS 'когда строка изменена';
CREATE TABLE visit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT visit_status_check CHECK (status IN ('InProgress', 'Completed')),
  appointment_id bigint NOT NULL,
  clinic_id text NOT NULL,
  pet_id bigint NOT NULL,
  owner_id bigint NOT NULL,
  vet_id bigint NOT NULL,
  started_at timestamptz NOT NULL,
  examination text,
  diagnosis_code text,
  completed_at timestamptz,
  version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE visit IS 'Приём. Приём пришедшего питомца: осмотр, диагноз, назначения, оказанные услуги и прививки. Начинает его врач филиала из записи; завершает — тоже врач филиала, после осмотра: запись на приём тогда завершается.';
COMMENT ON COLUMN visit.id IS 'приём';
COMMENT ON COLUMN visit.status IS 'статус';
COMMENT ON COLUMN visit.appointment_id IS 'запись';
COMMENT ON COLUMN visit.clinic_id IS 'филиал';
COMMENT ON COLUMN visit.pet_id IS 'питомец';
COMMENT ON COLUMN visit.owner_id IS 'владелец';
COMMENT ON COLUMN visit.vet_id IS 'врач';
COMMENT ON COLUMN visit.started_at IS 'начат';
COMMENT ON COLUMN visit.examination IS 'осмотр. Что врач увидел на осмотре — свободным текстом.';
COMMENT ON COLUMN visit.diagnosis_code IS 'диагноз';
COMMENT ON COLUMN visit.completed_at IS 'завершён';
COMMENT ON COLUMN visit.version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN visit.created_at IS 'когда строка создана';
COMMENT ON COLUMN visit.updated_at IS 'когда строка изменена';
CREATE TABLE visit_prescriptions (
  visit_id bigint NOT NULL REFERENCES visit(id) ON DELETE CASCADE,
  pos integer NOT NULL,
  drug text NOT NULL,
  dosage text NOT NULL,
  days integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (visit_id, pos)
);
COMMENT ON TABLE visit_prescriptions IS 'Приём: назначения';
COMMENT ON COLUMN visit_prescriptions.drug IS 'препарат';
COMMENT ON COLUMN visit_prescriptions.dosage IS 'как принимать';
COMMENT ON COLUMN visit_prescriptions.days IS 'дней';
COMMENT ON COLUMN visit_prescriptions.visit_id IS 'агрегат, которому принадлежит строка списка';
COMMENT ON COLUMN visit_prescriptions.pos IS 'порядок в списке';
COMMENT ON COLUMN visit_prescriptions.created_at IS 'когда строка создана';
COMMENT ON COLUMN visit_prescriptions.updated_at IS 'когда строка изменена';
CREATE TABLE visit_service_codes (
  visit_id bigint NOT NULL REFERENCES visit(id) ON DELETE CASCADE,
  pos integer NOT NULL,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (visit_id, pos)
);
COMMENT ON TABLE visit_service_codes IS 'Приём: услуги';
COMMENT ON COLUMN visit_service_codes.value IS 'услуги. Услуги прейскуранта, оказанные на приёме: по ним выставляется счёт.';
COMMENT ON COLUMN visit_service_codes.visit_id IS 'агрегат, которому принадлежит строка списка';
COMMENT ON COLUMN visit_service_codes.pos IS 'порядок в списке';
COMMENT ON COLUMN visit_service_codes.created_at IS 'когда строка создана';
COMMENT ON COLUMN visit_service_codes.updated_at IS 'когда строка изменена';
CREATE TABLE visit_vaccine_codes (
  visit_id bigint NOT NULL REFERENCES visit(id) ON DELETE CASCADE,
  pos integer NOT NULL,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (visit_id, pos)
);
COMMENT ON TABLE visit_vaccine_codes IS 'Приём: прививки';
COMMENT ON COLUMN visit_vaccine_codes.value IS 'прививки';
COMMENT ON COLUMN visit_vaccine_codes.visit_id IS 'агрегат, которому принадлежит строка списка';
COMMENT ON COLUMN visit_vaccine_codes.pos IS 'порядок в списке';
COMMENT ON COLUMN visit_vaccine_codes.created_at IS 'когда строка создана';
COMMENT ON COLUMN visit_vaccine_codes.updated_at IS 'когда строка изменена';
CREATE TABLE vaccination (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  status text NOT NULL CONSTRAINT vaccination_status_check CHECK (status IN ('Active', 'Overdue', 'Renewed')),
  pet_id bigint NOT NULL,
  owner_id bigint NOT NULL,
  clinic_id text NOT NULL,
  visit_id bigint NOT NULL,
  vaccine_code text NOT NULL,
  given_on date NOT NULL,
  due_on date NOT NULL,
  reminded_soon_at timestamptz,
  reminded_due_at timestamptz,
  version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE vaccination IS 'Прививка. Прививка питомца, сделанная на приёме. Срок следующей — дата прививки плюс интервал по виду животного (календарные дни). Владельцу напоминают за 7 дней до срока и в день срока.';
COMMENT ON COLUMN vaccination.id IS 'прививка';
COMMENT ON COLUMN vaccination.status IS 'статус';
COMMENT ON COLUMN vaccination.pet_id IS 'питомец';
COMMENT ON COLUMN vaccination.owner_id IS 'владелец';
COMMENT ON COLUMN vaccination.clinic_id IS 'филиал';
COMMENT ON COLUMN vaccination.visit_id IS 'приём';
COMMENT ON COLUMN vaccination.vaccine_code IS 'вакцина';
COMMENT ON COLUMN vaccination.given_on IS 'сделана';
COMMENT ON COLUMN vaccination.due_on IS 'срок следующей';
COMMENT ON COLUMN vaccination.reminded_soon_at IS 'напомнили за неделю';
COMMENT ON COLUMN vaccination.reminded_due_at IS 'напомнили в срок';
COMMENT ON COLUMN vaccination.version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN vaccination.created_at IS 'когда строка создана';
COMMENT ON COLUMN vaccination.updated_at IS 'когда строка изменена';
ALTER TABLE appointment ADD COLUMN visit_id bigint;
COMMENT ON COLUMN appointment.visit_id IS 'приём';
CREATE OR REPLACE FUNCTION specscript_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'записи таблицы % не удаляются (@noDelete)', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END
$$;
CREATE TRIGGER specscript_no_delete BEFORE DELETE ON dict_diagnosis FOR EACH ROW EXECUTE FUNCTION specscript_no_delete();
CREATE TRIGGER specscript_no_truncate BEFORE TRUNCATE ON dict_diagnosis FOR EACH STATEMENT EXECUTE FUNCTION specscript_no_delete();
CREATE OR REPLACE FUNCTION specscript_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'записи таблицы % не удаляются (@noDelete)', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END
$$;
CREATE TRIGGER specscript_no_delete BEFORE DELETE ON dict_vaccine FOR EACH ROW EXECUTE FUNCTION specscript_no_delete();
CREATE TRIGGER specscript_no_truncate BEFORE TRUNCATE ON dict_vaccine FOR EACH STATEMENT EXECUTE FUNCTION specscript_no_delete();
CREATE OR REPLACE FUNCTION specscript_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'записи таблицы % не удаляются (@noDelete)', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END
$$;
CREATE TRIGGER specscript_no_delete BEFORE DELETE ON visit FOR EACH ROW EXECUTE FUNCTION specscript_no_delete();
CREATE TRIGGER specscript_no_truncate BEFORE TRUNCATE ON visit FOR EACH STATEMENT EXECUTE FUNCTION specscript_no_delete();
CREATE OR REPLACE FUNCTION specscript_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'записи таблицы % не удаляются (@noDelete)', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END
$$;
CREATE TRIGGER specscript_no_delete BEFORE DELETE ON vaccination FOR EACH ROW EXECUTE FUNCTION specscript_no_delete();
CREATE TRIGGER specscript_no_truncate BEFORE TRUNCATE ON vaccination FOR EACH STATEMENT EXECUTE FUNCTION specscript_no_delete();
ALTER TABLE visit ADD CONSTRAINT visit_appointment_id_fk FOREIGN KEY (appointment_id) REFERENCES appointment(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE visit ADD CONSTRAINT visit_clinic_id_fk FOREIGN KEY (clinic_id) REFERENCES clinic(code) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE visit ADD CONSTRAINT visit_pet_id_fk FOREIGN KEY (pet_id) REFERENCES pet(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE visit ADD CONSTRAINT visit_owner_id_fk FOREIGN KEY (owner_id) REFERENCES owner(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE visit ADD CONSTRAINT visit_vet_id_fk FOREIGN KEY (vet_id) REFERENCES staff(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE visit ADD CONSTRAINT visit_diagnosis_code_fk FOREIGN KEY (diagnosis_code) REFERENCES dict_diagnosis(code) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE vaccination ADD CONSTRAINT vaccination_pet_id_fk FOREIGN KEY (pet_id) REFERENCES pet(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE vaccination ADD CONSTRAINT vaccination_owner_id_fk FOREIGN KEY (owner_id) REFERENCES owner(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE vaccination ADD CONSTRAINT vaccination_clinic_id_fk FOREIGN KEY (clinic_id) REFERENCES clinic(code) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE vaccination ADD CONSTRAINT vaccination_visit_id_fk FOREIGN KEY (visit_id) REFERENCES visit(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE vaccination ADD CONSTRAINT vaccination_vaccine_code_fk FOREIGN KEY (vaccine_code) REFERENCES dict_vaccine(code) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE appointment ADD CONSTRAINT appointment_visit_id_fk FOREIGN KEY (visit_id) REFERENCES visit(id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX visit_appointment_id_idx ON visit (appointment_id);
CREATE INDEX visit_clinic_id_idx ON visit (clinic_id);
CREATE INDEX visit_pet_id_idx ON visit (pet_id);
CREATE INDEX visit_owner_id_idx ON visit (owner_id);
CREATE INDEX visit_vet_id_idx ON visit (vet_id);
CREATE INDEX visit_diagnosis_code_idx ON visit (diagnosis_code);
CREATE INDEX vaccination_pet_id_idx ON vaccination (pet_id);
CREATE INDEX vaccination_owner_id_idx ON vaccination (owner_id);
CREATE INDEX vaccination_clinic_id_idx ON vaccination (clinic_id);
CREATE INDEX vaccination_visit_id_idx ON vaccination (visit_id);
CREATE INDEX vaccination_vaccine_code_idx ON vaccination (vaccine_code);
CREATE INDEX appointment_visit_id_idx ON appointment (visit_id);
