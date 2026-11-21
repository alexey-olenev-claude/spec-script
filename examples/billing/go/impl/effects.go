// Package impl — код, который пишет агент: то, что модель не описывает.
// Статусы, проверки, события, транзакции и создание агрегатов — в сгенерированном domain/.
// Отправка счёта клиенту (PDF, почта, повторы) — в impl/mail.
package impl

import "specdev/billing/domain"

type invoiceEffects struct{}

func (invoiceEffects) AddLine(x *domain.Invoice, in domain.AddLineInput) error {
	x.Lines = append(x.Lines, domain.InvoiceLine{Product: in.Product, Amount: in.Amount})
	return nil
}

func Effects() domain.Effects {
	return domain.Effects{Invoice: invoiceEffects{}}
}
