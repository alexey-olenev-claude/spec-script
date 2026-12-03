package impl_test

// L-52: ключ запроса (specrt.WithRequestKey) — в записи журнала: и успешной команды, и отказа; в памяти и в Postgres.

import (
	"context"
	"os"
	"testing"

	"specdev/lab/domain"
	"specdev/lab/impl"
	"specdev/lab/pg"
	"specdev/specscript/specrt"
)

func checkRequestKeys(t *testing.T, uow domain.UnitOfWork, journal func() []specrt.JournalEntry) {
	t.Helper()
	svc := domain.NewService(uow, specrt.DerivedIDs{}, impl.Effects())
	in := domain.CreateCaseTypeInput{Code: "tax", Title: "Налоги", SortOrder: 1}
	if _, err := svc.CreateCaseType(specrt.WithRequestKey(context.Background(), "req-1"), domain.ActorClerk, in); err != nil {
		t.Fatal(err)
	}
	// тот же код — отказ: запись об отказе с ключом своего запроса
	if _, err := svc.CreateCaseType(specrt.WithRequestKey(context.Background(), "req-2"), domain.ActorClerk, in); err == nil {
		t.Fatal("повтор кода — ожидался отказ")
	}
	// без ключа — пусто
	if _, err := svc.CreateCaseType(context.Background(), domain.ActorClerk, domain.CreateCaseTypeInput{Code: "fee", Title: "Комиссии", SortOrder: 2}); err != nil {
		t.Fatal(err)
	}
	got := journal()
	if len(got) != 3 {
		t.Fatalf("записей журнала %d, нужно 3: %+v", len(got), got)
	}
	for i, want := range []string{"req-1", "req-2", ""} {
		if got[i].RequestKey != want {
			t.Errorf("запись %d (%s, %s): ключ %q, нужен %q", i+1, got[i].Command, got[i].Outcome, got[i].RequestKey, want)
		}
	}
}

func TestJournalRequestKeyMemory(t *testing.T) {
	st := domain.NewMemStore()
	checkRequestKeys(t, st, st.Journal)
}

func TestJournalRequestKeyPostgres(t *testing.T) {
	url := os.Getenv("SPEC_PG_URL")
	if url == "" {
		t.Skip("нет SPEC_PG_URL")
	}
	f := pg.ForTest(t, url)
	checkRequestKeys(t, f.Store, f.Journal)
}
