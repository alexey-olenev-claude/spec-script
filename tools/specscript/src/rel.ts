// Реляционная модель: выводится из доменной (IR) по правилам, профиль задаёт исключения.
// Результат — отдельное представление (таблицы, колонки, ключи), из него генерируются SQL и маппинг.

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { snake, type SqlKind, type StorageTable } from './storage-ir.ts';
import { hasNotify } from './cel-go.ts';
import { isReserved, useRel, uniqueName, checkName, indexName, qid } from './ddl.ts';
import { sqlCondition } from './sql-filter.ts';

export { snake, type SqlKind };
export type Column = {
  name: string;                 // колонка SQL
  comment?: string;             // COMMENT ON COLUMN (storage.comments): название и описание поля из модели
  path: string[];               // путь к значению в доменном объекте (поле или поле.подполе)
  kind: SqlKind;
  nullable: boolean;
  check?: string[];             // допустимые значения (enum)
  enum?: string;                // имя enum в домене
  references?: string;          // таблица для внешнего ключа
  json?: true;                  // значение поля целиком в jsonb
  default?: string;             // колонки нет в домене: значение задаёт база (DEFAULT)
  // storage.keys: bigint — колонка хранит ключ, а в домене это id-строка: idOf — чей id (сама таблица или агрегат, на который ссылка)
  idOf?: string;
};
export type Table = {
  name: string;
  comment?: string;             // COMMENT ON TABLE (storage.comments)
  aggregate: string;
  role: 'root' | 'list';
  field?: string;               // для list: поле-список агрегата
  elem?: { model?: string; scalar?: SqlKind; enum?: string };  // элемент списка
  parentColumn?: string;        // для list: колонка со ссылкой на корень
  columns: Column[];            // без служебных (version, parent, pos)
  indexes: string[][];          // колонки
  unique?: { columns: string[]; error: string }[];  // @unique: уникальный индекс; нарушение — эта ошибка модели
  noDelete?: true;              // @noDelete: строки не удаляются (триггеры на DELETE и TRUNCATE)
  key?: 'number' | 'uuid';      // storage.keys: bigint — id агрегата: само число (первичный ключ) или UUID в external_uuid рядом с числовым ключом
  // @uniqueBy, @check, @indexBy: объект базы с именем по шаблону; def — что сравнивать при миграции; error — ошибка модели при нарушении
  extras?: { kind: 'unique' | 'check' | 'index' | 'sequence'; name: string; def: string; create: string; drop: string; error?: string }[];
};
export type Naming = { tables?: 'plural' | 'singular'; primaryKey?: string; foreignKey?: string; unique?: string; check?: string; index?: string };
export type Rel = { tables: Table[]; notifications?: true; notificationClass?: true; journal?: true;
  schema?: string;              // схема БД (storage.schema): объекты — в ней, подключение — с search_path
  audit?: true;                 // created_at, updated_at в каждой таблице (storage.audit)
  versionColumn?: string;       // имя колонки версии (storage.versionColumn), по умолчанию version
  naming?: Naming;              // шаблоны имён (storage.naming) — только заданные
  onDelete?: 'restrict';        // внешние ключи с явным ON DELETE RESTRICT (storage.onDelete)
  keys?: 'bigint';              // числовые ключи (storage.keys): первичный — bigint identity, внешние — bigint
  sql?: Record<string, string>; // дополнения на чистом SQL: storage/*.sql (файл -> текст) — то, что модель не выражает
};   // journal — служебная таблица журнала действий (profile: journal)   // notificationClass — колонка class (@notify class)   // notifications — служебная таблица уведомлений (@notify в модели)

