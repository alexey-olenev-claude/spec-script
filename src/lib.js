import { readFileSync } from 'node:fs';
import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { Environment } from '@marcbachmann/cel-js';
import { mentions } from './cel-go.js';
import { loadProfile } from './rel.js';
import { createHash } from 'node:crypto';

                                       

// ---------- модель (IR) ----------

                                                                                               

// Создание нового агрегата командой.
                       
                                    
                                                                                        
                                                                        
                                                                                        
                                                                  
                                                                     
                                                                 
  

// Ветка команды: первая ветка, чей `when` истинен (или без `when`), определяет результат.
                      
                                                                                                            
                                                                                             
                  
                                                                                                                                                        
                                                                                                                                         
                                                                                                         
                    
  

                       
                                                                        
                                                                     
                                                                                                 
                                                                           
                                             
                                     
                    
                                       
                                                                                                                                                              
                                                                                                    
  

// Представление: именованная выборка агрегатов только для чтения.
                    
                   
                              
                                                                                                                          
                                                                                             
                                                                                                   
                                                                             
                                                                                                             
  

                         
                                                                                         
                         
                                                                              
                                                                                                    
                                  
                                             
                                                                                                             
                                    
                               
                                                                                                                  
                                                                                               
  
                                                                                                                                                                                    
                                                                                        
                                                                                    
                                                                                                              

                                                                                                       
// invokesEach ветки списком (в IR один вызов — объектом, несколько — массивом)
export const eachesOf = (b                                             )         =>
  !b?.invokesEach ? [] : Array.isArray(b.invokesEach) ? b.invokesEach : [b.invokesEach];

// Простая команда — это команда с одной веткой.
export const branchesOf = (cmd         )           =>
  cmd.branches ?? [{ to: cmd.to , emits: cmd.emits ?? [], creates: cmd.creates, set: (cmd       ).set }];

// Параметры команды, которые модель не использует формально (ни в одном CEL как input.<имя>).
// Их эффект пишет агент в impl/ — для такой команды генерируется хук.
export function agentParams(cmd         )           {
  const exprs = [
    ...(cmd.guards ?? []).map(g => g.expr),
    ...branchesOf(cmd).flatMap(b => [b.when ?? '', ...Object.values(b.set ?? {}),
      ...Object.values(b.creates?.set ?? {}), b.creates?.id ?? '', (b.creates       )?.when ?? '', ...(b.invokes ?? []).flatMap(i => [i.relation + '.', (i       ).when ?? '', ...Object.values(i.args ?? {})]),
      ...eachesOf(b).flatMap(e => [...Object.values(e.args ?? {}), e.when ?? '', e.relation + ' '])]),
    cmd.factory?.id ?? '',
  ].join(' ');
  // параметр связи (@ref/@refs) используется, если выражения читают связь
  const viaRel = new Set(Object.entries     (cmd.relations ?? {}).filter(([n]) => mentions(exprs, n)).map(([, r]) => r.param));
  return Object.keys((cmd       ).params ?? {}).filter(p => !viaRel.has(p) && !new RegExp(`\\binput\\.${p}\\b`).test(exprs));
}

// Состояние для статуса: умолчания полей <- образец base <- образец статуса <- отличия из сценария.
// null означает «поля нет».
export function instantiate(agg           , status        , overrides       = {})       {
  const layers = [
    Object.fromEntries(Object.entries(agg.fields).filter(([, f]) => f.default !== undefined).map(([k, f]) => [k, f.default])),
    agg.examples?.base ?? {},
    agg.examples?.[status] ?? {},
    overrides,
    { [agg.stateField]: status },
  ];
  const state       = {};
  for (const layer of layers)
    for (const [k, v] of Object.entries(layer))
      if (k === '_comment') continue;
      else if (v === null) delete state[k];
      else state[k] = structuredClone(v);
  return state;
}

// Что модель говорит про ячейку «состояние × команда».
                      
                                        
                                        
                                                                                            
                          

export function decide(agg           , status        , cmdName        )           {
  const cmd = agg.commands[cmdName];
  if (cmd.forbidden?.[status]) return { kind: 'forbidden', error: cmd.forbidden[status] };
  if (cmd.from.includes(status)) return { kind: 'transition', to: [...new Set(branchesOf(cmd).map(b => b.to ?? status))] };
  if (agg.terminalError && agg.terminal.includes(status)) return { kind: 'terminal', error: agg.terminalError };
  return { kind: 'undecided' };
}

