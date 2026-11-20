package mail

import (
	"bytes"
	"context"
	"encoding/base64"
	"fmt"
	"mime"
	"net/smtp"
	"strings"
)

// Message — письмо с вложениями.
type Message struct {
	To, Subject, Body string
	Attachments       []Attachment
}

type Attachment struct {
	Name, ContentType string
	Data              []byte
}

// Mailer — почтовый сервис. Ошибка — письмо не принято (Sender повторит).
type Mailer interface {
	Send(ctx context.Context, m Message) error
}

// SMTP — отправка через SMTP-сервер (net/smtp: STARTTLS, если сервер поддерживает).
type SMTP struct {
	Addr string    // host:port
	From string    // адрес отправителя
	Auth smtp.Auth // nil — без авторизации
}

func (s SMTP) Send(_ context.Context, m Message) error {
	return smtp.SendMail(s.Addr, s.Auth, s.From, []string{m.To}, MIME(s.From, m, "spec-billing-boundary"))
}

// MIME — письмо multipart/mixed: текст и вложения (base64). boundary фиксирован снаружи — для тестов.
func MIME(from string, m Message, boundary string) []byte {
	var b bytes.Buffer
	h := func(k, v string) { fmt.Fprintf(&b, "%s: %s\r\n", k, v) }
	h("From", from)
	h("To", m.To)
	h("Subject", mime.QEncoding.Encode("utf-8", m.Subject))
	h("MIME-Version", "1.0")
	h("Content-Type", `multipart/mixed; boundary="`+boundary+`"`)
	b.WriteString("\r\n")
	fmt.Fprintf(&b, "--%s\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n%s\r\n", boundary, wrap(base64.StdEncoding.EncodeToString([]byte(m.Body))))
	for _, a := range m.Attachments {
		fmt.Fprintf(&b, "--%s\r\nContent-Type: %s\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename=%q\r\n\r\n%s\r\n",
			boundary, a.ContentType, a.Name, wrap(base64.StdEncoding.EncodeToString(a.Data)))
	}
	fmt.Fprintf(&b, "--%s--\r\n", boundary)
	return b.Bytes()
}

// строки base64 — не длиннее 76 символов (RFC 2045)
func wrap(s string) string {
	var parts []string
	for len(s) > 76 {
		parts, s = append(parts, s[:76]), s[76:]
	}
	return strings.Join(append(parts, s), "\r\n")
}
