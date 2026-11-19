<!-- Сгенерировано из spec/invoice.scenarios.yaml. Не редактировать. -->

# Счёт: выставление и оплата

Счёт создаётся черновиком, бухгалтер выставляет его клиенту, после оплаты счёт закрывается. Если срок прошёл, счёт становится просроченным: оплатить его уже нельзя, только заменить новым.

## Черновик

Строки можно менять только в черновике. Выставленный счёт не редактируется — его заменяют новым.

**Добавить строку в черновик**

```
given: Invoice { status: Draft, lines: [] }
when:  AddLine { product: Консультация, amount: 1000 } by Accountant
then:  Invoice { status: Draft, lines: [ { product: Консультация, amount: 1000 } ] }
       + LineAdded { invoiceId: inv-1, product: Консультация, amount: 1000 }
```

**В выставленный счёт строку не добавить** — Выставленный счёт уже у клиента. Чтобы изменить его, нужно выставить замену.

```
given: Invoice { status: Issued }
when:  AddLine { product: Доработка, amount: 500 } by Accountant
then:  error InvoiceLocked
```

**В просроченный счёт строку не добавить**

```
given: Invoice { status: Overdue }
when:  AddLine { product: Доработка, amount: 500 } by Accountant
then:  error InvoiceLocked
```

**В частично оплаченный счёт строку не добавить**

```
given: Invoice { status: PartiallyPaid }
when:  AddLine { product: Доработка, amount: 500 } by Accountant
then:  error InvoiceLocked
```

## Скидка

Скидку на весь счёт бухгалтер назначает в черновике — суммой или процентом от суммы строк. Скидка одна: новая заменяет прежнюю, скидка 0 убирает её. Скидка суммой не больше суммы строк, процент — от 0 до 100. Процентная скидка пересчитывается при добавлении строк и округляется вниз до копейки. Клиент платит сумму после скидки. Скидка суммой несовместима с рассрочкой: такой счёт выставляется только без неё.

**Скидка суммой в черновике**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Amount, value: 200 } by Accountant
then:  Invoice { status: Draft, discountKind: Amount, discountValue: 200 }
       + DiscountSet { discountKind: Amount, discountValue: 200 }
```

**Процентная скидка заменяет скидку суммой** — Скидка у счёта одна — новая заменяет прежнюю.

```
given: Invoice { status: Draft, discountKind: Amount, discountValue: 200 }
when:  SetDiscount { kind: Percent, value: 10 } by Accountant
then:  Invoice { status: Draft, discountKind: Percent, discountValue: 10 }
       + DiscountSet
```

**Скидка суммой заменяет процентную**

```
given: Invoice { status: Draft, discountKind: Percent, discountValue: 10 }
when:  SetDiscount { kind: Amount, value: 300 } by Accountant
then:  Invoice { status: Draft, discountKind: Amount, discountValue: 300 }
       + DiscountSet
```

**Скидка 0 убирает скидку**

```
given: Invoice { status: Draft, discountKind: Percent, discountValue: 10 }
when:  SetDiscount { kind: Amount, value: 0 } by Accountant
then:  Invoice { status: Draft, discountKind: None, discountValue: 0 }
       + DiscountSet
```

**Убрать скидку явно**

```
given: Invoice { status: Draft, discountKind: Amount, discountValue: 200 }
when:  SetDiscount { kind: None, value: 0 } by Accountant
then:  Invoice { status: Draft, discountKind: None, discountValue: 0 }
       + DiscountSet
```

**Без вида скидки значение должно быть 0**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: None, value: 100 } by Accountant
then:  error InvalidDiscount
```

**Скидка больше суммы строк запрещена**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Amount, value: 1500 } by Accountant
then:  error DiscountTooLarge
```

**Отрицательная скидка запрещена**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Amount, value: -100 } by Accountant
then:  error InvalidDiscount
```

**Скидка больше 100% запрещена**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Percent, value: 150 } by Accountant
then:  error InvalidDiscount
```

**Отрицательный процент запрещён**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Percent, value: -5 } by Accountant
then:  error InvalidDiscount
```

**В выставленном счёте скидку не назначить** — Выставленный счёт уже у клиента — его не меняют, как и строки.

