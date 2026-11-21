// Проверка модели и сценариев + матрица «состояние × команда».
// Запуск: node src/check.ts [scenarios.yaml] [model.ir.json]

import { readdirSync } from 'node:fs';
import {
  loadIR, loadScenarios, cel, celValue, withDerived, instantiate, decide, branchesOf, ownerOf, viewOwnerOf, agentParams,
  type Aggregate, type Dict, type Scenario, type QueryScenario,
} from './lib.ts';
import { eventSource } from './events.ts';

// по умолчанию — все spec/*.scenarios.yaml; можно передать конкретные файлы
const irPath = 'out/model.ir.json'; // собирается из tsp/ командой npm run ir
const args = process.argv.slice(2);
const scenPaths = args.length ? args
  : readdirSync('spec').filter(f => f.endsWith('.scenarios.yaml')).sort().map(f => `spec/${f}`);
const ir = loadIR(irPath);
const files = scenPaths.map(p => ({ path: p, ...loadScenarios(p) }));

let errors = 0;
const fail = (id: string, msg: string) => { errors++; console.log(`  ✖ ${id}: ${msg}`); };
// null в сценарии — «поля нет» (необязательное поле без значения)
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

type World = Record<string, Record<string, Dict>>; // тип агрегата -> id -> состояние в сценарии
const relsOf = (agg: Aggregate, cmd?: any) => ({ ...(agg.relations ?? {}), ...(cmd?.relations ?? {}) }) as Record<string, any>;

const violated = (agg: Aggregate, state: Dict) =>
  agg.invariants.filter(inv => !cel(inv.expr, { self: withDerived(agg, state) }));

// id связанных агрегатов: ссылка — одно, @refs — список (из поля или параметра команды)
const relIds = (r: any, self: Dict, input: Dict): string[] =>
  r.many ? [...(r.param ? input[r.param] : self[r.field]) ?? []] : self[r.field] != null ? [self[r.field]] : [];

// контекст CEL: self + связанные агрегаты по имени связи (ссылка на свой тип — не контекст)
const ctx = (agg: Aggregate, self: Dict, world: World, cmd?: any, input: Dict = {}): Dict => {
  const out: Dict = { self: withDerived(agg, self) };
  for (const [name, r] of Object.entries(relsOf(agg, cmd))) {
    const target = ir.aggregates[r.aggregate];
    const found = relIds(r, self, input).map(id => world[r.aggregate]?.[id]).filter(Boolean).map(s => withDerived(target, s!));
    if (r.many) out[name] = found;
    else if (target !== agg && found.length) out[name] = found[0];
  }
  return out;
};

function reachable(agg: Aggregate): Set<string> {
  const seen = new Set([agg.initial]);
  const queue = [agg.initial];
  while (queue.length) {
    const s = queue.shift()!;
    for (const c of Object.values(agg.commands))
      if (c.from.includes(s))
        for (const b of branchesOf(c)) if (b.to && !seen.has(b.to)) { seen.add(b.to); queue.push(b.to); }
  }
  return seen;
}

// ---------- 1. образцы ----------
console.log(`\nОбразцы: ${irPath}\n`);
for (const [name, agg] of Object.entries(ir.aggregates))
  for (const status of agg.fields[agg.stateField].values!) {
    const bad = violated(agg, instantiate(agg, status));
    if (bad.length) fail(`${name}.${status}`, `образец нарушает ${bad.map(i => i.id).join(', ')}`);
    else console.log(`  ✔ ${name}.${status}`);
  }

