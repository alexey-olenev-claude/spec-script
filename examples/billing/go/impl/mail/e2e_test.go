package mail

import (
	"context"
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

// Выставление -> outbox -> Relay -> Kafka -> Consume -> Sender -> письмо -> MarkMailSent в Postgres.
func TestMailEndToEnd(t *testing.T) {
	url, brokers := os.Getenv("SPEC_PG_URL"), os.Getenv("SPEC_KAFKA_BROKERS")
	if url == "" || brokers == "" {
		t.Skip("нужны SPEC_PG_URL и SPEC_KAFKA_BROKERS")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	f := pg.ForTest(t, url)
	inv := domain.SampleInvoice(domain.InvoiceStatusDraft)
	inv.ID = "inv-mail-" + time.Now().UTC().Format("150405.000000")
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
	if _, err := (&pg.Relay{DB: f.DB(), Pub: kafka.New(prod), Source: kafka.Source}).Once(ctx); err != nil {
		t.Fatal(err)
	}

	cons, err := kgo.NewClient(kgo.SeedBrokers(brokers), kgo.ConsumerGroup("mail-e2e-"+inv.ID),
		kgo.ConsumeTopics(kafka.Topics["Invoice"]), kgo.ConsumeResetOffset(kgo.NewOffset().AtStart()), kgo.DisableAutoCommit())
	if err != nil {
		t.Fatal(err)
	}
	defer cons.Close()
	fm := &fakeMail{}
	s := &Sender{Svc: svc, Mail: fm, Seller: seller}
	done := make(chan error, 1)
	cctx, stop := context.WithCancel(ctx)
	go func() { done <- Consume(cctx, cons, s) }()

	for f.Invoice(inv.ID).MailStatus != domain.MailStatusSent {
		select {
		case err := <-done:
			t.Fatal("Consume остановился:", err)
		case <-ctx.Done():
			t.Fatal("письмо не отмечено отправленным")
		case <-time.After(50 * time.Millisecond):
		}
	}
	stop()
	<-done
	var mine []Message
	for _, m := range fm.sent {
		if m.Subject == "Счёт № "+inv.ID+" от "+seller.Name {
			mine = append(mine, m)
		}
	}
	if len(mine) != 1 || mine[0].To != "client@example.com" {
		t.Fatalf("письма по счёту: %+v", mine)
	}
}
