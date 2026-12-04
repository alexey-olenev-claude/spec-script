package specrt

// Strings — список строк или значений enum для колонки-массива (text[], storage.tables.<А>.arrays).
// Всегда не nil: колонка NOT NULL, пустой список — '{}'.
func Strings[T ~string](xs []T) []string {
	out := make([]string, len(xs))
	for i, x := range xs {
		out[i] = string(x)
	}
	return out
}

// FromStrings — колонка-массив в список домена; пустой — пустой список, а не nil (как после чтения таблицы списка).
func FromStrings[T ~string](xs []string) []T {
	out := make([]T, len(xs))
	for i, x := range xs {
		out[i] = T(x)
	}
	return out
}
