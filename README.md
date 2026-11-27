# SpecScript → Code

Высокоуровневое описание продукта → детерминированная генерация кода → агент дописывает остальное.
Бизнес-сценарии (YAML) и модель (TypeSpec + CEL) превращаются в Go, читаемый вид для ревью и миграции.

- `tools/specscript/` — язык SpecScript, генераторы, команда `specscript`, общий Go-код; он же плагин Claude Code
  `specscript`. Подробно — [tools/specscript/README.md](tools/specscript/README.md).
- `examples/billing/` — пример проекта на инструментах.
- `docs/concept.md` — концепция и решения.

## Версии

У инструментов одна версия на всё: плагин Claude Code (скиллы), генераторы с командой `specscript` и общий Go-код.
Релиз — два git-тега:

- `vX.Y.Z` — репозиторий; по нему подключается каталог плагинов;
- `npm-vX.Y.Z` — собранный пакет `@specdev/specscript`; его ставит проект.

Выпущенные версии — на странице тегов репозитория. Тег не переставляется: исправление — новая версия.

## Установка конкретной версии

Нужны: Node.js, Go (с `gofmt`), Docker (на нём `specscript verify` проверяет Postgres и Kafka), git и Claude Code.
Клон репозитория не нужен.

**Плагин** — каталог плагинов подключается по тегу:

```
claude plugin marketplace add alexey-olenev-claude/spec-script#v0.2.0
claude plugin install specscript@spec-dev
```

В новой сессии доступны скиллы `specscript:new` (новый проект) и `specscript:change` (изменение требований).
Автообновление сторонних каталогов в Claude Code по умолчанию выключено: версия сама не меняется.

**Новый проект** — той же версии:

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

## Переход на новую версию

1. Проект: поменять тег в `package.json` (`…#npm-v0.3.0`), затем `npm install` и `npm run verify`.
   Генераторы изменились — изменится и сгенерированный код: он коммитится вместе со сменой версии.
2. Плагин: подключить каталог заново с новым тегом.

   ```
   claude plugin marketplace remove spec-dev
   claude plugin marketplace add alexey-olenev-claude/spec-script#v0.3.0
   claude plugin install specscript@spec-dev
   ```

Версия плагина на машине и версия инструментов в проекте закрепляются отдельно — держите их одинаковыми:
скиллы описывают язык той версии, с которой выпущены.

## Выпуск версии

```
tools/specscript/scripts/release.sh 0.3.0          # проверки, сборка, коммит «Релиз v0.3.0», теги v0.3.0 и npm-v0.3.0
tools/specscript/scripts/release.sh 0.3.0 --push   # то же и отправка main с тегами
```

Скрипт ставит версию в `package.json` и `.claude-plugin/plugin.json`, гоняет тесты инструментов и `verify` примера,
собирает пакет (`scripts/build.mjs` → `dist/`) и проверяет его (`scripts/smoke.sh`): пример ставит собранный пакет
как обычный проект, проходит `verify`, и сгенерированное совпадает с тем, что даёт рабочая копия.

Сборка нужна потому, что Node не выполняет TypeScript из `node_modules`: в пакете исходники — уже `.js`
(убраны только типы, код тот же).

## Разработка инструментов

Для правки самих инструментов — клон и ссылка на рабочую копию, без версий:

```
git clone git@github.com:alexey-olenev-claude/spec-script.git ~/dev/own/spec-dev
cd ~/dev/own/spec-dev/tools/specscript && npm install
claude plugin marketplace add ~/dev/own/spec-dev && claude plugin install specscript@spec-dev
```

Проект ссылается на клон относительным путём: `file:../spec-dev/tools/specscript` в `package.json` и
`replace specdev/specscript => ../../spec-dev/tools/specscript/runtime` в `go/go.mod` (так устроен `examples/billing`;
`specscript init` из рабочей копии пишет именно это). Плагин читается прямо из `tools/specscript`: правки скиллов действуют
с новой сессии или после `/reload-plugins`. Проверка: `npm test` в `tools/specscript` и `npm run verify` в `examples/billing`.
