// Реляционная модель: выводится из доменной (IR) по правилам, профиль задаёт исключения.
// Результат — отдельное представление (таблицы, колонки, ключи), из него генерируются SQL и маппинг.

import { readFileSync, existsSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { snake,                                 } from './storage-ir.js';
import { hasNotify } from './cel-go.js';

export { snake,              };
                      
                                              
                                                                                             
                
                    
                                                             
                                                    
                                                             
                                                                
                                                                                       
  
                     
               
                    
                        
                                                                 
                                                                                
                                                                         
                                                                       
                                          
                                                                                                                
                                                                                                 
  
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
  const tableOf = (agg        ) => ir.storage?.tables.find((t              ) => t.aggregate === agg)?.name ?? over[agg]?.table ?? plural(snake(agg));

  // неизвестные ключи профиля — ошибка, а не тихое игнорирование
  for (const k of Object.keys(over)) {
    const [agg, f] = k.split('.');
    const a = ir.aggregates[agg];
    if (!a) problems.push(`профиль: нет агрегата ${agg}`);
    else if (f && a.fields[f]?.type !== 'list') problems.push(`профиль: ${k} — не список`);
    for (const c of Object.keys(over[k].columns ?? {}))
      if (a && !(f ? ir.types[a.fields[f]?.of?.model]?.[c] : a.fields[c])) problems.push(`профиль: ${k}.columns.${c} — нет такого поля`);
  }

  const scalar = (f     )                                                                                      => {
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
  function columns(fields                     , names                        , where        , prefix           = [])           {
    const out           = [];
    for (const [fname, f] of Object.entries     (fields)) {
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
    tables.push({ name: x?.name ?? tableOf(agg), aggregate: agg, role: 'root', columns: cols, indexes, ...(unique.length ? { unique } : {}), ...(a.noDelete ? { noDelete: true          } : {}) });

    for (const [fname, f] of Object.entries     (a.fields)) {
      if (f.type !== 'list' || cols.some(c => c.json && c.path[0] === fname)) continue;
      const lo = over[`${agg}.${fname}`] ?? {};
      const name = lo.table ?? `${snake(agg)}_${snake(fname)}`;
      const parentColumn = `${snake(agg)}_id`;
      if (f.of.type === 'model') {
        for (const [ef, e] of Object.entries     (ir.types[f.of.model]))
          if (e.type === 'list') problems.push(`${agg}.${fname}: у элемента ${f.of.model} список «${ef}» — вложенные списки в дочерней таблице не поддержаны: храните ${fname} в jsonb (@json в явной таблице)`);
        tables.push({ name, aggregate: agg, role: 'list', field: fname, elem: { model: f.of.model }, parentColumn,
          columns: columns(ir.types[f.of.model], lo.columns ?? {}, `${agg}.${fname}`), indexes: [] });
      } else {
        const s0 = scalar(f.of);
        if (!s0) { problems.push(`${agg}.${fname}: список ${f.of.type} не поддержан`); continue; }
        // @refs: без внешнего ключа — список перезаписывается целиком при каждом сохранении, ссылки проверяет модель
        const { references: _, ...s } = s0;
        // по значению ищет обратная связь (@hasMany) — индекс
        const back = Object.values     (ir.aggregates).some((x     ) => Object.values     (x.hasMany ?? {}).some(h => h.aggregate === agg && h.field === fname));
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
  const cls = (ir.notify ?? []).some((n     ) => n.class);
  if (profile.journal !== undefined && typeof profile.journal !== 'boolean') throw new Error('profile.yaml: journal — true или false');
  if (profile.journal && tables.some(t => t.name === 'journal')) throw new Error('таблица journal занята журналом действий (profile: journal) — задайте агрегату другое имя таблицы');
  return { tables, ...(notifications ? { notifications: true          } : {}), ...(notifications && cls ? { notificationClass: true          } : {}), ...(profile.journal ? { journal: true          } : {}) };
}
