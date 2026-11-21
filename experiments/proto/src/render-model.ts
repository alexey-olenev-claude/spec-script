// IR + сценарии -> читаемый вид модели для людей: out/model.md.
// Для каждого агрегата: поля, вычисляемые поля, диаграмма статусов, кто что может, команды
// (проверки, изменения, события, ссылки на сценарии), инварианты; затем события, ошибки, перечисления.
// Выражения CEL переводятся в текст (src/cel-text.ts). Описания — из /** ... */ в модели.
// Запуск: node src/render-model.ts   (после npm run ir)

import { readdirSync, writeFileSync } from 'node:fs';
import { loadIR, loadScenarios, branchesOf, decide, agentParams, type Scenario } from './lib.ts';
import { celText } from './cel-text.ts';
import { branchEmissions } from './events.ts';

const ir: any = loadIR('out/model.ir.json');
const docs: Record<string, string> = ir.docs ?? {};
const SYSTEM = 'System';

// сценарии: команда -> [{ сценарий, файл }]
const files = readdirSync('spec').filter(f => f.endsWith('.scenarios.yaml')).sort();
const byCommand = new Map<string, { sc: Scenario; md: string }[]>();
for (const f of files)
  for (const sc of loadScenarios(`spec/${f}`).scenarios) {
    const list = byCommand.get(sc.when.command) ?? [];
    list.push({ sc, md: f.replace(/\.yaml$/, '.md') });
    byCommand.set(sc.when.command, list);
  }
// тот же якорь ставит render.ts перед сценарием
const anchor = (id: string) => 'sc-' + id.replace(/[^a-zA-Z0-9-]+/g, '-');
const scLink = ({ sc, md }: { sc: Scenario; md: string }) => `[${sc.title}](${md}#${anchor(sc.id)})`;

const typeText = (f: any): string => {
  const t = f.type === 'string' ? 'строка' : f.type === 'int' ? 'целое' : f.type === 'boolean' ? 'да/нет' : f.type === 'plainDate' ? 'дата'
    : f.type === 'enum' ? `[${f.enum}](#${f.enum.toLowerCase()})` : f.type === 'list' ? `список ${typeText({ ...f.of, optional: false })}`
    : f.type === 'model' ? f.model : String(f.type).startsWith('ref:') ? `ссылка на ${f.type.slice(4)}` : f.type;
  return f.optional ? `${t}, необязательное` : t;
};
const cell = (s: string) => s.replace(/\|/g, '\\|');
const missing: string[] = [];
const describe = (key: string, fallback = '') => {
  if (docs[key]) return docs[key];
  missing.push(key);
  return fallback;
};
const actorsText = (c: any) => {
  const who = c.actors.map((a: string) => (a === SYSTEM ? 'система' : a)).join(', ');
  return who + (c.timer ? ' (по таймеру)' : '') + (c.internal ? ' (только из других команд)' : '');
};

const out: string[] = [
  '<!-- Сгенерировано из модели (tsp/) и сценариев (spec/) командой node src/render-model.ts. Не редактировать. -->',
  '# Модель системы',
  'Как читать: поля агрегата — `так`, параметры команды — *так*, значения — «так». ' +
  'Проверки команды — условия, которые должны выполняться; если нет — команда отклоняется с указанной ошибкой. ' +
  'Инварианты — то, что верно для агрегата всегда. Примеры к каждой команде — сценарии.',
  Object.keys(ir.aggregates).map(a => `- [${a}](#${a.toLowerCase()})${docs[a] ? ' — ' + docs[a] : ''}`).join('\n') +
  '\n- [События](#события)\n- [Ошибки](#ошибки)\n- [Перечисления](#перечисления)',
];

