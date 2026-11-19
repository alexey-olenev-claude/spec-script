package specrt

// HTTP: разбор запроса, участник, ошибки -> коды ответа. От модели не зависит.

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"
)

// InputError — тело запроса не соответствует DTO: не JSON, лишнее поле, нет обязательного, неверный формат.
type InputError struct{ Field, Detail string }

func (e *InputError) Error() string {
	if e.Field == "" {
		return e.Detail
	}
	return e.Field + ": " + e.Detail
}

// Required — обязательное поле DTO (nil = поля нет в запросе или оно null).
func Required[T any](field string, p *T) (T, error) {
	if p == nil {
		var zero T
		return zero, &InputError{Field: field, Detail: "обязательное поле"}
	}
	return *p, nil
}

// Date — дата в формате ГГГГ-ММ-ДД.
func Date(field, s string) error {
	if _, err := time.Parse(time.DateOnly, s); err != nil {
		return &InputError{Field: field, Detail: "ожидается дата ГГГГ-ММ-ДД"}
	}
	return nil
}

// DecodeJSON читает тело в dst; пустое тело — пустой объект, неизвестные поля — ошибка.
func DecodeJSON(r *http.Request, dst any) error {
	d := json.NewDecoder(io.LimitReader(r.Body, 1<<20))
	d.DisallowUnknownFields()
	if err := d.Decode(dst); err != nil && !errors.Is(err, io.EOF) {
		return &InputError{Detail: err.Error()}
	}
	if d.More() {
		return &InputError{Detail: "после JSON-объекта есть лишние данные"}
	}
	return nil
}

// ErrUnauthenticated — в запросе нет участника или он неизвестен.
var ErrUnauthenticated = &DomainError{Code: "Unauthenticated"}

// ActorHeader — заголовок с участником. Прототип доверяет клиенту; в продакшене его ставит шлюз после аутентификации.
const ActorHeader = "X-Actor"

// Actor — участник из заголовка; допустимы только внешние (System через HTTP не принимается).
func Actor[A ~string](r *http.Request, external ...A) (A, error) {
	h := A(r.Header.Get(ActorHeader))
	if OneOf(h, external...) {
		return h, nil
	}
	return "", ErrUnauthenticated
}

// Status — код ответа для ошибки.
//
//	400 InvalidInput      — запрос не соответствует DTO или типу параметра
//	401 Unauthenticated   — нет участника
//	403 ActorNotAllowed   — участнику команда не разрешена
//	404 NotFound
//	409 Conflict          — агрегат изменён одновременно другим запросом
//	422 <ошибка модели>   — бизнес-правило отказало (@error)
//	500                   — ячейка не решена, нет ветки, нарушен инвариант: ошибка модели или реализации
func Status(err error) (int, string) {
	var in *InputError
	if errors.As(err, &in) {
		return http.StatusBadRequest, ErrInvalidInput.Code
	}
	var de *DomainError
	if !errors.As(err, &de) {
		return http.StatusInternalServerError, "Internal"
	}
	switch de.Code { // по коду, а не указателю: ошибка могла прийти по сети
	case ErrInvalidInput.Code:
		return http.StatusBadRequest, de.Code
	case ErrUnauthenticated.Code:
		return http.StatusUnauthorized, de.Code
	case ErrActorNotAllowed.Code:
		return http.StatusForbidden, de.Code
	case ErrNotFound.Code:
		return http.StatusNotFound, de.Code
	case ErrConflict.Code:
		return http.StatusConflict, de.Code
	case ErrNotDecided.Code, ErrNoBranch.Code:
		return http.StatusInternalServerError, de.Code
	}
	return http.StatusUnprocessableEntity, de.Code
}

// ErrorBody — тело ответа с ошибкой.
type ErrorBody struct {
	Error  string `json:"error"`
	Field  string `json:"field,omitempty"`
	Detail string `json:"detail,omitempty"`
}

func WriteError(w http.ResponseWriter, err error) {
	code, name := Status(err)
	body := ErrorBody{Error: name}
	var in *InputError
	if errors.As(err, &in) {
		body.Field, body.Detail = in.Field, in.Detail
	}
	if code == http.StatusInternalServerError {
		body.Detail = fmt.Sprint(err) // прототип: внутренняя ошибка видна клиенту
	}
	WriteJSON(w, code, body)
}

func WriteJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}
