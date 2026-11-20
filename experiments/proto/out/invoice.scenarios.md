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
       + InvoiceMailRequested
```

**Выставить счёт с рассрочкой**

```
given: Invoice { status: Draft }
when:  IssueInvoice { dueDate: 2026-12-01, allowPartial: true } by Accountant
then:  Invoice { status: Issued, allowPartial: true, paidAmount: 0 }
       + InvoiceIssued
       + InvoiceMailRequested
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
       + InvoiceMailRequested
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
       + InvoiceMailRequested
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
       + InvoiceMailRequested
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
       + InvoiceMailRequested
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
       + InvoiceMailRequested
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
       + InvoiceMailRequested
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
       + InvoiceMailRequested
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
       + InvoiceMailRequested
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

## Пени за просрочку

Просроченному счёту система раз в день начисляет пени — 0,1% от неоплаченного долга по строкам (после скидки, без пеней), с округлением вниз до копейки. Первое начисление — на следующий день после срока оплаты, за один день — одно начисление. Пени не больше неоплаченного долга по строкам: последнее начисление урезается до предела, дальше пени не растут. При замене пени переходят в новый счёт отдельной суммой и входят в сумму к оплате; скидка на них не действует, пени на перенесённые пени не начисляются. При отмене пени списываются — сумма остаётся в счёте как история. Вручную пени не списываются.

**Начислить пени за день просрочки** — Долг 1000 ₽ (100000 коп.) — 0,1% в день, 1 ₽.

```
given: Invoice { status: Overdue, lines: [ { product: Консультация, amount: 100000 } ] }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  Invoice { status: Overdue, penalty: 100, penaltyLast: 100, penaltyDate: 2026-12-02 }
       + PenaltyAccrued { invoiceId: inv-1, day: 2026-12-02, penaltyLast: 100, penalty: 100 }
```

**Пени копятся по дням**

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

**Пени — с неоплаченного остатка** — Строки 1000 ₽, оплачено 400 ₽ — пени с 600 ₽.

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

**Пени — с суммы после скидки** — Строки 1000 ₽, скидка 10% — долг 900 ₽.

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

**Округление вниз до копейки** — Долг 10,99 ₽ — 0,1% это 1,099 коп., начисляется 1 коп.

```
given: Invoice { status: Overdue, lines: [ { product: Консультация, amount: 1099 } ] }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  Invoice { penalty: 1, penaltyLast: 1 }
       + PenaltyAccrued
```

**Последнее начисление урезается до предела** — Долг 1000 ₽, пени уже 999,50 ₽ — начисляется 50 коп., а не 1 ₽.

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

**На пределе пени не растут**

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

**На перенесённые пени пени не начисляются** — В замене долг по строкам 1000 ₽ и перенесённые пени 5 ₽ — пени с 1000 ₽.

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

**Долг по строкам оплачен — пени не начисляются** — Оплата засчитывается сначала в долг по строкам, потом в перенесённые пени. Строки 1000 ₽, пени 5 ₽, оплачено 1002 ₽ — долг по строкам закрыт, остались только пени.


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

**Второй раз за день пени не начисляются** — Если система запустит начисление повторно, долг не должен вырасти дважды.

```
given: Invoice { status: Overdue, penalty: 1, penaltyLast: 1, penaltyDate: 2026-12-05 }
when:  AccruePenalty { day: 2026-12-05 } by System
then:  error PenaltyAlreadyAccrued
```

**В день срока оплаты пени ещё нет**

```
given: Invoice { status: Overdue }
when:  AccruePenalty { day: 2026-12-01 } by System
then:  error PenaltyNotDue
```

**Черновику пени не начисляются**

```
given: Invoice { status: Draft }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error NotOverdue
```

**Счёту до срока пени не начисляются**

```
given: Invoice { status: Issued }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error NotOverdue
```

**Частично оплаченному счёту до срока пени не начисляются**

```
given: Invoice { status: PartiallyPaid }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error NotOverdue
```

**Оплаченному счёту пени не начисляются**

```
given: Invoice { status: Paid }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error InvalidState
```

**Отменённому счёту пени не начисляются**

```
given: Invoice { status: Cancelled }
when:  AccruePenalty { day: 2026-12-02 } by System
then:  error InvalidState
```

**При замене пени переходят в новый счёт** — Долг 1000 ₽ и пени 5 ₽ — новый счёт на 1005 ₽. В старом пени остаются как история.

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

**Скидка на перенесённые пени не действует** — Строки 1000 ₽, скидка 10%, пени 9 ₽ — новый счёт на 900 + 9 = 909 ₽.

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

**При повторной замене пени складываются**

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

**Перенесённые пени входят в сумму к оплате**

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

**Без пеней счёт не оплачен полностью** — Рассрочки нет — оплата только всей суммой, вместе с перенесёнными пенями.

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

