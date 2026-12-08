package impl

import (
	"context"
	"testing"

	"specdev/specscript/specrt"
	"specdev/vetclinic/domain"
)

// Проходы таймеров (сгенерированы): каждой записи из «кому пора» — её команда; остальные не трогаются.
func TestTimers(t *testing.T) {
	ctx := context.Background()
	st := domain.NewMemStore()
	st.PutClinic(domain.SampleClinic(domain.ClinicStatusOpen))
	st.PutOwner(domain.SampleOwner(domain.OwnerStatusActive))
	st.PutPet(domain.SamplePet(domain.PetStatusAlive))
	appt := func(id string, status domain.AppointmentStatus, vet, startsAt string) {
		a := domain.SampleAppointment(status)
		a.ID, a.VetID, a.Number, a.StartsAt = id, vet, "ПР-2026-0000"+id, startsAt
		st.PutAppointment(a)
	}
	appt("1", domain.AppointmentStatusConfirmed, "1001", "2026-11-10T12:00:00Z") // через 5 часов — напомнить
	appt("2", domain.AppointmentStatusConfirmed, "1002", "2026-11-10T06:20:00Z") // началась 40 минут назад — неявка
	appt("3", domain.AppointmentStatusRequested, "1003", "2026-11-10T06:50:00Z") // заявка, время наступило — отменить
	appt("4", domain.AppointmentStatusConfirmed, "1004", "2026-11-20T06:00:00Z") // рано
	vacc := func(id, dueOn string) {
		v := domain.SampleVaccination(domain.VaccinationStatusActive)
		v.ID, v.GivenOn, v.DueOn = id, "2025-11-10", dueOn
		st.PutVaccination(v)
	}
	vacc("1", "2026-11-14") // через 4 дня — напомнить за неделю
	vacc("2", "2026-11-09") // вчера — просрочена

	svc := domain.NewService(st, specrt.NewScenarioIDs(nil), Effects())
	svc.SetClock(specrt.FixedClock("2026-11-10T07:00:00Z"))
	// проходы сгенерированы по @timer(#{ view, every }) — domain/zz_timers.go
	domain.TimerAppointmentRemind(ctx, svc, nil)
	domain.TimerAppointmentMarkNoShow(ctx, svc, nil)
	domain.TimerAppointmentExpireRequest(ctx, svc, nil)
	domain.TimerVaccinationRemindSoon(ctx, svc, nil)
	domain.TimerVaccinationRemindDue(ctx, svc, nil)
	domain.TimerVaccinationMarkOverdue(ctx, svc, nil)

	for id, want := range map[string]domain.AppointmentStatus{"1": domain.AppointmentStatusConfirmed, "2": domain.AppointmentStatusNoShow,
		"3": domain.AppointmentStatusCancelled, "4": domain.AppointmentStatusConfirmed} {
		if got := st.Appointment(id).Status; got != want {
			t.Errorf("запись %s: %s, ожидалось %s", id, got, want)
		}
	}
	if st.Appointment("1").RemindedAt == nil || st.Appointment("4").RemindedAt != nil {
		t.Error("напоминание о записи: только записи 1")
	}
	if v := st.Vaccination("1"); v.RemindedSoonAt == nil || v.Status != domain.VaccinationStatusActive {
		t.Errorf("прививка 1: напоминание за неделю, действует; получено %+v", v)
	}
	if v := st.Vaccination("2"); v.Status != domain.VaccinationStatusOverdue {
		t.Errorf("прививка 2: просрочена; получено %s", v.Status)
	}
}
