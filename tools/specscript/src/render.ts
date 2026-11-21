// YAML-сценарии -> Markdown для чтения: на бизнес-названиях из модели (@label), значения enum — названиями.
//   given: Invoice { status: Draft }  ->  Дано:   счёт «черновик»
//   when:  MarkOverdue by System      ->  Когда:  система — Отметить просрочку
//   then:  error NotIssued            ->  Тогда:  отказ «Не выставлен»
// Запуск: node src/render.ts  (после npm run ir; все spec/*.scenarios.yaml -> out/*.scenarios.md)

import { readdirSync, writeFileSync } from 'node:fs';
import { loadIR, loadScenarios, type Scenario } from './lib.ts';
import { labelOf, eventFieldLabel, valueText } from './labels.ts';

const ir: any = loadIR('out/model.ir.json');
const L = (key: string, fallback?: string) => labelOf(ir, key, fallback);

// поля через запятую: «название: значение»
const fieldsText = (data: Record<string, unknown>, label: (k: string) => string, type: (k: string) => any) => {
  const parts = Object.entries(data).map(([k, v]) => `${label(k)}: ${valueText(ir, type(k), v)}`);
  return parts.length ? ` { ${parts.join(', ')} }` : '';
};

// агрегат: «счёт «черновик» { оплачено: 400 }» — статус отдельно, остальные поля в скобках
function aggText(type: string, data: Record<string, unknown> = {}) {
  const a = ir.aggregates[type];
  if (!a) return type + fieldsText(data, k => k, () => undefined);
  const { [a.stateField]: status, ...rest } = data as any;
  const st = status !== undefined ? ` «${valueText(ir, a.fields[a.stateField], status)}»` : '';
  return L(type, type).toLowerCase() + st + fieldsText(rest, k => L(`${type}.${k}`, k), k => a.fields[k] ?? (a.derived?.[k] !== undefined ? { type: 'int' } : undefined));
}

// агрегат, к которому относится команда
const aggOf = (cmd: string) => Object.keys(ir.aggregates).find(an => ir.aggregates[an].commands[cmd]);

const pad = '\n        ';
const givenText = (s: Scenario) => Object.entries(s.given).flatMap(([t, list]) => list.map(d => aggText(t, d))).join(pad) || 'ничего';
const whenText = (s: Scenario) => {
  const an = aggOf(s.when.command), c = an ? ir.aggregates[an].commands[s.when.command] : undefined;
  const cmd = an ? L(`${an}.${s.when.command}`, s.when.command) : s.when.command;
  const args = fieldsText(s.when.args, k => (an ? L(`${an}.${s.when.command}.${k}`, k) : k), k => c?.params?.[k]);
  return `${L(`Actor.${s.when.actor}`, s.when.actor)}${s.when.as ? ` ${s.when.as}` : ''} — ${cmd}${s.when.on ? ` (${s.when.on})` : ''}${args}`;
};
const queryText = (s: Scenario) => {
  const qv = s.query!;
  const an = Object.keys(ir.aggregates).find(a => ir.aggregates[a].views?.[qv.view]), v = an ? ir.aggregates[an].views[qv.view] : undefined;
  const args = fieldsText(qv.args, k => (an ? L(`${an}.${qv.view}.${k}`, k) : k), k => v?.params?.[k]);
  return `${L(`Actor.${qv.actor}`, qv.actor)}${qv.as ? ` ${qv.as}` : ''} смотрит «${an ? L(`${an}.${qv.view}`, qv.view) : qv.view}»${args}`;
};
const thenQueryText = (s: Scenario) => {
  if ('error' in s.then) return `отказ «${L(s.then.error, s.then.error)}»`;
  if ('items' in s.then) return (s.then as any).items.length
    ? (s.then as any).items.map((x: any, i: number) => `${i + 1}) ${JSON.stringify(x)}`).join(pad) : 'пусто';
  const ids = (s.then as any).ids as string[];
  const an = Object.keys(ir.aggregates).find(a => ir.aggregates[a].views?.[s.query!.view]);
  return ids.length ? `${an ? L(an, an).toLowerCase() : ''}: ${ids.join(', ')} (по порядку)` : 'пусто';
};
const readText = (s: Scenario) => `${L(`Actor.${s.read!.actor}`, s.read!.actor)}${s.read!.as ? ` ${s.read!.as}` : ''} открывает ${L(s.read!.type, s.read!.type).toLowerCase()} ${s.read!.id}`;
const thenText = (s: Scenario): string =>
  s.read ? ('error' in s.then ? `отказ «${L(s.then.error, s.then.error)}»` : aggText(s.read.type, (s.then as any).fields))
  : s.query ? thenQueryText(s) : 'error' in s.then
    ? `отказ «${L(s.then.error, s.then.error)}»`
    : [
        ...Object.entries((s.then as any).states as Record<string, any[]>).flatMap(([t, list]) => list.map(d => aggText(t, d))),
        ...((s.then as any).created as any[]).map(c => `создан: ${aggText(c.type, c.data)}`),
        ...((s.then as any).events as any[]).map(e => `событие «${L(e.name, e.name)}»` +
          (e.data ? fieldsText(e.data, k => eventFieldLabel(ir, k), k => ir.events[e.name]?.[k]) : '')),
      ].filter(Boolean).join(pad + '+ ');

for (const name of readdirSync('spec').filter(f => f.endsWith('.scenarios.yaml')).sort()) {
  const src = `spec/${name}`, dst = `out/${name.replace(/\.yaml$/, '.md')}`;
  const file = loadScenarios(src);
  const out: string[] = [`<!-- Сгенерировано из ${src} и модели (названия — @label). Не редактировать. -->`, `# ${file.title}`];
  if (file.intro) out.push(file.intro.trim());

  for (const [key, sec] of Object.entries(file.sections)) {
    const items = file.scenarios.filter(s => s.section === key);
    if (!items.length) continue;
    out.push(`## ${sec.title}`);
    if (sec.text) out.push(sec.text.trim());
    for (const s of items) {
      out.push(`<a id="sc-${s.id.replace(/[^a-zA-Z0-9-]+/g, '-')}"></a>**${s.title}**` + (s.why ? ` — ${s.why}` : ''));   // якорь — для ссылок из out/model.md
      out.push(['```', `Дано:   ${givenText(s)}`, `Когда:  ${s.read ? readText(s) : s.query ? queryText(s) : whenText(s)}`, `Тогда:  ${thenText(s)}`, '```'].join('\n'));
    }
  }
  writeFileSync(dst, out.join('\n\n') + '\n');
  console.log(`Записано: ${dst}`);
}
