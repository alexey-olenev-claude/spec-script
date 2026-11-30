package specrt

import (
	"errors"
	"strconv"
	"time"
)

// ErrNoWorkCalendar — нет производственного календаря на нужный год (@workCalendar): команда отказывает,
// а не считает выходными только субботу и воскресенье. HTTP 422.
var ErrNoWorkCalendar = &DomainError{Code: "NoWorkCalendar"}

// CalendarYear — производственный календарь года: нерабочие дни (праздники, переносы) и рабочие субботы и воскресенья.
// Остальные дни: понедельник–пятница — рабочие, суббота и воскресенье — нет.
type CalendarYear struct {
	Holidays []string // ГГГГ-ММ-ДД
	Workdays []string // ГГГГ-ММ-ДД
}

// WorkCalendar — рабочие дни по производственному календарю (addWorkDays, workDaysBetween в CEL).
// Год читается при первом обращении (в транзакции команды или представления); года нет — паника calendarMissing,
// её превращает в ErrNoWorkCalendar RecoverCalendar в начале команды.
type WorkCalendar struct {
	load  func(year int) (*CalendarYear, error)
	years map[int]calYear
}

const dateLayout = "2006-01-02"

type calYear struct{ off, on map[string]bool }

type calendarMissing struct{ err error }

// NewWorkCalendar — календарь, который читает год функцией load (NotFound — года нет).
func NewWorkCalendar(load func(year int) (*CalendarYear, error)) *WorkCalendar {
	return &WorkCalendar{load: load, years: map[int]calYear{}}
}

// RecoverCalendar — в defer команды или представления: нет года — ErrNoWorkCalendar, ошибка чтения — она же.
func RecoverCalendar(err *error) {
	if r := recover(); r != nil {
		m, ok := r.(calendarMissing)
		if !ok {
			panic(r)
		}
		*err = m.err
	}
}

func (c *WorkCalendar) year(y int) calYear {
	if cy, ok := c.years[y]; ok {
		return cy
	}
	x, err := c.load(y)
	if errors.Is(err, ErrNotFound) {
		panic(calendarMissing{ErrNoWorkCalendar})
	}
	if err != nil {
		panic(calendarMissing{err})
	}
	cy := calYear{off: map[string]bool{}, on: map[string]bool{}}
	for _, d := range x.Holidays {
		cy.off[d] = true
	}
	for _, d := range x.Workdays {
		cy.on[d] = true
	}
	c.years[y] = cy
	return cy
}

// IsWorkDay — рабочий ли день по календарю его года.
func (c *WorkCalendar) IsWorkDay(t time.Time) bool {
	cy := c.year(t.Year())
	d := t.Format(dateLayout)
	if cy.on[d] {
		return true
	}
	if cy.off[d] {
		return false
	}
	return t.Weekday() != time.Saturday && t.Weekday() != time.Sunday
}

// AddWorkDays — дата через n рабочих дней (n < 0 — раньше; 0 — та же дата). Неверная дата — как есть.
func (c *WorkCalendar) AddWorkDays(date string, n int64) string {
	t, err := time.Parse(dateLayout, date)
	if err != nil {
		return date
	}
	step := 1
	if n < 0 {
		step, n = -1, -n
	}
	for n > 0 {
		t = t.AddDate(0, 0, step)
		if c.IsWorkDay(t) {
			n--
		}
	}
	return t.Format(dateLayout)
}

// WorkDaysBetween — число рабочих дней после a до b включительно (b раньше a — со знаком минус).
func (c *WorkCalendar) WorkDaysBetween(a, b string) int64 {
	ta, err1 := time.Parse(dateLayout, a)
	tb, err2 := time.Parse(dateLayout, b)
	if err1 != nil || err2 != nil {
		return 0
	}
	sign := int64(1)
	if tb.Before(ta) {
		ta, tb, sign = tb, ta, -1
	}
	var n int64
	for t := ta.AddDate(0, 0, 1); !t.After(tb); t = t.AddDate(0, 0, 1) {
		if c.IsWorkDay(t) {
			n++
		}
	}
	return sign * n
}

// CalendarID — id агрегата календаря года (@workCalendar): год строкой.
func CalendarID(year int) string { return strconv.Itoa(year) }
