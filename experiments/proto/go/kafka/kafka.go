// Package kafka — отправка событий в Kafka (specrt.Publisher). Пишется руками один раз;
// темы и источник — из модели и профиля (zz_topics.go), контракт — zz_asyncapi.json.
package kafka

import (
	"context"
	"encoding/json"
	"fmt"

	"github.com/twmb/franz-go/pkg/kgo"

	"specdev/billing/specrt"
)

// Publisher — сообщение на событие: тема по агрегату (Topics), ключ — ID агрегата,
// значение — конверт JSON (specrt.Envelope), заголовки type и id — чтобы фильтровать, не разбирая тело.
// Клиент — идемпотентный продюсер franz-go (по умолчанию): повтор внутри клиента не дублирует и не переставляет сообщения.
type Publisher struct{ cl *kgo.Client }

func New(cl *kgo.Client) *Publisher { return &Publisher{cl: cl} }

// Publish ждёт подтверждения всех сообщений; ошибка — хотя бы одно не записано (Relay повторит пачку).
func (p *Publisher) Publish(ctx context.Context, events []specrt.Envelope) error {
	recs := make([]*kgo.Record, 0, len(events))
	for _, e := range events {
		r, err := Record(e)
		if err != nil {
			return err
		}
		recs = append(recs, r)
	}
	return p.cl.ProduceSync(ctx, recs...).FirstErr()
}

// Record — сообщение Kafka для события.
func Record(e specrt.Envelope) (*kgo.Record, error) {
	topic, ok := Topics[e.Aggregate]
	if !ok {
		return nil, fmt.Errorf("kafka: нет темы для агрегата %s (событие %s)", e.Aggregate, e.Type)
	}
	v, err := json.Marshal(e)
	if err != nil {
		return nil, err
	}
	return &kgo.Record{
		Topic: topic, Key: []byte(e.AggregateID), Value: v, Timestamp: e.Time,
		Headers: []kgo.RecordHeader{{Key: "type", Value: []byte(e.Type)}, {Key: "id", Value: []byte(e.ID)}},
	}, nil
}
