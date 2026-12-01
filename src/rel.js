// Реляционная модель: выводится из доменной (IR) по правилам, профиль задаёт исключения.
// Результат — отдельное представление (таблицы, колонки, ключи), из него генерируются SQL и маппинг.

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { snake,                                 } from './storage-ir.js';
import { hasNotify } from './cel-go.js';
import { isReserved, useRel, uniqueName, checkName, indexName, qid, partialUniqueName, partialIndexName, sqlName } from './ddl.js';
import { sqlCondition } from './sql-filter.js';

export { snake,              };
                      
                                              
                                                                                                           
                                                                                             
                
                    
                                                             
                                                    
                                                             
                                                                
                                                                                       
                                                                                                                                      
                
                                                                                                                                          
                                                                              
  
                     
               
                                                                      
                    
                                                                                                                               
                                                       
                                                  
                                                                                                                     
                                                                                
                                                                         
                                                                       
                                          
                                                                                                                
                                                                                                 
                                                                                          
                                                                                                                                  
                                                                                                                                      
                                                                                                                                                   
                                                                                                                                         
                                                                                                                                     
                                                                                                                        
                                                                                                                                                   
  
// Несколько полей-списков агрегата — в одной паре связующих таблиц (членство и роли), модель и сценарии не меняются:
// members: { table: project_member, column: employee_id, roles: { table: member_role, column: role_code, ref: dict_role, pos: true },
//            fields: { expertIds: Expert, headIds: Head } }
                                                                                             
                                                                           
                                                                                                                                                                         
                                                                                                                                 
                                                                                                          
                                                                                          
                                                                                                   
                                                                                  
                                                                                              
                                                                                                               
                                                                                                                       
     // journal — служебная таблица журнала действий (profile: journal)   // notificationClass — колонка class (@notify class)   // notifications — служебная таблица уведомлений (@notify в модели)

                       
             
                                                                         
                                                                             
                                                                                        
                                                                             
    
             
                                 
                                                                                                                   
                                                                           
                                                                                   
                                                                                        
                                                                                                            
                                                                                                                                    
                                                                                                                                               
                                                                                                                                          
                                                                                              
                                                                                                                                                                      
                                                                                               
                                                                                                                                  
    
            
                        
                                                                                  
                                                                                    
                                                                                               
    
                                                                                                                                            
                                                                                                                                                                        
         
                  
                                                                                                               
                                                      
                                                                                                                               
    
  

export const loadProfile = (path = 'profile.yaml')          =>
  existsSync(path) ? parseYaml(readFileSync(path, 'utf8')) ?? {} : {};

// параметры проекта из профиля: без них генерировать нельзя
export function projectOf(p          = loadProfile()) {
  const pr = p.project;
  if (!pr?.name || !pr?.module) throw new Error('profile.yaml: нужен project: { name, module } — имя сервиса и путь Go-модуля');
  const model = pr.model ?? 'tsp/main.tsp';
  return { name: pr.name, module: pr.module, model, main: p.storage?.models ?? model };
}
// общий Go-код инструментов (tools/specscript/runtime)
export const RUNTIME = 'specdev/specscript';

export const plural = (s        ) => (/[^aeiou]y$/.test(s) ? s.slice(0, -1) + 'ies' : /(s|x|ch|sh)$/.test(s) ? s + 'es' : s + 's');

