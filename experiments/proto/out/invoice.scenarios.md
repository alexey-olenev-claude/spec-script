<!-- Сгенерировано из spec/invoice.scenarios.yaml. Не редактировать. -->

# Счёт: выставление и оплата

Счёт создаётся черновиком, бухгалтер выставляет его клиенту, после оплаты счёт закрывается. Если срок прошёл, счёт становится просроченным: оплатить его уже нельзя, только заменить новым.

## Черновик

Строки можно менять только в черновике. Выставленный счёт не редактируется — его заменяют новым.

<a id="sc-edit-add-line"></a>**Добавить строку в черновик**

```
given: Invoice { status: Draft, lines: [] }
when:  AddLine { product: Консультация, amount: 1000 } by Accountant
then:  Invoice { status: Draft, lines: [ { product: Консультация, amount: 1000 } ] }
       + LineAdded { invoiceId: inv-1, product: Консультация, amount: 1000 }
```

<a id="sc-edit-issued"></a>**В выставленный счёт строку не добавить** — Выставленный счёт уже у клиента. Чтобы изменить его, нужно выставить замену.

```
given: Invoice { status: Issued }
when:  AddLine { product: Доработка, amount: 500 } by Accountant
then:  error InvoiceLocked
```

<a id="sc-edit-overdue"></a>**В просроченный счёт строку не добавить**

```
given: Invoice { status: Overdue }
when:  AddLine { product: Доработка, amount: 500 } by Accountant
then:  error InvoiceLocked
```

<a id="sc-edit-partially-paid"></a>**В частично оплаченный счёт строку не добавить**

```
given: Invoice { status: PartiallyPaid }
when:  AddLine { product: Доработка, amount: 500 } by Accountant
then:  error InvoiceLocked
```

## Скидка

Скидку на весь счёт бухгалтер назначает в черновике — суммой или процентом от суммы строк. Скидка одна: новая заменяет прежнюю, скидка 0 убирает её. Скидка суммой не больше суммы строк, процент — от 0 до 100. Процентная скидка пересчитывается при добавлении строк и округляется вниз до копейки. Клиент платит сумму после скидки. Скидка суммой несовместима с рассрочкой: такой счёт выставляется только без неё.

<a id="sc-discount-amount"></a>**Скидка суммой в черновике**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Amount, value: 200 } by Accountant
then:  Invoice { status: Draft, discountKind: Amount, discountValue: 200 }
       + DiscountSet { discountKind: Amount, discountValue: 200 }
```

<a id="sc-discount-percent"></a>**Процентная скидка заменяет скидку суммой** — Скидка у счёта одна — новая заменяет прежнюю.

```
given: Invoice { status: Draft, discountKind: Amount, discountValue: 200 }
when:  SetDiscount { kind: Percent, value: 10 } by Accountant
then:  Invoice { status: Draft, discountKind: Percent, discountValue: 10 }
       + DiscountSet
```

<a id="sc-discount-amount-replaces-percent"></a>**Скидка суммой заменяет процентную**

```
given: Invoice { status: Draft, discountKind: Percent, discountValue: 10 }
when:  SetDiscount { kind: Amount, value: 300 } by Accountant
then:  Invoice { status: Draft, discountKind: Amount, discountValue: 300 }
       + DiscountSet
```

<a id="sc-discount-remove"></a>**Скидка 0 убирает скидку**

```
given: Invoice { status: Draft, discountKind: Percent, discountValue: 10 }
when:  SetDiscount { kind: Amount, value: 0 } by Accountant
then:  Invoice { status: Draft, discountKind: None, discountValue: 0 }
       + DiscountSet
```

<a id="sc-discount-remove-none"></a>**Убрать скидку явно**

```
given: Invoice { status: Draft, discountKind: Amount, discountValue: 200 }
when:  SetDiscount { kind: None, value: 0 } by Accountant
then:  Invoice { status: Draft, discountKind: None, discountValue: 0 }
       + DiscountSet
```

<a id="sc-discount-none-with-value"></a>**Без вида скидки значение должно быть 0**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: None, value: 100 } by Accountant
then:  error InvalidDiscount
```

<a id="sc-discount-too-large"></a>**Скидка больше суммы строк запрещена**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Amount, value: 1500 } by Accountant
then:  error DiscountTooLarge
```

<a id="sc-discount-negative"></a>**Отрицательная скидка запрещена**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Amount, value: -100 } by Accountant
then:  error InvalidDiscount
```