// Ошибки инструментов (specrt), а не модели: в сценарии then.error они пишутся так же, в Go — specrt.Err<Имя>.
export const BUILTIN_ERRORS = ['NoWorkCalendar', 'NotFound', 'AlreadyExists', 'ActorNotAllowed', 'InvalidInput', 'Conflict', 'PreconditionFailed', 'Unauthenticated'];
export const errGo = (e        ) => (BUILTIN_ERRORS.includes(e) ? `specrt.Err${e}` : `domain.Err${e}`);

// Найти агрегат, которому принадлежит команда.
export const ownerOf = (ir    , cmdName        )                     =>
  Object.entries(ir.aggregates).find(([, a]) => a.commands[cmdName])?.[0];
export const viewOwnerOf = (ir    , view        )                     =>
  Object.entries(ir.aggregates).find(([, a]) => a.views?.[view])?.[0];

// Вид id агрегата: text — строка (по умолчанию); number — число из базы (profile: storage.keys: bigint); uuid — UUIDv7 (@externalId).
                                                
export const idKind = (ir    , type        , profile      = loadProfile())         =>
  (ir.aggregates[type]       )?.dictionary ? 'text'   // справочник: id — код значения
  : (ir.aggregates[type]       )?.externalId ? 'uuid' : profile?.storage?.keys === 'bigint' ? 'number' : 'text';
export const idKinds = (ir    , profile      = loadProfile())                         =>
  Object.fromEntries(Object.keys(ir.aggregates).map(t => [t, idKind(ir, t, profile)]));
export const idLooksLike = (kind        , id        ) => kind === 'number' ? /^[1-9]\d{0,17}$/.test(id)
  : kind === 'uuid' ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id) : true;
