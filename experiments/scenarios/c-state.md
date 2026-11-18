# Счёт: выставление и оплата

Вариант C: given = состояние агрегата, сценарии внутри Markdown.

Счёт создаётся черновиком, бухгалтер выставляет его клиенту, после оплаты счёт закрывается. Если срок прошёл, счёт становится просроченным, но оплатить его всё ещё можно.

## Выставление

Выставить можно только черновик, в котором есть хотя бы одна строка.

```scenario issue/happy
given: Invoice { status: Draft, lines: [{ product: "Консультация", amount: 1000 }] }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  Invoice { status: Issued, dueDate: 2026-12-01 } + InvoiceIssued
```

Пустой счёт нельзя провести в бухгалтерии, поэтому выставлять его запрещено.

```scenario issue/empty
given: Invoice { status: Draft, lines: [] }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error InvoiceEmpty
```

## Оплата

Оплату отмечает система, когда приходит платёж.

```scenario pay/happy
given: Invoice { status: Issued }
when:  MarkPaid by System
then:  Invoice { status: Paid } + InvoicePaid
```

```scenario pay/draft
given: Invoice { status: Draft }
when:  MarkPaid by System
then:  error NotIssued
```

Просрочка не мешает оплате.

```scenario overdue/pay
given: Invoice { status: Overdue, dueDate: 2026-12-01 }
when:  MarkPaid by System
then:  Invoice { status: Paid } + InvoicePaid
```

## Отмена

Оплаченный счёт отменить нельзя: деньги уже получены, нужен возврат, а не отмена.

```scenario cancel/paid
given: Invoice { status: Paid }
when:  CancelInvoice { reason: "ошибка" } by Accountant
then:  error AlreadyPaid
```
