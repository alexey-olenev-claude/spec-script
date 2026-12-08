package specrt

import "testing"

func TestAvgRound(t *testing.T) {
	for _, c := range []struct {
		vs    []int64
		shift int
		want  int64
	}{
		{[]int64{6000, 551}, 0, 3276},           // 3275,5 → 3276: половина от нуля
		{[]int64{3, 2}, 1, 25},                  // 2,5 с одним знаком
		{[]int64{-3, -2}, 0, -3},                // −2,5 → −3
		{[]int64{1, 1, 2}, 0, 1},                // 1,33 → 1
		{[]int64{1, 2, 2}, 0, 2},                // 1,67 → 2
		{[]int64{1 << 62, 1 << 62}, 0, 1 << 62}, // сумма больше int64 — без переполнения
	} {
		if got := AvgRound(c.vs, c.shift); got != c.want {
			t.Errorf("AvgRound(%v, %d) = %d, ожидалось %d", c.vs, c.shift, got, c.want)
		}
	}
}
