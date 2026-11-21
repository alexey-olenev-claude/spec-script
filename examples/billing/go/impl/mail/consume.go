package mail

import (
	"context"
	"encoding/json"

	"github.com/twmb/franz-go/pkg/kgo"

	"specdev/specscript/specrt"
)

// Consume читает события из Kafka и передаёт их Sender. Смещение фиксируется только после обработки
// всей пачки: при сбое события придут снова (дубли Sender пропускает). Клиент — с ConsumerGroup и
// DisableAutoCommit, тема — kafka.Topics["Invoice"].
func Consume(ctx context.Context, cl *kgo.Client, s *Sender) error {
	for {
		fs := cl.PollFetches(ctx)
		if ctx.Err() != nil {
			return ctx.Err()
		}
		if err := fs.Err0(); err != nil {
			return err
		}
		for _, r := range fs.Records() {
			if header(r, "type") != "InvoiceMailRequested" {
				continue
			}
			var e specrt.Envelope
			if err := json.Unmarshal(r.Value, &e); err != nil {
				return err
			}
			if err := s.Handle(ctx, e); err != nil {
				return err
			}
		}
		if err := cl.CommitUncommittedOffsets(ctx); err != nil {
			return err
		}
	}
}

func header(r *kgo.Record, k string) string {
	for _, h := range r.Headers {
		if h.Key == k {
			return string(h.Value)
		}
	}
	return ""
}
