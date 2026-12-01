// specscript rewrite-ids [--write] — переход готового проекта на числовые ключи (profile: storage.keys: bigint) и @externalId:
// переписывает id агрегатов в сценариях (given, when, then, query, read) и образцах модели (@sample, @sampleFor).
//   Что такое id, определяется по модели: поле id, @ref, @refs, параметры-ссылки, when.on, then.ids — а не по совпадению текста.
//   Новая запись — «агрегат_число»: kno_case_1, sub_task_3 (префикс — имя агрегата или profile: storage.idPrefix); так же
//   и у @externalId. Каждому прежнему id — одна запись во всех файлах, числа — по порядку. Справочники не трогаются.
//   id созданного командой (в then) — следующий по порядку после id этого вида в given: тот же выдадут симулятор и Go-тесты.
//   Строка без типа в модели (поле события, получатель уведомления), равная известному id, заменяется «по значению»;
//   id внутри текста (ссылка, составной ключ) — тоже. Все такие замены выводятся списком на проверку.
// Без --write — только отчёт. Запускается из корня проекта после `specscript ir`.

import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { parseDocument, isMap, isSeq, isScalar } from 'yaml';
import { loadIR, idKinds, idPrefixes, idNumber } from './lib.ts';

const ir: any = loadIR('out/model.ir.json');
const KINDS = idKinds(ir), PREFIX = idPrefixes(ir);
// запись «агрегат_число» и число за ней
const note = (type: string, n: number) => `${PREFIX[type]}_${n}`;
const noteNumber = (type: string, id: string): number | undefined => {
  const m = new RegExp(`^${PREFIX[type]}_(\\d+)$`).exec(id);
  return m ? Number(m[1]) : idNumber(KINDS[type], id);   // число без префикса и UUID из сценария — тоже уже ключ
};
const WRITE = process.argv.includes('--write');
if (!Object.values(KINDS).some(k => k !== 'text')) {
  console.log('✖ переписывать нечего: id всех агрегатов — строки. Сначала включите profile.yaml: storage.keys: bigint (или @externalId в модели).');
  process.exit(1);
}

// ---------- вхождения ----------
type Local = { crType: string; factory: boolean; mainType: string; mainOld?: string };   // id созданного командой сценария
type Occ = { file: string; start: number; end: number; old: string; type?: string; local?: Local; where: string; quote: boolean };
const occs: Occ[] = [];
const texts = new Map<string, string>();
const lineOf = (file: string, off: number) => texts.get(file)!.slice(0, off).split('\n').length;

const agg = (t: string) => ir.aggregates[t];
const refOf = (f: any): string | undefined => (typeof f?.type === 'string' && f.type.startsWith('ref:') ? f.type.slice(4) : undefined);

type Ctx = { file: string; where: string; created?: Map<string, Local>; given?: Record<string, Set<string>> };

function scalar(n: any, c: Ctx, type?: string) {
  if (!isScalar(n) || n.value === null || n.value === undefined || !n.range) return;
  if (typeof n.value !== 'string' && typeof n.value !== 'number') return;
  if (!type && typeof n.value !== 'string') return;
  const old = String(n.value);
  occs.push({ file: c.file, start: n.range[0], end: n.range[1], old, type, where: c.where, quote: true,
    ...(c.created ? { local: undefined, _ctx: c } as any : {}) });
}
// значение поля по его типу в модели
function value(n: any, f: any, c: Ctx) {
  const r = refOf(f);
  if (r) return scalar(n, c, r);
  if (f?.type === 'list' && isSeq(n)) { for (const x of n.items) value(x, f.of, c); return; }
  if (f?.type === 'model' && isMap(n)) return fields(n, ir.types[f.model] ?? {}, c);
  untyped(n, c);
}
function untyped(n: any, c: Ctx) {
  if (isScalar(n)) { if (typeof n.value === 'string') scalar(n, c); return; }
  if (isSeq(n)) for (const x of n.items) untyped(x, c);
  if (isMap(n)) for (const p of n.items) untyped(p.value, c);
}
function fields(n: any, fs: Record<string, any>, c: Ctx, own?: string) {
  if (!isMap(n)) return;
  for (const p of n.items) {
    const k = String((p.key as any)?.value);
    if (own && k === 'id') scalar(p.value, c, own);
    else if (fs[k]) value(p.value, fs[k], c);
    else untyped(p.value, c);
  }
}
const each = (n: any, fn: (x: any) => void) => { if (isSeq(n)) n.items.forEach(fn); else if (n) fn(n); };
const typedPairs = (n: any) => (isMap(n) ? n.items.filter((p: any) => /^[A-Z]/.test(String(p.key?.value))) : []);
const get = (n: any, k: string) => (isMap(n) ? n.items.find((p: any) => String(p.key?.value) === k)?.value : undefined);

