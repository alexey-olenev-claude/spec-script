// @filter представления -> условие SQL для кандидатов (Postgres).
// Фильтр целиком всегда проверяется ещё и в Go (Service), поэтому SQL — сужение: строк в SQL не меньше, чем в Go.
// Что переводится:
//   - поля агрегата колонками корневой таблицы (необязательные — тоже: сравнение в модели — под has());
//   - части без self (параметры, actor, now, has(input.x)) — вычисляет Go и передаёт параметром ($n);
//   - ==, !=, <, <=, >, >= (строки — побайтно, COLLATE "C", как в Go), in [..], in input.список, has(self.x),
//     startsWith / endsWith / contains по строковой колонке;
//   - x in self.список — массив (= ANY), таблица списка и членство (EXISTS);
//   - условия по связанному агрегату (обязательная ссылка) — EXISTS по его таблице.
// Что не переводится — в положительной позиции заменяется на TRUE (шире), под отрицанием — на FALSE (тоже шире);
// exact — всё условие переведено точно (тогда SQL отбирает ровно то же, что Go: счётчик — count(*) в базе).

import { parse } from '@marcbachmann/cel-js';
import type { Table, Column, Rel } from './rel.ts';
import { qid, flagRd } from './ddl.ts';

export type SqlArg = { cel: string };   // выражение CEL без self: Go вычисляет его в Service и передаёт параметром
export type SqlFilter = { where: string[]; args: SqlArg[]; exact: boolean };
// ключи: id домена (текст SQL e) -> значение колонки ключа или ссылки (числовой ключ, UUID, суррогатный)
export type SqlKeys = {
  rel: Rel;
  key: (t: Table, c: Column, e: string) => string;   // колонка-ключ c таблицы t (своя или ссылка) против id домена e
  pk: (t: Table) => string;                           // первичный ключ таблицы (на него ссылаются списки и членство)
};

// Условие целиком в SQL — для ограничений и частичных индексов базы (@uniqueBy, @check, @indexBy): литералы — в тексте,
// параметров нет; что не переводится — ошибка (в отличие от @filter, где SQL — лишь сужение).
export function sqlCondition(expr: string, aggName: string, ir: any, table: Table, what: string): string {
  const f = sqlFilter(expr, aggName, ir, table, { params: {} }, true);
  if (!f.exact || f.args.length)
    throw new Error(`${aggName}: ${what} «${expr}» — не переводится в SQL: в условии базы — обязательные простые поля, сравнения, in, &&, ||, !, а для необязательного поля — has(self.поле)`);
  return f.where.join(' AND ');
}

type Ctx = { agg: string; t: Table; me: string; q: string; outer: string };   // me — имя строки в CEL (self, project); q — префикс колонок
type Out = { sql: string; exact: boolean };
const T: Out = { sql: 'TRUE', exact: false }, F: Out = { sql: 'FALSE', exact: false };
// параметр из Go: строка, int64, bool — своим типом; дата, момент, UUID — строкой домена с приведением
const scalar = (p: string, st: string) => (['text', 'bigint', 'boolean'].includes(st) ? `${p}::${st}` : `${p}::text::${st}`);
const array = (p: string, st: string) => (['text', 'bigint', 'boolean'].includes(st) ? `${p}::${st}[]` : `${p}::text[]::${st}[]`);
const SQL_TYPE: Record<string, string> = { text: 'text', bigint: 'bigint', int: 'bigint', smallint: 'bigint', boolean: 'boolean', date: 'date', timestamptz: 'timestamptz', uuid: 'uuid' };

