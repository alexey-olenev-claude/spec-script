import { readFileSync } from 'node:fs';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { Environment } from '@marcbachmann/cel-js';
import { mentions } from './cel-go.ts';
import { loadProfile } from './rel.ts';
import { createHash } from 'node:crypto';

export type Dict = Record<string, any>;

// ---------- модель (IR) ----------

export type Field = { type: string; values?: string[]; default?: unknown; optional?: boolean };

// Создание нового агрегата командой.
export type Creates = {
  aggregate: string; status: string;
  link?: string;                  // поле нового агрегата, которое ссылается на исходный
  id?: string;                    // CEL: id нового агрегата (нет — IDs)
  backlink?: string;              // поле исходного агрегата, которое ссылается на новый
  copy?: string[];                // поля, копируемые из исходного
  set?: Record<string, string>;   // поля, вычисляемые CEL-выражением
  emits?: string[];               // события о созданном агрегате
};

// Ветка команды: первая ветка, чей `when` истинен (или без `when`), определяет результат.
export type Branch = {
  when?: string;                                   // CEL; доступны self и связанные агрегаты по имени связи
  to?: string;                                      // нет — статус не меняется (@keepStatus)
  emits: string[];
  invokes?: { relation: string; command: string; args?: Record<string, string> }[]; // вызовы команд связанных агрегатов по порядку, в той же транзакции
  invokesEach?: Each | Each[];                     // то же для каждого из @refs или @hasMany (в args и when — item); несколько — списком
  set?: Record<string, string>;                    // эффекты: поле self <- CEL (по состоянию до команды)
  creates?: Creates;
};

export type Command = {
  actors: string[]; from: string[]; timer?: boolean; internal?: boolean;
  to?: string; emits?: string[];                   // простая команда
  keepStatus?: boolean;                             // простая команда без смены статуса (to нет)
  branches?: Branch[];                             // или команда с ветками
  guards?: { expr: string; error: string }[];
  forbidden?: Record<string, string>;
  creates?: Creates;
  consistency?: 'transaction' | 'saga';
  relations?: Record<string, { aggregate: string; param: string; many?: true; optional?: true }>; // @refs/@ref на параметрах (optional — необязательный @ref)
  factory?: { id?: string };                       // фабрика: создаёт агрегат своего вида, self нет
};

// Представление: именованная выборка агрегатов только для чтения.
export type View = {
  actors: string[];
  params: Record<string, any>;
  relations?: Record<string, { aggregate: string; param: string; many?: boolean }>; // @ref/@refs на параметрах — в guards
  guards?: { expr: string; error: string }[];   // до выборки: input, actor, связи параметров
  filter?: string;                              // на каждый агрегат: self, его связи, input, actor
  order: { field: string; desc?: boolean }[];   // последний ключ — всегда id
  projection?: { model: string; fields: Record<string, string> };  // результат — модель-проекция, поля — CEL
};

export type Aggregate = {
  fields: Record<string, Field>; stateField: string; initial: string; terminal: string[];
  terminalError?: string;
  derived?: Record<string, string>;  // вычисляемые поля (CEL), например total
  relations?: Record<string, { aggregate: string; field?: string; param?: string; many?: boolean }>;
  examples?: Record<string, Dict>;
  invariants: { id: string; expr: string }[];
  unique?: { field: string; error: string }[];  // @unique: значение поля не повторяется среди агрегатов вида
  commands: Record<string, Command>;
  views?: Record<string, View>;
  hasMany?: Record<string, { aggregate: string; field: string; list?: true }>;   // обратные связи (только чтение)
  read?: { none?: true; actors?: string[]; guards?: string[] };                 // чтение по id
};
export type NotifyRule = { event: string; when?: string; to: string; text: string; link?: string; key?: string; many?: boolean; opt?: boolean; class?: string; classEnum?: string };
export type IR = { aggregates: Record<string, Aggregate>; events?: Record<string, Dict>;
  notify?: NotifyRule[]; unnotify?: { event: string; when?: string; key: string }[];
  eventRelations?: Record<string, Record<string, { aggregate: string; field: string; optional?: boolean }>> };

