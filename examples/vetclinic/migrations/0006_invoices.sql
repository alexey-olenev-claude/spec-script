-- Миграция 0006: invoices. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- api:
--   breaking: ["VisitView.serviceCodes: тип изменился"]

CREATE TABLE invoice (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  external_uuid uuid NOT NULL,
  status text NOT NULL CONSTRAINT invoice_status_check CHECK (status IN ('Issued', 'PartiallyPaid', 'Paid', 'Cancelled', 'Refunded')),
  number text NOT NULL,
  visit_id bigint NOT NULL,
  clinic_id text NOT NULL,
  pet_id bigint NOT NULL,
  owner_id bigint NOT NULL,
  total bigint NOT NULL,
  paid bigint NOT NULL,
  issued_at timestamptz NOT NULL,
  insurance_policy text,
  cancel_reason text,
  refund_reason text,
  version bigint NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE invoice IS 'Счёт. Счёт владельцу за приём — по услугам прейскуранта, отмеченным на приёме, без скидок. Оплачивают частями: наличными, картой, страховкой (один раз на счёт); больше суммы счёта заплатить нельзя. Номер — «СЧ-год-номер», наружу — UUID.';
COMMENT ON COLUMN invoice.external_uuid IS 'внешний идентификатор (UUIDv7): его получают другие системы';
COMMENT ON COLUMN invoice.status IS 'статус';
COMMENT ON COLUMN invoice.number IS 'номер';
COMMENT ON COLUMN invoice.visit_id IS 'приём';
COMMENT ON COLUMN invoice.clinic_id IS 'филиал';
COMMENT ON COLUMN invoice.pet_id IS 'питомец';
COMMENT ON COLUMN invoice.owner_id IS 'владелец';
COMMENT ON COLUMN invoice.total IS 'сумма, коп.';
COMMENT ON COLUMN invoice.paid IS 'оплачено, коп.';
COMMENT ON COLUMN invoice.issued_at IS 'выставлен';
COMMENT ON COLUMN invoice.insurance_policy IS 'страховой полис';
COMMENT ON COLUMN invoice.cancel_reason IS 'причина отмены';
COMMENT ON COLUMN invoice.refund_reason IS 'причина возврата';
COMMENT ON COLUMN invoice.version IS 'номер изменения строки (оптимистичная блокировка)';
COMMENT ON COLUMN invoice.created_at IS 'когда строка создана';
COMMENT ON COLUMN invoice.updated_at IS 'когда строка изменена';
CREATE OR REPLACE FUNCTION invoice_key(u uuid) RETURNS bigint LANGUAGE plpgsql STABLE AS $$
DECLARE k bigint;
BEGIN
  IF u IS NULL THEN RETURN NULL; END IF;
  SELECT id INTO k FROM invoice WHERE external_uuid = u;
  IF k IS NULL THEN RAISE EXCEPTION 'нет записи invoice с external_uuid %', u USING ERRCODE = 'foreign_key_violation'; END IF;
  RETURN k;
END
$$;
CREATE TABLE invoice_lines (
  invoice_id bigint NOT NULL REFERENCES invoice(id) ON DELETE CASCADE,
  pos integer NOT NULL,
  service_code text NOT NULL,
  title text NOT NULL,
  price bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (invoice_id, pos)
);
COMMENT ON TABLE invoice_lines IS 'Счёт: строки';
COMMENT ON COLUMN invoice_lines.service_code IS 'услуга';
COMMENT ON COLUMN invoice_lines.title IS 'название';
COMMENT ON COLUMN invoice_lines.price IS 'цена, коп.';
COMMENT ON COLUMN invoice_lines.invoice_id IS 'агрегат, которому принадлежит строка списка';
COMMENT ON COLUMN invoice_lines.pos IS 'порядок в списке';
COMMENT ON COLUMN invoice_lines.created_at IS 'когда строка создана';
COMMENT ON COLUMN invoice_lines.updated_at IS 'когда строка изменена';
CREATE TABLE invoice_payments (
  invoice_id bigint NOT NULL REFERENCES invoice(id) ON DELETE CASCADE,
  pos integer NOT NULL,
  method text NOT NULL CONSTRAINT invoice_payments_method_check CHECK (method IN ('Cash', 'Card', 'Insurance')),
  amount bigint NOT NULL,
  paid_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (invoice_id, pos)
);
COMMENT ON TABLE invoice_payments IS 'Счёт: платежи';
COMMENT ON COLUMN invoice_payments.method IS 'способ';
COMMENT ON COLUMN invoice_payments.amount IS 'сумма, коп.';
COMMENT ON COLUMN invoice_payments.paid_at IS 'когда';
COMMENT ON COLUMN invoice_payments.invoice_id IS 'агрегат, которому принадлежит строка списка';
COMMENT ON COLUMN invoice_payments.pos IS 'порядок в списке';
COMMENT ON COLUMN invoice_payments.created_at IS 'когда строка создана';
COMMENT ON COLUMN invoice_payments.updated_at IS 'когда строка изменена';
ALTER TABLE visit ADD COLUMN invoice_id bigint;
COMMENT ON COLUMN visit.invoice_id IS 'счёт';
CREATE OR REPLACE FUNCTION specscript_no_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'записи таблицы % не удаляются (@noDelete)', TG_TABLE_NAME USING ERRCODE = 'restrict_violation';
END
$$;
CREATE TRIGGER specscript_no_delete BEFORE DELETE ON invoice FOR EACH ROW EXECUTE FUNCTION specscript_no_delete();
CREATE TRIGGER specscript_no_truncate BEFORE TRUNCATE ON invoice FOR EACH STATEMENT EXECUTE FUNCTION specscript_no_delete();
CREATE SEQUENCE invoice_number_seq OWNED BY invoice.number;
ALTER TABLE invoice ADD CONSTRAINT invoice_visit_id_fk FOREIGN KEY (visit_id) REFERENCES visit(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE invoice ADD CONSTRAINT invoice_clinic_id_fk FOREIGN KEY (clinic_id) REFERENCES clinic(code) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE invoice ADD CONSTRAINT invoice_pet_id_fk FOREIGN KEY (pet_id) REFERENCES pet(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE invoice ADD CONSTRAINT invoice_owner_id_fk FOREIGN KEY (owner_id) REFERENCES owner(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE visit ADD CONSTRAINT visit_invoice_id_fk FOREIGN KEY (invoice_id) REFERENCES invoice(id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX invoice_visit_id_idx ON invoice (visit_id);
CREATE INDEX invoice_clinic_id_idx ON invoice (clinic_id);
CREATE INDEX invoice_pet_id_idx ON invoice (pet_id);
CREATE INDEX invoice_owner_id_idx ON invoice (owner_id);
CREATE INDEX visit_invoice_id_idx ON visit (invoice_id);
CREATE UNIQUE INDEX invoice_number_key ON invoice (number);
CREATE UNIQUE INDEX invoice_external_uuid_key ON invoice (external_uuid);
