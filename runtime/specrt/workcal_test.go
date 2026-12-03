package specrt

import (
	"errors"
	"testing"
)

func cal2026() *WorkCalendar {
	return NewWorkCalendar(func(y int) (*CalendarYear, error) {
		if y != 2026 {
			return nil, ErrNotFound
		}
		// 2026-01-01…08 — праздники, 2026-01-10 (суббота) — рабочая
		return &CalendarYear{Holidays: []string{"2026-01-01", "2026-01-02", "2026-01-05", "2026-01-06", "2026-01-07", "2026-01-08"}, Workdays: []string{"2026-01-10"}}, nil
	})
}

func TestWorkDays(t *testing.T) {
	c := cal2026()
	cases := []struct {
		d    string
		n    int64
		want string
	}{
		{"2025-12-31", 0, "2025-12-31"},
		{"2026-01-08", 1, "2026-01-09"},   // пятница
		{"2026-01-09", 1, "2026-01-10"},   // рабочая суббота
		{"2026-01-10", 1, "2026-01-12"},   // воскресенье пропущено
		{"2026-01-12", -1, "2026-01-10"},  // назад
		{"2026-01-09", -1, "2025-12-31"}, // 31.12 — в 2025: календаря на этот год нет
	}
	for _, tc := range cases[:5] {
		if got := c.AddWorkDays(tc.d, tc.n); got != tc.want {
			t.Errorf("AddWorkDays(%s, %d) = %s, ожидалось %s", tc.d, tc.n, got, tc.want)
		}
	}
	if got := c.WorkDaysBetween("2026-01-09", "2026-01-12"); got != 2 {
		t.Errorf("WorkDaysBetween = %d, ожидалось 2", got)
	}
	if got := c.WorkDaysBetween("2026-01-12", "2026-01-09"); got != -2 {
		t.Errorf("WorkDaysBetween назад = %d, ожидалось -2", got)
	}
	var err error
	func() {
		defer RecoverCalendar(&err)
		c.AddWorkDays(cases[5].d, cases[5].n)
	}()
	if !errors.Is(err, ErrNoWorkCalendar) {
		t.Errorf("нет календаря 2025: %v, ожидалось ErrNoWorkCalendar", err)
	}
}
