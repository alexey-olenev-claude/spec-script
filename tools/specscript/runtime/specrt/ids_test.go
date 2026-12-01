package specrt

import (
	"regexp"
	"testing"
	"time"
)

// Те же значения проверяет src/ids.test.ts: симулятор и Go-тесты считают id созданных одинаково.
func TestDerivedIDs(t *testing.T) {
	if got := DerivedNumber("Task", "7"); got != "4271123941" {
		t.Errorf("DerivedNumber = %s", got)
	}
	if got := DerivedUUID("Case", ""); got != "1dcded2c-6b4c-57db-bb06-3d6247b8b74d" {
		t.Errorf("DerivedUUID = %s", got)
	}
	d := DerivedIDs{Kinds: map[string]string{"Task": IDNumber, "Case": IDUUID}}
	if d.New("Task", "7") != "4271123941" || d.New("Case", "") != "1dcded2c-6b4c-57db-bb06-3d6247b8b74d" || d.New("Unit", "") != "unit-new" || d.New("Unit", "x") != "x-r" {
		t.Error("DerivedIDs: вид id")
	}
}

func TestUUIDv7(t *testing.T) {
	re := regexp.MustCompile(`^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$`)
	a := UUIDv7()
	time.Sleep(2 * time.Millisecond)
	b := UUIDv7()
	if !re.MatchString(a) || !re.MatchString(b) || a >= b {
		t.Errorf("UUIDv7: %s, %s", a, b)
	}
}

func TestFormatNumber(t *testing.T) {
	at := time.Date(2026, 3, 1, 0, 0, 0, 0, time.UTC)
	if got := FormatNumber("КНО-{yyyy}-{seq:5}", 42, at); got != "КНО-2026-00042" {
		t.Error(got)
	}
	if got := FormatNumber("N{seq}", 123456, at); got != "N123456" {
		t.Error(got)
	}
}
