package mail

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"strings"
	"testing"

	"specdev/billing/domain"
	"specdev/billing/impl"
	"specdev/specscript/specrt"
)

var seller = Seller{Name: "ООО «Ромашка»", Details: []string{"ИНН 7700000000"}}

func TestMoney(t *testing.T) {
	for k, want := range map[int64]string{0: "0,00 ₽", 5: "0,05 ₽", 100500: "1 005,00 ₽", 123456789: "1 234 567,89 ₽", -20000: "−200,00 ₽"} {
		if got := Money(k); got != want {
			t.Errorf("Money(%d) = %q, ждали %q", k, got, want)
		}
	}
}

func TestCompose(t *testing.T) {
	x := domain.SampleInvoice(domain.InvoiceStatusPartiallyPaid)
	x.Lines = []domain.InvoiceLine{{Product: "Консультация", Amount: 100000}, {Product: "Доработка", Amount: 50000}}
	x.DiscountKind, x.DiscountValue, x.PenaltyCarried, x.PaidAmount = domain.DiscountKindPercent, 10, 500, 40000
	d := Compose(x, seller)
	got := []string{}
	for _, r := range append(d.Lines, d.Totals...) {
		got = append(got, r.Name+": "+r.Amount)
	}
	want := []string{
		"Консультация: 1 000,00 ₽", "Доработка: 500,00 ₽",
		"Скидка 10%: −150,00 ₽", "Пени по заменённому счёту: 5,00 ₽",
		"К оплате: 1 355,00 ₽", "Уже оплачено: 400,00 ₽", "Осталось оплатить: 955,00 ₽",
	}
	if strings.Join(got, "\n") != strings.Join(want, "\n") || d.DueDate != "01.12.2026" || d.Title != "Счёт № inv-1" {
		t.Fatalf("документ:\n%s\nсрок %s", strings.Join(got, "\n"), d.DueDate)
	}
}

func TestPDFDeterministic(t *testing.T) {
	d := Compose(domain.SampleInvoice(domain.InvoiceStatusIssued), seller)
	a, err := PDF(d)
	if err != nil {
		t.Fatal(err)
	}
	b, _ := PDF(d)
	if !bytes.HasPrefix(a, []byte("%PDF-")) || !bytes.Equal(a, b) {
		t.Fatal("PDF: не PDF или разный результат для одного счёта")
	}
}

func TestMIME(t *testing.T) {
	m := MIME("billing@example.com", Message{To: "client@example.com", Subject: "Счёт № inv-1", Body: "текст",
		Attachments: []Attachment{{Name: "invoice-inv-1.pdf", ContentType: "application/pdf", Data: []byte("%PDF-1.3")}}}, "B")
	for _, s := range []string{"To: client@example.com\r\n", "Subject: =?utf-8?q?", `multipart/mixed; boundary="B"`,
		"Content-Disposition: attachment; filename=\"invoice-inv-1.pdf\"", "JVBERi0xLjM=", "--B--\r\n"} {
		if !bytes.Contains(m, []byte(s)) {
			t.Errorf("в письме нет %q:\n%s", s, m)
		}
	}
}

// ---------- Sender: счёт в памяти, почта — подделка ----------

type fakeMail struct {
	sent  []Message
	fails int // столько первых попыток завершатся ошибкой
}

func (f *fakeMail) Send(_ context.Context, m Message) error {
	if f.fails > 0 {
		f.fails--
		return errors.New("550 mailbox unavailable")
	}
	f.sent = append(f.sent, m)
	return nil
}

func setup(t *testing.T, mailStatus domain.MailStatus) (*domain.MemStore, *Sender, *fakeMail, specrt.Envelope) {
	st := domain.NewMemStore()
	x := domain.SampleInvoice(domain.InvoiceStatusIssued)
	x.MailStatus = mailStatus
	st.PutInvoice(x)
	fm := &fakeMail{}
	s := &Sender{Svc: domain.NewService(st, specrt.DerivedIDs{}, impl.Effects()), Mail: fm, Seller: seller, Attempts: 3, Backoff: 1}
	data, _ := json.Marshal(domain.InvoiceMailRequested{InvoiceID: x.ID, Email: *x.Email})
	return st, s, fm, specrt.Envelope{ID: "1", Type: "InvoiceMailRequested", Aggregate: "Invoice", AggregateID: x.ID, Data: data}
}

func TestSenderSends(t *testing.T) {
	st, s, fm, e := setup(t, domain.MailStatusSending)
	if err := s.Handle(context.Background(), e); err != nil {
		t.Fatal(err)
	}
	if len(fm.sent) != 1 || fm.sent[0].To != "client@example.com" || !bytes.HasPrefix(fm.sent[0].Attachments[0].Data, []byte("%PDF-")) {
		t.Fatalf("письмо: %+v", fm.sent)
	}
	if !strings.Contains(fm.sent[0].Body, "на сумму 10,00 ₽. Оплатить до 01.12.2026.") {
		t.Fatalf("текст: %s", fm.sent[0].Body)
	}
	if x := st.Invoice("inv-1"); x.MailStatus != domain.MailStatusSent {
		t.Fatalf("состояние отправки: %s", x.MailStatus)
	}
	if ev := st.Events(); len(ev) != 1 || ev[0].Name != "InvoiceMailSent" {
		t.Fatalf("события: %+v", ev)
	}
}

func TestSenderRetriesThenSends(t *testing.T) {
	st, s, fm, e := setup(t, domain.MailStatusSending)
	fm.fails = 2
	if err := s.Handle(context.Background(), e); err != nil {
		t.Fatal(err)
	}
	if len(fm.sent) != 1 || st.Invoice("inv-1").MailStatus != domain.MailStatusSent {
		t.Fatal("после двух неудач третья попытка должна пройти")
	}
}

func TestSenderGivesUp(t *testing.T) {
	st, s, fm, e := setup(t, domain.MailStatusSending)
	fm.fails = 3
	if err := s.Handle(context.Background(), e); err != nil {
		t.Fatal(err)
	}
	x := st.Invoice("inv-1")
	if len(fm.sent) != 0 || x.MailStatus != domain.MailStatusFailed || x.MailError == nil || *x.MailError != "550 mailbox unavailable" {
		t.Fatalf("после всех попыток: %s %v", x.MailStatus, x.MailError)
	}
}

func TestSenderSkipsDuplicate(t *testing.T) {
	_, s, fm, e := setup(t, domain.MailStatusSent)
	if err := s.Handle(context.Background(), e); err != nil || len(fm.sent) != 0 {
		t.Fatalf("повтор события не должен отправлять письмо: %v %d", err, len(fm.sent))
	}
}

func TestSenderSkipsUnknownInvoice(t *testing.T) {
	_, s, fm, e := setup(t, domain.MailStatusSending)
	e.Data = json.RawMessage(`{"invoiceId":"nope","email":"x@example.com"}`)
	if err := s.Handle(context.Background(), e); err != nil || len(fm.sent) != 0 {
		t.Fatalf("событие по несуществующему счёту: %v %d", err, len(fm.sent))
	}
}
