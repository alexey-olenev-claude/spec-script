package tests

// Помощники для сгенерированных тестов. Пишутся руками один раз, от модели не зависят.

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"reflect"
	"slices"
	"strings"
	"testing"

	"specdev/billing/domain"
	"specdev/billing/impl"
	"specdev/billing/specrt"
)

type harness struct {
	t    *testing.T
	ctx  context.Context
	st   store // в памяти или Postgres — см. zz_store_test.go
	svc  *domain.Service
	api  http.Handler               // не nil — команды идут через HTTP (SPEC_VIA=http)
	last *httptest.ResponseRecorder // последний ответ на команду
}

func newHarness(t *testing.T) *harness {
	st := newStore(t)
	svc := domain.NewService(st, specrt.DerivedIDs{}, impl.Effects())
	return &harness{t: t, ctx: context.Background(), st: st, svc: svc, api: newAPI(svc)}
}

// call выполняет команду через HTTP (если включено) или напрямую.
// По HTTP ошибка восстанавливается из ответа по коду; код ответа должен соответствовать ошибке.
func (h *harness) call(actor domain.Actor, path, body string, direct func() error) error {
	h.t.Helper()
	if h.api == nil {
		return direct()
	}
	rec := h.http(actor, http.MethodPost, path, body)
	h.last = rec
	if rec.Code == http.StatusOK || rec.Code == http.StatusCreated {
		return nil
	}
	var b specrt.ErrorBody
	if err := json.Unmarshal(rec.Body.Bytes(), &b); err != nil || b.Error == "" {
		h.t.Fatalf("POST %s: %d, тело не ошибка: %s", path, rec.Code, rec.Body)
	}
	err := &specrt.DomainError{Code: b.Error}
	if want, _ := specrt.Status(err); want != rec.Code {
		h.t.Fatalf("POST %s: ошибка %s пришла с кодом %d, ожидался %d", path, b.Error, rec.Code, want)
	}
	return err
}

func (h *harness) http(actor domain.Actor, method, path, body string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set(specrt.ActorHeader, string(actor))
	rec := httptest.NewRecorder()
	h.api.ServeHTTP(rec, req)
	return rec
}

// createdAt — команда по HTTP ответила 201 с Location созданного агрегата (только в режиме HTTP).
func (h *harness) createdAt(location string) {
	h.t.Helper()
	if h.api == nil || h.last == nil {
		return
	}
	if h.last.Code != http.StatusCreated || h.last.Header().Get("Location") != location {
		h.t.Fatalf("ожидалось 201 Location %s, получено %d Location %q", location, h.last.Code, h.last.Header().Get("Location"))
	}
}

// view сравнивает поля из want с ответом GET (только в режиме HTTP).
func (h *harness) view(path, want string) {
	h.t.Helper()
	if h.api == nil {
		return
	}
	rec := h.http(domain.ActorAccountant, http.MethodGet, path, "")
	if rec.Code != http.StatusOK {
		h.t.Fatalf("GET %s: %d %s", path, rec.Code, rec.Body)
	}
	var g map[string]any
	_ = json.Unmarshal(rec.Body.Bytes(), &g)
	h.fields("GET "+path, g, want)
}

// patch накладывает JSON поверх структуры (null обнуляет поле).
func (h *harness) patch(x any, s string) {
	h.t.Helper()
	if err := json.Unmarshal([]byte(s), x); err != nil {
		h.t.Fatalf("patch %s: %v", s, err)
	}
}

func (h *harness) ok(err error) {
	h.t.Helper()
	if err != nil {
		h.t.Fatalf("ожидался успех, получена ошибка: %v", err)
	}
}

// isErr сравнивает ошибки модели по коду: по HTTP приходит код, а не тот же указатель.
func (h *harness) isErr(err, want error) {
	h.t.Helper()
	var got, w *specrt.DomainError
	if !errors.As(err, &got) || !errors.As(want, &w) || got.Code != w.Code {
		h.t.Fatalf("ожидалась ошибка %v, получено: %v", want, err)
	}
	if evs := h.st.Events(); len(evs) != 0 {
		h.t.Fatalf("при ошибке не должно быть событий, получено: %v", evs)
	}
}

// expect сравнивает только поля, перечисленные в want.
func (h *harness) expect(got any, want string) {
	h.t.Helper()
	if reflect.ValueOf(got).IsNil() {
		h.t.Fatalf("агрегат не найден, ожидалось %s", want)
	}
	var g map[string]any
	b, _ := json.Marshal(got)
	_ = json.Unmarshal(b, &g)
	h.fields("", g, want)
}

func (h *harness) fields(where string, g map[string]any, want string) {
	h.t.Helper()
	var w map[string]any
	_ = json.Unmarshal([]byte(want), &w)
	for k, v := range w {
		if !reflect.DeepEqual(g[k], v) {
			h.t.Errorf("%s%s = %v, ожидалось %v", where+" ", k, g[k], v)
		}
	}
}

// events сравнивает имена опубликованных событий без учёта порядка.
func (h *harness) events(want ...string) {
	h.t.Helper()
	var got []string
	for _, e := range h.st.Events() {
		got = append(got, e.Name)
	}
	slices.Sort(got)
	slices.Sort(want)
	if !slices.Equal(got, want) {
		h.t.Errorf("события %v, ожидалось %v", got, want)
	}
}

// event сравнивает поля события из want с данными опубликованного события с этим именем.
func (h *harness) event(name, want string) {
	h.t.Helper()
	for _, e := range h.st.Events() {
		if e.Name != name {
			continue
		}
		var g, w map[string]any
		b, _ := json.Marshal(e.Data)
		_ = json.Unmarshal(b, &g)
		_ = json.Unmarshal([]byte(want), &w)
		for k, v := range w {
			if gv, ok := g[k]; !ok {
				h.t.Errorf("%s: нет поля %s", name, k)
			} else if !reflect.DeepEqual(gv, v) {
				h.t.Errorf("%s.%s = %v, ожидалось %v", name, k, gv, v)
			}
		}
		return
	}
	h.t.Errorf("нет события %s", name)
}