<a id="sc-discount-percent-over-100"></a>**Скидка больше 100% запрещена**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Percent, value: 150 } by Accountant
then:  error InvalidDiscount
```

<a id="sc-discount-percent-negative"></a>**Отрицательный процент запрещён**

```
given: Invoice { status: Draft }
when:  SetDiscount { kind: Percent, value: -5 } by Accountant
then:  error InvalidDiscount
```

<a id="sc-discount-issued"></a>**В выставленном счёте скидку не назначить** — Выставленный счёт уже у клиента — его не меняют, как и строки.

```
given: Invoice { status: Issued }
when:  SetDiscount { kind: Amount, value: 200 } by Accountant
then:  error InvoiceLocked
```

<a id="sc-discount-partially-paid"></a>**В частично оплаченном счёте скидку не назначить**

```
given: Invoice { status: PartiallyPaid }
when:  SetDiscount { kind: Percent, value: 10 } by Accountant
then:  error InvoiceLocked
```

<a id="sc-discount-overdue"></a>**В просроченном счёте скидку не назначить**

```
given: Invoice { status: Overdue }
when:  SetDiscount { kind: Amount, value: 200 } by Accountant
then:  error InvoiceLocked
```

## Выставление

Выставить можно только черновик, в котором есть хотя бы одна строка и сумма после скидки больше нуля.

<a id="sc-issue-happy"></a>**Выставить счёт со строками**

```
given: Invoice { status: Draft, lines: [ { product: Консультация, amount: 1000 } ] }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  Invoice { status: Issued, dueDate: 2026-12-01 }
       + InvoiceIssued
       + InvoiceMailRequested
```

<a id="sc-issue-partial"></a>**Выставить счёт с рассрочкой**

```
given: Invoice { status: Draft }
when:  IssueInvoice { dueDate: 2026-12-01, allowPartial: true } by Accountant
then:  Invoice { status: Issued, allowPartial: true, paidAmount: 0 }
       + InvoiceIssued
       + InvoiceMailRequested
```

<a id="sc-issue-empty"></a>**Нельзя выставить пустой счёт** — Пустой счёт нельзя провести в бухгалтерии.

```
given: Invoice { status: Draft, lines: [] }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error InvoiceEmpty
```

<a id="sc-issue-with-discount"></a>**Выставить счёт со скидкой**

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
       + InvoiceMailRequested
```

<a id="sc-issue-fixed-discount-partial"></a>**Со скидкой суммой рассрочку не разрешить** — Скидка суммой даётся только при оплате целиком.

```
given: Invoice { status: Draft, discountKind: Amount, discountValue: 200 }
when:  IssueInvoice { dueDate: 2026-12-01, allowPartial: true } by Accountant
then:  error FixedDiscountNoPartial
```

<a id="sc-issue-percent-discount-partial"></a>**С процентной скидкой рассрочка разрешена**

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
       + InvoiceMailRequested
```

<a id="sc-issue-zero-total"></a>**Счёт на ноль после скидки не выставить** — Выставлять клиенту нечего — такой счёт отменяют, а не выставляют.

```
given: Invoice { status: Draft, discountKind: Percent, discountValue: 100 }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error InvoiceZeroTotal
```

<a id="sc-issue-zero-total-amount"></a>**Скидка суммой на весь счёт — выставить нельзя**

```
given: Invoice { status: Draft, discountKind: Amount, discountValue: 1000 }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error InvoiceZeroTotal
```

<a id="sc-issue-again"></a>**Повторно выставить нельзя** — Для повторного выставления есть замена.

```
given: Invoice { status: Issued }
when:  IssueInvoice { dueDate: 2027-01-15 } by Accountant
then:  error AlreadyIssued
```

<a id="sc-issue-again-partially-paid"></a>**Повторно выставить частично оплаченный нельзя**

```
given: Invoice { status: PartiallyPaid }
when:  IssueInvoice { dueDate: 2027-01-15 } by Accountant
then:  error AlreadyIssued
```

<a id="sc-issue-again-overdue"></a>**Повторно выставить просроченный нельзя**

```
given: Invoice { status: Overdue }
when:  IssueInvoice { dueDate: 2027-01-15 } by Accountant
then:  error AlreadyIssued
```

## Замена

Просроченный счёт можно заменить новым. Старый счёт отменяется, новый ссылается на него, строки копируются. Новый счёт — на полную сумму, уже оплаченное засчитывается в него. Скидка переходит в новый счёт в том же виде — сумма к оплате не меняется. Если замена тоже просрочится, её можно заменить снова.

<a id="sc-replace-overdue"></a>**Заменить просроченный счёт** — Клиент не оплатил вовремя — выставляем новый счёт с новым сроком.

```
given: Invoice { status: Overdue }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  Invoice { status: Cancelled, replacedBy: inv-1-r, cancelReason: заменён }
       + создан Invoice { status: Issued, replaces: inv-1, dueDate: 2027-01-15 }
       + InvoiceReplaced
       + InvoiceIssued
       + InvoiceMailRequested
```

<a id="sc-replace-with-payments"></a>**Замена частично оплаченного просроченного счёта** — Новый счёт на полную сумму, уже полученные 400 засчитываются в него.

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
       + InvoiceMailRequested
```

<a id="sc-replace-discount-kept"></a>**Скидка переходит в замену** — Клиенту обещана скидка — замена из-за срока её не отменяет.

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
       + InvoiceMailRequested
