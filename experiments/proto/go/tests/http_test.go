package tests

// Границы HTTP, которых нет в бизнес-сценариях: участник, формат тела, коды ответов.
// Пишется руками один раз; от конкретных команд зависит только примерами.

import (
	"encoding/json"
	"net/http"
	"testing"

	"specdev/billing/api"
	"specdev/billing/domain"
	"specdev/billing/specrt"
)

func httpHarness(t *testing.T) *harness {
	h := newHarness(t)
	h.api = api.New(h.svc)
	x := domain.SampleInvoice(domain.InvoiceStatusDraft)
	h.patch(x, `{"discountKind":"Percent","discountValue":10}`)
	h.st.PutInvoice(x)
	return h
}

func TestHTTP_Boundaries(t *testing.T) {
	const addLine = "/invoices/inv-1/add-line"
	cases := []struct {
		name, actor, method, path, body string
		code                            int
		err, field                      string
	}{
		{"нет участника", "", "POST", addLine, `{"product":"x","amount":1}`, 401, "Unauthenticated", ""},
		{"System снаружи нельзя", "System", "POST", addLine, `{"product":"x","amount":1}`, 401, "Unauthenticated", ""},
		{"не JSON", "Accountant", "POST", addLine, `{`, 400, "InvalidInput", ""},
		{"лишнее поле", "Accountant", "POST", addLine, `{"product":"x","amount":1,"price":1}`, 400, "InvalidInput", ""},
		{"нет обязательного", "Accountant", "POST", addLine, `{"product":"x"}`, 400, "InvalidInput", "amount"},
		{"null = нет поля", "Accountant", "POST", addLine, `{"product":"x","amount":null}`, 400, "InvalidInput", "amount"},
		{"неверный тип", "Accountant", "POST", addLine, `{"product":"x","amount":"1"}`, 400, "InvalidInput", ""},
		{"неверная дата", "Accountant", "POST", "/invoices/inv-1/issue", `{"dueDate":"01.12.2026"}`, 400, "InvalidInput", "dueDate"},
		{"enum вне списка", "Accountant", "POST", "/invoices/inv-1/set-discount", `{"kind":"Gift","value":1}`, 400, "InvalidInput", ""},
		{"бизнес-правило", "Accountant", "POST", "/invoices/inv-1/set-discount", `{"kind":"Percent","value":101}`, 422, "InvalidDiscount", ""},
		{"нет счёта", "Accountant", "GET", "/invoices/nope", ``, 404, "NotFound", ""},
		{"нет маршрута для внутренней команды", "Accountant", "POST", "/invoices/inv-1/apply-payment", `{"amount":1}`, 404, "", ""},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			h := httpHarness(t)
			rec := h.http(domain.Actor(c.actor), c.method, c.path, c.body)
			if rec.Code != c.code {
				t.Fatalf("код %d, ожидался %d: %s", rec.Code, c.code, rec.Body)
			}
			if c.err == "" {
				return
			}
			var b specrt.ErrorBody
			_ = json.Unmarshal(rec.Body.Bytes(), &b)
			if b.Error != c.err || b.Field != c.field {
				t.Fatalf("ошибка %+v, ожидалась %s (поле %q)", b, c.err, c.field)
			}
		})
	}
}

func TestHTTP_ViewHasDerived(t *testing.T) {
	h := httpHarness(t)
	rec := h.http(domain.ActorAccountant, http.MethodPost, "/invoices/inv-1/add-line", `{"product":"Аудит","amount":1000}`)
	if rec.Code != http.StatusOK {
		t.Fatalf("%d %s", rec.Code, rec.Body)
	}
	// ответ команды — представление после неё: 1000 + 1000, скидка 10%
	var g map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &g)
	h.fields("POST", g, `{"subtotal":2000,"discount":200,"total":1800,"discountKind":"Percent","dueDate":null}`)
	if ls, _ := g["lines"].([]any); len(ls) != 2 {
		t.Fatalf("lines = %v", g["lines"])
	}
}
