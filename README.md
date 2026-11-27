# SpecScript → Code

Высокоуровневое описание продукта → детерминированная генерация кода → агент дописывает остальное.
Бизнес-сценарии (YAML) и модель (TypeSpec + CEL) превращаются в Go, читаемый вид для ревью и миграции.

- `tools/specscript/` — язык SpecScript, генераторы, команда `specscript`, общий Go-код; он же плагин Claude Code
  `specscript`. Подробно — [tools/specscript/README.md](tools/specscript/README.md).
- `examples/billing/` — пример проекта на инструментах.
- `docs/concept.md` — концепция и решения.

## Установка на другом компьютере

Плагин ставится из клона репозитория: проекты ссылаются на ту же рабочую копию инструментов, поэтому она должна лежать на диске.

Нужны: Node.js, Go (с `gofmt`), Docker (на нём `specscript verify` проверяет Postgres и Kafka) и Claude Code.

1. Клонировать и поставить зависимости инструментов:

   ```
   git clone git@github.com:alexey-olenev-claude/spec-script.git ~/dev/own/spec-dev
   cd ~/dev/own/spec-dev/tools/specscript && npm install
   ```

2. Подключить каталог плагинов и установить плагин:

   ```
   claude plugin marketplace add ~/dev/own/spec-dev
   claude plugin install specscript@spec-dev
   ```

   В новой сессии Claude Code доступны скиллы `specscript:new` (новый проект) и `specscript:change` (изменение требований).

3. Проверить: `npm test` в `tools/specscript` и `npm install && npm run verify` в `examples/billing`.

**Каталог клона.** Проект ссылается на инструменты относительным путём: `file:../spec-dev/tools/specscript` в `package.json`
и `replace specdev/specscript => ../../spec-dev/tools/specscript/runtime` в `go/go.mod`. Чтобы существующие проекты работали
без правок, клон должен лежать рядом с ними в каталоге `spec-dev` (а не `spec-script`, как называется репозиторий).

**Обновление** — `git pull` в клоне: плагин читается прямо из `tools/specscript`, изменения скиллов действуют с новой сессии
или после `/reload-plugins`. Изменились зависимости — снова `npm install` в `tools/specscript`.