export function buildRel(ir     , profile         )      {
  const over = profile.storage?.tables ?? {};
  const problems           = [];
  const st = profile.storage ?? {}, naming = st.naming ?? {};
  // настройки хранения: неизвестное — ошибка
  const ident = /^[a-z_][a-z0-9_]*$/;
  for (const k of Object.keys(naming)) if (!['tables', 'primaryKey', 'foreignKey', 'unique', 'uniqueIndex', 'check', 'index'].includes(k)) problems.push(`профиль: storage.naming.${k} — нет такой настройки (есть tables, primaryKey, foreignKey, unique, uniqueIndex, check, index)`);
  if (naming.tables && !['plural', 'singular'].includes(naming.tables)) problems.push('профиль: storage.naming.tables — plural или singular');
  for (const k of ['primaryKey', 'foreignKey', 'unique', 'check', 'index']         )
    if (naming[k] !== undefined && !/^[a-z0-9_{}]+$/.test(naming[k] )) problems.push(`профиль: storage.naming.${k} — шаблон имени: латиница, цифры, _ и {table}, {column}, {columns}`);
  if (st.schema !== undefined && !ident.test(st.schema)) problems.push('профиль: storage.schema — имя схемы БД (латиница, цифры, _)');
  if (st.versionColumn !== undefined && !ident.test(st.versionColumn)) problems.push('профиль: storage.versionColumn — имя колонки (латиница, цифры, _)');
  if (st.keys !== undefined && st.keys !== 'bigint') problems.push('профиль: storage.keys — bigint (или не задавать)');
  {
    // префиксы id в сценариях: свои (storage.idPrefix) и по умолчанию (имя агрегата в snake_case) — разные у разных агрегатов
    const pre                         = {};
    for (const [a, p] of Object.entries(st.idPrefix ?? {})) {
      if (!ir.aggregates[a]) problems.push(`профиль: storage.idPrefix.${a} — нет такого агрегата`);
      else if (ir.aggregates[a].key?.kind === 'text') problems.push(`профиль: storage.idPrefix.${a} — id этого агрегата — своя строка (код), префикс не нужен`);
      else if (typeof p !== 'string' || !/^[a-z][a-z0-9_]*$/.test(p)) problems.push(`профиль: storage.idPrefix.${a} — латиница в нижнем регистре, цифры и _ (например case)`);
    }
    for (const a of Object.keys(ir.aggregates)) if (ir.aggregates[a].key?.kind !== 'text') {
      const p = String(st.idPrefix?.[a] ?? snake(a));
      if (pre[p]) problems.push(`профиль: префикс id «${p}» у двух агрегатов (${pre[p]}, ${a}) — задайте разные в storage.idPrefix`);
      pre[p] = a;
    }
  }
  const KEYS = st.keys === 'bigint';
  const keyOf = (agg        )                    => (ir.aggregates[agg]?.externalId ? 'uuid' : 'number');
  // свой ключ — id задаёт модель, не база: @ownKey, справочник (code), а при числовых ключах и производственный календарь (year)
  const ownKey = (agg        )                                                          =>
    ir.aggregates[agg]?.key ?? (KEYS && ir.workCalendar === agg ? { column: 'year', kind: 'number' } : undefined);
  // системные справочники: enum -> агрегат-справочник
  const dictOfEnum                         = Object.fromEntries(Object.entries     (ir.aggregates).filter(([, a]) => a.dictionary?.enum).flatMap(([n, a]) => (a.dictionary.enums ?? [a.dictionary.enum]).map((e        ) => [e, n])));
  for (const [an, a] of Object.entries     (ir.aggregates)) if (a.dictionary && a.externalId) problems.push(`${an}: @externalId у справочника не нужен — его ключ — код`);
  for (const [an, a] of Object.entries     (ir.aggregates)) if (a.key && !a.dictionary && ir.storage?.tables.some((t              ) => t.aggregate === an)) problems.push(`${an}: @ownKey с явной таблицей (storage.tsp) не поддержан`);
  // свой ключ задаёт фабрика: без id в @factory его выдал бы IDs
  for (const [an, a] of Object.entries     (ir.aggregates)) if (a.key && !a.dictionary) for (const [cn, c] of Object.entries     (a.commands))
    if (c.factory && !c.factory.id) problems.push(`${an}.${cn}: у агрегата свой ключ (@ownKey) — его задаёт фабрика: @factory(#{ id: "input.…" })`);
  for (const [an, a] of Object.entries     (ir.aggregates)) if (a.dictionary && ir.storage?.tables.some((t              ) => t.aggregate === an)) problems.push(`${an}: справочник (@dictionary) с явной таблицей (storage.tsp) не поддержан`);
  if (KEYS && ir.storage?.tables.length) problems.push('профиль: storage.keys: bigint вместе с явными таблицами (storage.tsp) пока не поддержан');
  if (KEYS) for (const [an, a] of Object.entries     (ir.aggregates)) if (!ownKey(an)) for (const [cn, c] of Object.entries     (a.commands)) {
    if (c.factory?.id) problems.push(`${an}.${cn}: @factory id — при storage.keys: bigint id задаёт база (или код — @externalId): уберите id (если вычисляемый id не давал создать второй такой же агрегат — замените его на @uniqueBy)`);
    for (const b of c.branches ?? [{ creates: c.creates }]) if (b.creates?.id && !ownKey(b.creates.aggregate)) problems.push(`${an}.${cn}: creates.id — при storage.keys: bigint id задаёт база (или код — @externalId): уберите id (если вычисляемый id не давал создать второй такой же агрегат — замените его на @uniqueBy)`);
  }
  if (st.refsForeignKeys !== undefined && typeof st.refsForeignKeys !== 'boolean') problems.push('профиль: storage.refsForeignKeys — true или false');
  if (st.onDelete !== undefined && st.onDelete !== 'restrict') problems.push('профиль: storage.onDelete — restrict (или не задавать)');
  for (const k of ['audit', 'comments']         ) if (st[k] !== undefined && typeof st[k] !== 'boolean') problems.push(`профиль: storage.${k} — true или false`);
  const tableOf = (agg        ) => ir.storage?.tables.find((t              ) => t.aggregate === agg)?.name ?? over[agg]?.table ?? ir.aggregates[agg]?.dictionary?.table ?? (naming.tables === 'singular' ? snake(agg) : plural(snake(agg)));
  // комментарий объекта БД: название (@label) и описание из модели
  const about = (key        , fallback        ) => {
    const l = ir.labels?.[key], d = ir.docs?.[key];
    return l && d ? `${l}. ${d}` : l ?? d ?? fallback;
  };

  // неизвестные ключи профиля — ошибка, а не тихое игнорирование
  for (const k of Object.keys(over)) {
    const [agg, f] = k.split('.');
    const a = ir.aggregates[agg];
    if (!a) problems.push(`профиль: нет агрегата ${agg}`);
    else if (f && a.fields[f]?.type !== 'list') problems.push(`профиль: ${k} — не список`);
    if (over[k].members && f) problems.push(`профиль: ${k}.members — членство задаётся у агрегата (storage.tables.${agg}.members)`);
    for (const c of Object.keys(over[k].columns ?? {}))
      if (a && !(f ? ir.types[a.fields[f]?.of?.model]?.[c] : a.fields[c])) problems.push(`профиль: ${k}.columns.${c} — нет такого поля`);
  }

  const scalar = (f     )                                                                                      => {
    switch (f.type) {
      case 'string': return { kind: 'text' };
      case 'int': return { kind: 'bigint' };
      case 'boolean': return { kind: 'boolean' };
      case 'plainDate': return { kind: 'date' };
      case 'enum': return { kind: 'text', check: f.values, enum: f.enum,
        ...(dictOfEnum[f.enum] ? { references: tableOf(dictOfEnum[f.enum]), referencesColumn: 'code' } : {}) }       ;   // системный справочник: внешний ключ на code
      default:
        if (String(f.type).startsWith('ref:') && ownKey(f.type.slice(4))) {
          // ссылка на агрегат со своим ключом: внешний ключ — на его колонку
          const t = f.type.slice(4), k = ownKey(t) , col = over[t]?.columns?.id ?? k.column;
          return { kind: k.kind === 'number' ? 'bigint' : 'text', references: tableOf(t), referencesColumn: col, ...(k.kind === 'number' ? { idOf: t } : {}) }       ;
        }
        if (String(f.type).startsWith('ref:')) return KEYS ? { kind: 'bigint', references: tableOf(f.type.slice(4)), idOf: f.type.slice(4) }       
          : { kind: 'text', references: tableOf(f.type.slice(4)) };
        return undefined;
    }
  };

  // поля структуры -> колонки; вложенная структура разворачивается с префиксом
  // owner — модель, чьи это поля (для комментариев: её @label и описания)
  function columns(fields                     , names                        , where        , prefix           = [], owner = where)           {
    const out           = [];
    for (const [fname, f] of Object.entries     (fields)) {
      if (f.type === 'list') continue;
      const path = [...prefix, fname];
      const name = names[fname] ?? snake(path.join('_'));
      if (f.type === 'model') {
        out.push(...columns(ir.types[f.model], {}, where, path, f.model).map(c => ({ ...c, nullable: c.nullable || !!f.optional })));
        continue;
      }
      // storage.keys: bigint — id агрегата: само число (первичный ключ) или UUID в external_uuid
      // справочник: id — колонка code, статус — is_active
      const top = !prefix.length && where === owner && ir.aggregates[owner];
      const ok = top ? ownKey(owner) : undefined;
      if (ok && fname === 'id') {
        out.push({ name: names[fname] ?? ok.column, path, nullable: false, ...(ok.kind === 'number' ? { kind: 'bigint'           , idOf: owner } : { kind: 'text'            }),
          ...(st.comments ? { comment: about(`${owner}.id`, top.dictionary ? 'код значения' : ir.workCalendar === owner ? 'год' : ok.column) } : {}) });
        continue;
      }
      if (top?.dictionary && fname === top.stateField) { out.push({ name: names[fname] ?? 'is_active', path, nullable: false, kind: 'boolean', enum: f.enum, flag: ['Active', 'Inactive'], ...(st.comments ? { comment: about(`${owner}.${fname}`, 'действует') } : {}) }); continue; }
      const own = KEYS && fname === 'id' && !prefix.length && !!ir.aggregates[owner] && where === owner;
      const s = own ? { kind: (keyOf(owner) === 'uuid' ? 'uuid' : 'bigint')           , idOf: owner } : scalar(f);
      if (own && keyOf(owner) === 'uuid') { out.push({ name: 'external_uuid', path, nullable: false, ...s, ...(st.comments ? { comment: 'внешний идентификатор (UUIDv7): его получают другие системы' } : {}) }          ); continue; }
      if (!s) { problems.push(`${where}.${fname}: тип ${f.type} не поддержан в реляционной модели`); continue; }
      out.push({ name, path, nullable: !!f.optional, ...s, ...(st.comments ? { comment: about(`${owner}.${fname}`, fname) } : {}) });
    }
    return out;
  }

  // явная таблица: колонки уже сопоставлены (storage-ir.ts), здесь — ограничения из домена
  const explicitCols = (x              , a     )           => x.columns.map(c => {
    if (c.json || c.default !== undefined) return { ...c };
    let fields = a.fields, f     ;
    for (const p of c.path) { f = fields[p]; fields = f.type === 'model' ? ir.types[f.model] : undefined; }
    const s = scalar(f) ;
    return { ...c, check: s.check, enum: s.enum, references: s.references };
  });

  const tables          = [];
  for (const [agg, a] of Object.entries     (ir.aggregates)) {
    const o = over[agg] ?? {};
    const x                           = ir.storage?.tables.find((t              ) => t.aggregate === agg);
    if (x && (o.table || o.columns)) problems.push(`профиль: ${agg} описан явно (${x.model}) — имена таблицы и колонок задаются там`);
    const cols = x ? explicitCols(x, a) : columns(a.fields, o.columns ?? {}, agg);
    const byField = (f        ) => cols.find(c => c.path.join('.') === f)?.name ?? (problems.push(`профиль: ${agg}.indexes — нет поля ${f}`), f);
    const indexes = [
      ...cols.filter(c => c.references).map(c => [c.name]),
      ...(x?.indexes ?? []),
      ...(o.indexes ?? []).map(ix => ix.map(byField)),
    ];
    const unique = (a.unique ?? []).map((u     ) => ({ columns: [byField(u.field)], error: u.error }));
    if (st.comments && x) for (const c of cols) if (c.path.length && !c.comment) c.comment = about(`${agg}.${c.path.join('.')}`, c.path.join('.'));
    tables.push({ name: x?.name ?? tableOf(agg), ...(st.comments ? { comment: about(agg, agg) } : {}), aggregate: agg, role: 'root', ...(ownKey(agg)?.kind === 'text' ? { pk: cols.find(c => c.path.join('.') === 'id') .name }
      : ownKey(agg) ? { key: 'number'         , manualKey: true         , pk: cols.find(c => c.path.join('.') === 'id') .name } : KEYS ? { key: keyOf(agg) } : {}), columns: cols, indexes, ...(unique.length ? { unique } : {}), ...(a.noDelete ? { noDelete: true          } : {}) });

    // членство: поля-списки — в паре таблиц «член + роли», а не по таблице на поле
    const mp                             = o.members, memberFields = new Set(Object.keys(mp?.fields ?? {}));
    for (const [fname, f] of Object.entries     (a.fields)) {
      if (f.type !== 'list' || cols.some(c => c.json && c.path[0] === fname) || memberFields.has(fname)) continue;
      const lo = over[`${agg}.${fname}`] ?? {};
      const name = lo.table ?? `${snake(agg)}_${snake(fname)}`;
      const parentColumn = `${snake(agg)}_id`;
      if (f.of.type === 'model') {
        for (const [ef, e] of Object.entries     (ir.types[f.of.model]))
          if (e.type === 'list') problems.push(`${agg}.${fname}: у элемента ${f.of.model} список «${ef}» — вложенные списки в дочерней таблице не поддержаны: храните ${fname} в jsonb (@json в явной таблице)`);
        tables.push({ name, aggregate: agg, role: 'list', field: fname, elem: { model: f.of.model }, parentColumn,
          columns: columns(ir.types[f.of.model], lo.columns ?? {}, `${agg}.${fname}`, [], f.of.model), indexes: [], ...(st.comments ? { comment: `${ir.labels?.[agg] ?? agg}: ${ir.labels?.[`${agg}.${fname}`] ?? fname}` } : {}) });
      } else {
        const s0 = scalar(f.of);
        if (!s0) { problems.push(`${agg}.${fname}: список ${f.of.type} не поддержан`); continue; }
        // @refs: без внешнего ключа — список перезаписывается целиком при каждом сохранении, ссылки проверяет модель;
        // storage.refsForeignKeys: true — с внешним ключом (и индексом по значению)
        const { references: _, referencesColumn: _rc, ...s1 } = s0       ;
        const s = (st.refsForeignKeys && String(f.of.type).startsWith('ref:') ? s0 : s1)             ;
        // по значению ищет обратная связь (@hasMany) — индекс
        const back = Object.values     (ir.aggregates).some((x     ) => Object.values     (x.hasMany ?? {}).some(h => h.aggregate === agg && h.field === fname));
        tables.push({ name, aggregate: agg, role: 'list', field: fname, elem: { scalar: s.kind, enum: s.enum }, parentColumn,
          columns: [{ name: 'value', path: [], nullable: false, ...s, ...(st.comments ? { comment: about(`${agg}.${fname}`, fname) } : {}) }], indexes: back || s.references ? [['value']] : [],
          ...(st.comments ? { comment: `${ir.labels?.[agg] ?? agg}: ${ir.labels?.[`${agg}.${fname}`] ?? fname}` } : {}) });
      }
    }
    if (mp) {
      const where = `профиль: storage.tables.${agg}.members`;
      const bad = (m        ) => problems.push(`${where}${m}`);
      if (x) bad(` — агрегат описан явно (${x.model}): членство с явной таблицей не поддержано`);
      if (!mp.table || !/^[a-z][a-z0-9_]*$/.test(mp.table)) bad('.table — имя таблицы членства (латиница в нижнем регистре)');
      if (!mp.column || !/^[a-z][a-z0-9_]*$/.test(mp.column)) bad('.column — колонка «кто член», например employee_id');
      if (!mp.roles?.table || !/^[a-z][a-z0-9_]*$/.test(mp.roles.table)) bad('.roles.table — имя таблицы ролей');
      if (mp.roles?.column !== undefined && !/^[a-z][a-z0-9_]*$/.test(mp.roles.column)) bad('.roles.column — колонка кода роли');
      if (mp.roles?.pos !== undefined && typeof mp.roles.pos !== 'boolean') bad('.roles.pos — true или false');
      if (!Object.keys(mp.fields ?? {}).length) bad('.fields — поля-списки и коды ролей: { expertIds: Expert }');
      const codes = Object.values(mp.fields ?? {});
      for (const [fname, code] of Object.entries(mp.fields ?? {})) {
        const f = a.fields[fname], el = f?.of;
        if (!f) bad(`.fields.${fname} — у ${agg} нет такого поля`);
        else if (f.type !== 'list' || !(el.type === 'string' || (String(el.type).startsWith('ref:') && ownKey(el.type.slice(4))?.kind !== 'number' && !(KEYS && !ownKey(el.type.slice(4))))))
          bad(`.fields.${fname} — в членстве хранятся списки id-строк (string[] или @refs на агрегат со строковым id)`);
        if (typeof code !== 'string' || !code) bad(`.fields.${fname} — код роли: строка`);
        else if (codes.indexOf(code) !== codes.lastIndexOf(code)) bad(`.fields.${fname} — код роли «${code}» у двух полей`);
      }
      const parentColumn = `${snake(agg)}_id`, roleColumn = mp.roles?.column ?? 'role_code';
      const label = ir.labels?.[agg] ?? agg;
      tables.push({ name: mp.table, aggregate: agg, role: 'member', field: '#members', parentColumn, indexes: [],
        members: { fields: mp.fields, memberColumn: mp.column, roleTable: mp.roles?.table, roleColumn, ...(mp.roles?.pos ? { pos: true          } : {}) },
        columns: [{ name: mp.column, path: [], nullable: false, kind: 'text', ...(st.comments ? { comment: 'кто член' } : {}) }],
        ...(st.comments ? { comment: `${label}: члены (${Object.keys(mp.fields ?? {}).map(f => ir.labels?.[`${agg}.${f}`] ?? f).join(', ')})` } : {}) });
      tables.push({ name: mp.roles?.table, aggregate: agg, role: 'memberRole', field: '#members.roles', parentColumn: `${mp.table}_id`, indexes: [],
        columns: [{ name: roleColumn, path: [], nullable: false, kind: 'text', ...(st.comments ? { comment: `роль: ${codes.join(', ')}` } : {}) }],
        ...(st.comments ? { comment: `${label}: роли членов` } : {}) });
    }
  }
  // @uniqueBy, @check, @indexBy -> объекты базы (имена — по шаблонам профиля)
  useRel({ tables: [], ...(Object.keys(Object.fromEntries(Object.entries(naming).filter(([k]) => k !== 'tables'))).length ? { naming: Object.fromEntries(Object.entries(naming).filter(([k]) => k !== 'tables')) } : {}) }       );
  for (const t of tables.filter(x => x.role === 'root')) {
    const a = ir.aggregates[t.aggregate], extras                               = [];
    const colOf = (f        ) => {
      const c = t.columns.find(c => c.path.length === 1 && c.path[0] === f && !c.json);
      if (!c) problems.push(`${t.aggregate}: поле «${f}» хранится не колонкой таблицы ${t.name} — в ограничении или индексе базы его нет`);
      return c?.name ?? f;
    };
    const cond = (e                    , what        ) => { try { return e ? sqlCondition(e, t.aggregate, ir, t, what) : undefined; } catch (x     ) { problems.push(x.message); return undefined; } };
    for (const u of a.uniqueBy ?? []) {
      const cols = u.fields.map(colOf), where = cond(u.when, '@uniqueBy'), name = where ? partialUniqueName(t.name, cols) : uniqueName(t.name, cols);
      extras.push({ kind: 'unique', name, def: `${cols.join(',')}|${where ?? ''}`, error: u.error,
        create: `CREATE UNIQUE INDEX ${name} ON ${t.name} (${cols.map(qid).join(', ')})${where ? ` WHERE ${where}` : ''};`, drop: `DROP INDEX IF EXISTS ${name};` });
    }
    for (const c of a.checks ?? []) {
      const sql = cond(c.expr, '@check'), name = checkName(t.name, snake(c.id).replace(/[^a-z0-9_]+/g, '_'));
      if (sql) extras.push({ kind: 'check', name, def: sql, create: `ALTER TABLE ${t.name} ADD CONSTRAINT ${name} CHECK (${sql});`, drop: `ALTER TABLE ${t.name} DROP CONSTRAINT ${name};` });
    }
    for (const x of a.indexes ?? []) {
      const cols = x.fields.map((f     ) => ({ name: colOf(f.field), desc: f.desc })), where = cond(x.when, '@indexBy');
      const name = where ? partialIndexName(t.name, cols.map((c     ) => c.name)) : indexName(t.name, cols.map((c     ) => c.name));
      // такой индекс генератор уже строит сам (по ссылке или из профиля) — второй не нужен
      const auto = t.indexes.find(ix => indexName(t.name, ix) === name);
      if (auto && !where && !cols.some((c     ) => c.desc) && auto.join(',') === cols.map((c     ) => c.name).join(',')) continue;
      extras.push({ kind: 'index', name, def: `${cols.map((c     ) => c.name + (c.desc ? ' desc' : '')).join(',')}|${where ?? ''}`,
        create: `CREATE INDEX ${name} ON ${t.name} (${cols.map((c     ) => qid(c.name) + (c.desc ? ' DESC' : '')).join(', ')})${where ? ` WHERE ${where}` : ''};`, drop: `DROP INDEX IF EXISTS ${name};` });
    }
    // @number: последовательность принадлежит колонке (удаляется с ней, сбрасывается при очистке таблицы)
    for (const [f, fd] of Object.entries     (a.fields)) if (fd.number) {
      const col = colOf(f), name = sqlName(`${t.name}_${col}_seq`);
      extras.push({ kind: 'sequence', name, def: 'sequence', create: `CREATE SEQUENCE ${name} OWNED BY ${t.name}.${qid(col)};`, drop: `DROP SEQUENCE IF EXISTS ${name};` });
    }
    // системный справочник: строки значений enum — в схеме (и в миграции при новых значениях); название, порядок и прочее дальше ведёт приложение
    if (a.dictionary?.enum) {
      const lit = (v     ) => (typeof v === 'boolean' ? String(v).toUpperCase() : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
      const sys           = a.dictionary.system ?? [];   // свои поля задаёт модель: при повторе строки обновляются
      const col = (f        ) => qid(colOf(f));
      t.seed = `INSERT INTO ${t.name} (${[col('id'), col('title'), col('sortOrder'), col('status'), ...sys.map(col)].join(', ')}) VALUES\n` +
        a.dictionary.values.map((v     ) => `  (${[lit(v.id), lit(v.title), v.sortOrder, 'TRUE', ...sys.map(f => lit(v[f]))].join(', ')})`).join(',\n') +
        `\nON CONFLICT (${col('id')}) DO ${sys.length ? `UPDATE SET ${sys.map(f => `${col(f)} = EXCLUDED.${col(f)}`).join(', ')}` : 'NOTHING'};`;
      extras.push({ kind: 'seed', name: `${t.name}_seed`, def: a.dictionary.values.map((v     ) => [v.id, ...sys.map(f => v[f])].join(':')).join(','), create: t.seed, drop: `-- строки справочника ${t.name} остаются` });
    }
    // два объекта базы с одним именем — ошибка здесь, а не «relation already exists» в миграции
    const taken = [...t.indexes.map(ix => indexName(t.name, ix)), ...(t.unique ?? []).map(u => uniqueName(t.name, u.columns)), ...extras.filter(x => x.kind !== 'seed').map(x => x.name)];
    for (const n of new Set(taken.filter((n, i) => taken.indexOf(n) !== i))) problems.push(`${t.aggregate}: два индекса или ограничения с именем ${n} — уберите повтор (@indexBy, @uniqueBy, @unique, profile: indexes) или разведите имена шаблонами storage.naming`);
    if (extras.length) t.extras = extras;
  }
  // роли членства: ссылка на справочник ролей (агрегат или таблица) и его коды
  for (const t of tables.filter(x => x.role === 'memberRole')) {
    const mp = over[t.aggregate].members , ref = mp.roles?.ref;
    if (!ref) continue;
    const target = tables.find(x => x.role === 'root' && (x.aggregate === ref || x.name === ref));
    if (!target) { problems.push(`профиль: storage.tables.${t.aggregate}.members.roles.ref «${ref}» — нет такого агрегата или таблицы`); continue; }
    Object.assign(t.columns[0], { references: target.name, referencesColumn: target.pk ?? 'id' });
    const values                       = ir.aggregates[target.aggregate].dictionary?.values?.map((v     ) => v.id);
    for (const [f, code] of Object.entries(mp.fields ?? {})) if (values && !values.includes(code))
      problems.push(`профиль: storage.tables.${t.aggregate}.members.fields.${f} — кода «${code}» нет в справочнике ${target.aggregate} (${values.join(', ')})`);
  }
  // имя таблицы — без кавычек во всём SQL: зарезервированное слово (case, user, order — при именах в единственном числе) — задать явно
  for (const t of tables) if (isReserved(t.name)) problems.push(`таблица ${t.name} (${t.aggregate}) — зарезервированное слово Postgres: задайте имя — profile.yaml: storage.tables: { ${t.role === 'root' ? t.aggregate : `${t.aggregate}.${t.field}`}: { table: … } }`);
  const names = tables.map(t => t.name);
  for (const n of names) if (names.indexOf(n) !== names.lastIndexOf(n)) problems.push(`две таблицы с именем ${n}`);
  if (problems.length) throw new Error(problems.join('\n'));
  const notifications = hasNotify(ir);
  const notesT = naming.tables === 'singular' ? 'notification' : 'notifications';
  if (notifications && tables.some(t => t.name === notesT)) throw new Error('таблица ' + notesT + ' занята уведомлениями (@notify) — задайте агрегату другое имя таблицы (profile.yaml: storage.tables)');
  const cls = (ir.notify ?? []).some((n     ) => n.class);
  if (profile.journal !== undefined && typeof profile.journal !== 'boolean') throw new Error('profile.yaml: journal — true или false');
  if (profile.journal && tables.some(t => t.name === 'journal')) throw new Error('таблица journal занята журналом действий (profile: journal) — задайте агрегату другое имя таблицы');
  const nm = Object.fromEntries(Object.entries(naming).filter(([k]) => k !== 'tables'))          ;
  // дополнения на чистом SQL (storage/*.sql): индексы по выражению, представления, триггеры, права, начальные строки —
  // к таблицам модели; свои таблицы здесь не создаются (таблицы impl/ — миграциями impl/)
  const sql                         = {};
  if (existsSync('storage')) for (const f of readdirSync('storage').filter(f => f.endsWith('.sql')).sort()) {
    const text = readFileSync(`storage/${f}`, 'utf8').trim();
    const made = [...text.replace(/--.*$/gm, '').matchAll(/\bCREATE\s+(?:UNLOGGED\s+)?TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+"?([a-z_][a-z0-9_]*)"?/gi)].map(m => m[1].toLowerCase());
    const clash = made.filter(t => tables.some(x => x.name === t) || ['outbox', 'notifications', 'notification', 'journal', 'schema_migrations'].includes(t));
    if (clash.length) throw new Error(`storage/${f}: таблица ${clash.join(', ')} — из модели или служебная: SQL-дополнения её не создают (только дополняют)`);
    if (text) sql[f] = text;
  }
  return { tables, ...(st.schema ? { schema: st.schema } : {}), ...(st.audit ? { audit: true          } : {}), ...(st.versionColumn ? { versionColumn: st.versionColumn } : {}),
    ...(Object.keys(nm).length ? { naming: nm } : {}), ...(KEYS ? { keys: 'bigint'          } : {}), ...(st.onDelete ? { onDelete: st.onDelete } : {}), ...(Object.keys(sql).length ? { sql } : {}), ...(notifications && notesT !== 'notifications' ? { notificationsTable: notesT } : {}), ...(notifications ? { notifications: true          } : {}), ...(notifications && cls ? { notificationClass: true          } : {}), ...(profile.journal ? { journal: true          } : {}) };
}
