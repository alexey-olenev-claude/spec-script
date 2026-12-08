# Модель: агрегаты, команды, связи, справочники

Кто выполняет, что разрешено в каком статусе, как создаётся агрегат и что в нём нельзя.

## Кто выполняет команду

`@by` задаёт роли. Если правило зависит от того, кто именно действует (автор, связанный родитель), —
`actor.id` в CEL: `@guard("actor.id == self.authorId", NotAuthor)`, `@guard("actor.id in child.parentIds", NotLinked)`.
В сценарии — `as:` рядом с `by:` (`by: Parent`, `as: par-1`). В Go — `domain.Actor{Role, ID}`
(`domain.ActorSystem` и т. п. — без ID), по HTTP — заголовки `X-Actor` (роль) и `X-Actor-Id`.
Прототип доверяет заголовкам; в продакшене их ставит шлюз после аутентификации.
Если участник — запись агрегата (сотрудник), это `@participant` у агрегата: `@effect("ownerId", "actor.id")` тогда пишет
ссылку на него, а запись `actor.id` в ссылку на другой агрегат — ошибка модели. Postgres-тесты заводят участника заготовкой.

Списки в CEL: `self.ids + [actor.id]`, `self.ids.filter(p, p != input.parentId)`, `x in self.ids`.
Литерал пишется по типу места: в поле `roles: Actor[]` — `"['Admin', 'Parent']"`, в том числе в ветках
`"input.alsoParent ? ['Admin', 'Parent'] : ['Admin']"` (значения проверяются по enum).

Связь по параметру — `@ref` на параметре любой команды: `LinkParent(@ref(Account, "parent") parentId: string)`
с `@guard("'Parent' in parent.roles", NotAParent)`. Агрегат читается в той же транзакции до проверок;
нет такого — `NotFound` (404). В сценарии связанный агрегат — в `given`, иначе `then: { error: NotFound }`.
Необязательный параметр (`@ref(SchoolTask, "previous") previousId?: string`) — связь только под `has()`:
`@guard("!has(input.previousId) || previous.childId == input.childId", NotSameLesson)`; в Go — указатель, nil без параметра.
По связи параметра можно вызвать команду: `invokes: "file.Detach"`.

Вызванная команда выполняется от имени системы: в её `@by` должен быть `System` (иначе — ошибка модели).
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

## Создание без родителя (фабрика)

`@factory` — команда создаёт агрегат своего вида; существующий не нужен (self нет, нет `@from`). Пример — ветклиника
(`examples/vetclinic/tsp/appointment.tsp`):

```tsp
@commands(Appointment)
interface AppointmentCommands {
  /** Владелец оставляет заявку в приложении: её подтверждает регистратура. */
  @label("Записаться")
  @factory                                                // @factory(#{ id: "input.code" }) — id из параметров (строковые ключи)
  @by(Actor.Owner)
  @guard("pet.ownerId == input.ownerId", NotYourPet)      // связь по параметру: @ref(Pet, "pet") petId
  @guard("input.vetId in clinic.vetIds", NotClinicVet)
  @guard("input.startsAt > now", StartsInPast)
  @branch(#{ to: AppointmentStatus.Requested, set: #{ clinicId: "input.clinicId", petId: "input.petId", ownerId: "input.ownerId",
    vetId: "input.vetId", startsAt: "input.startsAt", reason: "input.reason" }, emits: #["AppointmentRequested"] })
  Request(@ref(Clinic, "clinic") clinicId: string, @ref(Pet, "pet") petId: string, @ref(Owner, "owner") ownerId: string,
          @ref(Staff, "vet") vetId: string, startsAt: utcDateTime, @trim @nonEmpty(ReasonEmpty) reason: string): void;
}
```

- В `@guard`, `when`, `set` — `input`, `actor` и связи по параметрам (`@ref(Pet, "pet") petId: string`).
  `creates` и `invokes` в ветке фабрики видят `self` — новый агрегат после `set` (`id: "self.id"` — тот же id).
