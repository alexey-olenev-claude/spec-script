// Модель хранения: явные таблицы там, где правила вывода (src/rel.ts) не подходят.
// Подключается профилем (storage.models); остальные агрегаты хранятся по правилам.

import "./billing.tsp";
import "./lib/storage.tsp";

using Spec.Storage;

namespace Billing.Storage;

/**
 * Счёт: строки читаются и пишутся только вместе со счётом и не ищутся отдельно —
 * храним их в jsonb одной колонкой, без дочерней таблицы. Время создания ставит база.
 */
@table(Invoice, "invoices")
@index("status", "due_date")
model InvoiceTable {
  id: string;
  status: string;
  @json lines: unknown;
  due_date?: plainDate;
  allow_partial: boolean;
  paid_amount: int64;
  discount_kind: string;
  discount_value: int64;
  email?: string;
  mail_status: string;
  mail_error?: string;
  penalty: int64;
  penalty_last: int64;
  penalty_date?: plainDate;
  penalty_carried: int64;
  cancel_reason?: string;
  replaces?: string;
  replaced_by?: string;
  @dbDefault("now()") created_at: utcDateTime;
}