// ---------- 2. given ----------
function buildWorld(sc: Scenario): World | null {
  const world: World = {};
  let ok = true;
  for (const [type, list] of Object.entries(sc.given)) for (const data of list) {
    const agg = ir.aggregates[type];
    if (!agg) { fail(sc.id, `given: нет агрегата ${type}`); ok = false; continue; }
    for (const [k, v] of Object.entries(data)) {
      const f = agg.fields[k];
      if (!f) { fail(sc.id, `given: у ${type} нет поля «${k}»`); ok = false; }
      else if (f.type === 'enum' && k !== agg.stateField && v !== null && !f.values!.includes(v as string)) {
        fail(sc.id, `given: ${type}.${k} = «${v}» — не значение ${(f as any).enum} (${f.values!.join(', ')})`); ok = false;
      }
    }
    const status = data[agg.stateField];
    if (!agg.fields[agg.stateField].values!.includes(status)) { fail(sc.id, `given: у ${type} неизвестный статус «${status}»`); ok = false; continue; }
    if (!reachable(agg).has(status)) { fail(sc.id, `given: ${type}.${status} недостижим`); ok = false; }
    const s = instantiate(agg, status, data);
    if (world[type]?.[s.id]) { fail(sc.id, `given: два ${type} с id ${s.id} — укажите id`); ok = false; continue; }
    (world[type] ??= {})[s.id] = s;
    for (const inv of violated(agg, s)) { fail(sc.id, `given: ${type} ${s.id} нарушает ${inv.id}`); ok = false; }
  }
  // связи: если агрегат нужного вида есть в given, ссылка должна указывать на него
  for (const [type, byId] of Object.entries(world)) for (const state of Object.values(byId))
    for (const [name, r] of Object.entries(relsOf(ir.aggregates[type])))
      if (r.aggregate !== type && world[r.aggregate] && !r.many) // @refs: в given — только те, что нужны команде (проверяется при прогоне)
        for (const id of relIds(r, state, {}))
          if (!world[r.aggregate][id])
            fail(sc.id, `given: ${type}.${r.field} = ${id}, а в given ${r.aggregate}: ${Object.keys(world[r.aggregate]).join(', ')} (связь ${name})`);
  return ok ? world : null;
}

// ---------- 3. прогон по модели ----------
type Outcome =
  | { error: string }
  | { undecided: string }
  | { world: World; created?: { type: string; state: Dict }; events: Ev[]; branches: string[]; cells: string[] };
type Ev = { name: string; data: Dict };

// Данные события — по правилу из events.ts, по состоянию после команды.
function eventData(event: string, about: string, cmd: any, state: Dict, input: Dict): Dict {
  const full = withDerived(ir.aggregates[about], state);
  return Object.fromEntries(Object.keys((ir as any).events[event] ?? {}).map(f => {
    const src = eventSource(ir, about, cmd, f);
    return [f, !src ? undefined : src.kind === 'id' ? state.id : src.kind === 'input' ? input[src.name] : full[src.name]];
  }));
}

const ZERO: Record<string, unknown> = { int: 0, boolean: false, string: '', plainDate: '' };
const zeroParams = (params: Record<string, { type: string; optional?: boolean }> = {}): Dict =>
  Object.fromEntries(Object.entries(params).filter(([, p]) => !p.optional && p.type in ZERO).map(([k, p]) => [k, ZERO[p.type]]));

