// Package mail — отправка счёта клиенту: PDF, письмо, повторы. Пишется агентом: модель описывает
// только когда отправлять (событие InvoiceMailRequested) и что отмечать (MarkMailSent / MarkMailFailed).
package mail

import (
	"fmt"
	"strings"

	"specdev/billing/domain"
)

// Seller — реквизиты продавца из настроек сервиса (в модели их нет).
type Seller struct {
	Name    string
	Details []string // ИНН, адрес, банк — строками, как печатаются
}

// Row — строка таблицы документа: название и сумма.
type Row struct{ Name, Amount string }

// Document — содержимое счёта для клиента; PDF только раскладывает его по странице.
type Document struct {
	Title   string
	Seller  Seller
	Lines   []Row // строки счёта
	Totals  []Row // скидка, перенесённые пени, к оплате, уже оплачено
	DueDate string
}

// Compose собирает документ из счёта. Суммы — те же вычисляемые поля, что в модели (Subtotal, Discount, Total).
func Compose(x *domain.Invoice, s Seller) Document {
	d := Document{Title: "Счёт № " + x.ID, Seller: s}
	for _, l := range x.Lines {
		d.Lines = append(d.Lines, Row{l.Product, Money(l.Amount)})
	}
	if x.Discount() > 0 {
		name := "Скидка"
		if x.DiscountKind == domain.DiscountKindPercent {
			name = fmt.Sprintf("Скидка %d%%", x.DiscountValue)
		}
		d.Totals = append(d.Totals, Row{name, "−" + Money(x.Discount())})
	}
	if x.PenaltyCarried > 0 {
		d.Totals = append(d.Totals, Row{"Пени по заменённому счёту", Money(x.PenaltyCarried)})
	}
	d.Totals = append(d.Totals, Row{"К оплате", Money(x.Total())})
	if x.PaidAmount > 0 {
		d.Totals = append(d.Totals, Row{"Уже оплачено", Money(x.PaidAmount)}, Row{"Осталось оплатить", Money(x.Remaining())})
	}
	if x.DueDate != nil {
		d.DueDate = dateRU(*x.DueDate)
	}
	return d
}

// Money — копейки в рубли: 100500 -> «1 005,00 ₽».
func Money(k int64) string {
	sign := ""
	if k < 0 {
		sign, k = "−", -k
	}
	r := fmt.Sprint(k / 100)
	var b strings.Builder
	for i, c := range r {
		if i > 0 && (len(r)-i)%3 == 0 {
			b.WriteRune(' ')
		}
		b.WriteRune(c)
	}
	return fmt.Sprintf("%s%s,%02d ₽", sign, b.String(), k%100)
}

// 2026-12-01 -> 01.12.2026
func dateRU(iso string) string {
	if len(iso) != 10 {
		return iso
	}
	return iso[8:10] + "." + iso[5:7] + "." + iso[0:4]
}
