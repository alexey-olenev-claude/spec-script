// Package specrt — рантайм для сгенерированного кода: ошибки, события, ID, функции для CEL.
// Пишется руками один раз и не зависит от конкретной модели.
package specrt

import (
	"context"
	"encoding/json"
	"fmt"
)

// ---------- ошибки ----------

// DomainError — ошибка из модели (@error). Сравнивается через errors.Is по указателю.
type DomainError struct{ Code string }

func (e *DomainError) Error() string { return e.Code }

var (
	ErrNotFound        = &DomainError{Code: "NotFound"}
	ErrActorNotAllowed = &DomainError{Code: "ActorNotAllowed"}
	ErrNotDecided      = &DomainError{Code: "NotDecided"} // ячейка состояние × команда не решена в модели
	ErrNoBranch        = &DomainError{Code: "NoBranch"}
	ErrInvalidInput    = &DomainError{Code: "InvalidInput"} // параметр команды вне типа (например, значение enum не из списка)
)

// InvariantError — после команды нарушен инвариант. Это ошибка реализации, а не пользователя.
type InvariantError struct{ Aggregate, ID string }

func (e *InvariantError) Error() string { return fmt.Sprintf("%s: нарушен инвариант %s", e.Aggregate, e.ID) }

// ---------- события ----------

type Event struct {
	Name      string
	Aggregate string // агрегат, о котором событие
	ID        string
	Data      any // структура события из модели (domain.<Имя>)
}

type Publisher interface {
	Publish(ctx context.Context, events []Event) error
}

// Recorder — Publisher, который просто запоминает события (для тестов).
type Recorder struct{ Events []Event }

func (r *Recorder) Publish(_ context.Context, events []Event) error {
	r.Events = append(r.Events, events...)
	return nil
}

// ---------- ID ----------

type IDs interface {
	// New выдаёт ID для агрегата, созданного командой над агрегатом source.
	New(aggregate, source string) string
}

// DerivedIDs — детерминированные ID: source + "-r". Удобно для тестов и сценариев.
type DerivedIDs struct{}

func (DerivedIDs) New(_, source string) string { return source + "-r" }

// ---------- функции для оттранслированного CEL ----------

func Sum(xs []int64) int64 {
	var t int64
	for _, x := range xs {
		t += x
	}
	return t
}

func Map[T, R any](xs []T, f func(T) R) []R {
	out := make([]R, 0, len(xs))
	for _, x := range xs {
		out = append(out, f(x))
	}
	return out
}

func All[T any](xs []T, f func(T) bool) bool {
	for _, x := range xs {
		if !f(x) {
			return false
		}
	}
	return true
}

func Exists[T any](xs []T, f func(T) bool) bool {
	for _, x := range xs {
		if f(x) {
			return true
		}
	}
	return false
}

// Clone — глубокая копия через JSON.
func Clone[T any](x *T) *T {
	b, _ := json.Marshal(x)
	var c T
	_ = json.Unmarshal(b, &c)
	return &c
}

// Ptr — указатель на значение (для необязательных полей).
func Ptr[T any](v T) *T { return &v }

// Deref — значение по указателю или нулевое, если его нет.
func Deref[T any](p *T) T {
	if p == nil {
		var zero T
		return zero
	}
	return *p
}

func OneOf[T comparable](x T, allowed ...T) bool {
	for _, a := range allowed {
		if x == a {
			return true
		}
	}
	return false
}
