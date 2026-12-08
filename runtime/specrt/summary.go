package specrt

import "encoding/json"

// Сводки представлений (@groupBy, @totals): ключ группы и год даты.

// GroupKey — ключ группы сводки (@groupBy): значения ключей (указатель — значение или пусто) одной строкой.
func GroupKey(vals ...any) string {
	b, err := json.Marshal(vals)
	if err != nil {
		panic(err)
	}
	return string(b)
}

// YearOf — год даты домена ("2026-11-30" -> 2026): ключ сводки year(…).
func YearOf(date string) int64 {
	y := int64(0)
	for _, c := range date[:min(4, len(date))] {
		y = y*10 + int64(c-'0')
	}
	return y
}