export type Profile = {
  project?: {
    name: string;                       // имя сервиса: заголовок OpenAPI
    module: string;                     // путь Go-модуля проекта (go/go.mod)
    model?: string;                     // точка входа модели; по умолчанию tsp/main.tsp
    clients?: string[];                 // то же, что clients в корне профиля
  };
  storage?: {
    kind?: 'memory' | 'postgres';
    schema?: string;            // схема БД: все таблицы (и служебные) — в ней; подключение — pg.Open (search_path)
    audit?: boolean;            // created_at и updated_at в каждой таблице
    versionColumn?: string;     // имя колонки версии строки (по умолчанию version)
    comments?: boolean;         // COMMENT ON TABLE / COLUMN из @label и описаний модели
    onDelete?: 'restrict';      // внешние ключи — с явным ON DELETE RESTRICT (по умолчанию — без ON DELETE)
    keys?: 'bigint';            // числовые ключи: id bigint GENERATED ALWAYS AS IDENTITY, внешние ключи — bigint; id агрегата — это число
                                // (у агрегата с @externalId — UUIDv7 в колонке external_uuid)
    naming?: Naming;            // имена по регламенту: tables: singular | plural; шаблоны primaryKey, foreignKey, unique, check, index ({table}, {column}, {columns})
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
  const st = profile.storage ?? {}, naming = st.naming ?? {};
  // настройки хранения: неизвестное — ошибка
  const ident = /^[a-z_][a-z0-9_]*$/;
  for (const k of Object.keys(naming)) if (!['tables', 'primaryKey', 'foreignKey', 'unique', 'check', 'index'].includes(k)) problems.push(`профиль: storage.naming.${k} — нет такой настройки (есть tables, primaryKey, foreignKey, unique, check, index)`);
  if (naming.tables && !['plural', 'singular'].includes(naming.tables)) problems.push('профиль: storage.naming.tables — plural или singular');
  for (const k of ['primaryKey', 'foreignKey', 'unique', 'check', 'index'] as const)
    if (naming[k] !== undefined && !/^[a-z0-9_{}]+$/.test(naming[k]!)) problems.push(`профиль: storage.naming.${k} — шаблон имени: латиница, цифры, _ и {table}, {column}, {columns}`);
  if (st.schema !== undefined && !ident.test(st.schema)) problems.push('профиль: storage.schema — имя схемы БД (латиница, цифры, _)');
  if (st.versionColumn !== undefined && !ident.test(st.versionColumn)) problems.push('профиль: storage.versionColumn — имя колонки (латиница, цифры, _)');
  if (st.keys !== undefined && st.keys !== 'bigint') problems.push('профиль: storage.keys — bigint (или не задавать)');
  const KEYS = st.keys === 'bigint';
  const keyOf = (agg: string): 'number' | 'uuid' => (ir.aggregates[agg]?.externalId ? 'uuid' : 'number');
  if (KEYS && ir.storage?.tables.length) problems.push('профиль: storage.keys: bigint вместе с явными таблицами (storage.tsp) пока не поддержан');
  if (KEYS) for (const [an, a] of Object.entries<any>(ir.aggregates)) for (const [cn, c] of Object.entries<any>(a.commands)) {
    if (c.factory?.id) problems.push(`${an}.${cn}: @factory id — при storage.keys: bigint id задаёт база (или код — @externalId): уберите id`);
    for (const b of c.branches ?? [{ creates: c.creates }]) if (b.creates?.id) problems.push(`${an}.${cn}: creates.id — при storage.keys: bigint id задаёт база (или код — @externalId): уберите id`);
  }
  if (st.onDelete !== undefined && st.onDelete !== 'restrict') problems.push('профиль: storage.onDelete — restrict (или не задавать)');
  for (const k of ['audit', 'comments'] as const) if (st[k] !== undefined && typeof st[k] !== 'boolean') problems.push(`профиль: storage.${k} — true или false`);
  const tableOf = (agg: string) => ir.storage?.tables.find((t: StorageTable) => t.aggregate === agg)?.name ?? over[agg]?.table ?? (naming.tables === 'singular' ? snake(agg) : plural(snake(agg)));
  // комментарий объекта БД: название (@label) и описание из модели
  const about = (key: string, fallback: string) => {
    const l = ir.labels?.[key], d = ir.docs?.[key];
    return l && d ? `${l}. ${d}` : l ?? d ?? fallback;
  };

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
        if (String(f.type).startsWith('ref:')) return KEYS ? { kind: 'bigint', references: tableOf(f.type.slice(4)), idOf: f.type.slice(4) } as any
          : { kind: 'text', references: tableOf(f.type.slice(4)) };
        return undefined;
    }
  };

  // поля структуры -> колонки; вложенная структура разворачивается с префиксом
  // owner — модель, чьи это поля (для комментариев: её @label и описания)
  function columns(fields: Record<string, any>, names: Record<string, string>, where: string, prefix: string[] = [], owner = where): Column[] {
    const out: Column[] = [];
    for (const [fname, f] of Object.entries<any>(fields)) {
      if (f.type === 'list') continue;
      const path = [...prefix, fname];
      const name = names[fname] ?? snake(path.join('_'));
      if (f.type === 'model') {
        out.push(...columns(ir.types[f.model], {}, where, path, f.model).map(c => ({ ...c, nullable: c.nullable || !!f.optional })));
        continue;
      }
      // storage.keys: bigint — id агрегата: само число (первичный ключ) или UUID в external_uuid
      const own = KEYS && fname === 'id' && !prefix.length && !!ir.aggregates[owner] && where === owner;
      const s = own ? { kind: (keyOf(owner) === 'uuid' ? 'uuid' : 'bigint') as SqlKind, idOf: owner } : scalar(f);
      if (own && keyOf(owner) === 'uuid') { out.push({ name: 'external_uuid', path, nullable: false, ...s, ...(st.comments ? { comment: 'внешний идентификатор (UUIDv7): его получают другие системы' } : {}) } as Column); continue; }
      if (!s) { problems.push(`${where}.${fname}: тип ${f.type} не поддержан в реляционной модели`); continue; }
      out.push({ name, path, nullable: !!f.optional, ...s, ...(st.comments ? { comment: about(`${owner}.${fname}`, fname) } : {}) });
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
    if (st.comments && x) for (const c of cols) if (c.path.length && !c.comment) c.comment = about(`${agg}.${c.path.join('.')}`, c.path.join('.'));
    tables.push({ name: x?.name ?? tableOf(agg), ...(st.comments ? { comment: about(agg, agg) } : {}), aggregate: agg, role: 'root', ...(KEYS ? { key: keyOf(agg) } : {}), columns: cols, indexes, ...(unique.length ? { unique } : {}), ...(a.noDelete ? { noDelete: true as const } : {}) });

    for (const [fname, f] of Object.entries<any>(a.fields)) {
      if (f.type !== 'list' || cols.some(c => c.json && c.path[0] === fname)) continue;
      const lo = over[`${agg}.${fname}`] ?? {};
      const name = lo.table ?? `${snake(agg)}_${snake(fname)}`;
      const parentColumn = `${snake(agg)}_id`;
      if (f.of.type === 'model') {
        for (const [ef, e] of Object.entries<any>(ir.types[f.of.model]))
          if (e.type === 'list') problems.push(`${agg}.${fname}: у элемента ${f.of.model} список «${ef}» — вложенные списки в дочерней таблице не поддержаны: храните ${fname} в jsonb (@json в явной таблице)`);
        tables.push({ name, aggregate: agg, role: 'list', field: fname, elem: { model: f.of.model }, parentColumn,
          columns: columns(ir.types[f.of.model], lo.columns ?? {}, `${agg}.${fname}`, [], f.of.model), indexes: [], ...(st.comments ? { comment: `${about(agg, agg)}: ${about(`${agg}.${fname}`, fname)}` } : {}) });
      } else {
        const s0 = scalar(f.of);
        if (!s0) { problems.push(`${agg}.${fname}: список ${f.of.type} не поддержан`); continue; }
        // @refs: без внешнего ключа — список перезаписывается целиком при каждом сохранении, ссылки проверяет модель
        const { references: _, ...s } = s0;
        // по значению ищет обратная связь (@hasMany) — индекс
        const back = Object.values<any>(ir.aggregates).some((x: any) => Object.values<any>(x.hasMany ?? {}).some(h => h.aggregate === agg && h.field === fname));
        tables.push({ name, aggregate: agg, role: 'list', field: fname, elem: { scalar: s.kind, enum: s.enum }, parentColumn,
          columns: [{ name: 'value', path: [], nullable: false, ...s, ...(st.comments ? { comment: about(`${agg}.${fname}`, fname) } : {}) }], indexes: back ? [['value']] : [],
          ...(st.comments ? { comment: `${about(agg, agg)}: ${about(`${agg}.${fname}`, fname)}` } : {}) });
      }
    }
  }
  // @uniqueBy, @check, @indexBy -> объекты базы (имена — по шаблонам профиля)
  useRel({ tables: [], ...(Object.keys(Object.fromEntries(Object.entries(naming).filter(([k]) => k !== 'tables'))).length ? { naming: Object.fromEntries(Object.entries(naming).filter(([k]) => k !== 'tables')) } : {}) } as Rel);
  for (const t of tables.filter(x => x.role === 'root')) {
    const a = ir.aggregates[t.aggregate], extras: NonNullable<Table['extras']> = [];
    const colOf = (f: string) => {
      const c = t.columns.find(c => c.path.length === 1 && c.path[0] === f && !c.json);
      if (!c) problems.push(`${t.aggregate}: поле «${f}» хранится не колонкой таблицы ${t.name} — в ограничении или индексе базы его нет`);
      return c?.name ?? f;
    };
    const cond = (e: string | undefined, what: string) => { try { return e ? sqlCondition(e, t.aggregate, ir, t, what) : undefined; } catch (x: any) { problems.push(x.message); return undefined; } };
    for (const u of a.uniqueBy ?? []) {
      const cols = u.fields.map(colOf), where = cond(u.when, '@uniqueBy'), name = uniqueName(t.name, cols) + (where ? '_partial' : '');
      extras.push({ kind: 'unique', name, def: `${cols.join(',')}|${where ?? ''}`, error: u.error,
        create: `CREATE UNIQUE INDEX ${name} ON ${t.name} (${cols.map(qid).join(', ')})${where ? ` WHERE ${where}` : ''};`, drop: `DROP INDEX IF EXISTS ${name};` });
    }
    for (const c of a.checks ?? []) {
      const sql = cond(c.expr, '@check'), name = checkName(t.name, snake(c.id).replace(/[^a-z0-9_]+/g, '_'));
      if (sql) extras.push({ kind: 'check', name, def: sql, create: `ALTER TABLE ${t.name} ADD CONSTRAINT ${name} CHECK (${sql});`, drop: `ALTER TABLE ${t.name} DROP CONSTRAINT ${name};` });
    }
    for (const x of a.indexes ?? []) {
      const cols = x.fields.map((f: any) => ({ name: colOf(f.field), desc: f.desc })), where = cond(x.when, '@indexBy');
      const name = indexName(t.name, cols.map((c: any) => c.name)) + (where ? '_partial' : '');
      extras.push({ kind: 'index', name, def: `${cols.map((c: any) => c.name + (c.desc ? ' desc' : '')).join(',')}|${where ?? ''}`,
        create: `CREATE INDEX ${name} ON ${t.name} (${cols.map((c: any) => qid(c.name) + (c.desc ? ' DESC' : '')).join(', ')})${where ? ` WHERE ${where}` : ''};`, drop: `DROP INDEX IF EXISTS ${name};` });
    }
    // @number: последовательность принадлежит колонке (удаляется с ней, сбрасывается при очистке таблицы)
    for (const [f, fd] of Object.entries<any>(a.fields)) if (fd.number) {
      const col = colOf(f), name = `${t.name}_${col}_seq`;
      extras.push({ kind: 'sequence', name, def: 'sequence', create: `CREATE SEQUENCE ${name} OWNED BY ${t.name}.${qid(col)};`, drop: `DROP SEQUENCE IF EXISTS ${name};` });
    }
    if (extras.length) t.extras = extras;
  }
  // имя таблицы — без кавычек во всём SQL: зарезервированное слово (case, user, order — при именах в единственном числе) — задать явно
  for (const t of tables) if (isReserved(t.name)) problems.push(`таблица ${t.name} (${t.aggregate}) — зарезервированное слово Postgres: задайте имя — profile.yaml: storage.tables: { ${t.role === 'root' ? t.aggregate : `${t.aggregate}.${t.field}`}: { table: … } }`);
  const names = tables.map(t => t.name);
  for (const n of names) if (names.indexOf(n) !== names.lastIndexOf(n)) problems.push(`две таблицы с именем ${n}`);
  if (problems.length) throw new Error(problems.join('\n'));
  const notifications = hasNotify(ir);
  if (notifications && tables.some(t => t.name === 'notifications')) throw new Error('таблица notifications занята уведомлениями (@notify) — задайте агрегату другое имя таблицы (profile.yaml: storage.tables)');
  const cls = (ir.notify ?? []).some((n: any) => n.class);
  if (profile.journal !== undefined && typeof profile.journal !== 'boolean') throw new Error('profile.yaml: journal — true или false');
  if (profile.journal && tables.some(t => t.name === 'journal')) throw new Error('таблица journal занята журналом действий (profile: journal) — задайте агрегату другое имя таблицы');
  const nm = Object.fromEntries(Object.entries(naming).filter(([k]) => k !== 'tables')) as Naming;
  // дополнения на чистом SQL (storage/*.sql): индексы по выражению, представления, триггеры, права, начальные строки —
  // к таблицам модели; свои таблицы здесь не создаются (таблицы impl/ — миграциями impl/)
  const sql: Record<string, string> = {};
  if (existsSync('storage')) for (const f of readdirSync('storage').filter(f => f.endsWith('.sql')).sort()) {
    const text = readFileSync(`storage/${f}`, 'utf8').trim();
    if (text.includes('`')) throw new Error(`storage/${f}: обратная кавычка не поддержана`);
    const made = [...text.replace(/--.*$/gm, '').matchAll(/\bCREATE\s+(?:UNLOGGED\s+)?TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+"?([a-z_][a-z0-9_]*)"?/gi)].map(m => m[1].toLowerCase());
    const clash = made.filter(t => tables.some(x => x.name === t) || ['outbox', 'notifications', 'journal', 'schema_migrations'].includes(t));
    if (clash.length) throw new Error(`storage/${f}: таблица ${clash.join(', ')} — из модели или служебная: SQL-дополнения её не создают (только дополняют)`);
    if (text) sql[f] = text;
  }
  return { tables, ...(st.schema ? { schema: st.schema } : {}), ...(st.audit ? { audit: true as const } : {}), ...(st.versionColumn ? { versionColumn: st.versionColumn } : {}),
    ...(Object.keys(nm).length ? { naming: nm } : {}), ...(KEYS ? { keys: 'bigint' as const } : {}), ...(st.onDelete ? { onDelete: st.onDelete } : {}), ...(Object.keys(sql).length ? { sql } : {}), ...(notifications ? { notifications: true as const } : {}), ...(notifications && cls ? { notificationClass: true as const } : {}), ...(profile.journal ? { journal: true as const } : {}) };
}
