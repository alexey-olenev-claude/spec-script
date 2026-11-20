-- Миграция 0003: add_invoice_mail. Сгенерирована node src/evolve.ts; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- # Отправка счёта клиенту. Решение человека: счета, выставленные до запуска отправки, считаются отправленными
-- # (переданы клиенту иначе); у черновиков отправки нет. Email старым счетам не заполняется —
-- # его указывают при замене или повторной отправке.
-- backfill:
--   Invoice.mailStatus: "CASE WHEN status = 'Draft' THEN 'None' ELSE 'Sent' END"

ALTER TABLE invoices ADD COLUMN email text;
ALTER TABLE invoices ADD COLUMN mail_status text;
ALTER TABLE invoices ADD COLUMN mail_error text;
UPDATE invoices SET mail_status = CASE WHEN status = 'Draft' THEN 'None' ELSE 'Sent' END;
ALTER TABLE invoices ALTER COLUMN mail_status SET NOT NULL;
ALTER TABLE invoices ADD CONSTRAINT invoices_mail_status_check CHECK (mail_status IN ('None', 'Sending', 'Sent', 'Failed'));
