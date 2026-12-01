// Реляционная модель: выводится из доменной (IR) по правилам, профиль задаёт исключения.
// Результат — отдельное представление (таблицы, колонки, ключи), из него генерируются SQL и маппинг.

import { readFileSync, existsSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { snake, type SqlKind, type StorageTable } from './storage-ir.ts';
import { hasNotify } from './cel-go.ts';

export { snake, type SqlKind };
export type Column = {
  name: string;                 // колонка SQL
  path: string[];               // путь к значению в доменном объекте (поле или поле.подполе)
  kind: SqlKind;
  nullable: boolean;
  check?: string[];             // допустимые значения (enum)
  enum?: string;                // имя enum в домене
  references?: string;          // таблица для внешнего ключа
  json?: true;                  // значение поля целиком в jsonb
  default?: string;             // колонки нет в домене: значение задаёт база (DEFAULT)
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
  unique?: { columns: string[]; error: string }[];  // @unique: уникальный индекс; нарушение — эта ошибка модели
  noDelete?: true;              // @noDelete: строки не удаляются (триггеры на DELETE и TRUNCATE)
};
export type Rel = { tables: Table[]; notifications?: true; notificationClass?: true; journal?: true };   // journal — служебная таблица журнала действий (profile: journal)   // notificationClass — колонка class (@notify class)   // notifications — служебная таблица уведомлений (@notify в модели)

export type Profile = {
  project?: {
    name: string;                       // имя сервиса: заголовок OpenAPI
    module: string;                     // путь Go-модуля проекта (go/go.mod)
    model?: string;                     // точка входа модели; по умолчанию tsp/main.tsp
    clients?: string[];                 // то же, что clients в корне профиля
  };
  storage?: {
    kind?: 'memory' | 'postgres';
    models?: string;            // явные таблицы (SpecScript.Storage), например tsp/storage.tsp
    tables?: Record<string, { table?: string; columns?: Record<string, string>; indexes?: string[][] }>;
  };
  events?: {
    delivery?: 'outbox';
    broker?: 'kafka';                   // доставка из outbox (src/emit-events.ts)
    source?: string;                    // источник в конверте события и префикс тем
    topics?: Record<string, string>;    // тема агрегата вместо <source>.<агрегат в snake_case>
  };
  journal?: boolean;                    // журнал действий: каждая команда пишет запись (кто, чем, над чем, было → стало) в своей транзакции
  clients?: string[];                   // клиенты API: web, android, ios… Устанавливаемые (не web) обновляются не сразу — evolve отмечает это у несовместимых изменений
  api?: {
    kind?: 'http';
    actor?: 'headers' | 'session';      // как клиент передаёт участника (только OpenAPI; в Go — api.WithActor)
    session?: { cookie: string; roleHeader?: string };
    allowed?: boolean;                  // поле allowed в представлениях агрегатов: какие команды участник может вызвать сейчас
  };
};

export const loadProfile = (path = 'profile.yaml'): Profile =>
  existsSync(path) ? parseYaml(readFileSync(path, 'utf8')) ?? {} : {};

// параметры проекта из профиля: без них генерировать нельзя
export function projectOf(p: Profile = loadProfile()) {
  const pr = p.project;
  if (!pr?.name || !pr?.module) throw new Error('profile.yaml: нужен project: { name, module } — имя сервиса и путь Go-модуля');
  const model = pr.model ?? 'tsp/main.tsp';
  return { name: pr.name, module: pr.module, model, main: p.storage?.models ?? model };
}
// общий Go-код инструментов (tools/specscript/runtime)
export const RUNTIME = 'specdev/specscript';

export const plural = (s: string) => (/[^aeiou]y$/.test(s) ? s.slice(0, -1) + 'ies' : /(s|x|ch|sh)$/.test(s) ? s + 'es' : s + 's');

export function buildRel(ir: any, profile: Profile): Rel {
  const over = profile.storage?.tables ?? {};
  const problems: string[] = [];
  const tableOf = (agg: string) => ir.storage?.tables.find((t: StorageTable) => t.aggregate === agg)?.name ?? over[agg]?.table ?? plural(snake(agg));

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

  // явная таблица: колонки уже сопоставлены (storage-ir.ts), здесь — ограничения из домена
  const explicitCols = (x: StorageTable, a: any): Column[] => x.columns.map(c => {
    if (c.json || c.default !== undefined) return { ...c };
    let fields = a.fields, f: any;
    for (const p of c.path) { f = fields[p]; fields = f.type === 'model' ? ir.types[f.model] : undefined; }
    const s = scalar(f)!;
    return { ...c, check: s.check, enum: s.enum, references: s.references };
  });

  const tables: Table[] = [];
  for (const [agg, a] of Object.entries<any>(ir.aggregates)) {
    const o = over[agg] ?? {};
    const x: StorageTable | undefined = ir.storage?.tables.find((t: StorageTable) => t.aggregate === agg);
    if (x && (o.table || o.columns)) problems.push(`профиль: ${agg} описан явно (${x.model}) — имена таблицы и колонок задаются там`);
    const cols = x ? explicitCols(x, a) : columns(a.fields, o.columns ?? {}, agg);
    const byField = (f: string) => cols.find(c => c.path.join('.') === f)?.name ?? (problems.push(`профиль: ${agg}.indexes — нет поля ${f}`), f);
    const indexes = [
      ...cols.filter(c => c.references).map(c => [c.name]),
      ...(x?.indexes ?? []),
      ...(o.indexes ?? []).map(ix => ix.map(byField)),
    ];
    const unique = (a.unique ?? []).map((u: any) => ({ columns: [byField(u.field)], error: u.error }));
    tables.push({ name: x?.name ?? tableOf(agg), aggregate: agg, role: 'root', columns: cols, indexes, ...(unique.length ? { unique } : {}), ...(a.noDelete ? { noDelete: true as const } : {}) });

    for (const [fname, f] of Object.entries<any>(a.fields)) {
      if (f.type !== 'list' || cols.some(c => c.json && c.path[0] === fname)) continue;
      const lo = over[`${agg}.${fname}`] ?? {};
      const name = lo.table ?? `${snake(agg)}_${snake(fname)}`;
      const parentColumn = `${snake(agg)}_id`;
      if (f.of.type === 'model') {
        for (const [ef, e] of Object.entries<any>(ir.types[f.of.model]))
          if (e.type === 'list') problems.push(`${agg}.${fname}: у элемента ${f.of.model} список «${ef}» — вложенные списки в дочерней таблице не поддержаны: храните ${fname} в jsonb (@json в явной таблице)`);
        tables.push({ name, aggregate: agg, role: 'list', field: fname, elem: { model: f.of.model }, parentColumn,
          columns: columns(ir.types[f.of.model], lo.columns ?? {}, `${agg}.${fname}`), indexes: [] });
      } else {
        const s0 = scalar(f.of);
        if (!s0) { problems.push(`${agg}.${fname}: список ${f.of.type} не поддержан`); continue; }
        // @refs: без внешнего ключа — список перезаписывается целиком при каждом сохранении, ссылки проверяет модель
        const { references: _, ...s } = s0;
        // по значению ищет обратная связь (@hasMany) — индекс
        const back = Object.values<any>(ir.aggregates).some((x: any) => Object.values<any>(x.hasMany ?? {}).some(h => h.aggregate === agg && h.field === fname));
        tables.push({ name, aggregate: agg, role: 'list', field: fname, elem: { scalar: s.kind, enum: s.enum }, parentColumn,
          columns: [{ name: 'value', path: [], nullable: false, ...s }], indexes: back ? [['value']] : [] });
      }
    }
  }
  const names = tables.map(t => t.name);
  for (const n of names) if (names.indexOf(n) !== names.lastIndexOf(n)) problems.push(`две таблицы с именем ${n}`);
  if (problems.length) throw new Error(problems.join('\n'));
  const notifications = hasNotify(ir);
  if (notifications && tables.some(t => t.name === 'notifications')) throw new Error('таблица notifications занята уведомлениями (@notify) — задайте агрегату другое имя таблицы (profile.yaml: storage.tables)');
  const cls = (ir.notify ?? []).some((n: any) => n.class);
  if (profile.journal !== undefined && typeof profile.journal !== 'boolean') throw new Error('profile.yaml: journal — true или false');
  if (profile.journal && tables.some(t => t.name === 'journal')) throw new Error('таблица journal занята журналом действий (profile: journal) — задайте агрегату другое имя таблицы');
  return { tables, ...(notifications ? { notifications: true as const } : {}), ...(notifications && cls ? { notificationClass: true as const } : {}), ...(profile.journal ? { journal: true as const } : {}) };
}
