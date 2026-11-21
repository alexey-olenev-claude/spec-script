import "@specdev/specscript";

using SpecScript;

namespace Billing;

enum Actor { @label("бухгалтер") Accountant, @label("система") System }

// ====================== Счёт ======================

/** Состояние счёта: черновик, выставлен, частично оплачен, просрочен, оплачен, отменён. */
@label("Статус счёта")
enum InvoiceStatus { @label("черновик") Draft, @label("выставлен") Issued, @label("частично оплачен") PartiallyPaid, @label("просрочен") Overdue, @label("оплачен") Paid, @label("отменён") Cancelled }

/** Скидка на счёт: нет, суммой или процентом от суммы строк. */
@label("Вид скидки")
enum DiscountKind { @label("нет") None, @label("суммой") Amount, @label("процентом") Percent }

/** Отправка счёта клиенту: нет (черновик), отправляется, отправлен, не удалось. */
@label("Отправка клиенту")
enum MailStatus { @label("нет") None, @label("отправляется") Sending, @label("отправлен") Sent, @label("не удалось") Failed }

@label("Строка счёта")
model InvoiceLine {
  @label("товар или услуга") product: string;
  @label("сумма строки") amount: int64;
}

/** Счёт клиенту: строки, скидка, срок оплаты, оплаченное, пени и отправка клиенту. */
@aggregate
@initial(InvoiceStatus.Draft)
@terminal(InvoiceStatus.Paid, InvoiceStatus.Cancelled)
@terminalError(InvalidState)
@derived("subtotal", "sum(self.lines.map(l, l.amount))", "сумма строк")
@derived("discount", "self.discountKind == 'Percent' ? self.subtotal * self.discountValue / 100 : (self.discountKind == 'Amount' ? self.discountValue : 0)", "скидка")
@derived("total", "self.subtotal - self.discount + self.penaltyCarried + self.penalty", "к оплате")
@derived("penaltyBase", "self.subtotal - self.discount - self.paidAmount > 0 ? self.subtotal - self.discount - self.paidAmount : 0", "долг по строкам")
@derived("penaltyNext", "self.penaltyBase / 1000 < self.penaltyBase - self.penalty ? self.penaltyBase / 1000 : self.penaltyBase - self.penalty", "пени за день")
@derived("remaining", "self.total - self.paidAmount", "осталось оплатить")
@invariant("inv-amount-nonneg", "self.lines.all(l, l.amount >= 0)")
@invariant("inv-issued-has-lines", "self.status in ['Draft', 'Cancelled'] || size(self.lines) > 0")
@invariant("inv-issued-has-due", "self.status in ['Draft', 'Cancelled'] || has(self.dueDate)")
@invariant("inv-replaced-is-cancelled", "!has(self.replacedBy) || self.status == 'Cancelled'")
@invariant("inv-paid-range", "self.paidAmount >= 0 && self.paidAmount <= self.total")
@invariant("inv-unpaid", "!(self.status in ['Draft', 'Issued']) || self.paidAmount == 0")
@invariant("inv-partial", "self.status != 'PartiallyPaid' || (self.allowPartial && self.paidAmount > 0 && self.paidAmount < self.total)")
@invariant("inv-paid-full", "self.status != 'Paid' || self.paidAmount == self.total")
@invariant("inv-discount-value", "self.discountValue >= 0")
@invariant("inv-discount-none", "self.discountKind != 'None' || self.discountValue == 0")
@invariant("inv-discount-amount", "self.discountKind != 'Amount' || self.discountValue <= self.subtotal")
@invariant("inv-discount-percent", "self.discountKind != 'Percent' || self.discountValue <= 100")
@invariant("inv-fixed-discount-no-partial", "!(self.allowPartial && self.discountKind == 'Amount')")
@invariant("inv-issued-positive", "self.status in ['Draft', 'Cancelled'] || self.total > 0")
@invariant("inv-cancel-reason", "(self.status == 'Cancelled') == has(self.cancelReason)")
@invariant("inv-mail-draft", "self.status != 'Draft' || self.mailStatus == 'None'")
@invariant("inv-mail-issued", "self.mailStatus != 'None' || self.status in ['Draft', 'Cancelled']")
@invariant("inv-penalty-nonneg", "self.penalty >= 0 && self.penaltyLast >= 0 && self.penaltyCarried >= 0")
@invariant("inv-penalty-cap", "self.penalty <= self.penaltyBase")
@invariant("inv-penalty-overdue", "self.status in ['Overdue', 'Cancelled'] || (self.penalty == 0 && self.penaltyLast == 0 && !has(self.penaltyDate))")
@sample(#{ id: "inv-1", lines: #[#{ product: "Консультация", amount: 1000 }], dueDate: "2026-12-01", allowPartial: false, paidAmount: 0, discountKind: DiscountKind.None, discountValue: 0, penalty: 0, penaltyLast: 0, penaltyCarried: 0, email: "client@example.com", mailStatus: MailStatus.Sent })
@sampleFor(InvoiceStatus.Draft, #{ dueDate: null, mailStatus: MailStatus.None })
@sampleFor(InvoiceStatus.PartiallyPaid, #{ allowPartial: true, paidAmount: 400 })
@sampleFor(InvoiceStatus.Paid, #{ paidAmount: 1000 })
@sampleFor(InvoiceStatus.Cancelled, #{ cancelReason: "ошибка в счёте" })
@label("Счёт")
model Invoice {
  @label("номер") id: string;
  @label("статус") @status status: InvoiceStatus;
  @label("строки") lines: InvoiceLine[];
  @label("срок оплаты") dueDate?: plainDate;
  /** Разрешена ли оплата частями. */
  @label("оплата частями") allowPartial: boolean;
  /** Сколько уже оплачено. */
  @label("оплачено") paidAmount: int64;
  /** Вид скидки на счёт. Скидка суммой — не вместе с рассрочкой. */
  @label("вид скидки") discountKind: DiscountKind;
  /** Сумма скидки или процент от суммы строк (округляется вниз); без скидки — 0. */
  @label("размер скидки") discountValue: int64;
  /** Email клиента: указывается в черновике; у счетов, выставленных до появления отправки, может не быть. */
  @label("email клиента") email?: string;
  /** Отправка счёта клиенту. */
  @label("отправка клиенту") mailStatus: MailStatus;
  /** Причина последней неудачной отправки (после успешной остаётся как история). */
  @label("ошибка отправки") mailError?: string;
  /** Пени за просрочку этого счёта; у отменённого — история, долга нет. */
  @label("пени") penalty: int64;
  /** Последнее начисление пеней. */
  @label("последнее начисление пеней") penaltyLast: int64;
  /** День последнего начисления пеней. */
  @label("день начисления пеней") penaltyDate?: plainDate;
  /** Пени, перенесённые из заменённого счёта: входят в сумму к оплате, скидка и пени на них не начисляются. */
  @label("перенесённые пени") penaltyCarried: int64;
  /** Причина отмены — есть только у отменённого счёта. */
  @label("причина отмены") cancelReason?: string;
  @label("заменяет счёт") @ref(Invoice, "replaces") replaces?: string;
  @label("заменён счётом") @ref(Invoice, "replacedBy") replacedBy?: string;
}

@commands(Invoice)
interface InvoiceCommands {
  /** Добавить строку в черновик: товар или услуга и сумма. */
  @by(Actor.Accountant)
  @from(InvoiceStatus.Draft) @to(InvoiceStatus.Draft)
  @forbidden(InvoiceStatus.Issued, InvoiceLocked)
  @forbidden(InvoiceStatus.PartiallyPaid, InvoiceLocked)
  @forbidden(InvoiceStatus.Overdue, InvoiceLocked)
  @emits(LineAdded)
  @label("Добавить строку")
  AddLine(@label("товар или услуга") product: string, @label("сумма") amount: int64): void;

  /** Скидка на счёт; заменяет прежнюю. Значение 0 — без скидки. */
  @by(Actor.Accountant)
  @from(InvoiceStatus.Draft) @to(InvoiceStatus.Draft)
  @forbidden(InvoiceStatus.Issued, InvoiceLocked)
  @forbidden(InvoiceStatus.PartiallyPaid, InvoiceLocked)
  @forbidden(InvoiceStatus.Overdue, InvoiceLocked)
  @guard("input.value >= 0", InvalidDiscount)
  @guard("input.kind != 'None' || input.value == 0", InvalidDiscount)
  @guard("input.kind != 'Percent' || input.value <= 100", InvalidDiscount)
  @guard("input.kind != 'Amount' || input.value <= self.subtotal", DiscountTooLarge)
  @effect("discountKind", "input.value == 0 ? 'None' : input.kind")
  @effect("discountValue", "input.value")
  @emits(DiscountSet)
  @label("Назначить скидку")
  SetDiscount(@label("вид скидки") kind: DiscountKind, @label("размер скидки") value: int64): void;

  /** Email клиента, на который уйдёт счёт. */
  @by(Actor.Accountant)
  @from(InvoiceStatus.Draft) @to(InvoiceStatus.Draft)
  @forbidden(InvoiceStatus.Issued, InvoiceLocked)
  @forbidden(InvoiceStatus.PartiallyPaid, InvoiceLocked)
  @forbidden(InvoiceStatus.Overdue, InvoiceLocked)
  @guard("size(input.email) > 0", EmailRequired)
  @effect("email", "input.email")
  @label("Указать email")
  SetEmail(@label("email") email: string): void;

  /** Выставить счёт; письмо с PDF уходит клиенту следом. */
  @by(Actor.Accountant)
  @from(InvoiceStatus.Draft) @to(InvoiceStatus.Issued)
  @forbidden(InvoiceStatus.Issued, AlreadyIssued)
  @forbidden(InvoiceStatus.PartiallyPaid, AlreadyIssued)
  @forbidden(InvoiceStatus.Overdue, AlreadyIssued)
  @guard("size(self.lines) > 0", InvoiceEmpty)
  @guard("self.total > 0", InvoiceZeroTotal)
  @guard("!input.allowPartial || self.discountKind != 'Amount'", FixedDiscountNoPartial)
  @guard("has(self.email)", EmailRequired)
  @effect("dueDate", "input.dueDate")
  @effect("allowPartial", "input.allowPartial")
  @effect("mailStatus", "'Sending'")
  @emits(InvoiceIssued, InvoiceMailRequested)
  @label("Выставить счёт")
  IssueInvoice(@label("срок оплаты") dueDate: plainDate, @label("оплата частями") allowPartial: boolean): void;

  /**
   * Новый счёт отменяет просроченный и ссылается на него. Выставленный заменять нельзя: по нему может идти оплата.
   * Новый счёт — на полную сумму, уже оплаченное засчитывается в него. Скидка переходит как есть.
   * Новый счёт уходит клиенту на тот же email или на указанный.
   */
  @by(Actor.Accountant)
  @from(InvoiceStatus.Overdue)
  @forbidden(InvoiceStatus.Draft, NotOverdue)
  @forbidden(InvoiceStatus.Issued, NotOverdue)
  @forbidden(InvoiceStatus.PartiallyPaid, NotOverdue)
  @guard("has(input.email) || has(self.email)", EmailRequired)
  @guard("!has(input.email) || size(input.email) > 0", EmailRequired)
  @transactional
  @branch(#{
    when: "self.paidAmount == 0",
    to: InvoiceStatus.Cancelled,
    creates: #{ aggregate: "Invoice", status: InvoiceStatus.Issued,
                link: "replaces", backlink: "replacedBy", copy: #["lines", "allowPartial", "discountKind", "discountValue"],
                set: #{ penaltyCarried: "self.penaltyCarried + self.penalty", dueDate: "input.dueDate", mailStatus: "'Sending'",
                        email: "has(input.email) ? input.email : (has(self.email) ? self.email : '')" },
                emits: #["InvoiceIssued", "InvoiceMailRequested"] },
    set: #{ cancelReason: "'заменён'" },
    emits: #["InvoiceReplaced"],
  })
  @branch(#{
    to: InvoiceStatus.Cancelled,
    creates: #{ aggregate: "Invoice", status: InvoiceStatus.PartiallyPaid,
                link: "replaces", backlink: "replacedBy", copy: #["lines", "allowPartial", "paidAmount", "discountKind", "discountValue"],
                set: #{ penaltyCarried: "self.penaltyCarried + self.penalty", dueDate: "input.dueDate", mailStatus: "'Sending'",
                        email: "has(input.email) ? input.email : (has(self.email) ? self.email : '')" },
                emits: #["InvoiceIssued", "InvoiceMailRequested"] },
    set: #{ cancelReason: "'заменён'" },
    emits: #["InvoiceReplaced"],
  })
  @label("Заменить счёт")
  ReplaceInvoice(@label("новый срок оплаты") dueDate: plainDate, @label("новый email") email?: string): void;

  /** Зачислить сумму в счёт. Вызывается из Payment.ProcessPayment. */
  @by(Actor.System) @internalCommand
  @from(InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid)
  @forbidden(InvoiceStatus.Draft, NotIssued)
  @forbidden(InvoiceStatus.Overdue, OverdueNotPayable)
  @guard("self.paidAmount + input.amount <= self.total", Overpayment)
  @guard("self.paidAmount + input.amount == self.total || self.allowPartial", PartialNotAllowed)
  @branch(#{
    when: "self.paidAmount + input.amount == self.total",
    to: InvoiceStatus.Paid,
    set: #{ paidAmount: "self.paidAmount + input.amount" },
    emits: #["InvoicePaid"],
  })
  @branch(#{
    to: InvoiceStatus.PartiallyPaid,
    set: #{ paidAmount: "self.paidAmount + input.amount" },
    emits: #["InvoicePartiallyPaid"],
  })
  @label("Зачислить оплату")
  ApplyPayment(@label("сумма") amount: int64): void;

  /** Отменить счёт с указанием причины. Только если по нему ничего не оплачено. */
  @by(Actor.Accountant)
  @from(InvoiceStatus.Draft, InvoiceStatus.Issued, InvoiceStatus.Overdue) @to(InvoiceStatus.Cancelled)
  @forbidden(InvoiceStatus.PartiallyPaid, HasPayments)
  @forbidden(InvoiceStatus.Paid, AlreadyPaid)
  @guard("self.paidAmount == 0", HasPayments)
  @guard("size(input.reason) > 0", ReasonRequired)
  @effect("cancelReason", "input.reason")
  @emits(InvoiceCancelled)
  @label("Отменить счёт")
  CancelInvoice(@label("причина") reason: string): void;

  /** Отметить счёт просроченным, когда прошёл срок оплаты. Повторный вызов для просроченного счёта ничего не меняет. */
  @by(Actor.System) @timer
  @from(InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid, InvoiceStatus.Overdue)
  @forbidden(InvoiceStatus.Draft, NotIssued)
  @branch(#{ when: "self.status == 'Overdue'", emits: #[] })
  @branch(#{ to: InvoiceStatus.Overdue, emits: #["InvoiceOverdue"] })
  @label("Отметить просрочку")
  MarkOverdue(): void;

  /** Отправить счёт клиенту ещё раз — в том числе на новый email. */
  @by(Actor.Accountant)
  @from(InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid, InvoiceStatus.Overdue) @keepStatus
  @forbidden(InvoiceStatus.Draft, NotIssued)
  @guard("self.mailStatus != 'Sending'", AlreadySending)
  @guard("has(input.email) || has(self.email)", EmailRequired)
  @guard("!has(input.email) || size(input.email) > 0", EmailRequired)
  @effect("email", "has(input.email) ? input.email : (has(self.email) ? self.email : '')")
  @effect("mailStatus", "'Sending'")
  @emits(InvoiceMailRequested)
  @label("Отправить повторно")
  ResendInvoice(@label("новый email") email?: string): void;

  /** Письмо со счётом отправлено. Вызывает отправка (impl); счёт к этому времени мог быть оплачен или отменён. */
  @by(Actor.System)
  @from(InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid, InvoiceStatus.Overdue, InvoiceStatus.Paid, InvoiceStatus.Cancelled) @keepStatus
  @forbidden(InvoiceStatus.Draft, NotIssued)
  @guard("self.mailStatus == 'Sending'", NotSending)
  @effect("mailStatus", "'Sent'")
  @emits(InvoiceMailSent)
  @label("Отметить отправку")
  MarkMailSent(): void;

  /** Отправить не удалось — после всех повторов. */
  @by(Actor.System)
  @from(InvoiceStatus.Issued, InvoiceStatus.PartiallyPaid, InvoiceStatus.Overdue, InvoiceStatus.Paid, InvoiceStatus.Cancelled) @keepStatus
  @forbidden(InvoiceStatus.Draft, NotIssued)
  @guard("self.mailStatus == 'Sending'", NotSending)
  @effect("mailStatus", "'Failed'")
  @effect("mailError", "input.reason")
  @emits(InvoiceMailFailed)
  @label("Отметить неудачную отправку")
  MarkMailFailed(@label("причина") reason: string): void;

  /**
   * Пени за день просрочки: 0,1% неоплаченного долга по строкам (после скидки, без пеней), вниз до копейки.
   * Не больше долга по строкам; оплата засчитывается сначала в долг по строкам. Раз в день, со дня после срока.
   */
  @by(Actor.System) @timer
  @from(InvoiceStatus.Overdue) @to(InvoiceStatus.Overdue)
  @forbidden(InvoiceStatus.Draft, NotOverdue)
  @forbidden(InvoiceStatus.Issued, NotOverdue)
  @forbidden(InvoiceStatus.PartiallyPaid, NotOverdue)
  @guard("has(self.dueDate) && input.day > self.dueDate", PenaltyNotDue)
  @guard("!(has(self.penaltyDate) && self.penaltyDate >= input.day)", PenaltyAlreadyAccrued)
  @effect("penalty", "self.penalty + self.penaltyNext")
  @effect("penaltyLast", "self.penaltyNext")
  @effect("penaltyDate", "input.day")
  @emits(PenaltyAccrued)
  @label("Начислить пени")
  AccruePenalty(@label("день") day: plainDate): void;
}

// ====================== Платёж ======================

/** Состояние платежа: получен, зачислен в счёт, не зачислен (деньги возвращаются). */
@label("Статус платежа")
enum PaymentStatus { @label("получен") Received, @label("зачислен") Applied, @label("не зачислен") Rejected }

/** Платёж — факт поступления денег: его либо зачисляют в счёт, либо возвращают клиенту. */
@aggregate
@initial(PaymentStatus.Received)
@terminal(PaymentStatus.Applied, PaymentStatus.Rejected)
@terminalError(InvalidState)
@invariant("pay-amount-positive", "self.amount > 0")
@sample(#{ id: "pay-1", invoiceId: "inv-1", amount: 1000 })
@label("Платёж")
model Payment {
  @label("номер") id: string;
  @label("статус") @status status: PaymentStatus;
  @label("счёт") @ref(Invoice, "invoice") invoiceId: string;
  @label("сумма") amount: int64;
}

@commands(Payment)
interface PaymentCommands {
  /** Разнести поступивший платёж. Сумма ровно по долгу — зачисляется; больше долга — зачисляется долг, переплата возвращается; меньше — зачисляется, только если разрешена оплата частями. Иначе платёж не зачисляется и возвращается целиком — так же, если счёт не ждёт оплаты: черновик, просрочен, оплачен или отменён. */
  @by(Actor.System)
  @from(PaymentStatus.Received)
  @forbidden(PaymentStatus.Applied, AlreadyProcessed)
  @forbidden(PaymentStatus.Rejected, AlreadyProcessed)
  @transactional
  @branch(#{
    when: "invoice.status in ['Issued', 'PartiallyPaid'] && self.amount == invoice.remaining",
    to: PaymentStatus.Applied,
    invokes: "invoice.ApplyPayment", args: #{ amount: "self.amount" },
    emits: #["PaymentApplied"],
  })
  @branch(#{
    when: "invoice.status in ['Issued', 'PartiallyPaid'] && self.amount > invoice.remaining",
    to: PaymentStatus.Applied,
    invokes: "invoice.ApplyPayment", args: #{ amount: "invoice.remaining" },
    creates: #{ aggregate: "Refund", status: RefundStatus.Requested, link: "paymentId",
                set: #{ amount: "self.amount - invoice.remaining" }, emits: #["RefundRequested"] },
    emits: #["PaymentApplied"],
  })
  @branch(#{
    when: "invoice.status in ['Issued', 'PartiallyPaid'] && invoice.allowPartial",
    to: PaymentStatus.Applied,
    invokes: "invoice.ApplyPayment", args: #{ amount: "self.amount" },
    emits: #["PaymentApplied"],
  })
  @branch(#{
    to: PaymentStatus.Rejected,
    creates: #{ aggregate: "Refund", status: RefundStatus.Requested, link: "paymentId",
                set: #{ amount: "self.amount" }, emits: #["RefundRequested"] },
    emits: #["PaymentRejected"],
  })
  @label("Разнести платёж")
  ProcessPayment(): void;
}