```

<a id="sc-replace-discount-percent-with-payments"></a>**Замена частично оплаченного счёта с процентной скидкой** — Строки 1000, скидка 10% — к оплате 900, получено 400. Новый счёт с той же скидкой, 400 засчитываются, к доплате те же 500.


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
       + InvoiceMailRequested
```

<a id="sc-replace-discount-chain"></a>**При повторной замене скидка переходит дальше**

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
       + InvoiceMailRequested
```

<a id="sc-replace-partially-paid"></a>**Частично оплаченный счёт до срока заменить нельзя**

```
given: Invoice { status: PartiallyPaid }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  error NotOverdue
```

<a id="sc-replace-issued"></a>**Выставленный счёт заменить нельзя** — По нему в этот момент может идти оплата.

```
given: Invoice { status: Issued }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  error NotOverdue
```

<a id="sc-replace-draft"></a>**Черновик заменить нельзя** — Черновик можно просто отредактировать.

```
given: Invoice { status: Draft }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  error NotOverdue
```

<a id="sc-replace-chain"></a>**Просроченную замену можно заменить снова**

```
given: Invoice { id: inv-1-r, status: Overdue, replaces: inv-1 }
when:  ReplaceInvoice { dueDate: 2027-02-15 } by Accountant
then:  Invoice { status: Cancelled, replacedBy: inv-1-r-r, cancelReason: заменён }
       + создан Invoice { status: Issued, replaces: inv-1-r, dueDate: 2027-02-15 }
       + InvoiceReplaced
       + InvoiceIssued
       + InvoiceMailRequested
```

## Оплата

Оплату зачисляет система при обработке платежа. Частями — только если в счёте разрешена рассрочка: тогда счёт становится частично оплаченным, пока не оплачен полностью.

<a id="sc-pay-full"></a>**Полная оплата**

```
given: Invoice { status: Issued }
when:  ApplyPayment { amount: 1000 } by System
then:  Invoice { status: Paid, paidAmount: 1000 }
       + InvoicePaid
```

<a id="sc-pay-partial"></a>**Частичная оплата при рассрочке**

```
given: Invoice { status: Issued, allowPartial: true }
when:  ApplyPayment { amount: 400 } by System
then:  Invoice { status: PartiallyPaid, paidAmount: 400 }
       + InvoicePartiallyPaid { paidAmount: 400, remaining: 600 }
```

<a id="sc-pay-partial-more"></a>**Ещё одна частичная оплата**

```
given: Invoice { status: PartiallyPaid, paidAmount: 400 }
when:  ApplyPayment { amount: 200 } by System
then:  Invoice { status: PartiallyPaid, paidAmount: 600 }
       + InvoicePartiallyPaid
```

<a id="sc-pay-rest"></a>**Оплата остатка закрывает счёт**

```
given: Invoice { status: PartiallyPaid, paidAmount: 400 }
when:  ApplyPayment { amount: 600 } by System
then:  Invoice { status: Paid, paidAmount: 1000 }
       + InvoicePaid
```

<a id="sc-pay-discount"></a>**Счёт со скидкой оплачивается суммой после скидки**

```
given: Invoice { status: Issued, discountKind: Amount, discountValue: 200 }
when:  ApplyPayment { amount: 800 } by System
then:  Invoice { status: Paid, paidAmount: 800 }
       + InvoicePaid
```

<a id="sc-pay-discount-percent-rounding"></a>**Процентная скидка округляется вниз до копейки** — Строки 1000 + 333 = 1333, скидка 15% = 199,95 → 199. К оплате 1134.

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

<a id="sc-pay-discount-overpay"></a>**Зачислить больше суммы после скидки нельзя**

```
given: Invoice { status: Issued, discountKind: Amount, discountValue: 200 }
when:  ApplyPayment { amount: 1000 } by System
then:  error Overpayment
```

<a id="sc-pay-partial-not-allowed"></a>**Без рассрочки частичная оплата запрещена**

```
given: Invoice { status: Issued, allowPartial: false }
when:  ApplyPayment { amount: 400 } by System
then:  error PartialNotAllowed
```

<a id="sc-pay-overpay"></a>**Зачислить больше суммы счёта нельзя** — Переплату платёж возвращает сам — в счёт попадает только остаток.

```
given: Invoice { status: PartiallyPaid, paidAmount: 400 }
when:  ApplyPayment { amount: 700 } by System
then:  error Overpayment
```

<a id="sc-pay-draft"></a>**Нельзя оплатить черновик**

```
given: Invoice { status: Draft }
when:  ApplyPayment { amount: 1000 } by System
then:  error NotIssued
```

<a id="sc-pay-overdue"></a>**Просроченный счёт оплатить нельзя** — Просроченный счёт можно только заменить новым — так оплата не придёт по счёту, который в этот момент заменяют.

```
given: Invoice { status: Overdue }
when:  ApplyPayment { amount: 1000 } by System
then:  error OverdueNotPayable
```

## Пени за просрочку

Просроченному счёту система раз в день начисляет пени — 0,1% от неоплаченного долга по строкам (после скидки, без пеней), с округлением вниз до копейки. Первое начисление — на следующий день после срока оплаты, за один день — одно начисление. Пени не больше неоплаченного долга по строкам: последнее начисление урезается до предела, дальше пени не растут. При замене пени переходят в новый счёт отдельной суммой и входят в сумму к оплате; скидка на них не действует, пени на перенесённые пени не начисляются. При отмене пени списываются — сумма остаётся в счёте как история. Вручную пени не списываются.

<a id="sc-penalty-accrue"></a>**Начислить пени за день просрочки** — Долг 1000 ₽ (100000 коп.) — 0,1% в день, 1 ₽.

```
given: Invoice { status: Overdue, lines: [ { product: Консультация, amount: 100000 } ] }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  Invoice { status: Overdue, penalty: 100, penaltyLast: 100, penaltyDate: 2026-12-02 }
       + PenaltyAccrued { invoiceId: inv-1, day: 2026-12-02, penaltyLast: 100, penalty: 100 }
