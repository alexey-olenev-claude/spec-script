# Чтение: время, правила, видимость, представления

Кто что видит: агрегат по id, списки для экранов, кнопки.

## Время: момент, время команды, сроки

```tsp
closedAt?: utcDateTime;                                          // момент: timestamptz в базе, RFC 3339 в API
@effect("closedAt", "now")                                       // время команды
@effect("deadlineAt", "endOfDay(addWorkDays(date(now), 15))")    // срок — конец рабочего дня по поясу проекта
@filter("has(self.deadlineAt) && self.deadlineAt < now")         // now в представлении — время запроса
```

- **Момент в домене — строка в UTC до секунды** (`2026-11-03T07:00:00Z`): так моменты сравниваются (`<`, `==`) одинаково
  в Go, симуляторе и JSON. В базе — `timestamptz`, в API — RFC 3339: на входе принимается любой пояс
  (`2026-11-03T10:00:00+03:00`) и приводится к UTC, доли секунды отбрасываются.
- **`now`** — время команды (в представлении — запроса); одно на всю команду. В Go его дают часы сервиса (`Service.SetClock`,
  по умолчанию — системные), в сценарии — `at:` рядом с `by` (`at: 2026-11-03T10:00:00+03:00`); без `at` — одно время для всех
  сценариев (2026-01-01T09:00:00+03:00).
- **Пояс проекта** — `profile.yaml: project.timezone: Europe/Moscow` (по умолчанию UTC): `date(момент)` — дата в этом поясе,
  `endOfDay(дата)` — момент 23:59:59 этого дня. Момент с датой сравнивается только через `date()` — иначе ошибка модели.
- **Длительность** — `minutesBetween(a, b)`: полных минут от момента `a` до `b` (61 секунда — 1 минута; `b` раньше — отрицательное):
  `set: #{ overdueMinutes: "minutesBetween(self.deadlineAt, now)" }`.
- **В сценариях** моменты пишутся в любом поясе и сравниваются как моменты: `deadlineAt: 2026-11-23T23:59:59+03:00`.
- **Переход с дат:** поле `plainDate` → `utcDateTime` — `evolve` спросит правило перевода:
  `convert: { KnoCase.deadline: "(deadline + time '23:59:59') AT TIME ZONE 'Europe/Moscow'" }` в `migrations/next.yaml`.
- `input.today` остаётся; переходить на `date(now)` можно постепенно.

## Настраиваемые поля (`json`) и внешние правила

```tsp
/** Значения настраиваемых полей соответствуют профилю своей версии. */
@externalRule
op extraValid(revision: string, status: CaseStatus, extra: Record<unknown>): boolean;

model KnoCase { extra: Record<unknown>; … }

@guard("extraValid(self.fieldConfigRevisionId, self.status, input.extra)", ExtraInvalid)
@effect("extra", "merge(self.extra, input.extra)")
UpdateExtra(extra: Record<unknown>): void;
```

- **Набор значений** `Record<unknown>` — поле или параметр, состав которого задают данные: `jsonb NOT NULL` в базе,
  `map[string]any` в Go, объект в API. Пустой — `{}`. Эффекты: `"input.extra"` (заменить) или `"merge(self.extra, input.extra)"`
  (новое поверх старого, `null` удаляет ключ).
- **Ключи в правилах** — строкой: `has(self.extra.priority)`, `self.extra.priority == 'high'`. Это поля, которые модель знает
  по имени, — в конфигурации они должны быть «системными»; `check` перечисляет их в замечаниях.
