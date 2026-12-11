#!/usr/bin/env bash
# Полная проверка проекта: модель -> сценарии -> генерация -> Go -> детерминизм.
# Запускается из корня проекта: specscript verify [--ci]
#   --ci — ещё и сгенерированное в git должно совпадать с моделью
set -euo pipefail
T="${SPEC_TOOLS:?запускайте через specscript verify}"
[ -f profile.yaml ] || { echo "✖ нет profile.yaml: запускайте из корня проекта"; exit 1; }

step() { printf '\n== %s\n' "$1"; }
# каталог Go-кода проекта (profile.yaml: project.goDir, по умолчанию go)
GO="$(node --input-type=module -e "const m = await import('$T/src/rel.ts'); console.log(m.goPath())")"
# клиент TypeScript (profile.yaml: api.ts.dir), если включён
TS="$(node --input-type=module -e "const m = await import('$T/src/rel.ts'); console.log(m.loadProfile().api?.ts?.dir ?? '')")"
GEN=(out "$GO/domain" "$GO/tests" "$GO/pg" "$GO/api" "$GO/kafka" "$GO/app" "$GO/third_party/specscript" ${TS:+"$TS"})
# только существующие каталоги: find по отсутствующему (нет go/kafka) — ошибка, и pipefail молча оборвал бы verify
hash() { local d=(); for x in "${GEN[@]}"; do [ -d "$x" ] && d+=("$x"); done; find "${d[@]}" -type f \( -name 'zz_*' -o -path 'out/*' -o -path '*/third_party/specscript/*' \) | sort | xargs cat | shasum; }
gen() { node "$T/bin/specscript.ts" steps; }   # шаги — src/steps.ts

step "Модель (TypeSpec + проверки SpecScript) -> IR"
node "$T/src/tsp-to-ir.ts"

step "Сценарии по модели"
node "$T/src/check.ts" | grep -vE '^  ✔' | grep -v '^$'

step "Генерация (Markdown: сценарии и модель, Go)"
gen

step "Эволюция: модель совпадает со снимком последней миграции"
node "$T/src/evolve.ts" --check

step "Go: форматирование (gofmt), vet, статический анализ (staticcheck — если установлен)"
# руками пишется impl/ — его форматирование проверяется; сгенерированное gofmt форматирует сам
unformatted="$(gofmt -l "$GO")"
[ -z "$unformatted" ] || { echo "✖ не отформатировано — gofmt -w:"; echo "$unformatted"; exit 1; }
(cd "$GO" && go vet ./...)
if command -v staticcheck >/dev/null; then (cd "$GO" && staticcheck ./...)
else echo "  staticcheck не установлен — пропущено (go install honnef.co/go/tools/cmd/staticcheck@latest)"; fi

step "Go: тесты из сценариев"
(cd "$GO" && go test -p 1 -count=1 ./...)

if [ -n "$TS" ]; then
  step "Клиент TypeScript ($TS): строгая проверка типов"
  tsc=""
  for c in node_modules/.bin/tsc "$T/node_modules/.bin/tsc"; do [ -x "$c" ] && { tsc="$c"; break; }; done
  if [ -z "$tsc" ]; then echo "  пропущено: нет typescript (npm i -D typescript)"
  else
    files=("$TS/zz_api.ts" "$TS/zz_labels.ts")
    # хуки — если в проекте есть @tanstack/react-query
    if [ -f "$TS/zz_hooks.ts" ]; then
      if node -e "require.resolve('@tanstack/react-query', { paths: ['$TS'] })" 2>/dev/null; then files+=("$TS/zz_hooks.ts")
      else echo "  zz_hooks.ts — пропущено: @tanstack/react-query не установлен рядом с клиентом"; fi
    fi
    "$tsc" --noEmit --strict --target es2022 --module esnext --moduleResolution bundler --lib es2022,dom --skipLibCheck "${files[@]}"
    echo "  ${#files[@]} файл(а): типы верны"
  fi
fi

step "Сценарии через HTTP (DTO, коды ответов, представления)"
(cd "$GO" && SPEC_VIA=http go test -count=1 ./tests/)

docker_ok() { command -v docker >/dev/null && docker info >/dev/null 2>&1; }

step "Postgres (Docker): сценарии напрямую и через HTTP, миграции = схема модели"
if [ -n "${SPEC_PG_URL:-}" ] || docker_ok; then
  url="${SPEC_PG_URL:-$("$T/scripts/pg.sh")}"
  # -p 1: пакеты делят одну базу и очищают таблицы
  (cd "$GO" && SPEC_PG_URL="$url" go test -p 1 -count=1 ./tests/ ./pg/ && SPEC_VIA=http SPEC_PG_URL="$url" go test -count=1 ./tests/)

  if [ -d go/kafka ]; then
    step "Kafka (Docker, Redpanda): сквозные тесты проекта (TestXxxEndToEnd)"
    if [ -n "${SPEC_KAFKA_BROKERS:-}" ] || docker_ok; then
      brokers="${SPEC_KAFKA_BROKERS:-$("$T/scripts/kafka.sh")}"
      (cd "$GO" && SPEC_PG_URL="$url" SPEC_KAFKA_BROKERS="$brokers" go test -p 1 -count=1 -run EndToEnd -v ./... | grep -E '^(--- |ok|FAIL)' | grep -v 'no test files')
    else
      echo "пропущено: нет Docker и SPEC_KAFKA_BROKERS"
    fi
  fi
else
  echo "пропущено: нет Docker и SPEC_PG_URL"
fi

step "Детерминизм: повторная генерация без изменений"
node "$T/src/vendor-runtime.ts" --check
h1=$(hash); node "$T/src/tsp-to-ir.ts" >/dev/null; gen >/dev/null; h2=$(hash)
[ "$h1" = "$h2" ] && echo "regen-diff = ∅" || { echo "✖ повторная генерация дала другой результат"; exit 1; }

if [ "${1:-}" = "--ci" ]; then
  step "CI: сгенерированное в git совпадает с моделью"
  git diff --exit-code -- "${GEN[@]}" || { echo "✖ сгенерированные файлы устарели: запустите specscript verify и закоммитьте"; exit 1; }
fi

printf '\n✔ verify пройден\n'
