// Конструкции языка end-to-end на маленьком проекте во временном каталоге: модель -> IR -> симулятор (check) -> Go (сборка).
// node --test src/features.test.ts   (go build — если go есть в PATH)

import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, symlinkSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const TOOLS = join(dirname(fileURLToPath(import.meta.url)), '..');
const BIN = join(TOOLS, 'bin', 'specscript.ts');
const HAS_GO = spawnSync('go', ['version']).status === 0;

const dirs: string[] = [];
after(() => { for (const d of dirs) rmSync(d, { recursive: true, force: true }); });

// проект: profile.yaml, tsp/main.tsp, spec/main.scenarios.yaml; @specdev/specscript — ссылкой на эти инструменты
function project(model: string, scenarios: string): string {
  const dir = mkdtempSync(join(tmpdir(), 'specscript-features-'));
  dirs.push(dir);
  for (const d of ['tsp', 'spec', 'go', 'node_modules/@specdev']) mkdirSync(join(dir, d), { recursive: true });
  symlinkSync(TOOLS, join(dir, 'node_modules/@specdev/specscript'), 'dir');
  writeFileSync(join(dir, 'profile.yaml'), 'project: { name: t, module: specdev/t, model: tsp/main.tsp }\nstorage: { kind: memory }\napi: { kind: http }\n');
  writeFileSync(join(dir, 'tsp/main.tsp'), `import "@specdev/specscript";\nusing SpecScript;\nnamespace T;\n\n${model}`);
  writeFileSync(join(dir, 'spec/main.scenarios.yaml'), scenarios);
  mkdirSync(join(dir, 'go/impl'));
  writeFileSync(join(dir, 'go/impl/effects.go'), 'package impl\n\nimport "specdev/t/domain"\n\nfunc Effects() domain.Effects { return domain.Effects{} }\n');
  writeFileSync(join(dir, 'go/go.mod'), `module specdev/t\n\ngo 1.24\n\nrequire specdev/specscript v0.0.0\n\nreplace specdev/specscript => ${join(TOOLS, 'runtime')}\n`);
  return dir;
}
const sh = (dir: string, cmd: string, args: string[]) => {
  const r = spawnSync(cmd, args, { cwd: dir, encoding: 'utf8' });
  return { ok: r.status === 0, out: `${r.stdout}${r.stderr}` };
};
const specscript = (dir: string, ...args: string[]) => sh(dir, process.execPath, [BIN, ...args]);
// весь сгенерированный Go одной строкой (для проверок текста)
const goText = (dir: string): string => {
  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.go') ? [join(d, e.name)] : []);
  return walk(join(dir, 'go')).map(f => readFileSync(f, 'utf8')).join('\n');
};
// Go: сборка и тесты из сценариев (в памяти). Зависимости — из кеша модулей (без сети); нет их — Go не проверяется.
function goTest(dir: string) {
  if (!HAS_GO) return;
  const env = { ...process.env, GOPROXY: 'off', GOFLAGS: '-mod=mod' };
  const tidy = spawnSync('go', ['mod', 'tidy'], { cwd: join(dir, 'go'), encoding: 'utf8', env });
  if (tidy.status !== 0) return;
  const r = spawnSync('go', ['test', '-count=1', './...'], { cwd: join(dir, 'go'), encoding: 'utf8', env });
  assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
}
const SCEN = (body: string) => `title: t\nsections: { s: { title: Раздел } }\nscenarios:\n${body}`;

test('представление: необязательный boolean-параметр — *bool из строки запроса', () => {
  const dir = project(`
enum Actor { Clerk, System }
enum S { Active }
@aggregate @initial(S.Active) @terminal()
@sample(#{ id: "c-1", archived: false })
model Item { id: string; @status status: S; archived: boolean; }
@views(Item)
interface ItemViews {
  @by(Actor.Clerk) @filter("!has(input.archived) || self.archived == input.archived")
  Items(archived?: boolean, q?: string): Item[];
}
`, `title: t
sections: { s: { title: Раздел } }
scenarios:
  - id: items/all
    section: s
    title: без параметра — все
    given: { Item: [{ id: c-1, status: Active, archived: false }, { id: c-2, status: Active, archived: true }] }
    query:
      Items: {}
      by: Clerk
    then: { ids: [c-1, c-2] }
  - id: items/archived
    section: s
    title: archived = true
    given: { Item: [{ id: c-1, status: Active, archived: false }, { id: c-2, status: Active, archived: true }] }
    query:
      Items: { archived: true }
      by: Clerk
    then: { ids: [c-2] }
`);
  const c = specscript(dir, 'check');
  assert.ok(c.ok, c.out);
  const g = specscript(dir, 'gen');
  assert.ok(g.ok, g.out);
  assert.match(goText(dir), /in\.Archived, err = q\.OptBool\("archived"\)/);
  goTest(dir);
});