- **Внешнее правило** — логическая функция, которую реализует `impl/`: `Effects.Rules` с методом
  `ExtraValid(ctx, revision string, status CaseStatus, extra map[string]any) (ok bool, why string, err error)`.
  Вызывается только целиком в `@guard` (иное — ошибка модели); отказ — ошибкой guard с пояснением `why` (в ответе API — `detail`).
  `err` — сбой самой проверки, не отказ. Нет `Effects.Rules` — ошибка `specrt.ErrRulesMissing`.
  Ключ настраиваемых полей, занятый полем модели (`storage.tables.<А>.extra`), — отказ команды `InvalidInput`
  («ключ payout_currency занят полем модели payoutCurrency»), в `given` — ошибка сценария: иначе в базе значение тихо пропало бы.
  Параметр — любое значение модели, в том числе агрегат целиком: `op caseFieldsValid(c: KnoCase, fields: string[])`,
  в порте — `c *KnoCase` (`self` и связанные агрегаты передаются без копии); аргумент — любое выражение CEL:
  `@guard("caseFieldsValid(self, (has(self.a) ? ['a'] : []) + ['b'])", FieldsMissing)`. В фабрике `self` ещё нет.
- **В сценарии** правило — заглушка: `given: { rules: { extraValid: false } }`, по умолчанию выполнено. Так же в Go-тестах
  из сценариев (`Service.SetRules`); реализацию проверяют тесты `impl/`.
- Доступность команды (`allowed`) правило не учитывает: отказ — при выполнении.

## Кто видит агрегат по id

```tsp
@readBy(Actor.Parent, Actor.Admin)
@readGuard("actor.role == 'Admin' || actor.id in self.parentIds")
model Child { ... }
```

- `@readBy` — роли; другая роль — `ActorNotAllowed` (403). `@readGuard` — условие на CEL: `self`, его связи
  (`@ref`, `@refs`, `@hasMany`), `actor.id`, `actor.role`; ложно — `NotFound` (404): чужой агрегат неотличим от несуществующего.
- Без правила — читает любой внешний участник (как раньше). `@noRead` — по id не читается (только представления).
- Go: `Service.Read<Агрегат>(ctx, actor, id)` — с правилом; `Service.Get<Агрегат>(ctx, id)` — без участника, для `impl/`.
  HTTP `GET /<агрегаты>/{id}` — через `Read`. Ответ команды — агрегат после неё (без правила чтения: её выполнил сам участник).
- Сценарий: `read: { Child: kid-1, by: Parent, as: par-1 }` → `then: { Child: { поля } }` или `then: { error: NotFound }`.
- `spec evolve`: правило — в OpenAPI (`x-read`); убрали роль или добавили/изменили условие — несовместимо, добавили роль — совместимо.

## Представления

Именованная выборка агрегатов только для чтения — для экранов и таймеров. Объявляется рядом с агрегатом:

```tsp
@views(Vaccination)
interface VaccinationViews {
  /** Прививки питомца — ближайший срок первым. */
  @label("Прививки питомца")
  @by(Actor.Owner, Actor.Receptionist, Actor.Vet, Actor.Nurse, Actor.Manager)
  @guard("actor.role != 'Owner' || pet.ownerId == actor.id", NotYourPet)
  @filter("self.petId == input.petId && self.status != 'Renewed'")
  @orderBy("dueOn")
  VaccinationsOfPet(@ref(Pet, "pet") petId: string): Vaccination[];
}
```

(ветклиника, `examples/vetclinic/tsp/vaccination.tsp`; там же — представления «кому пора» для таймеров).

- `@guard` — до выборки: `input`, `actor` и связи по параметрам (`@ref`/`@refs` на параметре); `self` нет.
- `@filter` — на каждый агрегат: `self`, его связи (`pet.*` по `self.petId`), `input`, `actor`. Нет — все.
- `@orderBy` — простые поля, `-поле` — по убыванию; необязательное поле — пустые в конце (и при убывании); последний ключ всегда `id`; строки — побайтно.
- Параметры — в строке запроса: `?archived=true`. `boolean` без `?` — нет параметра = `false`; необязательный
  (`archived?: boolean`) — нет параметра = нет значения: `@filter("!has(input.archived) || self.archived == input.archived")`
  (в Go — `*bool`, nil). Не `true`/`false` — 400.
- Результат — агрегаты целиком. Имя представления не совпадает с командами (общее пространство имён Go).
- `@page(50, 500)` — страницами: параметры `after` (курсор из прошлого ответа) и `limit` (по умолчанию 50, не больше 500),
  ответ `{ items, cursor }` (пустой `cursor` — дальше нет); `Service.X(ctx, actor, in, specrt.Page{After, Limit})`,
  целиком без страниц — `Service.XAll` (выгрузка в `impl/`). Курсор записи — `domain.XCursor(x)`.
