// Package impl — код, который модель не описывает: эффекты команд (порты *Effects из domain/core/zz_ports.go),
// внешние системы, алгоритмы. Пишется руками (агентом).
package impl

import "specdev/lab/domain"

// Effects — реализация эффектов всех агрегатов.
func Effects() domain.Effects { return domain.Effects{Case: caseEffects{}} }

type caseEffects struct{}

// Remark: проверка вызова порта: в ветке без создания created == nil.
func (caseEffects) Remark(x *domain.Case, created *domain.Task, in domain.RemarkInput) error {
	_ = x
	_ = created // nil — ветка без создания
	_ = in.Remark
	return nil
}
