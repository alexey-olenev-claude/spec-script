package specrt

import (
	"encoding/json"
	"math/big"
)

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

// AvgRound — среднее целых × 10^shift с округлением до ближайшего, половина — от нуля (как round() в Postgres).
// Пусто — 0 (группа без значений сюда не попадает).
func AvgRound(vs []int64, shift int) int64 {
	if len(vs) == 0 {
		return 0
	}
	sum := new(big.Int)
	for _, v := range vs {
		sum.Add(sum, big.NewInt(v))
	}
	sum.Mul(sum, new(big.Int).Exp(big.NewInt(10), big.NewInt(int64(shift)), nil))
	n := big.NewInt(int64(len(vs)))
	neg := sum.Sign() < 0
	sum.Abs(sum)
	// (2·|s| + n) / (2n) — округление половины вверх по модулю
	q := new(big.Int).Div(new(big.Int).Add(new(big.Int).Mul(sum, big.NewInt(2)), n), new(big.Int).Mul(n, big.NewInt(2)))
	if neg {
		q.Neg(q)
	}
	return q.Int64()
}
