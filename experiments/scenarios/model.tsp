// Набросок модели для эксперимента. Декораторы условные — библиотеки пока нет.

@aggregate
@stateMachine(#{ field: "status", initial: InvoiceStatus.Draft,
                 terminal: #[InvoiceStatus.Paid, InvoiceStatus.Cancelled] })
model Invoice {
  @key id: InvoiceId;
  status: InvoiceStatus;
  lines: InvoiceLine[];
  dueDate?: plainDate;
}

enum InvoiceStatus { Draft, Issued, Overdue, Paid, Cancelled }

model InvoiceLine { product: string; amount: decimal; }

// --- команды ---

@command
@transition(#{ from: #[InvoiceStatus.Draft], to: InvoiceStatus.Draft })
@emits(LineAdded)
op AddLine(id: InvoiceId, line: InvoiceLine): Invoice;

@command
@transition(#{ from: #[InvoiceStatus.Draft], to: InvoiceStatus.Issued })
@guard("size(self.lines) > 0", InvoiceEmpty)
@emits(InvoiceIssued)
op IssueInvoice(id: InvoiceId, dueDate: plainDate): Invoice | InvoiceEmpty;

@command
@transition(#{ from: #[InvoiceStatus.Issued, InvoiceStatus.Overdue], to: InvoiceStatus.Paid })
@forbiddenIn(#[InvoiceStatus.Draft], NotIssued)
@emits(InvoicePaid)
op MarkPaid(id: InvoiceId): Invoice | NotIssued;

@command
@transition(#{ from: #[InvoiceStatus.Draft, InvoiceStatus.Issued], to: InvoiceStatus.Cancelled })
@forbiddenIn(#[InvoiceStatus.Paid], AlreadyPaid)
@emits(InvoiceCancelled)
op CancelInvoice(id: InvoiceId, reason: string): Invoice | AlreadyPaid;

// --- таймер ---

@after("dueDate", from: InvoiceStatus.Issued)
@transition(#{ from: #[InvoiceStatus.Issued], to: InvoiceStatus.Overdue })
@emits(InvoiceOverdue)
op MarkOverdue(id: InvoiceId): Invoice;

// --- события ---

@event model InvoiceCreated   { id: InvoiceId; }
@event model LineAdded        { id: InvoiceId; line: InvoiceLine; }
@event model InvoiceIssued    { id: InvoiceId; dueDate: plainDate; }
@event model InvoicePaid      { id: InvoiceId; }
@event model InvoiceCancelled { id: InvoiceId; reason: string; }
@event model InvoiceOverdue   { id: InvoiceId; }

// --- ошибки ---

@error model InvoiceEmpty {}
@error model NotIssued {}
@error model AlreadyPaid {}