```
given: Invoice { status: Issued }
when:  SetDiscount { kind: Amount, value: 200 } by Accountant
then:  error InvoiceLocked
```

**В частично оплаченном счёте скидку не назначить**

```
given: Invoice { status: PartiallyPaid }
when:  SetDiscount { kind: Percent, value: 10 } by Accountant
then:  error InvoiceLocked
```

**В просроченном счёте скидку не назначить**

```
given: Invoice { status: Overdue }
when:  SetDiscount { kind: Amount, value: 200 } by Accountant
then:  error InvoiceLocked
```

## Выставление

Выставить можно только черновик, в котором есть хотя бы одна строка и сумма после скидки больше нуля.

**Выставить счёт со строками**

```
given: Invoice { status: Draft, lines: [ { product: Консультация, amount: 1000 } ] }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  Invoice { status: Issued, dueDate: 2026-12-01 }
       + InvoiceIssued
```

**Выставить счёт с рассрочкой**

```
given: Invoice { status: Draft }
when:  IssueInvoice { dueDate: 2026-12-01, allowPartial: true } by Accountant
then:  Invoice { status: Issued, allowPartial: true, paidAmount: 0 }
       + InvoiceIssued
```

**Нельзя выставить пустой счёт** — Пустой счёт нельзя провести в бухгалтерии.

```
given: Invoice { status: Draft, lines: [] }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error InvoiceEmpty
```

**Выставить счёт со скидкой**

```
given: Invoice { status: Draft, discountKind: Amount, discountValue: 200 }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  Invoice {
  status: Issued,
  discountKind: Amount,
  discountValue: 200,
  dueDate: 2026-12-01
}
       + InvoiceIssued { invoiceId: inv-1, total: 800, dueDate: 2026-12-01, allowPartial: false }
```

**Со скидкой суммой рассрочку не разрешить** — Скидка суммой даётся только при оплате целиком.

```
given: Invoice { status: Draft, discountKind: Amount, discountValue: 200 }
when:  IssueInvoice { dueDate: 2026-12-01, allowPartial: true } by Accountant
then:  error FixedDiscountNoPartial
```

**С процентной скидкой рассрочка разрешена**

```
given: Invoice { status: Draft, discountKind: Percent, discountValue: 10 }
when:  IssueInvoice { dueDate: 2026-12-01, allowPartial: true } by Accountant
then:  Invoice {
  status: Issued,
  allowPartial: true,
  discountKind: Percent,
  discountValue: 10
}
       + InvoiceIssued
```

**Счёт на ноль после скидки не выставить** — Выставлять клиенту нечего — такой счёт отменяют, а не выставляют.

```
given: Invoice { status: Draft, discountKind: Percent, discountValue: 100 }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error InvoiceZeroTotal
```

**Скидка суммой на весь счёт — выставить нельзя**

```
given: Invoice { status: Draft, discountKind: Amount, discountValue: 1000 }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error InvoiceZeroTotal
```

**Повторно выставить нельзя** — Для повторного выставления есть замена.

```
given: Invoice { status: Issued }
when:  IssueInvoice { dueDate: 2027-01-15 } by Accountant
then:  error AlreadyIssued
```

**Повторно выставить частично оплаченный нельзя**

```
given: Invoice { status: PartiallyPaid }
when:  IssueInvoice { dueDate: 2027-01-15 } by Accountant
then:  error AlreadyIssued
```

**Повторно выставить просроченный нельзя**

```
given: Invoice { status: Overdue }
when:  IssueInvoice { dueDate: 2027-01-15 } by Accountant
then:  error AlreadyIssued
```

## Замена

Просроченный счёт можно заменить новым. Старый счёт отменяется, новый ссылается на него, строки копируются. Новый счёт — на полную сумму, уже оплаченное засчитывается в него. Скидка переходит в новый счёт в том же виде — сумма к оплате не меняется. Если замена тоже просрочится, её можно заменить снова.

**Заменить просроченный счёт** — Клиент не оплатил вовремя — выставляем новый счёт с новым сроком.

```
given: Invoice { status: Overdue }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  Invoice { status: Cancelled, replacedBy: inv-1-r, cancelReason: заменён }
       + создан Invoice { status: Issued, replaces: inv-1, dueDate: 2027-01-15 }
       + InvoiceReplaced
       + InvoiceIssued
```

