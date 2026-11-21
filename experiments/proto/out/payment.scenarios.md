<!-- Сгенерировано из spec/payment.scenarios.yaml. Не редактировать. -->

# Платёж и возврат

Платёж — это факт: деньги уже пришли, отклонить их нельзя. Система либо зачисляет платёж в счёт, либо возвращает деньги. Всё происходит в одной транзакции со счётом. Суммы — в целых единицах (копейках).

## Зачисление

Платёж зачисляется, если счёт выставлен или частично оплачен и денег хватает на остаток. Если пришло больше остатка, счёт оплачивается, а разница возвращается. Если пришло меньше, платёж зачисляется частично — только при рассрочке.

<a id="sc-payment-exact"></a>**Платёж на точную сумму оплачивает счёт**

```
given: Payment { status: Received, amount: 1000 }
       Invoice { status: Issued }
when:  ProcessPayment by System
then:  Payment { status: Applied }
       + Invoice { status: Paid }
       + PaymentApplied
       + InvoicePaid
```

<a id="sc-payment-excess"></a>**Переплата — счёт оплачен, остаток возвращается**

```
given: Payment { status: Received, amount: 1500 }
       Invoice { status: Issued }
when:  ProcessPayment by System
then:  Payment { status: Applied }
       + Invoice { status: Paid }
       + создан Refund { status: Requested, paymentId: pay-1, amount: 500 }
       + PaymentApplied { paymentId: pay-1, invoiceId: inv-1, amount: 1500 }
       + InvoicePaid { paidAmount: 1000 }
       + RefundRequested { refundId: pay-1-r, paymentId: pay-1, amount: 500 }
```

<a id="sc-payment-partial"></a>**При рассрочке меньший платёж зачисляется частично**

```
given: Payment { status: Received, amount: 400 }
       Invoice { status: Issued, allowPartial: true }
when:  ProcessPayment by System
then:  Payment { status: Applied }
       + Invoice { status: PartiallyPaid, paidAmount: 400 }
       + PaymentApplied
       + InvoicePartiallyPaid
```

<a id="sc-payment-rest"></a>**Платёж на остаток закрывает частично оплаченный счёт**

```
given: Payment { status: Received, amount: 600 }
       Invoice { status: PartiallyPaid, paidAmount: 400 }
when:  ProcessPayment by System
then:  Payment { status: Applied }
       + Invoice { status: Paid, paidAmount: 1000 }
       + PaymentApplied
       + InvoicePaid
```

<a id="sc-payment-rest-excess"></a>**Переплата остатка — счёт закрыт, разница возвращается**

```
given: Payment { status: Received, amount: 900 }
       Invoice { status: PartiallyPaid, paidAmount: 400 }
when:  ProcessPayment by System
then:  Payment { status: Applied }
       + Invoice { status: Paid, paidAmount: 1000 }
       + создан Refund { amount: 300 }
       + PaymentApplied
       + InvoicePaid
       + RefundRequested
```

<a id="sc-payment-discount-excess"></a>**Платёж на сумму без скидки — разница возвращается** — Клиент заплатил 1000, не учтя скидку 200. Счёт оплачен, 200 возвращаются.

```
given: Payment { status: Received, amount: 1000 }
       Invoice { status: Issued, discountKind: Amount, discountValue: 200 }
when:  ProcessPayment by System
then:  Payment { status: Applied }
       + Invoice { status: Paid, paidAmount: 800 }
       + создан Refund { amount: 200 }
       + PaymentApplied
       + InvoicePaid
       + RefundRequested
```

## Отказ

Если денег меньше остатка без рассрочки, или счёт просрочен, отменён, заменён или уже оплачен, платёж отклоняется и возвращается целиком.

<a id="sc-payment-short"></a>**Без рассрочки недоплата — отказ и возврат всей суммы**

```
given: Payment { status: Received, amount: 400 }
       Invoice { status: Issued }
when:  ProcessPayment by System
then:  Payment { status: Rejected }
       + Invoice { status: Issued }
       + создан Refund { amount: 400 }
       + PaymentRejected { amount: 400 }
       + RefundRequested { amount: 400 }
```

<a id="sc-payment-overdue"></a>**Платёж по просроченному счёту возвращается** — Клиент заплатил до срока, но деньги дошли после — счёт уже просрочен.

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

<a id="sc-payment-replaced"></a>**Платёж по заменённому счёту возвращается** — Клиент оплатил старый счёт, пока бухгалтер выставлял замену.

```
given: Payment { status: Received }
       Invoice { status: Cancelled, replacedBy: inv-1-r }
when:  ProcessPayment by System
then:  Payment { status: Rejected }
       + создан Refund { amount: 1000 }
       + PaymentRejected
       + RefundRequested
```

<a id="sc-payment-double"></a>**Второй платёж по оплаченному счёту возвращается**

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

<a id="sc-refund-confirm"></a>**Банк подтвердил возврат**

```
given: Refund { status: Requested }
when:  ConfirmRefund by System
then:  Refund { status: Completed }
       + RefundCompleted { refundId: pay-1-r, paymentId: pay-1, amount: 1000 }
```

## Повторная обработка

Банк может прислать один и тот же платёж дважды — второй раз он не обрабатывается.

<a id="sc-repeat-applied"></a>**Зачисленный платёж повторно не обрабатывается**

```
given: Payment { status: Applied }
       Invoice { status: Paid }
when:  ProcessPayment by System
then:  error AlreadyProcessed
```

<a id="sc-repeat-rejected"></a>**Отклонённый платёж повторно не обрабатывается**

```
given: Payment { status: Rejected }
       Invoice { status: Overdue }
when:  ProcessPayment by System
then:  error AlreadyProcessed
```
