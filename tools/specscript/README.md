# SpecScript — инструменты

Сценарии (YAML) + модель (TypeSpec + CEL) → детерминированный Go, читаемый вид для людей, миграции и контракты.
Проект на этих инструментах — например, `examples/billing/`.

**Содержание.** Устройство: [проект](#проект) · [команды](#команды-из-корня-проекта-npx-specscript--или-npm-run-) · [что где](#что-где) · [плагин](#плагин-claude-code-и-opencode). Язык по темам:

- **Агрегат и команды:** [Кто выполняет команду](#кто-выполняет-команду) · [Создание без родителя](#создание-без-родителя-фабрика) · [Команды в конечном статусе](#команды-в-конечном-статусе) · [Уникальность](#уникальность) · [Неудаляемые записи](#неудаляемые-записи) · [Читаемость модели](#читаемость-модели-правила-ограничения-параметров-вызовы-по-условию)
- **Связи между агрегатами:** [Связь «один ко многим»](#связь-один-ко-многим) · [Обратная связь и проекции](#обратная-связь-и-проекции) · [Необязательная связь и `null`](#необязательная-связь-в-ветке-и--с-null)
- **Выражения (CEL):** [Строки в CEL](#строки-в-cel) · [Рабочие дни](#рабочие-дни-производственный-календарь) · [Время](#время-момент-время-команды-сроки) · [Настраиваемые поля и внешние правила](#настраиваемые-поля-json-и-внешние-правила)
- **Чтение:** [Кто видит агрегат по id](#кто-видит-агрегат-по-id) · [Представления](#представления) · [Какие команды доступны](#какие-команды-доступны-allowed)
- **События и уведомления:** [Журнал действий](#журнал-действий) · [Уведомления участникам](#уведомления-участникам) · [Фоновая работа и события внутри процесса](#фоновая-работа-и-события-внутри-процесса) · [События во внешний мир](#события-во-внешний-мир)
- **HTTP и хранилище в impl/:** [HTTP делает impl/](#http-делает-impl) · [Маршруты в mux проекта](#маршруты-в-mux-проекта) · [База по регламенту](#база-по-регламенту-схема-имена-служебные-колонки-комментарии) · [Ключи](#ключи-числовые-uuid-свой-ключ-суррогатный-ключ) · [id в сценариях](#id-в-сценариях-и-образцах-агрегат_число) · [Номер из последовательности](#номер-для-людей-из-последовательности-number) · [Переходы проекта](#переходы-проекта-specscript-migrate) · [Членство](#членство-несколько-списков-агрегата-в-паре-связующих-таблиц) · [Часть полей в отдельной таблице](#часть-полей-агрегата--в-отдельной-таблице-один-к-одному) · [Справочники](#справочники) · [Ограничения и индексы](#ограничения-и-индексы-базы-в-модели) · [SQL-дополнения](#sql-дополнения-к-схеме-storagesql) · [Таблицы impl/](#таблицы-impl)

## Проект

```
profile.yaml              project: { name, module, model } + хранилище, события, API
spec/*.scenarios.yaml     сценарии — источник истины для поведения
tsp/*.tsp                 модель; первая строка — import "@specdev/specscript";
migrations/               миграции схемы и снимок модели (specscript evolve --write)
go/go.mod                 модуль проекта; require + replace specdev/specscript => ../node_modules/@specdev/specscript/runtime (в разработке инструментов — <tools/specscript>/runtime)
go/impl/                  единственный Go-код, который пишется руками (агентом)
out/, go/*/zz_*           сгенерировано — не править
package.json              devDependencies: "@specdev/specscript": версия инструментов — "github:…#npm-vX.Y.Z" (в разработке инструментов — "file:<tools/specscript>")
```

Пояс проекта для `date()` и `endOfDay()` — `project.timezone: Europe/Moscow` (по умолчанию UTC).
Go-код — в каталоге `go/`; другой — `project.goDir: kno-service` в профиле (новый проект: `specscript init … --go-dir kno-service`).
При переносе каталога путь `replace` в `go.mod` поправьте вручную: он относительный.

## Команды (из корня проекта, `npx specscript …` или `npm run …`)

```bash
specscript ir                    # модель -> out/model.ir.json (ошибки модели — здесь)
specscript check                 # + проверка сценариев, матрица состояние × команда
specscript render                # out/README.md → model.md, scenarios.md, schema.md, api.md — читаемый вид
specscript gen                   # go/domain, go/tests, go/pg, go/api, go/kafka (zz_*)
specscript evolve                # что изменилось со времени последней миграции: SQL, API, события
specscript evolve --write <имя>  # записать migrations/NNNN_<имя>.sql и снимок
specscript verify [--ci]         # всё: сценарии напрямую, через HTTP, на Postgres и Kafka в Docker; детерминизм
```

Postgres и Kafka для тестов: `scripts/pg.sh`, `scripts/kafka.sh` (печатают `SPEC_PG_URL`, `SPEC_KAFKA_BROKERS`; `stop` — убрать; `pg.sh clean` — удалить базы проектов, которыми никто не пользуется).
Контейнер Postgres общий, база в нём — своя у каждого проекта (по каталогу): проверки разных проектов идут одновременно.
Тесты самих инструментов: `npm test` (здесь; Relay — с `SPEC_PG_URL`).

## Что где

| Где | Что |
| --- | --- |
| `bin/specscript.ts` | Команда `specscript` |
| `tsp/specscript.tsp`, `tsp/storage.tsp`, `tsp/specscript.js` | Язык: `@aggregate`, `@from`, `@branch`, `@label`, …; явные таблицы `SpecScript.Storage` |
| `src/tsp-to-ir.ts`, `src/ir.ts` | Сборка IR из TypeSpec + проверки модели |
| `src/check.ts`, `src/lib.ts` | Проверка сценариев по IR, матрица состояние × команда |
| `src/render.ts`, `src/render-model.ts`, `src/cel-text.ts`, `src/labels.ts` | Читаемый вид: сценарии «Дано / Когда / Тогда», модель с диаграммой и матрицей; CEL — текстом; названия — `@label` |
| `src/emit-go.ts` и части (`go-ctx.ts`, `emit-go-notify.ts`, `emit-go-memstore.ts`, `emit-go-tests.ts`), `src/cel-go.ts` | Go: типы, команды, порты, уведомления, хранилище в памяти, тесты из сценариев; CEL → Go |
| `src/emit-pg.ts`, `src/rel.ts`, `src/storage-ir.ts`, `src/ddl.ts`, `src/sql-filter.ts` | Postgres: реляционная модель, схема, репозитории, outbox; `@filter` → WHERE |
| `src/emit-http.ts`, `src/http.ts` | HTTP: DTO, маршруты, OpenAPI |
| `src/emit-events.ts`, `src/events.ts`, `src/schema.ts` | События: темы Kafka, AsyncAPI; JSON Schema — общая с OpenAPI |
| `src/evolve.ts` | План миграции и изменений API и событий по разнице снимка и модели |
| `src/templates.ts`, `templates/go/` | Общий Go-код проекта, от модели не зависит: помощники тестов, обёртки над `runtime` |
| `runtime/` | Go-модуль `specdev/specscript`: `specrt` (ошибки, события, конверт, HTTP), `pgrt` (Relay, миграции), `kafkart` |
| `scripts/verify.sh` | `specscript verify` |

Что проверяется:

1. **TypeSpec:** ссылки на типы, статусы, ошибки, события в `@emits`.
2. **Библиотека SpecScript (`$onValidate`):** статус из чужого агрегата, `@to` вместе с `@branch`, неизвестная связь, команда или событие в `@branch`, все CEL-выражения (поля, значения enum, типы). Ошибки видны в `specscript ir` (и в редакторе с расширением TypeSpec).
3. **Сценарии:** образцы и `given` по инвариантам, достижимость статуса, прогон команды по модели и сравнение с `then`.
4. **Полнота:** матрица состояние × команда, покрытие веток сценариями.

## Плагин Claude Code и OpenCode

`tools/specscript` — это и плагин `specscript` для двух агентов, со скиллами нового проекта и изменения требований:

- **Claude Code** (`.claude-plugin/plugin.json`): скиллы `specscript:new`, `specscript:change`. Каталог плагинов `spec-dev` —
  `.claude-plugin/marketplace.json` в корне репозитория.
- **OpenCode** (`server.ts` → `opencode/plugin.ts`): скиллы и команды `specscript-new`, `specscript-change`. Тексты — те же
  `skills/<имя>/SKILL.md`; при загрузке `opencode/skills.ts` подставляет путь к плагину и имена через дефис.

```
claude plugin marketplace add <путь к spec-dev>
claude plugin install specscript@spec-dev
```

```jsonc
// OpenCode: ~/.config/opencode/opencode.jsonc
{ "plugins": ["<путь к spec-dev>/tools/specscript"] }
```

Так подключается рабочая копия (разработка инструментов). Установка конкретной версии — плагина и пакета в проект, переход на новую
версию и выпуск (`scripts/release.sh`) — в [README репозитория](../../README.md#версии).

Плагин из локального каталога читается прямо из `tools/specscript`: правки скиллов действуют с новой сессии или после `/reload-plugins`
(в OpenCode — `/reload`). Новый проект (`specscript init`) получает правила `AGENTS.md` и `CLAUDE.md` со ссылкой на них — для обоих агентов.
Проекты ссылаются на ту же рабочую копию (`file:` в `package.json`, `replace` в `go.mod`).

# Агрегат и команды

Кто выполняет, что разрешено в каком статусе, как создаётся агрегат и что в нём нельзя.

## Кто выполняет команду

`@by` задаёт роли. Если правило зависит от того, кто именно действует (автор, связанный родитель), —
`actor.id` в CEL: `@guard("actor.id == self.authorId", NotAuthor)`, `@guard("actor.id in child.parentIds", NotLinked)`.
В сценарии — `as:` рядом с `by:` (`by: Parent`, `as: par-1`). В Go — `domain.Actor{Role, ID}`
(`domain.ActorSystem` и т. п. — без ID), по HTTP — заголовки `X-Actor` (роль) и `X-Actor-Id`.
Прототип доверяет заголовкам; в продакшене их ставит шлюз после аутентификации.

Списки в CEL: `self.ids + [actor.id]`, `self.ids.filter(p, p != input.parentId)`, `x in self.ids`.
Литерал пишется по типу места: в поле `roles: Actor[]` — `"['Admin', 'Parent']"`, в том числе в ветках
`"input.alsoParent ? ['Admin', 'Parent'] : ['Admin']"` (значения проверяются по enum).

Связь по параметру — `@ref` на параметре любой команды: `LinkParent(@ref(Account, "parent") parentId: string)`
с `@guard("'Parent' in parent.roles", NotAParent)`. Агрегат читается в той же транзакции до проверок;
нет такого — `NotFound` (404). В сценарии связанный агрегат — в `given`, иначе `then: { error: NotFound }`.
Необязательный параметр (`@ref(SchoolTask, "previous") previousId?: string`) — связь только под `has()`:
`@guard("!has(input.previousId) || previous.childId == input.childId", NotSameLesson)`; в Go — указатель, nil без параметра.
По связи параметра можно вызвать команду: `invokes: "file.Detach"`.

Несколько вызовов в одной ветке — списком, по порядку, в той же транзакции (ошибка любого откатывает всё):
`@branch(#{ invokes: #[#{ command: "stage.Count" }, #{ command: "kid.Notify", args: #{ text: "self.title" } }], ... })`.

Ответ команды, которая создала агрегат (`creates` — свой или в вызванной команде, если тип один), — 201,
`Location` созданного и его представление; не создала в этот раз — 200 и представление самой команды.

Сценарий без параметра команды: список — пустой, строка/число — нулевое значение (как в Go);
необязательный — отсутствует (`has(input.x)` ложно). Ошибка вычисления — `✖` этого сценария, остальные проверяются.

Встроенные ошибки в `then.error` (в Go — `specrt.Err…`): `NotFound`, `AlreadyExists`, `ActorNotAllowed`
(участник не из `@by` — сценарий отказа), `InvalidInput`, `Conflict`, `PreconditionFailed`, `Unauthenticated`;
остальные — `@error` модели (`spec check` проверяет имя).

По HTTP участника по умолчанию дают заголовки (`api.HeaderActor`). Свой способ — хук:
`api.New(svc, api.WithActor(func(r *http.Request, allowed []domain.Role) (domain.Actor, error) {...}))`
(или `api.Routes(mux, svc, api.WithActor(...))` — см. «Маршруты в mux проекта»).
`allowed` — роли из `@by` операции (для `GET /<агрегаты>/{id}` — все внешние): пользователю с ролями Admin и Parent
хук выбирает подходящую. Ошибка модели из хука — как есть (`specrt.ErrUnauthenticated` — 401,
`specrt.ErrActorNotAllowed` — 403), прочие (хранилище сессий недоступно) — 500; роль не из `allowed` — 403 (проверяет сервис).

Как клиент передаёт участника, OpenAPI (`go/api/zz_openapi.json`) узнаёт из профиля:

```yaml
api:
  kind: http
  actor: session            # headers — по умолчанию: X-Actor (обязательный) и X-Actor-Id в каждой операции
  session: { cookie: hs_session, roleHeader: X-Act-As }   # roleHeader — необязательно
```

При `actor: session` в операциях нет X-Actor / X-Actor-Id; `components.securitySchemes.session` — `apiKey in: cookie`
с именем `session.cookie`, глобальный `security`; если задан `roleHeader` — в каждой операции необязательный заголовок
с enum внешних ролей («от какой роли действует учётная запись с несколькими ролями»). «Кто может», 401/403 — как раньше.
Сгенерированный Go не меняется: сессию читает хук `api.WithActor` в `main`, тесты по-прежнему ходят заголовками.
`spec evolve`: смена `actor` — несовместимое изменение API («способ передать участника изменился»).

## Создание без родителя (фабрика)

`@factory` — команда создаёт агрегат своего вида; существующий не нужен (self нет, нет `@from`):

```tsp
@commands(Account)
interface AccountCommands {
  @factory                                   // @factory(#{ id: "input.login" }) — id из параметров
  @by(Actor.Admin)
  @guard("size(input.login) > 0", LoginRequired)
  @branch(#{ when: "'Student' in input.roles", set: #{ login: "input.login", roles: "input.roles" }, emits: #["AccountCreated"],
             creates: #{ aggregate: "Child", status: ChildStatus.NoDraft, id: "self.id", emits: #["ChildCreated"] } })
  @branch(#{ set: #{ login: "input.login", roles: "input.roles" }, emits: #["AccountCreated"] })
  CreateAccount(login: string, roles: Actor[]): void;
}
```

- В `@guard`, `when`, `set` — `input`, `actor` и связи по параметрам (`@ref(Child, "child") childId: string`).
  `creates` в ветке фабрики видит `self` — новый агрегат после `set` (`id: "self.id"` — тот же id).
- Статус — `to` ветки или `@to`, иначе `@initial`. Поля без `set` — нулевые, списки — пустые.
- id — `IDs.New` (в сценариях и тестах `account-new`) или `@factory(#{ id: CEL })`; занят — `AlreadyExists` (HTTP 409).
- Go: `Service.CreateAccount(ctx, actor, in)` → `Outcome.Created` (созданный фабрикой — первый). HTTP: `POST /accounts` → 201 + `Location`;
  если фабрик с HTTP несколько — `POST /accounts/<имя>` (`CreateAccount` → `/accounts/create`; смена пути — несовместимое изменение API).
- Сценарий: `given` может быть пустым; в `then.created` — все созданные: `{ Account: {...}, Child: {...} }`.
- Матрица: у фабрики нет строки статуса — `specscript check` показывает её отдельно («Создание Account»).
- `creates` у любой команды: `link` (ссылка на создателя) — необязательно, `id` — CEL для id нового.
  `creates.when` — создать по условию: у обычной команды условие видит состояние до команды, у фабрики — новый агрегат
  после `set` (`when: "has(self.previousId)"`).
  `backlink: "поле"` — id нового записывается в поле создателя (`string` или `@ref`; поле-список — дополняется):
  так ссылаются на созданного, когда id выдаёт база (`storage.keys: bigint`) и собрать его выражением нельзя.

Enum ролей (`@by`) можно использовать и как тип поля (`roles: Actor[]`): в Go это `domain.Role`.

## Команды в конечном статусе

Конечный статус (`@terminal`) — из него нет переходов, и любая команда там отказывает `@terminalError`. Исключение —
команда, у которой конечный статус явно в `@from`: она в нём разрешена без смены статуса (постконтроль закрытой заявки):

```tsp
@from(CaseStatus.Open, CaseStatus.Closed)
@keepStatus
@effect("classification", "input.classification")
Classify(classification: Classification): void;
```

Остальным командам ничего дописывать не нужно — они по-прежнему отказывают в закрытой. Переход из конечного — только
в другое конечное (архив):

```tsp
@terminal(CaseStatus.Closed, CaseStatus.Archived)
…
@from(CaseStatus.Closed)
@to(CaseStatus.Archived)
Archive(): void;
```

Вернуть из конечного в работу (в не конечный статус) — ошибка модели. Достижимы и статусы, в которых агрегат создают (`creates.status`, ветки фабрики), а не только `@initial`.

## Уникальность

`@unique(LoginTaken) login: string` — значение не повторяется среди всех агрегатов вида; иначе ошибка модели.
Проверяется при каждой записи — создании и любой команде, которая меняет поле. MemStore проверяет сам, Postgres —
уникальным индексом (`accounts_login_key`); нарушение — `LoginTaken` (422), а не 500; две одновременные записи —
одна проходит, другая получает ошибку (`go/pg/zz_unique_test.go`). Сценарий — `given` с агрегатом с тем же значением
→ `then: { error: LoginTaken }`. `specscript evolve`: на новой таблице индекс создаётся сразу, на таблице с данными —
только с решением `unique: [Account.login]` в `migrations/next.yaml` (повторы — убрать в `sql`).

## Неудаляемые записи

`@noDelete` на агрегате — записи не удаляются (материалы дела, журналы). Команды удаления в модели и так нет; запрет — в самой
базе: триггеры `specscript_no_delete` и `specscript_no_truncate` на таблице агрегата отказывают на `DELETE` и `TRUNCATE`
(и из `impl/`, и вручную). Добавили `@noDelete` — `specscript evolve` пишет миграцию с триггерами; сняли — только по решению
`allowDelete: [Агрегат]` в `migrations/next.yaml`. Тест миграций сравнивает и триггеры.

## Читаемость модели: правила, ограничения параметров, вызовы по условию

Три конструкции, чтобы исходник `.tsp` читался, а не только `out/model.md`.

**Именованное условие — `@rule`** (на агрегате). Условие, которое повторяется или длинное, пишется один раз:

```tsp
@rule("linkedParent", "actor.id in child.parentIds", "связанный родитель")
@rule("stageOpen", "child.stages.exists(s, …)", "этап задания открыт")
model Homework { … }

@guard("linkedParent", NotLinked)                 // вместо выражения — имя
@guard("linkedParent && !self.credited", …)       // и внутри выражений
```

Имя подставляется как `(выражение)` во всех CEL агрегата (`@guard`, `when`, `set`, `@filter`, `@project`, `@readGuard`,
в других правилах); доступно то же, что в месте использования. В `out/model.md` — раздел «Правила», а в командах —
название правила со ссылкой. Симулятор, Go и SQL получают уже развёрнутое выражение — поведение то же, что без правила.

**Ограничения параметров команды** — проверки ввода на самом параметре, а не в списке `@guard`
(у параметров представления — то же самое, включая нормализацию: до `@guard` и `@filter`):

```tsp
AddAttachment(
  @nonEmpty(FieldsRequired) name: string,
  @atLeast(1, EmptyFile) @atMost(5242880, FileTooLarge) size: int64,
  @oneOf(#["application/pdf", "image/png"], UnsupportedFileType) contentType: string,
  @atMost(10, TooManyLinks) @matches("^https?://[^ ]+$", BadLink) links: string[],
): void;
```

| Декоратор | Строка | Число | Список |
| --- | --- | --- | --- |
| `@nonEmpty(E)` | есть символы после `trim()` | — | есть элементы |
| `@atMost(n, E)`, `@atLeast(n, E)` | символов | значение | элементов |
| `@matches(re, E)` | RE2 (пишите `^…$`) | — | каждый элемент (строки) |
| `@oneOf(#[…], E)` | одно из значений | одно из значений | — |

`@oneOf` у параметра-перечисления сужает его значения: `@oneOf(#[Actor.Parent, Actor.Student], BadRole) role: Actor`.

Нарушение — указанная ошибка модели (422), как у `@guard`. Проверяются **до** `@guard` (сначала форма ввода, потом
правила бизнеса; роль и статус — ещё раньше), по порядку параметров: порядок параметров задаёт, какая ошибка будет
первой. Необязательный параметр — только если передан (`null` в сценарии — то же, что не передан).

**Нормализация параметра** — `@trim`, `@lowerAscii` на строковом параметре, до всех проверок: дальше (ограничения,
`@guard`, `when`, `set`, события) `input.<имя>` уже нормализованный — выражение не повторяется в проверке и в `set`:

```tsp
CreateAccount(@trim @lowerAscii @matches("^[a-z0-9._-]{3,32}$", BadLogin) login: string,
              @trim @nonEmpty(NameRequired) name: string): void;
@branch(#{ set: #{ login: "input.login", name: "input.name" } })
```

У нормализуемого параметра `pattern` и `maxLength` в OpenAPI не выдаются (клиент шлёт «  Masha », сервер приводит сам);
в описании свойства — что именно делает сервер.
В `out/model.md` ограничения стоят у параметра, а в «Проверках» остаются правила бизнеса. В OpenAPI — ограничения
схемы запроса (`minLength`, `maximum`, `pattern`, `maxItems`, `enum`): клиент может проверить до отправки;
для `specscript evolve` это совместимое изменение («ограничения ввода изменились»), в том числе сужение перечисления через `@oneOf`.

**Вызов по условию и общие эффекты** — чтобы независимые «если» не размножали ветки:

```tsp
@branch(#{ to: HomeworkStatus.Deleted, set: #{ attachmentIds: "[]" }, emits: #["HomeworkRemoved"],
           invokes: #[#{ command: "child.RemoveFromStage", when: "self.published", args: #{ homeworkId: "self.id" } },
                      #{ command: "school.HomeworkDeleted", when: "has(self.schoolTaskId)" }] })
```

`when` вызова считается по состоянию до команды; `has(...)` в нём разрешает необязательную связь.
Так же — создание по условию: `creates: #{ when: "self.published && stageOpen", aggregate: "Message", … }`
(события `creates.emits` — только если создан). `@creates` на команде вместе с `@branch` — общий для всех веток.
`@effect` и `@emits` вместе с `@branch` — общие для всех веток (в ветке остаётся только то, чем она отличается):

```tsp
@effect("confirmedBy", "self.confirmedBy.filter(p, p != input.parentId)")
@emits(ConfirmationCancelled)
@branch(#{ when: "size(self.confirmedBy) > 1" })
@branch(#{ when: "self.studentMarked", to: HomeworkStatus.AwaitingReview })
@branch(#{ to: HomeworkStatus.Upcoming })
```

Большую модель делите на файлы по агрегатам (`tsp/homework.tsp`, `tsp/child.tsp`, в `main.tsp` — `import`): так читается diff.

# Связи между агрегатами

Ссылки, списки ссылок и обратные связи — в CEL они видны по имени связи.

## Связь «один ко многим»

`@refs(Homework, "draftHomeworks") draftHomeworkIds: string[]` — на поле агрегата или параметре команды.
В CEL `draftHomeworks` — список агрегатов: `selected.all(h, !h.published)`,
`draftHomeworks.filter(h, size(h.confirmedBy) > 0).map(h, h.id)`.
`invokesEach: "draftHomeworks.Publish"` в `@branch` — команда каждого из них в той же транзакции; список берётся по состоянию
до команды. С условием и параметрами — та же запись, что у вызова в `invokes` (в CEL `item` — текущий агрегат):
`invokesEach: #{ command: "subTasks.WithdrawWithCase", when: "item.status in ['New', 'InProgress']", args: #{ … } }`.
Несколько — списком: `invokesEach: #[#{ command: "subTasks.Cancel", when: … }, #{ command: "drafts.Withdraw" }]`.
Работает и по `@hasMany` (агрегаты, которые ссылаются на этот): у подзадачи остаются обычные конечные статусы, а список id
в заявке не нужен. Прежняя запись (`eachArgs`, `eachWhen` рядом со строкой) тоже работает.
В хранилище — дочерняя таблица без внешнего ключа (список перезаписывается целиком; ссылки проверяет модель).

В сценарии несколько агрегатов одного вида — списком: `Homework: [{ id: hw-2 }, { id: hw-3 }]`;
команда — над первым или над `on: hw-3`; в `then` — по `id` или по порядку в `given`.
Ячейка матрицы засчитывается и тогда, когда команду вызвала другая команда; команде, которая не зависит
от статуса (из всех незавершённых, статус не меняет и не читает), достаточно одного сценария.

## Обратная связь и проекции

`@hasMany("homeworks", Homework, "childId")` у Child — задания ребёнка (у которых `childId` = id; поле-список —
«содержит id»). Только для чтения: `@filter`, `@project`, `@readGuard` и команды — `@guard`, `when`, `set`, `args` у `invokes`,
`creates.set` (по состоянию до команды, в той же транзакции; в фабрике — нет: агрегата ещё нет). Менять связанные агрегаты —
их командами (`invokes`, `invokesEach`). Хранилище ищет по колонке (индекс ссылки) или по дочерней таблице списка
(индекс по значению). В сценарии связанные агрегаты — из `given`, по порядку id.

Связь читается и как поле значения — у элемента списка и у связанного агрегата; связанное подгружается по ходу вычисления
(в Go — в той же транзакции, один раз на id):

```tsp
@readGuard("subTasks.exists(t, actor.id in t.unit.headIds)")          // подзадача → её подразделение
@notify(#{ to: "kase.subTasks.filter(t, t.status != 'Done').map(t, t.executorId)", text: "…" })   // заявка события → её подзадачи
```

Так пишутся правила чтения, проверки команд, `@filter`/`@project` и `@notify` (в `to` пустые получатели пропускаются).
В `@derived` и `@invariant` связей нет — они вычисляются без хранилища; «вычисляемое по связям» — выражением там, где оно нужно,
или `@rule`. В сценарии связанные агрегаты — в `given`.

```tsp
@hasMany("wishes", Wish, "childId")
@rule("spent", "sum(wishes.filter(w, w.status in ['Pending', 'Granted']).map(w, w.price))")
model Child { … }

@guard("stars - spent >= reward.price", NotEnoughStars)   // в команде Child
```

Проекция — представление, которое отдаёт не агрегат, а модель с полями на CEL:

```tsp
model JourneyStage { n: int64; text: string; done: int64; total: int64; }
model Journey { stages: JourneyStage[]; hiddenAhead: boolean; }

@views(Child)
interface ChildScreens {
  @by(Actor.Student) @guard("actor.id == input.childId", NotOwnHomework)
  @filter("self.id == input.childId")
  @project(#{
    stages: "self.stages.filter(s, <открыт>).map(s, {'n': s.n, 'text': s.text, 'done': size(...), 'total': size(s.homeworkIds)})",
    hiddenAhead: "self.stages.exists(s, !<открыт>)",
  })
  StudentJourney(childId: string): Journey[];
}
```

- Структура — литерал словаря `{'поле': значение}`; тип — по месту (поле проекции, элемент `map`, элемент списка в `set`,
  `args`, `eachArgs`: `attachments: "self.attachments + [{'id': input.fileId, 'name': input.name}]"`), поля проверяются.
- Списки: `xs[i]` (вне границ в Go — нулевое значение; пишите `size(xs) > i ? xs[i].name : ''`).
- Даты: `addDays(дата, n)` — на n дней позже, `-13` — раньше: «за 14 дней, включая сегодня» — `h.completedOn >= addDays(input.today, -13)`.
- Go: тип проекции в `domain`, `Service.StudentJourney` → `[]Journey`; HTTP — `{ "items": [JourneyView...] }`.
- Сценарий: `then: { items: [{ поля }, ...] }` — по порядку; у каждого элемента сравниваются указанные поля, и в списках объектов
  внутри элемента — тоже только указанные (длина списка — строго): новое поле проекции не требует править старые ожидания.

## Необязательная связь в ветке и `?:` с `null`

`has()` в `when` ветки, `creates` и вызова открывает необязательные связи и значения в `set`, `creates.set` и `args`:

```tsp
@branch(#{ when: "has(input.subTaskId)", creates: #{ …, set: #{ unitId: "subTask.unitId" } } })
@creates(Material, …, #{ set: #{ unitId: "has(input.subTaskId) ? subTask.unitId : null" } })   // null — поля нет
```

В `?:` ветка `null` или необязательное значение делает результат необязательным — для необязательного поля.
Другая ветка может быть и литералом значения перечисления: `@effect("disputeDocument", "input.kind == 'Odu' ? 'Request' : null")`.

# Выражения (CEL)

Что кроме стандартного CEL доступно в выражениях модели — одинаково в симуляторе и в Go.

## Строки в CEL

| CEL | Что | Go |
| --- | --- | --- |
| `s.trim()` | без пробельных символов по краям (Unicode, как `unicode.IsSpace`) | `strings.TrimSpace` |
| `s.lowerAscii()` | нижний регистр только A–Z; кириллица и прочее — как есть | `specrt.LowerASCII` |
| `s.matches('^[a-z0-9._-]{3,32}$')` | совпадение в любом месте строки (якоря — `^…$`) | `specrt.Matches` (RE2) |
| `s.startsWith(x)`, `s.endsWith(x)`, `s.contains(x)` | начало, конец, подстрока | `strings.HasPrefix` / `HasSuffix` / `Contains` |
| `size(s)` | число символов, а не байтов | `utf8.RuneCountInString` |
| `a + ' и ' + b` | склейка строк (даты — тоже строки) | `a + " и " + b` |
| `string(n)` | число (или bool) строкой: `'(' + string(event.price) + '★)'` | `strconv.FormatInt(n, 10)` |

В читаемом виде склейка с литералом — шаблон: `"`родитель.имя`: работа принята — «`название`»"`.

`matches` — только литерал; выражение проверяется в модели на общее подмножество Go RE2 и JS (симулятор):
без просмотра вперёд/назад, обратных ссылок, флагов `(?i)`, `\s`, `\u`/`\x`/`\p{…}`. Нормализация — в `set`:
`login: "input.login.trim().lowerAscii()"`; тогда `@unique` сравнивает уже нормализованные значения.

## Рабочие дни (производственный календарь)

Сроки в рабочих днях считаются по календарю, который ведёт администратор: это обычный агрегат с `@workCalendar`,
один на год (id — год строкой), поля `holidays` (нерабочие дни) и `workdays` (рабочие субботы и воскресенья).
Остальные дни: понедельник–пятница — рабочие, суббота и воскресенье — нет.

```tsp
@aggregate @workCalendar @initial(CalendarStatus.Active) @terminal()
model WorkCalendar { id: string; @status status: CalendarStatus; holidays: plainDate[]; workdays: plainDate[]; }

@effect("deadline", "addWorkDays(input.registeredOn, 15)")                      // срок — 15 рабочих дней
@filter("has(self.deadline) && workDaysBetween(input.today, self.deadline) <= 3")  // срочные
```

- `addWorkDays(дата, n)` — дата через n рабочих дней (n < 0 — раньше); `workDaysBetween(a, b)` — рабочих дней после `a`
  до `b` включительно (b раньше a — со знаком минус). Только в командах и представлениях: календарь читается в их транзакции
  (без блокировки строки). Одинаково в симуляторе и в Go.
- Нужного года нет — команда или представление отказывает ошибкой `NoWorkCalendar` (HTTP 422), а не считает выходными
  только субботу и воскресенье. В сценарии календарь — в `given` (`WorkCalendar: { id: "2026", holidays: [...] }`),
  отказ — `then: { error: NoWorkCalendar }`.
- В читаемом виде: «*дата регистрации* + 15 рабочих дней», «рабочих дней с *сегодня* по `срок` ≤ 3».

# Чтение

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
@views(Homework)
interface HomeworkViews {
  /** Задания ребёнка для связанного родителя. */
  @label("Задания ребёнка")
  @by(Actor.Parent)
  @guard("actor.id in child.parentIds", NotLinked)
  @filter("self.childId == input.childId && self.status != 'Deleted'")
  @orderBy("dueDate", "-title")
  ChildHomework(@ref(Child, "child") childId: string): Homework[];
}
```

- `@guard` — до выборки: `input`, `actor` и связи по параметрам (`@ref`/`@refs` на параметре); `self` нет.
- `@filter` — на каждый агрегат: `self`, его связи (`child.*` по `self.childId`), `input`, `actor`. Нет — все.
- `@orderBy` — простые поля, `-поле` — по убыванию; необязательное поле — пустые в конце (и при убывании); последний ключ всегда `id`; строки — побайтно.
- Результат — агрегаты целиком. Имя представления не совпадает с командами (общее пространство имён Go).

Генерация: метод `HomeworkRepo.ChildHomework` (кандидаты), `Service.ChildHomework(ctx, actor, in)` — участник, проверки,
фильтр и порядок; HTTP — `GET /homeworks/views/child-homework?childId=…` → `{ "items": [...] }` (только `System` — без HTTP).
Postgres сужает выборку простыми частями `@filter` верхнего уровня через `&&` (поле == параметр или значение, да/нет,
сравнение чисел и дат, `поле in [...]`) — это видно в комментарии к методу в `go/pg/zz_store.go`; остальное
(связи, списки, `has`, `<` для строк) проверяется только в Go. Фильтр целиком всегда проверяется в Go,
поэтому в памяти и в Postgres результат одинаковый. Связанные агрегаты читаются по одному разу на id.

Сценарий запроса — `query` вместо `when`; `then` — id по порядку или отказ:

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

# События и уведомления

Что происходит после команды: кому сообщить, что обработать в фоне, что отправить наружу.

## Журнал действий

`profile.yaml: journal: true` — журнал «кто, когда, в какой роли, какой командой, над каким объектом, что было и что стало»:

- **Успешная команда** пишет запись в своей транзакции (вместе с изменениями и outbox): без записи команда не выполняется.
  В записи — участник (`actor.id`, роль), команда, агрегат и его id, итог `ok`, изменённые поля агрегата команды
  («было → стало»), имена событий (и вызванных команд — тоже) и созданные агрегаты.
- **Отказ по правилу** (ошибка модели или встроенная: `ActorNotAllowed`, `NotFound`, …) — отдельной записью после отката,
  итог — код ошибки. Сбой (не ошибка модели) в журнал не идёт.
- **Таблица `journal`** — служебная: триггеры запрещают `UPDATE`, `DELETE` и `TRUNCATE`. Включили журнал — миграция
  (`specscript evolve`); выключили — только по решению `drop: [journal]`.
- **Чтение** — `Service.JournalAfter(ctx, after, limit)`; экран аудитора и кто его видит — `impl/`.
- **Тесты из сценариев** проверяют запись после каждой команды: успешной и отказа по правилу модели.

Не журналируются: чтение (представления, чтение по id) и вход — это `impl/`; изменения агрегатов, которые команда меняет
через `invokes` (в записи — события этих команд, но не их «было → стало»).

## Уведомления участникам

«Кому и о чём сообщить» — правило бизнеса: оно записано в модели на событии, видно в `out/model.md` (раздел «Уведомления»)
и проверяется сценариями. Тексты — бизнес-тексты, их утверждает человек.

```tsp
@notify(#{ to: "child.parentIds", text: "kid.name + ': сделано — ' + hw.title", link: "'/p/hw/' + event.homeworkId" })
@event model StudentMarked { @ref(Homework, "hw") homeworkId: string; @ref(Child, "child") @ref(Account, "kid") childId: string; }

@notify(#{ when: "event.kind == 'Confirmed'", to: "event.childId", key: "'msg:' + event.messageId",
           text: "sender.name + ': работа принята — ' + event.title", link: "'/s/hw/' + event.homeworkId" })
@event model MessageSent { messageId: string; childId: string; homeworkId: string; kind: MessageKind; @ref(Account, "sender") parentId: string; title: string; }

@unnotify(#{ key: "'msg:' + event.messageId" })
@event model MessageWithdrawn { messageId: string; … }
```

- `to` — id участника (`actor.id`) или список id; `text` — текст; необязательные `when`, `link`, `key`. Всё — CEL:
  `event.<поле>` — данные события; связи — агрегаты по полям события с `@ref` (у одного поля их может быть несколько:
  один id — ребёнок и его учётная запись). Значения — по состоянию **после** команды (созданные ею агрегаты — тоже).
  Нужного значения нет в событии — добавьте поле: оно заполняется по имени из агрегата или параметра команды, как остальные.
- Тексты — от третьего лица без рода («Маша: сделано — …», «Мама: работа принята — …»): пол участника модель не знает.
- `class: NotificationClass.Critical` — класс уведомления (значение перечисления модели; классы — правило бизнеса):
  в строке `notifications` и в `specrt.Notification.Class`, в ответе `GET /notifications` — поле `class`, в `out/model.md` —
  колонка «Класс» (название — `@label` значения). Каналы по классу (почта для критичных) выбирает доставка в `impl/`.
  Разный класс внутри одного события — разные правила с `when`. В сценарии — `notified: [{ to, text, class: Critical }]`.
  Первое правило с классом — миграция `ALTER TABLE notifications ADD COLUMN class` (`specscript evolve`).
- `@unnotify` — снять неснятые уведомления с таким `key` (у `@notify` — тот же `key`).
- Запись — в той же транзакции, что изменения и outbox (служебная таблица `notifications`, её создаёт `specscript evolve`):
  уведомление не теряется и не приходит о том, что откатилось. Связанного агрегата нет — уведомление пропускается,
  команда не отменяется.
- Клиент: `GET /notifications?after=<cursor>&limit=<n>` → `{ items: [{ id, seq, event, text, link, key, withdrawn, at }], cursor }` —
  только свои (получатель — участник запроса), по возрастанию курсора; `cursor` — значение `after` для следующего запроса.
  Снятое уведомление приходит снова — с `withdrawn: true` и новым курсором (`id` прежний): клиент убирает его у себя.
  В Go — `Service.Notifications(ctx, actor, after, limit)`. Доставка (опрос, push), тихие часы — `impl/` и клиент.
- Порядок событий команды — и уведомлений по ним: сначала события вызванных команд (`invokes`, затем `invokesEach`, каждая —
  по тем же правилам), потом события самого агрегата, потом — созданного (`creates`, в том числе с `when`). Внутри события —
  правила `@notify` по порядку в модели, получатели — по порядку в списке. Так считают и симулятор, и Go.
- Сценарий: `then: { notified: [{ to: par-1, text: "Маша: сделано — Упражнение 5", link: /p/hw/hw-1 }] }` — по порядку (события,
  правила, получатели), сравниваются указанные поля (`to`, `text`, `link`, `key`, `event`); `notified: []` — никому.
  Снятие — `then: { withdrawn: ["msg:msg-1"] }`. Без этих ключей уведомления не сравниваются, но считаются: агрегат связи
  должен быть в `given`. `specscript check` показывает «Уведомления без сценария» — правила, которые ни один сценарий не проверил.

`profile.yaml: clients: [web, android]` (в корне или в `project:`) — у проекта есть устанавливаемый клиент: он обновляется не сразу, поэтому
`specscript evolve` у несовместимых изменений API пишет, что старые версии приложения перестанут работать.

## Фоновая работа и события внутри процесса

Без брокера (`events.delivery: outbox`, Kafka нет) события из outbox доставляет тот же `pg.Relay` обработчикам `impl/`:

```go
subs := &domain.Subscribers{            // поле на каждое событие модели; данные уже разобраны в тип события
	StoryRequested:    []func(context.Context, domain.StoryRequested) error{specrt.WakeOn[domain.StoryRequested](worker)},
	AttachmentRemoved: []func(context.Context, domain.AttachmentRemoved) error{files.AttachmentRemoved},
	Bad:               func(e specrt.Envelope, err error) { log.Error("событие не читается", "id", e.ID, "err", err) },
}
relay := &pg.Relay{DB: db, Pub: subs, Source: "homework-story"}
```

Опечатка в имени события — ошибка компиляции. Правила доставки — в `specrt.Deliver`: «хотя бы один раз», обработчик
идемпотентен и возвращает ошибку, только если повтор может помочь; данные не разобрать — `Bad`, событие пропускается.

Общие циклы для `impl/` (`specrt`, от модели не зависят):

- `specrt.Loop{Drain, Every}` — внешняя работа по шаблону «событие-запрос → System-команды результата»: событие
  только будит (`WakeOn`), `Drain` обрабатывает всё из System-представления «что ждёт» — при старте, по событию и раз
  в `Every` (по умолчанию минута). Повторы, лимиты и тексты причин — в `Drain` (это решения проекта).
- `specrt.Daily{Run, Loc, At}` — раз в день по местному времени (команды-таймеры): первый проход сразу при старте
  (наверстать дни, когда процесс не работал), затем после `At` (по умолчанию 00:05). `Run(ctx, day)` идемпотентен.

## События во внешний мир

Команда пишет события в `outbox` в той же транзакции, что и данные. `pg.Relay` читает outbox по порядку,
отправляет пачку через `specrt.Publisher` и удаляет отправленное — тоже одной транзакцией.

- **Конверт** (`specrt.Envelope`) один для всех событий: `id`, `type`, `source`, `aggregate`, `aggregateId`, `time`, `data`.
- **Kafka** (`kafka.Publisher`): тема — по агрегату (`<source>.invoice`; исключения — `events.topics` в профиле),
  ключ — ID агрегата, поэтому события одного агрегата приходят по порядку; заголовки `type` и `id`.
- **Хотя бы один раз:** если отправка прошла, а транзакция Relay не зафиксировалась, события уйдут повторно
  с тем же `id` — получатель отбрасывает дубли.
- **Один Relay на базу** (advisory lock): несколько экземпляров сервиса не перемешивают порядок.
- **Контракт** — `go/kafka/zz_asyncapi.json`; `specscript evolve` сравнивает его со снимком: удалено событие или поле,
  сменилась тема, новое значение enum — несовместимо (получатель может их не знать).

# HTTP и хранилище в impl/

Где сгенерированное заканчивается и начинается код проекта.

## HTTP делает impl/

`@httpImpl` на команде: она есть в `Service` (матрица, сценарии, тесты — как у обычной), но сгенерированного маршрута нет.
Проект регистрирует свой обработчик на том же пути (`POST /homeworks/{id}/add-attachment`) — например, когда вместе с
командой приходит файл. В OpenAPI — операция с `x-impl: true`: путь, «Кто может», описание из модели, 401/403/404/422;
тело и ответ не описаны (их задаёт обработчик). Тесты сценариев вызывают такую команду напрямую.

## Маршруты в mux проекта

`api.Routes(mux, svc, opts...)` регистрирует все сгенерированные маршруты точными шаблонами (метод + путь) в mux проекта —
рядом с маршрутами `impl/` и экранами; список префиксов в `main` не нужен. `api.New` — то же отдельным обработчиком
(тесты, простые проекты). Маршрут `@httpImpl` API не регистрирует; если обработчик `impl/` и сгенерированный маршрут
совпали (команда без `@httpImpl`), `http.ServeMux` падает при старте — конфликт виден сразу.

## База по регламенту: схема, имена, служебные колонки, комментарии

Настройки `profile.yaml: storage` — когда схема БД должна соответствовать регламенту именования, а не умолчаниям инструментов.
Блок ниже — полный профиль по регламенту: его можно взять целиком и убрать лишнее (каждая строка работает отдельно).

```yaml
storage:
  kind: postgres
  schema: kno                 # все таблицы (и outbox, notifications, journal, schema_migrations) — в этой схеме
  audit: true                 # created_at и updated_at в каждой таблице; updated_at меняет хранилище в той же транзакции
  versionColumn: row_version  # колонка версии строки (по умолчанию version)
  comments: true              # COMMENT ON TABLE / COLUMN из @label и описаний модели; свой текст таблицы — comment в storage.tables
  onDelete: restrict          # внешние ключи — с явным ON DELETE RESTRICT
  refsForeignKeys: true       # списки ссылок (@refs) — с внешним ключом и индексом (по умолчанию — без: ссылки проверяет модель)
  keys: bigint                # числовые ключи — см. «Ключи»; id в сценариях — kno_case_1
  idPrefix: { KnoCase: case } # свой префикс id в сценариях: case_1
  naming:
    tables: singular          # таблицы — в единственном числе (по умолчанию — во множественном); уведомления — notification
    foreignKey: "{table}_{column}_fkey"
    unique: "uidx_{table}_{columns}"
    uniqueIndex: "uidx_{table}_{columns}_partial"   # частичная уникальность (@uniqueBy с условием); не задан — имя unique + _partial
    index: "idx_{table}_{columns}"
    check: "{table}_{column}_check"
    primaryKey: "{table}_pkey"
  tables:
    Case: { table: kno_case, columns: { registeredOn: registration_date } }   # имена таблиц и колонок — как раньше
```

- **Схема.** SQL — без имени схемы; подключение — `pg.Open(ctx, url)`: ставит `search_path` и создаёт схему, если её нет.
  Так же подключаются тесты и миграции. `pg.SchemaName` — имя схемы.
- **Имена.** Шаблоны — `{table}`, `{column}`, `{columns}` (через `_`). Имя таблицы — зарезервированное слово Postgres
  (`case`, `user`, `order` — при единственном числе) — ошибка: задайте имя в `storage.tables`.
- **Комментарии** — «название. описание» из `@label` и `/** … */`; у списков — «агрегат: поле»; у служебных колонок — стандартные.
  Изменили текст в модели — `specscript evolve` даёт `COMMENT ON` в миграции; тест миграций сравнивает и комментарии.
- **Свои комментарии таблиц** (при `comments: true`) — `comment` в профиле: у агрегата (`storage.tables.KnoCase.comment`), списка
  (`storage.tables.KnoCase.tags.comment`), части (`part.<таблица>.comment`, у ссылки — `refComment`), членства (`members.comment`,
  `members.roles.comment`). Без них — название и описание из модели. Смена текста — `COMMENT ON` в миграции.
- **Миграции.** Включение `audit` — `ADD COLUMN`; смена `versionColumn` — `RENAME COLUMN`. Смену схемы и шаблонов имён `ALTER`
  не выразить: пока данных нет — решение `recreate: true` в `migrations/next.yaml` (прежние таблицы удаляются, схема создаётся заново).
  `recreate` удаляет таблицы через `CASCADE` — вместе с внешними ключами таблиц `impl/` на них: `evolve` перечисляет такие
  ключи, вернуть их — миграцией `impl/`. Имена служебных таблиц в SQL `impl/` — константами `pg.OutboxTable`,
  `pg.NotificationTable`, `pg.JournalTable` (имя зависит от `naming`).

## Ключи: числовые, UUID, свой ключ, суррогатный ключ

В модели, API и событиях id агрегата — всегда строка. Что за ней стоит в базе и кто её выдаёт, задаёт `@idKey`
(имя `@key` занято TypeSpec); без него — `storage.keys`:

| Агрегат | id в домене | В базе | Кто выдаёт |
| --- | --- | --- | --- |
| без настроек | строка | `id text` | ваш `IDs` или `@factory(#{ id })` |
| при `storage.keys: bigint` | число (`"17"`) | `id bigint GENERATED ALWAYS AS IDENTITY` | база (`pg.NewIDs`) |
| `@idKey("uuid")` | UUIDv7 | `id uuid` первичным ключом | код (`specrt.UUIDv7`) |
| `@idKey("uuid", #{ surrogate: true })` = `@externalId` | UUIDv7 | `external_uuid uuid` рядом с числовым `id` | код |
| `@idKey("text", #{ column: "code" })` = `@ownKey("code")` | своя строка | `code text` первичным ключом | модель: `@factory(#{ id: "input.code" })` |
| `@idKey("number", #{ column: "year" })` = `@ownKey("year", "number")` | своё число | `year bigint` первичным ключом | модель |
| `@idKey("text", #{ column: "employee_id", surrogate: true })` | своя строка (табельный номер) | `id bigint identity` + `employee_id text UNIQUE` | модель |

```tsp
@aggregate @idKey("uuid")                                          // project.id uuid, ссылки на проект — uuid
model Project { id: string; }

@aggregate @idKey("text", #{ column: "employee_id", surrogate: true })   // в домене — табельный номер
model Staff { id: string; }                                        // ссылки на сотрудника — *_id bigint REFERENCES staff (id)
```

- **Ссылки** (`@ref`, `@refs`, строки списков, членство) в базе указывают на первичный ключ: его тип, внешний ключ на него.
  Перевод «id домена ↔ ключ» (UUID, табельный номер ↔ `bigint`) делает SQL хранилища; в Go поля остаются строками,
  правила и сценарии не меняются (`actor.id in project.expertIds`, `executorId: exp-1`).
- **Суррогатный ключ:** записать ссылку на агрегат, которого нет, — отказ (как нарушение внешнего ключа); читать по такому
  id — пусто. В Postgres-тестах отсутствующую цель ссылки из `given` создаёт заготовка (ниже).
- **`@factory(#{ id })` и `creates.id`** разрешены только агрегатам, чей ключ задаёт модель; где id выдаёт база или код —
  ошибка `gen` и замечание `check`. Ссылку на созданного записывает `creates.backlink`.
- **Свой ключ уже есть** у справочника (`@dictionary` — `code`) и, при числовых ключах, у производственного календаря
  (`@workCalendar` — `year`).
- **`@idKey("uuid")` без `storage.keys`** — UUIDv7 выдаёт ваш `IDs` (`specrt.UUIDv7()`); `@externalId` без `storage.keys` —
  UUID в текстовой колонке `id`.
- Чужой формат id в запросе к сервису (не число, не UUID) — `NotFound`.
- **`given` в Postgres-тестах.** Ссылка на агрегат с суррогатным ключом хранится его числовым ключом, поэтому строка-цель нужна
  уже при вставке. Если в `given` она стоит позже (взаимные ссылки) или её нет вовсе, стенд создаёт запись-заготовку по
  образцу начального статуса; настоящая запись потом занимает её место. Сценарию это не видно, кроме одного случая:
  представление по тому же агрегату покажет заготовку, которой нет в `given`, — `check` пишет об этом в замечаниях.
- **Postgres-тесты сценариев: ссылки, которые пишет команда.** Команда может записать ссылку на агрегат, которого нет в `given`
  (исполнитель из параметра, значение из образца). Для сотрудника (строковый суррогатный ключ) и справочников стенд заранее
  заводит заготовки id, которые команда может записать без проверки: из `then`, параметров без `@ref` и образцов модели.
  Параметр с `@ref` домен проверяет сам — «нет такого» остаётся отказом; то, что команда создаёт, заготовкой не бывает. Участник (`as:`) —
  запись агрегата с `@participant` (`@participant model Staff`): его стенд тоже заводит, а `actor.id` модель разрешает писать
  только в ссылку на него. Сервис не меняется: в работе
  ссылка на отсутствующую запись — `NotFound`.
- **Миграции.** Смена `keys` или ключа агрегата (`@idKey`) пересоздаёт его ключ и ссылки: данных нет — `recreate: true`,
  данные есть — перенос вручную. `storage.keys` и `@idKey` вместе с явными таблицами (`storage.tsp`) не поддержаны.

## id в сценариях и образцах: `агрегат_число`

Там, где id агрегата — число или UUID, в сценариях и образцах он пишется с префиксом: `kno_case_1`, `sub_task_3`,
`period_2026`. Префикс — имя агрегата в `snake_case` или свой: `storage.idPrefix: { KnoCase: case }` → `case_1`.

- **Число — это ключ.** У `@externalId` запись та же, UUID для симулятора и тестов выводится из числа. В API, событиях
  и базе префикса нет. Число без префикса (`"17"`) тоже принимается, но без проверки вида ссылки.
- **Запись понимается и внутри текста:** `link: "/cases/case_1"` — это `/cases/1`.
- **Без префикса:** id-строки (обычный агрегат без числовых ключей, `@ownKey("code")`, справочник — `RUB`) и id не агрегатов
  (сотрудники: `as:`, `executorId`).
- **Проверка вида ссылки.** Там, где модель знает вид id (`id` в `given`, `@ref`, `@refs`, параметры-ссылки, `when.on`,
  `then.ids`), чужой префикс — ошибка `check`: «`answer_1` — это id Answer, а здесь id KnoCase».
- **Созданные командой** получают следующий номер после id этого вида в `given`: есть `sub_task_1` и `sub_task_2` —
  будет `sub_task_3`, нет ни одной — `sub_task_1`. Одинаково в симуляторе и Go-тестах (`specrt.ScenarioIDs`); id можно
  писать в `then.created` и ссылаться на него в `then`.
- **Сообщения `check`** показывают id так, как они записаны в сценарии; у числа — подписью: `"1"  [1 — sub_task_1]`.

## Номер для людей из последовательности (`@number`)

```tsp
@number("КНО-{yyyy}-{seq:5}") number: string;
```

Обязательное строковое поле заполняется при создании агрегата, в транзакции команды: `{seq}` — очередное число
(`{seq:5}` — с нулями), `{yyyy}` — текущий год. В Postgres — `CREATE SEQUENCE <таблица>_<колонка>_seq OWNED BY` колонке.

- Откат команды номер не возвращает (в нумерации возможны пропуски), с новым годом счёт не сбрасывается. Уникальность — `@unique`.
- **В сценарии.** Поле `@number` агрегата из `given`, если значение не задано, заполняется по шаблону из числа id
  (`kno_case_3` → `КНО-2026-00003`; id не число — по порядку в `given`): писать номер в каждом `given` не нужно, а номер
  из образца не повторяется. Созданный командой получает следующий после наибольшего. Одинаково в симуляторе, памяти и
  Postgres. Шаблон с `{yyyy}` в `then` привязывает сценарий к году — год лучше не проверять.
- id агрегата в тексте уведомления (`'… по заявке ' + event.knoCaseId`) при числовых ключах покажет человеку ключ или UUID:
  `check` перечисляет такие правила `@notify` в замечаниях — в текст ставят номер.

## Переходы проекта (`specscript migrate`)

Разовые переходы готового проекта — не команды языка: ими пользуются один раз, когда проект меняет устройство.
`npx specscript migrate <переход>` — отчёт, с `--write` — запись. Сейчас переход один.

### `migrate ids` — на числовые ключи

1. Включить `storage.keys: bigint` (и `@externalId`, `@ownKey`, где нужно); убрать вычисляемые `id` из `@factory` и `creates`
   (ссылка на созданного — `backlink`).
2. `npx specscript migrate ids` — отчёт; `npx specscript migrate ids --write` — запись.
3. `npx specscript check`, затем миграция с `recreate: true` (пока данных нет).

Переход переписывает id в сценариях (`given`, `when`, `then`, `query`, `read`) и образцах (`@sample`, `@sampleFor`):

- каждому прежнему id — одна запись `агрегат_число` во всех файлах (`case-1` → `kno_case_1`, числа — по порядку; число
  без префикса получает префикс), id созданных командой — следующие по порядку;
- что считать id, решает модель (`id`, `@ref`, `@refs`, параметры-ссылки), а не совпадение текста; оформление и комментарии
  файлов сохраняются;
- строки без вида в модели (поле события, получатель уведомления), равные id, и id внутри текста (ссылка, составной ключ)
  тоже заменяются — списком на проверку;
- соответствие «прежний id → запись» сохраняется в `out/migrate-ids.json`: повторный запуск доводит проект, переведённый
  не до конца;
- не переписываются выражения модели (CEL, собирающий id) и id созданных вложенными командами — их покажет `check`.

## Членство: несколько списков агрегата в паре связующих таблиц

Когда в модели у агрегата несколько полей-списков одних и тех же людей по ролям (`expertIds`, `headIds`, …), а схема по
регламенту хранит их как «член + роли», — это настройка профиля; модель, правила (`actor.id in project.expertIds`) и
сценарии не меняются:

```yaml
storage:
  tables:
    Project:
      members:
        table: project_member          # (id, project_id, employee_id), пара «проект + сотрудник» не повторяется
        column: employee_id            # кто член
        roles: { table: member_role, column: role_code, ref: dict_role, pos: false }   # (project_member_id, role_code)
        fields: { expertIds: Expert, headIds: Head, adminIds: ProjectAdmin }           # поле-список -> код роли
```

- **Чтение:** поле-список — члены с этой ролью, одним запросом на агрегат. **Запись — разницей:** новые члены и роли
  добавляются, лишние роли снимаются, член без ролей удаляется; строка члена (и её `id`) живёт, пока у него есть роль.
- **Порядок в списке:** без `pos` — по `id` члена (кто раньше стал членом проекта — раньше). Если человек получает вторую
  роль позже, в этом списке он встанет по своему `id`, а не в конец, — тогда тесты в Postgres разойдутся с памятью.
  Нужен точный порядок — `pos: true` (колонка `pos` в таблице ролей). Повтор id в одном списке не хранится.
- **`ref`** — справочник ролей (агрегат или таблица): внешний ключ кода роли на него; коды из `fields` сверяются с его значениями.
- В членстве — списки id-строк: `string[]` или `@refs` на агрегат со строковым id (в том числе с суррогатным ключом — тогда
  колонка члена — `bigint` со ссылкой на него, как `staff_id`). `@hasMany` по такому полю работает
  (запрос по членству), представления фильтруют его в коде, как любой список.
- **Миграция:** список, перешедший в членство, переносится сам (`INSERT … SELECT` из прежней таблицы, затем `DROP`).
  Поле, убранное из членства, — по решению `drop: [Project.members.expertIds]` (его роли удаляются).
- То же подходит подразделению: `unit_head`, `unit_executor` → членство в подразделении.

## Часть полей агрегата — в отдельной таблице «один к одному»

```yaml
storage:
  tables:
    KnoCase:
      part:
        incoming_doc:                        # таблица части: id bigint identity + колонки полей
          ref: incoming_doc_id               # kno_case.incoming_doc_id bigint NOT NULL UNIQUE REFERENCES incoming_doc (id)
          fields: { authority: regulator_code, cbIncomingNumber: doc_number, cbDocumentDate: doc_at }
          comment: "Входящий документ органа: …"   # COMMENT ON TABLE части (storage.comments)
          refComment: "Основной входящий документ заявки."   # комментарий колонки-ссылки
```

- Только профиль: модель, правила и сценарии не меняются, меняется хранилище Postgres. Частей у агрегата может быть несколько;
  строка части есть всегда (даже если её поля пустые) и не удаляется вместе с агрегатом.
- **Чтение** — корень, затем часть по ссылке; **запись** — `UPDATE` корня и части; **создание** — сначала часть, потом корень.
- В части — простые поля: строка, число, дата, момент, перечисление, ссылка (её внешний ключ — у таблицы части). Списки,
  вложенные структуры, `json`, `id` и статус остаются у агрегата.
- `@unique`, `@uniqueBy`, `@indexBy`, `@check`, `@number` по полям части — на таблице части; поля из агрегата и части вместе —
  ошибка `gen` (индекс на две таблицы Postgres не строит). Фильтр представления по полю части считается в коде, не в SQL.
- **Миграция переносит данные сама:** таблица части, ссылка у корня, строка части на каждую строку корня (`DO $$ … $$`),
  `SET NOT NULL`, удаление прежних колонок; последовательность `@number` переходит вместе с колонкой (счёт продолжается).
  Обратно (часть → агрегат) — по решению `drop`.
- На строку части нельзя сослаться из модели: у неё нет id в домене. Нужна ссылка — делайте её отдельным агрегатом.

## Справочники

```tsp
/** Типы заявок. */
@dictionary("dict_case_type", Actor.Admin)      // таблица и кто ведёт
model CaseType {
  @label("регион") region?: string;              // свои поля — полями модели
}

/** Виды заявок — системный справочник: коды задаёт модель. */
@dictionary("dict_case_kind", Actor.Admin)
enum CaseKind { @label("Жалоба") Complaint, @label("Запрос") Request }
```

- **Одна строка — и справочник готов.** Модель с `@dictionary` становится агрегатом (без `@aggregate`, `@status`, `@initial`)
  со стандартными полями: `id` — код значения, `status` — `Active | Inactive`, `title`, `sortOrder`, `description?`,
  `validFrom?`, `validTo?`. В базе — `code` (первичный ключ, текст при любых `storage.keys`), `is_active`, `title`,
  `sort_order`, `description`, `valid_from`, `valid_to`; `created_at`/`updated_at` — при `storage.audit`.
- **Команды и представление появляются сами** (ведёт участник из `@dictionary`): `Create<Имя>(code, …поля)` — код задаётся
  один раз, занят — `AlreadyExists`; `Update<Имя>(…поля)` — все поля, кроме кода, и у недействующего тоже;
  `Set<Имя>Active(active)`; представление `<Имя>List` — по `sortOrder`, затем по коду, для всех участников.
  Значения не удаляются (`@noDelete`). Сценарии на стандартные команды необязательны — check о них не напоминает.
- **Ссылка на значение** — обычный `@ref(CaseType, "caseType") caseTypeCode?: string`: в базе — внешний ключ на `code`.
  Правило «только действующее значение» — обычным `@guard("caseType.status == 'Active'", …)`: это бизнес-решение.
- **Системный справочник** — `@dictionary` на enum: агрегат назван по таблице (`dict_case_kind` → `DictCaseKind`), команды создания нет. Строки значений создаёт
  схема базы (названия — из `@label`), новое значение enum — `INSERT … ON CONFLICT DO NOTHING` в миграции; название,
  порядок, описание, даты и «действует» дальше ведёт приложение. Поля этого enum в других таблицах получают внешний ключ
  на `code`. В сценариях и тестах значения есть всегда; чтобы выполнить команду над значением, укажите его в `given`.
- **Свои поля системного справочника** — модель третьим параметром, значения — у значений enum; их задаёт модель
  (в базе обновляются миграцией), приложение не меняет: `@dictionary("dict_status", Actor.Admin, StatusAttrs)`,
  `@dictionaryValue(#{ isTerminal: true }) Closed`. Поля — обязательные `string`, `int`, `boolean`.
- **Одна таблица на несколько enum** — тот же `@dictionary("dict_channel", …)` на каждом: один справочник
  (`DictChannel`), строки — объединение кодов, поля каждого enum ссылаются на него. Название и описание
  справочника — `@label` и описание модели полей (третий параметр; модель может быть пустой: `model Channel {}`).
  Один код с разными `@label` в разных enum — в таблице первое название, `check` об этом сообщает.
  Справочники, ставшие общим, `evolve` узнаёт по таблице: она остаётся, удалить предложит только лишние.
- **Проверки стандартных команд.** «Действует по» раньше «действует с» — отказ `DictionaryPeriodInvalid` (всегда);
  формат кода — `@codePattern("^[A-Za-z][A-Za-z0-9_]*$")` на модели, иначе `DictionaryCodeInvalid`.
- **В Postgres-тестах** значение справочника, на которое ссылается `given`, но которого в нём нет, создаётся заготовкой
  по образцу: команда может копировать код в другую запись, и внешний ключ это примет — как в памяти и в симуляторе.
  Представление по самому справочнику покажет такую заготовку — `check` пишет об этом в замечаниях.
- Справочник с явной таблицей (`storage.tsp`) не поддержан; имя таблицы и колонок можно переопределить в `storage.tables`.

## Ограничения и индексы базы в модели

```tsp
@uniqueBy(#["projectId", "incomingNo"], DuplicateIncoming, "self.status != 'Cancelled'")   // одна действующая заявка на входящий номер
@check("no-self-link", "self.childId != self.parentId")                                      // инвариант модели и CHECK в базе
@indexBy(#["deadline", "-registeredOn"], "self.status == 'InProgress'")                      // частичный индекс с порядком
model KnoCase { … }
```

- **`@uniqueBy`** — уникальность по нескольким полям, с условием — частичная. Нарушение — ошибка модели: одинаково в симуляторе,
  Повтор набора среди агрегатов `given` — ошибка `check` (как у `@unique`), с учётом условия.
  в хранилище в памяти и в Postgres (уникальный индекс; с условием — имя по `naming.uniqueIndex`, иначе с `_partial`). Пустое значение ни с чем не совпадает.
- **`@check`** — то же, что `@invariant`, и ещё `CHECK` в базе.
- **`@indexBy`** — индекс по полям агрегата, `-поле` — по убыванию, с условием — частичный. Индекс, который генератор
  и так строит (по ссылке, из профиля), второй раз не создаётся; два разных объекта с одним именем — ошибка `gen`.
- **Условие** (`@uniqueBy`, `@check`, `@indexBy`) — по обязательным простым полям; для необязательного — `has(self.поле)`
  (`IS NOT NULL`): `@indexBy(#["dueOn"], "has(self.executorId)")`. Две ссылки на один вид агрегата сравниваются и при
  числовых ключах: `@check("notSelf", "self.childCaseId != self.parentCaseId")`.
- **Условие** — CEL по обязательным простым полям: сравнения, `in`, `&&`, `||`, `!`. Что не переводится в SQL — ошибка; такое —
  `@invariant` (только модель) или SQL-дополнение. Индекс по выражению и GIN — тоже SQL-дополнением.
- Имена — по шаблонам `storage.naming`; изменение — миграция (`specscript evolve`): прежний объект снимается, новый создаётся.
  Имя длиннее 63 символов (предел Postgres) укорачивается: начало и хеш полного имени — одинаково в схеме и в коде.

## SQL-дополнения к схеме (storage/*.sql)

То, что модель не выражает, — файлами на чистом SQL рядом с моделью: частичные индексы и индексы по выражению, представления
(`VIEW`), триггеры, политики RLS, права ролей БД (`GRANT`), начальные строки. Файлы `storage/*.sql` выполняются после создания
таблиц модели, по порядку имён (`10_indexes.sql`, `20_views.sql`).

- **Миграции.** Файлы входят в схему (`go/pg/zz_schema.sql`) и в снимок: новый или изменённый файл — `specscript evolve` кладёт
  его текст в миграцию целиком. Поэтому файл пишется повторяемым: `CREATE OR REPLACE`, `IF NOT EXISTS`, `DROP … IF EXISTS`
  перед `CREATE`. Убрали файл — его объекты удаляют ваши операторы (`sql: ["DROP …"]`) и решение `drop: [storage/<файл>]`.
- **Границы.** Таблицы модели и служебные здесь не создаются — только дополняются; свои таблицы `impl/` — миграциями `impl/`.
- **Проверка.** Тест «миграции = модель» применяет и эти файлы; в `out/schema.md` — раздел со ссылками на них.

## Транзакции и блокировки (Postgres)

- **Блокировку строки (`FOR UPDATE`) берёт только агрегат, который команда меняет:** её цель и цели `invokes` / `invokesEach`
  (`Repo.Get`). Всё остальное читается без блокировки (`Repo.Peek`): `Read…`, `Get…` для API, представления, `allowed`,
  связанные агрегаты для правил (`project.expertIds`), `@hasMany`, получатели уведомлений. Чтения не ждут команд и не
  блокируют их. Правило видит связанный агрегат таким, каким он был на момент чтения.
- **Повтор транзакции:** взаимная блокировка (`40P01`) или конфликт сериализации (`40001`) — `Store.Do` повторяет транзакцию
  целиком, до трёх раз с паузой 20–100 мс. Команда выполняется заново вместе с эффектами `impl/`: эффекты работают только с
  базой в той же транзакции, внешние вызовы — через outbox. Тест `pg/zz_retry_test.go` проверяет это на двух агрегатах.
- **Ответ 500** пишет причину в журнал сервиса (`slog`), в том числе у чтений.

## Таблицы impl/

Свои таблицы `impl/` (сессии, состояние синхронизации) — в той же цепочке миграций, что и модель:
`specscript evolve --impl auth_tables` создаёт `migrations/NNNN_auth_tables.sql` с пометкой `-- impl:` в первой строке;
SQL пишется руками, применяется `pg.Migrate` по порядку вместе с остальными. Снимок модели не меняется.
`evolve` (и `verify`) проверяет, что такая миграция не трогает таблицы модели и служебные (`outbox`, `schema_migrations`):
их меняет только `specscript evolve`. Применённую миграцию не правят — следующая `--impl`.
`CREATE TABLE IF NOT EXISTS` при старте больше не нужен: база новой установки получает таблицы из той же цепочки.