// тип параметра команды или представления: @ref, связь по параметру, запись параметра в поле-ссылку
function paramField(owner: string, op: any, p: string): any {
  const f = op.params?.[p];
  if (refOf(f) || (f?.type === 'list' && refOf(f.of))) return f;
  for (const r of Object.values<any>(op.relations ?? {})) if (r.param === p) return r.many ? { type: 'list', of: { type: `ref:${r.aggregate}` } } : { type: `ref:${r.aggregate}` };
  const sets: [string, Record<string, string>][] = [];
  for (const b of op.branches ?? []) {
    if (b.set) sets.push([owner, b.set]);
    if (b.creates?.set) sets.push([b.creates.aggregate, b.creates.set]);
  }
  if (op.creates?.set) sets.push([op.creates.aggregate, op.creates.set]);
  for (const [a, set] of sets) for (const [field, expr] of Object.entries(set)) {
    const fd = agg(a)?.fields[field], e = String(expr).replace(/\s+/g, '');
    if (e === `input.${p}` && (refOf(fd) || (fd?.type === 'list' && refOf(fd.of)))) return fd;
    if (e === `[input.${p}]` && fd?.type === 'list' && refOf(fd.of)) return fd.of;
  }
  return f;
}
const ownerOf = (kind: 'commands' | 'views', name: string) => Object.keys(ir.aggregates).find(a => agg(a)[kind]?.[name]);

function scenario(sc: any, file: string) {
  const sid = String(get(sc, 'id')?.value ?? '?');
  const c = (where: string, extra: Partial<Ctx> = {}): Ctx => ({ file, where: `${sid}: ${where}`, ...extra });
  // given
  const given: Record<string, Set<string>> = {}, firstId: Record<string, string> = {};
  for (const p of typedPairs(get(sc, 'given'))) {
    const t = String(p.key.value), a = agg(t);
    if (!a) continue;
    each(p.value, x => {
      fields(x, a.fields, c(`given ${t}`), t);
      const st = get(x, a.stateField)?.value, id = get(x, 'id')?.value ?? a.examples?.[st]?.id ?? a.examples?.base?.id;
      if (id !== undefined) { (given[t] ??= new Set()).add(String(id)); firstId[t] ??= String(id); }
    });
  }
  const when = get(sc, 'when'), query = get(sc, 'query'), read = get(sc, 'read'), then = get(sc, 'then');
  let thenCtx: Partial<Ctx> = { given };
  if (when) {
    const cp = typedPairs(when)[0], cn = String(cp?.key.value), owner = cp && ownerOf('commands', cn);
    if (owner) {
      const cmd = agg(owner).commands[cn];
      if (isMap(cp.value)) for (const p of cp.value.items) value(p.value, paramField(owner, cmd, String((p.key as any).value)), c(`when ${cn}`));
      const on = get(when, 'on');
      if (on) scalar(on, c('when.on'), owner);
      // созданные командой: id в then, которого нет в given, — предсказуемый
      const created = new Map<string, Local>();
      const mainOld = cmd.factory ? undefined : (on ? String(on.value) : firstId[owner]);
      // id, который модель по-прежнему вычисляет сама (id: CEL), предсказуемым не становится
      if (cmd.factory && !cmd.factory.id) created.set(owner, { crType: owner, factory: true, mainType: owner });
      for (const b of cmd.branches ?? [{ creates: cmd.creates }]) if (b.creates && !b.creates.id) created.set(b.creates.aggregate, { crType: b.creates.aggregate, factory: false, mainType: owner, mainOld });
      thenCtx = { given, created };
    }
    untyped(get(when, 'as'), c('when.as'));
  }
  if (query) {
    const vp = typedPairs(query)[0], vn = String(vp?.key.value), owner = vp && ownerOf('views', vn);
    if (owner) {
      const v = agg(owner).views[vn];
      if (isMap(vp.value)) for (const p of vp.value.items) value(p.value, paramField(owner, v, String((p.key as any).value)), c(`query ${vn}`));
      each(get(then, 'ids'), x => scalar(x, c('then.ids'), owner));
      untyped(get(then, 'items'), c('then.items'));
    }
    untyped(get(query, 'as'), c('query.as'));
  }
  if (read) {
    const rp = typedPairs(read)[0];
    if (rp && agg(String(rp.key.value))) scalar(rp.value, c('read'), String(rp.key.value));
    untyped(get(read, 'as'), c('read.as'));
  }
  if (isMap(then)) {
    for (const p of typedPairs(then)) {
      const t = String(p.key.value), a = agg(t);
      if (a) each(p.value, x => fields(x, a.fields, c(`then ${t}`, thenCtx), t));
    }
    for (const p of typedPairs(get(then, 'created'))) {
      const t = String(p.key.value), a = agg(t);
      if (a) fields(p.value, a.fields, c(`then.created ${t}`, thenCtx), t);
    }
    each(get(then, 'events'), e => {
      if (!isMap(e)) return;
      const ep = e.items[0], en = String((ep?.key as any)?.value);
      fields(ep?.value, ir.events?.[en]?.fields ?? ir.events?.[en] ?? {}, c(`then.events ${en}`, thenCtx));
    });
    for (const k of ['notified', 'withdrawn']) untyped(get(then, k), c(`then.${k}`, thenCtx));
  }
}

