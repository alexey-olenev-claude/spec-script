// Уведомления: чтение от новых к старым (before) — один запрос на страницу при любой длине истории.
// Файл написан руками (не zz_): проверка хранилища и API в памяти и на Postgres.
package tests

import (
	"encoding/json"
	"net/http"
	"testing"

	"specdev/lab/api"
	"specdev/lab/domain"
	"specdev/specscript/specrt"
)

func TestNotificationsBefore(t *testing.T) {
	h := newHarness(t)
	if h.api == nil {
		h.api = api.New(h.svc) // и без SPEC_VIA=http проверяем параметры GET /notifications
	}
	me := domain.Actor{Role: domain.RoleClerk, ID: "reader-1"}
	stranger := domain.Actor{Role: domain.RoleClerk, ID: "reader-2"}
	// 600 уведомлений — больше страницы (500): новейшие не должны теряться за лимитом
	h.ok(h.st.Do(h.ctx, func(st domain.Store) error {
		for i := 0; i < 600; i++ {
			if err := st.Notifications().Add(h.ctx, specrt.Notes("Seed", []string{me.ID}, "n", "", "")); err != nil {
				return err
			}
		}
		return nil
	}))

	// по возрастанию — как раньше: старейшие 500
	asc, err := h.svc.Notifications(h.ctx, me, 0, 500)
	h.ok(err)
	if len(asc) != 500 || asc[0].Seq != 1 || asc[len(asc)-1].Seq != 500 {
		t.Fatalf("по возрастанию: %d, seq %d..%d, ожидалось 500, 1..500", len(asc), firstSeq(asc), lastSeq(asc))
	}

	// от новых к старым: новейшие 500 одним запросом, следующие — курсором
	desc, err := h.svc.NotificationsBefore(h.ctx, me, 0, 500)
	h.ok(err)
	if len(desc) != 500 || desc[0].Seq != 600 || desc[len(desc)-1].Seq != 101 {
		t.Fatalf("от новых: %d, seq %d..%d, ожидалось 500, 600..101", len(desc), firstSeq(desc), lastSeq(desc))
	}
	for i := 1; i < len(desc); i++ {
		if desc[i].Seq >= desc[i-1].Seq {
			t.Fatalf("порядок от новых нарушен: %d после %d", desc[i].Seq, desc[i-1].Seq)
		}
	}
	rest, err := h.svc.NotificationsBefore(h.ctx, me, desc[len(desc)-1].Seq, 500)
	h.ok(err)
	if len(rest) != 100 || rest[0].Seq != 100 || rest[len(rest)-1].Seq != 1 {
		t.Fatalf("остаток: %d, seq %d..%d, ожидалось 100, 100..1", len(rest), firstSeq(rest), lastSeq(rest))
	}

	// только свои
	other, err := h.svc.NotificationsBefore(h.ctx, stranger, 0, 500)
	h.ok(err)
	if len(other) != 0 {
		t.Fatalf("чужому видно %d уведомлений", len(other))
	}
	if _, err := h.svc.NotificationsBefore(h.ctx, domain.Actor{Role: domain.RoleClerk}, 0, 10); err == nil {
		t.Fatal("участник без идентификатора прочитал уведомления")
	}

	// снятое приходит и в обратном порядке — с признаком и новым курсором
	h.ok(h.st.Do(h.ctx, func(st domain.Store) error {
		return st.Notifications().Add(h.ctx, specrt.Notes("Seed", []string{me.ID}, "n", "", "gone"))
	}))
	h.ok(h.st.Do(h.ctx, func(st domain.Store) error { return st.Notifications().Withdraw(h.ctx, []string{"gone"}) }))
	top, err := h.svc.NotificationsBefore(h.ctx, me, 0, 1)
	h.ok(err)
	if len(top) != 1 || !top[0].Withdrawn || top[0].Key != "gone" || top[0].Seq != 602 {
		t.Fatalf("снятое в начале: %+v", top)
	}

	// API: порядок выбирается курсором; оба сразу — 400
	rec := h.http(me, http.MethodGet, "/notifications?before=0&limit=5", "")
	if rec.Code != http.StatusOK {
		t.Fatalf("GET ?before=0&limit=5: %d %s", rec.Code, rec.Body)
	}
	var page struct {
		Items  []struct{ Seq int64 } `json:"items"`
		Cursor int64                 `json:"cursor"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &page); err != nil {
		t.Fatalf("ответ не JSON: %v", err)
	}
	if len(page.Items) != 5 || page.Items[0].Seq != 602 || page.Cursor != page.Items[len(page.Items)-1].Seq {
		t.Fatalf("GET новые: %+v, cursor %d", page.Items, page.Cursor)
	}
	if rec := h.http(me, http.MethodGet, "/notifications?after=1&before=2", ""); rec.Code != http.StatusBadRequest {
		t.Fatalf("GET after и before вместе: %d, ожидался 400", rec.Code)
	}
}

func firstSeq(xs []specrt.Notification) int64 {
	if len(xs) == 0 {
		return 0
	}
	return xs[0].Seq
}

func lastSeq(xs []specrt.Notification) int64 {
	if len(xs) == 0 {
		return 0
	}
	return xs[len(xs)-1].Seq
}
