// CEL -> текст для людей (читаемый вид модели, src/render-model.ts).
// Поля агрегата — `поле`, параметры команды — *параметр*, связанный агрегат — `связь.поле`.
//   self.paidAmount + input.amount <= self.total   ->  `paidAmount` + *amount* ≤ `total`
//   !has(self.email)                               ->  `email` не указан
//   self.lines.all(l, l.amount >= 0)               ->  для каждого из `lines`: `amount` ≥ 0

import { parse } from '@marcbachmann/cel-js';

const OPS: Record<string, string> = { '==': '=', '!=': '≠', '<': '<', '<=': '≤', '>': '>', '>=': '≥', '+': '+', '-': '−', '*': '×', '/': '÷', '%': 'mod' };
// приоритет: больше — связывает сильнее
const PREC: Record<string, number> = { '?:': 1, '||': 2, '&&': 3, '==': 4, '!=': 4, '<': 4, '<=': 4, '>': 4, '>=': 4, in: 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6 };

export function celText(expr: string): string {
  let ast: any;
  try { ast = parse(expr).ast; } catch { return '`' + expr + '`'; }
  const lambdaVars = new Set<string>();

  // путь поля: self.a.b -> `a.b`; input.x -> *x*; l.amount (переменная лямбды) -> `amount`
  function path(n: any): string | undefined {
    if (n.op === 'id') return n.args === 'self' || lambdaVars.has(n.args) ? '' : n.args === 'input' ? '$input' : n.args;
    if (n.op !== '.') return undefined;
    const base = path(n.args[0]);
    if (base === undefined) return undefined;
    if (base === '$input') return `*${n.args[1]}*`;
    return '`' + (base ? base.replace(/`/g, '') + '.' : '') + n.args[1] + '`';
  }

  function go(n: any, outer = 0): string {
    const wrap = (s: string, p: number) => (p < outer ? `(${s})` : s);
    const p = path(n);
    if (p !== undefined && p !== '' && p !== '$input') return p;
    switch (n.op) {
      case 'value':
        if (typeof n.args === 'string') return n.args === '' ? 'пусто' : `«${n.args}»`;
        if (typeof n.args === 'boolean') return n.args ? 'да' : 'нет';
        return String(n.args);
      case 'id': return n.args;
      case 'list': return `{${n.args.map((x: any) => go(x)).join(', ')}}`;
      case '!_': {
        const x = n.args;
        if (x.op === 'call' && x.args[0] === 'has') return `${go(x.args[1][0])} не указан`;
        return `не ${go(x, 7)}`;
      }
      case '-_': return `−${go(n.args, 7)}`;
      case '&&': case '||': {
        const pr = PREC[n.op];
        // «и» внутри «или» — всегда в скобках: так читается однозначно
        const inner = n.op === '||' ? PREC['&&'] + 1 : pr;
        return wrap(`${go(n.args[0], inner)} ${n.op === '&&' ? '**и**' : '**или**'} ${go(n.args[1], inner)}`, pr);
      }
      case '?:': {
        const [c, a, b] = n.args;
        return wrap(`если ${go(c, 2)}, то ${go(a, 2)}, иначе ${go(b, 2)}`, 1);
      }
      case 'in': {
        const [l, r] = n.args;
        return wrap(`${go(l, 5)} ∈ ${go(r, 5)}`, 4);
      }
      case 'call': {
        const [name, args] = n.args;
        if (name === 'has') return `${go(args[0])} указан`;
        if (name === 'size') return `размер ${go(args[0], 7)}`;
        if (name === 'sum') {
          const a = args[0];
          if (a.op === 'rcall' && a.args[0] === 'map') return `сумма ${lambda(a)}`;
          return `сумма ${go(a, 7)}`;
        }
        return `${name}(${args.map((x: any) => go(x)).join(', ')})`;
      }
      case 'rcall': {
        const [name] = n.args;
        if (name === 'all') return `для каждого из ${lambda(n)}`;
        if (name === 'exists') return `хотя бы для одного из ${lambda(n)}`;
        if (name === 'map') return lambda(n);
        return '`' + expr + '`';
      }
      default:
        // size(x) > 0 / == 0 -> «x не пусто» / «x пусто»
        if ((n.op === '>' || n.op === '==') && n.args[0].op === 'call' && n.args[0].args[0] === 'size' && n.args[1].op === 'value' && Number(n.args[1].args) === 0)
          return `${go(n.args[0].args[1][0])} ${n.op === '>' ? 'не пусто' : 'пусто'}`;
        // равенство условий: (A) ⇔ (B)
        if ((n.op === '==' || n.op === '!=') && [n.args[0], n.args[1]].some(boolish))
          return wrap(`(${go(n.args[0])}) ${n.op === '==' ? '⇔' : '⇎'} (${go(n.args[1])})`, 4);
        if (OPS[n.op]) {
          const pr = PREC[n.op];
          return wrap(`${go(n.args[0], pr)} ${OPS[n.op]} ${go(n.args[1], pr + 1)}`, pr);
        }
        return '`' + expr + '`';
    }
  }

  function boolish(n: any): boolean {
    return ['==', '!=', '<', '<=', '>', '>=', 'in', '&&', '||', '!_'].includes(n.op) || (n.op === 'call' && n.args[0] === 'has');
  }

  // list.all(v, body) -> `list`: body;  sum(list.map(v, body)) -> body по `list`
  function lambda(n: any): string {
    const [name, target, [v, body]] = n.args;
    lambdaVars.add(v.args);
    const b = go(body);
    lambdaVars.delete(v.args);
    return name === 'map' ? `${b} по ${go(target)}` : `${go(target)}: ${b}`;
  }

  return go(ast);
}
