<!-- Сгенерировано из модели (tsp/) и profile.yaml командой specscript render / gen. Не редактировать. -->

# Реляционная схема (PostgreSQL)

Как модель хранится в базе: таблица на агрегат и таблица на каждое поле-список. Та же схема — в `go/pg/zz_schema.sql`; изменения схемы — миграции `migrations/` (`specscript evolve`). Описание полей и правил — [model.md](model.md).

<a id="содержание"></a>

## Содержание

- [1. invoices](#t-invoices) — Счёт — `Invoice`
- [2. payments](#t-payments) — Платёж — `Payment`
- [3. refunds](#t-refunds) — Возврат — `Refund`
- [4. outbox](#t-outbox) — служебная: события до отправки

**Связи:**

```mermaid
erDiagram
  invoices |o--o{ invoices : "replaces"
  invoices |o--o{ invoices : "replaced_by"
  invoices ||--o{ payments : "invoice_id"
  payments ||--o{ refunds : "payment_id"
  invoices {
    text id PK
    text status
    jsonb lines
    date due_date
    boolean allow_partial
    bigint paid_amount
    text discount_kind
    bigint discount_value
    text email
    text mail_status
    text mail_error
    bigint penalty
    bigint penalty_last
    date penalty_date
    bigint penalty_carried
    text cancel_reason
    text replaces FK
    text replaced_by FK
    timestamptz created_at
  }
  payments {
    text id PK
    text status
    text invoice_id FK
    bigint amount
  }
  refunds {
    text id PK
    text status
    text payment_id FK
    bigint amount
  }
```

<a id="t-invoices"></a>

## 1. `invoices` — Счёт — `Invoice`

Строка — один агрегат «Счёт» ([в модели](model.md#invoice)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `id` | text | нет | номер `id` | **первичный ключ** |
| `status` | text | нет | статус `status` | одно из: «черновик» `Draft`, «выставлен» `Issued`, «частично оплачен» `PartiallyPaid`, «просрочен» `Overdue`, «оплачен» `Paid`, «отменён» `Cancelled` — `invoices_status_check` |
| `lines` | jsonb | нет | строки `lines` |  |
| `due_date` | date | да | срок оплаты `dueDate` |  |
| `allow_partial` | boolean | нет | оплата частями `allowPartial` |  |
| `paid_amount` | bigint | нет | оплачено `paidAmount` |  |
| `discount_kind` | text | нет | вид скидки `discountKind` | одно из: «нет» `None`, «суммой» `Amount`, «процентом» `Percent` — `invoices_discount_kind_check` |
| `discount_value` | bigint | нет | размер скидки `discountValue` |  |
| `email` | text | да | email клиента `email` |  |
| `mail_status` | text | нет | отправка клиенту `mailStatus` | одно из: «нет» `None`, «отправляется» `Sending`, «отправлен» `Sent`, «не удалось» `Failed` — `invoices_mail_status_check` |
| `mail_error` | text | да | ошибка отправки `mailError` |  |
| `penalty` | bigint | нет | пени `penalty` |  |
| `penalty_last` | bigint | нет | последнее начисление пеней `penaltyLast` |  |
| `penalty_date` | date | да | день начисления пеней `penaltyDate` |  |
| `penalty_carried` | bigint | нет | перенесённые пени `penaltyCarried` |  |
| `cancel_reason` | text | да | причина отмены `cancelReason` |  |
| `replaces` | text | да | заменяет счёт `replaces` | ссылка → [invoices](#t-invoices) — `invoices_replaces_fk` |
| `replaced_by` | text | да | заменён счётом `replacedBy` | ссылка → [invoices](#t-invoices) — `invoices_replaced_by_fk` |
| `created_at` | timestamptz | нет | — | по умолчанию `now()` |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Индексы:**
- `invoices_replaces_idx` — поиск по `replaces`
- `invoices_replaced_by_idx` — поиск по `replaced_by`
- `invoices_status_due_date_idx` — поиск по `status`, `due_date`

[↑ к содержанию](#содержание)

<a id="t-payments"></a>

## 2. `payments` — Платёж — `Payment`

Строка — один агрегат «Платёж» ([в модели](model.md#payment)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `id` | text | нет | номер `id` | **первичный ключ** |
| `status` | text | нет | статус `status` | одно из: «получен» `Received`, «зачислен» `Applied`, «не зачислен» `Rejected` — `payments_status_check` |
| `invoice_id` | text | нет | счёт `invoiceId` | ссылка → [invoices](#t-invoices) — `payments_invoice_id_fk` |
| `amount` | bigint | нет | сумма `amount` |  |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Индексы:**
- `payments_invoice_id_idx` — поиск по `invoice_id`

[↑ к содержанию](#содержание)

<a id="t-refunds"></a>

## 3. `refunds` — Возврат — `Refund`

Строка — один агрегат «Возврат» ([в модели](model.md#refund)). `version` — версия для оптимистической блокировки (ETag в API).

| Колонка | Тип | Пусто | Поле модели | Ограничения |
| --- | --- | --- | --- | --- |
| `id` | text | нет | номер `id` | **первичный ключ** |
| `status` | text | нет | статус `status` | одно из: «запрошен» `Requested`, «выполнен» `Completed` — `refunds_status_check` |
| `payment_id` | text | нет | платёж `paymentId` | ссылка → [payments](#t-payments) — `refunds_payment_id_fk` |
| `amount` | bigint | нет | сумма `amount` |  |
| `version` | bigint | нет | — | версия записи, `DEFAULT 0` |

**Индексы:**
- `refunds_payment_id_idx` — поиск по `payment_id`

[↑ к содержанию](#содержание)

<a id="t-outbox"></a>

## 4. `outbox` — служебная

События команд записываются в той же транзакции, что и агрегат, и потом отправляются (outbox). Колонки: `id` bigserial, `name` — имя события, `aggregate`, `aggregate_id`, `data` jsonb, `created_at`. Ещё одна служебная — `schema_migrations` (применённые миграции). Таблицы `impl/` — в миграциях с `-- impl:`, модель их не описывает.

[↑ к содержанию](#содержание)
