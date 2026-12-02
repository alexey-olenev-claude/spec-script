import { createsOf } from './lib.ts';
// Поля событий заполняются по имени — одно правило для проверок модели, симулятора и Go.
//   <агрегат>Id (invoiceId у Invoice) — ID агрегата;
//   иначе — одноимённое поле агрегата после команды, затем вычисляемое поле;
//   иначе — одноимённый параметр команды.

export type EventSource =
  | { kind: 'id' }
  | { kind: 'field'; name: string }
  | { kind: 'derived'; name: string }
  | { kind: 'input'; name: string };

const lowerFirst = (s: string) => s[0].toLowerCase() + s.slice(1);

export function eventSource(ir: any, aggName: string, cmd: any, field: string): EventSource | undefined {
  const a = ir.aggregates[aggName];
  if (field === lowerFirst(aggName) + 'Id') return { kind: 'id' };
  if (a.fields[field]) return { kind: 'field', name: field };
  if (a.derived?.[field]) return { kind: 'derived', name: field };
  if (cmd.params?.[field]) return { kind: 'input', name: field };
  return undefined;
}

// События ветки: о самом агрегате (emits) и о созданном (creates.emits).
export function branchEmissions(aggName: string, b: any): { event: string; about: string; created: boolean }[] {
  return [
    ...(b.emits ?? []).map((e: string) => ({ event: e, about: aggName, created: false })),
    ...createsOf(b).flatMap(cr => (cr.emits ?? []).map((e: string) => ({ event: e, about: cr.aggregate, created: true }))),
  ];
}