const COMMON = `
enum Actor { Clerk, System }
enum S { Active }
@error model HasUsers {}
`;

test('@hasMany по необязательной ссылке: запись без значения ничья — симулятор, Go в памяти', () => {
  const dir = project(COMMON + `
@aggregate @initial(S.Active) @terminal()
@hasMany("users", User, "companyId")
@sample(#{ id: "co-1", name: "А" })
model Company { id: string; @status status: S; name: string; }
@aggregate @initial(S.Active) @terminal()
@sample(#{ id: "u-1", login: "a" })
model User { id: string; @status status: S; login: string; @ref(Company, "company") companyId?: string; }
@views(Company)
interface CompanyViews {
  @by(Actor.Clerk) @filter("size(users) > 0") WithUsers(): Company[];
}
@commands(Company)
interface CompanyCommands {
  @by(Actor.Clerk) @from(S.Active) @keepStatus @guard("size(users) == 0", HasUsers) @effect("name", "input.name")
  Rename(name: string): void;
}
`, SCEN(`
  - id: view
    section: s
    title: компании с пользователями
    given:
      Company: [{ id: co-1, status: Active, name: А }, { id: co-2, status: Active, name: Б }]
      User: [{ id: u-1, status: Active, login: a, companyId: co-1 }, { id: u-2, status: Active, login: b }]
    query:
      WithUsers: {}
      by: Clerk
    then: { ids: [co-1] }
  - id: rename/ok
    section: s
    title: пользователь без компании не считается
    given:
      Company: { id: co-2, status: Active, name: Б }
      User: { id: u-2, status: Active, login: b }
    when:
      Rename: { name: В }
      by: Clerk
    then:
      Company: { id: co-2, name: В }
  - id: rename/has-users
    section: s
    title: есть пользователи — отказ
    given:
      Company: { id: co-1, status: Active, name: А }
      User: [{ id: u-1, status: Active, login: a, companyId: co-1 }, { id: u-2, status: Active, login: b }]
    when:
      Rename: { name: В }
      by: Clerk
    then: { error: HasUsers }
`));
  const c = specscript(dir, 'check');
  assert.ok(c.ok, c.out);
  const g = specscript(dir, 'gen');
  assert.ok(g.ok, g.out);
  assert.match(goText(dir), /x\.CompanyID != nil && \*x\.CompanyID == id/);
  goTest(dir);
});

const FACTORY = COMMON + `
@aggregate @initial(S.Active) @terminal()
@sample(#{ id: "co-1", userIds: #[] })
model Company { id: string; @status status: S; @refs(User, "users") userIds: string[]; }
@aggregate @initial(S.Active) @terminal()
@sample(#{ id: "u-1", login: "a" })
model User { id: string; @status status: S; login: string; @ref(Company, "home") homeId?: string; }
@event model UserCreated { userId: string; login: string; }
@event model UserAttached { companyId: string; newUserId: string; }
@commands(Company)
interface CompanyCommands {
  @by(Actor.System) @internalCommand @from(S.Active)
  @guard("added.login != ''", HasUsers)
  @branch(#{ set: #{ userIds: "self.userIds + [input.newUserId]" }, emits: #["UserAttached"] })
  AttachUser(@ref(User, "added") newUserId: string): void;
}
`;

