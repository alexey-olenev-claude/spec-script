-- Миграция 0003: arrays. Сгенерирована specscript evolve; после записи — исходник, можно править руками.
-- Решения (migrations/next.yaml):
-- backfill: { Case.outChannels: "'{}'" }
-- api: { breaking: ["CaseView.allowed: тип изменился"] }

ALTER TABLE kno_case ADD COLUMN tags text[];
ALTER TABLE kno_case ADD COLUMN out_channels text[];
-- case_tags -> kno_case.tags (список — колонкой-массивом)
UPDATE kno_case r SET tags = COALESCE((SELECT array_agg(l.value ORDER BY l.pos) FROM case_tags l WHERE l.case_id = r.id), '{}');
UPDATE kno_case SET out_channels = '{}';
ALTER TABLE kno_case ALTER COLUMN tags SET NOT NULL;
ALTER TABLE kno_case ALTER COLUMN out_channels SET NOT NULL;
COMMENT ON COLUMN kno_case.tags IS 'tags';
COMMENT ON COLUMN kno_case.out_channels IS 'каналы ответа';
ALTER TABLE kno_case ADD CONSTRAINT kno_case_out_channels_check CHECK (out_channels <@ ARRAY['Mail', 'Sms']::text[]);
DROP TABLE case_tags;
