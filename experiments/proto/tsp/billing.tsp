import "./lib/spec.tsp";

using Spec;

namespace Billing;

enum Actor { Accountant, System }

// ====================== Счёт ======================

enum InvoiceStatus { Draft, Issued, Overdue, Paid, Cancelled }

model InvoiceLine {
  product: string;
  amount: int64;
}

@aggregate
@initial(InvoiceStatus.Draft)
@terminal(InvoiceStatus.Paid, InvoiceStatus.Cancelled)
@terminalError(InvalidState)
@derived("total", "sum(self.lines.map(l, l.amount))")
@invariant("inv-amount-nonneg", "self.lines.all(l, l.amount >= 0)")
@invariant("inv-issued-has-lines", "self.status in ['Draft', 'Cancelled'] || size(self.lines) > 0")
@invariant("inv-issued-has-due", "self.status in ['Draft', 'Cancelled'] || has(self.dueDate)")
@invariant("inv-replaced-is-cancelled", "!has(self.replacedBy) || self.status == 'Cancelled'")
@sample(#{ id: "inv-1", lines: #[#{ product: "Консультация", amount: 1000 }], dueDate: "2026-12-01" })
@sampleFor(InvoiceStatus.Draft, #{ dueDate: null })
model Invoice {
  id: string;
  @status status: InvoiceStatus;
  lines: InvoiceLine[];
  dueDate?: plainDate;
  @ref(Invoice, "replaces") replaces?: string;
  @ref(Invoice, "replacedBy") replacedBy?: string;
}

@commands(Invoice)
interface InvoiceCommands {
  @by(Actor.Accountant)
  @from(InvoiceStatus.Draft) @to(InvoiceStatus.Draft)
  @forbidden(InvoiceStatus.Issued, InvoiceLocked)
  @forbidden(InvoiceStatus.Overdue, InvoiceLocked)
  @emits(LineAdded)
  AddLine(product: string, amount: int64): void;

  @by(Actor.Accountant)
  @from(InvoiceStatus.Draft) @to(InvoiceStatus.Issued)
  @forbidden(InvoiceStatus.Issued, AlreadyIssued)
  @forbidden(InvoiceStatus.Overdue, AlreadyIssued)
  @guard("size(self.lines) > 0", InvoiceEmpty)
  @emits(InvoiceIssued)
  IssueInvoice(dueDate: plainDate): void;

  /** Новый счёт отменяет просроченный и ссылается на него. Выставленный заменять нельзя: по нему может идти оплата. */
  @by(Actor.Accountant)
  @from(InvoiceStatus.Overdue) @to(InvoiceStatus.Cancelled)
  @forbidden(InvoiceStatus.Draft, NotOverdue)
  @forbidden(InvoiceStatus.Issued, NotOverdue)
  @creates(Invoice, InvoiceStatus.Issued, #{ link: "replaces", backlink: "replacedBy", copy: #["lines"] })
  @transactional
  @emits(InvoiceReplaced, InvoiceIssued)
  ReplaceInvoice(dueDate: plainDate): void;

  @by(Actor.System) @internalCommand
  @from(InvoiceStatus.Issued) @to(InvoiceStatus.Paid)
  @forbidden(InvoiceStatus.Draft, NotIssued)
  @forbidden(InvoiceStatus.Overdue, OverdueNotPayable)
  @emits(InvoicePaid)
  MarkPaid(): void;

  @by(Actor.Accountant)
  @from(InvoiceStatus.Draft, InvoiceStatus.Issued, InvoiceStatus.Overdue) @to(InvoiceStatus.Cancelled)
  @forbidden(InvoiceStatus.Paid, AlreadyPaid)
  @emits(InvoiceCancelled)
  CancelInvoice(reason: string): void;

  @by(Actor.System) @timer
  @from(InvoiceStatus.Issued) @to(InvoiceStatus.Overdue)
  @emits(InvoiceOverdue)
  MarkOverdue(): void;
}

// ====================== Платёж ======================

enum PaymentStatus { Received, Applied, Rejected }

/** Платёж — факт поступления денег. Отклонить его нельзя: можно только зачислить в счёт или вернуть. */
@aggregate
@initial(PaymentStatus.Received)
@terminal(PaymentStatus.Applied, PaymentStatus.Rejected)
@terminalError(InvalidState)
@invariant("pay-amount-positive", "self.amount > 0")
@sample(#{ id: "pay-1", invoiceId: "inv-1", amount: 1000 })
model Payment {
  id: string;
  @status status: PaymentStatus;
  @ref(Invoice, "invoice") invoiceId: string;
  amount: int64;
}

@commands(Payment)
interface PaymentCommands {
  @by(Actor.System)
  @from(PaymentStatus.Received)
  @forbidden(PaymentStatus.Applied, AlreadyProcessed)
  @forbidden(PaymentStatus.Rejected, AlreadyProcessed)
  @transactional
  @branch(#{
    when: "invoice.status == 'Issued' && self.amount == invoice.total",
    to: PaymentStatus.Applied,
    invokes: "invoice.MarkPaid",
    emits: #["PaymentApplied"],
  })
  @branch(#{
    when: "invoice.status == 'Issued' && self.amount > invoice.total",
    to: PaymentStatus.Applied,
    invokes: "invoice.MarkPaid",
    creates: #{ aggregate: "Refund", status: RefundStatus.Requested, link: "paymentId",
                set: #{ amount: "self.amount - invoice.total" } },
    emits: #["PaymentApplied", "RefundRequested"],
  })
  @branch(#{
    to: PaymentStatus.Rejected,
    creates: #{ aggregate: "Refund", status: RefundStatus.Requested, link: "paymentId",
                set: #{ amount: "self.amount" } },
    emits: #["PaymentRejected", "RefundRequested"],
  })
  ProcessPayment(): void;
}

// ====================== Возврат ======================

enum RefundStatus { Requested, Completed }

/** Возврат денег клиенту: весь платёж или переплата. */
@aggregate
@initial(RefundStatus.Requested)
@terminal(RefundStatus.Completed)
@terminalError(InvalidState)
@invariant("refund-amount-positive", "self.amount > 0")
@sample(#{ id: "pay-1-r", paymentId: "pay-1", amount: 1000 })
model Refund {
  id: string;
  @status status: RefundStatus;
  @ref(Payment, "payment") paymentId: string;
  amount: int64;
}

@commands(Refund)
interface RefundCommands {
  @by(Actor.System)
  @from(RefundStatus.Requested) @to(RefundStatus.Completed)
  @emits(RefundCompleted)
  ConfirmRefund(): void;
}

// ====================== События ======================

@event model LineAdded { invoiceId: string; }
@event model InvoiceIssued { invoiceId: string; }
@event model InvoiceReplaced { invoiceId: string; replacedBy: string; }
@event model InvoicePaid { invoiceId: string; }
@event model InvoiceCancelled { invoiceId: string; }
@event model InvoiceOverdue { invoiceId: string; }
@event model PaymentApplied { paymentId: string; }
@event model PaymentRejected { paymentId: string; }
@event model RefundRequested { refundId: string; }
@event model RefundCompleted { refundId: string; }

// ====================== Ошибки ======================

@error model InvalidState {}
@error model InvoiceLocked {}
@error model AlreadyIssued {}
@error model InvoiceEmpty {}
@error model NotOverdue {}
@error model NotIssued {}
@error model OverdueNotPayable {}
@error model AlreadyPaid {}
@error model AlreadyProcessed {}