for (const [name, a] of Object.entries<any>(ir.aggregates)) {
  out.push(`## ${name}`);
  if (describe(name)) out.push(docs[name]);
  const statuses: string[] = a.fields[a.stateField].values;
  out.push(`Статус — \`${a.stateField}\`: начальный «${a.initial}»` + (a.terminal.length ? `, конечные ${a.terminal.map((s: string) => `«${s}»`).join(', ')}` : '') + '.');

  // поля
  out.push('### Поля');
  const rows = Object.entries<any>(a.fields).filter(([f]) => f !== a.stateField)
    .map(([f, fd]) => `| \`${f}\` | ${typeText(fd)} | ${cell(describe(`${name}.${f}`))} |`);
  out.push(['| Поле | Тип | Описание |', '| --- | --- | --- |', ...rows].join('\n'));
  if (a.derived) {
    out.push('### Вычисляемые поля');
    out.push(['| Поле | Как считается |', '| --- | --- |',
      ...Object.entries<string>(a.derived).map(([d, e]) => `| \`${d}\` | ${cell(celText(e))} |`)].join('\n'));
  }

  // диаграмма статусов
  const edges = new Map<string, string[]>();
  const keep: string[] = [];
  for (const [cn, c] of Object.entries<any>(a.commands)) {
    if (c.keepStatus) { keep.push(cn); continue; }
    for (const b of branchesOf(c)) for (const from of c.from) {
      if (!b.to) continue; // ветка без перехода — статус не меняется, стрелки нет
      const k = `${from}|${b.to}`;
      const l = edges.get(k) ?? [];
      if (!l.includes(cn)) l.push(cn);
      edges.set(k, l);
    }
  }
  out.push('### Статусы');
  const mm = ['stateDiagram-v2', `  [*] --> ${a.initial}`];
  for (const [k, cmds] of edges) { const [f, t] = k.split('|'); mm.push(`  ${f} --> ${t}: ${cmds.join(', ')}`); }
  for (const t of a.terminal) mm.push(`  ${t} --> [*]`);
  out.push('```mermaid\n' + mm.join('\n') + '\n```');
  if (keep.length) out.push(`Не меняют статус: ${keep.join(', ')}.`);

  // кто что может: статус × команда
  out.push('### Что можно в каждом статусе');
  const cmds = Object.keys(a.commands);
  const decideText = (s: string, c: string) => {
    const d: any = decide(a, s, c);
    return d.kind === 'transition' ? (d.to.length === 1 && d.to[0] === s ? '✓' : '→ ' + d.to.join(' / '))
      : d.kind === 'undecided' ? '**?**' : `✗ ${d.error}`;
  };
  out.push([`| Статус | ${cmds.join(' | ')} |`, `| --- |${cmds.map(() => ' --- |').join('')}`,
    ...statuses.map(s => `| ${s} | ${cmds.map(c => decideText(s, c)).join(' | ')} |`)].join('\n'));
  out.push('✓ — можно, статус не меняется; → — переход; ✗ — отказ с ошибкой; **?** — не решено.');

  // команды
  out.push('### Команды');
  for (const [cn, c] of Object.entries<any>(a.commands)) {
    const d = describe(`${name}.${cn}`);
    out.push(`#### ${cn}` + (d ? `\n\n${d}` : ''));
    const li: string[] = [];
    li.push(`**Кто:** ${actorsText(c)}.`);
    const params = Object.entries<any>(c.params ?? {});
    if (params.length) li.push(`**Параметры:** ${params.map(([p, f]) => `*${p}* (${typeText(f)})`).join(', ')}.`);
    const bs = branchesOf(c);
    if (c.keepStatus) li.push(`**Когда:** ${c.from.map((s: string) => `«${s}»`).join(', ')} — статус не меняется.`);
    else if (!c.branches) li.push(`**Когда:** ${c.from.map((s: string) => `«${s}»`).join(', ')} → «${c.to}».`);
    else li.push(`**Когда:** ${c.from.map((s: string) => `«${s}»`).join(', ')}.`);
    const refusals = Object.entries<string>(c.forbidden ?? {}).map(([s, e]) => `«${s}» — ${e}`);
    const termRest = a.terminalError ? a.terminal.filter((t: string) => !c.from.includes(t) && !c.forbidden?.[t]) : [];
    if (termRest.length) refusals.push(`${termRest.map((t: string) => `«${t}»`).join(', ')} — ${a.terminalError} (конечные)`);
    if (refusals.length) li.push(`**Отказ по статусу:** ${refusals.join('; ')}.`);
    if (c.guards?.length) li.push('**Проверки:**\n' + c.guards.map((g: any, i: number) => `   ${i + 1}. ${celText(g.expr)} — иначе ${g.error}`).join('\n'));

    const branchText = (b: any) => {
      const parts: string[] = [];
      for (const [f, e] of Object.entries<string>(b.set ?? {})) parts.push(`\`${f}\` ← ${celText(e)}`);
      if (b.creates) {
        const cr = b.creates;
        const sets = Object.entries<string>(cr.set ?? {}).map(([f, e]) => `\`${f}\` ← ${celText(e)}`);
        parts.push(`создаёт ${cr.aggregate} в «${cr.status}» (ссылка \`${cr.link}\`` + (cr.copy?.length ? `; копирует ${cr.copy.map((f: string) => `\`${f}\``).join(', ')}` : '') +
          (sets.length ? `; ${sets.join(', ')}` : '') + ')');
      }
      if (b.invokes) parts.push(`вызывает ${b.invokes.relation}.${b.invokes.command}`);
      return parts;
    };
    const eventsOf = (b: any) => branchEmissions(name, b).map(x => `[${x.event}](#${x.event.toLowerCase()})${x.created ? ' (о созданном)' : ''}`);
    if (c.branches) {
      li.push('**Варианты** (первый подходящий):\n' + c.branches.map((b: any, i: number) =>
        `   ${i + 1}. ${b.when ? `если ${celText(b.when)}` : 'иначе'} → ${b.to ? `«${b.to}»` : 'статус не меняется'}` + ([...branchText(b), ...(eventsOf(b).length ? [`события: ${eventsOf(b).join(', ')}`] : [])].map(x => '; ' + x).join('').replace(/^; /, ': '))).join('\n'));
    } else {
      const parts = branchText(bs[0]);
      if (parts.length) li.push(`**Меняет:** ${parts.join('; ')}.`);
      if (eventsOf(bs[0]).length) li.push(`**События:** ${eventsOf(bs[0]).join(', ')}.`);
    }
    const agent = agentParams(c);
    if (agent.length) li.push(`**Пишет код агента** (impl): что команда делает с ${agent.map(p => `*${p}*`).join(', ')} — модель не описывает.`);

    const scs = byCommand.get(cn) ?? [];
    const ok = scs.filter(x => !('error' in x.sc.then)), bad = scs.filter(x => 'error' in x.sc.then);
    if (ok.length) li.push('**Примеры:** ' + ok.map(scLink).join(' · '));
    if (bad.length) li.push('**Отказы:** ' + bad.map(x => `${scLink(x)} (${(x.sc.then as any).error})`).join(' · '));
    if (!scs.length) li.push('**Примеров нет.**');
    out.push(li.map(l => `- ${l}`).join('\n'));
  }

  // инварианты
  if (a.invariants?.length) {
    out.push('### Инварианты');
    out.push(['| | Всегда верно |', '| --- | --- |', ...a.invariants.map((i: any) => `| ${i.id} | ${cell(celText(i.expr))} |`)].join('\n'));
  }
}

// события
out.push('## События');
const emitters = new Map<string, string[]>();
for (const [an, a] of Object.entries<any>(ir.aggregates))
  for (const [cn, c] of Object.entries<any>(a.commands))
    for (const b of branchesOf(c)) for (const { event } of branchEmissions(an, b)) {
      const l = emitters.get(event) ?? [];
      if (!l.includes(`${an}.${cn}`)) l.push(`${an}.${cn}`);
      emitters.set(event, l);
    }
for (const [e, fields] of Object.entries<any>(ir.events)) {
  out.push(`### ${e}` + (describe(e) ? `\n\n${docs[e]}` : ''));
  out.push(`- **Поля:** ${Object.entries<any>(fields).map(([f, fd]) => `\`${f}\` (${typeText(fd)})`).join(', ')}.\n- **Публикуют:** ${(emitters.get(e) ?? ['—']).map(x => `[${x}](#${x.split('.')[1].toLowerCase()})`).join(', ')}.`);
}

// ошибки; без описания в модели — название первого сценария с этой ошибкой
out.push('## Ошибки');
const fromScenario = (err: string) => {
  for (const l of byCommand.values()) for (const x of l) if ((x.sc.then as any).error === err) return `*пример:* ${scLink(x)}`;
  return '';
};
const where = new Map<string, Set<string>>();
const add = (err: string, at: string) => { const s = where.get(err) ?? new Set(); s.add(at); where.set(err, s); };
for (const [an, a] of Object.entries<any>(ir.aggregates))
  for (const [cn, c] of Object.entries<any>(a.commands)) {
    for (const e of Object.values<string>(c.forbidden ?? {})) add(e, cn);
    for (const g of c.guards ?? []) add(g.error, cn);
    if (a.terminalError && a.terminal.some((t: string) => !c.from.includes(t) && !c.forbidden?.[t])) add(a.terminalError, cn);
  }
out.push(['| Ошибка | Описание | Где |', '| --- | --- | --- |',
  ...ir.errors.map((e: string) => `| ${e} | ${cell(describe(e) || fromScenario(e))} | ${[...(where.get(e) ?? [])].map(c => `[${c}](#${c.toLowerCase()})`).join(', ')} |`)].join('\n'));

// перечисления
out.push('## Перечисления');
for (const [en, vals] of Object.entries<string[]>(ir.enums)) {
  out.push(`### ${en}` + (describe(en) ? `\n\n${docs[en]}` : ''));
  out.push(vals.map(v => `- «${v}»` + (docs[`${en}.${v}`] ? ` — ${docs[`${en}.${v}`]}` : '')).join('\n'));
}

writeFileSync('out/model.md', out.join('\n\n') + '\n');
const noDoc = missing.filter(k => !k.includes('.') || /^[A-Z]\w*\.[A-Z]/.test(k));   // агрегаты, команды, события, ошибки, enum
console.log(`Записано: out/model.md` + (noDoc.length ? `  (без описания в модели: ${noDoc.length} — ${noDoc.join(', ')})` : ''));