const files = existsSync('spec') ? readdirSync('spec').filter(f => f.endsWith('.scenarios.yaml')).sort().map(f => `spec/${f}`) : [];
// ---------- образцы модели: @sample(#{ … }) и @sampleFor(Статус, #{ … }) перед model Имя ----------
const tsp = existsSync('tsp') ? readdirSync('tsp').filter(f => f.endsWith('.tsp')).sort().map(f => `tsp/${f}`) : [];
for (const file of tsp) {
  const text = readFileSync(file, 'utf8');
  texts.set(file, text);
  for (const m of text.matchAll(/@sample(?:For)?\(/g)) {
    let i = m.index! + m[0].length, depth = 1, inStr = false;
    for (; i < text.length && depth; i++) {
      const ch = text[i];
      if (inStr) { if (ch === '\\') i++; else if (ch === '"') inStr = false; }
      else if (ch === '"') inStr = true; else if (ch === '(') depth++; else if (ch === ')') depth--;
    }
    const start = m.index! + m[0].length, end = i - 1;
    const model = /\bmodel\s+(\w+)/.exec(text.slice(end))?.[1], a = model && agg(model);
    if (!a) continue;
    const span = text.slice(start, end);
    // поле: "значение"  и  поле: #["a", "b"]
    for (const km of span.matchAll(/(\w+)\s*:\s*(?:"((?:[^"\\]|\\.)*)"|#\[([^\]]*)\])/g)) {
      const key = km[1], f = key === 'id' ? { type: `ref:${model}` } : a.fields[key];
      const one = refOf(f), many = f?.type === 'list' ? refOf(f.of) : undefined;
      const base = start + km.index!;
      if (km[2] !== undefined && one) {
        const s = base + km[0].lastIndexOf(`"${km[2]}"`);
        occs.push({ file, start: s, end: s + km[2].length + 2, old: km[2], type: one, where: `образец ${model}.${key}`, quote: true });
      } else if (km[2] !== undefined && a.fields[key]?.type === 'string') {
        // строка без вида: id может быть её частью (составной ключ) — разберётся общий проход
        const s = base + km[0].lastIndexOf(`"${km[2]}"`);
        occs.push({ file, start: s, end: s + km[2].length + 2, old: km[2], where: `образец ${model}.${key}`, quote: true });
      } else if (km[3] !== undefined && many) {
        const lb = base + km[0].indexOf('#[') + 2;
        for (const sm of km[3].matchAll(/"((?:[^"\\]|\\.)*)"/g))
          occs.push({ file, start: lb + sm.index!, end: lb + sm.index! + sm[0].length, old: sm[1], type: many, where: `образец ${model}.${key}`, quote: true });
      }
    }
  }
}
// ---------- сценарии ----------
for (const file of files) {
  const text = readFileSync(file, 'utf8');
  texts.set(file, text);
  const doc = parseDocument(text, { keepSourceTokens: false });
  const list = get(doc.contents, 'scenarios');
  if (isSeq(list)) for (const sc of list.items) scenario(sc, file);
}