export type Each = { relation: string; command: string; args?: Record<string, string>; when?: string };
// invokesEach ветки списком (в IR один вызов — объектом, несколько — массивом)
export const eachesOf = (b: { invokesEach?: Each | Each[] } | undefined): Each[] =>
  !b?.invokesEach ? [] : Array.isArray(b.invokesEach) ? b.invokesEach : [b.invokesEach];

// Простая команда — это команда с одной веткой.
export const branchesOf = (cmd: Command): Branch[] =>
  cmd.branches ?? [{ to: cmd.to!, emits: cmd.emits ?? [], creates: cmd.creates, set: (cmd as any).set }];

// Параметры команды, которые модель не использует формально (ни в одном CEL как input.<имя>).
// Их эффект пишет агент в impl/ — для такой команды генерируется хук.
export function agentParams(cmd: Command): string[] {
  const exprs = [
    ...(cmd.guards ?? []).map(g => g.expr),
    ...branchesOf(cmd).flatMap(b => [b.when ?? '', ...Object.values(b.set ?? {}),
      ...Object.values(b.creates?.set ?? {}), b.creates?.id ?? '', (b.creates as any)?.when ?? '', ...(b.invokes ?? []).flatMap(i => [i.relation + '.', (i as any).when ?? '', ...Object.values(i.args ?? {})]),
      ...eachesOf(b).flatMap(e => [...Object.values(e.args ?? {}), e.when ?? '', e.relation + ' '])]),
    cmd.factory?.id ?? '',
  ].join(' ');
  // параметр связи (@ref/@refs) используется, если выражения читают связь
  const viaRel = new Set(Object.entries<any>(cmd.relations ?? {}).filter(([n]) => mentions(exprs, n)).map(([, r]) => r.param));
  return Object.keys((cmd as any).params ?? {}).filter(p => !viaRel.has(p) && !new RegExp(`\\binput\\.${p}\\b`).test(exprs));
}

// Состояние для статуса: умолчания полей <- образец base <- образец статуса <- отличия из сценария.
// null означает «поля нет».
export function instantiate(agg: Aggregate, status: string, overrides: Dict = {}): Dict {
  const layers = [
    Object.fromEntries(Object.entries(agg.fields).filter(([, f]) => f.default !== undefined).map(([k, f]) => [k, f.default])),
    agg.examples?.base ?? {},
    agg.examples?.[status] ?? {},
    overrides,
    { [agg.stateField]: status },
  ];
  const state: Dict = {};
  for (const layer of layers)
    for (const [k, v] of Object.entries(layer))
      if (k === '_comment') continue;
      else if (v === null) delete state[k];
      else state[k] = structuredClone(v);
  return state;
}

// Что модель говорит про ячейку «состояние × команда».
export type Decision =
  | { kind: 'transition'; to: string[] }
  | { kind: 'forbidden'; error: string }
  | { kind: 'terminal'; error: string }   // запрещено общим правилом для конечных состояний
  | { kind: 'undecided' };

export function decide(agg: Aggregate, status: string, cmdName: string): Decision {
  const cmd = agg.commands[cmdName];
  if (cmd.forbidden?.[status]) return { kind: 'forbidden', error: cmd.forbidden[status] };
  if (cmd.from.includes(status)) return { kind: 'transition', to: [...new Set(branchesOf(cmd).map(b => b.to ?? status))] };
  if (agg.terminalError && agg.terminal.includes(status)) return { kind: 'terminal', error: agg.terminalError };
  return { kind: 'undecided' };
}

// Ошибки инструментов (specrt), а не модели: в сценарии then.error они пишутся так же, в Go — specrt.Err<Имя>.
export const BUILTIN_ERRORS = ['NoWorkCalendar', 'NotFound', 'AlreadyExists', 'ActorNotAllowed', 'InvalidInput', 'Conflict', 'PreconditionFailed', 'Unauthenticated'];
export const errGo = (e: string) => (BUILTIN_ERRORS.includes(e) ? `specrt.Err${e}` : `domain.Err${e}`);

// Найти агрегат, которому принадлежит команда.
export const ownerOf = (ir: IR, cmdName: string): string | undefined =>
  Object.entries(ir.aggregates).find(([, a]) => a.commands[cmdName])?.[0];
export const viewOwnerOf = (ir: IR, view: string): string | undefined =>
  Object.entries(ir.aggregates).find(([, a]) => a.views?.[view])?.[0];