- Статус — `to` ветки или `@to`, иначе `@initial`. Поля без `set` — нулевые, списки — пустые.
- id — `IDs.New` (в сценариях — следующий номер вида: `appointment_2`) или `@factory(#{ id: CEL })`; занят — `AlreadyExists` (HTTP 409).
- Go: `Service.Request(ctx, actor, in)` → `Outcome.Created` (созданный фабрикой — первый). HTTP: `POST /appointments` → 201 +
  `Location`; если фабрик с HTTP несколько (в ветклинике — `Request`, `Book`, `WalkIn`) — `POST /appointments/<имя>`
  (`/appointments/request`; смена пути — несовместимое изменение API).
- Сценарий: `given` может быть пустым; в `then.created` — все созданные: `{ Appointment: {...} }`; `created: {}` — ничего.
- Матрица: у фабрики нет строки статуса — `specscript check` показывает её отдельно («Создание Appointment»).

Создание вместе с командой другого агрегата — `creates` (в ветке) или `@creates` (на команде). Приём начинается по
пришедшему на запись; id приёма выдаёт база, поэтому ссылка на него записывается в запись (`backlink`):

```tsp
@label("Начать приём")
@by(Actor.Vet)
@from(AppointmentStatus.CheckedIn)
@keepStatus
@guard("!has(self.visitId)", VisitAlreadyStarted)
@creates(Visit, VisitStatus.InProgress, #{ backlink: "visitId", emits: #["VisitStarted"],
  set: #{ appointmentId: "self.id", petId: "self.petId", ownerId: "self.ownerId", vetId: "actor.id", startedAt: "now" } })
StartVisit(): void;
```

- `creates` у любой команды: `link` (ссылка на создателя) — необязательно, `id` — CEL для id нового.
  `creates.when` — создать по условию: у обычной команды условие видит состояние до команды, у фабрики — новый агрегат
  после `set` (`when: "has(self.previousId)"`).
  `backlink: "поле"` — id нового записывается в поле создателя (`string` или `@ref`; поле-список — дополняется):
  так ссылаются на созданного, когда id выдаёт база (`storage.keys: bigint`) и собрать его выражением нельзя.