```

<a id="sc-penalty-accumulates"></a>**Пени копятся по дням**

```
given: Invoice {
  status: Overdue,
  lines: [ { product: Консультация, amount: 100000 } ],
  penalty: 300,
  penaltyLast: 100,
  penaltyDate: 2026-12-04
}
when:  AccruePenalty { day: 2026-12-05 } by System
then:  Invoice { status: Overdue, penalty: 400, penaltyLast: 100, penaltyDate: 2026-12-05 }
       + PenaltyAccrued { penaltyLast: 100, penalty: 400 }
```

<a id="sc-penalty-partially-paid"></a>**Пени — с неоплаченного остатка** — Строки 1000 ₽, оплачено 400 ₽ — пени с 600 ₽.

```
given: Invoice {
  status: Overdue,
  lines: [ { product: Консультация, amount: 100000 } ],
  allowPartial: true,
  paidAmount: 40000
}
when:  AccruePenalty { day: 2026-12-02 } by System
then:  Invoice { penalty: 60, penaltyLast: 60 }
       + PenaltyAccrued
```

<a id="sc-penalty-discount"></a>**Пени — с суммы после скидки** — Строки 1000 ₽, скидка 10% — долг 900 ₽.

```
given: Invoice {
  status: Overdue,
  lines: [ { product: Консультация, amount: 100000 } ],
  discountKind: Percent,
  discountValue: 10
}
when:  AccruePenalty { day: 2026-12-02 } by System
then:  Invoice { penalty: 90, penaltyLast: 90 }
       + PenaltyAccrued
```

<a id="sc-penalty-rounding"></a>**Округление вниз до копейки** — Долг 10,99 ₽ — 0,1% это 1,099 коп., начисляется 1 коп.

```
given: Invoice { status: Overdue, lines: [ { product: Консультация, amount: 1099 } ] }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  Invoice { penalty: 1, penaltyLast: 1 }
       + PenaltyAccrued
```

<a id="sc-penalty-cap"></a>**Последнее начисление урезается до предела** — Долг 1000 ₽, пени уже 999,50 ₽ — начисляется 50 коп., а не 1 ₽.

```
given: Invoice {
  status: Overdue,
  lines: [ { product: Консультация, amount: 100000 } ],
  penalty: 99950,
  penaltyLast: 100,
  penaltyDate: 2029-09-01
}
when:  AccruePenalty { day: 2029-09-02 } by System
then:  Invoice { penalty: 100000, penaltyLast: 50, penaltyDate: 2029-09-02 }
       + PenaltyAccrued
```

<a id="sc-penalty-at-cap"></a>**На пределе пени не растут**

```
given: Invoice {
  status: Overdue,
  lines: [ { product: Консультация, amount: 100000 } ],
  penalty: 100000,
  penaltyLast: 50,
  penaltyDate: 2029-09-02
}
when:  AccruePenalty { day: 2029-09-03 } by System
then:  Invoice { penalty: 100000, penaltyLast: 0, penaltyDate: 2029-09-03 }
       + PenaltyAccrued
```

<a id="sc-penalty-no-penalty-on-penalty"></a>**На перенесённые пени пени не начисляются** — В замене долг по строкам 1000 ₽ и перенесённые пени 5 ₽ — пени с 1000 ₽.

```
given: Invoice {
  id: inv-1-r,
  status: Overdue,
  replaces: inv-1,
  lines: [ { product: Консультация, amount: 100000 } ],
  penaltyCarried: 500
}
when:  AccruePenalty { day: 2026-12-02 } by System
then:  Invoice { penalty: 100, penaltyCarried: 500 }
       + PenaltyAccrued
