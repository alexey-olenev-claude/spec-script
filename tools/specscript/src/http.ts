// HTTP-маршруты выводятся из модели — одно правило для генератора API и тестов.
//   GET  /<агрегаты>/{id}                 — чтение (поля + вычисляемые)
//   POST /<агрегаты>/{id}/<команда>       — команда; имя без суффикса-агрегата: IssueInvoice -> issue
//   POST /<агрегаты>                      — фабрика (@factory): 201 + Location; несколько фабрик — POST /<агрегаты>/<имя>
//   GET  /<агрегаты>/views/<представление>?<параметры> — представление: { items: [...] }
// Наружу — команды, которые может вызвать не только System, и не внутренние (internal) и не таймеры.
// Команда, создающая агрегат, отвечает 201 + Location созданного (если в этот раз он создан).

import { plural, snake, type Profile } from './rel.ts';
import { branchesOf, eachesOf, createsOf } from './lib.ts';
import { mentions, ruleCall } from './cel-go.ts';

export const SYSTEM = 'System';
const kebab = (s: string) => snake(s).replace(/_/g, '-');

export type CmdRoute = { agg: string; cmd: string; path: string; creates?: string; factory?: boolean; impl?: boolean };   // impl — @httpImpl: маршрут делает impl/   // path с {id} (у фабрики — без); creates — тип создаваемого агрегата
export type ViewRoute = { agg: string; view: string; path: string };
// commands — сгенерированные маршруты; impl — команды с @httpImpl (путь тот же, обработчик — в impl/)
export type Routes = { bases: Record<string, string>; commands: CmdRoute[]; impl: CmdRoute[]; views: ViewRoute[] };

export const httpEnabled = (p: Profile) => p.api?.kind === 'http';

// как клиент передаёт участника (api.actor): headers — X-Actor / X-Actor-Id; session — cookie и, если задан, заголовок роли
export type ActorAuth = { kind: 'headers' } | { kind: 'session'; cookie: string; roleHeader?: string };
export function actorAuth(p: Profile): ActorAuth {
  const a = p.api ?? {};
  const kind = a.actor ?? 'headers';
  if (kind === 'headers') {
    if (a.session) throw new Error('profile.yaml: api.session задаётся только при api.actor: session');
    return { kind };
  }
  if (kind !== 'session') throw new Error(`profile.yaml: api.actor — headers или session, а не ${kind}`);
  const s = a.session;
  if (!s?.cookie || typeof s.cookie !== 'string') throw new Error('profile.yaml: при api.actor: session нужен api.session.cookie — имя cookie сессии');
  const extra = Object.keys(s).filter(k => k !== 'cookie' && k !== 'roleHeader');
  if (extra.length) throw new Error(`profile.yaml: неизвестные ключи api.session: ${extra.join(', ')}`);
  if (s.roleHeader !== undefined && (typeof s.roleHeader !== 'string' || !/^[A-Za-z0-9-]+$/.test(s.roleHeader)))
    throw new Error('profile.yaml: api.session.roleHeader — имя заголовка (латиница, цифры, -)');
  return { kind, cookie: s.cookie, ...(s.roleHeader ? { roleHeader: s.roleHeader } : {}) };
}

// типы агрегатов, которые создают команды, вызванные этой (транзитивно)
function invokedCreates(ir: any, agg: string, cmd: string, seen = new Set<string>()): string[] {
  const out = new Set<string>();
  const a = ir.aggregates[agg], c = a.commands[cmd];
  for (const b of branchesOf(c)) for (const inv of [...(b.invokes ?? []), ...eachesOf(b)]) {
    const t = ({ ...(a.relations ?? {}), ...(c.relations ?? {}) }[inv.relation] ?? a.hasMany?.[inv.relation])?.aggregate, key = `${t}.${inv.command}`;
    if (!t || seen.has(key)) continue;
    seen.add(key);
    for (const sb of branchesOf(ir.aggregates[t].commands[inv.command])) for (const cr of createsOf(sb)) out.add(cr.aggregate);
    for (const x of invokedCreates(ir, t, inv.command, seen)) out.add(x);
  }
  return [...out].sort();
}

