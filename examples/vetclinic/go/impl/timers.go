package impl

import (
	"context"
	"errors"
	"log/slog"

	"specdev/specscript/specrt"
	"specdev/vetclinic/domain"
)

// Timers — проходы команд-таймеров модели: представление «кому пора» → команда каждой записи от имени системы.
// Правила «когда пора» — в модели (условия представлений и проверки команд); здесь только когда смотреть.
// Запись, которую успели изменить между представлением и командой, отказывает проверкой — это не сбой.
type Timers struct {
	Svc *domain.Service
	Log *slog.Logger
}

// Appointments — записи на приём, раз в минуту (specrt.Loop): напоминание за сутки, неявка через 30 минут,
// отмена неподтверждённой заявки, время которой наступило.
func (t *Timers) Appointments(ctx context.Context) {
	sys := domain.ActorSystem
	each(ctx, t, "Remind",
		func() ([]*domain.Appointment, error) { return t.Svc.DueReminders(ctx, sys, domain.DueRemindersInput{}) },
		func(a *domain.Appointment) error {
			_, err := t.Svc.Remind(ctx, sys, a.ID, domain.RemindInput{})
			return err
		})
	each(ctx, t, "MarkNoShow",
		func() ([]*domain.Appointment, error) {
			return t.Svc.NoShowCandidates(ctx, sys, domain.NoShowCandidatesInput{})
		},
		func(a *domain.Appointment) error {
			_, err := t.Svc.MarkNoShow(ctx, sys, a.ID, domain.MarkNoShowInput{})
			return err
		})
	each(ctx, t, "ExpireRequest",
		func() ([]*domain.Appointment, error) {
			return t.Svc.ExpiredRequests(ctx, sys, domain.ExpiredRequestsInput{})
		},
		func(a *domain.Appointment) error {
			_, err := t.Svc.ExpireRequest(ctx, sys, a.ID, domain.ExpireRequestInput{})
			return err
		})
}

// Vaccinations — сроки прививок, раз в день (specrt.Daily): напоминание за неделю и в день срока, просрочка.
// День прохода не нужен: «сегодня» команды считают по своему времени (date(now) в поясе проекта).
func (t *Timers) Vaccinations(ctx context.Context, _ string) error {
	sys := domain.ActorSystem
	each(ctx, t, "RemindSoon",
		func() ([]*domain.Vaccination, error) {
			return t.Svc.DueSoonVaccinations(ctx, sys, domain.DueSoonVaccinationsInput{})
		},
		func(v *domain.Vaccination) error {
			_, err := t.Svc.RemindSoon(ctx, sys, v.ID, domain.RemindSoonInput{})
			return err
		})
	each(ctx, t, "RemindDue",
		func() ([]*domain.Vaccination, error) {
			return t.Svc.DueVaccinations(ctx, sys, domain.DueVaccinationsInput{})
		},
		func(v *domain.Vaccination) error {
			_, err := t.Svc.RemindDue(ctx, sys, v.ID, domain.RemindDueInput{})
			return err
		})
	each(ctx, t, "MarkOverdue",
		func() ([]*domain.Vaccination, error) {
			return t.Svc.OverdueVaccinations(ctx, sys, domain.OverdueVaccinationsInput{})
		},
		func(v *domain.Vaccination) error {
			_, err := t.Svc.MarkOverdue(ctx, sys, v.ID, domain.MarkOverdueInput{})
			return err
		})
	return ctx.Err()
}

// each — команда каждой записи из списка; сбой одной записи не останавливает остальные (она подождёт следующего прохода).
func each[T any](ctx context.Context, t *Timers, cmd string, list func() ([]T, error), run func(T) error) {
	xs, err := list()
	if ctx.Err() != nil { // остановка сервиса — не сбой
		return
	}
	if err != nil {
		t.log().Error("таймер: список не прочитан", "command", cmd, "err", err)
		return
	}
	for _, x := range xs {
		if ctx.Err() != nil {
			return
		}
		if err := run(x); err != nil {
			var refused *specrt.DomainError // отказ модели (запись уже не та) — не сбой
			if errors.As(err, &refused) {
				continue
			}
			t.log().Error("таймер: команда не выполнена", "command", cmd, "err", err)
		}
	}
}

func (t *Timers) log() *slog.Logger {
	if t.Log == nil {
		return slog.Default()
	}
	return t.Log
}
