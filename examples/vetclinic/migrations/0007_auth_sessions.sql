-- Миграция 0007: auth_sessions. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- api:
--   breaking: ["способ передать участника изменился: заголовки X-Actor → схемы входа staff, staffSession, owners, ownersSession, dev"]

CREATE TABLE auth_session (
  key text PRIMARY KEY,
  data jsonb NOT NULL,
  until timestamptz NOT NULL
);
CREATE INDEX auth_session_until_idx ON auth_session (until);