test('invokes в фабрике: по связи параметра, self — новый агрегат, после его записи; события вызванной — раньше', () => {
  const dir = project(FACTORY + `
@commands(User)
interface UserCommands {
  @by(Actor.Clerk) @factory
  @branch(#{ set: #{ login: "input.login" }, emits: #["UserCreated"],
             invokes: #[#{ command: "company.AttachUser", when: "has(input.companyId)", args: #{ newUserId: "self.id" } }] })
  CreateUser(login: string, @ref(Company, "company") companyId?: string): void;
}
`, SCEN(`
  - id: create/attach
    section: s
    title: пользователь сразу в компании
    given:
      Company: { id: co-1, status: Active, userIds: [] }
    when:
      CreateUser: { login: a, companyId: co-1 }
      by: Clerk
    then:
      created:
        User: { id: user-new, login: a }
      Company: { id: co-1, userIds: [user-new] }
      events: [{ UserAttached: { companyId: co-1, newUserId: user-new } }, { UserCreated: { userId: user-new, login: a } }]
  - id: create/alone
    section: s
    title: без компании — не вызывается
    given: {}
    when:
      CreateUser: { login: a }
      by: Clerk
    then:
      created:
        User: { id: user-new, login: a }
      events: [UserCreated]
  - id: create/no-company
    section: s
    title: компании нет — отказ
    given: {}
    when:
      CreateUser: { login: a, companyId: co-9 }
      by: Clerk
    then: { error: NotFound }
  - id: create/refused
    section: s
    title: вызванная отказывает — пользователь не создан
    given:
      Company: { id: co-1, status: Active, userIds: [] }
    when:
      CreateUser: { login: "", companyId: co-1 }
      by: Clerk
    then: { error: HasUsers }
`));
  const c = specscript(dir, 'check');
  assert.ok(c.ok, c.out);
  const g = specscript(dir, 'gen');
  assert.ok(g.ok, g.out);
  const go = goText(dir);
  // вызов — после Create нового агрегата
  assert.ok(go.indexOf('st.Users().Create(ctx, x)') < go.indexOf('for _, call := range invoked'), 'invokes фабрики — после записи');
  goTest(dir);
});

test('invokes в фабрике: только связи параметров; invokesEach — нет', () => {
  const dir = project(FACTORY + `
@commands(User)
interface UserCommands {
  @by(Actor.Clerk) @factory
  @branch(#{ set: #{ login: "input.login" }, emits: #[], invokes: #[#{ command: "home.AttachUser", when: "has(self.homeId)", args: #{ newUserId: "self.id" } }] })
  CreateUser(login: string): void;
  @by(Actor.Clerk) @factory
  @branch(#{ set: #{ login: "input.login" }, emits: #[], invokesEach: #{ command: "companies.AttachUser", args: #{ newUserId: "self.id" } } })
  CreateMany(login: string, @refs(Company, "companies") companyIds: string[]): void;
}
`, SCEN(''));
  const r = specscript(dir, 'ir');
  assert.ok(!r.ok);
  assert.match(r.out, /CreateUser: invokes «home» — в фабрике только связи параметров/);
  assert.match(r.out, /CreateMany: invokesEach в фабрике не поддержан/);
});

test('вызванная команда без System в @by — ошибка модели (Go вызывает её от имени системы)', () => {
  const dir = project(COMMON + `
@aggregate @initial(S.Active) @terminal()
@sample(#{ id: "co-1", n: 0 })
model Company { id: string; @status status: S; n: int32; }
@aggregate @initial(S.Active) @terminal()
@sample(#{ id: "u-1", companyId: "co-1" })
model User { id: string; @status status: S; @ref(Company, "company") companyId: string; }
@commands(Company)
interface CompanyCommands {
  @by(Actor.Clerk) @internalCommand @from(S.Active) @keepStatus @effect("n", "self.n + 1") Count(): void;
}
@commands(User)
interface UserCommands {
  @by(Actor.Clerk) @from(S.Active) @branch(#{ to: S.Active, invokes: #[#{ command: "company.Count" }] }) Touch(): void;
}
`, SCEN(''));
  const r = specscript(dir, 'ir');
  assert.ok(!r.ok);
  assert.match(r.out, /Touch: invokes company\.Count — вызванная команда выполняется от имени системы: добавьте System в @by команды Company\.Count \(сейчас Clerk\)/);
});

test('поле на месте служебной колонки (storage.audit: created_at) — понятная ошибка, а не «specified more than once» в базе', () => {
  const dir = project(COMMON + `
@aggregate @initial(S.Active) @terminal()
@sample(#{ id: "d-1", createdAt: "2026-11-01T10:00:00Z" })
model Doc { id: string; @status status: S; createdAt: utcDateTime; }
`, SCEN(''));
  writeFileSync(join(dir, 'profile.yaml'), 'project: { name: t, module: specdev/t, model: tsp/main.tsp }\nstorage: { kind: postgres, audit: true }\napi: { kind: http }\n');
  const r = specscript(dir, 'gen');
  assert.ok(!r.ok);
  assert.match(r.out, /Doc\.createdAt: колонка docs?\.created_at — служебная \(когда создана строка \(storage\.audit\)\)/);
});

