// HTTP-маршруты выводятся из модели — одно правило для генератора API и тестов.
//   GET  /<агрегаты>/{id}                 — чтение (поля + вычисляемые)
//   POST /<агрегаты>/{id}/<команда>       — команда; имя без суффикса-агрегата: IssueInvoice -> issue
//   POST /<агрегаты>                      — фабрика (@factory): 201 + Location; несколько фабрик — POST /<агрегаты>/<имя>
//   GET  /<агрегаты>/views/<представление>?<параметры> — представление: { items: [...] }
// Наружу — команды, которые может вызвать не только System, и не внутренние (internal) и не таймеры.
// Команда, создающая агрегат, отвечает 201 + Location созданного (если в этот раз он создан).

import { plural, snake, type Profile } from './rel.ts';
import { branchesOf } from './lib.ts';

export const SYSTEM = 'System';
const kebab = (s: string) => snake(s).replace(/_/g, '-');

export type CmdRoute = { agg: string; cmd: string; path: string; creates?: string; factory?: boolean };   // path с {id} (у фабрики — без); creates — тип создаваемого агрегата
export type ViewRoute = { agg: string; view: string; path: string };
export type Routes = { bases: Record<string, string>; commands: CmdRoute[]; views: ViewRoute[] };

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
        commands.push({ agg, cmd, path: routed.length > 1 ? `${base}/${seg}` : base, creates: agg, factory: true });
        continue;
      }
      const short = cmd.endsWith(agg) && cmd !== agg ? cmd.slice(0, -agg.length) : cmd;
      const seg = kebab(short);
      if (seen.has(seg)) throw new Error(`HTTP: у ${agg} две команды с маршрутом ${seg}`);
      seen.add(seg);
      const made = [...new Set(branchesOf(c).map((b: any) => b.creates?.aggregate).filter(Boolean))] as string[];
      if (made.length > 1) throw new Error(`HTTP: ${cmd} создаёт агрегаты разных типов (${made.join(', ')}) — не поддержано`);
      commands.push({ agg, cmd, path: `${base}/{id}/${seg}`, creates: made[0] });
    }
    for (const [view, v] of Object.entries<any>(a.views ?? {}))
      if (v.actors.some((x: string) => x !== SYSTEM)) views.push({ agg, view, path: `${base}/views/${kebab(view)}` });
  }
  return { bases, commands, views };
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
  const touched = new Set<string>([agg, ...branchesOf(c).map((b: any) => b.creates?.aggregate).filter(Boolean)]);
  for (const t of touched) for (const u of ir.aggregates[t].unique ?? []) out.add(u.error);
  if (a.terminalError && a.terminal.some((t: string) => !c.from.includes(t) && !c.forbidden?.[t])) out.add(a.terminalError);
  for (const b of branchesOf(c)) if (b.invokes) {
    const target = a.relations[b.invokes.relation].aggregate;
    for (const e of commandErrors(ir, target, b.invokes.command, seen)) out.add(e);
  }
  return [...out].sort();
}