- `@sortable("registeredOn", "deadline")` — порядок по выбору клиента (со страницами): параметр `sort=-deadline,number`
  (`specrt.Page.Sort`), нет — `@orderBy`, поле не из списка — 400; курсор помнит порядок (с другим — 400). В Postgres —
  `ORDER BY` и «после курсора» по выбранным колонкам; поле не колонкой (ключ jsonb) — страницу считает Go. Сценарий — `sort: "-deadline"`.
- **Сводка** — `@groupBy` (группы) и `@totals` (итоги), результат — список модели строки (поля — имена ключей и итогов):

  ```tsp
  model MarginByBuyerRow { buyerId?: string; tons: int64; margin: int64; revenue: int64; low: int64; avgMargin?: int64; }

  @by(Actor.Director, Actor.Employee)
  @filter("deal.stage != 'Cancelled' && deal.tradingDay >= input.from && deal.tradingDay <= input.to && (actor.role == 'Director' || deal.responsibleId == actor.id)")
  @groupBy("deal.buyerId")                                  // ключи: поле, выражение, правило, цепочка связей
  @totals(#{ tons: "sum(self.tons)", margin: "sum(self.tons * marginPerTon)", revenue: "sum(self.tons * self.salePerTon)",
    low: "count(marginPerTon < 30000)", avgMargin: "avgWeighted(marginPerTon, self.tons)" })
  MarginByBuyer(from: plainDate, to: plainDate): MarginByBuyerRow[];
  ```

  - **Ключи:** поле (`kind`), выражение над записью, её правилами и связями (`deal.buyerId`, `"band=marginPerTon < 0 ? 'lt0' : '0+'"`,
    `"has(self.requestId) ? request.consigneeId : ''"`) и отрезки даты или момента в поясе проекта — `day`, `month`, `year`,
    `week` (ISO 8601: `2026-W05`), `quarter` (`2026-Q1`): `"q=quarter(deal.tradingDay)"`. Имя ключа — `имя=…`; без него —
    имя поля, функции или последнего звена (`deal.buyerId` → `buyerId`). Пустой ключ — отдельная группа, в конце.
    Ключ-ссылка (`executorId`, `@ref(Staff)`) — в строке сводки обычной строкой (`executorId?: string`): id, как в API (табельный
    номер, число ключа или UUID у `@externalId`); сводка по ней считается в базе.
  - **Итоги:** `count()`, `count(условие)`, `sum`, `min`, `max`, `avg` — от выражения (поля, правила, произведения),
    `avgWeighted(значение, вес)` — Σ(значение × вес) / Σ вес. Средние — с точностью поля строки (`@scale`), половина
    округляется от нуля; без значений — пусто (поле строки необязательное).
  - **Где считается.** Ключи — поля (и отрезки дат), итоги — от полей, `@filter` целиком в SQL — сводка считается в базе
    (`GROUP BY`). Иначе отбор — в базе, насколько он переводится в SQL, связи — пачкой (запрос на таблицу, в том числе обратные
    `@hasMany`), правила, ключи, итоги и остаток условия — Go. Результат в симуляторе, в памяти и в Postgres — один.
  - **Скорость** (`tools/lab/go/impl/load_test.go`, `SPEC_LOAD=1`): 100 тыс. сделок за 10 лет, 1000 складов, у трети сделок —
    по два доп. расхода; сводка за год (≈ 10 тыс. сделок) по правилу, цепочке связей и обратной связи, с кварталами —
    50–60 мс, два года (со сравнением) — ≈ 110 мс (Postgres 16 в Docker, Apple M5 Pro). Без пакетного чтения обратной
    связи — 2,5 с на год.
  - Сценарий — `then: { rows: [{ buyerId: counterparty_1, tons: 24000 }] }` (указанные поля, строки — по порядку ключей);
    в читаемом виде — ключи и итоги текстом, правила — названиями.