// ---------- новые id ----------
// известные прежние id по видам агрегатов (из мест, где вид id задаёт модель)
const known = new Map<string, Set<string>>();   // прежний id -> виды агрегатов
for (const o of occs) if (o.type && KINDS[o.type] !== 'text') (known.get(o.old) ?? known.set(o.old, new Set()).get(o.old)!).add(o.type);
// прежний предсказуемый id созданного («<id>-r», «<агрегат>-new») мог нигде не стоять как id — он тоже известен
for (const o of occs) for (const [t, l] of ((o as any)._ctx as Ctx | undefined)?.created ?? []) if (KINDS[t] !== 'text') {
  const was = l.factory ? `${t.toLowerCase()}-new` : l.mainOld !== undefined ? `${l.mainOld}-r` : undefined;
  if (was) (known.get(was) ?? known.set(was, new Set()).get(was)!).add(t);
}
const isLocal = (o: Occ, type: string): Local | undefined => {
  const c: Ctx | undefined = (o as any)._ctx;
  const l = c?.created?.get(type);
  return l && !c!.given?.[type]?.has(o.old) ? l : undefined;
};
// строка без вида: равна известному id ровно одного вида — это он
const ambiguous: Occ[] = [];
for (const o of occs) if (!o.type) {
  const ts = known.get(o.old);
  // (голое число — не признак id: «по значению» его не трогаем)
  if (ts?.size === 1 && !/^\d+$/.test(o.old)) { o.type = [...ts][0]; (o as any).byValue = true; }
  else if (ts && ts.size > 1 && ![...ts].every(t => noteNumber(t, o.old) !== undefined)) ambiguous.push(o);   // уже в новом виде — не вопрос
}
const mapped = new Map<string, string>();   // «Вид|прежний id» -> новая запись
const taken: Record<string, Set<number>> = {}, counter: Record<string, number> = {};
const typedOccs = occs.filter(o => o.type && KINDS[o.type] !== 'text');
// id, за которым уже стоит число (kno_case_5, "5", UUID из сценария), число сохраняет
for (const o of typedOccs) if (!isLocal(o, o.type!)) {
  const n = noteNumber(o.type!, o.old);
  if (n !== undefined) { mapped.set(`${o.type}|${o.old}`, note(o.type!, n)); (taken[o.type!] ??= new Set()).add(n); }
}
const newId = (type: string, old: string) => {
  const k = `${type}|${old}`;
  if (!mapped.has(k)) {
    let n: number;
    do n = counter[type] = (counter[type] ?? 0) + 1; while (taken[type]?.has(n));
    (taken[type] ??= new Set()).add(n);
    mapped.set(k, note(type, n));
  }
  return mapped.get(k)!;
};
for (const o of typedOccs) if (!isLocal(o, o.type!)) newId(o.type!, o.old);

