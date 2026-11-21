package tests

// Границы HTTP, которых нет в бизнес-сценариях: участник, формат тела, коды ответов.
// Пишется руками один раз; от конкретных команд зависит только примерами.

import (
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"specdev/billing/api"
	"specdev/billing/domain"
	"specdev/specscript/specrt"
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
			rec := h.http(domain.Actor{Role: domain.Role(c.actor)}, c.method, c.path, c.body)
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

func TestHTTP_IfMatch(t *testing.T) {
	h := httpHarness(t)
	get := h.http(domain.ActorAccountant, http.MethodGet, "/invoices/inv-1", "")
	tag := get.Header().Get("ETag")
	if tag != `"0"` {
		t.Fatalf("ETag = %q", tag)
	}
	post := func(ifMatch string) int {
		req := httptest.NewRequest(http.MethodPost, "/invoices/inv-1/add-line", strings.NewReader(`{"product":"x","amount":1}`))
		req.Header.Set(specrt.ActorHeader, "Accountant")
		if ifMatch != "" {
			req.Header.Set("If-Match", ifMatch)
		}
		rec := httptest.NewRecorder()
		h.api.ServeHTTP(rec, req)
		if rec.Code == http.StatusOK && rec.Header().Get("ETag") == tag {
			t.Fatalf("после изменения ETag тот же: %s", tag)
		}
		return rec.Code
	}
	if c := post(tag); c != http.StatusOK {
		t.Fatalf("If-Match актуальный: %d", c)
	}
	if c := post(tag); c != http.StatusPreconditionFailed {
		t.Fatalf("If-Match устаревший: %d, ожидался 412", c)
	}
	if c := post("3"); c != http.StatusBadRequest {
		t.Fatalf("If-Match без кавычек: %d, ожидался 400", c)
	}
	if c := post("*"); c != http.StatusOK {
		t.Fatalf("If-Match *: %d", c)
	}
	if c := post(""); c != http.StatusOK {
		t.Fatalf("без If-Match: %d", c)
	}
	if n := len(h.st.Invoice("inv-1").Lines); n != 4 {
		t.Fatalf("строк %d, ожидалось 4: 412 и 400 ничего не меняют", n)
	}
}

func TestHTTP_CreatedLocation(t *testing.T) {
	h := httpHarness(t)
	x := domain.SampleInvoice(domain.InvoiceStatusOverdue)
	x.ID = "inv-2"
	h.st.PutInvoice(x)
	rec := h.http(domain.ActorAccountant, http.MethodPost, "/invoices/inv-2/replace", `{"dueDate":"2027-01-15"}`)
	if rec.Code != http.StatusCreated || rec.Header().Get("Location") != "/invoices/inv-2-r" {
		t.Fatalf("%d Location %q: %s", rec.Code, rec.Header().Get("Location"), rec.Body)
	}
	var g map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &g)
	h.fields("201", g, `{"id":"inv-2-r","replaces":"inv-2","dueDate":"2027-01-15"}`)
}

func TestHTTP_OpenAPI(t *testing.T) {
	h := httpHarness(t)
	rec := h.http(domain.Actor{}, http.MethodGet, "/openapi.json", "")
	var doc struct {
		OpenAPI string                    `json:"openapi"`
		Paths   map[string]map[string]any `json:"paths"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &doc); err != nil || doc.OpenAPI != "3.1.0" {
		t.Fatalf("openapi: %v %s", err, doc.OpenAPI)
	}
	// каждый путь из документа обслуживается (не 404 от маршрутизатора / 405)
	for p, ops := range doc.Paths {
		for m := range ops {
			path := strings.ReplaceAll(p, "{id}", "inv-1")
			rec := h.http(domain.ActorAccountant, strings.ToUpper(m), path, "{}")
			var b specrt.ErrorBody
			_ = json.Unmarshal(rec.Body.Bytes(), &b)
			if rec.Code == http.StatusMethodNotAllowed || (rec.Code == http.StatusNotFound && b.Error == "") {
				t.Errorf("%s %s из OpenAPI не обслуживается: %d", m, p, rec.Code)
			}
		}
	}
}

// Свой способ узнать участника: сессия с несколькими ролями; хук выбирает роль из разрешённых операции.
func TestHTTP_WithActor(t *testing.T) {
	var seen [][]domain.Role
	session := func(r *http.Request, allowed []domain.Role) (domain.Actor, error) {
		seen = append(seen, allowed)
		switch r.Header.Get("Cookie") {
		case "":
			return domain.Actor{}, specrt.ErrUnauthenticated
		case "session=db-down":
			return domain.Actor{}, errors.New("сессии недоступны") // не ошибка модели — 500
		case "session=blocked":
			return domain.Actor{}, specrt.ErrActorNotAllowed
		}
		for _, mine := range []domain.Role{"Auditor", domain.RoleAccountant} { // роли пользователя
			for _, a := range allowed {
				if a == mine {
					return domain.Actor{Role: a, ID: "u-1"}, nil
				}
			}
		}
		return domain.Actor{Role: "Auditor", ID: "u-1"}, nil
	}
	h := httpHarness(t)
	h.api = api.New(h.svc, api.WithActor(session))
	call := func(cookie string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", "/invoices/inv-1/add-line", strings.NewReader(`{"product":"x","amount":1}`))
		if cookie != "" {
			req.Header.Set("Cookie", cookie)
		}
		rec := httptest.NewRecorder()
		h.api.ServeHTTP(rec, req)
		return rec
	}
	if rec := call(""); rec.Code != http.StatusUnauthorized {
		t.Fatalf("без сессии: %d, ожидался 401: %s", rec.Code, rec.Body)
	}
	if rec := call("session=db-down"); rec.Code != http.StatusInternalServerError {
		t.Fatalf("хранилище сессий недоступно: %d, ожидался 500: %s", rec.Code, rec.Body)
	}
	if rec := call("session=blocked"); rec.Code != http.StatusForbidden {
		t.Fatalf("хук отказал: %d, ожидался 403: %s", rec.Code, rec.Body)
	}
	if rec := call("session=ok"); rec.Code != http.StatusOK {
		t.Fatalf("с сессией: %d %s", rec.Code, rec.Body)
	}
	if len(seen) != 4 || len(seen[3]) != 1 || seen[3][0] != domain.RoleAccountant {
		t.Fatalf("allowed: %v, ожидалось [Accountant] у каждого вызова", seen)
	}
}
