-- Миграция 0004: drop_ref_index. Сгенерирована specscript evolve; после записи — исходник, можно править руками.

DROP INDEX IF EXISTS appointment_clinic_id_idx;
