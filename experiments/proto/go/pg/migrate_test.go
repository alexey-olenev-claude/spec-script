package pg

// Цепочка миграций, применённая к пустой базе, даёт ту же схему, что генерируется из модели (zz_schema.sql).
// Сравниваются колонки, ограничения и индексы по каталогу Postgres. Нужен SPEC_PG_URL.

import (
	"context"
	"os"
	"slices"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestMigrationsMatchModel(t *testing.T) {
	url := os.Getenv("SPEC_PG_URL")
	if url == "" {
		t.Skip("нет SPEC_PG_URL")
	}
	if len(Migrations) == 0 {
		t.Fatal("нет миграций: node src/evolve.ts --write init")
	}
	ctx := context.Background()
	chain := catalog(t, ctx, url, "m_chain", func(db *pgxpool.Pool) error { return Migrate(ctx, db) })
	model := catalog(t, ctx, url, "m_model", func(db *pgxpool.Pool) error { _, err := db.Exec(ctx, Schema); return err })
	chain = slices.DeleteFunc(chain, func(s string) bool { return strings.Contains(s, "schema_migrations") })
	for _, s := range model {
		if !slices.Contains(chain, s) {
			t.Errorf("есть в модели, нет после миграций: %s", s)
		}
	}
	for _, s := range chain {
		if !slices.Contains(model, s) {
			t.Errorf("есть после миграций, нет в модели: %s", s)
		}
	}
	// повторный запуск ничего не делает
	again := catalog(t, ctx, url, "m_chain", nil, func(db *pgxpool.Pool) error { return Migrate(ctx, db) })
	if !slices.Equal(slices.DeleteFunc(again, func(s string) bool { return strings.Contains(s, "schema_migrations") }), chain) {
		t.Error("повторный Migrate изменил схему")
	}
}

// catalog создаёт схему (если fresh != nil — заново), выполняет в ней apply и возвращает описание объектов.
func catalog(t *testing.T, ctx context.Context, url, schema string, fresh func(*pgxpool.Pool) error, apply ...func(*pgxpool.Pool) error) []string {
	t.Helper()
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal(err)
	}
	cfg.ConnConfig.RuntimeParams["search_path"] = schema
	db, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if fresh != nil {
		if _, err := db.Exec(ctx, "DROP SCHEMA IF EXISTS "+schema+" CASCADE; CREATE SCHEMA "+schema); err != nil {
			t.Fatal(err)
		}
		if err := fresh(db); err != nil {
			t.Fatal(err)
		}
	}
	for _, f := range apply {
		if err := f(db); err != nil {
			t.Fatal(err)
		}
	}
	rows, err := db.Query(ctx, `
SELECT 'column ' || table_name || '.' || column_name || ' ' || data_type || ' null=' || is_nullable || ' default=' || coalesce(column_default, '')
  FROM information_schema.columns WHERE table_schema = $1
UNION ALL
SELECT 'constraint ' || c.conrelid::regclass::text || ' ' || c.conname || ' ' || pg_get_constraintdef(c.oid)
  FROM pg_constraint c JOIN pg_namespace n ON n.oid = c.connamespace WHERE n.nspname = $1
UNION ALL
SELECT 'index ' || indexname || ' ' || replace(indexdef, $1 || '.', '')
  FROM pg_indexes WHERE schemaname = $1
ORDER BY 1`, schema)
	if err != nil {
		t.Fatal(err)
	}
	var out []string
	for rows.Next() {
		var s string
		if err := rows.Scan(&s); err != nil {
			t.Fatal(err)
		}
		out = append(out, s)
	}
	return out
}
