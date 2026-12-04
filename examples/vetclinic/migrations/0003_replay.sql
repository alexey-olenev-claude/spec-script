-- Миграция 0003: replay. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

CREATE UNIQUE INDEX journal_request_key_ok ON journal (request_key) WHERE outcome = 'ok';
