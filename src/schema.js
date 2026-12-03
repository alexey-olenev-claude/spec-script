// JSON Schema полей модели — общая для OpenAPI (emit-http) и AsyncAPI (emit-events).
// name(model) — имя схемы для вложенной структуры в components.schemas.

export const ref = (n        ) => ({ $ref: `#/components/schemas/${n}` });

export function schemaOf(f     , name                           )      {
  const nul = (x     ) => (f.optional ? (x.$ref ? { oneOf: [x, { type: 'null' }] } : { ...x, type: [x.type, 'null'] }) : x);
  switch (f.type) {
    case 'string': return nul({ type: 'string' });
    case 'plainDate': return nul({ type: 'string', format: 'date' });
    case 'utcDateTime': return nul({ type: 'string', format: 'date-time' });
    case 'json': return nul({ type: 'object', additionalProperties: true });
    case 'int': return nul({ type: 'integer', format: 'int64' });
    case 'boolean': return nul({ type: 'boolean' });
    case 'enum': return nul({ type: 'string', enum: f.values });
    case 'list': return { type: 'array', items: schemaOf({ ...f.of, optional: false }, name) };
    case 'model': return nul(ref(name(f.model)));
    default:
      if (String(f.type).startsWith('ref:')) return nul({ type: 'string', description: `ID: ${f.type.slice(4)}` });
      throw new Error(`JSON Schema: тип ${f.type}`);
  }
}

export const objectOf = (fields                     , required          , name                           ) => ({
  type: 'object', additionalProperties: false, required,
  properties: Object.fromEntries(Object.entries(fields).map(([n, f]) => [n, schemaOf(f, name)])),
});

// структуры, на которые ссылаются поля (транзитивно)
export function modelsUsed(ir     , fields                     , acc = new Set        ())              {
  for (const f of Object.values     (fields)) {
    const m = f.type === 'model' ? f.model : f.type === 'list' && f.of?.type === 'model' ? f.of.model : undefined;
    if (m && !acc.has(m)) { acc.add(m); modelsUsed(ir, ir.types[m], acc); }
  }
  return acc;
}
