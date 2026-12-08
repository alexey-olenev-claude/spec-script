package specrt

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"slices"
	"strings"
)

// Page — запрос страницы представления (@page): после какой записи (курсор из прошлого ответа) и сколько.
// Limit 0 — по умолчанию (size из @page); больше max — max.
type Page struct {
	After string
	Limit int
	Sort  string // @sortable: "deadline,-number"; пусто — порядок по умолчанию (@orderBy)
}

// PageOf — страница представления: записи по порядку и курсор следующей (пусто — дальше записей нет).
type PageOf[T any] struct {
	Items  []T
	Cursor string
}

// PageLimit — сколько записей на страницу: 0 — size, больше max — max, меньше 0 — неверный запрос.
func PageLimit(limit, size, max int) (int, error) {
	switch {
	case limit < 0:
		return 0, &InputError{Field: "limit", Detail: "не меньше 1"}
	case limit == 0:
		return size, nil
	case limit > max:
		return max, nil
	}
	return limit, nil
}

// Cursor — курсор страницы: значения ключей порядка и id последней записи (непрозрачная строка для клиента).
func Cursor(vals ...any) string {
	b, err := json.Marshal(vals)
	if err != nil {
		panic(err)
	}
	return base64.RawURLEncoding.EncodeToString(b)
}

// FromCursor — значения курсора в поля (указатели, в том же порядке); чужой или испорченный курсор — неверный запрос.
func FromCursor(s string, into ...any) error {
	bad := &InputError{Field: "after", Detail: "курсор не из этого представления"}
	b, err := base64.RawURLEncoding.DecodeString(s)
	if err != nil {
		return bad
	}
	var raw []json.RawMessage
	if json.Unmarshal(b, &raw) != nil || len(raw) != len(into) {
		return bad
	}
	for i, r := range raw {
		if json.Unmarshal(r, into[i]) != nil {
			return bad
		}
	}
	return nil
}

// CompareNumID — порядок числовых id (storage.keys: bigint): как чисел, 9 раньше 10 (как ORDER BY id в Postgres).
func CompareNumID(a, b string) int {
	if len(a) != len(b) {
		if len(a) < len(b) {
			return -1
		}
		return 1
	}
	switch {
	case a < b:
		return -1
	case a > b:
		return 1
	}
	return 0
}

// Count — ответ счётчика представления (@count).
type Count struct {
	Count int `json:"count"`
}

// SortKey — ключ порядка представления (@sortable): поле модели и направление.
type SortKey struct {
	Field string
	Desc  bool
}

// ParseSort — параметр sort ("deadline,-number") в ключи; пусто — порядок по умолчанию (@orderBy);
// поле не из allowed — неверный запрос со списком допустимых.
func ParseSort(s string, allowed []string, def []SortKey) ([]SortKey, error) {
	if strings.TrimSpace(s) == "" {
		return def, nil
	}
	var out []SortKey
	seen := map[string]bool{}
	for _, p := range strings.Split(s, ",") {
		p = strings.TrimSpace(p)
		k := SortKey{Field: strings.TrimPrefix(p, "-"), Desc: strings.HasPrefix(p, "-")}
		if !slices.Contains(allowed, k.Field) || seen[k.Field] {
			return nil, &InputError{Field: "sort", Detail: "сортировка по: " + strings.Join(allowed, ", ") + " (через запятую, «-» — по убыванию)"}
		}
		seen[k.Field] = true
		out = append(out, k)
	}
	return out, nil
}

// SortSpec — ключи строкой ("deadline,-number"): курсор страницы помнит, при каком порядке выдан.
func SortSpec(keys []SortKey) string {
	parts := make([]string, len(keys))
	for i, k := range keys {
		parts[i] = k.Field
		if k.Desc {
			parts[i] = "-" + k.Field
		}
	}
	return strings.Join(parts, ",")
}

// SortCol — колонка ключа порядка в SQL: выражение (строки — COLLATE "C"), параметр ("%s::bigint"), может ли быть пустой.
type SortCol struct {
	Expr     string
	Param    string
	Nullable bool
}

// Keyset — ORDER BY и условие «после курсора» по ключам и id (последний ключ): параметры курсора — с номера first,
// по одному на ключ и id. Пустые — в конце при любом направлении (как в Go). ok — все ключи есть колонками.
func Keyset(cols map[string]SortCol, id SortCol, keys []SortKey, first int) (order, after string, ok bool) {
	type k struct {
		c    SortCol
		desc bool
	}
	ks := make([]k, 0, len(keys)+1)
	for _, x := range keys {
		c, has := cols[x.Field]
		if !has {
			return "", "", false
		}
		ks = append(ks, k{c, x.Desc})
	}
	ks = append(ks, k{id, false})
	ord := make([]string, len(ks))
	for i, x := range ks {
		ord[i] = x.c.Expr
		if x.desc {
			ord[i] += " DESC"
		}
		if x.c.Nullable {
			ord[i] += " NULLS LAST"
		}
	}
	for i := len(ks) - 1; i >= 0; i-- {
		x, p := ks[i], fmt.Sprintf(ks[i].c.Param, fmt.Sprintf("$%d", first+i))
		op := ">"
		if x.desc {
			op = "<"
		}
		gt := x.c.Expr + " " + op + " " + p
		eq := x.c.Expr + " = " + p
		if x.c.Nullable {
			gt = "(" + p + " IS NOT NULL AND (" + x.c.Expr + " IS NULL OR " + gt + "))"
			eq = x.c.Expr + " IS NOT DISTINCT FROM " + p
		}
		if after == "" {
			after = gt
		} else {
			after = "(" + gt + " OR (" + eq + " AND " + after + "))"
		}
	}
	return strings.Join(ord, ", "), after, true
}

// GroupKey — ключ группы сводки (@groupBy): значения ключей (указатель — значение или пусто) одной строкой.
func GroupKey(vals ...any) string {
	b, err := json.Marshal(vals)
	if err != nil {
		panic(err)
	}
	return string(b)
}

// YearOf — год даты домена ("2026-11-30" -> 2026): ключ сводки year(…).
func YearOf(date string) int64 {
	y := int64(0)
	for _, c := range date[:min(4, len(date))] {
		y = y*10 + int64(c-'0')
	}
	return y
}