**Замена частично оплаченного просроченного счёта** — Новый счёт на полную сумму, уже полученные 400 засчитываются в него.

```
given: Invoice { status: Overdue, allowPartial: true, paidAmount: 400 }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  Invoice { status: Cancelled, replacedBy: inv-1-r, cancelReason: заменён }
       + создан Invoice {
  status: PartiallyPaid,
  replaces: inv-1,
  paidAmount: 400,
  allowPartial: true,
  dueDate: 2027-01-15
}
       + InvoiceReplaced
       + InvoiceIssued { invoiceId: inv-1-r, total: 1000, allowPartial: true }
```

**Скидка переходит в замену** — Клиенту обещана скидка — замена из-за срока её не отменяет.

```
given: Invoice { status: Overdue, discountKind: Amount, discountValue: 200 }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  Invoice { status: Cancelled, replacedBy: inv-1-r, cancelReason: заменён }
       + создан Invoice {
  status: Issued,
  replaces: inv-1,
  discountKind: Amount,
  discountValue: 200,
  dueDate: 2027-01-15
}
       + InvoiceReplaced { invoiceId: inv-1, replacedBy: inv-1-r }
       + InvoiceIssued { invoiceId: inv-1-r, total: 800, dueDate: 2027-01-15 }
```

**Замена частично оплаченного счёта с процентной скидкой** — Строки 1000, скидка 10% — к оплате 900, получено 400. Новый счёт с той же скидкой, 400 засчитываются, к доплате те же 500.


```
given: Invoice {
  status: Overdue,
  allowPartial: true,
  discountKind: Percent,
  discountValue: 10,
  paidAmount: 400
}
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  Invoice { status: Cancelled, replacedBy: inv-1-r, cancelReason: заменён }
       + создан Invoice {
  status: PartiallyPaid,
  replaces: inv-1,
  paidAmount: 400,
  discountKind: Percent,
  discountValue: 10
}
       + InvoiceReplaced
       + InvoiceIssued
```

**При повторной замене скидка переходит дальше**

```
given: Invoice {
  id: inv-1-r,
  status: Overdue,
  replaces: inv-1,
  discountKind: Percent,
  discountValue: 10
}
when:  ReplaceInvoice { dueDate: 2027-02-15 } by Accountant
then:  Invoice { status: Cancelled, replacedBy: inv-1-r-r, cancelReason: заменён }
       + создан Invoice {
  status: Issued,
  replaces: inv-1-r,
  discountKind: Percent,
  discountValue: 10,
  dueDate: 2027-02-15
}
       + InvoiceReplaced
       + InvoiceIssued
```

**Частично оплаченный счёт до срока заменить нельзя**

```
given: Invoice { status: PartiallyPaid }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  error NotOverdue
```

**Выставленный счёт заменить нельзя** — По нему в этот момент может идти оплата.

```
given: Invoice { status: Issued }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  error NotOverdue
```

**Черновик заменить нельзя** — Черновик можно просто отредактировать.

```
given: Invoice { status: Draft }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  error NotOverdue
```

**Просроченную замену можно заменить снова**

```
given: Invoice { id: inv-1-r, status: Overdue, replaces: inv-1 }
when:  ReplaceInvoice { dueDate: 2027-02-15 } by Accountant
then:  Invoice { status: Cancelled, replacedBy: inv-1-r-r, cancelReason: заменён }
       + создан Invoice { status: Issued, replaces: inv-1-r, dueDate: 2027-02-15 }
       + InvoiceReplaced
       + InvoiceIssued
```

## Оплата

Оплату зачисляет система при обработке платежа. Частями — только если в счёте разрешена рассрочка: тогда счёт становится частично оплаченным, пока не оплачен полностью.

**Полная оплата**

```
given: Invoice { status: Issued }
when:  ApplyPayment { amount: 1000 } by System
then:  Invoice { status: Paid, paidAmount: 1000 }
       + InvoicePaid
```

**Частичная оплата при рассрочке**

```
given: Invoice { status: Issued, allowPartial: true }
when:  ApplyPayment { amount: 400 } by System
then:  Invoice { status: PartiallyPaid, paidAmount: 400 }
       + InvoicePartiallyPaid { paidAmount: 400, remaining: 600 }
```