```

<a id="sc-penalty-lines-paid"></a>**Долг по строкам оплачен — пени не начисляются** — Оплата засчитывается сначала в долг по строкам, потом в перенесённые пени. Строки 1000 ₽, пени 5 ₽, оплачено 1002 ₽ — долг по строкам закрыт, остались только пени.


```
given: Invoice {
  id: inv-1-r,
  status: Overdue,
  replaces: inv-1,
  lines: [ { product: Консультация, amount: 100000 } ],
  penaltyCarried: 500,
  allowPartial: true,
  paidAmount: 100200
}
when:  AccruePenalty { day: 2026-12-02 } by System
then:  Invoice { penalty: 0, penaltyLast: 0 }
       + PenaltyAccrued
```

<a id="sc-penalty-same-day"></a>**Второй раз за день пени не начисляются** — Если система запустит начисление повторно, долг не должен вырасти дважды.

```
given: Invoice { status: Overdue, penalty: 1, penaltyLast: 1, penaltyDate: 2026-12-05 }
when:  AccruePenalty { day: 2026-12-05 } by System
then:  error PenaltyAlreadyAccrued
```

<a id="sc-penalty-before-due"></a>**В день срока оплаты пени ещё нет**

```
given: Invoice { status: Overdue }
when:  AccruePenalty { day: 2026-12-01 } by System
then:  error PenaltyNotDue
```

<a id="sc-penalty-draft"></a>**Черновику пени не начисляются**

```
given: Invoice { status: Draft }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error NotOverdue
```

<a id="sc-penalty-issued"></a>**Счёту до срока пени не начисляются**

```
given: Invoice { status: Issued }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error NotOverdue
```

<a id="sc-penalty-partially-paid-not-overdue"></a>**Частично оплаченному счёту до срока пени не начисляются**

```
given: Invoice { status: PartiallyPaid }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error NotOverdue
```

<a id="sc-penalty-paid"></a>**Оплаченному счёту пени не начисляются**

```
given: Invoice { status: Paid }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error InvalidState
```

<a id="sc-penalty-cancelled"></a>**Отменённому счёту пени не начисляются**

```
given: Invoice { status: Cancelled }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error InvalidState
```

<a id="sc-penalty-replace"></a>**При замене пени переходят в новый счёт** — Долг 1000 ₽ и пени 5 ₽ — новый счёт на 1005 ₽. В старом пени остаются как история.

```
given: Invoice {
  status: Overdue,
  lines: [ { product: Консультация, amount: 100000 } ],
  penalty: 500,
  penaltyLast: 100,
  penaltyDate: 2026-12-06
}
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  Invoice { status: Cancelled, penalty: 500, replacedBy: inv-1-r }
       + создан Invoice {
  status: Issued,
  penaltyCarried: 500,
  penalty: 0,
  penaltyLast: 0,
  penaltyDate: null
}
       + InvoiceReplaced
       + InvoiceIssued { invoiceId: inv-1-r, total: 100500 }
       + InvoiceMailRequested
```

<a id="sc-penalty-replace-discount"></a>**Скидка на перенесённые пени не действует** — Строки 1000 ₽, скидка 10%, пени 9 ₽ — новый счёт на 900 + 9 = 909 ₽.

```
given: Invoice {
  status: Overdue,
  lines: [ { product: Консультация, amount: 100000 } ],
  discountKind: Percent,
  discountValue: 10,
  penalty: 900,
  penaltyLast: 90,
  penaltyDate: 2026-12-11
}
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  создан Invoice {
  status: Issued,
  penaltyCarried: 900,
  discountKind: Percent,
  discountValue: 10
}
       + InvoiceReplaced
       + InvoiceIssued { total: 90900 }
       + InvoiceMailRequested
```

<a id="sc-penalty-replace-chain"></a>**При повторной замене пени складываются**

```
given: Invoice {
  id: inv-1-r,
  status: Overdue,
  replaces: inv-1,
  lines: [ { product: Консультация, amount: 100000 } ],
  penaltyCarried: 500,
  penalty: 200,
  penaltyLast: 100,
  penaltyDate: 2027-01-17
}
when:  ReplaceInvoice { dueDate: 2027-02-15 } by Accountant
then:  создан Invoice { status: Issued, replaces: inv-1-r, penaltyCarried: 700, penalty: 0 }
       + InvoiceReplaced
       + InvoiceIssued { total: 100700 }
       + InvoiceMailRequested
```

<a id="sc-penalty-pay-with-carried"></a>**Перенесённые пени входят в сумму к оплате**

```
given: Invoice {
  id: inv-1-r,
  status: Issued,
  replaces: inv-1,
  lines: [ { product: Консультация, amount: 100000 } ],
  penaltyCarried: 500
}
when:  ApplyPayment { amount: 100500 } by System
then:  Invoice { status: Paid, paidAmount: 100500 }
       + InvoicePaid { paidAmount: 100500 }