- `invokes` в ветке фабрики — команда агрегата по связи параметра (`@ref` на параметре команды; связей самого агрегата
  у фабрики нет — его ещё нет); `when` и `args` видят `input`, `actor`, связи параметров и `self` — новый агрегат после `set`:

  ```tsp
  @factory
  @by(Actor.Admin)
  @branch(#{ set: #{ login: "input.login" }, emits: #["UserCreated"],
             invokes: #[#{ command: "company.AttachClientUser", when: "has(input.companyId)", args: #{ userId: "self.id" } }] })
  CreateUser(login: string, @ref(Counterparty, "company") companyId?: string): void;
  ```

  Необязательная связь — под `has(input.<параметр>)` в `when` ветки или вызова. Вызов — в той же транзакции, **после записи
  нового агрегата** (и до созданных `creates`): вызванная команда может сослаться на него (`@ref` на параметре, внешний ключ),
  `self.id` — уже настоящий id, в том числе ключ из последовательности базы (`storage.keys: bigint`). Отказ вызванной
  команды откатывает и создание. Порядок событий — как у любых `invokes`: сначала события вызванных команд, потом самого
  агрегата, потом созданных. `invokesEach` у фабрики не поддержан.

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
У числа с `@scale(n)` (вес в сотых тонны) n в `@atMost`/`@atLeast` — целое: `@scale(2) @atLeast(100, TooLight)` — не меньше 1,00;
в читаемом виде — «не меньше 1,00» ([числа с фиксированной точкой](cel.md#числа-с-фиксированной-точкой-scale)).

Нарушение — указанная ошибка модели (422), как у `@guard`. Проверяются **до** `@guard` (сначала форма ввода, потом
правила бизнеса; роль и статус — ещё раньше), по порядку параметров: порядок параметров задаёт, какая ошибка будет
первой. Необязательный параметр — только если передан (`null` в сценарии — то же, что не передан).

**Нормализация параметра** — `@trim`, `@lowerAscii` (A–Z), `@lower` (по Unicode, кириллица тоже) на строковом параметре, до всех проверок: дальше (ограничения,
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
Все выражения ветки — `set`, `creates.set`, `when` и `args` вызовов (`invokes`, `invokesEach`) — считаются по состоянию
до команды; новые значения записываются в агрегат после вызовов. Так считают и симулятор, и Go.
Так же — создание по условию: `creates: #{ when: "self.published && stageOpen", aggregate: "Message", … }`
(события `creates.emits` — только если создан). `@creates` на команде вместе с `@branch` — создаётся в каждой ветке,
перед собственными `creates` ветки.

Несколько созданных в ветке — списком, по порядку записи, в одной транзакции; у каждого свои `when`, `set`, `link`, `backlink`, `emits`:
`creates: #[#{ aggregate: "AnswerDispatch", … }, #{ when: "self.kind == 'PNO'", aggregate: "CbNoticeTask", … }]`.
События о созданных — после событий самого агрегата, по порядку создания.

Имя у созданного — `as`: следующие `creates` ветки читают его в `set`, `id`, `when`:
`creates: #[#{ as: "risk", aggregate: "Risk", … }, #{ aggregate: "Deviation", set: #{ riskId: "risk.id" } }]`. Ссылаться можно
только на созданного раньше (в базе он вставляется первым) и без `when` (иначе его может не быть). Один вид несколько раз —
у каждого имя; в сценарии `then.created: { Checkpoint: [ {…}, {…} ] }` — по порядку создания (при строковых id — `id` у каждого).
У команды с эффектом агента (порт в `impl/`) созданный — одного вида.
HTTP: команда, создающая один вид, отвечает `201` и `Location`; несколько видов — как обычная команда.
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
«содержит id»). Поле-ссылка может быть необязательным (`@ref(Counterparty, "company") companyId?: string` и
`@hasMany("users", User, "companyId")` у Counterparty): запись без значения ничья — ни в одну связь не попадает
(в Go в памяти — nil не совпадает ни с каким id, в Postgres — колонка `NULL`, поиск по тому же индексу ссылки). Только для чтения: `@filter`, `@project`, `@readGuard` и команды — `@guard`, `when`, `set`, `args` у `invokes`,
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
- Сценарий: `then: { items: [{ поля }, ...] }` (или `rows` — то же самое, как у сводки) — по порядку; у каждого элемента сравниваются указанные поля, и в списках объектов
  внутри элемента — тоже только указанные (длина списка — строго): новое поле проекции не требует править старые ожидания.

## Необязательная связь в ветке и `?:` с `null`

`has()` в `when` ветки, `creates` и вызова открывает необязательные связи и значения в `set`, `creates.set` и `args`:

```tsp
@branch(#{ when: "has(input.subTaskId)", creates: #{ …, set: #{ unitId: "subTask.unitId" } } })
@creates(Material, …, #{ set: #{ unitId: "has(input.subTaskId) ? subTask.unitId : null" } })   // null — поля нет
```

В `?:` ветка `null` или необязательное значение делает результат необязательным — для необязательного поля.
Другая ветка может быть и литералом значения перечисления: `@effect("disputeDocument", "input.kind == 'Odu' ? 'Request' : null")`.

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
@label("номер") @number("ПР-{yyyy}-{seq:5}") @unique(AppointmentNumberTaken) number: string;   // ветклиника: ПР-2026-00001
```

Обязательное строковое поле заполняется при создании агрегата, в транзакции команды: `{seq}` — очередное число
(`{seq:5}` — с нулями), `{yyyy}` — текущий год. В Postgres — `CREATE SEQUENCE <таблица>_<колонка>_seq OWNED BY` колонке.

- Откат команды номер не возвращает (в нумерации возможны пропуски), с новым годом счёт не сбрасывается. Уникальность — `@unique`.
- **В сценарии.** Поле `@number` агрегата из `given`, если значение не задано, заполняется по шаблону из числа id
  (`appointment_3` → `ПР-2026-00003`; id не число — по порядку в `given`): писать номер в каждом `given` не нужно, а номер
  из образца не повторяется. Созданный командой получает следующий после наибольшего. Одинаково в симуляторе, памяти и
  Postgres. Шаблон с `{yyyy}` в `then` привязывает сценарий к году — год лучше не проверять.
- id агрегата в тексте уведомления (`'… по заявке ' + event.knoCaseId`) при числовых ключах покажет человеку ключ или UUID:
  `check` перечисляет такие правила `@notify` в замечаниях — в текст ставят номер.

## Справочники

```tsp
/** Позиция прейскуранта — услуга клиники. Цена — в копейках. */
@label("Услуга")
@dictionary("dict_service", Actor.Admin)        // таблица и кто ведёт
@codePattern("^[a-z][a-z0-9_]*$")
model PriceItem {
  @label("цена, коп.") price: int64;             // свои поля — полями модели
}

/** Вид животного — системный справочник: коды задаёт модель, интервал прививок ведёт администратор. */
@dictionary("dict_species", Actor.Admin, SpeciesAttrs)
enum Species {
  @label("собака") @dictionaryValue(#{ vaccinationIntervalDays: 365 }) Dog,
  @label("кошка") @dictionaryValue(#{ vaccinationIntervalDays: 365 }) Cat,
}
model SpeciesAttrs { @label("интервал прививок, дней") @editable vaccinationIntervalDays: int32; }
```

В правилах — строкой справочника: у питомца `@ref(Species, "speciesRow") species: Species`, срок следующей прививки —
`addDays(date(now), speciesRow.vaccinationIntervalDays)` (`examples/vetclinic/tsp/pet.tsp`).

- **Одна строка — и справочник готов.** Модель с `@dictionary` становится агрегатом (без `@aggregate`, `@status`, `@initial`)
  со стандартными полями: `id` — код значения, `status` — `Active | Inactive`, `title`, `sortOrder`, `description?`,
  `validFrom?`, `validTo?`. В базе — `code` (первичный ключ, текст при любых `storage.keys`), `is_active`, `title`,
  `sort_order`, `description`, `valid_from`, `valid_to`; `created_at`/`updated_at` — при `storage.audit`.
- **Команды и представление появляются сами** (ведёт участник из `@dictionary`): `Create<Имя>(code, …поля)` — код задаётся
  один раз, занят — `AlreadyExists`; `Update<Имя>(…поля)` — все поля, кроме кода, и у недействующего тоже;
  `Set<Имя>Active(active)`; представление `<Имя>List` — по `sortOrder`, затем по коду, для всех участников.
  Значения не удаляются (`@noDelete`). Сценарии на стандартные команды необязательны — check о них не напоминает.
- **Подписи:** у команд справочника — «Добавить значение», «Исправить значение», «Действует / не действует» (страницы прав,
  журнал, история показывают их, а не коды). Свои и название справочника — `@dictionaryLabels(#{ title: "Роль сотрудника",
  create, update, active })` на той же модели или enum (у системного справочника на enum иначе — название enum).
- **Код Go:** команды, чтение и списки справочников — в пакете `go/domain/dict` (файл на справочник), их типы — в `go/domain/core`.
- **Ссылка на значение** — обычный `@ref(CaseType, "caseType") caseTypeCode?: string`: в базе — внешний ключ на `code`.
  Правило «только действующее значение» — обычным `@guard("caseType.status == 'Active'", …)`: это бизнес-решение.
- **Системный справочник** — `@dictionary` на enum: агрегат назван по таблице (`dict_case_kind` → `DictCaseKind`), команды создания нет. Строки значений создаёт
  схема базы (названия — из `@label`), новое значение enum — `INSERT … ON CONFLICT DO NOTHING` в миграции; название,
  порядок, описание, даты и «действует» дальше ведёт приложение. Поля этого enum в других таблицах получают внешний ключ
  на `code`. В сценариях и тестах значения есть всегда; чтобы выполнить команду над значением, укажите его в `given`.
- **Свои поля системного справочника** — модель третьим параметром, значения — у значений enum; их задаёт модель
  (в базе обновляются миграцией), приложение не меняет: `@dictionary("dict_status", Actor.Admin, StatusAttrs)`,
  `@dictionaryValue(#{ isTerminal: true }) Closed`. Поля — обязательные `string`, `int`, `boolean`.
- **Поле, которое ведёт приложение** — `@editable` у поля модели (`@editable olaDays: int32`): оно в команде `Update<Справочник>`,
  значение из `@dictionaryValue` — начальное (для новой строки), заполнение таблицы его правку не перезаписывает.
- **Строка справочника в правилах** — `@ref` с enum на поле или параметре команды этого enum:
  `CreateSubTask(@ref(SubTaskType, "taskType") subTaskType: SubTaskType)` и в CEL `taskType.olaDays` (агрегат справочника
  строится сам — поэтому в `@ref` enum). Тип поля или параметра остаётся enum.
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
