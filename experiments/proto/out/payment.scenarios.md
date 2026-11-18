<!-- Сгенерировано из spec/payment.scenarios.yaml. Не редактировать. -->

# Платёж и возврат

Платёж — это факт: деньги уже пришли, отклонить их нельзя. Система либо зачисляет платёж в счёт, либо возвращает деньги. Всё происходит в одной транзакции со счётом. Суммы — в целых единицах (копейках).

## Зачисление

Платёж зачисляется, только если счёт выставлен и денег хватает. Если пришло больше суммы счёта, счёт оплачивается, а остаток возвращается.

**Платёж на точную сумму оплачивает счёт**

```
given: Payment { status: Received, amount: 1000 }
       Invoice { status: Issued }
when:  ProcessPayment by System
then:  Payment { status: Applied }
       + Invoice { status: Paid }
       + PaymentApplied
       + InvoicePaid
```

**Переплата — счёт оплачен, остаток возвращается**

```
given: Payment { status: Received, amount: 1500 }
       Invoice { status: Issued }
when:  ProcessPayment by System
then:  Payment { status: Applied }
       + Invoice { status: Paid }
       + создан Refund { status: Requested, paymentId: pay-1, amount: 500 }
       + PaymentApplied
       + InvoicePaid
       + RefundRequested
```

## Отказ

Если денег меньше суммы счёта, или счёт просрочен, отменён, заменён или уже оплачен, платёж отклоняется и возвращается целиком.

**Недоплата — отказ и возврат всей суммы**

```
given: Payment { status: Received, amount: 400 }
       Invoice { status: Issued }
when:  ProcessPayment by System
then:  Payment { status: Rejected }
       + Invoice { status: Issued }
       + создан Refund { amount: 400 }
       + PaymentRejected
       + RefundRequested
```

**Платёж по просроченному счёту возвращается** — Клиент заплатил до срока, но деньги дошли после — счёт уже просрочен.

```
given: Payment { status: Received }
       Invoice { status: Overdue }
when:  ProcessPayment by System
then:  Payment { status: Rejected }
       + Invoice { status: Overdue }
       + создан Refund { amount: 1000 }
       + PaymentRejected
       + RefundRequested
```

**Платёж по заменённому счёту возвращается** — Клиент оплатил старый счёт, пока бухгалтер выставлял замену.

```
given: Payment { status: Received }
       Invoice { status: Cancelled, replacedBy: inv-1-r }
when:  ProcessPayment by System
then:  Payment { status: Rejected }
       + создан Refund { amount: 1000 }
       + PaymentRejected
       + RefundRequested
```

**Второй платёж по оплаченному счёту возвращается**

```
given: Payment { id: pay-2, status: Received }
       Invoice { status: Paid }
when:  ProcessPayment by System
then:  Payment { status: Rejected }
       + Invoice { status: Paid }
       + создан Refund { paymentId: pay-2, amount: 1000 }
       + PaymentRejected
       + RefundRequested
```

## Возврат

**Банк подтвердил возврат**

```
given: Refund { status: Requested }
when:  ConfirmRefund by System
then:  Refund { status: Completed }
       + RefundCompleted
```

## Повторная обработка

Банк может прислать один и тот же платёж дважды — второй раз он не обрабатывается.

**Зачисленный платёж повторно не обрабатывается**

```
given: Payment { status: Applied }
       Invoice { status: Paid }
when:  ProcessPayment by System
then:  error AlreadyProcessed
```

**Отклонённый платёж повторно не обрабатывается**

```
given: Payment { status: Rejected }
       Invoice { status: Overdue }
when:  ProcessPayment by System
then:  error AlreadyProcessed
```