function run(world: World, type: string, id: string, cmdName: string, args: Dict, actor: Dict = { id: '' }): Outcome {
  const agg = ir.aggregates[type];
  const cmd = agg.commands[cmdName];
  const state = world[type][id];
  const d = decide(agg, state[agg.stateField], cmdName);
  if (d.kind === 'undecided') return { undecided: `${type}.${state[agg.stateField]} × ${cmdName}` };
  if (d.kind !== 'transition') return { error: d.error };

  // связанный агрегат нужен, только если на него ссылаются выражения команды (как в Go: загружается только тогда)
  const exprs = [...(cmd.guards ?? []).map(g => g.expr),
    ...branchesOf(cmd).flatMap(b => [b.when ?? '', ...Object.values(b.set ?? {}), ...Object.values(b.creates?.set ?? {}),
      ...Object.values(b.invokes?.args ?? {}), ...Object.values(b.invokesEach?.args ?? {}),
      b.invokes ? b.invokes.relation + '.' : '', b.invokesEach ? b.invokesEach.relation + ' ' : ''])].join(' ');
  // неуказанный параметр — нулевое значение по типу, как в Go (необязательный — отсутствует)
  const input = { ...zeroParams((cmd as any).params), ...args };
  for (const [name, r] of Object.entries(relsOf(agg, cmd)))
    if ((r.many || r.aggregate !== type) && new RegExp(`\\b${name}\\b`).test(exprs))
      for (const rid of relIds(r, state, input))
        if (!world[r.aggregate]?.[rid]) return { error: `в given нет ${r.aggregate} ${rid} (нужен связи «${name}»)` };

  const c = { ...ctx(agg, state, world, cmd, input), input, actor };
  for (const g of cmd.guards ?? []) if (!cel(g.expr, c)) return { error: g.error };

  const all = branchesOf(cmd);
  const i = all.findIndex(b => !b.when || cel(b.when, c));
  if (i < 0) return { error: `ни одна ветка ${cmdName} не подошла` };
  const branch = all[i];

  const next: World = structuredClone(world);
  const me = next[type][id] = { ...state, [agg.stateField]: branch.to ?? state[agg.stateField] };
  // эффекты считаются по состоянию до команды
  const effects = Object.fromEntries(Object.entries(branch.set ?? {}).map(([f, e]) => [f, celValue(e, c)]));
  Object.assign(me, effects);
  const events: Ev[] = [];
  let created: { type: string; state: Dict } | undefined;
  const branches = [`${type}.${cmdName}#${i}`];
  const cells = [`${type}|${state[agg.stateField]}×${cmdName}`]; // в том числе ячейки вызванных команд

  if (branch.invokes) {
    // вызов команды связанного агрегата — та же транзакция: его ошибка откатывает всё
    const r = agg.relations![branch.invokes.relation];
    const subArgs = Object.fromEntries(Object.entries(branch.invokes.args ?? {}).map(([p, e]) => [p, celValue(e, c)]));
    const sub = run(next, r.aggregate, state[r.field!], branch.invokes.command, subArgs);
    if (!('world' in sub)) return sub;
    Object.assign(next, sub.world);
    events.push(...sub.events);
    branches.push(...sub.branches);
    cells.push(...sub.cells);
  }
  if (branch.invokesEach) {
    // каждый из @refs — его собственной командой, по очереди, в той же транзакции
    const r = relsOf(agg, cmd)[branch.invokesEach.relation];
    for (const rid of relIds(r, state, input)) {
      const item = withDerived(ir.aggregates[r.aggregate], next[r.aggregate][rid]);
      const subArgs = Object.fromEntries(Object.entries(branch.invokesEach.args ?? {}).map(([p, e]) => [p, celValue(e, { ...c, item })]));
      const sub = run(next, r.aggregate, rid, branch.invokesEach.command, subArgs);
      if (!('world' in sub)) return sub;
      Object.assign(next, sub.world);
      events.push(...sub.events);
      branches.push(...sub.branches);
      cells.push(...sub.cells);
    }
  }

  if (branch.creates) {
    const cr = branch.creates;
    const target = ir.aggregates[cr.aggregate];
    const copied = Object.fromEntries((cr.copy ?? []).map(k => [k, state[k]]));
    const s = instantiate(target, cr.status, { ...copied, id: `${state.id}-r`, [cr.link]: state.id });
    for (const [k, e] of Object.entries(cr.set ?? {})) s[k] = celValue(e, c);
    for (const [k, v] of Object.entries(args)) if (target.fields[k]) s[k] = v;
    if (cr.backlink) next[type][id][cr.backlink] = s.id;
    created = { type: cr.aggregate, state: s };
  } else {
    // упрощение: аргументы команды с именами полей записываются в состояние (настоящие эффекты — позже)
    for (const [k, v] of Object.entries(args)) if (agg.fields[k]) next[type][id][k] = v;
  }
  for (const e of branch.emits) events.push({ name: e, data: eventData(e, type, cmd, next[type][id], c.input) });
  if (created) for (const e of branch.creates?.emits ?? []) events.push({ name: e, data: eventData(e, created.type, cmd, created.state, c.input) });
  return { world: next, created, events, branches, cells };
}

// ---------- запрос к представлению ----------
const coveredViews = new Set<string>();   // "Type.View"
const coveredViewErrors = new Set<string>(); // "Type.View:Error"

// Порядок как в Go: ключи @orderBy, затем id; строки — побайтно.
const cmpVal = (a: any, b: any) => (a === b ? 0 : a < b ? -1 : 1);
function order(list: Dict[], keys: { field: string; desc?: boolean }[]): Dict[] {
  return [...list].sort((a, b) => {
    for (const k of keys) { const c = cmpVal(a[k.field], b[k.field]); if (c) return k.desc ? -c : c; }
    return cmpVal(a.id, b.id);
  });
}