test('actor.id в ссылку на участника без as: в сценарии — замечание check (в Postgres пустой числовой ключ не пройдёт)', () => {
  const dir = project(COMMON + `
@aggregate @participant @initial(S.Active) @terminal()
@sample(#{ id: "e-1", name: "Иванов" })
model Employee { id: string; @status status: S; name: string; }
@aggregate @initial(S.Active) @terminal()
@sample(#{ id: "t-1", title: "задача" })
model Task { id: string; @status status: S; title: string; @ref(Employee, "owner") ownerId?: string; }
@commands(Task)
interface TaskCommands {
  @by(Actor.Clerk) @from(S.Active) @keepStatus @effect("ownerId", "actor.id") Take(): void;
}
`, SCEN(`
  - id: take/with-as
    section: s
    title: взял сотрудник e-1
    given: { Task: { id: t-1, status: Active }, Employee: { id: e-1, status: Active } }
    when:
      Take: {}
      by: Clerk
      as: e-1
    then:
      Task: { ownerId: e-1 }
  - id: take/no-as
    section: s
    title: без as
    given: { Task: { id: t-1, status: Active } }
    when:
      Take: {}
      by: Clerk
    then:
      Task: { status: Active }
`));
  const r = specscript(dir, 'check');
  assert.ok(r.ok, r.out);   // замечание, не ошибка: при ключе-коде и необязательной ссылке Postgres запишет NULL
  assert.match(r.out, /take\/no-as: Take пишет actor\.id в ссылку на участника Employee \(Task\.ownerId\), а as: нет/);
  assert.doesNotMatch(r.out, /take\/with-as: Take пишет/);
});

// ---------- вход (api.auth) ----------
const AUTH_MODEL = `
enum Actor { Clerk, Boss, Client, System }
enum S { Active }
enum Pos { Clerk, Boss }
@aggregate @participant @initial(S.Active) @terminal()
@sample(#{ id: "e-1", position: Pos.Clerk })
model Emp { id: string; @status status: S; position: Pos; }
@aggregate @initial(S.Active) @terminal()
@sample(#{ id: "c-1", phone: "+70000000001" })
model Cust { id: string; @status status: S; phone: string; }
@views(Cust)
interface CustViews { @by(Actor.Clerk, Actor.System) @filter("self.phone == input.phone") CustByPhone(phone: string): Cust[]; }
@views(Emp)
interface EmpViews { @by(Actor.Clerk, Actor.Boss) @filter("true") Emps(): Emp[]; }
`;
const AUTH_PROFILE = (auth: string) => `project: { name: t, module: specdev/t, model: tsp/main.tsp }\nstorage: { kind: memory }\napi:\n  kind: http\n  auth:\n${auth}`;

