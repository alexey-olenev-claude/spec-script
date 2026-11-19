// TypeSpec (tsp/billing.tsp [+ tsp/storage.tsp]) -> IR (out/model.ir.json).
// Проверки модели выполняет сама библиотека (spec.js -> $onValidate), здесь — только запись.
// Запуск: node src/tsp-to-ir.ts [main.tsp] [out.json]

import { writeFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { compile, NodeHost, formatDiagnostic } from '@typespec/compiler';
import { buildIR } from './ir.ts';
import { loadProfile } from './rel.ts';

// точка входа: модель хранения из профиля (она импортирует доменную модель) или сама доменная модель
const [mainPath = loadProfile().storage?.models ?? 'tsp/billing.tsp', outPath = 'out/model.ir.json'] = process.argv.slice(2);

const program = await compile(NodeHost, resolve(mainPath), { noEmit: true });
for (const d of program.diagnostics) console.log(formatDiagnostic(d, { pretty: true }));
if (program.hasError()) process.exit(1);

const { ir } = buildIR(program, mainPath);
mkdirSync('out', { recursive: true });
writeFileSync(outPath, JSON.stringify(ir, null, 2) + '\n');
console.log(`Записано: ${outPath}  (агрегатов: ${Object.keys(ir.aggregates).length})`);