**При отмене пени списываются** — Долга по отменённому счёту нет; начисленная сумма остаётся в счёте как история.

```
given: Invoice { status: Overdue, penalty: 3, penaltyLast: 1, penaltyDate: 2026-12-04 }
when:  CancelInvoice { reason: клиент отказался } by Accountant
then:  Invoice { status: Cancelled, penalty: 3, cancelReason: клиент отказался }
       + InvoiceCancelled
```

## Отправка счёта клиенту

Email клиента бухгалтер указывает в черновике; без него счёт не выставить. При выставлении и при замене система отправляет клиенту письмо с PDF счёта — отдельно от выставления: счёт уже выставлен, письмо уходит следом. В счёте видно состояние отправки: нет (черновик), отправляется, отправлен, не удалось. Неудачную отправку система повторяет несколько раз, потом отмечает «не удалось». Пока счёт выставлен, частично оплачен или просрочен, бухгалтер может отправить его повторно, в том числе на новый email — но не пока письмо ещё отправляется. Если счёт успели оплатить или отменить, письмо всё равно уходит. У счетов, выставленных до появления отправки, email может не быть — тогда при замене и повторной отправке его нужно указать.

**Указать email клиента в черновике**

```
given: Invoice { status: Draft, email: null }
when:  SetEmail { email: client@example.com } by Accountant
then:  Invoice { status: Draft, email: client@example.com, mailStatus: None }
```

**Пустой email не указать**

```
given: Invoice { status: Draft }
when:  SetEmail { email: "" } by Accountant
then:  error EmailRequired
```

**Email выставленного счёта меняется только при повторной отправке**

```
given: Invoice { status: Issued }
when:  SetEmail { email: new@example.com } by Accountant
then:  error InvoiceLocked
```

**При выставлении счёт уходит клиенту**

```
given: Invoice { status: Draft }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  Invoice { status: Issued, mailStatus: Sending }
       + InvoiceIssued
       + InvoiceMailRequested { invoiceId: inv-1, email: client@example.com }
```

**Без email счёт не выставить**

```
given: Invoice { status: Draft, email: null }
when:  IssueInvoice { dueDate: 2026-12-01 } by Accountant
then:  error EmailRequired
```

**Замена уходит клиенту на тот же email**

```
given: Invoice { status: Overdue }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  Invoice { status: Cancelled, mailStatus: Sent }
       + создан Invoice { status: Issued, email: client@example.com, mailStatus: Sending }
       + InvoiceReplaced
       + InvoiceIssued
       + InvoiceMailRequested { invoiceId: inv-1-r, email: client@example.com }
```

**Замену можно отправить на новый email**

```
given: Invoice { status: Overdue }
when:  ReplaceInvoice { dueDate: 2027-01-15, email: new@example.com } by Accountant
then:  Invoice { email: client@example.com }
       + создан Invoice { email: new@example.com, mailStatus: Sending }
       + InvoiceReplaced
       + InvoiceIssued
       + InvoiceMailRequested { email: new@example.com }
```

**Старый счёт без email заменить можно, только указав email**

```
given: Invoice { status: Overdue, email: null }
when:  ReplaceInvoice { dueDate: 2027-01-15 } by Accountant
then:  error EmailRequired
```

**Замена старого счёта с указанным email**

```
given: Invoice { status: Overdue, email: null }
when:  ReplaceInvoice { dueDate: 2027-01-15, email: client@example.com } by Accountant
then:  создан Invoice { email: client@example.com, mailStatus: Sending }
       + InvoiceReplaced
       + InvoiceIssued
       + InvoiceMailRequested
```

**При замене пустой email не указать**

```
given: Invoice { status: Overdue }
when:  ReplaceInvoice { dueDate: 2027-01-15, email: "" } by Accountant
then:  error EmailRequired
```

**Письмо отправлено**

```
given: Invoice { status: Issued, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: Issued, mailStatus: Sent }
       + InvoiceMailSent { invoiceId: inv-1, email: client@example.com }
```

**Счёт оплатили, пока письмо отправлялось** — Клиенту нужен счёт как документ, даже если он уже оплачен.

```
given: Invoice { status: Paid, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: Paid, mailStatus: Sent }
       + InvoiceMailSent
```

**Счёт отменили, пока письмо отправлялось**

```
given: Invoice { status: Cancelled, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: Cancelled, mailStatus: Sent }
       + InvoiceMailSent
```

**Отправить не удалось** — Система уже повторила попытки; бухгалтер видит «не удалось» и может отправить заново.

```
given: Invoice { status: Overdue, mailStatus: Sending }
when:  MarkMailFailed { reason: адрес не существует } by System
then:  Invoice { status: Overdue, mailStatus: Failed, mailError: адрес не существует }
       + InvoiceMailFailed { invoiceId: inv-1, email: client@example.com, reason: адрес не существует }
```

**Отметка без отправки — ошибка** — Повторная отметка не должна менять уже известный результат.