// ====================== Возврат ======================

/** Состояние возврата: запрошен, выполнен. */
@label("Статус возврата")
enum RefundStatus { @label("запрошен") Requested, @label("выполнен") Completed }

/** Возврат денег клиенту: весь платёж или переплата. */
@aggregate
@initial(RefundStatus.Requested)
@terminal(RefundStatus.Completed)
@terminalError(InvalidState)
@invariant("refund-amount-positive", "self.amount > 0")
@sample(#{ id: "pay-1-r", paymentId: "pay-1", amount: 1000 })
@label("Возврат")
model Refund {
  @label("номер") id: string;
  @label("статус") @status status: RefundStatus;
  @label("платёж") @ref(Payment, "payment") paymentId: string;
  @label("сумма") amount: int64;
}

@commands(Refund)
interface RefundCommands {
  /** Деньги клиенту возвращены. */
  @by(Actor.System)
  @from(RefundStatus.Requested) @to(RefundStatus.Completed)
  @emits(RefundCompleted)
  @label("Подтвердить возврат")
  ConfirmRefund(): void;
}

// ====================== События ======================

// Поля заполняются по имени: <агрегат>Id — ID агрегата, иначе одноимённое поле агрегата
// после команды (в том числе вычисляемое), иначе одноимённый параметр команды.
/** В черновик добавлена строка. */
@label("Строка добавлена") @event model LineAdded { invoiceId: string; product: string; amount: int64; }
/** Назначена или убрана скидка на счёт. */
@label("Скидка назначена") @event model DiscountSet { invoiceId: string; discountKind: DiscountKind; discountValue: int64; }
/** Счёт выставлен клиенту — в том числе новый счёт при замене. */
@label("Счёт выставлен") @event model InvoiceIssued { invoiceId: string; total: int64; dueDate: plainDate; allowPartial: boolean; }
/** Просроченный счёт заменён новым и отменён. */
@label("Счёт заменён") @event model InvoiceReplaced { invoiceId: string; replacedBy: string; }
/** Счёт оплачен полностью. */
@label("Счёт оплачен") @event model InvoicePaid { invoiceId: string; paidAmount: int64; }
/** По счёту поступила часть оплаты. */
@label("Счёт оплачен частично") @event model InvoicePartiallyPaid { invoiceId: string; paidAmount: int64; remaining: int64; }
/** Счёт отменён бухгалтером. */
@label("Счёт отменён") @event model InvoiceCancelled { invoiceId: string; cancelReason: string; }
/** Срок оплаты прошёл, счёт просрочен. */
@label("Счёт просрочен") @event model InvoiceOverdue { invoiceId: string; remaining: int64; }
/** Нужно отправить клиенту письмо со счётом. */
@label("Нужно отправить счёт") @event model InvoiceMailRequested { invoiceId: string; email: string; }
/** Письмо со счётом отправлено. */
@label("Счёт отправлен") @event model InvoiceMailSent { invoiceId: string; email: string; }
/** Письмо со счётом отправить не удалось. */
@label("Счёт не отправлен") @event model InvoiceMailFailed { invoiceId: string; email: string; reason: string; }
/** Начислены пени за день просрочки. */
@label("Пени начислены") @event model PenaltyAccrued { invoiceId: string; day: plainDate; penaltyLast: int64; penalty: int64; }
/** Платёж зачислен в счёт. */
@label("Платёж зачислен") @event model PaymentApplied { paymentId: string; invoiceId: string; amount: int64; }
/** Платёж не зачислен, деньги будут возвращены. */
@label("Платёж не зачислен") @event model PaymentRejected { paymentId: string; invoiceId: string; amount: int64; }
/** Нужно вернуть клиенту деньги. */
@label("Возврат запрошен") @event model RefundRequested { refundId: string; paymentId: string; amount: int64; }
/** Деньги клиенту возвращены. */
@label("Возврат выполнен") @event model RefundCompleted { refundId: string; paymentId: string; amount: int64; }

// ====================== Ошибки ======================

/** Счёт, платёж или возврат уже закрыт — с ним больше ничего не сделать. */
@label("Уже закрыт") @error model InvalidState {}
/** Выставленный счёт не редактируется — его можно только заменить. */
@label("Счёт не редактируется") @error model InvoiceLocked {}
/** Счёт уже выставлен. */
@label("Уже выставлен") @error model AlreadyIssued {}
/** В счёте нет ни одной строки. */
@label("Нет строк") @error model InvoiceEmpty {}
/** Действие доступно только для просроченного счёта. */
@label("Не просрочен") @error model NotOverdue {}
/** Счёт ещё не выставлен — это черновик. */
@label("Не выставлен") @error model NotIssued {}
/** Просроченный счёт не оплачивается — его нужно заменить. */
@label("Просроченный не оплачивается") @error model OverdueNotPayable {}
/** Счёт уже оплачен. */
@label("Уже оплачен") @error model AlreadyPaid {}
/** Платёж уже разнесён. */
@label("Платёж уже разнесён") @error model AlreadyProcessed {}
/** По счёту есть оплата — отменить нельзя. */
@label("Есть оплата") @error model HasPayments {}
/** Сумма больше, чем осталось оплатить. */
@label("Переплата") @error model Overpayment {}
/** Оплата частями по этому счёту не разрешена. */
@label("Частями нельзя") @error model PartialNotAllowed {}
/** Нужно указать причину. */
@label("Нет причины") @error model ReasonRequired {}
/** Неверная скидка: отрицательная, процент больше 100 или ненулевое значение без вида скидки. */
@label("Неверная скидка") @error model InvalidDiscount {}
/** Скидка суммой больше суммы строк. */
@label("Скидка больше суммы строк") @error model DiscountTooLarge {}
/** Сумма счёта после скидки — ноль. */
@label("К оплате — ноль") @error model InvoiceZeroTotal {}
/** Счёт со скидкой суммой нельзя выставить с оплатой частями. */
@label("Скидка суммой и оплата частями") @error model FixedDiscountNoPartial {}
/** Срок оплаты ещё не прошёл — пени не начисляются. */
@label("Срок ещё не прошёл") @error model PenaltyNotDue {}
/** Не указан email клиента. */
@label("Нет email") @error model EmailRequired {}
/** Письмо со счётом уже отправляется. */
@label("Уже отправляется") @error model AlreadySending {}
/** Письмо со счётом сейчас не отправляется. */
@label("Не отправляется") @error model NotSending {}
/** Пени за этот день уже начислены. */
@label("Пени за день уже начислены") @error model PenaltyAlreadyAccrued {}