// Вид id агрегата: text — строка (по умолчанию); number — число из базы (profile: storage.keys: bigint); uuid — UUIDv7 (@externalId).
export type IdKind = 'text' | 'number' | 'uuid';
export const idKind = (ir: IR, type: string, profile: any = loadProfile()): IdKind =>
  (ir.aggregates[type] as any)?.dictionary ? 'text'   // справочник: id — код значения
  : (ir.aggregates[type] as any)?.externalId ? 'uuid' : profile?.storage?.keys === 'bigint' ? 'number' : 'text';
export const idKinds = (ir: IR, profile: any = loadProfile()): Record<string, IdKind> =>
  Object.fromEntries(Object.keys(ir.aggregates).map(t => [t, idKind(ir, t, profile)]));
export const idLooksLike = (kind: IdKind, id: string) => kind === 'number' ? /^[1-9]\d{0,17}$/.test(id)
  : kind === 'uuid' ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) : true;
// Предсказуемый id созданного — то же правило, что specrt.DerivedIDs в Go: source — агрегат, чья команда создаёт ('' — фабрика).
export function derivedId(kind: IdKind, type: string, source: string): string {
  if (kind === 'number') {
    let h = 0x811c9dc5;
    for (const b of Buffer.from(`${type}|${source}`, 'utf8')) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; }
    return String(h + 1_000_000);
  }
  if (kind === 'uuid') {
    const b = createHash('sha1').update(`${type}|${source}`, 'utf8').digest().subarray(0, 16);
    b[6] = (b[6] & 0x0f) | 0x50; b[8] = (b[8] & 0x3f) | 0x80;
    const x = b.toString('hex');
    return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
  }
  return source ? `${source}-r` : `${type.toLowerCase()}-new`;
}

// id созданного агрегата в сценарии без id в then.created — как в Go-тестах: по правилам модели (DerivedIDs, creates.id).
// self — агрегат команды из given (с вычисляемыми полями); связи в выражении id — не вычислить: id нужен в then.created.
export function createdIdOf(ir: IR, sc: CommandScenario, type: string, crType: string): string {
  const cmd: any = ir.aggregates[type].commands[sc.when.command], F = !!cmd.factory;
  const ctx: Dict = { input: sc.when.args, actor: { id: sc.when.as ?? '' } };
  const agg = ir.aggregates[type];
  const list = sc.given[type] ?? [];
  const data = F ? undefined : (sc.when.on ? list.find(d => (d.id ?? instantiate(agg, d[agg.stateField], d).id) === sc.when.on) : list[0]);
  const self = data ? withDerived(agg, instantiate(agg, data[agg.stateField], data)) : undefined;
  const mainId: string = F ? (cmd.factory.id ? String(celValue(cmd.factory.id, ctx)) : derivedId(idKind(ir, type), type, '')) : self!.id;
  if (F && crType === type) return mainId;
  const def = branchesOf(cmd).map((b: any) => b.creates).find((x: any) => x?.aggregate === crType);
  if (!def?.id) return derivedId(idKind(ir, crType), crType, mainId);
  try { return String(celValue(def.id, { ...ctx, self: F ? { id: mainId } : self })); }
  catch { throw new Error(`id созданного ${crType} не вычислить по given (${def.id}) — укажите id в then.created`); }
}

// ---------- сценарии ----------

// as — кто именно выполняет (actor.id в CEL); нет — пусто. on — id агрегата, если в given их несколько (иначе первый).
export type When = { command: string; args: Dict; actor: string; as?: string; on?: string };
export type Then =
  | { error: string }
  | { states: Record<string, Dict[]>; created: { type: string; data: Dict }[]; events: EventExpect[];
      notified?: Dict[];       // уведомления (@notify) по порядку: { to, text, link?, key? }; нет ключа — не проверяются
      withdrawn?: string[] };  // ключи снятых уведомлений (@unnotify)