function runQuery(world: World, type: string, view: string, args: Dict, actor: Dict): { error: string } | { ids: string[] } {
  const agg = ir.aggregates[type], v = agg.views![view];
  const input = { ...zeroParams(v.params), ...args };
  const base: Dict = { input, actor };
  // связи параметров — только те, на которые ссылаются проверки (как в Go: загружаются только тогда)
  const gexprs = (v.guards ?? []).map(g => g.expr).join(' ');
  for (const [name, r] of Object.entries(v.relations ?? {})) {
    if (!new RegExp(`\\b${name}\\b`).test(gexprs)) continue;
    const ids: string[] = r.many ? input[r.param] ?? [] : [input[r.param]];
    const found = ids.map(id => world[r.aggregate]?.[id]);
    const miss = ids.find((_, i) => !found[i]);
    if (miss !== undefined) return { error: `в given нет ${r.aggregate} ${miss} (нужен связи «${name}»)` };
    const full = found.map(x => withDerived(ir.aggregates[r.aggregate], x!));
    base[name] = r.many ? full : full[0];
  }
  for (const g of v.guards ?? []) if (!cel(g.expr, base)) return { error: g.error };
  const picked: Dict[] = [];
  for (const self of Object.values(world[type] ?? {})) {
    if (v.filter) {
      for (const [name, r] of Object.entries(relsOf(agg)))
        if ((r.many || r.aggregate !== type) && new RegExp(`\\b${name}\\b`).test(v.filter))
          for (const rid of relIds(r, self, {}))
            if (!world[r.aggregate]?.[rid]) return { error: `в given нет ${r.aggregate} ${rid} (нужен связи «${name}» у ${type} ${self.id})` };
      if (!cel(v.filter, { ...ctx(agg, self, world), ...base })) continue;
    }
    picked.push(self);
  }
  return { ids: order(picked, v.order).map(x => x.id) };
}

function checkQuery(sc: QueryScenario) {
  const type = viewOwnerOf(ir, sc.query.view);
  if (!type) { fail(sc.id, `нет представления ${sc.query.view}`); return; }
  const v = ir.aggregates[type].views![sc.query.view];
  if (!v.actors.includes(sc.query.actor))
    fail(sc.id, `${sc.query.actor} не может смотреть ${sc.query.view} (разрешено: ${v.actors.join(', ')})`);
  for (const [k, x] of Object.entries(sc.query.args)) {
    const p = v.params[k];
    if (!p) fail(sc.id, `у ${sc.query.view} нет параметра «${k}»`);
    else if (p.type === 'enum' && !p.values.includes(x)) fail(sc.id, `${sc.query.view}.${k} = «${x}» — не значение ${p.enum} (${p.values.join(', ')})`);
  }
  for (const [k, p] of Object.entries<any>(v.params))
    if (!p.optional && p.type !== 'boolean' && !(k in sc.query.args)) fail(sc.id, `не передан параметр «${k}» представления ${sc.query.view}`);
  const world = buildWorld(sc as any);
  if (!world) return;
  const out = runQuery(world, type, sc.query.view, sc.query.args, { id: sc.query.as ?? '' });
  coveredViews.add(`${type}.${sc.query.view}`);
  if ('error' in sc.then) {
    if (!('error' in out)) fail(sc.id, `ожидалась ошибка ${sc.then.error}, а модель показывает [${out.ids.join(', ')}]`);
    else if (out.error !== sc.then.error) fail(sc.id, `ожидалась ошибка ${sc.then.error}, модель даёт ${out.error}`);
    else coveredViewErrors.add(`${type}.${sc.query.view}:${out.error}`);
  } else if ('error' in out) fail(sc.id, `ожидался список, а модель даёт ошибку ${out.error}`);
  else if (out.ids.join(',') !== sc.then.ids.join(','))
    fail(sc.id, `then: ids [${sc.then.ids.join(', ')}], модель даёт [${out.ids.join(', ')}]`);
}

// ---------- проход по сценариям ----------
const coveredCells = new Set<string>();    // "Type|Status×Command"
const coveredBranches = new Set<string>(); // "Type.Command#i"
// Поля, которые в сценарии меняются, но модель их не меняет: это делает код агента, проверяют Go-тесты.
// Поле, которое по сценарию не меняется, симулятор проверяет и у команды с кодом агента.
const skipped = new Map<string, string[]>(); // "Команда: поле" -> сценарии
const skip = (cmd: string, field: string, id: string) => {
  const k = `${cmd}: ${field}`;
  skipped.set(k, [...(skipped.get(k) ?? []), id]);
};

