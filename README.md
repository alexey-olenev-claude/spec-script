# SpecScript → Code

Высокоуровневое описание продукта → детерминированная генерация кода → агент дописывает остальное.
Бизнес-сценарии (YAML) и модель (TypeSpec + CEL) превращаются в Go, читаемый вид для ревью и миграции.

- `tools/specscript/` — язык SpecScript, генераторы, команда `specscript`, общий Go-код; он же плагин `specscript`
  для Claude Code и для OpenCode (скиллы — общие). Подробно — [tools/specscript/README.md](tools/specscript/README.md).
- `examples/vetclinic/` — пример проекта на инструментах: ветклиника (филиалы и персонал, владельцы и питомцы, запись
  на приём, приём и прививки, счета и оплата).
- `docs/concept.md` — концепция и решения.

## Версии

У инструментов одна версия на всё: плагины Claude Code и OpenCode (скиллы), генераторы с командой `specscript` и общий Go-код.
Релиз — два git-тега:

- `vX.Y.Z` — репозиторий; по нему подключается каталог плагинов Claude Code;
- `npm-vX.Y.Z` — собранный пакет `@specdev/specscript`; его ставит проект, и он же — плагин OpenCode.

Выпущенные версии — на странице тегов репозитория. Тег не переставляется: исправление — новая версия.

## Установка конкретной версии

Нужны: Node.js, Go (с `gofmt`), Docker (на нём `specscript verify` проверяет Postgres и Kafka), git и агент —
Claude Code или OpenCode. Клон репозитория не нужен.

**Плагин для Claude Code** — каталог плагинов подключается по тегу:

```
claude plugin marketplace add alexey-olenev-claude/spec-script#v0.2.0
claude plugin install specscript@spec-dev
```

В новой сессии доступны скиллы `specscript:new` (новый проект) и `specscript:change` (изменение требований).
Автообновление сторонних каталогов в Claude Code по умолчанию выключено: версия сама не меняется.

**Плагин для OpenCode** — пакет по тегу:

```
opencode plugin add github:alexey-olenev-claude/spec-script#npm-v0.3.0
```

Команда ставит пакет и добавляет его в `~/.config/opencode/opencode.jsonc` (`"plugins"`). Скиллы — `specscript-new`
и `specscript-change`, команды — `/specscript-new`, `/specscript-change`. Тексты те же, что у Claude Code: при загрузке
подставляются путь к плагину и имена через дефис (`tools/specscript/opencode/skills.ts`). Плагин OpenCode — начиная с 0.3.0.

**Новый проект** — той же версии (агент делает это сам по скиллу `specscript:new` / `specscript-new`):

```
npx github:alexey-olenev-claude/spec-script#npm-v0.2.0 init <каталог> <имя> <go-модуль>
```

**Существующий проект** — версия записана в его `package.json`; после клонирования проекта достаточно `npm install`:

```json
"devDependencies": { "@specdev/specscript": "github:alexey-olenev-claude/spec-script#npm-v0.2.0" }
```

Общий Go-код берётся из того же установленного пакета — в `go/go.mod`:

```
replace specdev/specscript => ../node_modules/@specdev/specscript/runtime
```

Так генераторы и Go-код не расходятся по версиям. `npx specscript version` — какая версия стоит в проекте.
Правила проекта для агента — `AGENTS.md` (его читает OpenCode); `CLAUDE.md` — одна строка `@AGENTS.md` для Claude Code.

## Переход на новую версию

1. Проект: поменять тег в `package.json` (`…#npm-v0.3.0`), затем `npm install` и `npm run verify`.
   Генераторы изменились — изменится и сгенерированный код: он коммитится вместе со сменой версии.
2. Плагин: подключить каталог заново с новым тегом.

   ```
   claude plugin marketplace remove spec-dev
   claude plugin marketplace add alexey-olenev-claude/spec-script#v0.3.0
   claude plugin install specscript@spec-dev
   ```

   В OpenCode — поменять тег у пакета в `"plugins"` (`~/.config/opencode/opencode.jsonc`) или удалить и добавить заново:

   ```
   opencode plugin remove github:alexey-olenev-claude/spec-script#npm-v0.3.0
   opencode plugin add github:alexey-olenev-claude/spec-script#npm-v0.4.0
   ```

Версия плагина на машине и версия инструментов в проекте закрепляются отдельно — держите их одинаковыми:
скиллы описывают язык той версии, с которой выпущены.

## Выпуск версии

```
tools/specscript/scripts/release.sh 0.3.0          # проверки, сборка, коммит «Релиз v0.3.0», теги v0.3.0 и npm-v0.3.0
tools/specscript/scripts/release.sh 0.3.0 --push   # то же и отправка main с тегами
tools/specscript/scripts/release.sh 0.3.0 --push --install   # и перевести на эту версию плагины Claude Code и OpenCode на этой машине
```

Скрипт ставит версию в `package.json` и `.claude-plugin/plugin.json`, гоняет тесты инструментов (с проверкой типов плагина
OpenCode) и `verify` примера, собирает пакет (`scripts/build.mjs` → `dist/`) и проверяет его (`scripts/smoke.sh`): пример
ставит собранный пакет как обычный проект, проходит `verify`, сгенерированное совпадает с тем, что даёт рабочая копия,
а плагин OpenCode из пакета находит оба скилла.

Сборка нужна потому, что Node не выполняет TypeScript из `node_modules`: в пакете исходники — уже `.js`
(убраны только типы, код тот же).

## Разработка инструментов

Для правки самих инструментов — клон и ссылка на рабочую копию, без версий:

```
git clone git@github.com:alexey-olenev-claude/spec-script.git ~/dev/own/spec-dev
cd ~/dev/own/spec-dev/tools/specscript && npm install
claude plugin marketplace add ~/dev/own/spec-dev && claude plugin install specscript@spec-dev
```

OpenCode — путь к рабочей копии в `~/.config/opencode/opencode.jsonc`:

```jsonc
{ "plugins": ["~/dev/own/spec-dev/tools/specscript"] }
```

Скиллы пишутся один раз — для Claude Code (`skills/<имя>/SKILL.md`, путь к плагину — `${CLAUDE_PLUGIN_ROOT}`, имена —
`specscript:<имя>`); поправки для OpenCode — `FOR_OPENCODE` в `opencode/skills.ts`, тест (`opencode/skills.test.ts`) следит,
что каждая находит свой текст и следов Claude Code в скиллах OpenCode не осталось.

Проект ссылается на клон относительным путём: `file:../spec-dev/tools/specscript` в `package.json` и
`replace specdev/specscript => ../../spec-dev/tools/specscript/runtime` в `go/go.mod` (так устроен `examples/vetclinic`;
`specscript init` из рабочей копии пишет именно это). Плагин читается прямо из `tools/specscript`: правки скиллов действуют
с новой сессии или после `/reload-plugins`. Проверка: `npm test` в `tools/specscript` и `npm run verify` в `examples/vetclinic` и `tools/lab`.