// Событие в then: имя или { Имя: { поле: значение } } — проверяются только перечисленные поля.
export type EventExpect = { name: string; data?: Dict };
// Запрос к представлению: query: { Имя: { параметры }, by, as }; then: { ids: [...] } (по порядку) или { error }.
export type Query = { view: string; args: Dict; actor: string; as?: string };
// then запроса: ids — агрегаты по порядку; items — проекции по порядку (сравниваются указанные поля)
export type QueryThen = { error: string } | { ids: string[] } | { items: Dict[] };
// Чтение по id: read: { Homework: hw-1, by, as }; then: { Homework: { поля } } или { error }.
export type Read = { type: string; id: string; actor: string; as?: string };
export type ReadThen = { error: string } | { fields: Dict };
type Common = {
  id: string; section: string; title: string; why?: string;
  given: Record<string, Dict[]>; // тип агрегата -> отличия от образца (несколько агрегатов вида — списком)
};
export type CommandScenario = Common & { when: When; then: Then; query?: undefined; read?: undefined };
export type QueryScenario = Common & { query: Query; then: QueryThen; when?: undefined; read?: undefined };
export type ReadScenario = Common & { read: Read; then: ReadThen; when?: undefined; query?: undefined };
export type Scenario = CommandScenario | QueryScenario | ReadScenario;
export type ScenarioFile = {
  title: string; intro?: string;
  sections: Record<string, { title: string; text?: string }>;
  scenarios: Scenario[];
};

export const loadIR = (path: string): IR => JSON.parse(readFileSync(path, 'utf8'));

// Ключи с большой буквы — типы/команды, остальные — служебные (by, events, error, created).
const typed = (o: Dict): Record<string, Dict> =>
  Object.fromEntries(Object.entries(o).filter(([k]) => /^[A-Z]/.test(k)).map(([k, v]) => [k, v ?? {}]));
// то же, но значение — список: { Homework: {...} } и { Homework: [{...}, {...}] }
const typedList = (o: Dict): Record<string, Dict[]> =>
  Object.fromEntries(Object.entries(typed(o)).map(([k, v]) => [k, Array.isArray(v) ? v.map(x => x ?? {}) : [v]]));

export function parseWhen(o: Dict, id: string): When {
  const keys = Object.keys(typed(o));
  if (keys.length !== 1) throw new Error(`${id}: в when должна быть ровно одна команда, найдено: [${keys}]`);
  if (!o.by) throw new Error(`${id}: в when нет «by»`);
  return { command: keys[0], args: o[keys[0]] ?? {}, actor: o.by, ...(o.as !== undefined ? { as: String(o.as) } : {}), ...(o.on !== undefined ? { on: String(o.on) } : {}) };
}

export function parseThen(o: Dict, id: string): Then {
  if (o.error) return { error: o.error };
  // created: { Account: {...}, Child: {...} } — созданные агрегаты (по одному каждого вида)
  const created = Object.entries(typed(o.created ?? {})).map(([type, data]) => ({ type, data }));
  if (o.created && !created.length) throw new Error(`${id}: в then.created нет агрегата`);
  const events = (o.events ?? []).map((e: any): EventExpect => {
    if (typeof e === 'string') return { name: e };
    const k = Object.keys(e ?? {});
    if (k.length !== 1) throw new Error(`${id}: событие в then.events — имя или { Имя: { поля } }`);
    return { name: k[0], data: e[k[0]] ?? {} };
  });
  for (const k of ['notified', 'withdrawn']) if (o[k] !== undefined && !Array.isArray(o[k])) throw new Error(`${id}: then.${k} — список ([] — пусто)`);
  for (const n of o.notified ?? []) if (typeof n?.to !== 'string' || typeof n?.text !== 'string') throw new Error(`${id}: then.notified — [{ to: id, text: "…", link?, key? }]`);
  return { states: typedList(o), created, events, ...(o.notified ? { notified: o.notified } : {}), ...(o.withdrawn ? { withdrawn: o.withdrawn.map(String) } : {}) };
}

export function parseQuery(o: Dict, id: string): Query {
  const keys = Object.keys(typed(o));
  if (keys.length !== 1) throw new Error(`${id}: в query должно быть ровно одно представление, найдено: [${keys}]`);
  if (!o.by) throw new Error(`${id}: в query нет «by»`);
  return { view: keys[0], args: o[keys[0]] ?? {}, actor: o.by, ...(o.as !== undefined ? { as: String(o.as) } : {}) };
}

export function parseQueryThen(o: Dict, id: string): QueryThen {
  if (o.error) return { error: o.error };
  if (Array.isArray(o.items)) return { items: o.items.map((x: any) => x ?? {}) };
  if (!Array.isArray(o.ids)) throw new Error(`${id}: then запроса — { ids: [id, ...] } (по порядку; [] — пусто), { items: [{ поля }, ...] } для проекции или { error }`);
  return { ids: o.ids.map(String) };
}

