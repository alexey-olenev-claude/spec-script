<!-- Сгенерировано из модели (tsp/) и profile.yaml командой specscript render / gen. Не редактировать. -->

# Реляционная схема (PostgreSQL)

Как модель хранится в базе: таблица на агрегат и таблица на каждое поле-список. Та же схема — в `go/pg/zz_schema.sql`; изменения схемы — миграции `migrations/` (`specscript evolve`). Описание полей и правил — [model.md](model.md).

<a id="содержание"></a>

## Содержание

- [1. dict_breed](#t-dict_breed) — Порода — `Breed`
- [2. dict_service](#t-dict_service) — Услуга — `PriceItem`
- [3. staff](#t-staff) — Сотрудник — `Staff`
- [4. owner](#t-owner) — Владелец — `Owner`
- [5. pet](#t-pet) — Питомец — `Pet`
- [6. appointment](#t-appointment) — Запись на приём — `Appointment`
- [7. clinic](#t-clinic) — Филиал — `Clinic`
- [8. clinic_staff](#t-clinic_staff) — Филиал: члены — списки «врачи», «медсёстры», «администраторы регистратуры», «управляющие»
- [9. clinic_staff_role](#t-clinic_staff_role) — Филиал: роли членов
- [10. dict_species](#t-dict_species) — Вид животного — `DictSpecies`
- [11. outbox](#t-outbox) — служебная: события до отправки
- [journal](#t-journal) — служебная: журнал действий
- [12. notifications](#t-notifications) — служебная: уведомления участникам

**Связи:**

```mermaid
erDiagram
  dict_species ||--o{ dict_breed : "species"
  owner ||--o{ pet : "owner_id"
  dict_species ||--o{ pet : "species"
  dict_breed |o--o{ pet : "breed_code"
  clinic ||--o{ appointment : "clinic_id"
  pet ||--o{ appointment : "pet_id"
  owner ||--o{ appointment : "owner_id"
  staff ||--o{ appointment : "vet_id"
  clinic ||--o{ clinic_staff : "члены"
  staff ||--o{ clinic_staff : "staff_id"
  clinic_staff ||--o{ clinic_staff_role : "роли"
  dict_breed {
    text code
    boolean is_active
    text title
    integer sort_order
    text description
    date valid_from
    date valid_to
    text species FK
  }
  dict_service {
    text code
    boolean is_active
    text title
    integer sort_order
    text description
    date valid_from
    date valid_to
    bigint price
  }
  staff {
    text employee_id
    text status
    text name
    text position
    date dismissed_on
  }
  owner {
    bigint id PK
    text status
    text name
    text phone
    text email
    text block_reason
  }
  pet {
    bigint id PK
    text status
    bigint owner_id FK
    text name
    text species FK
    text breed_code FK
    date birth_date
    text sex
    text chip_number
    jsonb extra
    date died_on
    text[] allergies
  }
  appointment {
    bigint id PK
    text status
    text number
    text clinic_id FK
    bigint pet_id FK
    bigint owner_id FK
    bigint vet_id FK
    timestamptz starts_at
    text reason
    timestamptz checked_in_at
    timestamptz reminded_at
    text cancel_reason
  }
  clinic {
    text code
    text status
    text name
    text address
    text phone
  }
  clinic_staff {
    bigint id PK
    text clinic_id FK
    bigint staff_id FK
  }
  clinic_staff_role {
    bigint clinic_staff_id FK
    text role_code
  }
  dict_species {
    text code
    boolean is_active
    text title
    integer sort_order
    text description
    date valid_from
    date valid_to
    integer vaccination_interval_days
  }
```

<a id="t-dict_breed"></a>

## 1. `dict_breed` — Порода — `Breed`

Строка — один агрегат «Порода» ([в модели](model.md#breed)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `code` | text | нет | код `id` |  |
| `is_active` | boolean | нет | действует `status` |  |
| `title` | text | нет | название `title` |  |
| `sort_order` | integer | нет | порядок `sortOrder` |  |
| `description` | text | да | описание `description` |  |
| `valid_from` | date | да | действует с `validFrom` |  |
| `valid_to` | date | да | действует по `validTo` |  |
| `species` | text | нет | вид животного `species` | одно из: «собака» `Dog`, «кошка» `Cat`, «птица» `Bird`, «грызун» `Rodent` — `dict_breed_species_check`; ссылка → [dict_species](#t-dict_species) — `dict_breed_species_fk` |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Индексы:**
- `dict_breed_species_idx` — поиск по `species`

**Строки не удаляются** (`@noDelete`): триггеры `specscript_no_delete` и `specscript_no_truncate` запрещают DELETE и TRUNCATE.

[↑ к содержанию](#содержание)

<a id="t-dict_service"></a>

## 2. `dict_service` — Услуга — `PriceItem`

Строка — один агрегат «Услуга» ([в модели](model.md#priceitem)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `code` | text | нет | код `id` |  |
| `is_active` | boolean | нет | действует `status` |  |
| `title` | text | нет | название `title` |  |
| `sort_order` | integer | нет | порядок `sortOrder` |  |
| `description` | text | да | описание `description` |  |
| `valid_from` | date | да | действует с `validFrom` |  |
| `valid_to` | date | да | действует по `validTo` |  |
| `price` | bigint | нет | цена, коп. `price` |  |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Строки не удаляются** (`@noDelete`): триггеры `specscript_no_delete` и `specscript_no_truncate` запрещают DELETE и TRUNCATE.

[↑ к содержанию](#содержание)

<a id="t-staff"></a>

## 3. `staff` — Сотрудник — `Staff`

Строка — один агрегат «Сотрудник» ([в модели](model.md#staff)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `employee_id` | text | нет | табельный номер `id` |  |
| `status` | text | нет | статус `status` | одно из: «работает» `Active`, «уволен» `Dismissed` — `staff_status_check` |
| `name` | text | нет | ФИО `name` |  |
| `position` | text | нет | должность `position` | одно из: «врач» `Vet`, «медсестра» `Nurse`, «администратор регистратуры» `Receptionist`, «управляющий» `Manager` — `staff_position_check` |
| `dismissed_on` | date | да | дата увольнения `dismissedOn` |  |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Строки не удаляются** (`@noDelete`): триггеры `specscript_no_delete` и `specscript_no_truncate` запрещают DELETE и TRUNCATE.

[↑ к содержанию](#содержание)

<a id="t-owner"></a>

## 4. `owner` — Владелец — `Owner`

Строка — один агрегат «Владелец» ([в модели](model.md#owner)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `id` | bigint | нет | номер владельца `id` | **первичный ключ** |
| `status` | text | нет | статус `status` | одно из: «активен» `Active`, «заблокирован» `Blocked` — `owner_status_check` |
| `name` | text | нет | ФИО `name` |  |
| `phone` | text | нет | телефон `phone` | **уникально** (иначе PhoneTaken) |
| `email` | text | да | email `email` |  |
| `block_reason` | text | да | причина блокировки `blockReason` |  |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Индексы:**
- `owner_phone_key` — **уникально** `phone`; нарушение — ошибка «PhoneTaken»

**Строки не удаляются** (`@noDelete`): триггеры `specscript_no_delete` и `specscript_no_truncate` запрещают DELETE и TRUNCATE.

[↑ к содержанию](#содержание)

<a id="t-pet"></a>

## 5. `pet` — Питомец — `Pet`

Строка — один агрегат «Питомец» ([в модели](model.md#pet)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `id` | bigint | нет | номер питомца `id` | **первичный ключ** |
| `status` | text | нет | статус `status` | одно из: «жив» `Alive`, «умер» `Deceased` — `pet_status_check` |
| `owner_id` | bigint | нет | владелец `ownerId` | ссылка → [owner](#t-owner) — `pet_owner_id_fk` |
| `name` | text | нет | кличка `name` |  |
| `species` | text | нет | вид `species` | одно из: «собака» `Dog`, «кошка» `Cat`, «птица» `Bird`, «грызун» `Rodent` — `pet_species_check`; ссылка → [dict_species](#t-dict_species) — `pet_species_fk` |
| `breed_code` | text | да | порода `breedCode` | ссылка → [dict_breed](#t-dict_breed) — `pet_breed_code_fk` |
| `birth_date` | date | да | дата рождения `birthDate` |  |
| `sex` | text | нет | пол `sex` | одно из: «самец» `Male`, «самка» `Female`, «не указан» `Unknown` — `pet_sex_check` |
| `chip_number` | text | да | номер чипа `chipNumber` | **уникально** (иначе ChipTaken) |
| `extra` | jsonb | нет | дополнительные сведения `extra` |  |
| `died_on` | date | да | дата смерти `diedOn` |  |
| `allergies` | text[] | нет | аллергии `allergies` |  |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Индексы:**
- `pet_owner_id_idx` — поиск по `owner_id`
- `pet_species_idx` — поиск по `species`
- `pet_breed_code_idx` — поиск по `breed_code`
- `pet_chip_number_key` — **уникально** `chip_number`; нарушение — ошибка «ChipTaken»

**Строки не удаляются** (`@noDelete`): триггеры `specscript_no_delete` и `specscript_no_truncate` запрещают DELETE и TRUNCATE.

[↑ к содержанию](#содержание)

<a id="t-appointment"></a>

## 6. `appointment` — Запись на приём — `Appointment`

Строка — один агрегат «Запись на приём» ([в модели](model.md#appointment)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `id` | bigint | нет | запись `id` | **первичный ключ** |
| `status` | text | нет | статус `status` | одно из: «заявка» `Requested`, «подтверждена» `Confirmed`, «пришёл» `CheckedIn`, «завершена» `Completed`, «отменена» `Cancelled`, «не пришёл» `NoShow` — `appointment_status_check` |
| `number` | text | нет | номер `number` | **уникально** (иначе AppointmentNumberTaken) |
| `clinic_id` | text | нет | филиал `clinicId` | ссылка → [clinic](#t-clinic) — `appointment_clinic_id_fk` |
| `pet_id` | bigint | нет | питомец `petId` | ссылка → [pet](#t-pet) — `appointment_pet_id_fk` |
| `owner_id` | bigint | нет | владелец `ownerId` | ссылка → [owner](#t-owner) — `appointment_owner_id_fk` |
| `vet_id` | bigint | нет | врач `vetId` | ссылка → [staff](#t-staff) — `appointment_vet_id_fk` |
| `starts_at` | timestamptz | нет | начало `startsAt` |  |
| `reason` | text | нет | причина обращения `reason` |  |
| `checked_in_at` | timestamptz | да | пришёл в `checkedInAt` |  |
| `reminded_at` | timestamptz | да | напоминание отправлено `remindedAt` |  |
| `cancel_reason` | text | да | причина отмены `cancelReason` |  |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Индексы и ограничения:**
- `appointment_clinic_id_idx` — поиск по `clinic_id`
- `appointment_pet_id_idx` — поиск по `pet_id`
- `appointment_owner_id_idx` — поиск по `owner_id`
- `appointment_vet_id_idx` — поиск по `vet_id`
- `appointment_number_key` — **уникально** `number`; нарушение — ошибка «AppointmentNumberTaken»
- `appointment_vet_id_starts_at_key_partial` — **уникально** (нарушение — ошибка «SlotTaken»): `(vet_id, starts_at) WHERE status IN ('Requested', 'Confirmed', 'CheckedIn')`
- `appointment_clinic_id_starts_at_idx` — поиск: `(clinic_id, starts_at)`
- `appointment_number_seq` — поиск: `CREATE SEQUENCE appointment_number_seq OWNED BY appointment.number`

**Строки не удаляются** (`@noDelete`): триггеры `specscript_no_delete` и `specscript_no_truncate` запрещают DELETE и TRUNCATE.

[↑ к содержанию](#содержание)

<a id="t-clinic"></a>

## 7. `clinic` — Филиал — `Clinic`

Строка — один агрегат «Филиал» ([в модели](model.md#clinic)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `code` | text | нет | код филиала `id` |  |
| `status` | text | нет | статус `status` | одно из: «работает» `Open`, «временно закрыт» `Suspended` — `clinic_status_check` |
| `name` | text | нет | название `name` |  |
| `address` | text | нет | адрес `address` |  |
| `phone` | text | нет | телефон `phone` |  |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Строки не удаляются** (`@noDelete`): триггеры `specscript_no_delete` и `specscript_no_truncate` запрещают DELETE и TRUNCATE.

[↑ к содержанию](#содержание)

<a id="t-clinic_staff"></a>

## 8. `clinic_staff` — Филиал: члены — списки «врачи», «медсёстры», «администраторы регистратуры», «управляющие»

Строка — член агрегата ([clinic](#t-clinic)): пара «агрегат + `staff_id`» не повторяется. Член без ролей удаляется.

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `id` | bigint | нет | — | **первичный ключ** |
| `clinic_id` | ссылка | нет | — | ссылка → [clinic](#t-clinic), удаление каскадом |
| `staff_id` | bigint | нет | элемент списков | ссылка → [staff](#t-staff) — `clinic_staff_staff_id_fk` |

<a id="t-clinic_staff_role"></a>

## 9. `clinic_staff_role` — Филиал: роли членов

Строка — роль члена ([clinic_staff](#t-clinic_staff)); роль у члена — один раз. Список модели — члены с этой ролью: `Vet` — «врачи», `Nurse` — «медсёстры», `Receptionist` — «администраторы регистратуры», `Manager` — «управляющие».

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `clinic_staff_id` | bigint | нет | — | ссылка → [clinic_staff](#t-clinic_staff), удаление каскадом |
| `role_code` | text | нет | какой список |  |

<a id="t-dict_species"></a>

## 10. `dict_species` — Вид животного — `DictSpecies`

Строка — один агрегат «Вид животного» ([в модели](model.md#dictspecies)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `code` | text | нет | код `id` |  |
| `is_active` | boolean | нет | действует `status` |  |
| `title` | text | нет | название `title` |  |
| `sort_order` | integer | нет | порядок `sortOrder` |  |
| `description` | text | да | описание `description` |  |
| `valid_from` | date | да | действует с `validFrom` |  |
| `valid_to` | date | да | действует по `validTo` |  |
| `vaccination_interval_days` | integer | нет | интервал прививок, дней `vaccinationIntervalDays` |  |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Индексы и ограничения:**
- `dict_species_seed` — поиск: `INSERT INTO dict_species (code, title, sort_order, is_active, vaccination_interval_days) VALUES
  ('Dog', 'собака', 1, TRUE, 365),
  ('Cat', 'кошка', 2, TRUE, 365),
  ('Bird', 'птица', 3, TRUE, 180),
  ('Rodent', 'грызун', 4, TRUE, 180)
ON CONFLICT (code) DO NOTHING`

**Строки не удаляются** (`@noDelete`): триггеры `specscript_no_delete` и `specscript_no_truncate` запрещают DELETE и TRUNCATE.

[↑ к содержанию](#содержание)

<a id="t-outbox"></a>

## 11. `outbox` — служебная

События команд записываются в той же транзакции, что и агрегат, и потом отправляются (outbox). Колонки: `id` bigserial, `name` — имя события, `aggregate`, `aggregate_id`, `data` jsonb, `created_at`. Ещё одна служебная — `schema_migrations` (применённые миграции). Таблицы `impl/` — в миграциях с `-- impl:`, модель их не описывает.

[↑ к содержанию](#содержание)

<a id="t-journal"></a>

## `journal` — служебная

Журнал действий (`profile.yaml: journal: true`): каждая команда в своей транзакции пишет, кто (`actor_id`, `actor_role`), какой командой (`command`), над каким объектом (`aggregate`, `aggregate_id`), с каким итогом (`outcome`: `ok` или код отказа), что изменилось (`changes`: поле → было и стало), какие события (`events`) и что создано (`created`). Отказ по правилу — отдельной записью. Триггеры запрещают UPDATE, DELETE и TRUNCATE.

[↑ к содержанию](#содержание)

<a id="t-notifications"></a>

## 12. `notifications` — служебная

Уведомления участникам ([правила](model.md#уведомления)) записываются в той же транзакции, что и изменения команды. Колонки: `id` bigserial — постоянный номер, `seq` — курсор (растёт при записи и при снятии), `recipient` — id участника, `event` — имя события, `text`, `link`, `key` — ключ для снятия, `withdrawn` — снято, `created_at`. Индексы: (`recipient`, `seq`) — «мои после курсора», (`key`) — снятие.

[↑ к содержанию](#содержание)
