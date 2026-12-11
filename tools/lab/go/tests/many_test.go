// Обратные связи пачкой: By…Many для членства, списка и гостя — один запрос на список (Postgres).
// Файл написан руками (не zz_): проверка SQL и результата в памяти и на Postgres.
package tests

import (
	"testing"

	"specdev/lab/domain"
)

func TestHasManyMany(t *testing.T) {
	h := newHarness(t)
	const boardID = "018f0000-0000-7000-8000-000000000001"

	h.st.PutStaff(&domain.Staff{ID: "many-staff", Status: domain.StaffStatusActive, Name: "Много"})
	h.st.PutBoard(&domain.Board{ID: boardID, Status: domain.BoardStatusOpen, Name: "Совет", ExpertIds: []string{"many-staff"}, HeadIds: []string{}})

	// членство: доска, где сотрудник — эксперт
	h.ok(h.st.Do(h.ctx, func(st domain.Store) error {
		xs, err := st.Boards().ByExpertIdsMany(h.ctx, []string{"many-staff"})
		if err != nil {
			return err
		}
		if len(xs) != 1 || xs[0].ID != boardID {
			t.Fatalf("членство: %d досок, ожидалась %s", len(xs), boardID)
		}
		// значений не того вида и неизвестных нет — строк нет, ошибки нет
		if xs, err := st.Boards().ByExpertIdsMany(h.ctx, []string{"nope", ""}); err != nil || len(xs) != 0 {
			t.Fatalf("членство по чужим id: %d, %v", len(xs), err)
		}
		// список @refs и гость: пустой список разбирается и даёт пусто
		if xs, err := st.Cases().ByUnitIdsMany(h.ctx, nil); err != nil || len(xs) != 0 {
			t.Fatalf("список по пустому набору: %d, %v", len(xs), err)
		}
		if xs, err := st.Reviews().ByCaseIDMany(h.ctx, []string{"nope"}); err != nil || len(xs) != 0 {
			t.Fatalf("гость по не-UUID id: %d, %v", len(xs), err)
		}
		return nil
	}))
}
