-- Миграция 0025: case_types. Начальные строки справочников из CaseType.csv (specscript seed).
-- specscript: повторно применима: строки с тем же кодом не меняются (ON CONFLICT DO NOTHING).

-- CaseType: 3 строк(и); уже заведённые (по коду) не меняются
INSERT INTO dict_case_type (code, is_active, title, sort_order, description, valid_from, valid_to, region) VALUES
  ('complaint', TRUE, 'Жалоба', 10, NULL, NULL, NULL, 'center'),
  ('request', TRUE, 'Обращение; общее', 20, NULL, NULL, NULL, NULL),
  ('legacy', FALSE, 'Прежний вид', 90, NULL, NULL, NULL, NULL)
ON CONFLICT (code) DO NOTHING;
