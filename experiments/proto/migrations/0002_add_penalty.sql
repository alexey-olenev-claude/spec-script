-- Миграция 0002: add_penalty. Сгенерирована node src/evolve.ts; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- # Пени за просрочку. Решение человека (пункт 8): у счетов, просроченных к запуску, пени с нуля,
-- # за прошедшие дни не начисляются; перенесённых пеней у существующих замен нет.
-- backfill:
--   Invoice.penalty: "0"
--   Invoice.penaltyLast: "0"
--   Invoice.penaltyCarried: "0"

ALTER TABLE invoices ADD COLUMN penalty bigint;
ALTER TABLE invoices ADD COLUMN penalty_last bigint;
ALTER TABLE invoices ADD COLUMN penalty_date date;
ALTER TABLE invoices ADD COLUMN penalty_carried bigint;
UPDATE invoices SET penalty = 0;
UPDATE invoices SET penalty_last = 0;
UPDATE invoices SET penalty_carried = 0;
ALTER TABLE invoices ALTER COLUMN penalty SET NOT NULL;
ALTER TABLE invoices ALTER COLUMN penalty_last SET NOT NULL;
ALTER TABLE invoices ALTER COLUMN penalty_carried SET NOT NULL;
