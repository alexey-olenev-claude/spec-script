# SpecScript — инструменты

Сценарии (YAML) + модель (TypeSpec + CEL) → детерминированный Go, читаемый вид для людей, миграции и контракты.
Проект на этих инструментах — например, `examples/vetclinic/`. Что нового в каждой версии и что поправить при обновлении — [CHANGELOG.md](CHANGELOG.md).

**Содержание.** Устройство: [проект](#проект) · [команды](#команды-из-корня-проекта-npx-specscript--или-npm-run-) · [что где](#что-где) · [плагин](#плагин-claude-code-и-opencode) · [профиль](#профиль-profileyaml-все-настройки) · [хранение в Postgres](docs/storage.md). Язык по темам:

- **Агрегат и команды:** [Кто выполняет команду](#кто-выполняет-команду) · [Создание без родителя](#создание-без-родителя-фабрика) · [Команды в конечном статусе](#команды-в-конечном-статусе) · [Уникальность](#уникальность) · [Неудаляемые записи](#неудаляемые-записи) · [Читаемость модели](#читаемость-модели-правила-ограничения-параметров-вызовы-по-условию)
- **Связи между агрегатами:** [Связь «один ко многим»](#связь-один-ко-многим) · [Обратная связь и проекции](#обратная-связь-и-проекции) · [Необязательная связь и `null`](#необязательная-связь-в-ветке-и--с-null)
- **Выражения (CEL):** [Строки в CEL](#строки-в-cel) · [Числа с фиксированной точкой](#числа-с-фиксированной-точкой-scale) · [Рабочие дни](#рабочие-дни-производственный-календарь) · [Время](#время-момент-время-команды-сроки) · [Настраиваемые поля и внешние правила](#настраиваемые-поля-json-и-внешние-правила)
- **Чтение:** [Кто видит агрегат по id](#кто-видит-агрегат-по-id) · [Представления](#представления) · [Какие команды доступны](#какие-команды-доступны-allowed)
- **События и уведомления:** [Журнал действий](#журнал-действий) · [Уведомления участникам](#уведомления-участникам) · [Фоновая работа и события внутри процесса](#фоновая-работа-и-события-внутри-процесса) · [События во внешний мир](#события-во-внешний-мир)
- **HTTP и хранилище в impl/:** [HTTP делает impl/](#http-делает-impl) · [Маршруты в mux проекта](#маршруты-в-mux-проекта) · [База по регламенту](docs/storage.md#база-по-регламенту-схема-имена-служебные-колонки-комментарии) · [Ключи](docs/storage.md#ключи-числовые-uuid-свой-ключ-суррогатный-ключ) · [id в сценариях](#id-в-сценариях-и-образцах-агрегат_число) · [Номер из последовательности](#номер-для-людей-из-последовательности-number) · [Переходы проекта](docs/storage.md#переходы-проекта-specscript-migrate) · [Членство](docs/storage.md#членство-несколько-списков-агрегата-в-паре-связующих-таблиц) · [Часть полей в отдельной таблице](docs/storage.md#часть-полей-агрегата--в-отдельной-таблице-один-к-одному) · [Справочники](#справочники) · [Ограничения и индексы](docs/storage.md#ограничения-и-индексы-базы-в-модели) · [SQL-дополнения](docs/storage.md#sql-дополнения-к-схеме-storagesql) · [Таблицы impl/](docs/storage.md#таблицы-impl)

## Проект

```
profile.yaml              project: { name, module, model } + хранилище, события, API
spec/*.scenarios.yaml     сценарии — источник истины для поведения
tsp/*.tsp                 модель; первая строка — import "@specdev/specscript";
migrations/               миграции схемы и снимок модели (specscript evolve --write); папка — storage.migrations.dir
go/go.mod                 модуль проекта; require + replace specdev/specscript => ../node_modules/@specdev/specscript/runtime (в разработке инструментов — <tools/specscript>/runtime)
go/impl/                  единственный Go-код, который пишется руками (агентом)
out/, go/**/zz_*           сгенерировано — не править
package.json              devDependencies: "@specdev/specscript": версия инструментов — "github:…#npm-vX.Y.Z" (в разработке инструментов — "file:<tools/specscript>")
```

Пояс проекта для `date()` и `endOfDay()` — `project.timezone: Europe/Moscow` (по умолчанию UTC).
Go-код — в каталоге `go/`; другой — `project.goDir: kno-service` в профиле (новый проект: `specscript init … --go-dir kno-service`).
При переносе каталога путь `replace` в `go.mod` поправьте вручную: он относительный.

## Профиль (`profile.yaml`): все настройки

Модель описывает продукт; профиль — как его хранить и отдавать. Неверное значение настройки — ошибка генерации с указанием места.

| Настройка | Что задаёт | Подробно |
|---|---|---|
| `project.name, module` | имя сервиса (заголовок OpenAPI) и Go-модуль проекта | [проект](#проект) |
| `project.model` | точка входа модели (по умолчанию `tsp/main.tsp`) | [проект](#проект) |
| `project.goDir` | каталог Go-кода (по умолчанию `go`) | [проект](#проект) |
| `project.timezone` | пояс для `date()` и `endOfDay()` (по умолчанию UTC) | [время](#время-момент-время-команды-сроки) |
| `clients` | клиенты API: `[web, android]` (в корне или в `project:`). Устанавливаемый клиент обновляется не сразу — `evolve` у несовместимых изменений API пишет, что старые версии приложения перестанут работать | [команды](#команды-из-корня-проекта-npx-specscript--или-npm-run-) |
| `storage.kind` | `memory` или `postgres` | [база](docs/storage.md#база-по-регламенту-схема-имена-служебные-колонки-комментарии) |
| `storage.schema, naming, audit, versionColumn, comments, onDelete` | схема, имена объектов, служебные колонки, комментарии, ON DELETE | [база](docs/storage.md#база-по-регламенту-схема-имена-служебные-колонки-комментарии) |
| `storage.keys` | `bigint` — числовые ключи из базы | [ключи](docs/storage.md#ключи-числовые-uuid-свой-ключ-суррогатный-ключ) |
| `storage.idPrefix` | префикс id в сценариях: `{ KnoCase: case }` → `case_1` | [id в сценариях](#id-в-сценариях-и-образцах-агрегат_число) |
| `render: { html: true }` | читаемый вид ещё и в HTML: `out/html/` (`index.html`, `model.html`, `scenarios.html`, `schema.html`, `api.html`) — меню документов и оглавление, светлая и тёмная тема; диаграммы — Mermaid с CDN (для них нужен интернет) | — |
| `project.lang` | язык читаемого вида (HTML: `lang`, подписи меню), по умолчанию `ru`; тексты ответов 400 — `specrt.Messages` (у ответа — `reason`: клиент показывает свой текст) | — |
| `storage.sqlDir` | папка SQL-дополнений к схеме (`*.sql`: индексы по выражению, представления, начальные строки), по умолчанию `storage` | [SQL-дополнения](docs/storage.md#sql-дополнения-к-схеме-storagesql) |
| `storage.migrations` | `{ dir: db/migrations, embed: true }` — папка миграций (по умолчанию `migrations`) и встраивать ли их в Go (`pg.Migrate`; по умолчанию нет — применяет развёртывание) | — |
| `storage.serverLogic, testRole` | тонкая база: без функций и триггеров генератора, защита — правами рабочей учётной записи (выдаёт администратор: `pg/zz_grants.sql`; в миграциях ролей и прав нет) | [тонкая база](docs/storage.md#тонкая-база-без-функций-и-триггеров) |
| `storage.refsForeignKeys` | внешние ключи у списков ссылок (`@refs`) | [база](docs/storage.md#база-по-регламенту-схема-имена-служебные-колонки-комментарии) |
| `storage.models` | явные таблицы (`tsp/storage.tsp`, `SpecScript.Storage`) | [что где](#что-где) |
| <code>storage.tables.&lt;Агрегат&gt;.table, columns, indexes, comment</code> | имена таблицы и колонок, индексы, свой комментарий | [база](docs/storage.md#база-по-регламенту-схема-имена-служебные-колонки-комментарии) |
| <code>storage.tables.&lt;Агрегат&gt;.members</code> | списки агрегата в паре связующих таблиц | [членство](docs/storage.md#членство-несколько-списков-агрегата-в-паре-связующих-таблиц) |
| <code>storage.tables.&lt;Агрегат&gt;.arrays</code> | списки строк и значений enum — колонкой `text[]`, а не таблицей | [массив](docs/storage.md#список-колонкой-массивом-text) |
| <code>storage.tables.&lt;Агрегат&gt;.extra</code> | поля модели ключами в колонке `jsonb` (рядом с настраиваемыми) | [ключи в jsonb](docs/storage.md#поля-модели-ключами-в-jsonb) |
| <code>storage.tables.&lt;Агрегат&gt;.hostedIn</code> | агрегат «один к одному» — колонками с префиксом в строке хозяина, без своей таблицы | [гость](docs/storage.md#агрегат-один-к-одному--колонками-в-строке-другого-hostedin) |
| <code>storage.tables.&lt;Агрегат&gt;.part</code> | часть полей — во второй таблице «один к одному» | [часть](docs/storage.md#часть-полей-агрегата--в-отдельной-таблице-один-к-одному) |
| `events.delivery, broker, source, topics` | outbox, Kafka, источник и темы событий | [события](#события-во-внешний-мир) |
| `journal` | журнал действий | [журнал](#журнал-действий) |
| `api.kind, actor, session` | HTTP API и как клиент передаёт участника | [участник](#кто-выполняет-команду) |
| `api.auth` | схемы входа: OIDC (токен и вход через сервис), OAuth2 (introspection), заголовки для разработки | [вход](#вход-apiauth-oidc-oauth2) |
| `api.allowed` | поле `allowed` в представлениях | [allowed](#какие-команды-доступны-allowed) |

Хранение в Postgres — ключи, имена, таблицы, блокировки — описано отдельно: [docs/storage.md](docs/storage.md).

## Команды (из корня проекта, `npx specscript …` или `npm run …`)

```bash
specscript ir                    # модель -> out/model.ir.json (ошибки модели — здесь)
specscript check                 # + проверка сценариев, матрица состояние × команда
specscript render                # out/README.md → model.md, scenarios.md, schema.md, api.md — читаемый вид
specscript gen                   # go/domain, go/tests, go/pg, go/api, go/kafka (zz_*)
                                 #   go/domain: core/ — типы, порты, проверки; <агрегат>/ — команды (zz_commands.go),
                                 #   представления (zz_views.go), чтение (zz_read.go); dict/ — справочники; в domain — Service и
                                 #   псевдонимы: impl/, pg и api пишут domain.KnoCase, svc.TakeInWork, как раньше;
                                 #   pg, api — файл на агрегат (zz_<агрегат>.go), tests — на файл сценариев (zz_spec_<файл>_test.go)
specscript evolve                # что изменилось со времени последней миграции: SQL, API, события
specscript evolve --write <имя>  # записать migrations/NNNN_<имя>.sql и снимок
                                 #   миграции применяет развёртывание (init-контейнер, свой инструмент); встроить их в Go
                                 #   (pg.Migrations, pg.Migrate) — storage.migrations: { embed: true }, по умолчанию нет
specscript render                # читаемый вид: out/*.md; при render.html — и out/html/*.html
specscript verify [--ci]         # всё: сценарии напрямую, через HTTP, на Postgres и Kafka в Docker; детерминизм
                                 #   и Go: gofmt (impl/ — отформатирован), go vet, staticcheck — если установлен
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

## Вход (`api.auth`): OIDC, OAuth2

Схемы входа описываются в профиле, проверка токенов и поиск участника генерируются (`go/api/zz_auth.go`, рантайм —
`specdev/specscript/authrt`). Сервис — сервер ресурсов: токен проверяется на каждом запросе; страницу входа показывает
провайдер (Keycloak и любой OIDC). Адреса и секреты — переменные окружения (`env:ИМЯ`): на каждом стенде свои.

```yaml
api:
  kind: http
  auth:
    staff:                                # сотрудники
      kind: oidc                          # JWT: подпись по ключам издателя (discovery, JWKS), iss, срок, aud (если задан)
      issuer: env:VET_STAFF_ISSUER        # https://kc.example/realms/clinic
      audience: env:VET_STAFF_AUDIENCE    # необязательно
      login: { clientId: env:VET_STAFF_CLIENT_ID, clientSecret: env:VET_STAFF_CLIENT_SECRET, redirect: env:VET_STAFF_REDIRECT_URL }
      id: { claim: preferred_username }   # id участника — значение claim (по умолчанию sub)
      roles:
        field: position                   # роль из поля участника в базе (перечисление или их список)
        claim: realm_access.roles         # и (или) из токена
        map: { vetclinic-admin: Admin }   # значение -> роль модели
    owners:                               # другой realm (или тот же — с roles.claim и map)
      kind: oidc
      issuer: env:VET_OWNER_ISSUER
      id: { claim: phone_number, view: Owner.OwnerByPhone }   # участник по представлению модели: один параметр, @by с System
      role: Owner                         # одна роль у всех токенов схемы
    partners:
      kind: oauth2                        # непрозрачный токен — проверка у сервера авторизации (RFC 7662)
      introspect: env:VET_INTROSPECT_URL
      clientId: env:VET_INTROSPECT_CLIENT
      clientSecret: env:VET_INTROSPECT_SECRET
      role: Admin
    dev:
      kind: headers                       # X-Actor / X-Actor-Id без проверки — только при VET_DEV_HEADERS=1
      enabled: env:VET_DEV_HEADERS
```

- **Токен** — `Authorization: Bearer`: JWT — схема oidc по издателю (`iss`), иначе — introspection схем oauth2.
- **Вход через сервис** (`login`): `GET /auth/<схема>/login?return=/путь` → провайдер (authorization code + PKCE, nonce) →
  `GET /auth/<схема>/callback` → сессия: токены на сервере (`authrt.PgSessions` — таблица `auth_session`, она появляется
  в схеме и миграции сама), у браузера — cookie (`HttpOnly`, `SameSite=Lax`); истёкший access-токен обновляется
  refresh-токеном, отозванный — сессия закрыта (401). `POST /auth/logout` — `{ logoutUrl }` для выхода у провайдера,
  `GET /auth/me` — `{ scheme, id, roles }`. Изменяющий запрос с cookie — только со своего сайта (Origin).
- **Роли.** `role` — одна; `roles.claim` + `map` — из токена; `roles.field` — из записи участника (`@participant` или
  агрегат `id.view`); нет записи — только роли из токена; ни одной роли — 403. Несколько ролей — роль под операцию
  (первая из `@by` в порядке ролей модели) или заголовок `X-Actor-Role`.
- **В `main`:** `auth, err := api.Auth(svc, os.Getenv, authrt.PgSessions{DB: db})` (схема без адреса провайдера выключена —
  `auth.Skipped`; прочие пропуски переменных — ошибка), `auth.Routes(mux)`, `api.Routes(mux, svc, api.WithActor(api.AuthActor(auth)))`.
- **OpenAPI** — `securitySchemes` (`openIdConnect`, `<схема>Session` — cookie, `http bearer`, `apiKey` для заголовков) и у
  каждой операции — схемы, которые дают роль из её `@by`; `api.md` — раздел «Вход». Тесты сценариев по-прежнему ходят заголовками.
- **Зависимости Go** — `go-oidc` и `x/oauth2` (только у проектов с `api.auth`): `gen` подскажет `go get`, если их нет в `go.mod`.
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
  `creates` и `invokes` в ветке фабрики видят `self` — новый агрегат после `set` (`id: "self.id"` — тот же id).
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
в читаемом виде — «не меньше 1,00» ([числа с фиксированной точкой](#числа-с-фиксированной-точкой-scale)).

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

# Выражения (CEL)

Что кроме стандартного CEL доступно в выражениях модели — одинаково в симуляторе и в Go.

## Строки в CEL

| CEL | Что | Go |
| --- | --- | --- |
| `s.trim()` | без пробельных символов по краям (Unicode, как `unicode.IsSpace`) | `strings.TrimSpace` |
| `s.lowerAscii()` | нижний регистр только A–Z; кириллица и прочее — как есть | `specrt.LowerASCII` |
| `s.lower()` | нижний регистр по Unicode (поиск без учёта регистра; в SQL — `lower(… COLLATE "und-x-icu")`) | `strings.ToLower` |
| `s.matches('^[a-z0-9._-]{3,32}$')` | совпадение в любом месте строки (якоря — `^…$`) | `specrt.Matches` (RE2) |
| `s.replace('[«»"]', '')` | все совпадения с выражением заменены строкой (замена — как есть) | `specrt.Replace` (RE2, `ReplaceAllLiteralString`) |
| `s.startsWith(x)`, `s.endsWith(x)`, `s.contains(x)` | начало, конец, подстрока | `strings.HasPrefix` / `HasSuffix` / `Contains` |
| `size(s)` | число символов, а не байтов | `utf8.RuneCountInString` |
| `a + ' и ' + b` | склейка строк (даты — тоже строки) | `a + " и " + b` |
| `string(n)` | число (или bool) строкой: `'(' + string(event.price) + '★)'` | `strconv.FormatInt(n, 10)` |

В читаемом виде склейка с литералом — шаблон: `"`родитель.имя`: работа принята — «`название`»"`.

`matches` — только литерал; выражение проверяется в модели на общее подмножество Go RE2 и JS (симулятор):
без просмотра вперёд/назад, обратных ссылок, флагов `(?i)`, `\s`, `\u`/`\x`/`\p{…}`. Нормализация — в `set`:
`login: "input.login.trim().lowerAscii()"`; тогда `@unique` сравнивает уже нормализованные значения.

`replace(выражение, замена)` — выражение тоже только литерал и проверяется так же, как у `matches`; замена — любая строка
(параметр, поле, склейка) и подставляется **как есть**: `$1`, `${имя}` не означают группу. Заменяются все совпадения;
пустое совпадение сразу после предыдущего не заменяется (правило Go: `'baaac'.replace('a*', '-')` → `-b-c-`). Краткое
наименование из полного:

```tsp
@effect("shortName", "input.name.replace('^(ООО|АО|ПАО|ОАО)[ ]*', '').replace('[«»\"]', '').trim()")
```

`\s` запрещён и здесь: в Go (RE2) это только `[\t\n\f\r ]`, в JS — ещё неразрывный пробел и другие пробелы Unicode;
пишите набор явно — `[ ]`, `[ \t]` (неразрывный пробел — символом как есть: `\u` тоже запрещён).
В читаемом виде: «*наименование* без `^(ООО|АО|ПАО|ОАО)[ ]*`», с непустой заменой — «`код` с заменой `[ ]+` на «-»».

## Числа с фиксированной точкой (`@scale`)

Деньги и количества — целые числа: копейки, сотые тонны. `@scale(n)` на целом (`int64`, `int32`, `int16`) говорит,
что хранится значение × 10^n: `@scale(2) tons: int64` — 6000 значит 60,00 т. Годится для поля агрегата, события,
проекции и строки сводки, параметра команды и представления; n — от 1 до 6 (иначе — ошибка модели).

```typespec
@label("норма вагона (т)") @scale(2) norm: int64;
@label("вес (т)") @scale(2) tons: int64;
@label("влажность (%)") @scale(1) moisture?: int32;
CreateLot(wagons: int32, @scale(2) @atLeast(100, TooLight) norm: int64): void;   // не меньше 1,00 т
```

- **Хранение, Go, JSON API, CEL — целые, без изменений.** Арифметика — на целых: `tons: "input.wagons * input.norm"`
  (норма уже в сотых), `self.tons >= 100` — не меньше 1,00 т; перевод из тонн — явно: `input.wagons * 60 * 100`.
  Числа `@atMost`/`@atLeast` — тоже целые (100 = 1,00). Литералы в CEL читаемый вид показывает как есть.
- **Читаемый вид** (`out/scenarios.md`, ограничения параметров в `out/model.md`): 6000 → «60,00» — запятая, n знаков,
  разряды узким неразрывным пробелом от пяти цифр (12 345,00). Тип поля — «число, 2 знака после запятой; хранится целым × 100»;
  в комментарии колонки (`storage.comments`) — то же.
- **Сценарии:** целое — хранимое значение (`tons: 6000`); запись с запятой или точкой — значение (`tons: "60,00"`,
  `tons: 60.00`, `"1 200,50"`), знаков после запятой — не больше n (иначе ошибка сценария). Строка без запятой (`"6000"`)
  — ошибка: непонятно, что имелось в виду. Дробное без кавычек сохраняет запись (60.00 не становится 60). Так же — в `@sample`
  (там лучше строкой: `norm: "60,00"`). Симулятор и тесты Go получают одно и то же целое.
- **OpenAPI, AsyncAPI:** `type: integer` и `x-scale: n` с пояснением — клиент делит на 10^n для показа.
- **`evolve`:** `x-scale` появился у существующего поля — совместимо; сменился или убран — несовместимо (прежние числа
  значат другое): нужно решение `api.breaking`. Новое поле с `@scale` — как любое новое поле.
- **Нет:** вычисляемые поля (`@derived`) и тексты уведомлений (`string(self.tons)` даёт «6000») — без масштаба;
  такой текст собирайте из частей: `string(self.tons / 100) + ',' + …` или показывайте в impl/.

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

### Рабочие часы

Сроки и сигналы в часах — по тому же календарю, на моментах (`utcDateTime`, `now`):

```tsp
@effect("deadlineAt", "addWorkHours(now, 36)")                                  // срок — 36 рабочих часов
@filter("has(self.allocatedAt) && workHoursBetween(self.allocatedAt, now) >= 24")  // сигнал: сутки работы без движения
@filter("has(self.remindedAt) && workHoursBetween(self.remindedAt, now) >= 4")     // напоминание раз в 4 рабочих часа
```

- **Рабочий день — все его сутки** `[00:00, 24:00)` в поясе проекта (`project.timezone`), нерабочий (суббота, воскресенье,
  `holidays`, кроме `workdays`) — 0 часов. В день перехода на летнее время в сутках столько часов, сколько их есть (23 или 25).
- `addWorkHours(момент, n)` — момент через n рабочих часов (n < 0 — раньше, 0 — тот же момент). Начало в нерабочий день —
  отсчёт с 00:00 следующего рабочего дня (назад — с 24:00 предыдущего). Срок ровно на границе — конец рабочего дня:
  пятница 15:00 + 9 часов — 24:00 пятницы (00:00 субботы), а не 00:00 понедельника.
  Пример (Москва): пятница 06.11.2026 15:00 + 36 — пятница 9, суббота и воскресенье пропущены, понедельник 24 (всего 33),
  вторник 03:00 — `2026-11-10T00:00:00Z`.
- `workHoursBetween(a, b)` — полных рабочих часов от момента `a` до `b` (неполный час не считается, `b` раньше — со знаком минус).
- Как у рабочих дней: только в командах и представлениях; года нет — `NoWorkCalendar`. Отрезок через Новый год читает
  календари обоих лет.
- В читаемом виде: «now + 36 рабочих часов», «рабочих часов с `выделено` по now ≥ 24».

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
- **Сводка** — `@groupBy("kind", "month(self.registeredOn)")` и `@totals(#{ cases: "count()", onTime: "count(self.onTime)",
  paid: "sum(self.paymentAmount)", best: "max(self.score)", avgPaid: "avg(self.paymentAmount)" })` (среднее — с точностью
  поля строки, `@scale`; половина округляется от нуля), результат — список модели строки (`CaseFlow(…): CaseFlowRow[]`;
  поля — имена ключей и итогов). Ключи — поля и `day`/`month`/`year` от даты или момента (в поясе проекта); отбор и права — как
  у представления. В Postgres — `GROUP BY` в базе: `@filter` должен целиком переводиться в SQL, иначе ошибка генерации.
  Сценарий — `then: { rows: [{ kind: PNO, month: "2026-11", cases: 3 }] }`.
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
- **Ключ запроса** — `specrt.WithRequestKey(ctx, key)`: запись команды (и отказа) получает его в `journal.request_key`
  (без ключа — `NULL`; вызванные команды — в той же записи). Ставит код сервиса: обработчик запросов (`Idempotency-Key`,
  квитанция команды), таймер или фоновая работа (`daily:<день>:<команда>:<id>`). По ключу квитанция и журнал соединяются
  (индекс `journal_request_key_idx`). Журнал из версий до 0.7.3 получает колонку миграцией (`specscript evolve`).
- **Повтор запроса** — тот же ключ: команда не выполняется второй раз, а возвращает итог первого выполнения (созданные агрегаты;
  события повторно не публикуются). Проверка — в начале транзакции команды; успешная запись с ключом — одна (уникальный индекс
  `journal_request_key_ok`): два одновременных запроса с одним ключом — второй повторяет транзакцию и получает итог первого,
  в том числе при нескольких экземплярах сервиса. Ключ другой команды или другого агрегата — `Conflict`. Отказ не запоминается:
  повтор выполнит команду заново. Отпечаток тела запроса (тот же ключ — другие данные) проверяет обработчик в `impl/`.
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