// созданный командой: следующий по порядку после id этого вида в given сценария
const localId = (o: Occ, l: Local): string => {
  const given = [...(((o as any)._ctx as Ctx).given?.[l.crType] ?? [])].map(old => noteNumber(l.crType, newId(l.crType, old)) ?? 0);
  return note(l.crType, Math.max(0, ...given) + 1);
};
// ---------- правки ----------
type Edit = { start: number; end: number; text: string };
const edits = new Map<string, Edit[]>();
const byValue = new Map<string, number>();
let changed = 0;
for (const o of typedOccs) {
  const l = isLocal(o, o.type!);
  const id = l ? localId(o, l) : newId(o.type!, o.old);
  // в YAML запись — без кавычек, в образце модели — строка
  const src = texts.get(o.file)!.slice(o.start, o.end), text = o.file.endsWith('.tsp') ? JSON.stringify(id) : id;
  if (src === text || src === JSON.stringify(id)) continue;
  (edits.get(o.file) ?? edits.set(o.file, []).get(o.file)!).push({ start: o.start, end: o.end, text });
  changed++;
  if ((o as any).byValue) byValue.set(`${o.type} ${o.old} → ${id}`, (byValue.get(`${o.type} ${o.old} → ${id}`) ?? 0) + 1);
}
// id внутри текста (ключ, ссылка, сообщение — то, что модель собирает из id): заменяется, если это id одного вида; всё — на проверку
const olds = [...known.keys()].filter(x => x.length >= 3 && [...known.get(x)!].some(t => noteNumber(t, x) === undefined));
const inside: string[] = [], insideDone: string[] = [];
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const re = olds.length ? new RegExp(`(?<![\\w-])(?:${olds.sort((a, b) => b.length - a.length).map(esc).join('|')})(?![\\w-])`, 'g') : undefined;
if (re) for (const o of occs) if (!o.type && !known.has(o.old) && o.old.search(re) >= 0) {
  let unsure = false;
  const text = o.old.replace(re, m => {
    const ts = known.get(m)!;
    if (ts.size !== 1) { unsure = true; return m; }
    const type = [...ts][0], l = isLocal({ ...o, old: m } as Occ, type);
    return l ? localId({ ...o, old: m } as Occ, l) : newId(type, m);
  });
  const at = `${o.file}:${lineOf(o.file, o.start)}  ${o.where}: ${JSON.stringify(o.old)}`;
  if (unsure || text === o.old) { inside.push(at); continue; }
  (edits.get(o.file) ?? edits.set(o.file, []).get(o.file)!).push({ start: o.start, end: o.end, text: JSON.stringify(text) });
  changed++;
  insideDone.push(`${at} → ${JSON.stringify(text)}`);
}

// ---------- отчёт и запись ----------
for (const [file, es] of [...edits].sort()) {
  console.log(`${file}: замен ${es.length}`);
  if (WRITE) {
    let t = texts.get(file)!;
    for (const e of es.sort((a, b) => b.start - a.start)) t = t.slice(0, e.start) + e.text + t.slice(e.end);
    writeFileSync(file, t);
  }
}
const perType: Record<string, number> = {};
for (const k of mapped.keys()) { const t = k.split('|')[0]; perType[t] = (perType[t] ?? 0) + 1; }
console.log(`\nВсего замен: ${changed}; id по видам: ${Object.entries(perType).map(([t, n]) => `${t} — ${n}`).join(', ') || 'нет'}`);
if (byValue.size) {
  console.log(`\nЗаменено по значению (вида у строки в модели нет, но она равна id) — проверьте (${byValue.size}):`);
  [...byValue].slice(0, 40).forEach(([k, n]) => console.log(`  ! ${k}  ×${n}`));
  if (byValue.size > 40) console.log(`  … и ещё ${byValue.size - 40}`);
}
if (ambiguous.length) {
  console.log(`\nНе заменено: строка равна id агрегатов разных видов (${ambiguous.length}):`);
  ambiguous.slice(0, 40).forEach(o => console.log(`  ? ${o.file}:${lineOf(o.file, o.start)}  ${o.where}: ${JSON.stringify(o.old)}`));
}
if (insideDone.length) {
  console.log(`\nЗаменено внутри текста (ссылка, ключ, сообщение) — проверьте (${insideDone.length}):`);
  insideDone.slice(0, 60).forEach(x => console.log(`  ! ${x}`));
  if (insideDone.length > 60) console.log(`  … и ещё ${insideDone.length - 60}`);
}
if (inside.length) {
  console.log(`\nНе заменено: прежний id — часть текста, вид агрегата неясен (${inside.length}) — поправьте руками:`);
  inside.slice(0, 60).forEach(x => console.log(`  ? ${x}`));
  if (inside.length > 60) console.log(`  … и ещё ${inside.length - 60}`);
}
console.log(WRITE ? `\nЗаписано. Дальше: specscript check — остальное (id в выражениях модели, id созданных вложенными командами) он покажет.`
  : `\nЭто отчёт, файлы не изменены. Записать: specscript rewrite-ids --write`);
