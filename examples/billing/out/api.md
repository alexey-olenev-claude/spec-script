<!-- Сгенерировано из go/api/zz_openapi.json и модели командой specscript render / gen. Не редактировать. -->

# HTTP API

Участник — по умолчанию заголовки X-Actor и X-Actor-Id (api.WithActor — свой способ). Машиночитаемый контракт — `go/api/zz_openapi.json` (и `GET /openapi.json` у сервиса). Ошибка — JSON `{ "error": код, "field"?, "detail"? }`; коды отказов по правилам модели — в ответе 422. Команды возвращают агрегат после команды и его версию в `ETag`; `If-Match` — выполнить, только если версия не менялась.

<a id="codes"></a>**Коды ответов:**

| Код | Когда |
| --- | --- |
| 400 | запрос не соответствует DTO или значение вне типа |
| 401 | нет участника |
| 403 | роль не читает этот агрегат; команда не разрешена участнику |
| 404 | не найден или не виден участнику; не найден |
| 409 | изменён одновременно другим запросом |
| 412 | If-Match не совпал с версией |
| 422 | отказ по правилу модели |

<a id="содержание"></a>

## Содержание

- [1. Счёт](#api-invoice) — [GET /invoices/{id}](#op-getinvoice) · [POST /invoices/{id}/add-line](#op-addline) · [POST /invoices/{id}/set-discount](#op-setdiscount) · [POST /invoices/{id}/set-email](#op-setemail) · [POST /invoices/{id}/issue](#op-issueinvoice) · [POST /invoices/{id}/replace](#op-replaceinvoice) · [POST /invoices/{id}/cancel](#op-cancelinvoice) · [POST /invoices/{id}/resend](#op-resendinvoice)
- [2. Платёж](#api-payment) — [GET /payments/{id}](#op-getpayment)
- [3. Возврат](#api-refund) — [GET /refunds/{id}](#op-getrefund)
- [4. Схемы](#api-schemas) — [InvoiceLineView](#s-invoicelineview) · [InvoiceView](#s-invoiceview) · [PaymentView](#s-paymentview) · [RefundView](#s-refundview) · [AddLineRequest](#s-addlinerequest) · [SetDiscountRequest](#s-setdiscountrequest) · [SetEmailRequest](#s-setemailrequest) · [IssueInvoiceRequest](#s-issueinvoicerequest) · [ReplaceInvoiceRequest](#s-replaceinvoicerequest) · [CancelInvoiceRequest](#s-cancelinvoicerequest) · [ResendInvoiceRequest](#s-resendinvoicerequest) · [Error](#s-error)

<a id="api-invoice"></a>

## 1. Счёт · `Invoice`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/invoices/{id}`](#op-getinvoice) | Счёт по id | бухгалтер |
| POST | [`/invoices/{id}/add-line`](#op-addline) | Добавить строку | бухгалтер |
| POST | [`/invoices/{id}/set-discount`](#op-setdiscount) | Назначить скидку | бухгалтер |
| POST | [`/invoices/{id}/set-email`](#op-setemail) | Указать email | бухгалтер |
| POST | [`/invoices/{id}/issue`](#op-issueinvoice) | Выставить счёт | бухгалтер |
| POST | [`/invoices/{id}/replace`](#op-replaceinvoice) | Заменить счёт | бухгалтер |
| POST | [`/invoices/{id}/cancel`](#op-cancelinvoice) | Отменить счёт | бухгалтер |
| POST | [`/invoices/{id}/resend`](#op-resendinvoice) | Отправить повторно | бухгалтер |

<a id="op-getinvoice"></a>

### 1.1. GET `/invoices/{id}` — Счёт по id

- **В модели:** [Счёт по id](model.md#invoice).
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Invoice — [InvoiceView](#s-invoiceview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-addline"></a>

### 1.2. POST `/invoices/{id}/add-line` — Добавить строку

- **В модели:** [Добавить строку](model.md#addline) — `AddLine: Draft → Draft`.
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [AddLineRequest](#s-addlinerequest) (можно пустое).
- **Ответ 200:** Invoice после команды — [InvoiceView](#s-invoiceview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [Уже закрыт](model.md#invalidstate) `InvalidState`, [Счёт не редактируется](model.md#invoicelocked) `InvoiceLocked`.

<a id="op-setdiscount"></a>

### 1.3. POST `/invoices/{id}/set-discount` — Назначить скидку

- **В модели:** [Назначить скидку](model.md#setdiscount) — `SetDiscount: Draft → Draft`.
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [SetDiscountRequest](#s-setdiscountrequest) (можно пустое).
- **Ответ 200:** Invoice после команды — [InvoiceView](#s-invoiceview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [Скидка больше суммы строк](model.md#discounttoolarge) `DiscountTooLarge`, [Неверная скидка](model.md#invaliddiscount) `InvalidDiscount`, [Уже закрыт](model.md#invalidstate) `InvalidState`, [Счёт не редактируется](model.md#invoicelocked) `InvoiceLocked`.

<a id="op-setemail"></a>

### 1.4. POST `/invoices/{id}/set-email` — Указать email

- **В модели:** [Указать email](model.md#setemail) — `SetEmail: Draft → Draft`.
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [SetEmailRequest](#s-setemailrequest) (можно пустое).
- **Ответ 200:** Invoice после команды — [InvoiceView](#s-invoiceview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [Нет email](model.md#emailrequired) `EmailRequired`, [Уже закрыт](model.md#invalidstate) `InvalidState`, [Счёт не редактируется](model.md#invoicelocked) `InvoiceLocked`.

<a id="op-issueinvoice"></a>

### 1.5. POST `/invoices/{id}/issue` — Выставить счёт

- **В модели:** [Выставить счёт](model.md#issueinvoice) — `IssueInvoice: Draft → Issued`.
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [IssueInvoiceRequest](#s-issueinvoicerequest) (можно пустое).
- **Ответ 200:** Invoice после команды — [InvoiceView](#s-invoiceview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [Уже выставлен](model.md#alreadyissued) `AlreadyIssued`, [Нет email](model.md#emailrequired) `EmailRequired`, [Скидка суммой и оплата частями](model.md#fixeddiscountnopartial) `FixedDiscountNoPartial`, [Уже закрыт](model.md#invalidstate) `InvalidState`, [Нет строк](model.md#invoiceempty) `InvoiceEmpty`, [К оплате — ноль](model.md#invoicezerototal) `InvoiceZeroTotal`.

<a id="op-replaceinvoice"></a>

### 1.6. POST `/invoices/{id}/replace` — Заменить счёт

- **В модели:** [Заменить счёт](model.md#replaceinvoice) — `ReplaceInvoice: Overdue → Cancelled`.
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [ReplaceInvoiceRequest](#s-replaceinvoicerequest) (можно пустое).
- **Ответ 200:** Invoice после команды — [InvoiceView](#s-invoiceview); заголовки `ETag`.
- **Ответ 201:** создан Invoice — [InvoiceView](#s-invoiceview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [Нет email](model.md#emailrequired) `EmailRequired`, [Уже закрыт](model.md#invalidstate) `InvalidState`, [Не просрочен](model.md#notoverdue) `NotOverdue`.

<a id="op-cancelinvoice"></a>

### 1.7. POST `/invoices/{id}/cancel` — Отменить счёт

- **В модели:** [Отменить счёт](model.md#cancelinvoice) — `CancelInvoice: Draft, Issued, Overdue → Cancelled`.
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [CancelInvoiceRequest](#s-cancelinvoicerequest) (можно пустое).
- **Ответ 200:** Invoice после команды — [InvoiceView](#s-invoiceview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [Уже оплачен](model.md#alreadypaid) `AlreadyPaid`, [Есть оплата](model.md#haspayments) `HasPayments`, [Уже закрыт](model.md#invalidstate) `InvalidState`, [Нет причины](model.md#reasonrequired) `ReasonRequired`.

<a id="op-resendinvoice"></a>

### 1.8. POST `/invoices/{id}/resend` — Отправить повторно

- **В модели:** [Отправить повторно](model.md#resendinvoice) — `ResendInvoice: Issued, PartiallyPaid, Overdue → статус не меняется`.
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [ResendInvoiceRequest](#s-resendinvoicerequest) (можно пустое).
- **Ответ 200:** Invoice после команды — [InvoiceView](#s-invoiceview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [Уже отправляется](model.md#alreadysending) `AlreadySending`, [Нет email](model.md#emailrequired) `EmailRequired`, [Уже закрыт](model.md#invalidstate) `InvalidState`, [Не выставлен](model.md#notissued) `NotIssued`.

[↑ к содержанию](#содержание)

<a id="api-payment"></a>

## 2. Платёж · `Payment`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/payments/{id}`](#op-getpayment) | Платёж по id | бухгалтер |

<a id="op-getpayment"></a>

### 2.1. GET `/payments/{id}` — Платёж по id

- **В модели:** [Платёж по id](model.md#payment).
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Payment — [PaymentView](#s-paymentview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

[↑ к содержанию](#содержание)

<a id="api-refund"></a>

## 3. Возврат · `Refund`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/refunds/{id}`](#op-getrefund) | Возврат по id | бухгалтер |

<a id="op-getrefund"></a>

### 3.1. GET `/refunds/{id}` — Возврат по id

- **В модели:** [Возврат по id](model.md#refund).
- **Кто:** бухгалтер.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Refund — [RefundView](#s-refundview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

[↑ к содержанию](#содержание)

<a id="api-schemas"></a>

## 4. Схемы

Тела запросов и ответов (JSON). Поля — как в модели; «только чтение» — вычисляемые.

<a id="s-invoicelineview"></a>

### 4.1. `InvoiceLineView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `product` | строка | да |  |
| `amount` | целое | да |  |

<a id="s-invoiceview"></a>

### 4.2. `InvoiceView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Draft`, `Issued`, `PartiallyPaid`, `Overdue`, `Paid`, `Cancelled`) | да |  |
| `lines` | список: [InvoiceLineView](#s-invoicelineview) | да |  |
| `dueDate` | дата, может быть null | да |  |
| `allowPartial` | да/нет | да |  |
| `paidAmount` | целое | да |  |
| `discountKind` | строка (`None`, `Amount`, `Percent`) | да |  |
| `discountValue` | целое | да |  |
| `email` | строка, может быть null | да |  |
| `mailStatus` | строка (`None`, `Sending`, `Sent`, `Failed`) | да |  |
| `mailError` | строка, может быть null | да |  |
| `penalty` | целое | да |  |
| `penaltyLast` | целое | да |  |
| `penaltyDate` | дата, может быть null | да |  |
| `penaltyCarried` | целое | да |  |
| `cancelReason` | строка, может быть null | да |  |
| `replaces` | строка, может быть null | да | ID: Invoice |
| `replacedBy` | строка, может быть null | да | ID: Invoice |
| `subtotal` | целое | да | только чтение; вычисляемое: sum(self.lines.map(l, l.amount)) |
| `discount` | целое | да | только чтение; вычисляемое: self.discountKind == 'Percent' ? self.subtotal * self.discountValue / 100 : (self.discountKind == 'Amount' ? self.discountValue : 0) |
| `total` | целое | да | только чтение; вычисляемое: self.subtotal - self.discount + self.penaltyCarried + self.penalty |
| `penaltyBase` | целое | да | только чтение; вычисляемое: self.subtotal - self.discount - self.paidAmount > 0 ? self.subtotal - self.discount - self.paidAmount : 0 |
| `penaltyNext` | целое | да | только чтение; вычисляемое: self.penaltyBase / 1000 < self.penaltyBase - self.penalty ? self.penaltyBase / 1000 : self.penaltyBase - self.penalty |
| `remaining` | целое | да | только чтение; вычисляемое: self.total - self.paidAmount |

<a id="s-paymentview"></a>

### 4.3. `PaymentView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Received`, `Applied`, `Rejected`) | да |  |
| `invoiceId` | строка | да | ID: Invoice |
| `amount` | целое | да |  |

<a id="s-refundview"></a>

### 4.4. `RefundView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Requested`, `Completed`) | да |  |
| `paymentId` | строка | да | ID: Payment |
| `amount` | целое | да |  |

<a id="s-addlinerequest"></a>

### 4.5. `AddLineRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `product` | строка | да |  |
| `amount` | целое | да |  |

<a id="s-setdiscountrequest"></a>

### 4.6. `SetDiscountRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `kind` | строка (`None`, `Amount`, `Percent`) | да |  |
| `value` | целое | да |  |

<a id="s-setemailrequest"></a>

### 4.7. `SetEmailRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `email` | строка | да |  |

<a id="s-issueinvoicerequest"></a>

### 4.8. `IssueInvoiceRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `dueDate` | дата | да |  |
| `allowPartial` | да/нет | нет |  |

<a id="s-replaceinvoicerequest"></a>

### 4.9. `ReplaceInvoiceRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `dueDate` | дата | да |  |
| `email` | строка, может быть null | нет |  |

<a id="s-cancelinvoicerequest"></a>

### 4.10. `CancelInvoiceRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `reason` | строка | да |  |

<a id="s-resendinvoicerequest"></a>

### 4.11. `ResendInvoiceRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `email` | строка, может быть null | нет |  |

<a id="s-error"></a>

### 4.12. `Error`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `error` | строка | да | код ошибки |
| `field` | строка | нет |  |
| `reason` | строка | нет | причина неверного запроса (400): по ней клиент показывает свой текст (specrt.Messages) |
| `detail` | строка | нет |  |

[↑ к содержанию](#содержание)
