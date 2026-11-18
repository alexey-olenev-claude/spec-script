# Счёт: выставление и оплата

Вариант D: given = история событий, сценарии внутри Markdown.

Счёт создаётся черновиком, бухгалтер выставляет его клиенту, после оплаты счёт закрывается. Если срок прошёл, счёт становится просроченным, но оплатить его всё ещё можно.

## Выставление

Выставить можно только черновик, в котором есть хотя бы одна строка.

```scenario issue/happy
given: InvoiceCreated
       LineAdded { product: "Консультация", amount: 1000 }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  InvoiceIssued { dueDate: 2026-12-01 }
```

Пустой счёт нельзя провести в бухгалтерии, поэтому выставлять его запрещено.

```scenario issue/empty
given: InvoiceCreated
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error InvoiceEmpty
```

## Оплата

Оплату отмечает система, когда приходит платёж.

```scenario pay/happy
given: InvoiceCreated
       LineAdded { product: "Консультация", amount: 1000 }
       InvoiceIssued { dueDate: 2026-12-01 }
when:  MarkPaid by System
then:  InvoicePaid
```

```scenario pay/draft
given: InvoiceCreated
when:  MarkPaid by System
then:  error NotIssued
```

Просрочка не мешает оплате.

```scenario overdue/pay
given: InvoiceCreated
       LineAdded { product: "Консультация", amount: 1000 }
       InvoiceIssued { dueDate: 2026-12-01 }
       InvoiceOverdue
when:  MarkPaid by System
then:  InvoicePaid
```

## Отмена

Оплаченный счёт отменить нельзя: деньги уже получены, нужен возврат, а не отмена.

```scenario cancel/paid
given: InvoiceCreated
       LineAdded { product: "Консультация", amount: 1000 }
       InvoiceIssued { dueDate: 2026-12-01 }
       InvoicePaid
when:  CancelInvoice { reason: "ошибка" } by Accountant
then:  error AlreadyPaid
```
