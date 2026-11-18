<!-- Сгенерировано из spec/invoice.scenarios.yaml. Не редактировать. -->

# Счёт: выставление и оплата

Счёт создаётся черновиком, бухгалтер выставляет его клиенту, после оплаты счёт закрывается. Если срок прошёл, счёт становится просроченным: оплатить его уже нельзя, только заменить новым.

## Черновик

Строки можно менять только в черновике. Выставленный счёт не редактируется — его заменяют новым.

**Добавить строку в черновик**

```
given: Invoice { status: Draft, lines: [] }
when:  AddLine { product: Консультация, amount: 1000 } by Accountant
then:  Invoice { status: Draft }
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

## Выставление

Выставить можно только черновик, в котором есть хотя бы одна строка.

**Выставить счёт со строками**

```
given: Invoice { status: Draft, lines: [ { product: Консультация, amount: 1000 } ] }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  Invoice { status: Issued, dueDate: 2026-12-01 }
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

**Повторно выставить просроченный нельзя**

```
given: Invoice { status: Overdue }
when:  IssueInvoice { dueDate: 2027-01-15 } by Accountant
then:  error AlreadyIssued
```

## Замена

Просроченный счёт можно заменить новым. Старый счёт отменяется, новый ссылается на него, строки копируются. Если замена тоже просрочится, её можно заменить снова.

**Заменить просроченный счёт** — Клиент не оплатил вовремя — выставляем новый счёт с новым сроком.

```
given: Invoice { status: Overdue }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  Invoice { status: Cancelled, replacedBy: inv-1-r }
       + создан Invoice { status: Issued, replaces: inv-1, dueDate: 2027-01-15 }
       + InvoiceReplaced
       + InvoiceIssued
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
then:  Invoice { status: Cancelled, replacedBy: inv-1-r-r }
       + создан Invoice { status: Issued, replaces: inv-1-r, dueDate: 2027-02-15 }
       + InvoiceReplaced
       + InvoiceIssued
```

## Оплата

Оплату отмечает система, когда приходит платёж.

**Оплатить выставленный счёт**

```
given: Invoice { status: Issued }
when:  MarkPaid by System
then:  Invoice { status: Paid }
       + InvoicePaid
```

**Нельзя оплатить черновик**

```
given: Invoice { status: Draft }
when:  MarkPaid by System
then:  error NotIssued
```

**Просроченный счёт оплатить нельзя** — Просроченный счёт можно только заменить новым — так оплата не придёт по счёту, который в этот момент заменяют.

```
given: Invoice { status: Overdue }
when:  MarkPaid by System
then:  error OverdueNotPayable
```

## Отмена

**Отменить черновик**

```
given: Invoice { status: Draft }
when:  CancelInvoice { reason: не нужен } by Accountant
then:  Invoice { status: Cancelled }
       + InvoiceCancelled
```

**Отменить выставленный счёт**

```
given: Invoice { status: Issued }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  Invoice { status: Cancelled }
       + InvoiceCancelled
```

**Отменить просроченный счёт**

```
given: Invoice { status: Overdue }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  Invoice { status: Cancelled }
       + InvoiceCancelled
```

**Оплаченный счёт отменить нельзя** — Деньги уже получены, нужен возврат, а не отмена.

```
given: Invoice { status: Paid }
when:  CancelInvoice { reason: ошибка } by Accountant
then:  error AlreadyPaid
```
