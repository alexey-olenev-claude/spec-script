# Прототип: модель на TypeSpec + сценарии + проверка

```bash
npm install
npm run check    # tsp/billing.tsp -> out/model.ir.json, затем проверка всех spec/*.scenarios.yaml
npm run render   # spec/*.scenarios.yaml -> out/*.scenarios.md
npm run ir       # только сборка IR
npm run gen:go   # IR + сценарии + profile.yaml -> go/domain, go/tests, go/pg, go/api (zz_*)
npm run test:go  # генерация + go test (сценарии прогоняются на настоящем Go-коде)
npm run verify   # всё целиком: сценарии напрямую, через HTTP, на Postgres в Docker; детерминизм
scripts/pg.sh    # поднять Postgres для тестов (печатает SPEC_PG_URL); scripts/pg.sh stop — убрать
scripts/kafka.sh # поднять Kafka (Redpanda) для тестов (печатает SPEC_KAFKA_BROKERS); scripts/kafka.sh stop — убрать
npm run evolve   # что изменилось со времени последней миграции: SQL, API, каких решений не хватает
npm run evolve -- --write <имя>  # записать migrations/NNNN_<имя>.sql и снимок
```

Go-часть (`go/`):

| Где | Кто пишет | Что |
| --- | --- | --- |
| `go/domain/zz_*.go` | эмиттер | типы, ошибки, порты, команды (статусы, проверки, ветки, события, транзакции), хранилище в памяти |
| `go/pg/zz_*` | эмиттер (`src/emit-pg.ts`) | схема SQL, типы строк, маппинг домен ↔ строки, репозитории и outbox на pgx |
| `go/api/zz_*` | эмиттер (`src/emit-http.ts`) | HTTP: DTO запросов и представления агрегатов, маршруты на `net/http`, `ETag`/`If-Match`, OpenAPI (`zz_openapi.json`) |
| `go/kafka/zz_*` | эмиттер (`src/emit-events.ts`) | источник и тема для каждого агрегата; контракт событий AsyncAPI (`zz_asyncapi.json`) |
| `go/tests/zz_scenarios_test.go` | эмиттер | по тесту на каждый сценарий; хранилище — в памяти или Postgres (`SPEC_PG_URL`); вызов — напрямую или через HTTP (`SPEC_VIA=http`) |
| `go/impl/` | агент | эффекты, которые модель не описывает (`InvoiceEffects`); `impl/mail` — отправка счёта клиенту: PDF, письмо, повторы, получатель событий из Kafka |
| `go/specrt/`, `go/tests/harness_test.go`, `go/tests/http_test.go` | один раз руками | рантайм (CEL, ошибки, события и их конверт, HTTP) и помощники тестов; границы HTTP |
| `go/pg/relay.go`, `go/pg/migrate.go`, `go/kafka/kafka.go` | один раз руками | доставка из outbox (`pg.Relay`), миграции, отправка в Kafka |

| Где | Что |
| --- | --- |
| `tsp/lib/spec.tsp`, `spec.js` | Язык: декораторы `@aggregate`, `@from`, `@branch`, … |
| `tsp/billing.tsp` | Модель: Счёт, Платёж, Возврат |
| `tsp/storage.tsp`, `tsp/lib/storage.tsp` | Явные таблицы (`@table`, `@field`, `@json`, `@dbDefault`, `@index`) — где правила вывода не подходят; подключаются профилем |
| `profile.yaml` | Профиль архитектуры: хранилище, исключения реляционной модели, доставка событий, API |
| `src/rel.ts`, `src/storage-ir.ts` | Реляционная модель: правила + исключения профиля + явные таблицы (с проверкой сопоставления с доменом) |
| `src/http.ts` | HTTP-маршруты из модели |
| `spec/*.scenarios.yaml` | Сценарии — источник истины |
| `src/tsp-to-ir.ts` | Сборка IR из TypeSpec + проверки модели |
| `src/check.ts` | Проверка сценариев по IR, матрица состояние × команда |
| `src/render.ts` | Markdown из сценариев |
| `src/render-model.ts`, `src/cel-text.ts` | Читаемый вид модели `out/model.md`: поля, диаграмма статусов, что можно в каждом статусе, команды с проверками и изменениями текстом, ссылки на сценарии, события, ошибки. Названия — из `@label`, описания — из `/** */` |
| `migrations/` | Миграции (`NNNN_*.sql` — после записи исходник), `snapshot.json` — модель после последней миграции, `next.yaml` — решения для следующей |
| `src/evolve.ts`, `src/ddl.ts` | План миграции и изменений API и событий по разнице снимка и модели; DDL |
| `src/schema.ts` | JSON Schema полей модели — общая для OpenAPI и AsyncAPI |
| `out/` | Сгенерировано, руками не править |

Что проверяется:

1. **TypeSpec:** ссылки на типы, статусы, ошибки, события в `@emits`.
2. **Библиотека Spec (`$onValidate`):** статус из чужого агрегата, `@to` вместе с `@branch`, неизвестная связь, команда или событие в `@branch`, все CEL-выражения (поля, значения enum, типы). Ошибки видны в редакторе с расширением TypeSpec и в `npx tsp compile tsp/billing.tsp --no-emit`.
3. **Сценарии:** образцы и `given` по инвариантам, достижимость статуса, прогон команды по модели и сравнение с `then`.
4. **Полнота:** матрица состояние × команда, покрытие веток сценариями.

## События во внешний мир

Команда пишет события в `outbox` в той же транзакции, что и данные. `pg.Relay` читает outbox по порядку,
отправляет пачку через `specrt.Publisher` и удаляет отправленное — тоже одной транзакцией.

- **Конверт** (`specrt.Envelope`) один для всех событий: `id`, `type`, `source`, `aggregate`, `aggregateId`, `time`, `data`.
- **Kafka** (`kafka.Publisher`): тема — по агрегату (`billing.invoice`; исключения — `events.topics` в профиле),
  ключ — ID агрегата, поэтому события одного агрегата приходят по порядку; заголовки `type` и `id`.
- **Хотя бы один раз:** если отправка прошла, а транзакция Relay не зафиксировалась, события уйдут повторно
  с тем же `id` — получатель отбрасывает дубли.
- **Один Relay на базу** (advisory lock): несколько экземпляров сервиса не перемешивают порядок.
- **Контракт** — `go/kafka/zz_asyncapi.json`; `npm run evolve` сравнивает его со снимком: удалено событие или поле,
  сменилась тема, новое значение enum — несовместимо (получатель может их не знать).