export function httpRoutes(ir: any): Routes {
  const bases: Record<string, string> = {};
  const commands: CmdRoute[] = [];
  const views: ViewRoute[] = [];
  for (const [agg, a] of Object.entries<any>(ir.aggregates)) {
    const base = '/' + kebab(plural(agg));
    bases[agg] = base;
    const seen = new Set<string>();
    for (const [cmd, c] of Object.entries<any>(a.commands)) {
      if (c.internal || c.timer || !c.actors.some((x: string) => x !== SYSTEM)) continue;
      if (c.factory) {
        // фабрика: POST /<агрегаты> -> 201 + Location созданного; несколько фабрик — POST /<агрегаты>/<имя>
        const routed = Object.values<any>(a.commands).filter(x => x.factory && !x.internal && !x.timer && x.actors.some((y: string) => y !== SYSTEM));
        const seg = kebab(cmd.endsWith(agg) && cmd !== agg ? cmd.slice(0, -agg.length) : cmd);
        if (routed.length > 1 && seen.has(seg)) throw new Error(`HTTP: у ${agg} две команды с маршрутом ${seg}`);
        seen.add(seg);
        commands.push({ agg, cmd, path: routed.length > 1 ? `${base}/${seg}` : base, creates: agg, factory: true, ...(c.httpImpl ? { impl: true } : {}) });
        continue;
      }
      const short = cmd.endsWith(agg) && cmd !== agg ? cmd.slice(0, -agg.length) : cmd;
      const seg = kebab(short);
      if (seen.has(seg)) throw new Error(`HTTP: у ${agg} две команды с маршрутом ${seg}`);
      seen.add(seg);
      const made = [...new Set(branchesOf(c).flatMap(createsOf).map(cr => cr.aggregate))];
      // создаёт несколько видов — ответ как у обычной команды (200, сам агрегат); 201 и Location — когда созданный один
      // своего creates нет — созданный вызванной командой (invokes, invokesEach), если тип один
      const viaInvoked = made.length ? [] : invokedCreates(ir, agg, cmd);
      commands.push({ agg, cmd, path: `${base}/{id}/${seg}`, creates: made.length === 1 && branchesOf(c).every(b => createsOf(b).length <= 1) ? made[0] : !made.length && viaInvoked.length === 1 ? viaInvoked[0] : undefined, ...(c.httpImpl ? { impl: true } : {}) });
    }
    for (const [view, v] of Object.entries<any>(a.views ?? {}))
      if (v.actors.some((x: string) => x !== SYSTEM)) views.push({ agg, view, path: `${base}/views/${kebab(view)}` });
  }
  return { bases, commands: commands.filter(r => !r.impl), impl: commands.filter(r => r.impl), views };
}

export const routeOf = (r: Routes, cmd: string) => r.commands.find(x => x.cmd === cmd);
export const viewRouteOf = (r: Routes, view: string) => r.views.find(x => x.view === view);

// Ошибки модели, которыми может закончиться команда (вместе с вызванными ею командами) — для документации API.
export function commandErrors(ir: any, agg: string, cmd: string, seen = new Set<string>()): string[] {
  if (seen.has(cmd)) return [];
  seen.add(cmd);
  const a = ir.aggregates[agg], c = a.commands[cmd];
  const out = new Set<string>([...Object.values<string>(c.forbidden ?? {}), ...(c.guards ?? []).map((g: any) => g.error)]);
  // @unique: запись агрегата (и созданного) может нарушить уникальность
  const touched = new Set<string>([agg, ...branchesOf(c).flatMap(createsOf).map(cr => cr.aggregate)]);
  for (const t of touched) for (const u of [...(ir.aggregates[t].unique ?? []), ...(ir.aggregates[t].uniqueBy ?? [])]) out.add(u.error);
  if (a.terminalError && a.terminal.some((t: string) => !c.from.includes(t) && !c.forbidden?.[t])) out.add(a.terminalError);
  for (const b of branchesOf(c)) for (const inv of [...(b.invokes ?? []), ...eachesOf(b)]) {
    const target = ({ ...(a.relations ?? {}), ...(c.relations ?? {}) }[inv.relation] ?? a.hasMany?.[inv.relation]).aggregate;
    for (const e of commandErrors(ir, target, inv.command, seen)) out.add(e);
  }
  return [...out].sort();
}

// ---------- allowed: команды, которые участник может вызвать сейчас (api.allowed) ----------
// Те же проверки, что у команды: роль (@by), статус (from; запрещённые @forbidden и конечные — нет),
// @guard без параметров команды. Проверки с input.* или со связью по параметру — только при вызове:
// кнопка может показаться, а команда — отказать.
// skipped.state — проверка смотрит и на состояние (self, actor, связи), а не только на ввод: такую стоит отметить
export type AllowedCmd = { cmd: string; actors: string[]; from: string[]; guards: { expr: string; error: string }[]; skipped: { expr: string; error: string; state: boolean }[] };

export function allowedEnabled(p: Profile): boolean {
  const v = p.api?.allowed;
  if (v !== undefined && typeof v !== 'boolean') throw new Error('profile.yaml: api.allowed — true или false');
  return httpEnabled(p) && v === true;
}

export function allowedPlan(ir: any, routes: Routes, agg: string): AllowedCmd[] {
  const a = ir.aggregates[agg];
  const out: AllowedCmd[] = [];
  for (const r of [...routes.commands, ...routes.impl]) {
    if (r.agg !== agg || r.factory) continue;
    const c = a.commands[r.cmd];
    const paramRels = Object.entries<any>(c.relations ?? {}).map(([rn]) => rn);
    // внешнее правило (impl/) доступность не считает: отказ — при выполнении команды
    const usesInput = (e: string) => /\binput\./.test(e) || paramRels.some(rn => mentions(e, rn)) || !!ruleCall(ir, e);
    const gs = c.guards ?? [];
    const rels = Object.keys({ ...(a.relations ?? {}), ...(c.relations ?? {}) });
    const state = (e: string) => /\b(self|actor)\./.test(e) || rels.some(rn => mentions(e, rn));
    out.push({ cmd: r.cmd, actors: c.actors, from: c.from,
      guards: gs.filter((g: any) => !usesInput(g.expr)),
      skipped: gs.filter((g: any) => usesInput(g.expr)).map((g: any) => ({ expr: g.expr, error: g.error, state: state(g.expr) })) });
  }
  // порядок — как в модели
  const order = Object.keys(a.commands);
  return out.sort((x, y) => order.indexOf(x.cmd) - order.indexOf(y.cmd));
}