```

<a id="sc-penalty-pay-without-carried"></a>**Без пеней счёт не оплачен полностью** — Рассрочки нет — оплата только всей суммой, вместе с перенесёнными пенями.

```
given: Invoice {
  id: inv-1-r,
  status: Issued,
  replaces: inv-1,
  lines: [ { product: Консультация, amount: 100000 } ],
  penaltyCarried: 500
}
when:  ApplyPayment { amount: 100000 } by System
then:  error PartialNotAllowed
```

<a id="sc-penalty-cancel"></a>**При отмене пени списываются** — Долга по отменённому счёту нет; начисленная сумма остаётся в счёте как история.

```
given: Invoice { status: Overdue, penalty: 3, penaltyLast: 1, penaltyDate: 2026-12-04 }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  Invoice { status: Cancelled, penalty: 3, cancelReason: клиент отказался }
       + InvoiceCancelled
```

## Отправка счёта клиенту

Email клиента бухгалтер указывает в черновике; без него счёт не выставить. При выставлении и при замене система отправляет клиенту письмо с PDF счёта — отдельно от выставления: счёт уже выставлен, письмо уходит следом. В счёте видно состояние отправки: нет (черновик), отправляется, отправлен, не удалось. Неудачную отправку система повторяет несколько раз, потом отмечает «не удалось». Пока счёт выставлен, частично оплачен или просрочен, бухгалтер может отправить его повторно, в том числе на новый email — но не пока письмо ещё отправляется. Если счёт успели оплатить или отменить, письмо всё равно уходит. У счетов, выставленных до появления отправки, email может не быть — тогда при замене и повторной отправке его нужно указать.

<a id="sc-mail-set-email"></a>**Указать email клиента в черновике**

```
given: Invoice { status: Draft, email: null }
when:  SetEmail { email: client@example.com } by Accountant
then:  Invoice { status: Draft, email: client@example.com, mailStatus: None }
```

<a id="sc-mail-set-email-empty"></a>**Пустой email не указать**

```
given: Invoice { status: Draft }
when:  SetEmail { email: "" } by Accountant
then:  error EmailRequired
```

<a id="sc-mail-set-email-issued"></a>**Email выставленного счёта меняется только при повторной отправке**

```
given: Invoice { status: Issued }
when:  SetEmail { email: new@example.com } by Accountant
then:  error InvoiceLocked
```

<a id="sc-mail-issue-sends"></a>**При выставлении счёт уходит клиенту**

```
given: Invoice { status: Draft }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  Invoice { status: Issued, mailStatus: Sending }
       + InvoiceIssued
       + InvoiceMailRequested { invoiceId: inv-1, email: client@example.com }
```

<a id="sc-mail-issue-no-email"></a>**Без email счёт не выставить**

```
given: Invoice { status: Draft, email: null }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error EmailRequired
```

<a id="sc-mail-replace-sends"></a>**Замена уходит клиенту на тот же email**

```
given: Invoice { status: Overdue }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  Invoice { status: Cancelled, mailStatus: Sent }
       + создан Invoice { status: Issued, email: client@example.com, mailStatus: Sending }
       + InvoiceReplaced
       + InvoiceIssued
       + InvoiceMailRequested { invoiceId: inv-1-r, email: client@example.com }
```

<a id="sc-mail-replace-new-email"></a>**Замену можно отправить на новый email**

```
given: Invoice { status: Overdue }
when:  ReplaceInvoice { dueDate: 2027-01-15, email: new@example.com } by Accountant
then:  Invoice { email: client@example.com }
       + создан Invoice { email: new@example.com, mailStatus: Sending }
       + InvoiceReplaced
       + InvoiceIssued
       + InvoiceMailRequested { email: new@example.com }
```

<a id="sc-mail-replace-old-no-email"></a>**Старый счёт без email заменить можно, только указав email**

```
given: Invoice { status: Overdue, email: null }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  error EmailRequired
```

<a id="sc-mail-replace-old-with-email"></a>**Замена старого счёта с указанным email**

```
given: Invoice { status: Overdue, email: null }
when:  ReplaceInvoice { dueDate: 2027-01-15, email: client@example.com } by Accountant
then:  создан Invoice { email: client@example.com, mailStatus: Sending }
       + InvoiceReplaced
       + InvoiceIssued
       + InvoiceMailRequested
```

<a id="sc-mail-replace-empty-email"></a>**При замене пустой email не указать**

```
given: Invoice { status: Overdue }
when:  ReplaceInvoice { dueDate: 2027-01-15, email: "" } by Accountant
then:  error EmailRequired
```

<a id="sc-mail-sent"></a>**Письмо отправлено**

```
given: Invoice { status: Issued, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: Issued, mailStatus: Sent }
       + InvoiceMailSent { invoiceId: inv-1, email: client@example.com }
```

<a id="sc-mail-sent-after-paid"></a>**Счёт оплатили, пока письмо отправлялось** — Клиенту нужен счёт как документ, даже если он уже оплачен.

```
given: Invoice { status: Paid, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: Paid, mailStatus: Sent }
       + InvoiceMailSent