export function parseRead(o: Dict, id: string): Read {
  const keys = Object.keys(typed(o));
  if (keys.length !== 1) throw new Error(`${id}: в read — ровно один агрегат: { Homework: hw-1, by, as }`);
  if (!o.by) throw new Error(`${id}: в read нет «by»`);
  return { type: keys[0], id: String(o[keys[0]]), actor: o.by, ...(o.as !== undefined ? { as: String(o.as) } : {}) };
}

export function parseReadThen(o: Dict, id: string): ReadThen {
  if (o.error) return { error: o.error };
  const t = Object.entries(typed(o));
  if (t.length !== 1) throw new Error(`${id}: then чтения — { Агрегат: { поля } } или { error }`);
  return { fields: t[0][1] };
}

export function loadScenarios(path: string): ScenarioFile {
  const doc = parseYaml(readFileSync(path, 'utf8'));
  doc.scenarios = doc.scenarios.map((s: Dict) => {
    if ([s.query, s.when, s.read].filter(Boolean).length > 1) throw new Error(`${s.id}: в сценарии нужно одно из when, query, read`);
    if (s.read) return { ...s, given: typedList(s.given ?? {}), read: parseRead(s.read, s.id), then: parseReadThen(s.then ?? {}, s.id) };
    if (s.query) return { ...s, given: typedList(s.given ?? {}), query: parseQuery(s.query, s.id), then: parseQueryThen(s.then ?? {}, s.id) };
    return { ...s, given: typedList(s.given), when: parseWhen(s.when, s.id), then: parseThen(s.then, s.id) };
  });
  return doc;
}

// Компактная запись для людей: Invoice { status: Draft, lines: [] }
export const compact = (type: string, data: Dict): string => {
  const body = Object.keys(data).length ? ' ' + stringifyYaml(data, { collectionStyle: 'flow' }).trim() : '';
  return type + body;
};

// ---------- CEL ----------
// Деньги — целые числа (минимальные единицы). CEL строго различает int и double,
// поэтому целые JS-числа передаются как BigInt (int в CEL) и возвращаются обратно.

// Строки — так же, как в Go (specrt): у встроенных в cel-js trim/lowerAscii/matches другая семантика
// (lowerAscii трогает кириллицу, trim — другой набор пробелов, matches — RegExp без флага u).
// Их имена переопределить нельзя, поэтому вызовы переименовываются перед вычислением (вне литералов).
//   trim — пробельные символы по краям, как strings.TrimSpace (unicode.IsSpace);
//   lowerAscii — только A–Z; matches — поиск в любом месте, как regexp.MatchString (выражение проверено на RE2 в модели).
const SPACE = '[\\t\\n\\v\\f\\r \\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000]';
const trimRe = new RegExp(`^${SPACE}+|${SPACE}+$`, 'gu');
const reCache = new Map<string, RegExp>();
// нормализация параметра (@trim, @lowerAscii) — те же функции, что trim()/lowerAscii() в CEL
export const NORMALIZE: Record<string, (x: string) => string> = {
  trim: x => x.replace(trimRe, ''), lowerAscii: x => x.replace(/[A-Z]/g, c => c.toLowerCase()) };
// литералы словаря — структуры проекций (поля разных типов): без требования однородности
const env = new Environment({ unlistedVariablesAreDyn: true, homogeneousAggregateLiterals: false })
  .registerFunction('addDays(string, int): string', (d: string, n: bigint) => {
    const t = new Date(d + 'T00:00:00Z');
    if (isNaN(t.getTime())) return d;
    t.setUTCDate(t.getUTCDate() + Number(n));
    return t.toISOString().slice(0, 10);
  })
  .registerFunction('sum(list<dyn>): int', (l: bigint[]) => l.reduce((a, b) => a + b, 0n))
  .registerFunction('string.specTrim(): string', (x: string) => x.replace(trimRe, ''))
  .registerFunction('string.specLowerAscii(): string', (x: string) => x.replace(/[A-Z]/g, c => c.toLowerCase()))
  .registerFunction('string.specMatches(string): bool', (x: string, re: string) => {
    if (!reCache.has(re)) reCache.set(re, new RegExp(re, 'u'));
    return reCache.get(re)!.test(x);
  });

