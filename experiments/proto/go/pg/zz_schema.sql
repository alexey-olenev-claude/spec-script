-- Сгенерировано из out/model.ir.json + profile.yaml. Не редактировать.

CREATE TABLE invoices (
  id text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('Draft', 'Issued', 'PartiallyPaid', 'Overdue', 'Paid', 'Cancelled')),
  due_date date,
  allow_partial boolean NOT NULL,
  paid_amount bigint NOT NULL,
  discount_kind text NOT NULL CHECK (discount_kind IN ('None', 'Amount', 'Percent')),
  discount_value bigint NOT NULL,
  cancel_reason text,
  replaces text,
  replaced_by text,
  version bigint NOT NULL DEFAULT 0
);
CREATE INDEX invoices_replaces_idx ON invoices (replaces);
CREATE INDEX invoices_replaced_by_idx ON invoices (replaced_by);

CREATE TABLE invoice_lines (
  invoice_id text NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  pos integer NOT NULL,
  product text NOT NULL,
  amount bigint NOT NULL,
  PRIMARY KEY (invoice_id, pos)
);

CREATE TABLE payments (
  id text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('Received', 'Applied', 'Rejected')),
  invoice_id text NOT NULL,
  amount bigint NOT NULL,
  version bigint NOT NULL DEFAULT 0
);
CREATE INDEX payments_invoice_id_idx ON payments (invoice_id);

CREATE TABLE refunds (
  id text PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('Requested', 'Completed')),
  payment_id text NOT NULL,
  amount bigint NOT NULL,
  version bigint NOT NULL DEFAULT 0
);
CREATE INDEX refunds_payment_id_idx ON refunds (payment_id);

-- внешние ключи — после всех таблиц; отложенные: агрегаты в транзакции сохраняются в любом порядке
ALTER TABLE invoices ADD CONSTRAINT invoices_replaces_fk FOREIGN KEY (replaces) REFERENCES invoices(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE invoices ADD CONSTRAINT invoices_replaced_by_fk FOREIGN KEY (replaced_by) REFERENCES invoices(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE payments ADD CONSTRAINT payments_invoice_id_fk FOREIGN KEY (invoice_id) REFERENCES invoices(id) DEFERRABLE INITIALLY DEFERRED;
ALTER TABLE refunds ADD CONSTRAINT refunds_payment_id_fk FOREIGN KEY (payment_id) REFERENCES payments(id) DEFERRABLE INITIALLY DEFERRED;

CREATE TABLE outbox (
  id bigserial PRIMARY KEY,
  name text NOT NULL,
  aggregate text NOT NULL,
  aggregate_id text NOT NULL,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
