#!/usr/bin/env bash
# Проверка собранного пакета (dist/) до релиза: пример billing ставит его как проект — настоящей копией в node_modules,
# общий Go-код берёт из установленного пакета — и проходит specscript verify. Сгенерированное должно совпасть с тем,
# что даёт рабочая копия (examples/billing в git): сборка меняет только упаковку, не результат.
# Запуск: scripts/smoke.sh   (после node scripts/build.mjs)
set -euo pipefail
T="$(cd "$(dirname "$0")/.." && pwd)"
EX="$T/../../examples/billing"
[ -f "$T/dist/package.json" ] || { echo "✖ нет dist/: сначала node scripts/build.mjs"; exit 1; }
W="$(mktemp -d)"; trap 'rm -rf "$W"' EXIT

tgz="$(cd "$T/dist" && npm pack --silent --pack-destination "$W")"
rsync -a --exclude node_modules "$EX/" "$W/p/"
cd "$W/p"
node -e '
  const fs = require("fs"), p = JSON.parse(fs.readFileSync("package.json", "utf8"));
  p.devDependencies["@specdev/specscript"] = "file:" + process.argv[1];
  fs.writeFileSync("package.json", JSON.stringify(p, null, 2) + "\n");' "$W/$tgz"
perl -pi -e 's{^replace specdev/specscript => .*}{replace specdev/specscript => ../node_modules/\@specdev/specscript/runtime}' go/go.mod
rm -f package-lock.json
npm install --silent
[ -L node_modules/@specdev/specscript ] && { echo "✖ пакет установлен ссылкой, а не копией"; exit 1; }
npx specscript version
npx specscript verify
# то же, что в git у примера (кроме ссылок на инструменты в package.json и go.mod)
diff -r -x node_modules -x package.json -x package-lock.json -x go.mod "$EX" "$W/p" \
  || { echo "✖ собранный пакет генерирует не то же, что рабочая копия"; exit 1; }

# новый проект из собранного пакета ссылается на эту же версию
SPECSCRIPT_NO_INSTALL=1 npx specscript init "$W/new" demo specdev/demo >/dev/null
grep -q '"@specdev/specscript": "github:' "$W/new/package.json" && grep -q 'node_modules/@specdev/specscript/runtime' "$W/new/go/go.mod" \
  || { echo "✖ specscript init из пакета не закрепил версию"; exit 1; }
printf '\n✔ собранный пакет работает как рабочая копия\n'
