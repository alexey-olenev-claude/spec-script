package specrt

import "errors"

// Чтение из хранилища внутри выражения CEL (связь элемента списка: t.unit.headIds; календарь рабочих дней).
// Выражение — обычное значение Go без ошибки, поэтому сбой чтения прерывает вычисление паникой abort,
// а Recover в defer функции (команда, представление, чтение, уведомления) превращает её в ошибку этой функции.

type abort struct{ err error }

func recovered(r any, err *error) {
	a, ok := r.(abort)
	if !ok {
		panic(r)
	}
	*err = a.err
}

// Recover — в defer: прерванное вычисление выражения — ошибкой функции.
func Recover(err *error) {
	if r := recover(); r != nil {
		recovered(r, err)
	}
}

// RecoverSkipNotFound — как Recover, но нет связанного агрегата (NotFound) — не ошибка: уведомление не отменяет команду.
func RecoverSkipNotFound(err *error) {
	if r := recover(); r != nil {
		recovered(r, err)
		if errors.Is(*err, ErrNotFound) {
			*err = nil
		}
	}
}

// Must — значение или прерывание вычисления (см. Recover).
func Must[T any](v T, err error) T {
	if err != nil {
		panic(abort{err})
	}
	return v
}

// Loader — связанный агрегат по id для выражений: читается один раз, сбой чтения прерывает вычисление.
func Loader[T any](get func(id string) (*T, error)) func(id string) *T {
	cached := Cached(get)
	return func(id string) *T { return Must(cached(id)) }
}

// ListLoader — связанные агрегаты (по списку id или обратная связь) для выражений; сбой чтения прерывает вычисление.
func ListLoader[K any, T any](get func(k K) ([]T, error)) func(k K) []T {
	return func(k K) []T { return Must(get(k)) }
}
