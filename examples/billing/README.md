# Биллинг — пример проекта на SpecScript

Счёт, платёж, возврат: выставление, частичная оплата, скидка, просрочка и пени, замена счёта, отправка клиенту письма с PDF.
Инструменты — `tools/specscript/` (см. его README).

```bash
npm install
npm run check    # модель + сценарии
npm run render   # out/README.md → model.md, scenarios.md, schema.md, api.md
npm run verify   # всё целиком
```

| Где | Что |
| --- | --- |
| `spec/*.scenarios.yaml` | Сценарии — источник истины |
| `tsp/billing.tsp` | Модель: Счёт, Платёж, Возврат |
| `tsp/storage.tsp` | Явные таблицы — где правила вывода не подходят |
| `profile.yaml` | Проект и профиль архитектуры: Postgres, outbox → Kafka, HTTP |
| `migrations/` | Миграции схемы |
| `go/impl/` | Руками: эффект `AddLine`; `impl/mail` — PDF счёта, письмо по SMTP, повторы, получатель событий из Kafka |
| `go/tests/http_test.go`, `go/kafka/kafka_test.go` | Руками: границы HTTP, доставка событий в Kafka |
| `out/`, `go/**/zz_*` | Сгенерировано |
