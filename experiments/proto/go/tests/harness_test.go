package tests

// Помощники для сгенерированных тестов. Пишутся руками один раз, от модели не зависят.

import (
	"context"
	"encoding/json"
	"errors"
	"reflect"
	"slices"
	"testing"

	"specdev/billing/domain"
	"specdev/billing/impl"
	"specdev/billing/specrt"
)

type harness struct {
	t   *testing.T
	ctx context.Context
	st  *domain.MemStore
	pub *specrt.Recorder
	svc *domain.Service
}

func newHarness(t *testing.T) *harness {
	st, pub := domain.NewMemStore(), &specrt.Recorder{}
	return &harness{t: t, ctx: context.Background(), st: st, pub: pub,
		svc: domain.NewService(st, pub, specrt.DerivedIDs{}, impl.Effects())}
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

func (h *harness) isErr(err, want error) {
	h.t.Helper()
	if !errors.Is(err, want) {
		h.t.Fatalf("ожидалась ошибка %v, получено: %v", want, err)
	}
	if len(h.pub.Events) != 0 {
		h.t.Fatalf("при ошибке не должно быть событий, получено: %v", h.pub.Events)
	}
}

// expect сравнивает только поля, перечисленные в want.
func (h *harness) expect(got any, want string) {
	h.t.Helper()
	if reflect.ValueOf(got).IsNil() {
		h.t.Fatalf("агрегат не найден, ожидалось %s", want)
	}
	var g, w map[string]any
	b, _ := json.Marshal(got)
	_ = json.Unmarshal(b, &g)
	_ = json.Unmarshal([]byte(want), &w)
	for k, v := range w {
		if !reflect.DeepEqual(g[k], v) {
			h.t.Errorf("%s = %v, ожидалось %v", k, g[k], v)
		}
	}
}

// events сравнивает имена опубликованных событий без учёта порядка.
func (h *harness) events(want ...string) {
	h.t.Helper()
	var got []string
	for _, e := range h.pub.Events {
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
	for _, e := range h.pub.Events {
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
