package impl

import (
	"testing"

	"specdev/vetclinic/domain"
)

// Подписи модели в Go — те же, что в out/model.md: для выгрузок и экранов impl/.
func TestLabels(t *testing.T) {
	if got := domain.AppointmentStatus("Requested").Label(); got != "заявка" {
		t.Errorf("значение: %q", got)
	}
	if got := domain.RoleOwner.Label(); got != "владелец питомца" {
		t.Errorf("роль: %q", got)
	}
	if domain.CommandLabel("Request") != "Записаться" || domain.AggregateLabel("Appointment") != "Запись на приём" || domain.ViewLabel("ClinicDay") != "Расписание филиала на день" {
		t.Error("команда, агрегат, представление")
	}
	if domain.FieldLabel("AppointmentSlot", "ownerPhone") != "телефон владельца" || domain.FieldLabel("Invoice", "nope") != "nope" {
		t.Error("поле")
	}
	fs := domain.Fields("Invoice")
	var total domain.FieldMeta
	for _, f := range fs {
		if f.Name == "total" {
			total = f
		}
	}
	if len(fs) == 0 || fs[0].Name != "id" || total.Label != "сумма, коп." {
		t.Errorf("поля счёта: %+v", total)
	}
	// ошибка модели: подпись (нет @label — код) и описание — по коду из ответа API
	if domain.ErrorLabel("CancelTooLate") != "CancelTooLate" || domain.ErrorDoc("CancelTooLate") != "Владелец отменяет запись не позже чем за 2 часа до начала; позже — только регистратура." {
		t.Errorf("ошибка: %q / %q", domain.ErrorLabel("CancelTooLate"), domain.ErrorDoc("CancelTooLate"))
	}
	if domain.CommandLabel("Nope") != "Nope" {
		t.Error("нет подписи — имя")
	}
	// подпись значения перечисления по именам строками: выгрузки, журнал, экраны получают их извне
	if got := domain.EnumLabel("AppointmentStatus", "Requested"); got != "заявка" {
		t.Errorf("значение перечисления: %q", got)
	}
	if got := domain.EnumLabel("Actor", "Owner"); got != domain.RoleOwner.Label() {
		t.Errorf("роль: %q, ожидалось %q", got, domain.RoleOwner.Label())
	}
	if got := domain.EnumLabel("AppointmentStatus", "Nope"); got != "Nope" {
		t.Errorf("неизвестное значение: %q", got)
	}
	if got := domain.EnumLabel("Nope", "Requested"); got != "Requested" {
		t.Errorf("неизвестное перечисление: %q", got)
	}
}
