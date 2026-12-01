package specrt

import (
	"crypto/rand"
	"crypto/sha1"
	"encoding/binary"
	"encoding/hex"
	"hash/fnv"
	"strconv"
	"time"
)

// Виды идентификатора агрегата (профиль storage.keys и @externalId в модели).
const (
	IDText   = "text"   // строка, которую выдаёт IDs (по умолчанию)
	IDNumber = "number" // число из базы (storage.keys: bigint): тот же bigint — первичный ключ
	IDUUID   = "uuid"   // UUIDv7 (@externalId): его видят другие системы; в базе — рядом с числовым ключом
)

// UUIDv7 — идентификатор, упорядоченный по времени (RFC 9562): 48 бит времени в миллисекундах и случайные биты.
func UUIDv7() string {
	var b [16]byte
	ms := uint64(time.Now().UnixMilli())
	binary.BigEndian.PutUint64(b[:8], ms<<16)
	if _, err := rand.Read(b[6:]); err != nil {
		panic(abort{err})
	}
	b[6] = b[6]&0x0f | 0x70 // версия 7
	b[8] = b[8]&0x3f | 0x80 // вариант RFC
	return formatUUID(b)
}

func formatUUID(b [16]byte) string {
	h := hex.EncodeToString(b[:])
	return h[0:8] + "-" + h[8:12] + "-" + h[12:16] + "-" + h[16:20] + "-" + h[20:32]
}

// DerivedNumber — предсказуемый числовой id для тестов из сценариев (то же правило — в симуляторе, src/lib.ts).
func DerivedNumber(aggregate, source string) string {
	h := fnv.New32a()
	_, _ = h.Write([]byte(aggregate + "|" + source))
	return strconv.FormatUint(uint64(h.Sum32())+1_000_000, 10)
}

// DerivedUUID — предсказуемый UUID для тестов из сценариев (то же правило — в симуляторе, src/lib.ts).
func DerivedUUID(aggregate, source string) string {
	sum := sha1.Sum([]byte(aggregate + "|" + source))
	var b [16]byte
	copy(b[:], sum[:16])
	b[6] = b[6]&0x0f | 0x50
	b[8] = b[8]&0x3f | 0x80
	return formatUUID(b)
}
