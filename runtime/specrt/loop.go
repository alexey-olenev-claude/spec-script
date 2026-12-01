package specrt

// Фоновые циклы для impl/: от модели не зависят.
//   Loop  — очередь внешней работы: событие только будит, работа — по System-представлению (что ждёт), при старте и раз в Every.
//   Daily — раз в день по местному времени (команды-таймеры): первый проход — при старте, так наверстываются пропущенные дни.

import (
	"context"
	"log/slog"
	"sync"
	"time"
)

// Loop — фоновая обработка того, что ждёт внешней работы (запрос к языковой модели, к другому сервису).
// Долгая работа не держит доставку событий: обработчик события только будит Loop (Wake / WakeOn).
// Drain читает System-представление «что ждёт» и обрабатывает всё; при старте — тоже, так начатое до
// перезапуска доделывается. Every — страховка: событие могло прийти, пока шла обработка.
type Loop struct {
	Drain func(ctx context.Context) // обработать всё, что ждёт; ошибки по отдельным записям — внутри (запись подождёт следующего прохода)
	Every time.Duration             // по умолчанию 1 мин
	once  sync.Once
	wake  chan struct{}
}

// Wake будит цикл (не блокирует; несколько пробуждений подряд — один проход).
func (l *Loop) Wake() {
	select {
	case l.ch() <- struct{}{}:
	default:
	}
}

// WakeOn — обработчик события для domain.Subscribers: только разбудить цикл.
func WakeOn[T any](l *Loop) func(context.Context, T) error {
	return func(context.Context, T) error {
		l.Wake()
		return nil
	}
}

// Run работает, пока не отменят ctx.
func (l *Loop) Run(ctx context.Context) error {
	every := l.Every
	if every <= 0 {
		every = time.Minute
	}
	for {
		l.Drain(ctx)
		select {
		case <-ctx.Done():
			return nil
		case <-l.ch():
		case <-time.After(every):
		}
	}
}

func (l *Loop) ch() chan struct{} {
	l.once.Do(func() { l.wake = make(chan struct{}, 1) })
	return l.wake
}

// Daily вызывает Run раз в день: при старте — сразу (наверстать дни, когда процесс не работал), затем каждый
// день после At по местному времени. Проверка — каждые Every, а не один долгий таймер: сон компьютера не
// сдвигает проход. Run с ошибкой — день не отмечен, проход повторится через Every. Run должен быть идемпотентным.
type Daily struct {
	Run   func(ctx context.Context, day string) error // day — ГГГГ-ММ-ДД по Loc
	Loc   *time.Location                              // по умолчанию time.Local
	At    time.Duration                               // время суток прохода; по умолчанию 00:05
	Every time.Duration                               // как часто смотреть на часы; по умолчанию 5 мин
	Now   func() time.Time                            // для тестов
	Log   *slog.Logger                                // по умолчанию slog.Default()
}

// Start работает, пока не отменят ctx.
func (d *Daily) Start(ctx context.Context) error {
	every := d.Every
	if every <= 0 {
		every = 5 * time.Minute
	}
	last := ""
	for {
		if day, ok := d.Due(last); ok {
			if err := d.Run(ctx, day); err != nil {
				if ctx.Err() != nil {
					return ctx.Err()
				}
				d.log().Error("ежедневный проход не завершён, повторю", "day", day, "err", err)
			} else {
				last = day
			}
		}
		select {
		case <-ctx.Done():
			return ctx.Err()
		case <-time.After(every):
		}
	}
}

// Due — какой день пройти: сегодня, если сегодня ещё не проходили (last); при старте (last == "") — сразу, иначе — после At.
func (d *Daily) Due(last string) (string, bool) {
	now := time.Now()
	if d.Now != nil {
		now = d.Now()
	}
	loc := d.Loc
	if loc == nil {
		loc = time.Local
	}
	now = now.In(loc)
	day := now.Format(time.DateOnly)
	if day == last {
		return "", false
	}
	if last == "" {
		return day, true
	}
	at := d.At
	if at <= 0 {
		at = 5 * time.Minute
	}
	midnight := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc)
	return day, !now.Before(midnight.Add(at))
}

func (d *Daily) log() *slog.Logger {
	if d.Log != nil {
		return d.Log
	}
	return slog.Default()
}
