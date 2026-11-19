// Реляционная модель: выводится из доменной (IR) по правилам, профиль задаёт исключения.
// Результат — отдельное представление (таблицы, колонки, ключи), из него генерируются SQL и маппинг.

import { readFileSync, existsSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';

export type SqlKind = 'text' | 'bigint' | 'boolean' | 'date' | 'int';
export type Column = {
  name: string;                 // колонка SQL
  path: string[];               // путь к значению в доменном объекте (поле или поле.подполе)
  kind: SqlKind;
  nullable: boolean;
  check?: string[];             // допустимые значения (enum)
  enum?: string;                // имя enum в домене
  references?: string;          // таблица для внешнего ключа
};
export type Table = {
  name: string;
  aggregate: string;
  role: 'root' | 'list';
  field?: string;               // для list: поле-список агрегата
  elem?: { model?: string; scalar?: SqlKind; enum?: string };  // элемент списка
  parentColumn?: string;        // для list: колонка со ссылкой на корень
  columns: Column[];            // без служебных (version, parent, pos)
  indexes: string[][];          // колонки
};
export type Rel = { tables: Table[] };

export type Profile = {
  storage?: {
    kind?: 'memory' | 'postgres';
    tables?: Record<string, { table?: string; columns?: Record<string, string>; indexes?: string[][] }>;
  };
  events?: { delivery?: 'outbox' };
  api?: { kind?: 'http' };
};

export const loadProfile = (path = 'profile.yaml'): Profile =>
  existsSync(path) ? parseYaml(readFileSync(path, 'utf8')) ?? {} : {};

export const snake = (s: string) => s.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
export const plural = (s: string) => (/[^aeiou]y$/.test(s) ? s.slice(0, -1) + 'ies' : /(s|x|ch|sh)$/.test(s) ? s + 'es' : s + 's');

export function buildRel(ir: any, profile: Profile): Rel {
  const over = profile.storage?.tables ?? {};
  const problems: string[] = [];
  const tableOf = (agg: string) => over[agg]?.table ?? plural(snake(agg));

  // неизвестные ключи профиля — ошибка, а не тихое игнорирование
  for (const k of Object.keys(over)) {
    const [agg, f] = k.split('.');
    const a = ir.aggregates[agg];
    if (!a) problems.push(`профиль: нет агрегата ${agg}`);
    else if (f && a.fields[f]?.type !== 'list') problems.push(`профиль: ${k} — не список`);
    for (const c of Object.keys(over[k].columns ?? {}))
      if (a && !(f ? ir.types[a.fields[f]?.of?.model]?.[c] : a.fields[c])) problems.push(`профиль: ${k}.columns.${c} — нет такого поля`);
  }

  const scalar = (f: any): { kind: SqlKind; check?: string[]; enum?: string; references?: string } | undefined => {
    switch (f.type) {
      case 'string': return { kind: 'text' };
      case 'int': return { kind: 'bigint' };
      case 'boolean': return { kind: 'boolean' };
      case 'plainDate': return { kind: 'date' };
      case 'enum': return { kind: 'text', check: f.values, enum: f.enum };
      default:
        if (String(f.type).startsWith('ref:')) return { kind: 'text', references: tableOf(f.type.slice(4)) };
        return undefined;
    }
  };

  // поля структуры -> колонки; вложенная структура разворачивается с префиксом
  function columns(fields: Record<string, any>, names: Record<string, string>, where: string, prefix: string[] = []): Column[] {
    const out: Column[] = [];
    for (const [fname, f] of Object.entries<any>(fields)) {
      if (f.type === 'list') continue;
      const path = [...prefix, fname];
      const name = names[fname] ?? snake(path.join('_'));
      if (f.type === 'model') {
        out.push(...columns(ir.types[f.model], {}, where, path).map(c => ({ ...c, nullable: c.nullable || !!f.optional })));
        continue;
      }
      const s = scalar(f);
      if (!s) { problems.push(`${where}.${fname}: тип ${f.type} не поддержан в реляционной модели`); continue; }
      out.push({ name, path, nullable: !!f.optional, ...s });
    }
    return out;
  }

  const tables: Table[] = [];
  for (const [agg, a] of Object.entries<any>(ir.aggregates)) {
    const o = over[agg] ?? {};
    const cols = columns(a.fields, o.columns ?? {}, agg);
    const byField = (f: string) => cols.find(c => c.path.join('.') === f)?.name ?? (problems.push(`профиль: ${agg}.indexes — нет поля ${f}`), f);
    const indexes = [
      ...cols.filter(c => c.references).map(c => [c.name]),
      ...(o.indexes ?? []).map(ix => ix.map(byField)),
    ];
    tables.push({ name: tableOf(agg), aggregate: agg, role: 'root', columns: cols, indexes });

    for (const [fname, f] of Object.entries<any>(a.fields)) {
      if (f.type !== 'list') continue;
      const lo = over[`${agg}.${fname}`] ?? {};
      const name = lo.table ?? `${snake(agg)}_${snake(fname)}`;
      const parentColumn = `${snake(agg)}_id`;
      if (f.of.type === 'model') {
        tables.push({ name, aggregate: agg, role: 'list', field: fname, elem: { model: f.of.model }, parentColumn,
          columns: columns(ir.types[f.of.model], lo.columns ?? {}, `${agg}.${fname}`), indexes: [] });
      } else {
        const s = scalar(f.of);
        if (!s) { problems.push(`${agg}.${fname}: список ${f.of.type} не поддержан`); continue; }
        tables.push({ name, aggregate: agg, role: 'list', field: fname, elem: { scalar: s.kind, enum: s.enum }, parentColumn,
          columns: [{ name: 'value', path: [], nullable: false, ...s }], indexes: [] });
      }
    }
  }
  const names = tables.map(t => t.name);
  for (const n of names) if (names.indexOf(n) !== names.lastIndexOf(n)) problems.push(`две таблицы с именем ${n}`);
  if (problems.length) throw new Error(problems.join('\n'));
  return { tables };
}
