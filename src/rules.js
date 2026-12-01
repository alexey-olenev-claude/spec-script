// Именованные условия (@rule): имя в CEL заменяется на (выражение) — до проверок и генерации.
// В IR выражения уже развёрнуты (симулятор, Go, SQL работают как раньше); исходный текст — в ir.exprSrc
// (агрегат -> развёрнутое -> как написано): по нему читаемый вид показывает название правила, а не выражение.

import { parse } from '@marcbachmann/cel-js';

                                                                     

// Замена по разбору, а не по тексту: только переменные (не self.<имя>, не строки). Правила в правилах — рекурсивно.
export function expandRules(expr        , rules       , stack           = [])         {
  if (!Object.keys(rules).length || typeof expr !== 'string') return expr;
  let ast     ;
  try { ast = parse(expr).ast; } catch { return expr; }   // синтаксическую ошибку покажет проверка CEL
  const hits                                                 = [];
  const walk = (n     ) => {
    if (Array.isArray(n)) return n.forEach(walk);
    if (!n || typeof n !== 'object') return;
    if (n.op === 'id' && typeof n.args === 'string' && rules[n.args]) { hits.push({ start: n.start, end: n.end, name: n.args }); return; }
    if ('args' in n) walk(n.args);
  };
  walk(ast);
  let out = expr;
  for (const h of hits.sort((a, b) => b.start - a.start)) {
    if (stack.includes(h.name)) throw new Error(`@rule «${h.name}» ссылается на себя (${[...stack, h.name].join(' → ')})`);
    const x = expandRules(rules[h.name].expr, rules, [...stack, h.name]);
    // правило — всё выражение целиком: без скобок (текст условия тот же, что без правила — контракт API не меняется)
    out = out.slice(0, h.start) + (hits.length === 1 && expr.trim() === h.name ? x : `(${x})`) + out.slice(h.end);
  }
  return out;
}

// Все CEL-выражения агрегата в IR: f(выражение) -> новое выражение.
export function mapExprs(a     , f                       ) {
  const rec = (o                                 ) => { if (o) for (const k of Object.keys(o)) if (typeof o[k] === 'string') o[k] = f(o[k]); };
  for (const i of a.invariants ?? []) i.expr = f(i.expr);
  rec(a.derived);
  if (a.read?.guards) a.read.guards = a.read.guards.map(f);
  for (const c of Object.values     (a.commands ?? {})) {
    for (const g of c.guards ?? []) g.expr = f(g.expr);
    rec(c.set);
    if (typeof c.factory?.id === 'string') c.factory.id = f(c.factory.id);
    for (const cr of [c.creates, ...(c.branches ?? []).map((b     ) => b.creates)]) if (typeof cr?.when === 'string') cr.when = f(cr.when);
    if (c.creates) { rec(c.creates.set); if (typeof c.creates.id === 'string') c.creates.id = f(c.creates.id); }
    for (const b of c.branches ?? []) {
      if (typeof b.when === 'string') b.when = f(b.when);
      rec(b.set);
      for (const inv of b.invokes ?? []) { rec(inv.args); if (typeof inv.when === 'string') inv.when = f(inv.when); }
      for (const e of !b.invokesEach ? [] : Array.isArray(b.invokesEach) ? b.invokesEach : [b.invokesEach]) { rec(e.args); if (typeof e.when === 'string') e.when = f(e.when); }
      if (b.creates) { rec(b.creates.set); if (typeof b.creates.id === 'string') b.creates.id = f(b.creates.id); }
    }
  }
  for (const v of Object.values     (a.views ?? {})) {
    for (const g of v.guards ?? []) g.expr = f(g.expr);
    if (typeof v.filter === 'string') v.filter = f(v.filter);
    rec(v.projection?.fields);
  }
}