// производственный календарь (@workCalendar) для addWorkDays / workDaysBetween — как specrt.WorkCalendar в Go.
// Источник задаёт симулятор (года — из given); года нет — NoWorkCalendarError: команда отказывает ошибкой NoWorkCalendar.
export class NoWorkCalendarError extends Error { constructor(year: number) { super(`нет производственного календаря на ${year} год`); } }
let calendarSource: (year: number) => { holidays?: string[]; workdays?: string[] } | undefined = () => undefined;
export const setWorkCalendar = (f: typeof calendarSource) => { calendarSource = f; };
const isWorkDay = (t: Date): boolean => {
  const y = calendarSource(t.getUTCFullYear());
  if (!y) throw new NoWorkCalendarError(t.getUTCFullYear());
  const d = t.toISOString().slice(0, 10);
  if ((y.workdays ?? []).includes(d)) return true;
  if ((y.holidays ?? []).includes(d)) return false;
  return t.getUTCDay() !== 0 && t.getUTCDay() !== 6;
};
env.registerFunction('addWorkDays(string, int): string', (d: string, n: bigint) => {
  const t = new Date(d + 'T00:00:00Z');
  if (isNaN(t.getTime())) return d;
  let k = Number(n); const step = k < 0 ? -1 : 1; k = Math.abs(k);
  while (k > 0) { t.setUTCDate(t.getUTCDate() + step); if (isWorkDay(t)) k--; }
  return t.toISOString().slice(0, 10);
})
  .registerFunction('workDaysBetween(string, string): int', (a: string, b: string) => {
    let ta = new Date(a + 'T00:00:00Z'), tb = new Date(b + 'T00:00:00Z');
    if (isNaN(ta.getTime()) || isNaN(tb.getTime())) return 0n;
    let sign = 1n;
    if (tb < ta) { [ta, tb] = [tb, ta]; sign = -1n; }
    let n = 0n;
    for (const t = new Date(ta); ; ) { t.setUTCDate(t.getUTCDate() + 1); if (t > tb) break; if (isWorkDay(t)) n++; }
    return sign * n;
  });

const renamed = new Map<string, string>();
function rewrite(expr: string): string {
  if (renamed.has(expr)) return renamed.get(expr)!;
  let out = '', i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === "'" || ch === '"') {   // литерал — как есть
      let j = i + 1;
      while (j < expr.length && expr[j] !== ch) j += expr[j] === '\\' ? 2 : 1;
      out += expr.slice(i, j + 1); i = j + 1; continue;
    }
    const m = /^\.(trim|lowerAscii|matches)\s*\(/.exec(expr.slice(i));
    if (m) { out += `.spec${m[1][0].toUpperCase()}${m[1].slice(1)}(`; i += m[0].length; continue; }
    // null — dyn(null): иначе cel-js не примет `c ? 'Request' : null` (ветки разных типов); в Go это необязательное значение
    if (/^null\b/.test(expr.slice(i)) && !/[\w.]/.test(expr[i - 1] ?? '')) { out += 'dyn(null)'; i += 4; continue; }
    out += ch; i++;
  }
  renamed.set(expr, out);
  return out;
}

const toCel = (v: unknown): unknown =>
  typeof v === 'number' && Number.isInteger(v) ? BigInt(v)
  : Array.isArray(v) ? v.map(toCel)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toCel(x)]))
  : v;
const fromCel = (v: unknown): unknown =>
  typeof v === 'bigint' ? Number(v)
  : Array.isArray(v) ? v.map(fromCel)
  : v instanceof Map ? Object.fromEntries([...v].map(([k, x]) => [k, fromCel(x)]))
  : v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fromCel(x)]))
  : v;

export const celValue = (expr: string, ctx: Dict): unknown => fromCel(env.evaluate(rewrite(expr), toCel(ctx) as Dict));
export const cel = (expr: string, ctx: Dict): boolean => celValue(expr, ctx) === true;

// Состояние + вычисляемые поля
// (по порядку объявления: следующее поле может ссылаться на предыдущее, например remaining на total)
export const withDerived = (agg: Aggregate, s: Dict): Dict => {
  const out = { ...s };
  for (const [k, e] of Object.entries(agg.derived ?? {})) out[k] = celValue(e, { self: out });
  return out;
};
