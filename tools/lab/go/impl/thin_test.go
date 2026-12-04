package impl_test

// L-63: тонкая база (storage.serverLogic: none) — ключ ссылки ищется подзапросом, без функций в базе:
// ссылка на сотрудника, которого нет, — NotFound (как с функцией), на существующего — записывается.

import (
	"context"
	"errors"
	"os"
	"testing"

	"specdev/lab/domain"
	"specdev/lab/impl"
	"specdev/lab/pg"
	"specdev/specscript/specrt"
)

func TestThinDBMissingRefPostgres(t *testing.T) {
	url := os.Getenv("SPEC_PG_URL")
	if url == "" {
		t.Skip("нет SPEC_PG_URL")
	}
	f := pg.ForTest(t, url)
	svc := domain.NewService(f.Store, specrt.NewScenarioIDs(map[string]string{"Case": specrt.IDUUID}), impl.Effects())
	ctx := context.Background()
	opened, err := svc.Open(ctx, domain.ActorClerk, domain.OpenInput{Title: "Тонкая база", UnitIds: []string{}, Tags: []string{},
		Kind: domain.CaseKindRequest, InChannel: domain.InChannelMail})
	if err != nil {
		t.Fatal(err)
	}
	id := opened.Created[0].ID
	if _, err := svc.GiveCase(ctx, domain.ActorClerk, id, domain.GiveCaseInput{OwnerID: "nobody"}); !errors.Is(err, specrt.ErrNotFound) {
		t.Fatalf("ссылка на сотрудника, которого нет: %v, нужен NotFound", err)
	}
	if _, err := svc.CreateStaff(ctx, domain.ActorClerk, domain.CreateStaffInput{Code: "emp-7", Name: "Иванов"}); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.GiveCase(ctx, domain.ActorClerk, id, domain.GiveCaseInput{OwnerID: "emp-7"}); err != nil {
		t.Fatalf("ссылка на существующего сотрудника: %v", err)
	}
	if c := f.Case(id); c == nil || c.OwnerID == nil || *c.OwnerID != "emp-7" {
		t.Fatalf("ответственный не записан: %+v", c)
	}
}
