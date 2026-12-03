-- Миграция 0006: journal_request_key. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

ALTER TABLE journal ADD COLUMN request_key text;
CREATE INDEX journal_request_key_idx ON journal (request_key);