```

<a id="sc-mail-sent-after-cancel"></a>**Счёт отменили, пока письмо отправлялось**

```
given: Invoice { status: Cancelled, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: Cancelled, mailStatus: Sent }
       + InvoiceMailSent
```

<a id="sc-mail-failed"></a>**Отправить не удалось** — Система уже повторила попытки; бухгалтер видит «не удалось» и может отправить заново.

```
given: Invoice { status: Overdue, mailStatus: Sending }
when:  MarkMailFailed { reason: адрес не существует } by System
then:  Invoice { status: Overdue, mailStatus: Failed, mailError: адрес не существует }
       + InvoiceMailFailed { invoiceId: inv-1, email: client@example.com, reason: адрес не существует }
```

<a id="sc-mail-mark-not-sending"></a>**Отметка без отправки — ошибка** — Повторная отметка не должна менять уже известный результат.

```
given: Invoice { status: Issued, mailStatus: Sent }
when:  MarkMailSent by System
then:  error NotSending
```

<a id="sc-mail-failed-not-sending"></a>**Отметка о неудаче без отправки — ошибка**

```
given: Invoice { status: Issued, mailStatus: Failed }
when:  MarkMailFailed { reason: таймаут } by System
then:  error NotSending
```

<a id="sc-mail-mark-draft"></a>**Черновик не отправляется**

```
given: Invoice { status: Draft }
when:  MarkMailSent by System
then:  error NotIssued
```

<a id="sc-mail-failed-draft"></a>**Черновик не отправляется — и неудачи у него нет**

```
given: Invoice { status: Draft }
when:  MarkMailFailed { reason: таймаут } by System
then:  error NotIssued
```

<a id="sc-mail-resend"></a>**Отправить счёт повторно**

```
given: Invoice { status: Issued, mailStatus: Failed }
when:  ResendInvoice by Accountant
then:  Invoice { status: Issued, mailStatus: Sending, email: client@example.com }
       + InvoiceMailRequested { invoiceId: inv-1, email: client@example.com }
```

<a id="sc-mail-resend-new-email"></a>**Повторно — на новый email** — Клиент сменил email или потерял письмо.

```
given: Invoice { status: Issued, mailStatus: Sent }
when:  ResendInvoice { email: new@example.com } by Accountant
then:  Invoice { status: Issued, mailStatus: Sending, email: new@example.com }
       + InvoiceMailRequested { email: new@example.com }
```

<a id="sc-mail-resend-partially-paid"></a>**Частично оплаченный счёт можно отправить повторно**

```
given: Invoice { status: PartiallyPaid }
when:  ResendInvoice by Accountant
then:  Invoice { status: PartiallyPaid, mailStatus: Sending }
       + InvoiceMailRequested
```

<a id="sc-mail-resend-overdue"></a>**Просроченный счёт можно отправить повторно**

```
given: Invoice { status: Overdue }
when:  ResendInvoice by Accountant
then:  Invoice { status: Overdue, mailStatus: Sending }
       + InvoiceMailRequested
```

<a id="sc-mail-resend-sending"></a>**Пока письмо отправляется, повторить нельзя** — Иначе клиент получит два письма.

```
given: Invoice { status: Issued, mailStatus: Sending }
when:  ResendInvoice by Accountant
then:  error AlreadySending
```

<a id="sc-mail-resend-old-no-email"></a>**Старый счёт без email повторно не отправить, не указав email**

```
given: Invoice { status: Issued, email: null }
when:  ResendInvoice by Accountant
then:  error EmailRequired
```

<a id="sc-mail-resend-old-with-email"></a>**Старый счёт без email — отправить, указав email**

```
given: Invoice { status: Issued, email: null }
when:  ResendInvoice { email: client@example.com } by Accountant
then:  Invoice { email: client@example.com, mailStatus: Sending }
       + InvoiceMailRequested
```

<a id="sc-mail-resend-empty-email"></a>**Повторно на пустой email — нельзя**

```
given: Invoice { status: Issued }
when:  ResendInvoice { email: "" } by Accountant
then:  error EmailRequired
```

<a id="sc-mail-resend-draft"></a>**Черновик не отправить повторно**

```
given: Invoice { status: Draft }
when:  ResendInvoice by Accountant
then:  error NotIssued
```

<a id="sc-mail-resend-paid"></a>**Оплаченный счёт повторно не отправляется**

```
given: Invoice { status: Paid }
when:  ResendInvoice by Accountant
then:  error InvalidState
```

<a id="sc-mail-resend-cancelled"></a>**Отменённый счёт повторно не отправляется**

```
given: Invoice { status: Cancelled }
when:  ResendInvoice by Accountant
then:  error InvalidState
```

<a id="sc-mail-set-email-partially-paid"></a>**Email частично оплаченного счёта не поменять — только при повторной отправке**

```
given: Invoice { status: PartiallyPaid }
when:  SetEmail { email: new@example.com } by Accountant
then:  error InvoiceLocked
```

<a id="sc-mail-set-email-overdue"></a>**Email просроченного счёта не поменять — только при замене или повторной отправке**

```
given: Invoice { status: Overdue }
when:  SetEmail { email: new@example.com } by Accountant
then:  error InvoiceLocked
```

<a id="sc-mail-sent-partially-paid"></a>**Письмо по частично оплаченному счёту отправлено**

```
given: Invoice { status: PartiallyPaid, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: PartiallyPaid, mailStatus: Sent }
       + InvoiceMailSent
