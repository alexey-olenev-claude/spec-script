// Package impl — код, который пишет агент: то, что модель не описывает.
// Статусы, проверки, события, транзакции и создание агрегатов — в сгенерированном domain/.
package impl

import "specdev/billing/domain"

type invoiceEffects struct{}

func (invoiceEffects) AddLine(x *domain.Invoice, in domain.AddLineInput) error {
	x.Lines = append(x.Lines, domain.InvoiceLine{Product: in.Product, Amount: in.Amount})
	return nil
}

func (invoiceEffects) IssueInvoice(x *domain.Invoice, in domain.IssueInvoiceInput) error {
	x.DueDate = &in.DueDate
	x.AllowPartial = in.AllowPartial
	return nil
}

// Строки и ссылки на старый счёт уже скопированы сгенерированным кодом; здесь — только новый срок.
func (invoiceEffects) ReplaceInvoice(_ *domain.Invoice, created *domain.Invoice, in domain.ReplaceInvoiceInput) error {
	created.DueDate = &in.DueDate
	return nil
}

// Причина отмены в модели не хранится — пока ничего не делаем.
func (invoiceEffects) CancelInvoice(*domain.Invoice, domain.CancelInvoiceInput) error {
	return nil
}

func Effects() domain.Effects {
	return domain.Effects{Invoice: invoiceEffects{}}
}