test('api.auth: схемы входа — Go (zz_auth.go), участник по токену, OpenAPI', () => {
  const dir = project(AUTH_MODEL, 'title: t\nsections: { s: { title: Раздел } }\nscenarios: []\n');
  writeFileSync(join(dir, 'profile.yaml'), AUTH_PROFILE(`    staff:
      kind: oidc
      issuer: env:T_STAFF_ISSUER
      id: { claim: preferred_username }
      roles: { field: position, claim: realm_access.roles, map: { boss: Boss } }
    clients:
      kind: oidc
      issuer: https://idp.example/realms/clients
      login: { clientId: web, redirect: https://t.example/auth/clients/callback }
      id: { claim: phone_number, view: Cust.CustByPhone }
      role: Client
    partners:
      kind: oauth2
      introspect: env:T_INTROSPECT
      clientId: env:T_CLIENT
      clientSecret: env:T_SECRET
      role: Clerk
    dev:
      kind: headers
      enabled: env:T_DEV
`));
  const g = specscript(dir, 'gen');
  assert.ok(g.ok, g.out);
  const api = JSON.parse(readFileSync(join(dir, 'go/api/zz_openapi.json'), 'utf8'));
  assert.deepEqual(Object.keys(api.components.securitySchemes), ['staff', 'clients', 'clientsSession', 'partners', 'dev']);
  assert.equal(api.components.securitySchemes.clients.type, 'openIdConnect');
  // операция — схемы, которые дают её роли: Emps (Clerk, Boss) — не клиенты
  assert.deepEqual(api.paths['/emps/views/emps'].get.security.map((x: any) => Object.keys(x)[0]), ['staff', 'partners', 'dev']);
  // проверка поиска участника — Go-тестом в сгенерированном проекте (в памяти)
  writeFileSync(join(dir, 'go/api/auth_test.go'), `package api

import (
	"context"
	"errors"
	"strings"
	"testing"

	"specdev/specscript/authrt"
	"specdev/specscript/specrt"
	"specdev/t/domain"
	"specdev/t/impl"
)

func TestAuth(t *testing.T) {
	ctx := context.Background()
	st := domain.NewMemStore()
	e := domain.SampleEmp(domain.SActive)
	st.PutEmp(e)
	st.PutCust(domain.SampleCust(domain.SActive))
	svc := domain.NewService(st, specrt.NewScenarioIDs(nil), impl.Effects())

	env := map[string]string{"T_INTROSPECT": "https://idp.example/introspect", "T_CLIENT": "api"}
	a, err := Auth(svc, func(k string) string { return env[k] }, nil)
	if err != nil {
		t.Fatal(err)
	}
	if len(a.Schemes) != 2 || len(a.Skipped) != 1 || !strings.Contains(a.Skipped[0], "T_STAFF_ISSUER") {
		t.Fatalf("схемы: %d, выключены: %v", len(a.Schemes), a.Skipped)
	}
	env["T_STAFF_ISSUER"], env["T_DEV"] = "https://idp.example/realms/staff", "1"
	delete(env, "T_CLIENT")
	if _, err := Auth(svc, func(k string) string { return env[k] }, nil); err == nil || !strings.Contains(err.Error(), "T_CLIENT") {
		t.Fatalf("пропущенная переменная: %v", err)
	}

	who, err := staffResolve(svc)(ctx, authrt.Claims{"preferred_username": "e-1", "realm_access": map[string]any{"roles": []any{"boss"}}})
	if err != nil || who.ID != "e-1" || strings.Join(who.Roles, ",") != "Clerk,Boss" {
		t.Fatalf("сотрудник: %+v %v", who, err)
	}
	if who, err := staffResolve(svc)(ctx, authrt.Claims{"preferred_username": "boss-9", "realm_access": map[string]any{"roles": []any{"boss"}}}); err != nil || strings.Join(who.Roles, ",") != "Boss" {
		t.Fatalf("без записи сотрудника — роль из токена: %+v %v", who, err)
	}
	var de *specrt.DomainError
	if _, err := staffResolve(svc)(ctx, authrt.Claims{"preferred_username": "x-1"}); !errors.As(err, &de) || de.Code != "ActorNotAllowed" {
		t.Fatalf("без ролей: %v", err)
	}
	if who, err := clientsResolve(svc)(ctx, authrt.Claims{"phone_number": "+70000000001"}); err != nil || who.ID != "c-1" || who.Roles[0] != "Client" {
		t.Fatalf("клиент по телефону: %+v %v", who, err)
	}
	if _, err := clientsResolve(svc)(ctx, authrt.Claims{"phone_number": "+79999999999"}); !errors.As(err, &de) || de.Code != "Unauthenticated" {
		t.Fatalf("неизвестный телефон: %v", err)
	}
}
`);
  goTest(dir);
});

test('api.auth: неверные настройки — понятные ошибки', () => {
  const bad = (auth: string, re: RegExp) => {
    const dir = project(AUTH_MODEL, 'title: t\nsections: { s: { title: Раздел } }\nscenarios: []\n');
    writeFileSync(join(dir, 'profile.yaml'), AUTH_PROFILE(auth));
    const r = specscript(dir, 'gen');
    assert.ok(!r.ok, auth);
    assert.match(r.out, re);
  };
  bad('    s:\n      kind: oidc\n      issuer: env:I\n      id: { claim: email, view: Emp.Emps }\n      role: Clerk\n', /id\.view — у Emp\.Emps должен быть один обязательный строковый параметр/);
  bad('    s:\n      kind: oidc\n      issuer: env:I\n      role: Robot\n', /api\.auth\.s\.role — роль модели \(Clerk, Boss, Client, System\), а не Robot/);
  bad('    s:\n      kind: oauth2\n      introspect: env:I\n      clientSecret: plain\n      role: Clerk\n', /секрет не пишется в профиль: env:ИМЯ/);
  bad('    s:\n      kind: oidc\n      issuer: env:I\n      roles: { claim: groups }\n', /roles\.claim — нужен roles\.map/);
  bad('    s:\n      kind: saml\n', /api\.auth\.s\.kind — oidc, oauth2, headers/);
});