// Поля, которые команда меняет формально (модель знает как) — остальные меняет агент.
function formalFields(cmd: any, agg: Aggregate, args: Dict) {
  const own = new Set<string>([agg.stateField, ...Object.keys(args)]); // аргументы с именем поля — приближение эффекта агента
  const created = new Set<string>(['id']);
  for (const b of branchesOf(cmd)) {
    Object.keys(b.set ?? {}).forEach(f => own.add(f));
    if (b.creates) {
      const t = ir.aggregates[b.creates.aggregate];
      [t.stateField, b.creates.link, ...(b.creates.copy ?? []), ...Object.keys(b.creates.set ?? {}), ...Object.keys(args)].forEach(f => created.add(f));
      if (b.creates.backlink) own.add(b.creates.backlink);
    }
    if (b.invokes || b.invokesEach) own.add('*related'); // связанные агрегаты меняются их собственными командами — формально
  }
  return { own, created };
}
const hasAgentEffects = (cmd: any) => agentParams(cmd).length > 0;

for (const file of files) {
console.log(`\nСценарии: ${file.path}\n`);
for (const sc of file.scenarios) {
  const before = errors;
  if (!file.sections[sc.section]) fail(sc.id, `нет раздела «${sc.section}»`);
  if (sc.query) { checkQuery(sc); if (errors === before) console.log(`  ✔ ${sc.id}`); continue; }

  const type = ownerOf(ir, sc.when.command);
  if (!type) { fail(sc.id, `нет команды ${sc.when.command}`); continue; }
  const agg = ir.aggregates[type];
  const cmd = agg.commands[sc.when.command];
  if (!cmd.actors.includes(sc.when.actor))
    fail(sc.id, `${sc.when.actor} не может выполнять ${sc.when.command} (разрешено: ${cmd.actors.join(', ')})`);
  if (!sc.given[type]) { fail(sc.id, `${sc.when.command} — команда ${type}, но в given нет ${type}`); continue; }
  for (const [k, v] of Object.entries(sc.when.args)) {
    const p = (cmd as any).params?.[k];
    if (!p) fail(sc.id, `у ${sc.when.command} нет параметра «${k}»`);
    else if (p.type === 'enum' && !p.values.includes(v)) fail(sc.id, `${sc.when.command}.${k} = «${v}» — не значение ${p.enum} (${p.values.join(', ')})`);
  }

  const world = buildWorld(sc);
  const targetId = world && (sc.when.on ?? Object.keys(world[type])[0]);
  if (world && !world[type][targetId!]) fail(sc.id, `when.on: в given нет ${type} ${sc.when.on}`);
  else if (world) {
    coveredCells.add(`${type}|${world[type][targetId!][agg.stateField]}×${sc.when.command}`);
    const out = run(world, type, targetId!, sc.when.command, sc.when.args, { id: sc.when.as ?? '' });

    if ('undecided' in out) fail(sc.id, `модель не определяет ${out.undecided}`);
    else if ('error' in sc.then) {
      if (!('error' in out)) fail(sc.id, `ожидалась ошибка ${sc.then.error}, а модель выполняет команду успешно`);
      else if (out.error !== sc.then.error) fail(sc.id, `ожидалась ошибка ${sc.then.error}, модель даёт ${out.error}`);
    } else if ('error' in out) fail(sc.id, `ожидался успех, а модель даёт ошибку ${out.error}`);
    else {
      out.branches.forEach(b => coveredBranches.add(b));
      out.cells.forEach(c => coveredCells.add(c));
      const agentFx = hasAgentEffects(cmd);
      const formal = formalFields(cmd, agg, sc.when.args);
      for (const [t, list] of Object.entries(sc.then.states)) list.forEach((data, i) => {
        // агрегат в then — по id, иначе по порядку в given
        const tid = data.id ?? Object.keys(world[t] ?? {})[i];
        const got = out.world[t]?.[tid];
        if (!got) { fail(sc.id, `then: ${t} ${tid ?? `#${i + 1}`} нет в сценарии`); return; }
        const name = Object.keys(world[t]).length > 1 ? `${t} ${tid}` : t;
        for (const [k, v] of Object.entries(data))
          if (same(got[k], v)) continue;
          else if (agentFx && t === type && tid === targetId && !formal.own.has(k)) skip(sc.when.command, k, sc.id);
          else
            fail(sc.id, `then: ${name}.${k} = ${JSON.stringify(v)}, модель даёт ${JSON.stringify(got[k])}`);
      });
      if (out.created && !sc.then.created) fail(sc.id, `команда создаёт ${out.created.type}, но в then нет «created»`);
      if (!out.created && sc.then.created) fail(sc.id, `в then есть «created», но команда ничего не создаёт`);
      if (out.created && sc.then.created)
        for (const [k, v] of Object.entries(sc.then.created.data))
          if (same(out.created.state[k], v)) continue;
          else if (agentFx && !formal.created.has(k)) skip(sc.when.command, `created.${k}`, sc.id);
          else
            fail(sc.id, `then.created: ${k} = ${JSON.stringify(v)}, модель даёт ${JSON.stringify(out.created.state[k])}`);

      for (const [t, byId] of Object.entries(out.world)) for (const s of Object.values(byId))
        for (const inv of violated(ir.aggregates[t], s)) fail(sc.id, `после команды ${t} ${s.id} нарушает ${inv.id}`);
      if (out.created)
        for (const inv of violated(ir.aggregates[out.created.type], out.created.state))
          fail(sc.id, `созданный ${out.created.type} нарушает ${inv.id}`);

      const exp = sc.then.events.map(e => e.name).sort().join(', '), got = out.events.map(e => e.name).sort().join(', ');
      if (exp !== got) fail(sc.id, `then: события [${exp}], модель даёт [${got}]`);
      const seen: Record<string, number> = {}; // одноимённые события — по порядку появления
      for (const e of sc.then.events) {
        const k = seen[e.name] = (seen[e.name] ?? -1) + 1;
        const o = out.events.filter(x => x.name === e.name)[k];
        if (o && e.data) for (const [k, v] of Object.entries(e.data)) {
          if (!(k in o.data)) fail(sc.id, `then: у события ${e.name} нет поля «${k}»`);
          else if (!same(o.data[k], v)) fail(sc.id, `then: ${e.name}.${k} = ${JSON.stringify(v)}, модель даёт ${JSON.stringify(o.data[k])}`);
        }
      }
    }
  }
  if (errors === before) console.log(`  ✔ ${sc.id}`);
}
}

// ---------- 4. матрица и покрытие ----------
for (const [name, agg] of Object.entries(ir.aggregates)) {
  const states = agg.fields[agg.stateField].values!;
  const cmds = Object.entries(agg.commands).filter(([, c]) => !c.timer).map(([n]) => n);
  const cell = (s: string, c: string) => {
    const d = decide(agg, s, c);
    return d.kind === 'transition' ? `→ ${d.to.join(' | ')}`
      : d.kind === 'forbidden' ? `✗ ${d.error}`
      : d.kind === 'terminal' ? '✗ (правило)'
      : '?';
  };

  console.log(`\nМатрица ${name}  (→ переход, ✗ ошибка,${agg.terminalError ? ` ✗ (правило) — ${agg.terminalError} для конечных,` : ''} ? не решено, * есть сценарий)\n`);
  const w = Math.max(...states.flatMap(s => cmds.map(c => cell(s, c).length)), ...cmds.map(c => c.length)) + 4;
  const sw = Math.max(...states.map(x => x.length)) + 2;
  console.log(''.padEnd(sw) + cmds.map(c => c.padEnd(w)).join(''));
  for (const s of states)
    console.log(s.padEnd(sw) + cmds.map(c => (cell(s, c) + (coveredCells.has(`${name}|${s}×${c}`) ? ' *' : '')).padEnd(w)).join(''));

  // команда, поведение которой не зависит от статуса (из всех незавершённых, статус не меняет и не читает):
  // одного сценария достаточно для всех её ячеек
  const live = states.filter(s => !agg.terminal.includes(s));
  const independent = (c: string) => {
    const cmd = agg.commands[c];
    const exprs = [...(cmd.guards ?? []).map(g => g.expr), ...branchesOf(cmd).flatMap(b => [b.when ?? '', ...Object.values(b.set ?? {})])].join(' ');
    return live.every(s => cmd.from.includes(s)) && !Object.keys(cmd.forbidden ?? {}).length
      && branchesOf(cmd).every(b => !b.to) && !new RegExp(`\\bself\\.${agg.stateField}\\b`).test(exprs);
  };
  for (const c of cmds) if (independent(c) && live.some(s => coveredCells.has(`${name}|${s}×${c}`)))
    live.forEach(s => coveredCells.add(`${name}|${s}×${c}`));
  const open = states.flatMap(s => cmds.filter(c => decide(agg, s, c).kind === 'undecided').map(c => `${s} × ${c}`));
  const uncovered = states.flatMap(s => cmds
    .filter(c => ['transition', 'forbidden'].includes(decide(agg, s, c).kind) && !coveredCells.has(`${name}|${s}×${c}`))
    .map(c => `${s} × ${c}`));
  const uncoveredBranches = Object.entries(agg.commands).flatMap(([c, cmd]) =>
    cmd.branches ? cmd.branches.map((b, i) => [`${name}.${c}#${i}`, `${c}: ветка → ${b.to ?? 'без смены статуса'}${b.when ? ` (${b.when})` : ' (иначе)'}`] as const)
      .filter(([k]) => !coveredBranches.has(k)).map(([, txt]) => txt) : []);

  console.log(`\nВопросы к вам (${open.length}):`);
  open.forEach(q => console.log(`  ? ${q}`));
  console.log(`Решено, но нет сценария (${uncovered.length + uncoveredBranches.length}):`);
  [...uncovered, ...uncoveredBranches].forEach(q => console.log(`  - ${q}`));
}

// ---------- представления: сценарии ----------
const viewGaps: string[] = [];
for (const [aName, agg] of Object.entries(ir.aggregates))
  for (const [vName, v] of Object.entries(agg.views ?? {})) {
    if (!coveredViews.has(`${aName}.${vName}`)) viewGaps.push(`${vName}: нет сценария`);
    for (const g of v.guards ?? []) if (!coveredViewErrors.has(`${aName}.${vName}:${g.error}`)) viewGaps.push(`${vName}: нет сценария отказа ${g.error}`);
  }
if (Object.values(ir.aggregates).some(a => a.views)) {
  console.log(`\nПредставления без сценария (${viewGaps.length}):`);
  viewGaps.forEach(q => console.log(`  - ${q}`));
}

// ---------- 5. эффекты, которые пишет агент ----------
// Команда с параметрами без формальных эффектов (set) реализуется агентом в impl/.
// Компилятор не заметит, если агент забудет параметр, — заметить может только сценарий.
// Правила: (а) хотя бы один успешный сценарий проверяет что-то кроме статуса;
//          (б) параметр с именем поля агрегата проверяется хотя бы одним сценарием.
const warnings: string[] = [];
for (const [aName, agg] of Object.entries(ir.aggregates))
  for (const [cName, cmd] of Object.entries(agg.commands)) {
    const params = agentParams(cmd);
    if (!params.length) continue;
    const ok = files.flatMap(f => f.scenarios).filter(sc => sc.when?.command === cName && !('error' in sc.then));
    const asserted = new Set(ok.flatMap(sc => {
      const t = sc.then as any;
      return [...(t.states?.[aName] ?? []).flatMap((d: Dict) => Object.keys(d)), ...Object.keys(t.created?.data ?? {})];
    }).filter(f => f !== agg.stateField));
    if (!asserted.size)
      warnings.push(`${aName}.${cName}: ни один сценарий не проверяет, что команда меняет (кроме статуса) — параметры: ${params.join(', ')}`);
    for (const p of params) {
      const isField = agg.fields[p] || (cmd.creates && ir.aggregates[cmd.creates.aggregate]?.fields[p])
        || branchesOf(cmd).some(b => b.creates && ir.aggregates[b.creates.aggregate]?.fields[p]);
      if (isField && !asserted.has(p)) warnings.push(`${aName}.${cName}: параметр «${p}» совпадает с полем, но ни один сценарий не проверяет его запись`);
      if (!isField && asserted.size) {
        // параметр не совпадает с полем — проверим, что хотя бы сценарий передаёт его
        const passed = ok.some(sc => p in sc.when!.args);
        if (!passed) warnings.push(`${aName}.${cName}: параметр «${p}» не передаётся ни в одном успешном сценарии`);
      }
    }
  }
console.log(`\nПоля, которые меняет код агента (проверяют Go-тесты, симулятор пропускает) (${skipped.size}):`);
for (const [k, ids] of skipped) console.log(`  ${k}  — ${ids.join(', ')}`);
console.log(`\nЭффекты агента без проверки (${warnings.length}):`);
warnings.forEach(w => console.log(`  ! ${w}`));

console.log(`\nОшибок: ${errors}\n`);
process.exit(errors ? 1 : 0);
