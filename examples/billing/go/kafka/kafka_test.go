package kafka_test

import (
	"context"
	"encoding/json"
	"os"
	"testing"
	"time"

	"github.com/twmb/franz-go/pkg/kgo"

	"specdev/billing/domain"
	"specdev/billing/impl"
	"specdev/billing/kafka"
	"specdev/billing/pg"
	"specdev/specscript/specrt"
)

func TestRecord(t *testing.T) {
	e := specrt.Envelope{ID: "7", Type: "InvoiceIssued", Source: kafka.Source, Aggregate: "Invoice", AggregateID: "inv-1",
		Time: time.Date(2026, 11, 20, 10, 0, 0, 0, time.UTC), Data: json.RawMessage(`{"invoiceId":"inv-1"}`)}
	r, err := kafka.Record(e)
	if err != nil {
		t.Fatal(err)
	}
	if r.Topic != "billing.invoice" || string(r.Key) != "inv-1" || r.Headers[0].Key != "type" || string(r.Headers[0].Value) != "InvoiceIssued" {
		t.Fatalf("сообщение: %+v", r)
	}
	want := `{"id":"7","type":"InvoiceIssued","source":"billing","aggregate":"Invoice","aggregateId":"inv-1","time":"2026-11-20T10:00:00Z","data":{"invoiceId":"inv-1"}}`
	if string(r.Value) != want {
		t.Fatalf("конверт:\n%s\nждали\n%s", r.Value, want)
	}
	if _, err := kafka.Record(specrt.Envelope{Aggregate: "Nope"}); err == nil {
		t.Fatal("ждали ошибку: нет темы")
	}
}

// Команда -> outbox (Postgres) -> Relay -> Kafka -> получатель разбирает конверт и данные события.
func TestDeliveryEndToEnd(t *testing.T) {
	url, brokers := os.Getenv("SPEC_PG_URL"), os.Getenv("SPEC_KAFKA_BROKERS")
	if url == "" || brokers == "" {
		t.Skip("нужны SPEC_PG_URL и SPEC_KAFKA_BROKERS")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	f := pg.ForTest(t, url)
	inv := domain.SampleInvoice(domain.InvoiceStatusDraft)
	inv.ID = "inv-e2e-" + time.Now().UTC().Format("150405.000000")
	f.PutInvoice(inv)
	svc := domain.NewService(f, specrt.DerivedIDs{}, impl.Effects())
	if _, err := svc.IssueInvoice(ctx, domain.ActorAccountant, inv.ID, domain.IssueInvoiceInput{DueDate: "2026-12-15"}); err != nil {
		t.Fatal(err)
	}

	prod, err := kgo.NewClient(kgo.SeedBrokers(brokers), kgo.AllowAutoTopicCreation())
	if err != nil {
		t.Fatal(err)
	}
	defer prod.Close()
	relay := &pg.Relay{DB: f.DB(), Pub: kafka.New(prod), Source: kafka.Source}
	if n, err := relay.Once(ctx); err != nil || n != 2 { // InvoiceIssued, InvoiceMailRequested
		t.Fatalf("Relay: %d, %v", n, err)
	}

	cons, err := kgo.NewClient(kgo.SeedBrokers(brokers), kgo.ConsumeTopics(kafka.Topics["Invoice"]), kgo.ConsumeResetOffset(kgo.NewOffset().AtStart()))
	if err != nil {
		t.Fatal(err)
	}
	defer cons.Close()
	for {
		fs := cons.PollFetches(ctx)
		if err := ctx.Err(); err != nil {
			t.Fatal("событие не пришло:", err)
		}
		for _, r := range fs.Records() {
			if string(r.Key) != inv.ID {
				continue // события прошлых запусков
			}
			var e specrt.Envelope
			if err := json.Unmarshal(r.Value, &e); err != nil {
				t.Fatal(err)
			}
			var d domain.InvoiceIssued
			if err := json.Unmarshal(e.Data, &d); err != nil {
				t.Fatal(err)
			}
			if e.Type != "InvoiceIssued" || e.Source != "billing" || d.InvoiceID != inv.ID || d.Total != 1000 || d.DueDate != "2026-12-15" {
				t.Fatalf("получено: %+v %+v", e, d)
			}
			return
		}
	}
}
