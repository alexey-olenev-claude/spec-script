// IR + сценарии -> Go.
//   go/domain/                Service, хранилище в памяти, псевдонимы (domain.KnoCase, domain.Err…)
//   go/domain/core/           типы, ошибки, порты, проверки, Base — общая часть Service
//   go/domain/<агрегат>/      команды, представления, чтение агрегата; go/domain/dict/ — справочники
//   (код собирается одним пакетом domain, по папкам раскладывает go-split.ts)
//   go/tests/zz_*_test.go     — тесты из сценариев
// Запуск: node src/emit-go.ts   (после npm run ir)

import { MOD, ir, DRY, HEADER, RT, ALLOWED, ROUTES, NOTIFY, JOURNAL, NUMBERS, USES_NOW, USES_TIME, NOW_SCOPE, usesNow, RET, LOAD, guarded, loadersGo, lower, plural, q, bq, enumConst, cg, needsHook, boolExpr, goType, structFields, files, aggs, backFields } from './go-ctx.ts';
import { branchesOf, createsOf, eachesOf, intRange, idKinds, type Dict } from './lib.ts';
import { pascal, goName, calScope, usesCalendar, relsOf, relOrMany, relScope, readScope, mentions, allOf, type Scope, ruleCall } from './cel-go.ts';
import { eventSource, branchEmissions } from './events.ts';
import { RUNTIME, goPath, projectOf, buildRel, loadProfile, extraReserved } from './rel.ts';
import { allowedPlan, SYSTEM } from './http.ts';
import { writeTemplates } from './templates.ts';
import { sqlFilter } from './sql-filter.ts';
import { splitDomain } from './go-split.ts';
import { writeFileSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { emitNotify } from './emit-go-notify.ts';
import { emitMemstore } from './emit-go-memstore.ts';
import { emitTests } from './emit-go-tests.ts';

// ключи настраиваемых полей, занятые полями модели (Postgres: storage.tables.<А>.extra)
const PG_REL = loadProfile().storage?.kind === 'postgres' ? buildRel(ir, loadProfile()) : undefined;
const ID_KINDS = idKinds(ir, loadProfile());   // числовые id сравниваются как числа (порядок представлений)
const EXTRA_RES = PG_REL ? extraReserved(PG_REL) : {};
// значения условий представления для SQL (Postgres): выражения без self — их считает Service, по порядку $1, $2, … (src/sql-filter.ts)
const viewSql = (A: string, v: any) => {
  const t = PG_REL?.tables.find(x => x.role === 'root' && x.aggregate === A);
  return t ? sqlFilter(v.filter, A, ir, t, v, false, { rel: PG_REL!, pk: () => 'id', key: (_t, _c, e) => e }) : undefined;
};
const viewSqlArgs = (A: string, v: any) => viewSql(A, v)?.args ?? [];

// параметр внешнего правила: агрегат — указателем (self и связанные в Go — указатели), остальное — по типу поля
export const ruleParamGo = (pd: any) => (pd.type === 'model' && ir.aggregates[pd.model] ? `*${goType(pd)}` : goType(pd));

// ---------- zz_types.go ----------
{
  let s = `package domain\n\n`;
  // все значения enum ролей, если он — тип поля или параметра; иначе — роли из @by
  const roles: string[] = ir.enums[ir.roleEnum] ?? ir.roles ?? ir.actors;   // все значения enum ролей
  s += `// Role — роль участника (@by в модели${ir.enums[ir.roleEnum] ? `; enum ${ir.roleEnum}` : ''}).\n` +
    `type Role string\n\n` +
    `const (\n` +
    `${roles.map((a: string) => `\tRole${a} Role = ${q(a)}`).join('\n')}\n` +
    `)\n\n`;
  s += `// Actor — кто выполняет команду: роль и идентификатор (actor.id в CEL).\ntype Actor struct {\n\tRole Role\n\tID   string\n}\n\n`;
  s += `// Участники без идентификатора — когда правила модели не смотрят, кто именно выполняет.\nvar (\n${ir.actors.map((a: string) => `\tActor${a} = Actor{Role: Role${a}}`).join('\n')}\n)\n\n`;
  for (const [name, values] of Object.entries<string[]>(ir.enums).filter(([n]) => n !== ir.roleEnum))
    s += `type ${name} string\n\nconst (\n${values.map(v => `\t${enumConst(name, v)} ${name} = ${q(v)}`).join('\n')}\n)\n\n`;
  for (const [name, fields] of Object.entries<any>(ir.types))
    s += `type ${name} struct {\n${structFields(fields)}\n}\n\n`;
  for (const [name, a] of aggs) {
    if (a.fields.version) throw new Error(`${name}.version: имя занято версией агрегата`);
    s += `// ${name} — агрегат. Version — номер изменения (хранилище проверяет его при записи; ETag в HTTP).\n` +
      `type ${name} struct {\n` +
      `${structFields(a.fields)}\n` +
      `\tVersion int64 \`json:"version"\`\n` +
      `}\n\n`;
  }
  files['domain/zz_types.go'] = s;
}

// ---------- zz_events.go ----------
// Subscribers — обработчики событий внутри процесса: поле на каждое событие, данные уже разобраны в его тип.
{
  const evs = Object.keys(ir.events);
  let s = `package domain\n\n` + Object.entries<any>(ir.events)
    .map(([n, f]) => `// ${n} — данные события (поле Data у Event).\ntype ${n} struct {\n${structFields(f)}\n}\n`).join('\n');
  if (evs.length) {
    s += `\n// Subscribers — обработчики событий внутри процесса (без брокера): поле на каждое событие модели.\n` +
      `// Publish — ${RT}.Publisher для Relay (outbox): доставка «хотя бы один раз», обработчик идемпотентен,\n` +
      `// ошибку возвращает, только если повтор может помочь (подробнее — ${RT}.Deliver).\n` +
      `type Subscribers struct {\n${evs.map(e => `\t${e} []func(context.Context, ${e}) error`).join('\n')}\n` +
      `\t// Bad — данные события не разобрать (повтор не поможет): событие пропускается. По умолчанию — молча.\n\tBad func(e ${RT}.Envelope, err error)\n}\n\n`;
    s += `// Publish вызывает обработчики по порядку событий. События без обработчиков пропускаются.\n` +
      `func (s *Subscribers) Publish(ctx context.Context, events []${RT}.Envelope) error {\n\tfor _, e := range events {\n\t\tvar err error\n\t\tswitch e.Type {\n` +
      evs.map(e => `\t\tcase ${q(e)}:\n\t\t\terr = ${RT}.Deliver(ctx, e, s.${e}, s.Bad)\n`).join('') +
      `\t\t}\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n\t}\n\treturn nil\n}\n`;
  }
  files['domain/zz_events.go'] = s;
}

// Значение поля события: правило из events.ts. v — агрегат, о котором событие (x или созданный n).
function eventValue(event: string, about: string, cmd: any, v: string, field: string): string {
  const src = eventSource(ir, about, cmd, field)!;
  const want = ir.events[event][field], a = ir.aggregates[about];
  if (src.kind === 'id') return `${v}.ID`;
  if (src.kind === 'derived') return `${v}.${pascal(src.name)}()`;
  const from = src.kind === 'field' ? a.fields[src.name] : cmd.params[src.name];
  const code = `${src.kind === 'field' ? v : 'in'}.${pascal(src.name)}`;
  if (from.optional && !want.optional) return `${RT}.Deref(${code})`;
  if (!from.optional && want.optional) return `${RT}.Ptr(${code})`;
  return code;
}
const eventLit = (event: string, about: string, cmd: any, v: string) =>
  `${RT}.Event{Name: ${q(event)}, Aggregate: ${q(about)}, ID: ${v}.ID, Data: ${event}{` +
  Object.keys(ir.events[event]).map(f => `${pascal(f)}: ${eventValue(event, about, cmd, v, f)}`).join(', ') + `}}`;

// ---------- zz_errors.go ----------
files['domain/zz_errors.go'] = `package domain\n\nvar (\n` +
  ir.errors.map((e: string) => `\tErr${e} = &${RT}.DomainError{Code: ${q(e)}}`).join('\n') + `\n)\n`;

// ---------- zz_ports.go ----------
{
  let s = `package domain\n\n`;
  for (const [name, a] of aggs) {
    s += `type ${name}Repo interface {\n` +
      `\t// Get — для команды, которая агрегат меняет: строка блокируется до конца транзакции (Postgres: FOR UPDATE)\n` +
      `\tGet(ctx context.Context, id string) (*${name}, error)\n` +
      `\t// Peek — как Get, но без блокировки: чтение (API, представления, правила по связанным агрегатам)\n` +
      `\tPeek(ctx context.Context, id string) (*${name}, error)\n` +
      `\t// PeekMany — несколько по id без блокировки (связанные для представлений); каких нет — пропущены.\n` +
      `\tPeekMany(ctx context.Context, ids []string) ([]*${name}, error)\n` +
      `\tSave(ctx context.Context, x *${name}) error\n` +
      `\tCreate(ctx context.Context, x *${name}) error\n`;
    for (const f of backFields(name))
      s += `\t// By${pascal(f)} — агрегаты, у которых ${f} ${a.fields[f].type === 'list' ? 'содержит' : '='} id (@hasMany; только чтение).\n` +
        `\tBy${pascal(f)}(ctx context.Context, id string) ([]${name}, error)\n`;
    for (const vn of Object.keys(a.views ?? {}))
      s += `\t// ${vn} — кандидаты для представления ${vn}: все, что подходят под @filter (можно больше); точный фильтр и порядок — в Service.\n` +
        `\t// Второй результат — могут быть ещё (прочитано q.Limit): Service читает дальше с последней прочитанной.\n` +
        `\t${vn}(ctx context.Context, q ${vn}Query) ([]*${name}, bool, error)\n` +
        (a.views[vn].summary ? `\t// ${vn}Summary — строки сводки, если её целиком считает хранилище (второй результат — true); иначе считает Service.\n\t${vn}Summary(ctx context.Context, q ${vn}Query) ([]${a.views[vn].summary.model}, bool, error)\n` : '') +
        (a.views[vn].count ? `\t// ${vn}Count — сколько подходит, если условие целиком считает хранилище (второй результат — true); иначе считает Service.\n\t${vn}Count(ctx context.Context, q ${vn}Query) (int, bool, error)\n` : '');
    s += `}\n\n`;
  }
  s += `// Outbox — события пишутся в той же транзакции, что и изменения; доставкой занимается отдельный процесс.\n` +
    `type Outbox interface {\n` +
    `\tAdd(ctx context.Context, events []${RT}.Event) error\n` +
    `}\n\n`;
  if (NOTIFY) s += `// Notifications — уведомления участникам (@notify): пишутся в той же транзакции, что и изменения.\ntype Notifications interface {\n` +
    `\tAdd(ctx context.Context, notes []${RT}.Notification) error\n` +
    `\t// Withdraw помечает снятыми неснятые уведомления с этими ключами (@unnotify) и двигает их курсор.\n\tWithdraw(ctx context.Context, keys []string) error\n` +
    `\t// After — уведомления получателя с курсором больше after, по возрастанию курсора, не больше limit.\n` +
      `\tAfter(ctx context.Context, to string, after int64, limit int) ([]${RT}.Notification, error)\n` +
      `}\n\n`;
  if (JOURNAL) s += `// Journal — журнал действий (profile: journal): запись — в транзакции команды; записи не меняются и не удаляются.\ntype Journal interface {\n` +
    `\tAdd(ctx context.Context, e ${RT}.JournalEntry) error\n` +
      `\t// After — записи с номером больше after, по порядку, не больше limit.\n` +
      `\tAfter(ctx context.Context, after int64, limit int) ([]${RT}.JournalEntry, error)\n` +
      `\t// Done — успешная команда, выполненная по этому ключу запроса (specrt.WithRequestKey); нет или ключ пуст — nil.\n` +
      `\tDone(ctx context.Context, requestKey string) (*${RT}.JournalEntry, error)\n` +
      `}\n\n`;
  if (NUMBERS.length) s += `// Numbers — номера из последовательностей (@number): очередной номер поля — в транзакции команды.\ntype Numbers interface {\n` +
    `\t// Next — номер по шаблону для поля key ("Агрегат.поле").\n\tNext(ctx context.Context, key, template string) (string, error)\n}\n\n`;
  s += `// Store — доступ к агрегатам внутри одной транзакции.\n` +
    `type Store interface {\n` +
    `${aggs.map(([n]) => `\t${plural(n)}() ${n}Repo`).join('\n')}\n` +
    `\tOutbox() Outbox\n` +
    `${NOTIFY ? '\tNotifications() Notifications\n' : ''}${JOURNAL ? '\tJournal() Journal\n' : ''}${NUMBERS.length ? '\tNumbers() Numbers\n' : ''}}\n\n`;
  s += `// UnitOfWork выполняет fn в одной транзакции: ошибка откатывает всё.\ntype UnitOfWork interface {\n\tDo(ctx context.Context, fn func(Store) error) error\n}\n\n`;

  // эффекты — то, что пишет агент: команды с параметрами меняют данные, а как именно — модель не знает
  const fxAggs: string[] = [];
  for (const [name, a] of aggs) {
    const hooks = Object.entries<any>(a.commands).filter(([, c]) => needsHook(c));
    if (!hooks.length) continue;
    fxAggs.push(name);
    s += `// ${name}Effects — изменения данных, которые модель не описывает. Реализуется в impl/.\ntype ${name}Effects interface {\n`;
    for (const [cn, c] of hooks) {
      // созданный — из любой ветки; вид у команды с портом один (проверяет ir)
      const created = branchesOf(c).flatMap(createsOf)[0];
      s += `\t${cn}(x *${name}${created ? `, created *${created.aggregate}` : ''}, in ${cn}Input) error\n`;
    }
    s += `}\n\n`;
  }
  const RULES = Object.entries<any>((ir as any).rules ?? {});
  if (RULES.length) s += `// Rules — внешние правила модели (@externalRule): реализует impl/. Результат: выполнено ли и, если нет, почему\n` +
    `// (пояснение уходит в ответ с ошибкой). error — сбой самой проверки (нет связи и т. п.), а не отказ.\n` +
    `type Rules interface {\n` +
    RULES.map(([rn, r]) => `\t${pascal(rn)}(ctx context.Context${Object.entries<any>(r.params).map(([pn, pd]) => `, ${goName(pn)} ${ruleParamGo(pd)}`).join('')}) (ok bool, why string, err error)`).join('\n') + `\n` +
      `}\n\n`;
  s += `type Effects struct {\n${fxAggs.map(n => `\t${n} ${n}Effects`).join('\n')}${RULES.length ? '\n\tRules Rules // внешние правила (@externalRule)' : ''}\n}\n\n`;
  if (RULES.length) s += `// SetRules — внешние правила (тесты из сценариев: заглушка given.rules).\nfunc (s *Service) SetRules(r Rules) { s.fx.Rules = r }\n\n`;
  s += `type Service struct {\n\tuow UnitOfWork\n\tids ${RT}.IDs\n\tfx  Effects\n\tclock func() time.Time // часы сервиса: время команды и запроса (now); nil — системные\n}\n\n`;
  if (USES_TIME) s += `// TimeZone — пояс проекта (profile.yaml: project.timezone): date(момент), endOfDay(дата).\nconst TimeZone = ${q(projectOf().timezone)}\n\n`;
  s += `// SetClock — часы сервиса (тесты из сценариев: when.at; демо-стенд).\nfunc (s *Service) SetClock(f func() time.Time) { s.clock = f }\n\n` +
    `// Now — время сервиса: те же часы, что у now в модели. Для impl/ (отметки времени в эффектах).\n` +
    `func (s *Service) Now() time.Time {\n` +
    `\tif s.clock != nil {\n` +
    `\t\treturn s.clock()\n` +
    `\t}\n` +
    `\treturn time.Now()\n` +
    `}\n\n`;
  if (USES_NOW) s += `// now — время команды: момент строкой домена (UTC, до секунды).\nfunc (s *Service) now() string { return ${RT}.Moment(s.Now()) }\n\n`;
  // поля модели ключами в jsonb (storage.tables.<А>.extra): их ключи заняты — настраиваемое поле так называть нельзя
  if (loadProfile().storage?.kind === 'postgres') for (const t of buildRel(ir, loadProfile()).tables) if (t.jsonKeys)
    s += `// ${t.aggregate}ExtraKeys — ключи ${t.jsonKeys.column}, занятые полями модели (storage.tables.${t.aggregate}.extra): так настраиваемое поле называть нельзя.\n` +
      `var ${t.aggregate}ExtraKeys = []string{${t.jsonKeys.keys.map(k => q(k.name)).join(', ')}}\n\n`;
  s += `func NewService(uow UnitOfWork, ids ${RT}.IDs, fx Effects) *Service {\n\treturn &Service{uow: uow, ids: ids, fx: fx}\n}\n`;
  for (const [n] of aggs)
    s += `\n` +
      `// Get${n} читает агрегат (для API).\n` +
      `func (s *Service) Get${n}(ctx context.Context, id string) (*${n}, error) {\n` +
      `\tvar x *${n}\n` +
      `\terr := s.uow.Do(ctx, func(st Store) error {\n` +
      `\t\tvar err error\n` +
      `\t\tx, err = st.${plural(n)}().Peek(ctx, id)\n` +
      `\t\treturn err\n` +
      `\t})\n` +
      `\treturn x, err\n` +
      `}\n`;
  files['domain/zz_ports.go'] = s;
}

const NOTIFY_CALL = NOTIFY ? `\t\tif err := s.notify(ctx, st, out.Events); err != nil {\n\t\t\treturn err\n\t\t}\n` : '';

// ---------- zz_journal.go: журнал действий (profile: journal) ----------
if (JOURNAL) files['domain/zz_journal.go'] = `package domain\n\n` +
  `// refused — отказ по правилу: запись журнала отдельной транзакцией (команда откатилась). Сбой записи ответа не меняет.\n` +
  `func (s *Service) refused(ctx context.Context, actor Actor, command, aggregate, id string, err error) {\n` +
    `\te := ${RT}.Refusal(actor.ID, string(actor.Role), command, aggregate, id, err)\n` +
    `\tif e == nil {\n` +
    `\t\treturn\n` +
    `\t}\n` +
  `\t_ = s.uow.Do(ctx, func(st Store) error { return st.Journal().Add(ctx, *e) })\n}\n\n` +
  `// JournalAfter — записи журнала с номером больше after, по порядку (экран аудитора — в impl/: кто может читать журнал, решает проект).\n` +
  `func (s *Service) JournalAfter(ctx context.Context, after int64, limit int) ([]${RT}.JournalEntry, error) {\n\tvar res []${RT}.JournalEntry\n` +
  `\terr := s.uow.Do(ctx, func(st Store) (err error) {\n\t\tres, err = st.Journal().After(ctx, after, limit)\n\t\treturn err\n\t})\n\treturn res, err\n}\n`;

// ---------- zz_notify.go: уведомления по событиям команды (emit-go-notify.ts) ----------
if (NOTIFY) emitNotify();

// @number: поля нового агрегата v — очередными номерами из последовательностей
// id связанного: у связи по значению enum (строка системного справочника) — string(значение)
const idArg = (r: any, e: string) => (r.enum ? `string(${e})` : e);
const numbersGo = (agg: string, v: string, t: string) => NUMBERS.filter(([a]) => a === agg).map(([a, f, tplN]) =>
  `${t}num${pascal(f)}, err := st.Numbers().Next(ctx, ${q(`${a}.${f}`)}, ${q(tplN)}) // @number\n` +
    `${t}if err != nil {\n` +
    `${t}\treturn nil, err\n` +
    `${t}}\n` +
    `${t}${v}.${pascal(f)} = num${pascal(f)}\n`).join('');

// @trim, @lowerAscii у параметров команды и представления: дальше (проверки, запрос, фильтр) in.<параметр> — нормализованный
const normalizeParams = (params: Dict, t: string) => Object.entries<any>(params).filter(([, pd]) => pd.normalize).map(([pn, pd]) => {
  const fn = (v: string) => pd.normalize.reduce((x: string, f: string) => (f === 'trim' ? `strings.TrimSpace(${x})` : `${RT}.LowerASCII(${x})`), v);
  const P = pascal(pn);
  return pd.optional ? `${t}if in.${P} != nil {\n${t}\tv := ${fn(`*in.${P}`)}\n${t}\tin.${P} = &v\n${t}}\n` : `${t}in.${P} = ${fn(`in.${P}`)}\n`;
}).join('');

// календарь года из хранилища — без блокировки строки (Peek): команды с рабочими днями не ждут друг друга
const calendarDecl = (t: string) => `${t}wcal := ${RT}.NewWorkCalendar(func(y int) (*${RT}.CalendarYear, error) {\n` +
  `${t}\tc, err := st.${plural(ir.workCalendar)}().Peek(ctx, ${RT}.CalendarID(y))\n${t}\tif err != nil {\n${t}\t\treturn nil, err\n${t}\t}\n` +
  `${t}\treturn &${RT}.CalendarYear{Holidays: c.Holidays, Workdays: c.Workdays}, nil\n${t}})\n`;

// ---------- zz_<aggregate>.go ----------
for (const [name, a] of aggs) {
  const status = a.stateField;
  const S = pascal(status);
  const enumName = a.fields[status].enum;
  const repo = (agg: string) => `st.${plural(agg)}()`;
  let s = `package domain\n\n`;
  const selfScope: Scope = { self: { go: 'x', type: { k: 'model', name } } };

  // вычисляемые поля — методы
  for (const [d, e] of Object.entries<string>(a.derived ?? {})) {
    const t = cg.translate(e, selfScope);
    s += `// ${pascal(d)} = ${e}\nfunc (x *${name}) ${pascal(d)}() ${cg.goOf(t.type)} {\n\treturn ${t.code}\n}\n\n`;
  }

  // инварианты
  s += `func check${name}(x *${name}) error {\n`;
  // целые int32, int16 — в диапазоне колонки (вычисленное значение вне его — нарушение модели)
  for (const [f, fd] of Object.entries<any>(a.fields)) {
    const r = fd.type === 'int' ? intRange(fd.bits) : undefined;
    if (!r) continue;
    const v = fd.optional ? `*x.${pascal(f)}` : `x.${pascal(f)}`;
    s += `\tif ${fd.optional ? `x.${pascal(f)} != nil && ` : ''}(${v} < ${r[0]} || ${v} > ${r[1]}) {\n\t\treturn &${RT}.InvariantError{Aggregate: ${q(name)}, ID: ${q(`range-${f}`)}}\n\t}\n`;
  }
  // список целых int32, int16 — каждый элемент в диапазоне (колонка-массив integer[], smallint[])
  for (const [f, fd] of Object.entries<any>(a.fields)) {
    const r = fd.type === 'list' && fd.of?.type === 'int' ? intRange(fd.of.bits) : undefined;
    if (r) s += `\tfor _, v := range x.${pascal(f)} {\n\t\tif v < ${r[0]} || v > ${r[1]} {\n\t\t\treturn &${RT}.InvariantError{Aggregate: ${q(name)}, ID: ${q(`range-${f}`)}}\n\t\t}\n\t}\n`;
  }
  // значение enum-поля — из списка (нулевое значение Go "" сюда не проходит)
  for (const [f, fd] of Object.entries<any>(a.fields)) {
    if (fd.type !== 'enum') continue;
    const v = fd.optional ? `*x.${pascal(f)}` : `x.${pascal(f)}`;
    const cond = `${RT}.OneOf(${v}, ${fd.values.map((m: string) => enumConst(fd.enum, m)).join(', ')})`;
    s += `\tif !(${fd.optional ? `x.${pascal(f)} == nil || ` : ''}${cond}) {\n\t\treturn &${RT}.InvariantError{Aggregate: ${q(name)}, ID: ${q(`enum-${f}`)}}\n\t}\n`;
  }
  for (const inv of a.invariants)
    s += `\t// ${inv.expr}\n\tif !(${boolExpr(inv.expr, selfScope)}) {\n\t\treturn &${RT}.InvariantError{Aggregate: ${q(name)}, ID: ${q(inv.id)}}\n\t}\n`;
  s += `\treturn nil\n}\n\n`;

  // образцы
  const ex = a.examples ?? {};
  s += `// Sample${name} — образец агрегата в нужном статусе (база + отличия для статуса).\nfunc Sample${name}(status ${enumName}) *${name} {\n\tx := &${name}{}\n`;
  for (const [f, fd] of Object.entries<any>(a.fields)) if (fd.type === 'json' && !fd.optional) s += `\tx.${pascal(f)} = map[string]any{}\n`;   // набор значений — пустой, не null
  if (ex.base) s += `\tmustJSON(x, ${bq(JSON.stringify(ex.base))})\n`;
  s += `\tswitch status {\n`;
  for (const [st, v] of Object.entries(ex)) if (st !== 'base') s += `\tcase ${enumConst(enumName, st)}:\n\t\tmustJSON(x, ${bq(JSON.stringify(v))})\n`;
  s += `\t}\n\tx.${S} = status\n\treturn x\n}\n\n`;

  // команды
  for (const [cn, c] of Object.entries<any>(a.commands)) {
    const params = Object.entries<any>(c.params);
    s += `type ${cn}Input struct {\n${structFields(c.params)}\n}\n\n`;

    // публичный метод: транзакция; события — в outbox той же транзакции
    const doc = c.keepStatus ? 'статус не меняется' : branchesOf(c).map((b: any) => b.to).join(' | ');
    const F = !!c.factory;
    s += `// ${cn}: ${F ? 'создаёт ' + name : c.from.join(', ')} → ${doc}.${c.internal ? ' Внутренняя команда.' : ''}${c.timer ? ' Запускается таймером.' : ''}${F ? ' Созданный — первый в Outcome.Created.' : ''}\n`;
    // журнал действий: запись — в транзакции команды (было → стало по её агрегату); отказ — отдельной записью после отката
    const jAdd = (before: string) => JOURNAL ? `\t\tif err := st.Journal().Add(ctx, ${RT}.Journaled(actor.ID, string(actor.Role), ${q(cn)}, ${q(name)}, x.ID, ${RT}.Changes(${before}, x), out)); err != nil {\n` +
      `\t\t\treturn err\n` +
      `\t\t}\n` : '';
    // повтор запроса: этот ключ уже выполнила эта команда — её итог без повторного выполнения; ключ другой команды — Conflict
    const replay = (idCheck: string) => JOURNAL ? `\t\tif done, err := st.Journal().Done(ctx, ${RT}.RequestKey(ctx)); err != nil {\n\t\t\treturn err\n` +
      `\t\t} else if done != nil {\n` +
      `\t\t\tif done.Command != ${q(cn)} || done.Aggregate != ${q(name)}${idCheck} {\n` +
      `\t\t\t\treturn ${RT}.ErrConflict.With("ключ запроса уже использован: " + done.Command + " " + done.AggregateID)\n\t\t\t}\n` +
      `\t\t\tres = ${RT}.Replayed(*done)\n\t\t\treturn nil\n\t\t}\n` : '';
    const jRefused = (id: string) => JOURNAL ? `\tif err != nil {\n\t\ts.refused(ctx, actor, ${q(cn)}, ${q(name)}, ${id}, err)\n\t}\n` : '';
    if (F) s += `func (s *Service) ${cn}(ctx context.Context, actor Actor, in ${cn}Input) (${RT}.Outcome, error) {\n` +
      `\tvar res ${RT}.Outcome\n\terr := s.uow.Do(ctx, func(st Store) error {\n` + replay('') +
      `\t\tout, err := s.${goName(lower(cn))}(ctx, st, actor, in)\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n` +
      (JOURNAL ? `\t\tx, err := ${repo(name)}.Peek(ctx, out.Created[0].ID)\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n` + jAdd('nil') : '') +
      `\t\tres = *out\n${NOTIFY_CALL}\t\treturn st.Outbox().Add(ctx, out.Events)\n\t})\n${jRefused('""')}\treturn res, err\n}\n\n`;
    else s += `func (s *Service) ${cn}(ctx context.Context, actor Actor, id string, in ${cn}Input, opts ...${RT}.CallOpt) (${RT}.Outcome, error) {\n` +
      `\tvar res ${RT}.Outcome\n` +
      `\terr := s.uow.Do(ctx, func(st Store) error {\n` + replay(' || done.AggregateID != id') +
      `\t\tx, err := ${repo(name)}.Get(ctx, id)\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n` +
      `\t\tif err := ${RT}.CheckVersion(x.Version, opts); err != nil {\n\t\t\treturn err\n\t\t}\n` +
      (JOURNAL ? `\t\tbefore := ${RT}.Snapshot(x)\n` : '') +
      `\t\tout, err := s.${goName(lower(cn))}(ctx, st, actor, x, in)\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n` + jAdd('before') +
      `\t\tres = *out\n${NOTIFY_CALL}\t\treturn st.Outbox().Add(ctx, out.Events)\n\t})\n${jRefused('id')}\treturn res, err\n}\n\n`;

    // внутренний метод: вся логика команды
    // производственный календарь (addWorkDays, workDaysBetween): год читается в транзакции команды; года нет — ErrNoWorkCalendar
    const calUse = usesCalendar(JSON.stringify(c));
    cg.takeNeeds();
    const cmdStart = s.length;
    s += `func (s *Service) ${goName(lower(cn))}(ctx context.Context, st Store, actor Actor, ${F ? '' : `x *${name}, `}in ${cn}Input) (${RET}) {\n${LOAD}`;
    if (usesNow(c)) s += `\tnow := s.now() // время команды\n`;
    s += `\tif !${RT}.OneOf(actor.Role, ${c.actors.map((x: string) => `Role${x}`).join(', ')}) {\n\t\treturn nil, ${RT}.ErrActorNotAllowed\n\t}\n`;

    s += normalizeParams(c.params, '\t');
    // настраиваемые поля: ключ, занятый полем модели (storage.tables.<А>.extra), — отказ, а не тихая потеря в базе
    if (EXTRA_RES[name]) for (const [pn, pd] of params) if (pd.type === 'json')
      s += `\tfor _, k := range ${name}ExtraKeys {\n\t\tif _, ok := in.${pascal(pn)}[k]; ok {\n` +
        `\t\t\treturn nil, ${RT}.ErrInvalidInput.With("${pn}: ключ «" + k + "» занят полем модели (storage.tables.${name}.extra)")\n\t\t}\n\t}\n`;
    // целые int32, int16 — в своём диапазоне (параметр — ввод: InvalidInput)
    for (const [pn, pd] of params) {
      const r = pd.type === 'int' ? intRange(pd.bits) : undefined;
      if (!r) continue;
      const v = pd.optional ? `*in.${pascal(pn)}` : `in.${pascal(pn)}`;
      s += `\tif ${pd.optional ? `in.${pascal(pn)} != nil && ` : ''}(${v} < ${r[0]} || ${v} > ${r[1]}) {\n\t\treturn nil, ${RT}.ErrInvalidInput.With(${q(`${pn}: вне диапазона int${pd.bits}`)})\n\t}\n`;
    }
    // параметры-enum — из списка (нулевое значение Go "" сюда не проходит)
    for (const [pn, pd] of params) {
      if (pd.type === 'list' && pd.of.type === 'enum') {
        s += `\tfor _, e := range in.${pascal(pn)} {\n` +
          `\t\tif !${RT}.OneOf(e, ${pd.of.values.map((m: string) => enumConst(pd.of.enum, m)).join(', ')}) {\n` +
          `\t\t\treturn nil, ${RT}.ErrInvalidInput\n` +
          `\t\t}\n` +
          `\t}\n`;
        continue;
      }
      if (pd.type !== 'enum') continue;
      const v = pd.optional ? `*in.${pascal(pn)}` : `in.${pascal(pn)}`;
      const cond = `${RT}.OneOf(${v}, ${pd.values.map((m: string) => enumConst(pd.enum, m)).join(', ')})`;
      s += `\tif !(${pd.optional ? `in.${pascal(pn)} == nil || ` : ''}${cond}) {\n\t\treturn nil, ${RT}.ErrInvalidInput\n\t}\n`;
    }

    // матрица состояний
    const states: string[] = a.fields[status].values;
    const byError: Record<string, string[]> = {};
    for (const [st, err] of Object.entries<string>(c.forbidden ?? {})) (byError[err] ??= []).push(st);
    const terminalRest = a.terminalError ? a.terminal.filter((t: string) => !c.from.includes(t) && !c.forbidden?.[t]) : [];
    if (terminalRest.length) (byError[a.terminalError] ??= []).push(...terminalRest);
    const decided = new Set([...c.from, ...Object.values(byError).flat()]);
    if (!F) {
      s += `\tswitch x.${S} {\n\tcase ${c.from.map((v: string) => enumConst(enumName, v)).join(', ')}:\n`;
      for (const [err, sts] of Object.entries(byError))
        s += `\tcase ${sts.map(v => enumConst(enumName, v)).join(', ')}:\n\t\treturn nil, Err${err}\n`;
      s += `\tdefault:\n\t\treturn nil, ${RT}.ErrNotDecided${states.every(v => decided.has(v)) ? ' // все статусы решены; сюда попадает только мусор в данных' : ''}\n\t}\n\n`;
    }

    // переменные CEL и связанные агрегаты
    // связанные агрегаты загружаются, только если на них ссылаются выражения команды
    const exprs = [...(c.guards ?? []).map((g: any) => g.expr),
      ...branchesOf(c).flatMap((b: any) => [b.when, ...createsOf(b).flatMap(cr => [cr.id, cr.when, ...Object.values(cr.set ?? {})]), ...Object.values(b.set ?? {})]),
      ...branchesOf(c).flatMap((b: any) => (b.invokes ?? []).flatMap((i: any) => [i.relation + '.', i.when ?? '', ...Object.values(i.args ?? {})])),
      ...branchesOf(c).flatMap((b: any) => eachesOf(b).flatMap(e => [...Object.values(e.args ?? {}), e.when ?? '']))].filter(Boolean).join(' ');
    // фабрика: self нет (агрегат создаётся), связи — по параметрам; creates видит self — новый агрегат после set
    const scope: Scope = { ...(F ? {} : selfScope), input: { go: 'in', type: { k: 'model', name: `${cn}Input` } }, actor: { go: 'actor', type: { k: 'model', name: 'Actor' } }, ...(calUse ? calScope(ir) : {}), ...NOW_SCOPE };
    const rscope = F ? relScope({}, '', c) : relScope(a, name, c);
    for (const [rn, r] of Object.entries(F ? c.relations ?? {} : relsOf(a, c)) as [string, any][]) {
      if (!rscope[rn] || !mentions(exprs, rn)) continue;
      scope[rn] = rscope[rn];
      // блокировка (Get) — у связанного, которого команда меняет (invokes); для правил — чтение без блокировки (Peek)
      const lockOf = (rel: string) => (branchesOf(c).some((b: any) => (b.invokes ?? []).some((i: any) => i.relation === rel)) ? 'Get' : 'Peek');
      const src = r.param ? `in.${pascal(r.param)}` : `x.${pascal(r.field!)}`;
      if (r.many) // @refs: список агрегатов (значения — для чтения в CEL)
        s += `\t${goName(rn)} := make([]${r.aggregate}, 0, len(${src}))\n` +
          `\tfor _, rid := range ${src} {\n` +
          `\t\tr, err := ${repo(r.aggregate)}.${lockOf(rn)}(ctx, rid)\n` +
          `\t\tif err != nil {\n` +
          `\t\t\treturn nil, err\n` +
          `\t\t}\n` +
          `\t\t${goName(rn)} = append(${goName(rn)}, *r)\n` +
          `\t}\n`;
      else if (r.optional) // необязательный @ref: без параметра — nil (в CEL — только под has())
        s += `\tvar ${goName(rn)} *${r.aggregate}\n` +
          `\tif ${src} != nil {\n` +
          `\t\tr, err := ${repo(r.aggregate)}.${lockOf(rn)}(ctx, ${idArg(r, `*${src}`)})\n` +
          `\t\tif err != nil {\n` +
          `\t\t\treturn nil, err\n` +
          `\t\t}\n` +
          `\t\t${goName(rn)} = r\n` +
          `\t}\n`;
      else
        s += `\t${goName(rn)}, err := ${repo(r.aggregate)}.${lockOf(rn)}(ctx, ${idArg(r, src)})\n\tif err != nil {\n\t\treturn nil, err\n\t}\n`;
    }
    // @hasMany: агрегаты, которые ссылаются на этот (только чтение, по состоянию до команды, в той же транзакции)
    // переменная — имя связи само по себе, не поле (self.wishes, input.wishes — не она)
    if (!F) for (const [hn, h] of Object.entries<any>(a.hasMany ?? {})) {
      if (!mentions(exprs, hn)) continue;
      scope[hn] = { go: hn, type: { k: 'list', of: { k: 'model', name: h.aggregate } } };
      s += `\t${goName(hn)}, err := ${repo(h.aggregate)}.By${pascal(h.field)}(ctx, x.ID) // @hasMany: ${h.aggregate}.${h.field}\n\tif err != nil {\n\t\treturn nil, err\n\t}\n`;
    }
    for (const g of c.guards ?? []) {
      const rc = ruleCall(ir, g.expr);
      if (!rc) { s += `\t// ${g.expr}\n\tif !(${boolExpr(g.expr, scope)}) {\n\t\treturn nil, Err${g.error}\n\t}\n`; continue; }
      // внешнее правило: реализация impl/, отказ — с её пояснением
      const rp = Object.values<any>((ir as any).rules[rc.name].params);
      const args = rc.args.map((e, i) => cg.translate(e, scope, cg.fromField(rp[i])).code);
      s += `\t// ${g.expr}\n\tif s.fx.Rules == nil {\n\t\treturn nil, ${RT}.ErrRulesMissing\n\t}\n` +
        `\tif ok, why, err := s.fx.Rules.${pascal(rc.name)}(ctx${args.map(a => ', ' + a).join('')}); err != nil {\n` +
          `\t\treturn nil, err\n` +
          `\t} else if ${rc.negated ? 'ok' : '!ok'} {\n` +
          `\t\treturn nil, Err${g.error}.With(why)\n` +
          `\t}\n`;
    }
    s += `\tout := &${RT}.Outcome{}\n\tvar created []func() error\n`;
    if (F) {
      s += `\tx := &${name}{}\n`;
      s += c.factory.id ? `\tx.ID = ${cg.translate(c.factory.id, scope).code} // ${c.factory.id}\n` : `\tx.ID = s.ids.New(${q(name)}, "")\n`;
      s += numbersGo(name, 'x', '\t');
      for (const [f, fd] of Object.entries<any>(a.fields)) if (fd.type === 'list' || fd.type === 'json') s += `\tx.${pascal(f)} = ${goType(fd)}{}\n`;
      s += `\tout.Created = append(out.Created, ${RT}.Ref{Aggregate: ${q(name)}, ID: x.ID})\n`;
    }
    const crScope: Scope = F ? { ...scope, ...selfScope } : scope;
    s += `\n`;

    const emitBranch = (b: any, indent: string) => {
      let o = '';
      // invokesEach — по списку ДО команды (эффекты ниже могут его изменить), как и всё остальное в ветке
      for (const [ei, ie] of eachesOf(b).entries()) {
        const N = ei ? String(ei + 1) : '';
        const r = relOrMany(a, c, ie.relation)!;
        // @hasMany: id тех, кто ссылается на этот агрегат (по порядку id)
        if (r.hasMany) o += `${indent}eachList${N}, err := ${repo(r.aggregate)}.By${pascal(r.hasMany.field)}(ctx, x.ID)\n${indent}if err != nil {\n${indent}\treturn nil, err\n${indent}}\n` +
          `${indent}eachIDs${N} := ${RT}.Map(eachList${N}, func(e ${r.aggregate}) string { return e.ID })\n`;
        else o += `${indent}eachIDs${N} := slices.Clone(${r.param ? `in.${pascal(r.param)}` : `x.${pascal(r.field!)}`})\n`;
      }
      // эффекты: сначала все значения по состоянию ДО команды, присваивание — после
      const sets = Object.entries<string>(b.set ?? {});
      const ptrSet = new Set<string>();   // значение уже необязательное (input.x?, поле?) — в необязательное поле как есть
      for (const [f, e] of sets) {
        const t = cg.translate(e, scope, cg.fromField(a.fields[f]), b.when);   // в ветке when уже истинно
        if (t.type.k === 'ptr') ptrSet.add(f);
        // явный тип: литерал (0, "") иначе получит тип Go по умолчанию (int), а не тип поля
        o += `${indent}var set${pascal(f)} ${cg.goOf(t.type)} = ${t.code} // ${f} = ${e}\n`;
      }
      // условия вызовов (invokes.when) — тоже по состоянию ДО команды
      const whenOf = (inv: any) => `call${b.invokes.indexOf(inv) + 1}`;
      for (const inv of b.invokes ?? []) if (inv.when) o += `${indent}${whenOf(inv)} := ${boolExpr(inv.when, scope)} // ${inv.relation}.${inv.command}, если ${inv.when}\n`;
      // создаваемые — по порядку записи; переменные первого — n, doCreate (как при одном), следующих — n2, doCreate2…
      const crs = createsOf(b), nv = (k: number) => `n${k ? k + 1 : ''}`, dv = (k: number) => `doCreate${k ? k + 1 : ''}`;
      // события о созданных по условию копятся по порядку создания и идут после событий самого агрегата
      const buffered = crs.some(cr => cr.when && cr.emits?.length);
      // creates.when: у обычной команды — по состоянию ДО команды; у фабрики — по новому агрегату после set (ниже)
      const doCreate = crs.map((cr, k) => cr.when ? `${indent}${dv(k)} := ${boolExpr(cr.when, F ? crScope : scope)} // создать ${cr.aggregate}, если ${cr.when}\n` : '').join('');
      if (!F) o += doCreate;
      if (buffered) o += `${indent}var createdEvents []${RT}.Event\n`;
      // фабрика: новый агрегат получает поля до creates — creates видит его после set
      if (F) {
        for (const [f] of sets) o += `${indent}x.${pascal(f)} = ${a.fields[f].optional && !ptrSet.has(f) ? `${RT}.Ptr(set${pascal(f)})` : `set${pascal(f)}`}\n`;
        if (b.to) o += `${indent}x.${S} = ${enumConst(enumName, b.to)}\n`;
        o += doCreate;
      }
      const crScope0 = crScope;
      const named: Scope = {};   // созданные раньше в ветке — по имени (as)
      crs.forEach((cr, k) => {
        const T = cr.aggregate, tgt = ir.aggregates[T], n = nv(k), crScope = { ...crScope0, ...named };
        const outer = indent;
        if (cr.when) { o += `${outer}if ${dv(k)} {\n`; indent += '\t'; }
        o += `${indent}${n} := &${T}{${pascal(tgt.stateField)}: ${enumConst(tgt.fields[tgt.stateField].enum, cr.status)}}\n`;
        o += cr.id ? `${indent}${n}.ID = ${cg.translate(cr.id, crScope, undefined, allOf(b.when, cr.when)).code} // ${cr.id}\n` : `${indent}${n}.ID = s.ids.New(${q(T)}, x.ID)\n`;
        o += numbersGo(T, n, indent);
        // списки — пустые, а не nil: так же, как после чтения из хранилища (JSON [] и в памяти, и в Postgres, и по HTTP)
        for (const [f, fd] of Object.entries<any>(tgt.fields)) if (fd.type === 'list' || fd.type === 'json') o += `${indent}${n}.${pascal(f)} = ${goType(fd)}{}\n`;
        if (cr.link) o += `${indent}${n}.${pascal(cr.link)} = ${tgt.fields[cr.link].optional ? '&x.ID' : 'x.ID'}\n`;
        for (const f of cr.copy ?? []) o += `${indent}${n}.${pascal(f)} = *${RT}.Clone(&x.${pascal(f)})\n`;
        for (const [f, e] of Object.entries<string>(cr.set ?? {})) {
          const want = cg.fromField(tgt.fields[f]), t = cg.translate(e, crScope, want, allOf(b.when, cr.when));
          const ptr = cg.goOf(want) === '*' + cg.goOf(t.type);
          if (cg.goOf(t.type) !== cg.goOf(want) && !ptr) throw new Error(`CEL «${e}»: тип ${cg.goOf(t.type)}, а поле ${T}.${f} — ${cg.goOf(want)}`);
          o += `${indent}${n}.${pascal(f)} = ${ptr ? `${RT}.Ptr(${t.code})` : t.code} // ${e}\n`;
        }
        // эффект агента: у команды с портом созданный один (ir)
        if (needsHook(c)) o += `${indent}if err := s.fx.${name}.${cn}(x, ${n}, in); err != nil {\n${indent}\treturn nil, err\n${indent}}\n`;
        // backlink: ссылка на созданного в поле этого агрегата; список — дополняется
        if (cr.backlink) { const bf = a.fields[cr.backlink]; o += bf.type === 'list' ? `${indent}x.${pascal(cr.backlink)} = append(x.${pascal(cr.backlink)}, ${n}.ID)\n` : `${indent}x.${pascal(cr.backlink)} = ${bf.optional ? `&${n}.ID` : `${n}.ID`}\n`; }
        o += `${indent}if err := check${T}(${n}); err != nil {\n${indent}\treturn nil, err\n${indent}}\n`;
        o += `${indent}created = append(created, func() error { return ${repo(T)}.Create(ctx, ${n}) })\n`;
        o += `${indent}out.Created = append(out.Created, ${RT}.Ref{Aggregate: ${q(T)}, ID: ${n}.ID})\n`;
        // события о созданном — только если создан; копятся по порядку создания (после — события самого агрегата, как в симуляторе)
        if (buffered) for (const e of cr.emits ?? []) o += `${indent}createdEvents = append(createdEvents, ${eventLit(e, T, c, n)})\n`;
        if (cr.as) named[cr.as] = { go: n, type: { k: 'model', name: T } };
        if (cr.when) {
          // не создан — эффект агента всё равно вызывается, с nil
          indent = outer; o += `${indent}}${needsHook(c) ? ` else if err := s.fx.${name}.${cn}(x, nil, in); err != nil {\n${indent}\treturn nil, err\n${indent}}` : ''}\n`;
        }
      });
      if (!crs.length && needsHook(c)) {
        // у команды есть ветка с creates — порт принимает созданного: здесь его нет
        o += `${indent}if err := s.fx.${name}.${cn}(x, ${branchesOf(c).some((bb: any) => createsOf(bb).length) ? 'nil, ' : ''}in); err != nil {\n${indent}\treturn nil, err\n${indent}}\n`;
      }
      // вызовы команд связанных агрегатов (по полю или @ref-параметру) — по порядку, в той же транзакции
      const many = (b.invokes ?? []).length > 1;
      for (const inv of b.invokes ?? []) {
        const r = relsOf(a, c)[inv.relation];
        if (!ir.aggregates[r.aggregate].commands[inv.command]) throw new Error(`нет команды ${r.aggregate}.${inv.command}`);
        const tp = ir.aggregates[r.aggregate].commands[inv.command].params;
        const argList = Object.entries<string>(inv.args ?? {}).map(([p, e]) => `${pascal(p)}: ${cg.translate(e, scope, cg.fromField(tp[p]), allOf(b.when, inv.when)).code}`).join(', ');
        const call = `sub, err := s.${goName(lower(inv.command))}(ctx, st, ActorSystem, ${goName(inv.relation)}, ${inv.command}Input{${argList}})\n`;
        const body = `if err != nil {\n\treturn nil, err\n}\nout.Add(sub)\n`;
        // вызов по условию: условие — по состоянию до команды (значения set уже посчитаны выше, в self ещё не записаны)
        if (inv.when) o += `${indent}if ${whenOf(inv)} {\n${(call + body).split('\n').filter(Boolean).map(l => `${indent}\t${l}`).join('\n')}\n${indent}}\n`;
        else o += many ? `${indent}{\n${(call + body).split('\n').filter(Boolean).map(l => `${indent}\t${l}`).join('\n')}\n${indent}}\n`
          : (call + body).split('\n').filter(Boolean).map(l => indent + l).join('\n') + '\n';
      }
      for (const [ei, ie] of eachesOf(b).entries()) {
        const N = ei ? String(ei + 1) : '';
        const r = relOrMany(a, c, ie.relation)!, T = r.aggregate;
        if (!ir.aggregates[T].commands[ie.command]) throw new Error(`нет команды ${T}.${ie.command}`);
        const src = `eachIDs${N}`;
        const isc: Scope = { ...scope, item: { go: 'item', type: { k: 'model', name: T } } };
        const tp = ir.aggregates[T].commands[ie.command].params;
        const argList = Object.entries<string>(ie.args ?? {}).map(([p, e]) => `${pascal(p)}: ${cg.translate(e, isc, cg.fromField(tp[p])).code}`).join(', ');
        // каждый связанный агрегат — его собственной командой, в той же транзакции
        const skip = ie.when ? `${indent}\t// ${ie.when}\n${indent}\tif !(${boolExpr(ie.when, isc)}) {\n${indent}\t\tcontinue\n${indent}\t}\n` : '';
        o += `${indent}for _, rid := range ${src} {\n${indent}\titem, err := ${repo(T)}.Get(ctx, rid)\n${indent}\tif err != nil {\n${indent}\t\treturn nil, err\n${indent}\t}\n` + skip +
          `${indent}\tsub, err := s.${goName(lower(ie.command))}(ctx, st, ActorSystem, item, ${ie.command}Input{${argList}})\n` +
            `${indent}\tif err != nil {\n` +
            `${indent}\t\treturn nil, err\n` +
            `${indent}\t}\n` +
            `${indent}\tout.Add(sub)\n` +
            `${indent}}\n`;
      }
      // set и статус — в агрегат после вызовов: их аргументы и условия считаются по состоянию до команды (как в check)
      if (!F) {
        for (const [f] of sets) o += `${indent}x.${pascal(f)} = ${a.fields[f].optional && !ptrSet.has(f) ? `${RT}.Ptr(set${pascal(f)})` : `set${pascal(f)}`}\n`;
        if (b.to) o += `${indent}x.${S} = ${enumConst(enumName, b.to)}\n`;
      }
      // порядок событий (и уведомлений по ним): вызванных команд (invokes, invokesEach), самого агрегата, созданного
      for (const e of b.emits ?? []) o += `${indent}out.Events = append(out.Events, ${eventLit(e, name, c, 'x')})\n`;
      if (buffered) o += `${indent}out.Events = append(out.Events, createdEvents...)\n`;
      else crs.forEach((cr, k) => { for (const e of cr.emits ?? []) o += `${indent}out.Events = append(out.Events, ${eventLit(e, cr.aggregate, c, nv(k))})\n`; });
      return o;
    };

    const bs = branchesOf(c);
    if (c.branches) {
      s += `\tswitch {\n`;
      for (const b of bs) s += (b.when ? `\tcase ${boolExpr(b.when, scope)}: // ${b.when}\n` : `\tdefault:\n`) + emitBranch(b, '\t\t');
      if (bs.every((b: any) => b.when)) s += `\tdefault:\n\t\treturn nil, ${RT}.ErrNoBranch\n`;
      s += `\t}\n`;
    } else s += emitBranch(bs[0], '\t');

    s += `\n\tif err := check${name}(x); err != nil {\n\t\treturn nil, err\n\t}\n`;
    s += `\tif err := ${repo(name)}.${F ? 'Create' : 'Save'}(ctx, x); err != nil {\n\t\treturn nil, err\n\t}\n`;
    s += `\tfor _, create := range created {\n\t\tif err := create(); err != nil {\n\t\t\treturn nil, err\n\t\t}\n\t}\n`;
    s += `\treturn out, nil\n}\n\n`;
    s = s.slice(0, cmdStart) + guarded(s.slice(cmdStart), { t: '\t', named: `res_ *${RT}.Outcome, err_ error`, plain: `*${RT}.Outcome, error`, err: 'err_', calendar: calUse ? calendarDecl('\t') : undefined });
  }
  // сводка (@groupBy, @totals) по кандидатам picked в Go: группы по ключам, итоги, строки — по ключам (пустые — в конце)
  const summaryGo = (S: any, sc: Scope): string => {
    const pm = ir.types[S.model], RowT = S.model, gt = (f: string) => cg.goOf(cg.fromField(pm[f])), baseT = (f: string) => gt(f).replace(/^\*/, '');
    let o = `\t\t// сводка: ${S.keys.map((k: any) => k.fn ? `${k.fn}(${k.field})` : k.field).join(', ') || 'одна группа'}\n\t\tgroups := map[string]*${RowT}{}\n\t\tvar rows []*${RowT}\n\t\tfor _, x := range picked {\n`;
    S.keys.forEach((k: any, i: number) => {
      const fd = a.fields[k.field], F = pascal(k.field);
      if (!k.fn) { o += `\t\t\tk${i} := x.${F}\n`; return; }
      const dateCode = (assume?: string) => fd.type === 'utcDateTime' ? cg.translate(`date(self.${k.field})`, sc, undefined, assume).code : (assume ? `*x.${F}` : `x.${F}`);
      const val = (d: string) => k.fn === 'day' ? d : k.fn === 'month' ? `${d}[:7]` : `${baseT(k.name)}(${RT}.YearOf(${d}))`;
      if (fd.optional) o += `\t\t\tvar k${i} *${baseT(k.name)}\n\t\t\tif x.${F} != nil {\n\t\t\t\tv := ${val(dateCode(`has(self.${k.field})`))}\n\t\t\t\tk${i} = &v\n\t\t\t}\n`;
      else o += `\t\t\tk${i} := ${val(dateCode())}\n`;
    });
    o += `\t\t\tgk := ${RT}.GroupKey(${S.keys.map((_: any, i: number) => `k${i}`).join(', ')})\n\t\t\tr := groups[gk]\n\t\t\tif r == nil {\n` +
      `\t\t\t\tr = &${RowT}{${S.keys.map((k: any, i: number) => `${pascal(k.name)}: k${i}`).join(', ')}}\n\t\t\t\tgroups[gk] = r\n\t\t\t\trows = append(rows, r)\n\t\t\t}\n`;
    for (const t of S.totals) {
      const N = pascal(t.name);
      if (t.fn === 'count') { o += t.cond ? `\t\t\tif ${boolExpr(t.cond, sc)} { // ${t.cond}\n\t\t\t\tr.${N}++\n\t\t\t}\n` : `\t\t\tr.${N}++\n`; continue; }
      const fd = a.fields[t.field], F = pascal(t.field), B = baseT(t.name);
      const v = fd.optional ? `${B}(*x.${F})` : `${B}(x.${F})`, guard = (body: string) => fd.optional ? `\t\t\tif x.${F} != nil {\n${body.replace(/^/gm, '\t')}\t\t\t}\n` : body;
      o += guard(t.fn === 'sum' ? `\t\t\tr.${N} += ${v}\n`
        : `\t\t\tif v := ${v}; r.${N} == nil || v ${t.fn === 'min' ? '<' : '>'} *r.${N} {\n\t\t\t\tr.${N} = &v\n\t\t\t}\n`);
    }
    o += `\t\t}\n\t\tslices.SortFunc(rows, func(a, b *${RowT}) int {\n`;
    for (const k of S.keys) {
      const K = pascal(k.name), opt = gt(k.name).startsWith('*');
      o += `\t\t\tif c := ${opt ? `${RT}.CompareOpt(a.${K}, b.${K}, false)` : pm[k.name].type === 'boolean' ? `${RT}.CompareBool(a.${K}, b.${K})` : `cmp.Compare(a.${K}, b.${K})`}; c != 0 {\n\t\t\t\treturn c\n\t\t\t}\n`;
    }
    o += `\t\t\treturn 0\n\t\t})\n\t\tfor _, r := range rows {\n\t\t\tres = append(res, *r)\n\t\t}\n`;
    return o;
  };

  // связи агрегата для чтения (@ref, @refs, @hasMany), на которые ссылаются выражения: код загрузки внутри цикла по x.
  // pre — до цикла (кеш по id: связанный агрегат читается один раз), per — для очередного x; t — отступ.
  const readLoads = (exprs: string, t: string) => {
    const scope: Scope = { ...selfScope };
    const irs = readScope(a, name);
    let pre = '', per = '';
    const primes: ((xs: string) => string)[] = [];
    for (const [rn, r] of Object.entries<any>(relsOf(a))) {
      if (!irs[rn] || !mentions(exprs, rn)) continue;
      scope[rn] = irs[rn];
      pre += `${t}${rn}Of := ${RT}.NewRelated(func(id string) (*${r.aggregate}, error) { return ${repo(r.aggregate)}.Peek(ctx, id) },\n` +
        `${t}\tfunc(ids []string) ([]*${r.aggregate}, error) { return ${repo(r.aggregate)}.PeekMany(ctx, ids) }, func(x *${r.aggregate}) string { return x.ID })\n`;
      // заранее, пачкой: id связанных у всех кандидатов
      primes.push(xs => `${t}{\n${t}\tvar ids []string\n${t}\tfor _, x := range ${xs} {\n` +
        (r.many ? `${t}\t\tids = append(ids, x.${pascal(r.field)}...)\n`
          : r.optional ? `${t}\t\tif x.${pascal(r.field)} != nil {\n${t}\t\t\tids = append(ids, ${idArg(r, `*x.${pascal(r.field)}`)})\n${t}\t\t}\n`
          : `${t}\t\tids = append(ids, ${idArg(r, `x.${pascal(r.field)}`)})\n`) +
        `${t}\t}\n${t}\tif err := ${rn}Of.Prime(ids); err != nil {\n${t}\t\treturn err\n${t}\t}\n${t}}\n`);
      if (r.many)
        per += `${t}${goName(rn)} := make([]${r.aggregate}, 0, len(x.${pascal(r.field)}))\n` +
          `${t}for _, rid := range x.${pascal(r.field)} {\n` +
          `${t}\tr, err := ${rn}Of.Get(rid)\n` +
          `${t}\tif err != nil {\n` +
          `${t}\t\treturn err\n` +
          `${t}\t}\n` +
          `${t}\t${goName(rn)} = append(${goName(rn)}, *r)\n` +
          `${t}}\n`;
      else if (r.optional) // необязательный @ref: без значения — nil (в CEL — только под has())
        per += `${t}var ${goName(rn)} *${r.aggregate}\n` +
          `${t}if x.${pascal(r.field)} != nil {\n` +
          `${t}\tr, err := ${rn}Of.Get(${idArg(r, `*x.${pascal(r.field)}`)})\n` +
          `${t}\tif err != nil {\n` +
          `${t}\t\treturn err\n` +
          `${t}\t}\n` +
          `${t}\t${goName(rn)} = r\n` +
          `${t}}\n`;
      else
        per += `${t}${goName(rn)}, err := ${rn}Of.Get(${idArg(r, `x.${pascal(r.field)}`)})\n${t}if err != nil {\n${t}\treturn err\n${t}}\n`;
    }
    for (const [hn, h] of Object.entries<any>(a.hasMany ?? {})) {
      if (!mentions(exprs, hn)) continue;
      scope[hn] = irs[hn];
      per += `${t}${goName(hn)}, err := ${repo(h.aggregate)}.By${pascal(h.field)}(ctx, x.ID) // @hasMany: ${h.aggregate}.${h.field}\n${t}if err != nil {\n${t}\treturn err\n${t}}\n`;
    }
    return { pre, per, scope, prime: (xs: string) => primes.map(f => f(xs)).join('') };
  };

  // чтение по id: роль (@readBy) и условие (@readGuard); условие ложно — NotFound (чужое неотличимо от несуществующего)
  {
    const rd = a.read ?? {};
    const roles: string[] = rd.none ? [] : (rd.actors ?? ir.actors.filter((x: string) => x !== SYSTEM));
    s += `// Read${name} — чтение по id для участника: ${rd.none ? 'никому (@noRead)' : `роли ${roles.join(', ') || '—'}${rd.guards ? `; условие: ${rd.guards.join(' && ')}` : ''}`}.\n`;
    s += `// Роль не та — ActorNotAllowed; условие ложно — NotFound. Get${name} (без участника) — для impl.\n`;
    s += `func (s *Service) Read${name}(ctx context.Context, actor Actor, id string) (*${name}, error) {\n`;
    if (!roles.length) s += `\treturn nil, ${RT}.ErrActorNotAllowed\n}\n\n`;
    else {
      s += `\tif !${RT}.OneOf(actor.Role, ${roles.map(x => `Role${x}`).join(', ')}) {\n\t\treturn nil, ${RT}.ErrActorNotAllowed\n\t}\n`;
      cg.takeNeeds();
      const readStart = s.length;
      s += `\tvar x *${name}\n\terr := s.uow.Do(ctx, func(st Store) ${RET} {\n${LOAD}\t\tvar err error\n\t\tif x, err = ${repo(name)}.Peek(ctx, id); err != nil {\n\t\t\treturn err\n\t\t}\n`;
      if (rd.guards) {
        const L = readLoads(rd.guards.join(' '), '\t\t');
        const sc: Scope = { ...L.scope, actor: { go: 'actor', type: { k: 'model', name: 'Actor' } } };
        s += L.pre + L.per;
        for (const g of rd.guards) s += `\t\t// ${g}\n\t\tif !(${boolExpr(g, sc)}) {\n\t\t\treturn ${RT}.ErrNotFound\n\t\t}\n`;
      }
      s += `\t\treturn nil\n\t})\n\tif err != nil {\n\t\treturn nil, err\n\t}\n\treturn x, nil\n}\n\n`;
      s = s.slice(0, readStart) + guarded(s.slice(readStart), { t: '\t\t', named: '(err_ error)', plain: 'error', err: 'err_' });
    }
  }

  // allowed: команды, которые участник может вызвать сейчас — те же проверки, что в команде
  if (ALLOWED) {
    const plan = allowedPlan(ir, ROUTES, name);
    const skipped = plan.flatMap(p => p.skipped.filter(g => g.state).map(g => `//\t${p.cmd}: ${g.expr} (${g.error})\n`)).join('');
    s += `// Allowed${name} — для каждого x: команды ${name}, которые участник может вызвать сейчас (кнопки интерфейса; профиль: allowed).\n` +
      `// Проверяется то же, что в команде: роль (@by), статус, @guard без параметров команды.\n` +
      `// Проверки ввода (input.*) — только при вызове.${skipped ? ' Так же — проверки состояния с параметрами (команда из списка может отказать):\n//\n' + skipped : '\n'}` +
      `func (s *Service) Allowed${name}(ctx context.Context, actor Actor, xs ...*${name}) ([][]string, error) {\n\tres := make([][]string, len(xs))\n`;
    if (!plan.length) s += `\tfor i := range xs {\n\t\tres[i] = []string{}\n\t}\n\treturn res, nil\n}\n\n`;
    else {
      const L = readLoads(plan.flatMap(p => p.guards.map(g => g.expr)).join(' '), '\t\t\t');
      // now — время запроса чтения (часы сервиса), как в @filter представлений
      // календарь (@workCalendar) — если его читают правила: в той же транзакции, как у команды
      const calA = usesCalendar(plan.flatMap(p => p.guards.map(g => g.expr)).join(' '));
      const sc: Scope = { ...L.scope, actor: { go: 'actor', type: { k: 'model', name: 'Actor' } }, ...NOW_SCOPE, ...(calA ? calScope(ir) : {}) };
      cg.takeNeeds();
      const allowedStart = s.length, allNeeds: string[] = [];
      if (usesNow(plan.map(p => p.guards.map(g => g.expr)))) s += `\tnow := s.now() // время запроса\n`;
      s += `\terr := s.uow.Do(ctx, func(st Store) error {\n${LOAD}` + L.pre.replace(/^\t/gm, '') + `\t\tfor i, x := range xs {\n\t\t\tok := []string{}\n`;
      // связи — только для команды, которой подходят роль и статус (как в самой команде; связанный читается один раз)
      for (const p of plan) {
        const head = `${RT}.OneOf(actor.Role, ${p.actors.map(x => `Role${x}`).join(', ')}) && ${RT}.OneOf(x.${S}, ${p.from.map(v => enumConst(enumName, v)).join(', ')})`;
        const gs = p.guards.map(g => `(${boolExpr(g.expr, sc)})`);
        const nested = cg.takeNeeds();   // связи, прочитанные как поля значений: чтение может прервать вычисление — в своей функции
        allNeeds.push(...nested);
        const per = readLoads(p.guards.map(g => g.expr).join(' '), '\t\t\t\t').per;
        const add = `ok = append(ok, ${q(p.cmd)})`;
        s += p.guards.map(g => `\t\t\t// ${p.cmd}: ${g.expr}\n`).join('');
        // правило с календарём может прервать вычисление (нет календаря на год) — тоже в своей функции
        const calP = usesCalendar(p.guards.map(g => g.expr).join(' '));
        if (!per && !nested.length && !calP) s += `\t\t\tif ${[head, ...gs].join(' && ')} {\n\t\t\t\t${add}\n\t\t\t}\n`;
        // связанного нет (NotFound) — команда тоже отказала бы: не в списке
        else s += `\t\t\tif ${head} {\n` +
          `\t\t\t\tyes, err := func() (${nested.length || calP ? '_ bool, err_ error' : 'bool, error'}) {\n` +
          `${nested.length || calP ? `\t\t\t\t\tdefer ${RT}.Recover(&err_)\n` : ''}${per.replace(/^/gm, '\t').replace(/return err\n/g, 'return false, err\n')}` +
          `\t\t\t\t\treturn ${gs.join(' && ')}, nil\n\t\t\t\t}()\n` +
          // нет календаря на год — команда тоже отказала бы: не в списке, а не ошибка всего ответа
          `\t\t\t\tif err != nil && !errors.Is(err, ${RT}.ErrNotFound)${calP ? ` && !errors.Is(err, ${RT}.ErrNoWorkCalendar)` : ''} {\n\t\t\t\t\treturn err\n\t\t\t\t}\n\t\t\t\tif yes {\n\t\t\t\t\t${add}\n\t\t\t\t}\n\t\t\t}\n`;
      }
      s += `\t\t\tres[i] = ok\n\t\t}\n\t\treturn nil\n\t})\n\treturn res, err\n}\n\n`;
      s = s.slice(0, allowedStart) + s.slice(allowedStart).replace(LOAD, (calA ? calendarDecl('\t\t') : '') + loadersGo('\t\t', [...new Set(allNeeds)].sort()));
    }
  }

  // представления
  for (const [vn, v] of Object.entries<any>(a.views ?? {})) {
    s += `type ${vn}Input struct {\n${structFields(v.params)}\n}\n\n`;
    s += `// ${vn}Query — запрос кандидатов ${vn} у хранилища: In — параметры; Args — значения условий SQL ($1, $2, …), их считает Service;\n` +
      `// After — только после этой записи (по порядку представления), Limit — сколько прочитать (0 — все).\n` +
      `// Exact — условие хранилища для этого запроса точное (SQL отбирает ровно то, что Go): счётчик можно считать в базе.\n` +
      `type ${vn}Query struct {\n\tIn    ${vn}Input\n\tArgs  []any\n\tAfter *${name}\n\tLimit int\n\tExact bool\n\tSort  []${RT}.SortKey // @sortable: порядок из запроса (последний ключ — id)\n}\n\n`;
    const T = name, P = v.projection?.model ?? v.summary?.model;   // элемент результата: проекция, строка сводки или агрегат
    const R = P ?? `*${T}`;   // элемент результата: агрегат или проекция
    s += `// ${vn} — представление: ${v.filter ?? 'все'}${v.order.length ? `; порядок: ${v.order.map((o: any) => (o.desc ? '-' : '') + o.field).join(', ')}` : ''}${P ? `; проекция ${P}` : ''}.\n`;
    const calUse = usesCalendar(JSON.stringify(v));
    const PG = v.page as { size: number; max: number } | undefined, cmpFn = `cmp${vn}`;
    // порядок представления — одна функция: сортировка, курсор страницы (после какой записи)
    const cmpOf = (f: string, x: string, y: string) => a.fields[f].type === 'boolean' ? `${RT}.CompareBool(${x}.${pascal(f)}, ${y}.${pascal(f)})` : `cmp.Compare(${x}.${pascal(f)}, ${y}.${pascal(f)})`;
    s += `// ${cmpFn} — порядок ${vn}: ${[...v.order.map((o: any) => (o.desc ? '-' : '') + o.field), 'id'].join(', ')}${v.order.some((o: any) => a.fields[o.field].optional) ? ' (пустые — в конце)' : ''}.\n` +
      `func ${cmpFn}(a, b *${T}) int {\n`;
    for (const o of v.order) s += `\tif c := ${a.fields[o.field].optional ? `${RT}.CompareOpt(a.${pascal(o.field)}, b.${pascal(o.field)}, ${!!o.desc})` : o.desc ? cmpOf(o.field, 'b', 'a') : cmpOf(o.field, 'a', 'b')}; c != 0 {\n` +
      `\t\treturn c\n` +
      `\t}\n`;
    s += `\treturn ${ID_KINDS[name] === 'number' ? `${RT}.CompareNumID` : 'cmp.Compare'}(a.ID, b.ID)\n}\n\n`;
    const SORT: string[] | undefined = v.sortable, lc = vn[0].toLowerCase() + vn.slice(1);
    if (PG && SORT) {
      // порядок по выбору клиента (@sortable): сравнение, значения ключей и курсор — по выбранным ключам
      const fields = [...new Set([...SORT, ...v.order.map((o: any) => o.field)])];
      const def = `[]${RT}.SortKey{${v.order.map((o: any) => `{Field: ${q(o.field)}${o.desc ? ', Desc: true' : ''}}`).join(', ')}}`;
      s += `// ${vn}Sortable — поля сортировки по выбору клиента (@sortable); ${lc}Default — порядок по умолчанию (@orderBy).
` +
        `var ${vn}Sortable = []string{${SORT.map(q).join(', ')}}

var ${lc}Default = ${def}

`;
      s += `// cmp${vn}By — порядок ${vn} по ключам (последний — id; пустые — в конце).
func cmp${vn}By(keys []${RT}.SortKey) func(a, b *${T}) int {
	return func(a, b *${T}) int {
` +
        `		for _, k := range keys {
			c := 0
			switch k.Field {
` +
        fields.map(f => `			case ${q(f)}:
` + (a.fields[f].optional ? `				c = ${RT}.CompareOpt(a.${pascal(f)}, b.${pascal(f)}, k.Desc)
`
          : `				c = ${cmpOf(f, 'a', 'b')}
				if k.Desc {
					c = -c
				}
`)).join('') +
        `			}
			if c != 0 {
				return c
			}
		}
` +
        `		return ${ID_KINDS[name] === 'number' ? `${RT}.CompareNumID` : 'cmp.Compare'}(a.ID, b.ID)
	}
}

`;
      s += `// ${vn}SortValue — значение ключа порядка записи (условие «после курсора» в хранилище).
func ${vn}SortValue(x *${T}, field string) any {
	switch field {
` +
        fields.map(f => `	case ${q(f)}:
		return x.${pascal(f)}
`).join('') + `	}
	return nil
}

`;
      s += `func ${lc}SortPtr(x *${T}, field string) any {
	switch field {
` + fields.map(f => `	case ${q(f)}:
		return &x.${pascal(f)}
`).join('') + `	}
	return nil
}

`;
      s += `// ${vn}Cursor — курсор страницы ${vn} после записи x при порядке sort (как в specrt.Page.Sort; пусто — по умолчанию).
` +
        `func ${vn}Cursor(x *${T}, sort string) string {
	keys, err := ${RT}.ParseSort(sort, ${vn}Sortable, ${lc}Default)
	if err != nil {
		return ""
	}
	return ${lc}CursorBy(x, keys)
}

` +
        `func ${lc}CursorBy(x *${T}, keys []${RT}.SortKey) string {
	vals := []any{${RT}.SortSpec(keys)}
	for _, k := range keys {
		vals = append(vals, ${vn}SortValue(x, k.Field))
	}
	return ${RT}.Cursor(append(vals, x.ID)...)
}

` +
        `// ${lc}After — запись из курсора; курсор от другого порядка — неверный запрос.
func ${lc}After(s string, keys []${RT}.SortKey) (*${T}, error) {
	if s == "" {
		return nil, nil
	}
	x := &${T}{}
	var spec string
` +
        `	ptrs := []any{&spec}
	for _, k := range keys {
		ptrs = append(ptrs, ${lc}SortPtr(x, k.Field))
	}
` +
        `	if err := ${RT}.FromCursor(s, append(ptrs, &x.ID)...); err != nil || spec != ${RT}.SortSpec(keys) {
` +
        `		return nil, &${RT}.InputError{Field: "after", Detail: "курсор от другого порядка или не из этого представления — начните с первой страницы"}
	}
	return x, nil
}

`;
    } else if (PG) {
      const keys = [...v.order.map((o: any) => `x.${pascal(o.field)}`), 'x.ID'];
      s += `// ${vn}Cursor — курсор страницы ${vn} после записи x (ключи порядка и id): specrt.Page.After.\n` +
        `func ${vn}Cursor(x *${T}) string {\n\treturn ${RT}.Cursor(${keys.join(', ')})\n}\n\n` +
        `func ${vn[0].toLowerCase() + vn.slice(1)}After(s string) (*${T}, error) {\n\tif s == "" {\n\t\treturn nil, nil\n\t}\n\tx := &${T}{}\n` +
        `\tif err := ${RT}.FromCursor(s, ${keys.map(k => '&' + k).join(', ')}); err != nil {\n\t\treturn nil, err\n\t}\n\treturn x, nil\n}\n\n`;
    }
    // функция представления: страницей (@page) или целиком (<Вид>All — для impl/, например выгрузки)
    const emitView = (PG: { size: number; max: number } | undefined, fn: string) => {
      cg.takeNeeds();
      const viewStart = s.length;
      const OUT = PG ? `${RT}.PageOf[${R}]` : `[]${R}`;
      s += (fn === vn ? '' : `// ${fn} — ${vn} целиком, без страниц (выгрузка в impl/).\n`) + `func (s *Service) ${fn}(ctx context.Context, actor Actor, in ${vn}Input${PG ? `, page ${RT}.Page` : ''}) (${OUT}, error) {\n` +
        `${usesNow(v) ? '\tnow := s.now() // время запроса\n' : ''}\tvar res []${R}\n${PG ? '\tvar next string\n' : ''}` +
        `\terr := s.uow.Do(ctx, func(st Store) ${RET} {\n` +
        `${LOAD}${P ? '\t\tres = nil // повтор транзакции — заново\n' : ''}`;
      const preStart = s.length;   // проверки и запрос кандидатов — общие с <Вид>Count
      s += `\t\tif !${RT}.OneOf(actor.Role, ${v.actors.map((x: string) => `Role${x}`).join(', ')}) {\n\t\t\treturn ${RT}.ErrActorNotAllowed\n\t\t}\n`;
      s += normalizeParams(v.params, '\t\t');
      for (const [pn, pd] of Object.entries<any>(v.params)) {
        if (pd.type !== 'enum') continue;
        const val = pd.optional ? `*in.${pascal(pn)}` : `in.${pascal(pn)}`;
        s += `\t\tif !(${pd.optional ? `in.${pascal(pn)} == nil || ` : ''}${RT}.OneOf(${val}, ${pd.values.map((m: string) => enumConst(pd.enum, m)).join(', ')})) {\n` +
          `\t\t\treturn ${RT}.ErrInvalidInput\n` +
          `\t\t}\n`;
      }
      const base: Scope = { input: { go: 'in', type: { k: 'model', name: `${vn}Input` } }, actor: { go: 'actor', type: { k: 'model', name: 'Actor' } }, ...(calUse ? calScope(ir) : {}), ...NOW_SCOPE };
      // связи параметров — для проверок (только те, на которые они ссылаются)
      const gexprs = (v.guards ?? []).map((g: any) => g.expr).join(' ');
      const gscope: Scope = { ...base };
      const prs = relScope({}, '', v);
      for (const [rn, r] of Object.entries<any>(v.relations ?? {})) {
        if (!mentions(gexprs, rn)) continue;
        gscope[rn] = prs[rn];
        const src = `in.${pascal(r.param)}`;
        if (r.many)
          s += `\t\t${goName(rn)} := make([]${r.aggregate}, 0, len(${src}))\n` +
            `\t\tfor _, rid := range ${src} {\n` +
            `\t\t\tr, err := ${repo(r.aggregate)}.Peek(ctx, rid)\n` +
            `\t\t\tif err != nil {\n` +
            `\t\t\t\treturn err\n` +
            `\t\t\t}\n` +
            `\t\t\t${goName(rn)} = append(${goName(rn)}, *r)\n` +
            `\t\t}\n`;
        else
          s += `\t\t${goName(rn)}, err := ${repo(r.aggregate)}.Peek(ctx, ${idArg(r, src)})\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n`;
      }
      for (const g of v.guards ?? []) s += `\t\t// ${g.expr}\n\t\tif !(${boolExpr(g.expr, gscope)}) {\n\t\t\treturn Err${g.error}\n\t\t}\n`;
      const sqlArgs = viewSqlArgs(name, v);
      s += sqlArgs.length ? `\t\t// значения условий для SQL (Postgres): ${sqlArgs.map(a => a.cel).join('; ')}\n` : '';
      const vf = viewSql(name, v);
    // точность SQL для этого запроса: всегда, никогда или при условии на параметры (необязательные части только для Go)
    const exactGo = !vf ? '' : vf.exact ? ', Exact: true' : vf.exactIf ? `, Exact: ${boolExpr(vf.exactIf, base)}` : '';
    s += vf?.exactIf ? `\t\t// SQL точен, когда ${vf.exactIf}\n` : '';
    // значение нужно только при условии (when) — иначе NULL: необязательный параметр не разыменовывается
    const argGo = (a: { cel: string; when?: string }) => a.when
      ? `${RT}.SQLArg(func() any {\n\t\t\tif ${boolExpr(a.when, base)} {\n\t\t\t\treturn ${cg.translate(a.cel, base, undefined, a.when).code}\n\t\t\t}\n\t\t\treturn nil\n\t\t}())`
      : `${RT}.SQLArg(${cg.translate(a.cel, base).code})`;
    s += `\t\tq := ${vn}Query{In: in${sqlArgs.length ? `, Args: []any{${sqlArgs.map(argGo).join(', ')}}` : ''}${exactGo}}\n`;
      const pre = s.slice(preStart);
      // сводка: всё условие в SQL — группы и итоги считает база (Postgres); иначе (в памяти) — Go по кандидатам
      if (v.summary) s += `\t\tif rows, ok, err := ${repo(name)}.${vn}Summary(ctx, q); err != nil {\n\t\t\treturn err\n\t\t} else if ok {\n\t\t\tres = rows\n\t\t\treturn nil\n\t\t}\n`;
      const SK = !!(PG && SORT);   // порядок из запроса
      if (PG) s += `\t\t// страница: после записи из курсора, не больше limit; кандидатов — на одного больше (есть ли следующая)\n` +
        (SK ? `\t\tkeys, err := ${RT}.ParseSort(page.Sort, ${vn}Sortable, ${lc}Default)\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n\t\tcmpK := cmp${vn}By(keys)\n\t\tq.Sort = keys\n`
          : `\t\tif page.Sort != "" {\n\t\t\treturn &${RT}.InputError{Field: "sort", Detail: "у этого представления порядок не выбирается"}\n\t\t}\n`) +
        `\t\tafter, err := ${lc}After(page.After${SK ? ', keys' : ''})\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n` +
        `\t\tlimit, err := ${RT}.PageLimit(page.Limit, ${PG.size}, ${PG.max})\n\t\tif err != nil {\n\t\t\treturn err\n\t\t}\n` +
        `\t\tq.After, q.Limit = after, limit+1\n`;
      // загрузчики связей (кеш по id) — один раз на выборку: общие для фильтра и проекции
      const pf = (v.projection?.fields ?? {}) as Record<string, string>;
      const LV = readLoads([v.filter ?? '', ...Object.values(pf)].join(' '), '\t\t\t');
      s += LV.pre.replace(/^\t/gm, '');
      // кандидаты — порциями, пока не наберётся страница (часть условия — только в Go: хранилище отдаёт больше)
      s += `\t\tvar picked []*${T}\n\t\tfor {\n` +
        `\t\t\txs, more, err := ${repo(name)}.${vn}(ctx, q)\n\t\t\tif err != nil {\n\t\t\t\treturn err\n\t\t\t}\n` +
        LV.prime('xs');
      const L = readLoads(v.filter ?? '', '\t\t\t\t');
      const loop = (paged: boolean) => {
        const conds = [...(v.filter ? [boolExpr(v.filter, { ...base, ...L.scope })] : []), ...(paged ? [`(after == nil || ${SK ? 'cmpK' : cmpFn}(x, after) > 0)`] : [])];
        return `\t\t\tfor _, x := range xs {\n` + (v.filter ? L.per : '') +
          (v.filter ? `\t\t\t\t// ${v.filter}\n` : '') +
          (conds.length ? `\t\t\t\tif ${conds.join(' && ')} {\n\t\t\t\t\tpicked = append(picked, x)\n\t\t\t\t}\n` : `\t\t\t\tpicked = append(picked, x)\n`) +
          `\t\t\t}\n` +
          `\t\t\tif !more || len(xs) == 0${paged ? ' || len(picked) > limit' : ''} {\n\t\t\t\tbreak\n\t\t\t}\n` +
          `\t\t\tq.After = xs[len(xs)-1]\n\t\t}\n`;
      };
      s += loop(!!PG);
      if (v.summary) s += summaryGo(v.summary, { ...base, ...readLoads('', '\t\t\t').scope });
      else s += `\t\tslices.SortFunc(picked, ${SK ? 'cmpK' : cmpFn})\n`;
      if (PG) s += `\t\tnext = ""\n\t\tif len(picked) > limit {\n\t\t\tpicked = picked[:limit]\n\t\t\tnext = ${SK ? `${lc}CursorBy(picked[limit-1], keys)` : `${vn}Cursor(picked[limit-1])`}\n\t\t}\n`;
      if (v.summary) { /* строки — выше */ }
      else if (P) {
        // проекция: поля по агрегату после фильтра и порядка
        const pm = ir.types[P];
        const L = readLoads(Object.values(pf).join(' '), '\t\t\t');
        const sc: Scope = { ...base, ...L.scope };
        s += `\t\tfor _, x := range picked {\n` + L.per;
        s += `\t\t\tres = append(res, ${P}{\n`;
        for (const [f, e] of Object.entries(pf)) {
          const want = cg.fromField(pm[f]), t = cg.translate(e, sc, want);
          s += `\t\t\t\t${pascal(f)}: ${want.k === 'ptr' && cg.goOf(t.type) !== cg.goOf(want) ? `${RT}.Ptr(${t.code})` : t.code}, // ${e}\n`;
        }
        s += `\t\t\t})\n\t\t}\n`;
      } else s += `\t\tres = picked\n`;
      s += `\t\treturn nil\n\t})\n\tif res == nil {\n\t\tres = []${R}{}\n\t}\n` +
        (PG ? `\treturn ${OUT}{Items: res, Cursor: next}, err\n}\n\n` : `\treturn res, err\n}\n\n`);
      const needs = cg.takeNeeds();
      s = s.slice(0, viewStart) + guarded(s.slice(viewStart), { t: '\t\t', named: '(err_ error)', plain: 'error', err: 'err_', calendar: calUse ? calendarDecl('\t\t') : undefined, needs });
      return { pre, LV, loop, needs };
    };
    const { pre, LV, loop, needs } = emitView(PG, vn);
    if (PG) emitView(undefined, `${vn}All`);
    if (v.count) {
      // счётчик: те же проверки; всё условие в SQL — count(*) в базе, иначе — кандидаты и условие в Go
      const cv = { filter: v.filter, guards: v.guards }, calC = usesCalendar(JSON.stringify(cv));   // проекция не считается
      const c = `// ${vn}Count — сколько записей в ${vn} (@count), без страниц.\n` +
        `func (s *Service) ${vn}Count(ctx context.Context, actor Actor, in ${vn}Input) (int, error) {\n` +
        `${usesNow(cv) ? '\tnow := s.now() // время запроса\n' : ''}\tvar n int\n` +
        `\terr := s.uow.Do(ctx, func(st Store) ${RET} {\n${LOAD}` + pre +
        `\t\tif c, exact, err := ${repo(name)}.${vn}Count(ctx, q); err != nil {\n\t\t\treturn err\n\t\t} else if exact {\n\t\t\tn = c\n\t\t\treturn nil\n\t\t}\n` +
        LV.pre.replace(/^\t/gm, '') +
        `\t\tvar picked []*${T}\n\t\tfor {\n` +
        `\t\t\txs, more, err := ${repo(name)}.${vn}(ctx, q)\n\t\t\tif err != nil {\n\t\t\t\treturn err\n\t\t\t}\n` +
        LV.prime('xs') + loop(false) +
        `\t\tn = len(picked)\n\t\treturn nil\n\t})\n\treturn n, err\n}\n\n`;
      s += guarded(c, { t: '\t\t', named: '(err_ error)', plain: 'error', err: 'err_', calendar: calC ? calendarDecl('\t\t') : undefined, needs });
    }
  }
  if (aggs[0][0] === name) s += `func mustJSON(x any, s string) {\n\tif err := json.Unmarshal([]byte(s), x); err != nil {\n\t\tpanic(err)\n\t}\n}\n`;
  // справочники — одним файлом: команды, чтение и списки всех справочников рядом (их типы — в domain/dict)
  if (a.dictionary) files['domain/zz_dictionaries.go'] = (files['domain/zz_dictionaries.go'] ?? 'package domain\n\n') + `// ---------- ${name} ----------\n\n` + s.replace(/^package domain\n\n/, '');
  else files[`domain/zz_${lower(name)}.go`] = s;
}

// ---------- zz_memstore.go (emit-go-memstore.ts), тесты из сценариев (emit-go-tests.ts) ----------
emitMemstore();
emitTests();

// ---------- domain по папкам: core, пакеты агрегатов, dict (go-split.ts) ----------
{
  const split = splitDomain(files, { mod: MOD, aggs: aggs.map(([n]) => n), dicts: aggs.filter(([, a]) => a.dictionary).map(([n]) => n), plural,
    views: Object.fromEntries(aggs.map(([n, a]) => [n, Object.keys(a.views ?? {})])) });
  for (const k of Object.keys(files)) delete files[k];
  Object.assign(files, split);
}

// ---------- запись + gofmt ----------
if (DRY) { console.log('OK: генерация прошла без ошибок'); process.exit(0); }
// сгенерированное — в domain и его папках (пакеты агрегатов прежней модели — тоже): zz_* удаляются, пустые папки — тоже
const clean = (dir: string) => {
  mkdirSync(dir, { recursive: true });
  for (const f of readdirSync(dir, { withFileTypes: true })) {
    if (f.isDirectory() && dir === goPath('domain')) { clean(`${dir}/${f.name}`); if (!readdirSync(`${dir}/${f.name}`).length) rmSync(`${dir}/${f.name}`, { recursive: true }); }
    else if (f.name.startsWith('zz_')) rmSync(`${dir}/${f.name}`);
  }
};
for (const dir of [goPath('domain'), goPath('tests')]) clean(dir);

const KNOWN: Record<string, string> = {
  context: 'context', time: 'time', strconv: 'strconv', errors: 'errors', json: 'encoding/json', cmp: 'cmp', maps: 'maps', url: 'net/url', strings: 'strings', utf8: 'unicode/utf8', http: 'net/http', api: `${MOD}/api`, slices: 'slices', testing: 'testing', os: 'os', pg: `${MOD}/pg`,
  [RT]: `${RUNTIME}/${RT}`, domain: `${MOD}/domain`,
};
function withImports(body: string): string {
  const code = body.replace(/^\s*\/\/.*$/gm, '');   // комментарии не в счёт: «пакета domain.» — не импорт
  const used = Object.entries(KNOWN).filter(([alias]) => new RegExp(`\\b${alias}\\.`).test(code)).map(([, p]) => p);
  if (!used.length) return body;
  const isOwn = (p: string) => p.startsWith(MOD + '/') || p.startsWith(RUNTIME + '/');
  const std = used.filter(p => !isOwn(p)).sort(), own = used.filter(isOwn).sort();
  const block = [...std.map(p => `\t"${p}"`), ...(std.length && own.length ? [''] : []), ...own.map(p => `\t"${p}"`)].join('\n');
  return body.replace(/^(package \w+\n\n)/, `$1import (\n${block}\n)\n\n`);
}
for (const [path, body] of Object.entries(files)) {
  const full = goPath(path);
  mkdirSync(full.slice(0, full.lastIndexOf('/')), { recursive: true });
  writeFileSync(full, HEADER + withImports(body));
}
const tmpl = writeTemplates('tests', HEADER);
execFileSync('gofmt', ['-w', ...Object.keys(files).map(p => goPath(p)), ...tmpl]);
const written = [...Object.keys(files).map(p => goPath(p)), ...tmpl];
console.log(`Записано файлов: ${written.length}\n` + written.map(p => `  ${p}`).join('\n'));
