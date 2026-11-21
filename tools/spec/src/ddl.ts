// DDL из реляционной модели: полная схема (emit-pg) и отдельные операторы (миграции, evolve.ts).
// Имена ограничений и индексов выводятся из таблицы и колонок — по ним миграции находят, что менять.

import type { Column, Table, Rel } from './rel.ts';

export const sqlType = (c: Column) => (c.kind === 'int' ? 'integer' : c.kind);
export const checkName = (t: string, c: string) => `${t}_${c}_check`;
export const fkName = (t: string, c: string) => `${t}_${c}_fk`;
export const indexName = (t: string, cols: string[]) => `${t}_${cols.join('_')}_idx`;
export const uniqueName = (t: string, cols: string[]) => `${t}_${cols.join('_')}_key`;
export const createUnique = (t: string, cols: string[]) => `CREATE UNIQUE INDEX ${uniqueName(t, cols)} ON ${t} (${cols.join(', ')});`;
export const checkExpr = (c: Column) => `${c.name} IN (${c.check!.map(v => `'${v}'`).join(', ')})`;

export const colDDL = (t: string, c: Column, pk = false) =>
  `${c.name} ${sqlType(c)}${pk ? ' PRIMARY KEY' : c.nullable ? '' : ' NOT NULL'}` +
  (c.default !== undefined ? ` DEFAULT ${c.default}` : '') +
  (c.check ? ` CONSTRAINT ${checkName(t, c.name)} CHECK (${checkExpr(c)})` : '');

export const rootOf = (rel: Rel, t: Table) => rel.tables.find(r => r.role === 'root' && r.aggregate === t.aggregate)!;

export function createTable(rel: Rel, t: Table): string {
  const lines: string[] = [];
  if (t.role === 'root') {
    for (const c of t.columns) lines.push(colDDL(t.name, c, c.name === 'id'));
    lines.push(`version bigint NOT NULL DEFAULT 0`);
  } else {
    lines.push(`${t.parentColumn} text NOT NULL REFERENCES ${rootOf(rel, t).name}(id) ON DELETE CASCADE`, `pos integer NOT NULL`);
    for (const c of t.columns) lines.push(colDDL(t.name, c));
    lines.push(`PRIMARY KEY (${t.parentColumn}, pos)`);
  }
  return `CREATE TABLE ${t.name} (\n${lines.map(l => '  ' + l).join(',\n')}\n);`;
}

export const createIndex = (t: string, cols: string[]) => `CREATE INDEX ${indexName(t, cols)} ON ${t} (${cols.join(', ')});`;
export const addFK = (t: string, c: Column) =>
  `ALTER TABLE ${t} ADD CONSTRAINT ${fkName(t, c.name)} FOREIGN KEY (${c.name}) REFERENCES ${c.references}(id) DEFERRABLE INITIALLY DEFERRED;`;

export const OUTBOX = `CREATE TABLE outbox (\n  id bigserial PRIMARY KEY,\n  name text NOT NULL,\n  aggregate text NOT NULL,\n  aggregate_id text NOT NULL,\n  data jsonb NOT NULL,\n  created_at timestamptz NOT NULL DEFAULT now()\n);`;

// Полная схема: таблицы, индексы, затем внешние ключи (отложенные: агрегаты в транзакции сохраняются в любом порядке).
export function schemaSQL(rel: Rel): string {
  let sql = '';
  const fks: string[] = [];
  for (const t of rel.tables) {
    sql += createTable(rel, t) + '\n';
    for (const ix of t.indexes) sql += createIndex(t.name, ix) + '\n';
    for (const u of t.unique ?? []) sql += createUnique(t.name, u.columns) + '\n';
    for (const c of t.columns) if (c.references) fks.push(addFK(t.name, c));
    sql += '\n';
  }
  sql += `-- внешние ключи — после всех таблиц; отложенные: агрегаты в транзакции сохраняются в любом порядке\n${fks.join('\n')}\n\n`;
  return sql + OUTBOX + '\n';
}
