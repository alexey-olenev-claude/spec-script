-- Миграция 0015: drop_ref_index. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

DROP INDEX IF EXISTS idx_link_child_case_id;