```

<a id="sc-mail-sent-overdue"></a>**Письмо по просроченному счёту отправлено**

```
given: Invoice { status: Overdue, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: Overdue, mailStatus: Sent }
       + InvoiceMailSent
```

<a id="sc-mail-failed-partially-paid"></a>**Письмо по частично оплаченному счёту не ушло**

```
given: Invoice { status: PartiallyPaid, mailStatus: Sending }
when:  MarkMailFailed { reason: таймаут } by System
then:  Invoice { status: PartiallyPaid, mailStatus: Failed }
       + InvoiceMailFailed
```

<a id="sc-mail-failed-after-paid"></a>**Счёт оплатили, а письмо не ушло**

```
given: Invoice { status: Paid, mailStatus: Sending }
when:  MarkMailFailed { reason: таймаут } by System
then:  Invoice { status: Paid, mailStatus: Failed }
       + InvoiceMailFailed
```

<a id="sc-mail-failed-after-cancel"></a>**Счёт отменили, а письмо не ушло**

```
given: Invoice { status: Cancelled, mailStatus: Sending }
when:  MarkMailFailed { reason: таймаут } by System
then:  Invoice { status: Cancelled, mailStatus: Failed }
       + InvoiceMailFailed
```

## Просрочка

Когда срок оплаты прошёл, система отмечает выставленный или частично оплаченный счёт просроченным. Черновик просрочиться не может — он ещё не выставлен. Уже просроченный счёт остаётся как есть, повторного события нет.

<a id="sc-overdue-issued"></a>**Выставленный счёт просрочен**

```
given: Invoice { status: Issued }
when:  MarkOverdue by System
then:  Invoice { status: Overdue }
       + InvoiceOverdue
```

<a id="sc-overdue-partially-paid"></a>**Частично оплаченный счёт просрочен**

```
given: Invoice { status: PartiallyPaid }
when:  MarkOverdue by System
then:  Invoice { status: Overdue }
       + InvoiceOverdue
```

<a id="sc-overdue-draft"></a>**Черновик не просрочивается**

```
given: Invoice { status: Draft }
when:  MarkOverdue by System
then:  error NotIssued
```

<a id="sc-overdue-again"></a>**Просроченный счёт остаётся как есть** — Таймер может сработать повторно — счёт не меняется, событие не публикуется.

```
given: Invoice { status: Overdue }
when:  MarkOverdue by System
then:  Invoice { status: Overdue }
```

## Отмена

При отмене бухгалтер указывает причину — она сохраняется в счёте. Счёт, отменённый заменой, получает причину «заменён».

<a id="sc-cancel-draft"></a>**Отменить черновик**

```
given: Invoice { status: Draft }
when:  CancelInvoice { reason: не нужен } by Accountant
then:  Invoice { status: Cancelled, cancelReason: не нужен }
       + InvoiceCancelled { invoiceId: inv-1, cancelReason: не нужен }
```

<a id="sc-cancel-issued"></a>**Отменить выставленный счёт**

```
given: Invoice { status: Issued }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  Invoice { status: Cancelled, cancelReason: клиент отказался }
       + InvoiceCancelled
```

<a id="sc-cancel-overdue"></a>**Отменить просроченный счёт**

```
given: Invoice { status: Overdue }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  Invoice { status: Cancelled, cancelReason: клиент отказался }
       + InvoiceCancelled
```

<a id="sc-cancel-no-reason"></a>**Без причины отменить нельзя**

```
given: Invoice { status: Issued }
when:  CancelInvoice { reason: "" } by Accountant
then:  error ReasonRequired
```

<a id="sc-cancel-partially-paid"></a>**Частично оплаченный счёт отменить нельзя**

```
given: Invoice { status: PartiallyPaid }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  error HasPayments
```

<a id="sc-cancel-overdue-with-payments"></a>**Просроченный счёт с оплатами отменить нельзя** — По нему уже получены деньги — его можно только заменить.

```
given: Invoice { status: Overdue, allowPartial: true, paidAmount: 400 }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  error HasPayments
```

<a id="sc-cancel-paid"></a>**Оплаченный счёт отменить нельзя** — Деньги уже получены, нужен возврат, а не отмена.

```
given: Invoice { status: Paid }
when:  CancelInvoice { reason: ошибка } by Accountant
then:  error AlreadyPaid
```
