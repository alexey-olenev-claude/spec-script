// @filter представления -> условие SQL для кандидатов (Postgres).
// Переводятся только простые части верхнего уровня, соединённые через &&: поле == параметр/значение,
// поле да/нет, сравнение чисел и дат, `поле in [значения]` — по обязательным колонкам корневой таблицы.
// Остальное (связи, списки, has, строки с < и >) остаётся только в Go. Фильтр целиком всегда проверяется
// в Go (Service), поэтому SQL — лишь сужение: результат в памяти и в Postgres одинаковый.
// Сравнение строк на < и > в SQL не переводится: порядок строк в Postgres зависит от collation, в Go — побайтный.

import { parse } from '@marcbachmann/cel-js';
                                              
import { qid, flagRd } from './ddl.js';

                                                               // args — выражения Go ($1, $2, … по порядку)

// Условие целиком в SQL — для ограничений и частичных индексов базы (@uniqueBy, @check, @indexBy): литералы — в тексте,
// параметров нет; что не переводится — ошибка (в отличие от @filter, где SQL — лишь сужение).
export function sqlCondition(expr        , aggName        , ir     , table       , what        )         {
  const conj = (n     )        => (n.op === '&&' ? [...conj(n.args[0]), ...conj(n.args[1])] : [n]);
  const f = sqlFilter(expr, aggName, ir, table, { params: {} }, true);
  if (f.where.length !== conj(parse(expr).ast).length || f.args.length)
    throw new Error(`${aggName}: ${what} «${expr}» — не переводится в SQL: в условии базы — обязательные простые поля, сравнения, in, &&, ||, !, а для необязательного поля — has(self.поле)`);
  return f.where.join(' AND ');
}

// rd — как прочитать колонку-ключ значением домена (storage.keys: bigint): тогда сравнение с id-строкой уходит в SQL
export function sqlFilter(expr                    , aggName        , ir     , table       , view     , inline = false, rd                        )            {
  const out            = { where: [], args: [] };
  if (!expr) return out;
  const a = ir.aggregates[aggName];
  const conj = (n     )        => (n.op === '&&' ? [...conj(n.args[0]), ...conj(n.args[1])] : [n]);

                                                           
  const col = (n     )                  => {
    if (n.op !== '.' || n.args[0].op !== 'id' || n.args[0].args !== 'self') return;
    const f = a.fields[n.args[1]];
    if (!f || f.optional || f.type === 'list' || f.type === 'model') return;
    const c = table.columns.find(c => c.path.length === 1 && c.path[0] === n.args[1] && !c.json && c.default === undefined && !c.nullable);
    if (c?.flag) return { name: flagRd(c), kind: 'text', enum: c.enum };
    // ключ (storage.keys: bigint): в домене id-строка, в базе — число. С параметром или строкой сравнивается через rd (если есть);
    // с другим ключом того же агрегата — колонками как есть (self.childCaseId != self.parentCaseId)
    if (c?.idOf) return rd ? { name: rd(c), kind: 'text' } : { name: qid(c.name), kind: `key:${c.idOf}` };
    return c && { name: qid(c.name), kind: c.kind, enum: c.enum };
  };

  // значение для сравнения с колонкой: параметр представления или литерал
  const value = (n     , c     , args          )                     => {
    const other = col(n);
    if (other) return other.kind === c.kind && other.enum === c.enum ? other.name : undefined;
    if (n.op === '.' && n.args[0].op === 'id' && n.args[0].args === 'input') {
      const p = view.params[n.args[1]];
      if (!p || p.optional) return;
      const P = n.args[1][0].toUpperCase() + n.args[1].slice(1).replace(/Id$/, 'ID');
      const go = p.type === 'plainDate' ? (c.kind === 'date' ? `date(in.${P})` : undefined)
        : p.type === 'utcDateTime' ? (c.kind === 'timestamptz' ? `specrt.MomentTime(in.${P})` : undefined)
        : p.type === 'enum' ? (c.enum === p.enum ? `string(in.${P})` : undefined)
        : p.type === 'int' ? (['bigint', 'int', 'smallint'].includes(c.kind) ? `in.${P}` : undefined)
        : p.type === 'boolean' ? (c.kind === 'boolean' ? `in.${P}` : undefined)
        : (p.type === 'string' || String(p.type).startsWith('ref:')) ? (c.kind === 'text' && !c.enum ? `in.${P}` : undefined)
        : undefined;
      if (!go) return;
      args.push(go);
      return `$${out.args.length + args.length}`;
    }
    if (n.op === 'value') {
      if (typeof n.args === 'bigint') return c.kind === 'bigint' ? n.args.toString() : undefined;
      if (typeof n.args === 'boolean') return c.kind === 'boolean' ? String(n.args).toUpperCase() : undefined;
      if (typeof n.args === 'string') {
        if (c.enum) return /^\w+$/.test(n.args) ? `'${n.args}'` : undefined;   // значение enum (проверено моделью)
        if (c.kind === 'text' && inline) return `'${n.args.replace(/'/g, "''")}'`;
        if (c.kind === 'text') { args.push(JSON.stringify(n.args)); return `$${out.args.length + args.length}`; }
        if (c.kind === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(n.args)) return `DATE '${n.args}'`;
      }
    }
    return;
  };

  const OPS                         = { '==': '=', '!=': '<>', '<': '<', '<=': '<=', '>': '>', '>=': '>=' };
  const FLIP                         = { '<': '>', '<=': '>=', '>': '<', '>=': '<=', '==': '==', '!=': '!=' };
  function cond(n     , args          )                     {
    const c = col(n);
    if (c) return c.kind === 'boolean' ? c.name : undefined;
    switch (n.op) {
      // has(self.x) — только в условии базы (@uniqueBy, @check, @indexBy): необязательная колонка заполнена
      case 'call': {
        const x = n.args[1]?.[0];
        if (!inline || n.args[0] !== 'has' || x?.op !== '.' || x.args[0].op !== 'id' || x.args[0].args !== 'self') return;
        const c = table.columns.find(c => c.path.length === 1 && c.path[0] === x.args[1] && !c.json && c.default === undefined);
        return c && a.fields[x.args[1]]?.optional ? `${qid(c.name)} IS NOT NULL` : undefined;
      }
      case '!_': { const x = cond(n.args, args); return x && `NOT (${x})`; }
      case '&&': case '||': {
        const l = cond(n.args[0], args), r = l && cond(n.args[1], args);
        return r && `(${l} ${n.op === '&&' ? 'AND' : 'OR'} ${r})`;
      }
      case 'in': {
        const [l, r] = n.args, lc = col(l);
        if (!lc || r.op !== 'list' || !r.args.length) return;
        const vs = r.args.map((v     ) => (v.op === 'value' ? value(v, lc, args) : undefined));
        return vs.every(Boolean) ? `${lc.name} IN (${vs.join(', ')})` : undefined;
      }
      default: {
        if (!OPS[n.op]) return;
        let [l, r] = n.args, op = n.op;
        if (!col(l)) { [l, r] = [r, l]; op = FLIP[op]; }
        const lc = col(l);
        if (!lc) return;
        if (!['==', '!='].includes(op) && lc.kind !== 'bigint' && lc.kind !== 'date' && lc.kind !== 'timestamptz') return;
        const v = value(r, lc, args);
        return v && `${lc.name} ${OPS[op]} ${v}`;
      }
    }
  }

  for (const part of conj(parse(expr).ast)) {
    const args           = [];
    const sql = cond(part, args);
    if (sql) { out.where.push(sql); out.args.push(...args); }
  }
  return out;
}