export function sqlFilter(expr: string | undefined, aggName: string, ir: any, table: Table, view: any, inline = false, keys?: SqlKeys): SqlFilter {
  const out: SqlFilter = { where: [], args: [], exact: true };
  if (!expr) return out;
  const root = parse(expr).ast;
  let alias = 0;
  const src = (n: any) => expr.slice(n.start, n.end);
  const param = (n: any) => { out.args.push({ cel: src(n) }); return `$${out.args.length}`; };

  // имена в выражении: self, связи, переменные макросов — всё, что не вычислить без строки
  const ids = (n: any, acc = new Set<string>()): Set<string> => {
    if (!n || typeof n !== 'object') return acc;
    if (Array.isArray(n)) { for (const x of n) ids(x, acc); return acc; }
    if (n.op === 'id') acc.add(n.args);
    else if (n.op === 'value') return acc;
    else ids(n.args, acc);
    return acc;
  };
  const rowNames = (agg: string) => new Set(['self', ...Object.keys(ir.aggregates[agg]?.relations ?? {}), ...Object.keys(ir.aggregates[agg]?.hasMany ?? {})]);
  const closed = (n: any, c: Ctx) => !inline && [...ids(n)].every(x => !rowNames(c.agg).has(x) && x !== c.me);

  type Col = { c: Column; sql: string; kind: string };
  const colOf = (n: any, c: Ctx): Col | undefined => {
    if (n.op !== '.' || n.args[0].op !== 'id' || n.args[0].args !== c.me) return;
    const f = ir.aggregates[c.agg].fields[n.args[1]];
    if (!f || f.type === 'list' || f.type === 'model') return;
    const col = c.t.columns.find(x => x.path.length === 1 && x.path[0] === n.args[1] && !x.json && x.default === undefined && !x.array);
    if (!col || (col.nullable && inline && !f.optional)) return;
    if (col.flag) return { c: col, sql: flagRd(col, c.q + qid(col.name)), kind: 'text' };
    return { c: col, sql: c.q + qid(col.name), kind: col.idOf ? `key:${col.idOf}` : col.kind };
  };
  // значение для сравнения с колонкой: другая колонка, литерал или выражение без строки (параметр)
  const valueOf = (n: any, l: Col, c: Ctx): string | undefined => {
    const o = colOf(n, c);
    // ключ с ключом — только ссылки (у суррогатного ключа своя колонка id домена и ссылки хранят разное)
    if (o) return o.kind === l.kind && o.c.enum === l.c.enum && !(l.kind.startsWith('key:') && [o, l].some(x => x.c.path[0] === 'id')) ? o.sql : undefined;
    if (n.op === 'value') {
      if (typeof n.args === 'bigint') return ['bigint', 'int', 'smallint'].includes(l.kind) ? n.args.toString() : undefined;
      if (typeof n.args === 'boolean') return l.kind === 'boolean' ? String(n.args).toUpperCase() : undefined;
      if (typeof n.args === 'string') {
        if (l.c.enum) return /^\w+$/.test(n.args) ? `'${n.args}'` : undefined;   // значение enum (проверено моделью)
        if (l.kind === 'text') return `'${n.args.replace(/'/g, "''")}'`;
        if (l.kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(n.args)) return `DATE '${n.args}'`;
      }
      return;
    }
    if (!closed(n, c)) return;
    if (l.kind.startsWith('key:')) return keys ? keys.key(c.t, l.c, `${param(n)}::text`) : undefined;
    const st = SQL_TYPE[l.kind];
    return st && scalar(param(n), st);
  };

  const OPS: Record<string, string> = { '==': '=', '!=': '<>', '<': '<', '<=': '<=', '>': '>', '>=': '>=' };
  const FLIP: Record<string, string> = { '<': '>', '<=': '>=', '>': '<', '>=': '<=', '==': '==', '!=': '!=' };
  const and = (a: Out, b: Out): Out => a.sql === 'FALSE' || b.sql === 'FALSE' ? { sql: 'FALSE', exact: a.exact && b.exact }
    : a.sql === 'TRUE' ? { sql: b.sql, exact: a.exact && b.exact } : b.sql === 'TRUE' ? { sql: a.sql, exact: a.exact && b.exact }
    : { sql: `(${a.sql} AND ${b.sql})`, exact: a.exact && b.exact };
  const or = (a: Out, b: Out): Out => a.sql === 'TRUE' || b.sql === 'TRUE' ? { sql: 'TRUE', exact: a.exact && b.exact }
    : a.sql === 'FALSE' ? { sql: b.sql, exact: a.exact && b.exact } : b.sql === 'FALSE' ? { sql: a.sql, exact: a.exact && b.exact }
    : { sql: `(${a.sql} OR ${b.sql})`, exact: a.exact && b.exact };
  const not = (a: Out): Out => a.sql === 'TRUE' ? { sql: 'FALSE', exact: a.exact } : a.sql === 'FALSE' ? { sql: 'TRUE', exact: a.exact } : { sql: `NOT (${a.sql})`, exact: a.exact };
  // не перевелось — параметры этой части не нужны (неиспользованный $n Postgres не примет)
  const mark = () => out.args.length;
  const back = (m: number, pol: number): Out => { out.args.length = m; return pol > 0 ? T : F; };

  // необязательная колонка: сравнение — только когда значение есть (как has() в модели)
  const guard = (l: Col, sql: string) => (l.c.nullable ? `(${l.sql} IS NOT NULL AND ${sql})` : sql);
  const textOrder = (l: Col) => (l.kind === 'text' && !l.c.enum ? ' COLLATE "C"' : '');

  // x in self.список: массив, таблица списка, членство
  const memberOf = (x: any, listNode: any, c: Ctx): string | undefined => {
    if (listNode.op !== '.' || listNode.args[0].op !== 'id' || listNode.args[0].args !== c.me || !keys) return;
    const field = listNode.args[1], f = ir.aggregates[c.agg].fields[field];
    if (f?.type !== 'list' || !closed(x, c)) return;
    const arr = c.t.columns.find(k => k.array && k.path.length === 1 && k.path[0] === field);
    if (arr) { const st = SQL_TYPE[arr.kind]; return st && `${scalar(param(x), st)} = ANY(${c.q}${qid(arr.name)})`; }
    const tables = keys.rel.tables.filter(t => t.aggregate === c.agg);
    const lt = tables.find(t => t.role === 'list' && t.field === field && t.elem?.scalar);
    const own = `${c.outer}.${qid(keys.pk(c.t))}`;
    if (lt) {
      const v = lt.columns[0], a = `l${++alias}`, p = `${param(x)}::text`;
      const val = v.idOf ? keys.key(lt, v, p) : SQL_TYPE[v.kind] && scalar(p.replace('::text', ''), SQL_TYPE[v.kind]);
      return val && `EXISTS (SELECT 1 FROM ${lt.name} ${a} WHERE ${a}.${qid(lt.parentColumn!)} = ${own} AND ${a}.${qid(v.name)} = ${val})`;
    }
    const mt = tables.find(t => t.role === 'member' && t.members?.fields[field]);
    if (mt) {
      const m = mt.members!, w = mt.columns[0], a = `m${++alias}`, r = `r${alias}`, rt = tables.find(t => t.name === m.roleTable)!;
      const who = w.idOf ? keys.key(mt, w, `${param(x)}::text`) : `${param(x)}::text`;
      return `EXISTS (SELECT 1 FROM ${mt.name} ${a} JOIN ${rt.name} ${r} ON ${r}.${qid(rt.parentColumn!)} = ${a}.id WHERE ${a}.${qid(mt.parentColumn!)} = ${own}` +
        ` AND ${a}.${qid(w.name)} = ${who} AND ${r}.${qid(m.roleColumn)} = '${m.fields[field]}')`;
    }
    return;
  };

  // условие по связанному агрегату (обязательная ссылка по полю): EXISTS по его таблице
  const related = (n: any, c: Ctx, pol: number): Out | undefined => {
    if (!keys || inline) return;
    const m = mark();
    const used = [...ids(n)].filter(x => rowNames(c.agg).has(x) || x === c.me);
    if (used.length !== 1 || used[0] === c.me || used[0] === 'self') return;
    const r = ir.aggregates[c.agg].relations?.[used[0]];
    if (!r?.field || r.many || r.enum || ir.aggregates[c.agg].fields[r.field]?.optional) return;
    const rt = keys.rel.tables.find(t => t.role === 'root' && t.aggregate === r.aggregate);
    const ref = c.t.columns.find(k => k.path.length === 1 && k.path[0] === r.field && !k.json);
    if (!rt || !ref?.references) return;
    const a = `p${++alias}`;
    const inner = cond(n, { agg: r.aggregate, t: rt, me: used[0], q: `${a}.`, outer: a }, 1);
    if ((inner.sql === 'TRUE' && !inner.exact) || (!inner.exact && pol < 0)) return back(m, pol);
    const key = ref.referencesColumn ? qid(ref.referencesColumn) : qid(keys.pk(rt));
    return { sql: `EXISTS (SELECT 1 FROM ${rt.name} ${a} WHERE ${a}.${key} = ${c.q}${qid(ref.name)}${inner.sql === 'TRUE' ? '' : ` AND ${inner.sql}`})`, exact: inner.exact };
  };

  function cond(n: any, c: Ctx, pol: number): Out {
    const m0 = mark();
    // NULL в сравнении (пустое поле, id, которого нет в таблице ключей: подзапрос даёт NULL) — в CEL такого нет:
    // под отрицанием условие — строго «истина» (IS TRUE), иначе NOT (NULL) отбросил бы строку, которую Go оставит
    const ok = (m: number, sql: string | undefined, p: number): Out => (sql ? { sql: p < 0 && /\$\d/.test(sql) ? `(${sql}) IS TRUE` : sql, exact: true } : back(m, p));
    const rel = related(n, c, pol);
    if (rel) return rel;
    if (n.op === 'value' && typeof n.args === 'boolean') return { sql: n.args ? 'TRUE' : 'FALSE', exact: true };
    if (closed(n, c)) return { sql: `${param(n)}::boolean`, exact: true };
    const l0 = colOf(n, c);
    if (l0) return ok(m0, l0.kind === 'boolean' ? (l0.c.nullable ? `COALESCE(${l0.sql}, FALSE)` : l0.sql) : undefined, pol);
    switch (n.op) {
      case '!_': return not(cond(n.args, c, -pol));
      case '&&': return and(cond(n.args[0], c, pol), cond(n.args[1], c, pol));
      case '||': return or(cond(n.args[0], c, pol), cond(n.args[1], c, pol));
      case 'call': {
        const x = n.args[1]?.[0];
        if (n.args[0] !== 'has' || x?.op !== '.' || x.args[0].op !== 'id' || x.args[0].args !== c.me) return ok(m0, undefined, pol);
        const col = c.t.columns.find(k => k.path.length === 1 && k.path[0] === x.args[1] && !k.json && k.default === undefined && !k.array);
        return ok(m0, col && ir.aggregates[c.agg].fields[x.args[1]]?.optional ? `${c.q}${qid(col.name)} IS NOT NULL` : undefined, pol);
      }
      case 'rcall': {
        const [fn, obj, [arg]] = n.args, l = colOf(obj, c);
        if (!l || l.kind !== 'text' || l.c.enum || !arg || !closed(arg, c)) return ok(m0, undefined, pol);
        const p = `${param(arg)}::text`;
        const sql = fn === 'startsWith' ? `starts_with(${l.sql}, ${p})` : fn === 'endsWith' ? `right(${l.sql}, length(${p})) = ${p}`
          : fn === 'contains' ? `strpos(${l.sql}, ${p}) > 0` : undefined;
        return ok(m0, sql && guard(l, sql), pol);
      }
      case 'in': {
        const [x, r] = n.args, l = colOf(x, c);
        if (!l) return ok(m0, memberOf(x, r, c), pol);
        if (r.op === 'list') {
          if (!r.args.length) return { sql: 'FALSE', exact: true };
          const vs = r.args.map((v: any) => valueOf(v, l, c));
          return ok(m0, vs.every(Boolean) ? guard(l, `${l.sql} IN (${vs.join(', ')})`) : undefined, pol);
        }
        if (!closed(r, c)) return ok(m0, undefined, pol);
        if (l.kind.startsWith('key:')) return ok(m0, keys ? guard(l, `${l.sql} = ANY(ARRAY(SELECT ${keys.key(c.t, l.c, 'x.v')} FROM unnest(${param(r)}::text[]) AS x(v)))`) : undefined, pol);
        const st = SQL_TYPE[l.kind];
        return ok(m0, st ? guard(l, `${l.sql} = ANY(${array(param(r), st)})`) : undefined, pol);
      }
      default: {
        if (!OPS[n.op]) return ok(m0, undefined, pol);
        let [a, b] = n.args, op = n.op;
        if (!colOf(a, c)) { [a, b] = [b, a]; op = FLIP[op]; }
        const l = colOf(a, c);
        if (!l) return ok(m0, undefined, pol);
        if (!['==', '!='].includes(op) && !['bigint', 'int', 'smallint', 'date', 'timestamptz', 'text'].includes(l.kind)) return ok(m0, undefined, pol);
        if (!['==', '!='].includes(op) && l.c.enum) return ok(m0, undefined, pol);
        const v = valueOf(b, l, c);
        const coll = ['==', '!='].includes(op) ? '' : textOrder(l);
        // != — «разные», и пустое с непустым тоже разные (как в CEL): NULL в <> — истина (IS NOT FALSE)
        if (op === '!=' && v && !inline && (l.c.nullable || /\$\d/.test(v))) return ok(m0, `(${l.sql} <> ${v}) IS NOT FALSE`, pol);
        return ok(m0, v && guard(l, `${l.sql}${coll} ${OPS[op]} ${v}`), pol);
      }
    }
  }

  const conj = (n: any): any[] => (n.op === '&&' ? [...conj(n.args[0]), ...conj(n.args[1])] : [n]);
  const top: Ctx = { agg: aggName, t: table, me: 'self', q: '', outer: table.name };
  for (const part of conj(root)) {
    const r = cond(part, top, 1);
    if (!r.exact) out.exact = false;
    if (r.sql !== 'TRUE') out.where.push(r.sql);
  }
  // has(self.x) && self.x == … — проверка заполненности уже в сравнении
  out.where = out.where.filter(w => !(/^\S+ IS NOT NULL$/.test(w) && out.where.some(o => o.startsWith(`(${w} AND `))));
  // параметры, которые после упрощения (… OR TRUE) не остались в тексте, — убрать и перенумеровать
  const used = [...new Set(out.where.join(' ').match(/\$\d+/g) ?? [])].map(x => Number(x.slice(1))).sort((a, b) => a - b);
  const to = new Map(used.map((n, i) => [n, i + 1]));
  out.where = out.where.map(w => w.replace(/\$(\d+)/g, (_, n) => `$${to.get(Number(n))}`));
  out.args = used.map(n => out.args[n - 1]);
  return out;
}
