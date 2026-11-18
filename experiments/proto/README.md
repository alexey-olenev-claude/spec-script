# Прототип: модель на TypeSpec + сценарии + проверка

```bash
npm install
npm run check    # tsp/billing.tsp -> out/model.ir.json, затем проверка всех spec/*.scenarios.yaml
npm run render   # spec/*.scenarios.yaml -> out/*.scenarios.md
npm run ir       # только сборка IR
npm run gen:go   # IR + сценарии -> go/domain/zz_*.go, go/tests/zz_*_test.go
npm run test:go  # генерация + go test (сценарии прогоняются на настоящем Go-коде)
```

Go-часть (`go/`):

| Где | Кто пишет | Что |
| --- | --- | --- |
| `go/domain/zz_*.go` | эмиттер | типы, ошибки, порты, команды (статусы, проверки, ветки, события, транзакции), хранилище в памяти |
| `go/tests/zz_scenarios_test.go` | эмиттер | по тесту на каждый сценарий |
| `go/impl/` | агент | эффекты: что команда меняет в данных (`InvoiceEffects`) |
| `go/specrt/`, `go/tests/harness_test.go` | один раз руками | рантайм (CEL, ошибки, события) и помощники тестов |

| Где | Что |
| --- | --- |
| `tsp/lib/spec.tsp`, `spec.js` | Язык: декораторы `@aggregate`, `@from`, `@branch`, … |
| `tsp/billing.tsp` | Модель: Счёт, Платёж, Возврат |
| `spec/*.scenarios.yaml` | Сценарии — источник истины |
| `src/tsp-to-ir.ts` | Сборка IR из TypeSpec + проверки модели |
| `src/check.ts` | Проверка сценариев по IR, матрица состояние × команда |
| `src/render.ts` | Markdown из сценариев |
| `out/` | Сгенерировано, руками не править |

Что проверяется:

1. **TypeSpec:** ссылки на типы, статусы, ошибки, события в `@emits`.
2. **Библиотека Spec (`$onValidate`):** статус из чужого агрегата, `@to` вместе с `@branch`, неизвестная связь, команда или событие в `@branch`, все CEL-выражения (поля, значения enum, типы). Ошибки видны в редакторе с расширением TypeSpec и в `npx tsp compile tsp/billing.tsp --no-emit`.
3. **Сценарии:** образцы и `given` по инвариантам, достижимость статуса, прогон команды по модели и сравнение с `then`.
4. **Полнота:** матрица состояние × команда, покрытие веток сценариями.
