<!-- Сгенерировано из модели (tsp/) и сценариев (spec/) командой node src/render-model.ts. Не редактировать. -->

# Модель системы

Как читать: поля агрегата — `так`, параметры команды — *так*, значения — «так». Проверки команды — условия, которые должны выполняться; если нет — команда отклоняется с указанной ошибкой. Инварианты — то, что верно для агрегата всегда. Примеры к каждой команде — сценарии.

- [Invoice](#invoice) — Счёт клиенту: строки, скидка, срок оплаты, оплаченное, пени и отправка клиенту.
- [Payment](#payment) — Платёж — факт поступления денег: его либо зачисляют в счёт, либо возвращают клиенту.
- [Refund](#refund) — Возврат денег клиенту: весь платёж или переплата.
- [События](#события)
- [Ошибки](#ошибки)
- [Перечисления](#перечисления)

## Invoice

Счёт клиенту: строки, скидка, срок оплаты, оплаченное, пени и отправка клиенту.

Статус — `status`: начальный «Draft», конечные «Paid», «Cancelled».

### Поля

| Поле | Тип | Описание |
| --- | --- | --- |
| `id` | строка |  |
| `lines` | список InvoiceLine |  |
| `dueDate` | дата, необязательное |  |
| `allowPartial` | да/нет | Разрешена ли оплата частями. |
| `paidAmount` | целое | Сколько уже оплачено. |
| `discountKind` | [DiscountKind](#discountkind) | Вид скидки на счёт. Скидка суммой — не вместе с рассрочкой. |
| `discountValue` | целое | Сумма скидки или процент от суммы строк (округляется вниз); без скидки — 0. |
| `email` | строка, необязательное | Email клиента: указывается в черновике; у счетов, выставленных до появления отправки, может не быть. |
| `mailStatus` | [MailStatus](#mailstatus) | Отправка счёта клиенту. |
| `mailError` | строка, необязательное | Причина последней неудачной отправки (после успешной остаётся как история). |
| `penalty` | целое | Пени за просрочку этого счёта; у отменённого — история, долга нет. |
| `penaltyLast` | целое | Последнее начисление пеней. |
| `penaltyDate` | дата, необязательное | День последнего начисления пеней. |
| `penaltyCarried` | целое | Пени, перенесённые из заменённого счёта: входят в сумму к оплате, скидка и пени на них не начисляются. |
| `cancelReason` | строка, необязательное | Причина отмены — есть только у отменённого счёта. |
| `replaces` | ссылка на Invoice, необязательное |  |
| `replacedBy` | ссылка на Invoice, необязательное |  |

### Вычисляемые поля

| Поле | Как считается |
| --- | --- |
| `subtotal` | сумма `amount` по `lines` |
| `discount` | если `discountKind` = «Percent», то `subtotal` × `discountValue` ÷ 100, иначе (если `discountKind` = «Amount», то `discountValue`, иначе 0) |
| `total` | `subtotal` − `discount` + `penaltyCarried` + `penalty` |
| `penaltyBase` | если `subtotal` − `discount` − `paidAmount` > 0, то `subtotal` − `discount` − `paidAmount`, иначе 0 |
| `penaltyNext` | если `penaltyBase` ÷ 1000 < `penaltyBase` − `penalty`, то `penaltyBase` ÷ 1000, иначе `penaltyBase` − `penalty` |
| `remaining` | `total` − `paidAmount` |

### Статусы

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> Draft: AddLine, SetDiscount, SetEmail
  Draft --> Issued: IssueInvoice
  Overdue --> Cancelled: ReplaceInvoice, CancelInvoice
  Issued --> Paid: ApplyPayment
  PartiallyPaid --> Paid: ApplyPayment
  Issued --> PartiallyPaid: ApplyPayment
  PartiallyPaid --> PartiallyPaid: ApplyPayment
  Draft --> Cancelled: CancelInvoice
  Issued --> Cancelled: CancelInvoice
  Issued --> Overdue: MarkOverdue
  PartiallyPaid --> Overdue: MarkOverdue
  Overdue --> Overdue: MarkOverdue, AccruePenalty
  Paid --> [*]
  Cancelled --> [*]
```

Не меняют статус: ResendInvoice, MarkMailSent, MarkMailFailed.

### Что можно в каждом статусе

| Статус | AddLine | SetDiscount | SetEmail | IssueInvoice | ReplaceInvoice | ApplyPayment | CancelInvoice | MarkOverdue | ResendInvoice | MarkMailSent | MarkMailFailed | AccruePenalty |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Draft | ✓ | ✓ | ✓ | → Issued | ✗ NotOverdue | ✗ NotIssued | → Cancelled | ✗ NotIssued | ✗ NotIssued | ✗ NotIssued | ✗ NotIssued | ✗ NotOverdue |
| Issued | ✗ InvoiceLocked | ✗ InvoiceLocked | ✗ InvoiceLocked | ✗ AlreadyIssued | ✗ NotOverdue | → Paid / PartiallyPaid | → Cancelled | → Issued / Overdue | ✓ | ✓ | ✓ | ✗ NotOverdue |
| PartiallyPaid | ✗ InvoiceLocked | ✗ InvoiceLocked | ✗ InvoiceLocked | ✗ AlreadyIssued | ✗ NotOverdue | → Paid / PartiallyPaid | ✗ HasPayments | → PartiallyPaid / Overdue | ✓ | ✓ | ✓ | ✗ NotOverdue |
| Overdue | ✗ InvoiceLocked | ✗ InvoiceLocked | ✗ InvoiceLocked | ✗ AlreadyIssued | → Cancelled | ✗ OverdueNotPayable | → Cancelled | ✓ | ✓ | ✓ | ✓ | ✓ |
| Paid | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ AlreadyPaid | ✗ InvalidState | ✗ InvalidState | ✓ | ✓ | ✗ InvalidState |
| Cancelled | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✗ InvalidState | ✓ | ✓ | ✗ InvalidState |

✓ — можно, статус не меняется; → — переход; ✗ — отказ с ошибкой; **?** — не решено.

### Команды

#### AddLine

Добавить строку в черновик: товар или услуга и сумма.

- **Кто:** Accountant.
- **Параметры:** *product* (строка), *amount* (целое).
- **Когда:** «Draft» → «Draft».
- **Отказ по статусу:** «Issued» — InvoiceLocked; «PartiallyPaid» — InvoiceLocked; «Overdue» — InvoiceLocked; «Paid», «Cancelled» — InvalidState (конечные).
- **События:** [LineAdded](#lineadded).
- **Пишет код агента** (impl): что команда делает с *product*, *amount* — модель не описывает.
- **Примеры:** [Добавить строку в черновик](invoice.scenarios.md#sc-edit-add-line)
- **Отказы:** [В выставленный счёт строку не добавить](invoice.scenarios.md#sc-edit-issued) (InvoiceLocked) · [В просроченный счёт строку не добавить](invoice.scenarios.md#sc-edit-overdue) (InvoiceLocked) · [В частично оплаченный счёт строку не добавить](invoice.scenarios.md#sc-edit-partially-paid) (InvoiceLocked)

#### SetDiscount

Скидка на счёт; заменяет прежнюю. Значение 0 — без скидки.

- **Кто:** Accountant.
- **Параметры:** *kind* ([DiscountKind](#discountkind)), *value* (целое).
- **Когда:** «Draft» → «Draft».
- **Отказ по статусу:** «Issued» — InvoiceLocked; «PartiallyPaid» — InvoiceLocked; «Overdue» — InvoiceLocked; «Paid», «Cancelled» — InvalidState (конечные).
- **Проверки:**
   1. *value* ≥ 0 — иначе InvalidDiscount
   2. *kind* ≠ «None» **или** *value* = 0 — иначе InvalidDiscount
   3. *kind* ≠ «Percent» **или** *value* ≤ 100 — иначе InvalidDiscount
   4. *kind* ≠ «Amount» **или** *value* ≤ `subtotal` — иначе DiscountTooLarge
- **Меняет:** `discountKind` ← если *value* = 0, то «None», иначе *kind*; `discountValue` ← *value*.
- **События:** [DiscountSet](#discountset).
- **Примеры:** [Скидка суммой в черновике](invoice.scenarios.md#sc-discount-amount) · [Процентная скидка заменяет скидку суммой](invoice.scenarios.md#sc-discount-percent) · [Скидка суммой заменяет процентную](invoice.scenarios.md#sc-discount-amount-replaces-percent) · [Скидка 0 убирает скидку](invoice.scenarios.md#sc-discount-remove) · [Убрать скидку явно](invoice.scenarios.md#sc-discount-remove-none)
- **Отказы:** [Без вида скидки значение должно быть 0](invoice.scenarios.md#sc-discount-none-with-value) (InvalidDiscount) · [Скидка больше суммы строк запрещена](invoice.scenarios.md#sc-discount-too-large) (DiscountTooLarge) · [Отрицательная скидка запрещена](invoice.scenarios.md#sc-discount-negative) (InvalidDiscount) · [Скидка больше 100% запрещена](invoice.scenarios.md#sc-discount-percent-over-100) (InvalidDiscount) · [Отрицательный процент запрещён](invoice.scenarios.md#sc-discount-percent-negative) (InvalidDiscount) · [В выставленном счёте скидку не назначить](invoice.scenarios.md#sc-discount-issued) (InvoiceLocked) · [В частично оплаченном счёте скидку не назначить](invoice.scenarios.md#sc-discount-partially-paid) (InvoiceLocked) · [В просроченном счёте скидку не назначить](invoice.scenarios.md#sc-discount-overdue) (InvoiceLocked)

#### SetEmail

Email клиента, на который уйдёт счёт.

- **Кто:** Accountant.
- **Параметры:** *email* (строка).
- **Когда:** «Draft» → «Draft».
- **Отказ по статусу:** «Issued» — InvoiceLocked; «PartiallyPaid» — InvoiceLocked; «Overdue» — InvoiceLocked; «Paid», «Cancelled» — InvalidState (конечные).
- **Проверки:**
   1. *email* не пусто — иначе EmailRequired
- **Меняет:** `email` ← *email*.
- **Примеры:** [Указать email клиента в черновике](invoice.scenarios.md#sc-mail-set-email)
- **Отказы:** [Пустой email не указать](invoice.scenarios.md#sc-mail-set-email-empty) (EmailRequired) · [Email выставленного счёта меняется только при повторной отправке](invoice.scenarios.md#sc-mail-set-email-issued) (InvoiceLocked) · [Email частично оплаченного счёта не поменять — только при повторной отправке](invoice.scenarios.md#sc-mail-set-email-partially-paid) (InvoiceLocked) · [Email просроченного счёта не поменять — только при замене или повторной отправке](invoice.scenarios.md#sc-mail-set-email-overdue) (InvoiceLocked)

#### IssueInvoice

Выставить счёт; письмо с PDF уходит клиенту следом.

- **Кто:** Accountant.
- **Параметры:** *dueDate* (дата), *allowPartial* (да/нет).
- **Когда:** «Draft» → «Issued».
- **Отказ по статусу:** «Issued» — AlreadyIssued; «PartiallyPaid» — AlreadyIssued; «Overdue» — AlreadyIssued; «Paid», «Cancelled» — InvalidState (конечные).
- **Проверки:**
   1. `lines` не пусто — иначе InvoiceEmpty
   2. `total` > 0 — иначе InvoiceZeroTotal
   3. не *allowPartial* **или** `discountKind` ≠ «Amount» — иначе FixedDiscountNoPartial
   4. `email` указан — иначе EmailRequired
- **Меняет:** `dueDate` ← *dueDate*; `allowPartial` ← *allowPartial*; `mailStatus` ← «Sending».
- **События:** [InvoiceIssued](#invoiceissued), [InvoiceMailRequested](#invoicemailrequested).
- **Примеры:** [Выставить счёт со строками](invoice.scenarios.md#sc-issue-happy) · [Выставить счёт с рассрочкой](invoice.scenarios.md#sc-issue-partial) · [Выставить счёт со скидкой](invoice.scenarios.md#sc-issue-with-discount) · [С процентной скидкой рассрочка разрешена](invoice.scenarios.md#sc-issue-percent-discount-partial) · [При выставлении счёт уходит клиенту](invoice.scenarios.md#sc-mail-issue-sends)
- **Отказы:** [Нельзя выставить пустой счёт](invoice.scenarios.md#sc-issue-empty) (InvoiceEmpty) · [Со скидкой суммой рассрочку не разрешить](invoice.scenarios.md#sc-issue-fixed-discount-partial) (FixedDiscountNoPartial) · [Счёт на ноль после скидки не выставить](invoice.scenarios.md#sc-issue-zero-total) (InvoiceZeroTotal) · [Скидка суммой на весь счёт — выставить нельзя](invoice.scenarios.md#sc-issue-zero-total-amount) (InvoiceZeroTotal) · [Повторно выставить нельзя](invoice.scenarios.md#sc-issue-again) (AlreadyIssued) · [Повторно выставить частично оплаченный нельзя](invoice.scenarios.md#sc-issue-again-partially-paid) (AlreadyIssued) · [Повторно выставить просроченный нельзя](invoice.scenarios.md#sc-issue-again-overdue) (AlreadyIssued) · [Без email счёт не выставить](invoice.scenarios.md#sc-mail-issue-no-email) (EmailRequired)

#### ReplaceInvoice

Новый счёт отменяет просроченный и ссылается на него. Выставленный заменять нельзя: по нему может идти оплата. Новый счёт — на полную сумму, уже оплаченное засчитывается в него. Скидка переходит как есть. Новый счёт уходит клиенту на тот же email или на указанный.

- **Кто:** Accountant.
- **Параметры:** *dueDate* (дата), *email* (строка, необязательное).
- **Когда:** «Overdue».
- **Отказ по статусу:** «Draft» — NotOverdue; «Issued» — NotOverdue; «PartiallyPaid» — NotOverdue; «Paid», «Cancelled» — InvalidState (конечные).
- **Проверки:**
   1. *email* указан **или** `email` указан — иначе EmailRequired
   2. *email* не указан **или** *email* не пусто — иначе EmailRequired
- **Варианты** (первый подходящий):
   1. если `paidAmount` = 0 → «Cancelled»: `cancelReason` ← «заменён»; создаёт Invoice в «Issued» (ссылка `replaces`; копирует `lines`, `allowPartial`, `discountKind`, `discountValue`; `penaltyCarried` ← `penaltyCarried` + `penalty`, `dueDate` ← *dueDate*, `mailStatus` ← «Sending», `email` ← если *email* указан, то *email*, иначе (если `email` указан, то `email`, иначе пусто)); события: [InvoiceReplaced](#invoicereplaced), [InvoiceIssued](#invoiceissued) (о созданном), [InvoiceMailRequested](#invoicemailrequested) (о созданном)
   2. иначе → «Cancelled»: `cancelReason` ← «заменён»; создаёт Invoice в «PartiallyPaid» (ссылка `replaces`; копирует `lines`, `allowPartial`, `paidAmount`, `discountKind`, `discountValue`; `penaltyCarried` ← `penaltyCarried` + `penalty`, `dueDate` ← *dueDate*, `mailStatus` ← «Sending», `email` ← если *email* указан, то *email*, иначе (если `email` указан, то `email`, иначе пусто)); события: [InvoiceReplaced](#invoicereplaced), [InvoiceIssued](#invoiceissued) (о созданном), [InvoiceMailRequested](#invoicemailrequested) (о созданном)
- **Примеры:** [Заменить просроченный счёт](invoice.scenarios.md#sc-replace-overdue) · [Замена частично оплаченного просроченного счёта](invoice.scenarios.md#sc-replace-with-payments) · [Скидка переходит в замену](invoice.scenarios.md#sc-replace-discount-kept) · [Замена частично оплаченного счёта с процентной скидкой](invoice.scenarios.md#sc-replace-discount-percent-with-payments) · [При повторной замене скидка переходит дальше](invoice.scenarios.md#sc-replace-discount-chain) · [Просроченную замену можно заменить снова](invoice.scenarios.md#sc-replace-chain) · [При замене пени переходят в новый счёт](invoice.scenarios.md#sc-penalty-replace) · [Скидка на перенесённые пени не действует](invoice.scenarios.md#sc-penalty-replace-discount) · [При повторной замене пени складываются](invoice.scenarios.md#sc-penalty-replace-chain) · [Замена уходит клиенту на тот же email](invoice.scenarios.md#sc-mail-replace-sends) · [Замену можно отправить на новый email](invoice.scenarios.md#sc-mail-replace-new-email) · [Замена старого счёта с указанным email](invoice.scenarios.md#sc-mail-replace-old-with-email)
- **Отказы:** [Частично оплаченный счёт до срока заменить нельзя](invoice.scenarios.md#sc-replace-partially-paid) (NotOverdue) · [Выставленный счёт заменить нельзя](invoice.scenarios.md#sc-replace-issued) (NotOverdue) · [Черновик заменить нельзя](invoice.scenarios.md#sc-replace-draft) (NotOverdue) · [Старый счёт без email заменить можно, только указав email](invoice.scenarios.md#sc-mail-replace-old-no-email) (EmailRequired) · [При замене пустой email не указать](invoice.scenarios.md#sc-mail-replace-empty-email) (EmailRequired)

#### ApplyPayment

Зачислить сумму в счёт. Вызывается из Payment.ProcessPayment.

- **Кто:** система (только из других команд).
- **Параметры:** *amount* (целое).
- **Когда:** «Issued», «PartiallyPaid».
- **Отказ по статусу:** «Draft» — NotIssued; «Overdue» — OverdueNotPayable; «Paid», «Cancelled» — InvalidState (конечные).
- **Проверки:**
   1. `paidAmount` + *amount* ≤ `total` — иначе Overpayment
   2. `paidAmount` + *amount* = `total` **или** `allowPartial` — иначе PartialNotAllowed
- **Варианты** (первый подходящий):
   1. если `paidAmount` + *amount* = `total` → «Paid»: `paidAmount` ← `paidAmount` + *amount*; события: [InvoicePaid](#invoicepaid)
   2. иначе → «PartiallyPaid»: `paidAmount` ← `paidAmount` + *amount*; события: [InvoicePartiallyPaid](#invoicepartiallypaid)
- **Примеры:** [Перенесённые пени входят в сумму к оплате](invoice.scenarios.md#sc-penalty-pay-with-carried) · [Полная оплата](invoice.scenarios.md#sc-pay-full) · [Частичная оплата при рассрочке](invoice.scenarios.md#sc-pay-partial) · [Ещё одна частичная оплата](invoice.scenarios.md#sc-pay-partial-more) · [Оплата остатка закрывает счёт](invoice.scenarios.md#sc-pay-rest) · [Счёт со скидкой оплачивается суммой после скидки](invoice.scenarios.md#sc-pay-discount) · [Процентная скидка округляется вниз до копейки](invoice.scenarios.md#sc-pay-discount-percent-rounding)
- **Отказы:** [Без пеней счёт не оплачен полностью](invoice.scenarios.md#sc-penalty-pay-without-carried) (PartialNotAllowed) · [Зачислить больше суммы после скидки нельзя](invoice.scenarios.md#sc-pay-discount-overpay) (Overpayment) · [Без рассрочки частичная оплата запрещена](invoice.scenarios.md#sc-pay-partial-not-allowed) (PartialNotAllowed) · [Зачислить больше суммы счёта нельзя](invoice.scenarios.md#sc-pay-overpay) (Overpayment) · [Нельзя оплатить черновик](invoice.scenarios.md#sc-pay-draft) (NotIssued) · [Просроченный счёт оплатить нельзя](invoice.scenarios.md#sc-pay-overdue) (OverdueNotPayable)

#### CancelInvoice

Отменить счёт с указанием причины. Только если по нему ничего не оплачено.

- **Кто:** Accountant.
- **Параметры:** *reason* (строка).
- **Когда:** «Draft», «Issued», «Overdue» → «Cancelled».
- **Отказ по статусу:** «PartiallyPaid» — HasPayments; «Paid» — AlreadyPaid; «Cancelled» — InvalidState (конечные).
- **Проверки:**
   1. `paidAmount` = 0 — иначе HasPayments
   2. *reason* не пусто — иначе ReasonRequired
- **Меняет:** `cancelReason` ← *reason*.
- **События:** [InvoiceCancelled](#invoicecancelled).
- **Примеры:** [При отмене пени списываются](invoice.scenarios.md#sc-penalty-cancel) · [Отменить черновик](invoice.scenarios.md#sc-cancel-draft) · [Отменить выставленный счёт](invoice.scenarios.md#sc-cancel-issued) · [Отменить просроченный счёт](invoice.scenarios.md#sc-cancel-overdue)
- **Отказы:** [Без причины отменить нельзя](invoice.scenarios.md#sc-cancel-no-reason) (ReasonRequired) · [Частично оплаченный счёт отменить нельзя](invoice.scenarios.md#sc-cancel-partially-paid) (HasPayments) · [Просроченный счёт с оплатами отменить нельзя](invoice.scenarios.md#sc-cancel-overdue-with-payments) (HasPayments) · [Оплаченный счёт отменить нельзя](invoice.scenarios.md#sc-cancel-paid) (AlreadyPaid)

#### MarkOverdue

Отметить счёт просроченным, когда прошёл срок оплаты. Повторный вызов для просроченного счёта ничего не меняет.

- **Кто:** система (по таймеру).
- **Когда:** «Issued», «PartiallyPaid», «Overdue».
- **Отказ по статусу:** «Draft» — NotIssued; «Paid», «Cancelled» — InvalidState (конечные).
- **Варианты** (первый подходящий):
   1. если `status` = «Overdue» → статус не меняется
   2. иначе → «Overdue»: события: [InvoiceOverdue](#invoiceoverdue)
- **Примеры:** [Выставленный счёт просрочен](invoice.scenarios.md#sc-overdue-issued) · [Частично оплаченный счёт просрочен](invoice.scenarios.md#sc-overdue-partially-paid) · [Просроченный счёт остаётся как есть](invoice.scenarios.md#sc-overdue-again)
- **Отказы:** [Черновик не просрочивается](invoice.scenarios.md#sc-overdue-draft) (NotIssued)

#### ResendInvoice

Отправить счёт клиенту ещё раз — в том числе на новый email.

- **Кто:** Accountant.
- **Параметры:** *email* (строка, необязательное).
- **Когда:** «Issued», «PartiallyPaid», «Overdue» — статус не меняется.
- **Отказ по статусу:** «Draft» — NotIssued; «Paid», «Cancelled» — InvalidState (конечные).
- **Проверки:**
   1. `mailStatus` ≠ «Sending» — иначе AlreadySending
   2. *email* указан **или** `email` указан — иначе EmailRequired
   3. *email* не указан **или** *email* не пусто — иначе EmailRequired
- **Меняет:** `email` ← если *email* указан, то *email*, иначе (если `email` указан, то `email`, иначе пусто); `mailStatus` ← «Sending».
- **События:** [InvoiceMailRequested](#invoicemailrequested).
- **Примеры:** [Отправить счёт повторно](invoice.scenarios.md#sc-mail-resend) · [Повторно — на новый email](invoice.scenarios.md#sc-mail-resend-new-email) · [Частично оплаченный счёт можно отправить повторно](invoice.scenarios.md#sc-mail-resend-partially-paid) · [Просроченный счёт можно отправить повторно](invoice.scenarios.md#sc-mail-resend-overdue) · [Старый счёт без email — отправить, указав email](invoice.scenarios.md#sc-mail-resend-old-with-email)
- **Отказы:** [Пока письмо отправляется, повторить нельзя](invoice.scenarios.md#sc-mail-resend-sending) (AlreadySending) · [Старый счёт без email повторно не отправить, не указав email](invoice.scenarios.md#sc-mail-resend-old-no-email) (EmailRequired) · [Повторно на пустой email — нельзя](invoice.scenarios.md#sc-mail-resend-empty-email) (EmailRequired) · [Черновик не отправить повторно](invoice.scenarios.md#sc-mail-resend-draft) (NotIssued) · [Оплаченный счёт повторно не отправляется](invoice.scenarios.md#sc-mail-resend-paid) (InvalidState) · [Отменённый счёт повторно не отправляется](invoice.scenarios.md#sc-mail-resend-cancelled) (InvalidState)

#### MarkMailSent

Письмо со счётом отправлено. Вызывает отправка (impl); счёт к этому времени мог быть оплачен или отменён.

- **Кто:** система.
- **Когда:** «Issued», «PartiallyPaid», «Overdue», «Paid», «Cancelled» — статус не меняется.
- **Отказ по статусу:** «Draft» — NotIssued.
- **Проверки:**
   1. `mailStatus` = «Sending» — иначе NotSending
- **Меняет:** `mailStatus` ← «Sent».
- **События:** [InvoiceMailSent](#invoicemailsent).
- **Примеры:** [Письмо отправлено](invoice.scenarios.md#sc-mail-sent) · [Счёт оплатили, пока письмо отправлялось](invoice.scenarios.md#sc-mail-sent-after-paid) · [Счёт отменили, пока письмо отправлялось](invoice.scenarios.md#sc-mail-sent-after-cancel) · [Письмо по частично оплаченному счёту отправлено](invoice.scenarios.md#sc-mail-sent-partially-paid) · [Письмо по просроченному счёту отправлено](invoice.scenarios.md#sc-mail-sent-overdue)
- **Отказы:** [Отметка без отправки — ошибка](invoice.scenarios.md#sc-mail-mark-not-sending) (NotSending) · [Черновик не отправляется](invoice.scenarios.md#sc-mail-mark-draft) (NotIssued)

#### MarkMailFailed

Отправить не удалось — после всех повторов.

- **Кто:** система.
- **Параметры:** *reason* (строка).
- **Когда:** «Issued», «PartiallyPaid», «Overdue», «Paid», «Cancelled» — статус не меняется.
- **Отказ по статусу:** «Draft» — NotIssued.
- **Проверки:**
   1. `mailStatus` = «Sending» — иначе NotSending
- **Меняет:** `mailStatus` ← «Failed»; `mailError` ← *reason*.
- **События:** [InvoiceMailFailed](#invoicemailfailed).
- **Примеры:** [Отправить не удалось](invoice.scenarios.md#sc-mail-failed) · [Письмо по частично оплаченному счёту не ушло](invoice.scenarios.md#sc-mail-failed-partially-paid) · [Счёт оплатили, а письмо не ушло](invoice.scenarios.md#sc-mail-failed-after-paid) · [Счёт отменили, а письмо не ушло](invoice.scenarios.md#sc-mail-failed-after-cancel)
- **Отказы:** [Отметка о неудаче без отправки — ошибка](invoice.scenarios.md#sc-mail-failed-not-sending) (NotSending) · [Черновик не отправляется — и неудачи у него нет](invoice.scenarios.md#sc-mail-failed-draft) (NotIssued)

#### AccruePenalty

Пени за день просрочки: 0,1% неоплаченного долга по строкам (после скидки, без пеней), вниз до копейки. Не больше долга по строкам; оплата засчитывается сначала в долг по строкам. Раз в день, со дня после срока.

- **Кто:** система (по таймеру).
- **Параметры:** *day* (дата).
- **Когда:** «Overdue» → «Overdue».
- **Отказ по статусу:** «Draft» — NotOverdue; «Issued» — NotOverdue; «PartiallyPaid» — NotOverdue; «Paid», «Cancelled» — InvalidState (конечные).
- **Проверки:**
   1. `dueDate` указан **и** *day* > `dueDate` — иначе PenaltyNotDue
   2. не (`penaltyDate` указан **и** `penaltyDate` ≥ *day*) — иначе PenaltyAlreadyAccrued
- **Меняет:** `penalty` ← `penalty` + `penaltyNext`; `penaltyLast` ← `penaltyNext`; `penaltyDate` ← *day*.
- **События:** [PenaltyAccrued](#penaltyaccrued).
- **Примеры:** [Начислить пени за день просрочки](invoice.scenarios.md#sc-penalty-accrue) · [Пени копятся по дням](invoice.scenarios.md#sc-penalty-accumulates) · [Пени — с неоплаченного остатка](invoice.scenarios.md#sc-penalty-partially-paid) · [Пени — с суммы после скидки](invoice.scenarios.md#sc-penalty-discount) · [Округление вниз до копейки](invoice.scenarios.md#sc-penalty-rounding) · [Последнее начисление урезается до предела](invoice.scenarios.md#sc-penalty-cap) · [На пределе пени не растут](invoice.scenarios.md#sc-penalty-at-cap) · [На перенесённые пени пени не начисляются](invoice.scenarios.md#sc-penalty-no-penalty-on-penalty) · [Долг по строкам оплачен — пени не начисляются](invoice.scenarios.md#sc-penalty-lines-paid)
- **Отказы:** [Второй раз за день пени не начисляются](invoice.scenarios.md#sc-penalty-same-day) (PenaltyAlreadyAccrued) · [В день срока оплаты пени ещё нет](invoice.scenarios.md#sc-penalty-before-due) (PenaltyNotDue) · [Черновику пени не начисляются](invoice.scenarios.md#sc-penalty-draft) (NotOverdue) · [Счёту до срока пени не начисляются](invoice.scenarios.md#sc-penalty-issued) (NotOverdue) · [Частично оплаченному счёту до срока пени не начисляются](invoice.scenarios.md#sc-penalty-partially-paid-not-overdue) (NotOverdue) · [Оплаченному счёту пени не начисляются](invoice.scenarios.md#sc-penalty-paid) (InvalidState) · [Отменённому счёту пени не начисляются](invoice.scenarios.md#sc-penalty-cancelled) (InvalidState)

### Инварианты

| | Всегда верно |
| --- | --- |
| inv-amount-nonneg | для каждого из `lines`: `amount` ≥ 0 |
| inv-issued-has-lines | `status` ∈ {«Draft», «Cancelled»} **или** `lines` не пусто |
| inv-issued-has-due | `status` ∈ {«Draft», «Cancelled»} **или** `dueDate` указан |
| inv-replaced-is-cancelled | `replacedBy` не указан **или** `status` = «Cancelled» |
| inv-paid-range | `paidAmount` ≥ 0 **и** `paidAmount` ≤ `total` |
| inv-unpaid | не (`status` ∈ {«Draft», «Issued»}) **или** `paidAmount` = 0 |
| inv-partial | `status` ≠ «PartiallyPaid» **или** (`allowPartial` **и** `paidAmount` > 0 **и** `paidAmount` < `total`) |
| inv-paid-full | `status` ≠ «Paid» **или** `paidAmount` = `total` |
| inv-discount-value | `discountValue` ≥ 0 |
| inv-discount-none | `discountKind` ≠ «None» **или** `discountValue` = 0 |
| inv-discount-amount | `discountKind` ≠ «Amount» **или** `discountValue` ≤ `subtotal` |
| inv-discount-percent | `discountKind` ≠ «Percent» **или** `discountValue` ≤ 100 |
| inv-fixed-discount-no-partial | не (`allowPartial` **и** `discountKind` = «Amount») |
| inv-issued-positive | `status` ∈ {«Draft», «Cancelled»} **или** `total` > 0 |
| inv-cancel-reason | (`status` = «Cancelled») ⇔ (`cancelReason` указан) |
| inv-mail-draft | `status` ≠ «Draft» **или** `mailStatus` = «None» |
| inv-mail-issued | `mailStatus` ≠ «None» **или** `status` ∈ {«Draft», «Cancelled»} |
| inv-penalty-nonneg | `penalty` ≥ 0 **и** `penaltyLast` ≥ 0 **и** `penaltyCarried` ≥ 0 |
| inv-penalty-cap | `penalty` ≤ `penaltyBase` |
| inv-penalty-overdue | `status` ∈ {«Overdue», «Cancelled»} **или** (`penalty` = 0 **и** `penaltyLast` = 0 **и** `penaltyDate` не указан) |

## Payment

Платёж — факт поступления денег: его либо зачисляют в счёт, либо возвращают клиенту.

Статус — `status`: начальный «Received», конечные «Applied», «Rejected».

### Поля

| Поле | Тип | Описание |
| --- | --- | --- |
| `id` | строка |  |
| `invoiceId` | ссылка на Invoice |  |
| `amount` | целое |  |

### Статусы

```mermaid
stateDiagram-v2
  [*] --> Received
  Received --> Applied: ProcessPayment
  Received --> Rejected: ProcessPayment
  Applied --> [*]
  Rejected --> [*]
```

### Что можно в каждом статусе

| Статус | ProcessPayment |
| --- | --- |
| Received | → Applied / Rejected |
| Applied | ✗ AlreadyProcessed |
| Rejected | ✗ AlreadyProcessed |

✓ — можно, статус не меняется; → — переход; ✗ — отказ с ошибкой; **?** — не решено.

### Команды

#### ProcessPayment

Разнести поступивший платёж. Сумма ровно по долгу — зачисляется; больше долга — зачисляется долг, переплата возвращается; меньше — зачисляется, только если разрешена оплата частями. Иначе платёж не зачисляется и возвращается целиком — так же, если счёт не ждёт оплаты: черновик, просрочен, оплачен или отменён.

- **Кто:** система.
- **Когда:** «Received».
- **Отказ по статусу:** «Applied» — AlreadyProcessed; «Rejected» — AlreadyProcessed.
- **Варианты** (первый подходящий):
   1. если `invoice.status` ∈ {«Issued», «PartiallyPaid»} **и** `amount` = `invoice.remaining` → «Applied»: вызывает invoice.ApplyPayment; события: [PaymentApplied](#paymentapplied)
   2. если `invoice.status` ∈ {«Issued», «PartiallyPaid»} **и** `amount` > `invoice.remaining` → «Applied»: создаёт Refund в «Requested» (ссылка `paymentId`; `amount` ← `amount` − `invoice.remaining`); вызывает invoice.ApplyPayment; события: [PaymentApplied](#paymentapplied), [RefundRequested](#refundrequested) (о созданном)
   3. если `invoice.status` ∈ {«Issued», «PartiallyPaid»} **и** `invoice.allowPartial` → «Applied»: вызывает invoice.ApplyPayment; события: [PaymentApplied](#paymentapplied)
   4. иначе → «Rejected»: создаёт Refund в «Requested» (ссылка `paymentId`; `amount` ← `amount`); события: [PaymentRejected](#paymentrejected), [RefundRequested](#refundrequested) (о созданном)
- **Примеры:** [Платёж на точную сумму оплачивает счёт](payment.scenarios.md#sc-payment-exact) · [Переплата — счёт оплачен, остаток возвращается](payment.scenarios.md#sc-payment-excess) · [При рассрочке меньший платёж зачисляется частично](payment.scenarios.md#sc-payment-partial) · [Платёж на остаток закрывает частично оплаченный счёт](payment.scenarios.md#sc-payment-rest) · [Переплата остатка — счёт закрыт, разница возвращается](payment.scenarios.md#sc-payment-rest-excess) · [Платёж на сумму без скидки — разница возвращается](payment.scenarios.md#sc-payment-discount-excess) · [Без рассрочки недоплата — отказ и возврат всей суммы](payment.scenarios.md#sc-payment-short) · [Платёж по просроченному счёту возвращается](payment.scenarios.md#sc-payment-overdue) · [Платёж по заменённому счёту возвращается](payment.scenarios.md#sc-payment-replaced) · [Второй платёж по оплаченному счёту возвращается](payment.scenarios.md#sc-payment-double)
- **Отказы:** [Зачисленный платёж повторно не обрабатывается](payment.scenarios.md#sc-repeat-applied) (AlreadyProcessed) · [Отклонённый платёж повторно не обрабатывается](payment.scenarios.md#sc-repeat-rejected) (AlreadyProcessed)

### Инварианты

| | Всегда верно |
| --- | --- |
| pay-amount-positive | `amount` > 0 |

## Refund

Возврат денег клиенту: весь платёж или переплата.

Статус — `status`: начальный «Requested», конечные «Completed».

### Поля

| Поле | Тип | Описание |
| --- | --- | --- |
| `id` | строка |  |
| `paymentId` | ссылка на Payment |  |
| `amount` | целое |  |

### Статусы

```mermaid
stateDiagram-v2
  [*] --> Requested
  Requested --> Completed: ConfirmRefund
  Completed --> [*]
```

### Что можно в каждом статусе

| Статус | ConfirmRefund |
| --- | --- |
| Requested | → Completed |
| Completed | ✗ InvalidState |

✓ — можно, статус не меняется; → — переход; ✗ — отказ с ошибкой; **?** — не решено.

### Команды

#### ConfirmRefund

Деньги клиенту возвращены.

- **Кто:** система.
- **Когда:** «Requested» → «Completed».
- **Отказ по статусу:** «Completed» — InvalidState (конечные).
- **События:** [RefundCompleted](#refundcompleted).
- **Примеры:** [Банк подтвердил возврат](payment.scenarios.md#sc-refund-confirm)

### Инварианты

| | Всегда верно |
| --- | --- |
| refund-amount-positive | `amount` > 0 |

## События

### LineAdded

В черновик добавлена строка.

- **Поля:** `invoiceId` (строка), `product` (строка), `amount` (целое).
- **Публикуют:** [Invoice.AddLine](#addline).

### DiscountSet

Назначена или убрана скидка на счёт.

- **Поля:** `invoiceId` (строка), `discountKind` ([DiscountKind](#discountkind)), `discountValue` (целое).
- **Публикуют:** [Invoice.SetDiscount](#setdiscount).

### InvoiceIssued

Счёт выставлен клиенту — в том числе новый счёт при замене.

- **Поля:** `invoiceId` (строка), `total` (целое), `dueDate` (дата), `allowPartial` (да/нет).
- **Публикуют:** [Invoice.IssueInvoice](#issueinvoice), [Invoice.ReplaceInvoice](#replaceinvoice).

### InvoiceMailRequested

Нужно отправить клиенту письмо со счётом.

- **Поля:** `invoiceId` (строка), `email` (строка).
- **Публикуют:** [Invoice.IssueInvoice](#issueinvoice), [Invoice.ReplaceInvoice](#replaceinvoice), [Invoice.ResendInvoice](#resendinvoice).

### InvoiceCancelled

Счёт отменён бухгалтером.

- **Поля:** `invoiceId` (строка), `cancelReason` (строка).
- **Публикуют:** [Invoice.CancelInvoice](#cancelinvoice).

### InvoiceMailSent

Письмо со счётом отправлено.

- **Поля:** `invoiceId` (строка), `email` (строка).
- **Публикуют:** [Invoice.MarkMailSent](#markmailsent).

### InvoiceMailFailed

Письмо со счётом отправить не удалось.

- **Поля:** `invoiceId` (строка), `email` (строка), `reason` (строка).
- **Публикуют:** [Invoice.MarkMailFailed](#markmailfailed).

### PenaltyAccrued

Начислены пени за день просрочки.

- **Поля:** `invoiceId` (строка), `day` (дата), `penaltyLast` (целое), `penalty` (целое).
- **Публикуют:** [Invoice.AccruePenalty](#accruepenalty).

### RefundCompleted

Деньги клиенту возвращены.

- **Поля:** `refundId` (строка), `paymentId` (строка), `amount` (целое).
- **Публикуют:** [Refund.ConfirmRefund](#confirmrefund).

### InvoiceReplaced

Просроченный счёт заменён новым и отменён.

- **Поля:** `invoiceId` (строка), `replacedBy` (строка).
- **Публикуют:** [Invoice.ReplaceInvoice](#replaceinvoice).

### InvoicePaid

Счёт оплачен полностью.

- **Поля:** `invoiceId` (строка), `paidAmount` (целое).
- **Публикуют:** [Invoice.ApplyPayment](#applypayment).

### InvoicePartiallyPaid

По счёту поступила часть оплаты.

- **Поля:** `invoiceId` (строка), `paidAmount` (целое), `remaining` (целое).
- **Публикуют:** [Invoice.ApplyPayment](#applypayment).

### InvoiceOverdue

Срок оплаты прошёл, счёт просрочен.

- **Поля:** `invoiceId` (строка), `remaining` (целое).
- **Публикуют:** [Invoice.MarkOverdue](#markoverdue).

### PaymentApplied

Платёж зачислен в счёт.

- **Поля:** `paymentId` (строка), `invoiceId` (строка), `amount` (целое).
- **Публикуют:** [Payment.ProcessPayment](#processpayment).

### PaymentRejected

Платёж не зачислен, деньги будут возвращены.

- **Поля:** `paymentId` (строка), `invoiceId` (строка), `amount` (целое).
- **Публикуют:** [Payment.ProcessPayment](#processpayment).

### RefundRequested

Нужно вернуть клиенту деньги.

- **Поля:** `refundId` (строка), `paymentId` (строка), `amount` (целое).
- **Публикуют:** [Payment.ProcessPayment](#processpayment).

## Ошибки

| Ошибка | Описание | Где |
| --- | --- | --- |
| InvalidState | Счёт, платёж или возврат уже закрыт — с ним больше ничего не сделать. | [AddLine](#addline), [SetDiscount](#setdiscount), [SetEmail](#setemail), [IssueInvoice](#issueinvoice), [ReplaceInvoice](#replaceinvoice), [ApplyPayment](#applypayment), [CancelInvoice](#cancelinvoice), [MarkOverdue](#markoverdue), [ResendInvoice](#resendinvoice), [AccruePenalty](#accruepenalty), [ConfirmRefund](#confirmrefund) |
| InvoiceLocked | Выставленный счёт не редактируется — его можно только заменить. | [AddLine](#addline), [SetDiscount](#setdiscount), [SetEmail](#setemail) |
| InvalidDiscount | Неверная скидка: отрицательная, процент больше 100 или ненулевое значение без вида скидки. | [SetDiscount](#setdiscount) |
| DiscountTooLarge | Скидка суммой больше суммы строк. | [SetDiscount](#setdiscount) |
| EmailRequired | Не указан email клиента. | [SetEmail](#setemail), [IssueInvoice](#issueinvoice), [ReplaceInvoice](#replaceinvoice), [ResendInvoice](#resendinvoice) |
| AlreadyIssued | Счёт уже выставлен. | [IssueInvoice](#issueinvoice) |
| InvoiceEmpty | В счёте нет ни одной строки. | [IssueInvoice](#issueinvoice) |
| InvoiceZeroTotal | Сумма счёта после скидки — ноль. | [IssueInvoice](#issueinvoice) |
| FixedDiscountNoPartial | Счёт со скидкой суммой нельзя выставить с оплатой частями. | [IssueInvoice](#issueinvoice) |
| NotOverdue | Действие доступно только для просроченного счёта. | [ReplaceInvoice](#replaceinvoice), [AccruePenalty](#accruepenalty) |
| NotIssued | Счёт ещё не выставлен — это черновик. | [ApplyPayment](#applypayment), [MarkOverdue](#markoverdue), [ResendInvoice](#resendinvoice), [MarkMailSent](#markmailsent), [MarkMailFailed](#markmailfailed) |
| OverdueNotPayable | Просроченный счёт не оплачивается — его нужно заменить. | [ApplyPayment](#applypayment) |
| Overpayment | Сумма больше, чем осталось оплатить. | [ApplyPayment](#applypayment) |
| PartialNotAllowed | Оплата частями по этому счёту не разрешена. | [ApplyPayment](#applypayment) |
| HasPayments | По счёту есть оплата — отменить нельзя. | [CancelInvoice](#cancelinvoice) |
| AlreadyPaid | Счёт уже оплачен. | [CancelInvoice](#cancelinvoice) |
| ReasonRequired | Нужно указать причину. | [CancelInvoice](#cancelinvoice) |
| AlreadySending | Письмо со счётом уже отправляется. | [ResendInvoice](#resendinvoice) |
| NotSending | Письмо со счётом сейчас не отправляется. | [MarkMailSent](#markmailsent), [MarkMailFailed](#markmailfailed) |
| PenaltyNotDue | Срок оплаты ещё не прошёл — пени не начисляются. | [AccruePenalty](#accruepenalty) |
| PenaltyAlreadyAccrued | Пени за этот день уже начислены. | [AccruePenalty](#accruepenalty) |
| AlreadyProcessed | Платёж уже разнесён. | [ProcessPayment](#processpayment) |

## Перечисления

### InvoiceStatus

Состояние счёта: черновик, выставлен, частично оплачен, просрочен, оплачен, отменён.

- «Draft»
- «Issued»
- «PartiallyPaid»
- «Overdue»
- «Paid»
- «Cancelled»

### DiscountKind

Скидка на счёт: нет, суммой или процентом от суммы строк.

- «None»
- «Amount»
- «Percent»

### MailStatus

Отправка счёта клиенту: нет (черновик), отправляется, отправлен, не удалось.

- «None»
- «Sending»
- «Sent»
- «Failed»

### PaymentStatus

Состояние платежа: получен, зачислен в счёт, не зачислен (деньги возвращаются).

- «Received»
- «Applied»
- «Rejected»

### RefundStatus

Состояние возврата: запрошен, выполнен.

- «Requested»
- «Completed»