- `@count` — счётчик: `GET …/count` → `{ count }`, `Service.XCount`. Условие целиком в SQL — `count(*)` в базе; часть только для Go
  под необязательным параметром (`!has(input.term) || <Go>`) — в базе, когда параметр не задан (решается на каждый запрос).

Генерация: метод `HomeworkRepo.ChildHomework` (кандидаты), `Service.ChildHomework(ctx, actor, in)` — участник, проверки,
фильтр и порядок; HTTP — `GET /homeworks/views/child-homework?childId=…` → `{ "items": [...] }` (только `System` — без HTTP).
Postgres проверяет `@filter` сам: сравнения полей (строки — побайтно), `has(self.поле)`, `in [...]` и `in input.список`,
`startsWith`/`endsWith`/`contains`, `lower()` (без учёта регистра, по Unicode: `self.title.lower().contains(input.q.lower())`;
в базе — ICU, `und-x-icu`), набор значений `Record<unknown>` (`self.extra.ключ`, `self.extra[input.k]` — строкой, нет ключа —
пусто; `input.k in self.extra`), `x in self.список` (массив, таблица списка, членство), условия по связанному агрегату
(ссылка, в том числе необязательная под `has` — `EXISTS`); части без `self` (`input`, `actor`, `now`, `has(input.x)`) считает Go и передаёт параметром —
необязательные фильтры `(!has(input.status) || self.status == input.status)` и права `self.executorId == actor.id` идут
в базу. Сколько переведено — в комментарии к методу в `go/pg/zz_store.go` («всё условие» / «часть условия»); остальное
(макросы `exists`, функции дат над полями) проверяет только Go. Фильтр целиком всегда проверяется в Go, поэтому в памяти
и в Postgres результат одинаковый. Страница — `ORDER BY … LIMIT` с условием «после курсора»; агрегаты выборки и связанные
с ними читаются пачкой (запрос на таблицу), а не по одному.

Сценарий запроса — `query` вместо `when`; `then` — id по порядку или отказ (страница — `limit`, `after: <id последней записи>`, `then: { ids, more }`; счётчик — `count: true`, `then: { count: N }`):

```yaml
- id: parent/list
  section: parent
  title: Родитель видит задания ребёнка
  given:
    Child: { status: NoDraft }
    Homework: [{ id: hw-1, status: Upcoming }, { id: hw-2, status: Deleted }]
  query:
    ChildHomework: { childId: kid-1 }
    by: Parent
    as: par-1
  then:
    ids: [hw-1]          # [] — пусто; или error: NotLinked
```

`specscript check` предупреждает о представлениях без сценария и без сценария отказа на каждую `@guard`.
`specscript evolve`: новое представление — совместимое изменение API; удалённое, новый обязательный параметр,
удалённый параметр, смена типа — несовместимые.

## Какие команды доступны (allowed)

`api: { allowed: true }` в профиле — у представления агрегата (`GET /<агрегаты>/{id}`, ответ команды, представления
без проекции) поле `allowed`: команды этого агрегата, которые участник запроса может вызвать сейчас. Экрану не нужно
повторять матрицу (`if status === ...`): кнопка — `h.allowed.includes('Confirm')`; в OpenAPI — enum имён команд
(в TS — объединение строк).

- Считается в домене (`Service.Allowed<Агрегат>(ctx, actor, xs...)`) теми же проверками, что у команды: роль (`@by`),
  статус (`@from`; запрещённые и конечные — нет), `@guard` без параметров команды. Связанного агрегата нет — команды нет.
- В списке — команды с HTTP-маршрутом (и `@httpImpl`), кроме фабрик, `System`-only, внутренних и таймеров.
- Проверки с `input.*` и связью по параметру — только при вызове. Те из них, что смотрят и на состояние
  (`input.parentId in self.confirmedBy`), отмечены в `out/model.md`: «кнопка может показаться, а команда — отказать».
- Тесты сценариев проверяют свойство: команда прошла — она была в `allowed` до вызова; отказ по роли или статусу —
  её там не было.
- Проекции (`@project`) поля `allowed` не получают.