// Предсказуемый id созданного — то же правило, что specrt.DerivedIDs в Go: source — агрегат, чья команда создаёт ('' — фабрика).
export function derivedId(kind        , type        , source        )         {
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
export function createdIdOf(ir    , sc                 , type        , crType        )         {
  const cmd      = ir.aggregates[type].commands[sc.when.command], F = !!cmd.factory;
  const ctx       = { input: sc.when.args, actor: { id: sc.when.as ?? '' } };
  const agg = ir.aggregates[type];
  const list = sc.given[type] ?? [];
  const data = F ? undefined : (sc.when.on ? list.find(d => (d.id ?? instantiate(agg, d[agg.stateField], d).id) === sc.when.on) : list[0]);
  const self = data ? withDerived(agg, instantiate(agg, data[agg.stateField], data)) : undefined;
  const mainId         = F ? (cmd.factory.id ? String(celValue(cmd.factory.id, ctx)) : derivedId(idKind(ir, type), type, '')) : self .id;
  if (F && crType === type) return mainId;
  const def = branchesOf(cmd).map((b     ) => b.creates).find((x     ) => x?.aggregate === crType);
  if (!def?.id) return derivedId(idKind(ir, crType), crType, mainId);
  try { return String(celValue(def.id, { ...ctx, self: F ? { id: mainId } : self })); }
  catch { throw new Error(`id созданного ${crType} не вычислить по given (${def.id}) — укажите id в then.created`); }
}

// ---------- сценарии ----------

// as — кто именно выполняет (actor.id в CEL); нет — пусто. on — id агрегата, если в given их несколько (иначе первый).
                                                                                            
                  
                     
                                                                                                     
                                                                                                                         
                               // ключи снятых уведомлений (@unnotify)
// Событие в then: имя или { Имя: { поле: значение } } — проверяются только перечисленные поля.
                                                        
// Запрос к представлению: query: { Имя: { параметры }, by, as }; then: { ids: [...] } (по порядку) или { error }.
                                                                             
// then запроса: ids — агрегаты по порядку; items — проекции по порядку (сравниваются указанные поля)
                                                                                  
// Чтение по id: read: { Homework: hw-1, by, as }; then: { Homework: { поля } } или { error }.
                                                                            
                                                            
               
                                                           
                                                                                                           
  
                                                                                                       
                                                                                                           
                                                                                                        
                                                                      
                            
                                
                                                             
                        
  

export const loadIR = (path        )     => JSON.parse(readFileSync(path, 'utf8'));

// Ключи с большой буквы — типы/команды, остальные — служебные (by, events, error, created).
const typed = (o      )                       =>
  Object.fromEntries(Object.entries(o).filter(([k]) => /^[A-Z]/.test(k)).map(([k, v]) => [k, v ?? {}]));
// то же, но значение — список: { Homework: {...} } и { Homework: [{...}, {...}] }
const typedList = (o      )                         =>
  Object.fromEntries(Object.entries(typed(o)).map(([k, v]) => [k, Array.isArray(v) ? v.map(x => x ?? {}) : [v]]));

export function parseWhen(o      , id        )       {
  const keys = Object.keys(typed(o));
  if (keys.length !== 1) throw new Error(`${id}: в when должна быть ровно одна команда, найдено: [${keys}]`);
  if (!o.by) throw new Error(`${id}: в when нет «by»`);
  return { command: keys[0], args: o[keys[0]] ?? {}, actor: o.by, ...(o.as !== undefined ? { as: String(o.as) } : {}), ...(o.on !== undefined ? { on: String(o.on) } : {}) };
}

export function parseThen(o      , id        )       {
  if (o.error) return { error: o.error };
  // created: { Account: {...}, Child: {...} } — созданные агрегаты (по одному каждого вида)
  const created = Object.entries(typed(o.created ?? {})).map(([type, data]) => ({ type, data }));
  if (o.created && !created.length) throw new Error(`${id}: в then.created нет агрегата`);
  const events = (o.events ?? []).map((e     )              => {
    if (typeof e === 'string') return { name: e };
    const k = Object.keys(e ?? {});
    if (k.length !== 1) throw new Error(`${id}: событие в then.events — имя или { Имя: { поля } }`);
    return { name: k[0], data: e[k[0]] ?? {} };
  });
  for (const k of ['notified', 'withdrawn']) if (o[k] !== undefined && !Array.isArray(o[k])) throw new Error(`${id}: then.${k} — список ([] — пусто)`);
  for (const n of o.notified ?? []) if (typeof n?.to !== 'string' || typeof n?.text !== 'string') throw new Error(`${id}: then.notified — [{ to: id, text: "…", link?, key? }]`);
  return { states: typedList(o), created, events, ...(o.notified ? { notified: o.notified } : {}), ...(o.withdrawn ? { withdrawn: o.withdrawn.map(String) } : {}) };
}

export function parseQuery(o      , id        )        {
  const keys = Object.keys(typed(o));
  if (keys.length !== 1) throw new Error(`${id}: в query должно быть ровно одно представление, найдено: [${keys}]`);
  if (!o.by) throw new Error(`${id}: в query нет «by»`);
  return { view: keys[0], args: o[keys[0]] ?? {}, actor: o.by, ...(o.as !== undefined ? { as: String(o.as) } : {}) };
}

export function parseQueryThen(o      , id        )            {
  if (o.error) return { error: o.error };
  if (Array.isArray(o.items)) return { items: o.items.map((x     ) => x ?? {}) };
  if (!Array.isArray(o.ids)) throw new Error(`${id}: then запроса — { ids: [id, ...] } (по порядку; [] — пусто), { items: [{ поля }, ...] } для проекции или { error }`);
  return { ids: o.ids.map(String) };
}

export function parseRead(o      , id        )       {
  const keys = Object.keys(typed(o));
  if (keys.length !== 1) throw new Error(`${id}: в read — ровно один агрегат: { Homework: hw-1, by, as }`);
  if (!o.by) throw new Error(`${id}: в read нет «by»`);
  return { type: keys[0], id: String(o[keys[0]]), actor: o.by, ...(o.as !== undefined ? { as: String(o.as) } : {}) };
}

export function parseReadThen(o      , id        )           {
  if (o.error) return { error: o.error };
  const t = Object.entries(typed(o));
  if (t.length !== 1) throw new Error(`${id}: then чтения — { Агрегат: { поля } } или { error }`);
  return { fields: t[0][1] };
}

export function loadScenarios(path        )               {
  const doc = parseYaml(readFileSync(path, 'utf8'));
  doc.scenarios = doc.scenarios.map((s      ) => {
    if ([s.query, s.when, s.read].filter(Boolean).length > 1) throw new Error(`${s.id}: в сценарии нужно одно из when, query, read`);
    if (s.read) return { ...s, given: typedList(s.given ?? {}), read: parseRead(s.read, s.id), then: parseReadThen(s.then ?? {}, s.id) };
    if (s.query) return { ...s, given: typedList(s.given ?? {}), query: parseQuery(s.query, s.id), then: parseQueryThen(s.then ?? {}, s.id) };
    return { ...s, given: typedList(s.given), when: parseWhen(s.when, s.id), then: parseThen(s.then, s.id) };
  });
  return doc;
}

// Компактная запись для людей: Invoice { status: Draft, lines: [] }
export const compact = (type        , data      )         => {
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
const reCache = new Map                ();
// нормализация параметра (@trim, @lowerAscii) — те же функции, что trim()/lowerAscii() в CEL
export const NORMALIZE                                        = {
  trim: x => x.replace(trimRe, ''), lowerAscii: x => x.replace(/[A-Z]/g, c => c.toLowerCase()) };
// литералы словаря — структуры проекций (поля разных типов): без требования однородности
const env = new Environment({ unlistedVariablesAreDyn: true, homogeneousAggregateLiterals: false })
  .registerFunction('addDays(string, int): string', (d        , n        ) => {
    const t = new Date(d + 'T00:00:00Z');
    if (isNaN(t.getTime())) return d;
    t.setUTCDate(t.getUTCDate() + Number(n));
    return t.toISOString().slice(0, 10);
  })
  .registerFunction('sum(list<dyn>): int', (l          ) => l.reduce((a, b) => a + b, 0n))
  .registerFunction('string.specTrim(): string', (x        ) => x.replace(trimRe, ''))
  .registerFunction('string.specLowerAscii(): string', (x        ) => x.replace(/[A-Z]/g, c => c.toLowerCase()))
  .registerFunction('string.specMatches(string): bool', (x        , re        ) => {
    if (!reCache.has(re)) reCache.set(re, new RegExp(re, 'u'));
    return reCache.get(re) .test(x);
  });

// производственный календарь (@workCalendar) для addWorkDays / workDaysBetween — как specrt.WorkCalendar в Go.
// Источник задаёт симулятор (года — из given); года нет — NoWorkCalendarError: команда отказывает ошибкой NoWorkCalendar.
export class NoWorkCalendarError extends Error { constructor(year        ) { super(`нет производственного календаря на ${year} год`); } }
let calendarSource                                                                             = () => undefined;
export const setWorkCalendar = (f                       ) => { calendarSource = f; };
const isWorkDay = (t      )          => {
  const y = calendarSource(t.getUTCFullYear());
  if (!y) throw new NoWorkCalendarError(t.getUTCFullYear());
  const d = t.toISOString().slice(0, 10);
  if ((y.workdays ?? []).includes(d)) return true;
  if ((y.holidays ?? []).includes(d)) return false;
  return t.getUTCDay() !== 0 && t.getUTCDay() !== 6;
};
env.registerFunction('addWorkDays(string, int): string', (d        , n        ) => {
  const t = new Date(d + 'T00:00:00Z');
  if (isNaN(t.getTime())) return d;
  let k = Number(n); const step = k < 0 ? -1 : 1; k = Math.abs(k);
  while (k > 0) { t.setUTCDate(t.getUTCDate() + step); if (isWorkDay(t)) k--; }
  return t.toISOString().slice(0, 10);
})
  .registerFunction('workDaysBetween(string, string): int', (a        , b        ) => {
    let ta = new Date(a + 'T00:00:00Z'), tb = new Date(b + 'T00:00:00Z');
    if (isNaN(ta.getTime()) || isNaN(tb.getTime())) return 0n;
    let sign = 1n;
    if (tb < ta) { [ta, tb] = [tb, ta]; sign = -1n; }
    let n = 0n;
    for (const t = new Date(ta); ; ) { t.setUTCDate(t.getUTCDate() + 1); if (t > tb) break; if (isWorkDay(t)) n++; }
    return sign * n;
  });

const renamed = new Map                ();
function rewrite(expr        )         {
  if (renamed.has(expr)) return renamed.get(expr) ;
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

const toCel = (v         )          =>
  typeof v === 'number' && Number.isInteger(v) ? BigInt(v)
  : Array.isArray(v) ? v.map(toCel)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toCel(x)]))
  : v;
const fromCel = (v         )          =>
  typeof v === 'bigint' ? Number(v)
  : Array.isArray(v) ? v.map(fromCel)
  : v instanceof Map ? Object.fromEntries([...v].map(([k, x]) => [k, fromCel(x)]))
  : v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fromCel(x)]))
  : v;

export const celValue = (expr        , ctx      )          => fromCel(env.evaluate(rewrite(expr), toCel(ctx)        ));
export const cel = (expr        , ctx      )          => celValue(expr, ctx) === true;

// Состояние + вычисляемые поля
// (по порядку объявления: следующее поле может ссылаться на предыдущее, например remaining на total)
export const withDerived = (agg           , s      )       => {
  const out = { ...s };
  for (const [k, e] of Object.entries(agg.derived ?? {})) out[k] = celValue(e, { self: out });
  return out;
};
