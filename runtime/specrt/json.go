package specrt

import "fmt"

// Поле-набор значений (json): чтение ключа в правилах модели и слияние. Как в симуляторе (src/lib.ts).

// JSONHas — ключ есть и значение не null.
func JSONHas(m map[string]any, k string) bool {
	v, ok := m[k]
	return ok && v != nil
}

// JSONString — значение ключа строкой (число, да/нет — их запись; нет ключа — пусто).
func JSONString(m map[string]any, k string) string {
	switch v := m[k].(type) {
	case nil:
		return ""
	case string:
		return v
	default:
		return fmt.Sprint(v)
	}
}

// JSONMerge — b поверх a: новые ключи добавляются, совпавшие заменяются, null удаляет ключ.
func JSONMerge(a, b map[string]any) map[string]any {
	out := make(map[string]any, len(a)+len(b))
	for k, v := range a {
		out[k] = v
	}
	for k, v := range b {
		if v == nil {
			delete(out, k)
		} else {
			out[k] = v
		}
	}
	return out
}
