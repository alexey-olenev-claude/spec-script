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
       + LineAdded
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

## Выставление

Выставить можно только черновик, в котором есть хотя бы одна строка.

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

Просроченный счёт можно заменить новым. Старый счёт отменяется, новый ссылается на него, строки копируются. Новый счёт — на полную сумму, уже оплаченное засчитывается в него. Если замена тоже просрочится, её можно заменить снова.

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
       + InvoicePartiallyPaid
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
       + InvoiceCancelled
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