**Ещё одна частичная оплата**

```
given: Invoice { status: PartiallyPaid, paidAmount: 400 }
when:  ApplyPayment { amount: 200 } by System
then:  Invoice { status: PartiallyPaid, paidAmount: 600 }
       + InvoicePartiallyPaid
```

**Оплата остатка закрывает счёт**

```
given: Invoice { status: PartiallyPaid, paidAmount: 400 }
when:  ApplyPayment { amount: 600 } by System
then:  Invoice { status: Paid, paidAmount: 1000 }
       + InvoicePaid
```

**Счёт со скидкой оплачивается суммой после скидки**

```
given: Invoice { status: Issued, discountKind: Amount, discountValue: 200 }
when:  ApplyPayment { amount: 800 } by System
then:  Invoice { status: Paid, paidAmount: 800 }
       + InvoicePaid
```

**Процентная скидка округляется вниз до копейки** — Строки 1000 + 333 = 1333, скидка 15% = 199,95 → 199. К оплате 1134.

```
given: Invoice {
  status: Issued,
  lines:
    [
      { product: Консультация, amount: 1000 },
      { product: Доработка, amount: 333 }
    ],
  discountKind: Percent,
  discountValue: 15
}
when:  ApplyPayment { amount: 1134 } by System
then:  Invoice { status: Paid, paidAmount: 1134 }
       + InvoicePaid
```

**Зачислить больше суммы после скидки нельзя**

```
given: Invoice { status: Issued, discountKind: Amount, discountValue: 200 }
when:  ApplyPayment { amount: 1000 } by System
then:  error Overpayment
```

**Без рассрочки частичная оплата запрещена**

```
given: Invoice { status: Issued, allowPartial: false }
when:  ApplyPayment { amount: 400 } by System
then:  error PartialNotAllowed
```

**Зачислить больше суммы счёта нельзя** — Переплату платёж возвращает сам — в счёт попадает только остаток.

```
given: Invoice { status: PartiallyPaid, paidAmount: 400 }
when:  ApplyPayment { amount: 700 } by System
then:  error Overpayment
```

**Нельзя оплатить черновик**

```
given: Invoice { status: Draft }
when:  ApplyPayment { amount: 1000 } by System
then:  error NotIssued
```

**Просроченный счёт оплатить нельзя** — Просроченный счёт можно только заменить новым — так оплата не придёт по счёту, который в этот момент заменяют.

```
given: Invoice { status: Overdue }
when:  ApplyPayment { amount: 1000 } by System
then:  error OverdueNotPayable
```

## Отмена

При отмене бухгалтер указывает причину — она сохраняется в счёте. Счёт, отменённый заменой, получает причину «заменён».

**Отменить черновик**

```
given: Invoice { status: Draft }
when:  CancelInvoice { reason: не нужен } by Accountant
then:  Invoice { status: Cancelled, cancelReason: не нужен }
       + InvoiceCancelled { invoiceId: inv-1, cancelReason: не нужен }
```

**Отменить выставленный счёт**

```
given: Invoice { status: Issued }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  Invoice { status: Cancelled, cancelReason: клиент отказался }
       + InvoiceCancelled
```

**Отменить просроченный счёт**

```
given: Invoice { status: Overdue }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  Invoice { status: Cancelled, cancelReason: клиент отказался }
       + InvoiceCancelled
```

**Без причины отменить нельзя**

```
given: Invoice { status: Issued }
when:  CancelInvoice { reason: "" } by Accountant
then:  error ReasonRequired
```

**Частично оплаченный счёт отменить нельзя**

```
given: Invoice { status: PartiallyPaid }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  error HasPayments
```

**Просроченный счёт с оплатами отменить нельзя** — По нему уже получены деньги — его можно только заменить.

```
given: Invoice { status: Overdue, allowPartial: true, paidAmount: 400 }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  error HasPayments
```

**Оплаченный счёт отменить нельзя** — Деньги уже получены, нужен возврат, а не отмена.

```
given: Invoice { status: Paid }
when:  CancelInvoice { reason: ошибка } by Accountant
then:  error AlreadyPaid
```
