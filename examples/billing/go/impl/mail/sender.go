package mail

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"time"
	"unicode"
	"unicode/utf8"

	"specdev/billing/domain"
	"specdev/specscript/specrt"
)

// Sender — обработчик события InvoiceMailRequested: PDF -> письмо -> отметка в счёте.
//
//   - Повторы: Attempts попыток с паузой Backoff (растёт вдвое); после последней — MarkMailFailed с причиной.
//   - Дубли: доставка событий «хотя бы один раз» — если счёт уже не в состоянии «отправляется»
//     (отметка уже стоит), событие пропускается и письмо не уходит повторно.
//   - Счёта нет — событие пропускается (повтор не поможет).
//   - Адрес — email счёта на момент отправки (повторная отправка могла его сменить).
type Sender struct {
	Svc      *domain.Service
	Mail     Mailer
	Seller   Seller
	Attempts int           // по умолчанию 3
	Backoff  time.Duration // пауза перед второй попыткой; по умолчанию 1 с
}

// Handle обрабатывает одно событие. Ошибка — не удалось прочитать или отметить счёт: событие стоит обработать снова.
func (s *Sender) Handle(ctx context.Context, e specrt.Envelope) error {
	if e.Type != "InvoiceMailRequested" {
		return nil
	}
	var req domain.InvoiceMailRequested
	if err := json.Unmarshal(e.Data, &req); err != nil {
		return fmt.Errorf("mail: событие %s: %w", e.ID, err)
	}
	x, err := s.Svc.GetInvoice(ctx, req.InvoiceID)
	if errors.Is(err, specrt.ErrNotFound) {
		return nil // счёта нет — повторять бесполезно, иначе одно событие остановит весь поток
	}
	if err != nil {
		return err
	}
	if x.MailStatus != domain.MailStatusSending || x.Email == nil {
		return nil // уже отмечено — повтор события
	}

	sendErr := s.send(ctx, x)
	if ctx.Err() != nil {
		return ctx.Err() // остановка сервиса — не считаем неудачей отправки
	}
	if sendErr == nil {
		_, err = s.Svc.MarkMailSent(ctx, domain.ActorSystem, x.ID, domain.MarkMailSentInput{})
	} else {
		_, err = s.Svc.MarkMailFailed(ctx, domain.ActorSystem, x.ID, domain.MarkMailFailedInput{Reason: sendErr.Error()})
	}
	if errors.Is(err, domain.ErrNotSending) {
		return nil // отметил параллельный обработчик того же события
	}
	return err
}

func (s *Sender) send(ctx context.Context, x *domain.Invoice) error {
	doc := Compose(x, s.Seller)
	pdf, err := PDF(doc)
	if err != nil {
		return fmt.Errorf("PDF: %w", err)
	}
	m := Message{
		To:          *x.Email,
		Subject:     doc.Title + " от " + s.Seller.Name,
		Body:        fmt.Sprintf("Здравствуйте!\n\nВо вложении %s на сумму %s.%s\n\n%s\n", lowerFirst(doc.Title), Money(x.Total()), dueText(doc), s.Seller.Name),
		Attachments: []Attachment{{Name: "invoice-" + x.ID + ".pdf", ContentType: "application/pdf", Data: pdf}},
	}
	attempts, pause := s.Attempts, s.Backoff
	if attempts <= 0 {
		attempts = 3
	}
	if pause <= 0 {
		pause = time.Second
	}
	for i := 1; ; i++ {
		err = s.Mail.Send(ctx, m)
		if err == nil || i == attempts {
			return err
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(pause):
			pause *= 2
		}
	}
}

func dueText(d Document) string {
	if d.DueDate == "" {
		return ""
	}
	return " Оплатить до " + d.DueDate + "."
}

func lowerFirst(s string) string {
	r, n := utf8.DecodeRuneInString(s)
	return string(unicode.ToLower(r)) + s[n:]
}
