// Package impl — код, который модель не описывает: эффекты команд (порты *Effects из domain/core/zz_ports.go),
// внешние системы, алгоритмы. Пишется руками (агентом).
package impl

import (
	"context"

	"specdev/vetclinic/domain"
)

// Insurer — страховая компания: подтверждает, что полис покрывает сумму по счёту. Клиент её API — в сервисе.
type Insurer interface {
	Covers(ctx context.Context, policyNumber string, invoiceID string, amount int64) (ok bool, why string, err error)
}

// Effects — эффекты без подключённой страховой: оплата страховкой отклоняется.
func Effects() domain.Effects { return EffectsWith(noInsurer{}) }

// EffectsWith — эффекты со страховой компанией.
func EffectsWith(ins Insurer) domain.Effects { return domain.Effects{Rules: rules{ins: ins}} }

// rules — внешние правила модели (@externalRule).
type rules struct{ ins Insurer }

func (r rules) InsuranceCovers(ctx context.Context, invoice *domain.Invoice, policyNumber string, amount int64) (bool, string, error) {
	return r.ins.Covers(ctx, policyNumber, invoice.ID, amount)
}

type noInsurer struct{}

func (noInsurer) Covers(context.Context, string, string, int64) (bool, string, error) {
	return false, "страховая компания не подключена", nil
}
