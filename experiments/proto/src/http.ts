// HTTP-маршруты выводятся из модели — одно правило для генератора API и тестов.
//   GET  /<агрегаты>/{id}                 — чтение (поля + вычисляемые)
//   POST /<агрегаты>/{id}/<команда>       — команда; имя без суффикса-агрегата: IssueInvoice -> issue
// Наружу — команды, которые может вызвать не только System, и не внутренние (internal) и не таймеры.

import { plural, snake, type Profile } from './rel.ts';

export const SYSTEM = 'System';
const kebab = (s: string) => snake(s).replace(/_/g, '-');

export type CmdRoute = { agg: string; cmd: string; path: string };   // path с {id}
export type Routes = { bases: Record<string, string>; commands: CmdRoute[] };

export const httpEnabled = (p: Profile) => p.api?.kind === 'http';

export function httpRoutes(ir: any): Routes {
  const bases: Record<string, string> = {};
  const commands: CmdRoute[] = [];
  for (const [agg, a] of Object.entries<any>(ir.aggregates)) {
    const base = '/' + kebab(plural(agg));
    bases[agg] = base;
    const seen = new Set<string>();
    for (const [cmd, c] of Object.entries<any>(a.commands)) {
      if (c.internal || c.timer || !c.actors.some((x: string) => x !== SYSTEM)) continue;
      const short = cmd.endsWith(agg) && cmd !== agg ? cmd.slice(0, -agg.length) : cmd;
      const seg = kebab(short);
      if (seen.has(seg)) throw new Error(`HTTP: у ${agg} две команды с маршрутом ${seg}`);
      seen.add(seg);
      commands.push({ agg, cmd, path: `${base}/{id}/${seg}` });
    }
  }
  return { bases, commands };
}

export const routeOf = (r: Routes, cmd: string) => r.commands.find(x => x.cmd === cmd);