```
given: Invoice { status: Issued, mailStatus: Sent }
when:  MarkMailSent by System
then:  error NotSending
```

**Отметка о неудаче без отправки — ошибка**

```
given: Invoice { status: Issued, mailStatus: Failed }
when:  MarkMailFailed { reason: таймаут } by System
then:  error NotSending
```

**Черновик не отправляется**

```
given: Invoice { status: Draft }
when:  MarkMailSent by System
then:  error NotIssued
```

**Черновик не отправляется — и неудачи у него нет**

```
given: Invoice { status: Draft }
when:  MarkMailFailed { reason: таймаут } by System
then:  error NotIssued
```

**Отправить счёт повторно**

```
given: Invoice { status: Issued, mailStatus: Failed }
when:  ResendInvoice by Accountant
then:  Invoice { status: Issued, mailStatus: Sending, email: client@example.com }
       + InvoiceMailRequested { invoiceId: inv-1, email: client@example.com }
```

**Повторно — на новый email** — Клиент сменил email или потерял письмо.

```
given: Invoice { status: Issued, mailStatus: Sent }
when:  ResendInvoice { email: new@example.com } by Accountant
then:  Invoice { status: Issued, mailStatus: Sending, email: new@example.com }
       + InvoiceMailRequested { email: new@example.com }
```

**Частично оплаченный счёт можно отправить повторно**

```
given: Invoice { status: PartiallyPaid }
when:  ResendInvoice by Accountant
then:  Invoice { status: PartiallyPaid, mailStatus: Sending }
       + InvoiceMailRequested
```

**Просроченный счёт можно отправить повторно**

```
given: Invoice { status: Overdue }
when:  ResendInvoice by Accountant
then:  Invoice { status: Overdue, mailStatus: Sending }
       + InvoiceMailRequested
```

**Пока письмо отправляется, повторить нельзя** — Иначе клиент получит два письма.

```
given: Invoice { status: Issued, mailStatus: Sending }
when:  ResendInvoice by Accountant
then:  error AlreadySending
```

**Старый счёт без email повторно не отправить, не указав email**

```
given: Invoice { status: Issued, email: null }
when:  ResendInvoice by Accountant
then:  error EmailRequired
```

**Старый счёт без email — отправить, указав email**

```
given: Invoice { status: Issued, email: null }
when:  ResendInvoice { email: client@example.com } by Accountant
then:  Invoice { email: client@example.com, mailStatus: Sending }
       + InvoiceMailRequested
```

**Повторно на пустой email — нельзя**

```
given: Invoice { status: Issued }
when:  ResendInvoice { email: "" } by Accountant
then:  error EmailRequired
```

**Черновик не отправить повторно**

```
given: Invoice { status: Draft }
when:  ResendInvoice by Accountant
then:  error NotIssued
```

**Оплаченный счёт повторно не отправляется**

```
given: Invoice { status: Paid }
when:  ResendInvoice by Accountant
then:  error InvalidState
```

**Отменённый счёт повторно не отправляется**

```
given: Invoice { status: Cancelled }
when:  ResendInvoice by Accountant
then:  error InvalidState
```

**Email частично оплаченного счёта не поменять — только при повторной отправке**

```
given: Invoice { status: PartiallyPaid }
when:  SetEmail { email: new@example.com } by Accountant
then:  error InvoiceLocked
```

**Email просроченного счёта не поменять — только при замене или повторной отправке**

```
given: Invoice { status: Overdue }
when:  SetEmail { email: new@example.com } by Accountant
then:  error InvoiceLocked
```

**Письмо по частично оплаченному счёту отправлено**

```
given: Invoice { status: PartiallyPaid, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: PartiallyPaid, mailStatus: Sent }
       + InvoiceMailSent
```

**Письмо по просроченному счёту отправлено**

```
given: Invoice { status: Overdue, mailStatus: Sending }
when:  MarkMailSent by System
then:  Invoice { status: Overdue, mailStatus: Sent }
       + InvoiceMailSent
```

**Письмо по частично оплаченному счёту не ушло**

```
given: Invoice { status: PartiallyPaid, mailStatus: Sending }
when:  MarkMailFailed { reason: таймаут } by System
then:  Invoice { status: PartiallyPaid, mailStatus: Failed }
       + InvoiceMailFailed
```

**Счёт оплатили, а письмо не ушло**

```
given: Invoice { status: Paid, mailStatus: Sending }
when:  MarkMailFailed { reason: таймаут } by System
then:  Invoice { status: Paid, mailStatus: Failed }
       + InvoiceMailFailed
```

**Счёт отменили, а письмо не ушло**

```
given: Invoice { status: Cancelled, mailStatus: Sending }
when:  MarkMailFailed { reason: таймаут } by System
then:  Invoice { status: Cancelled, mailStatus: Failed }
       + InvoiceMailFailed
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
