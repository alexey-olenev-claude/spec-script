// SpecScript — словарь предметной модели поверх TypeSpec.
// Реализация декораторов — spec.js; сборка IR — src/tsp-to-ir.ts.

import "./specscript.js";

using TypeSpec.Reflection;

namespace SpecScript;

// ---------- названия ----------

/** Название для людей — в читаемом виде модели (out/model.md) вместо имени из кода. */
extern dec label(target: unknown, name: valueof string);

// ---------- агрегат ----------

/** Агрегат: граница согласованности, меняется только целиком. */
extern dec aggregate(target: Model);

/** Поле-статус агрегата. Его enum — список состояний автомата. */
extern dec status(target: ModelProperty);

/** Начальное состояние. Достижимы и состояния, в которых агрегат создают (creates.status, ветки фабрики). */
extern dec initial(target: Model, state: EnumMember);

/**
 * Конечные состояния: в них команды отказывают (@terminalError). Команда, у которой конечное состояние явно в @from,
 * в нём разрешена — без смены статуса (@keepStatus; постконтроль закрытой заявки) или с переходом в другое конечное
 * (Закрыта → Архивирована); вернуть в работу (в не конечное) нельзя.
 */
extern dec terminal(target: Model, ...states: EnumMember[]);

/** Ошибка для любой команды в конечном состоянии, у которой его нет в @from и @forbidden. */
extern dec terminalError(target: Model, error: Model);

/** Инвариант на CEL: должен выполняться всегда. */
extern dec invariant(target: Model, id: valueof string, expr: valueof string);

/** Вычисляемое поле на CEL; label — название для людей. */
extern dec derived(target: Model, name: valueof string, expr: valueof string, label?: valueof string);

/**
 * Именованное условие агрегата на CEL (bool): пишется один раз, в выражениях — по имени.
 *   @rule("linkedParent", "actor.id in child.parentIds", "связанный родитель")
 *   @guard("linkedParent", NotLinked)          @guard("linkedParent && !self.credited", …)
 * Имя подставляется как (выражение) во всех CEL этого агрегата: @guard, when, set, @filter, @project, @readGuard,
 * @invariant, @derived и в других правилах. Доступно то же, что в месте использования (self, actor, input, связи):
 * правило с actor в @invariant — ошибка. label — название для людей: в читаемом виде вместо выражения — оно, со ссылкой.
 */
extern dec rule(target: Model, name: valueof string, expr: valueof string, label?: valueof string);

/** Образец агрегата для сценариев (база). */
extern dec sample(target: Model, value: valueof unknown);

/** Отличия образца для конкретного состояния. null — поля нет. */
extern dec sampleFor(target: Model, state: EnumMember, value: valueof unknown);

/**
 * Ссылка на другой агрегат; name — имя связи в CEL-выражениях. На поле агрегата — его связь;
 * на параметре команды, фабрики или представления — агрегат по id из параметра: читается в той же транзакции
 * до проверок @guard; нет такого — NotFound (HTTP 404; в сценарии then: { error: NotFound }).
 * Необязательный параметр команды (`previousId?: string`) — связь есть, только если он передан: в CEL — только под
 * has(input.previousId) (`!has(input.previousId) || previous.childId == input.childId`). Так же необязательное поле
 * (`@ref(SchoolTask, "school") schoolTaskId?: string`) — под has(self.schoolTaskId).
 * Связь по параметру годится и для invokes ("file.Detach"); необязательная — только в ветке, где when гарантирует
 * значение: has(...) условием через && (`when: "self.published && has(self.schoolTaskId)"`).
 * Ссылка на агрегат своего вида (`@ref(Case, "previous") previousCaseId?: string` у Case) — тоже связь: другой агрегат
 * того же вида, читается в той же транзакции. has() в цепочке && / || действует на все следующие операнды.
 */
extern dec ref(target: ModelProperty, aggregate: Model | Enum, name: valueof string);

/**
 * Ссылки на несколько агрегатов (поле или параметр команды — список id); name — имя связи в CEL:
 * там это список агрегатов (`homeworks.all(h, h.status != 'Deleted')`). Команды каждого — invokesEach в @branch.
 */
extern dec refs(target: ModelProperty, aggregate: Model, name: valueof string);

/**
 * Значение поля уникально среди всех агрегатов этого вида; иначе — error (@error модели).
 * Проверяется при каждой записи (создание, любая команда): в памяти — хранилищем, в Postgres — уникальным индексом
 * (одновременные записи: одна проходит, другая получает error). Необязательное поле: уникальны указанные значения.
 */
extern dec unique(target: ModelProperty, error: Model);

/**
 * Обратная связь «один ко многим» (только чтение): агрегаты aggregate, у которых поле field — id этого агрегата
 * (field: string, может быть необязательным — запись без значения ничья) или содержит его (field: string[]). В CEL — список агрегатов по имени name:
 * `@hasMany("homeworks", Homework, "childId")` у Child → `size(homeworks.filter(h, h.status == 'Overdue'))`.
 * Доступна в @filter и @project представлений, в @readGuard и в командах — только чтение, по состоянию до команды (@guard, when,
 * set, args у invokes, creates.set): «звёзд хватает» по заданиям ребёнка. Менять связанные — по-прежнему их командами (invokes).
 * Связи читаются и как поля значения: у элемента — `subTasks.exists(t, actor.id in t.unit.headIds)`, у связанного агрегата —
 * `kase.subTasks.filter(…)` (в правилах чтения, проверках, представлениях, @notify). В @derived и @invariant связей нет:
 * они вычисляются без хранилища.
 */
extern dec hasMany(target: Model, name: valueof string, aggregate: Model, field: valueof string);

/**
 * Ключ агрегата (@idKey; имя @key занято TypeSpec): какой id видит домен и что лежит первичным ключом в базе. В домене, API и событиях id — всегда строка.
 *   @idKey("uuid")                                        — id uuid первичным ключом, UUIDv7 выдаёт код; ссылки на агрегат — uuid
 *   @idKey("text", #{ column: "code" })                   — свой ключ-строка в колонке code, задаёт фабрика (= @ownKey("code"))
 *   @idKey("number", #{ column: "year" })                 — свой ключ-число (= @ownKey("year", "number"))
 *   @idKey("text", #{ column: "employee_id", surrogate: true }) — в базе id bigint identity и employee_id text UNIQUE;
 *       id домена — employee_id (задаёт фабрика), ссылки на агрегат — *_id bigint с внешним ключом, перевод делает хранилище
 *   @idKey("uuid", #{ surrogate: true })                  — UUIDv7 в external_uuid рядом с числовым ключом (= @externalId)
 * Без @idKey — по storage.keys: строка от IDs проекта или число из базы.
 */
extern dec idKey(target: Model, kind: valueof "text" | "number" | "uuid", options?: valueof unknown);

/**
 * Свой ключ: id агрегата задаёт модель (фабрика: @factory(#{ id: "input.code" })), а не база и не IDs.
 * @ownKey("code") — ключ-строка в колонке code; @ownKey("year", "number") — целое число в колонке year.
 * В домене, API и событиях id остаётся строкой. При storage.keys: bigint у такого агрегата нет автонумерации,
 * а @factory id и creates.id разрешены. Так устроены справочник (@dictionary — ключ code) и производственный
 * календарь при числовых ключах (@workCalendar — ключ year): им @ownKey писать не нужно.
 */
extern dec ownKey(target: Model, column: valueof string, kind?: valueof "text" | "number");

/**
 * Справочник: @dictionary("dict_case_type", Actor.Admin) — таблица и кто ведёт.
 * На модели: значения добавляет участник. Модель становится агрегатом (без @aggregate) со стандартными полями
 * id (код значения, в базе — code), status (Active | Inactive, в базе — is_active), title, sortOrder, description?,
 * validFrom?, validTo?; свои поля — полями модели. Команды Create<Имя>, Update<Имя>, Set<Имя>Active и представление
 * <Имя>List появляются сами; значения не удаляются.
 * На enum (системный справочник): коды — значения enum, названия — из @label; агрегат без команды создания;
 * строки создаёт схема базы, поля этого enum получают внешний ключ на справочник. Агрегат назван по таблице
 * (dict_case_kind -> DictCaseKind). Несколько enum с одной таблицей — один справочник, строки — объединение кодов.
 * fields — модель со своими полями системного справочника (string, int, boolean); значения — @dictionaryValue у значений enum;
 * их задаёт модель, приложение не меняет (поле с @editable — меняет: значение модели — начальное).
 * Строка справочника по значению enum — @ref с этим enum на поле или параметре команды: @ref(SubTaskType, "taskType") subTaskType: SubTaskType,
 * в CEL — taskType.olaDays (агрегат справочника строится сам, поэтому в @ref — enum). @label и описание этой модели (она может быть и пустой) — название и описание справочника.
 */
extern dec dictionary(target: Model | Enum, table: valueof string, by: EnumMember, fields?: Model);

/**
 * Подписи справочника (на той же модели или enum, что и @dictionary): title — название справочника (по умолчанию — @label модели
 * или enum, у системного справочника с fields — @label модели fields), create, update, active — подписи его команд
 * (по умолчанию «Добавить значение», «Исправить значение», «Действует / не действует»). Все ключи необязательны:
 * @dictionaryLabels(#{ title: "Роль сотрудника" }).
 */
extern dec dictionaryLabels(target: Model | Enum, labels: valueof unknown);

/** Значения своих полей системного справочника (fields в @dictionary) для значения enum: @dictionaryValue(#{ isTerminal: true }). */
extern dec dictionaryValue(target: EnumMember, values: valueof unknown);

/**
 * Своё поле системного справочника, которое ведёт приложение: @editable olaDays: int32 в модели fields.
 * Значение из @dictionaryValue — начальное (для новой строки); дальше его меняет команда Update<Справочник>,
 * и заполнение таблицы справочника (схема, миграции, тесты) его не перезаписывает. Без @editable поле задаёт только модель.
 */
extern dec editable(target: ModelProperty);

/**
 * Формат кода значения справочника (на модели с @dictionary): @codePattern("^[A-Za-z][A-Za-z0-9_]*$").
 * Create<Имя> с другим кодом — отказ DictionaryCodeInvalid.
 */
extern dec codePattern(target: Model, pattern: valueof string);

/**
 * Внешнее правило: логическая функция, которую модель вызывает, а реализует impl/ (Effects.Rules).
 *   @externalRule op extraValid(revision: string, status: CaseStatus, extra: Record<unknown>): boolean;
 * Только целиком в @guard: @guard("extraValid(self.revision, self.status, input.extra)", ExtraInvalid) — отказ с
 * пояснением от реализации (какое поле и почему). В сценарии — заглушка: given: { rules: { extraValid: false } }
 * (по умолчанию правило выполнено); в тестах — тоже заглушка, реализацию проверяют тесты impl/.
 */
extern dec externalRule(target: Operation);

/**
 * Номер для людей из последовательности: @number("КНО-{yyyy}-{seq:5}") на строковом поле — заполняется при создании агрегата,
 * в транзакции команды. {seq} — очередное число (в Postgres — sequence базы), {seq:5} — с нулями до 5 знаков, {yyyy} — год.
 * Номер не сбрасывается с новым годом. Уникальность — @unique на том же поле.
 */
extern dec number(target: ModelProperty, template: valueof string);

/**
 * Внешний идентификатор: id агрегата — UUIDv7 (генерируется в коде при создании), его получают другие системы.
 * При storage.keys: bigint в базе рядом с числовым ключом — колонка external_uuid; у агрегата без @externalId id — само число.
 * В сценарии и образце id пишется как у остальных — kno_case_1; UUID для симулятора и тестов выводится из числа.
 */
extern dec externalId(target: Model);

/**
 * Уникальность по нескольким полям и по условию: @uniqueBy(#["projectId", "incomingNo"], DuplicateIncoming, "self.status != 'Cancelled'") —
 * «одна действующая заявка на входящий номер в проекте». Условие — CEL по обязательным простым полям (переводится в SQL):
 * в Postgres — уникальный индекс (с WHERE — частичный), нарушение — эта ошибка модели; так же проверяют симулятор и хранилище в памяти.
 */
extern dec uniqueBy(target: Model, fields: valueof string[], error: Model, when?: valueof string);

/**
 * Инвариант, который проверяет и база: @check("no-self-link", "self.childId != self.parentId") — как @invariant в модели
 * и CHECK в Postgres. Выражение — CEL по обязательным простым полям (сравнения, in, &&, ||, !): иначе — @invariant.
 */
extern dec check(target: Model, id: valueof string, expr: valueof string);

/**
 * Индекс для поиска: @indexBy(#["deadline", "-registeredOn"]) — поля агрегата, "-поле" — по убыванию;
 * необязательное условие — частичный индекс: @indexBy(#["executorId"], "self.status == 'InProgress'").
 * Индекс по выражению, GIN и т. п. — SQL-дополнением (storage/*.sql).
 */
extern dec indexBy(target: Model, fields: valueof string[], when?: valueof string);

/**
 * Записи агрегата не удаляются (например, материалы дела): в Postgres — триггеры, запрещающие DELETE и TRUNCATE таблицы
 * агрегата (и из impl/, и вручную). Команды удаления в модели и так нет; запрет — в самой базе.
 * specscript evolve: добавление — миграция с триггерами; снятие — только по решению (next.yaml: allowDelete: [Агрегат]).
 */
extern dec noDelete(target: Model);

/**
 * Производственный календарь: агрегат года, id — год строкой ("2026"); его ведёт администратор обычными командами.
 * Поля: holidays: plainDate[] — нерабочие дни (праздники, переносы), workdays: plainDate[] — рабочие субботы и воскресенья;
 * остальные дни: понедельник–пятница — рабочие, суббота и воскресенье — нет.
 * В CEL команд (@guard, when, set, creates, args) и представлений (@guard, @filter, @project):
 *   addWorkDays(дата, n) — дата через n рабочих дней (n < 0 — раньше), workDaysBetween(a, b) — рабочих дней после a до b включительно;
 *   addWorkHours(момент, n) — момент через n рабочих часов, workHoursBetween(a, b) — полных рабочих часов от момента a до b
 *   (рабочий день — сутки 00:00–24:00 в поясе проекта, нерабочий — 0 часов).
 * Календаря на нужный год нет — команда отказывает ошибкой NoWorkCalendar (HTTP 422; в сценарии then: { error: NoWorkCalendar }).
 * В сценарии календарь — в given, как любой агрегат.
 */
extern dec workCalendar(target: Model);

/**
 * Участник команд — запись этого агрегата: actor.id (в сценарии — as:) — id сотрудника. Один на модель.
 * Модель знает, что `@effect("ownerId", "actor.id")` пишет ссылку на него: actor.id можно писать только в ссылку
 * на этот агрегат (check). Postgres-тесты сценариев заводят участника заготовкой — его может не быть в given.
 */
extern dec participant(target: Model);

/**
 * Кто читает агрегат по id (Service.Read<Агрегат>, HTTP GET /<агрегаты>/{id}). Роль не из списка — ActorNotAllowed (403).
 * Без @readBy и @noRead — читает любой внешний участник (как раньше).
 */
extern dec readBy(target: Model, ...actors: EnumMember[]);

/**
 * Условие чтения по id на CEL: self, его связи (@ref, @refs, @hasMany), actor (actor.id, actor.role). Можно несколько — все должны выполняться.
 * Ложно — NotFound (404): чужой агрегат неотличим от несуществующего.
 */
extern dec readGuard(target: Model, expr: valueof string);

/** Агрегат по id не читается снаружи: только представления. Service.Get<Агрегат> (без участника) — для impl. */
extern dec noRead(target: Model);

/** Доменное событие. */
extern dec event(target: Model);

/**
 * Уведомление участникам о событии: кому и о чём сообщить (правило бизнеса; тексты утверждает человек). Можно несколько.
 *   @notify(#{ to: "child.parentIds", text: "kid.name + ': сделано — ' + hw.title", link: "'/p/hw/' + event.homeworkId" })
 *   @event model StudentMarked { @ref(Homework, "hw") homeworkId: string; @ref(Child, "child") @ref(Account, "kid") childId: string; }
 * to — id участника (actor.id), необязательное поле (нет значения — нет получателя) или список id (пустые пропускаются); text — текст; необязательные: when — условие, link — куда ведёт,
 * key — ключ, по которому уведомление снимает @unnotify; class — класс уведомления (значение перечисления модели,
 * например NotificationClass.Critical): по нему доставка выбирает каналы (почта для критичных — impl/), в читаемом виде — колонка «Класс». Всё — CEL: event.<поле> — данные события, связи — агрегаты
 * по полям события с @ref (по состоянию ПОСЛЕ команды; необязательное поле — под has(event.<поле>)).
 * Уведомления пишутся в той же транзакции, что и изменения; участник читает свои — GET /notifications?after=<курсор>.
 * В сценарии — then: { notified: [{ to, text, link }] } (по порядку; [] — никому).
 */
extern dec notify(target: Model, opts: valueof unknown);

/**
 * Снять уведомления по событию: @unnotify(#{ key: "'msg:' + event.messageId" }) — все неснятые уведомления с таким key
 * (у @notify — тот же key) помечаются снятыми; получатель увидит это в GET /notifications (withdrawn: true).
 * Необязательное when — условие. В сценарии — then: { withdrawn: ["msg:m-1"] }.
 */
extern dec unnotify(target: Model, opts: valueof unknown);

// ---------- команды ----------

/** Интерфейс с командами агрегата. */
extern dec commands(target: Interface, aggregate: Model);

/** Кто может выполнять команду. */
extern dec by(target: Operation, ...actors: EnumMember[]);

/** Из каких состояний команда разрешена. */
extern dec from(target: Operation, ...states: EnumMember[]);

/** В какое состояние переводит (простая команда). */
extern dec to(target: Operation, state: EnumMember);

/** В этом состоянии команда запрещена с этой ошибкой. */
extern dec forbidden(target: Operation, state: EnumMember, error: Model);

/**
 * Условие на CEL; если ложно — ошибка. Можно несколько: проверяются сверху вниз. В CEL доступны self, связи, input — параметры команды
 * и actor.id — кто именно выполняет команду (в сценарии — `as:` рядом с `by:`), actor.role — его роль.
 * Необязательное поле — только после has() в том же выражении: has(self.f) && …, !has(self.f) || …, has(self.f) ? … : ….
 * Строки: trim(), lowerAscii(), lower() (Unicode), matches('литерал RE2'), startsWith/endsWith/contains, size() — в символах (README инструментов).
 */
extern dec guard(target: Operation, expr: valueof string, error: Model);

/**
 * Формальный эффект команды: поле self <- CEL (по состоянию до команды). Вместе с @branch — общий эффект всех веток
 * (set ветки для того же поля — важнее).
 */
extern dec effect(target: Operation, field: valueof string, expr: valueof string);

/** События, которые публикует команда. Вместе с @branch — общие события всех веток (перед событиями ветки). */
extern dec emits(target: Operation, ...events: Model[]);

/** Команда не меняет статус (вместо @to): в каждом статусе из @from он остаётся прежним. */
extern dec keepStatus(target: Operation);

/**
 * Команду запускает таймер. С opts проход генерируется (domain.RunTimers): #{ view: "<представление этого агрегата>",
 * every: "minute" | "hour" | "day", at?: "10:00" } — каждой записи из представления (от имени System) — эта команда;
 * every: "day" — раз в день в at по поясу проекта (по умолчанию 00:05), иначе — раз в минуту или час. Без opts проход пишет impl/.
 * Запись, которую успели изменить, отказывает проверкой — это не сбой; у команды нет обязательных параметров.
 */
extern dec timer(target: Operation, opts?: valueof unknown);

/** Команда вызывается только из других команд. */
extern dec internalCommand(target: Operation);

/**
 * HTTP команды делает impl/: команда есть в Service (матрица, сценарии — как у обычной), но сгенерированного
 * маршрута нет — свой обработчик в mux проекта на том же пути (POST /<агрегаты>/{id}/<команда>), например когда
 * вместе с командой приходит файл. В OpenAPI — операция с x-impl: true, «Кто может» и описанием из модели;
 * тело запроса и ответ — не описаны (их задаёт impl/).
 */
extern dec httpImpl(target: Operation);

/**
 * Фабрика: команда создаёт агрегат своего вида — существующий не нужен (self нет, нет @from).
 * Статус — из @to или to ветки, иначе @initial. Поля — set в @branch / @effect (CEL по input, actor и связям параметров:
 * `@ref(Child, "child") childId: string`). opts: { id?: CEL } — id нового агрегата; нет — выдаёт IDs
 * (в сценариях и тестах — «<агрегат в нижнем регистре>-new», например account-new).
 * creates в ветке фабрики видит self — новый агрегат после set: `creates: #{ aggregate: "Child", id: "self.id", ... }`.
 * invokes в ветке фабрики — по связи параметра (@ref на параметре; связей самого агрегата у фабрики нет), when и args видят
 * self после set: `invokes: #[#{ command: "company.AttachClientUser", when: "has(input.companyId)", args: #{ userId: "self.id" } }]`.
 * Вызов — в той же транзакции после записи нового агрегата (self.id — настоящий, и ключ из базы): вызванная команда может
 * сослаться на него; события вызванных — перед событиями нового агрегата. invokesEach у фабрики нет.
 * Если агрегат с таким id уже есть — AlreadyExists (HTTP 409). HTTP: POST /<агрегаты> → 201 + Location.
 */
extern dec factory(target: Operation, opts?: valueof unknown);

/** Команда меняет несколько агрегатов в одной транзакции. */
extern dec transactional(target: Operation);

/**
 * Команда создаёт агрегат. opts: { link?, backlink?, copy?, set?, id?, emits? } — emits: события о созданном агрегате;
 * link — поле нового агрегата со ссылкой на этот; backlink — поле этого агрегата, куда записывается id нового
 * (поле-список — дополняется); id — CEL: id нового (например "self.id" — тот же, что у этого агрегата).
 */
extern dec creates(target: Operation, aggregate: Model, state: EnumMember, opts: valueof unknown);

/**
 * Ветка команды. Ветки проверяются сверху вниз, срабатывает первая подходящая.
 * opts: { when?, to, emits, set?: { поле: CEL }, invokes?: "связь.Команда" | [{ command: "связь.Команда", args? }], args?: { параметр: CEL },
 *         invokesEach?: { command: "связь.Команда", when?, args? } (или список таких) — команда каждого из связи @refs или @hasMany; в when
 *           (каким из них) и args — item, текущий агрегат. Короче: invokesEach: "связь.Команда" (без условия и параметров),
 *         creates?: { aggregate, status, link?, backlink?, copy?, set?, id?, emits? } }
 * emits — события о самом агрегате, creates.emits — о созданном. Поля события заполняются по имени:
 * <агрегат>Id — ID, иначе поле агрегата после команды (в том числе вычисляемое), иначе параметр команды.
 * set — формальные эффекты: значения считаются по состоянию ДО команды и записываются в self.
 * Очистить необязательное поле — "null" («нет значения»): set: #{ homeworkId: "null" }; у обязательного поля — ошибка.
 * Литерал структуры — по типу поля: attachments: "self.attachments + [{'id': input.fileId, 'name': input.name}]".
 * invokes — команда связанного агрегата (связь поля или @ref-параметра; у фабрики — только @ref-параметра) в той же транзакции; списком — несколько
 * по порядку: invokes: #[#{ command: "stage.Count" }, #{ command: "kid.Notify", args: #{ text: "self.title" } }].
 * Вызов по условию — when у вызова (по состоянию ДО команды; у фабрики — по новому агрегату после set): независимые «если» не размножают ветки:
 *   invokes: #[#{ command: "child.RemoveFromStage", when: "self.published", args: #{ homeworkId: "self.id" } },
 *              #{ command: "school.HomeworkDeleted", when: "has(self.schoolTaskId)" }]
 * Необязательная связь — когда when ветки или вызова гарантирует значение: has(...) условием через &&.
 * creates по условию — when у creates (тоже по состоянию ДО команды): creates: #{ when: "self.published", aggregate: … }.
 * Несколько созданных — списком, по порядку записи, в той же транзакции; у каждого свои when, set, link, backlink, emits:
 *   creates: #[#{ aggregate: "AnswerDispatch", … }, #{ when: "self.kind == 'PNO'", aggregate: "CbNoticeTask", … }].
 * Имя у созданного — as: следующие creates ветки читают его (set, id, when): #[#{ as: "risk", aggregate: "Risk", … },
 *   #{ aggregate: "Deviation", set: #{ riskId: "risk.id" } }]; только созданного раньше и без when (иначе его может не быть).
 * Один вид несколько раз в ветке — у каждого имя (в сценарии then.created: Вид: [ … ] по порядку создания).
 * @creates на команде вместе с @branch — создаётся в каждой ветке, перед собственными creates ветки.
 */
extern dec branch(target: Operation, opts: valueof unknown);

// ---------- ограничения параметров команды и представления ----------
// У представления — так же: до @guard и @filter. На поле модели или события эти декораторы — ошибка (там они не действуют).
// Проверки ввода — на самом параметре, а не в общем списке @guard: в читаемом виде они рядом с параметром,
// в OpenAPI — ограничения схемы (клиент может проверить до отправки). Нарушение — указанная ошибка модели.
// Проверяются ДО @guard (сначала форма ввода, потом правила бизнеса), по порядку параметров.
// Необязательный параметр проверяется, только если передан.

/** Не пусто: строка — есть символы кроме пробелов по краям (trim), список — есть элементы. */
extern dec nonEmpty(target: ModelProperty, error: Model);
/** Не больше n: число — значение, строка — символов, список — элементов. */
extern dec atMost(target: ModelProperty, n: valueof int64, error: Model);
/** Не меньше n: число — значение, строка — символов, список — элементов. */
extern dec atLeast(target: ModelProperty, n: valueof int64, error: Model);
/** Соответствует регулярному выражению RE2 (целиком — пишите ^…$); у списка строк — каждый элемент. */
extern dec matches(target: ModelProperty, pattern: valueof string, error: Model);
/** Одно из значений (строки или целые); у параметра-перечисления — его значения: @oneOf(#[Actor.Parent, Actor.Student], BadRole). */
extern dec oneOf(target: ModelProperty, values: valueof unknown, error: Model);

// Нормализация строкового параметра ДО всех проверок: дальше (ограничения, @guard, when, set, события) input.<имя> —
// уже нормализованный. Несколько — по порядку записи: @trim @lowerAscii login: string.
/** Убрать пробельные символы по краям (как trim() в CEL). */
extern dec trim(target: ModelProperty);
/** Привести A–Z к нижнему регистру (как lowerAscii() в CEL). */
extern dec lowerAscii(target: ModelProperty);

/** Привести к нижнему регистру по Unicode, кириллица тоже (как lower() в CEL). */
extern dec lower(target: ModelProperty);

// ---------- числа с фиксированной точкой ----------

/**
 * Целое с фиксированной точкой: хранится целое, значение — оно × 10^-n. @scale(2) tons: int64 — 6000 = 60,00 т.
 * Поле агрегата, события, проекции или строки сводки, параметр команды или представления; только int64, int32, int16; n — от 1 до 6.
 * Меняется только представление: Go, база, JSON API и CEL работают с целым (в CEL `self.tons >= 100` значит 1,00 т;
 * `tons = wagons * norm * 100`). Читаемый вид показывает «60,00»; OpenAPI и AsyncAPI — integer с x-scale: n.
 * В сценариях — целым (6000) или записью с запятой или точкой: "60,00", 60.00, "60.5" (знаков после запятой — не больше n).
 * Сменить или убрать n у существующего поля — несовместимое изменение API (смысл чисел другой); добавить — совместимое.
 */
extern dec scale(target: ModelProperty, n: valueof int32);

// ---------- представления ----------

/**
 * Интерфейс с представлениями агрегата: именованные выборки только для чтения.
 * Операция — представление: параметры — то, что передаёт клиент; результат — агрегаты целиком (`: Homework[]`).
 * На операции: @by, @guard (проверка участника до выборки), @filter, @orderBy, @label и описание.
 *
 * В @guard доступны input, actor и связи по параметрам (`@ref(Child, "child") childId: string` — в CEL `child`);
 * self нет. В @filter — self (очередной агрегат), его связи (как в командах: child.* по self.childId), input, actor.
 * Связи параметров в @filter не видны: там `child` — связь самого агрегата.
 */
extern dec views(target: Interface, aggregate: Model);

/**
 * Какие агрегаты показывает представление — условие на CEL (bool). Нет @filter — все.
 * Postgres проверяет условие сам (WHERE): сравнения полей, has(self.поле), in [..] и in input.список, startsWith / endsWith /
 * contains, lower() (без учёта регистра, Unicode), ключи набора значений (self.extra.ключ, self.extra[k], k in self.extra),
 * x in self.список (массив, таблица списка, членство), условия по связанному агрегату (ссылка — EXISTS);
 * части без self (input, actor, now, has(input.x)) считает Go и передаёт параметром — так необязательные фильтры
 * `(!has(input.status) || self.status == input.status)` и права `self.executorId == actor.id` работают в базе.
 * Что не переводится (макросы exists/all, функции дат над полями) — проверяет только Go; всё условие целиком всегда
 * проверяется в Go, поэтому результат в памяти и в Postgres одинаковый.
 */
extern dec filter(target: Operation, expr: valueof string);

/**
 * Проекция: результат представления — не агрегат, а модель (`: Journey[]`), поля которой считаются CEL
 * по self, его связям (@ref, @refs, @hasMany), input и actor: #{ поле: "CEL", ... }. Структура внутри — литерал
 * словаря по типу поля: `self.stages.map(s, {'n': s.n, 'text': s.text})` в поле JourneyStage[].
 * Необязательные поля можно не указывать. Порядок (@orderBy) — по полям агрегата, до проекции.
 */
extern dec project(target: Operation, fields: valueof unknown);

/** Порядок: поля агрегата по возрастанию, "-поле" — по убыванию; необязательное поле — пустые в конце. Последний ключ всегда id. */
extern dec orderBy(target: Operation, ...fields: valueof string[]);

/**
 * Постраничная выдача: не больше size записей за раз (по умолчанию 50), клиент может попросить до max (500).
 * Параметры запроса — after (курсор: после какой записи, из прошлого ответа) и limit; ответ — { items, cursor },
 * cursor пустой — дальше записей нет. Порядок — @orderBy и id; в Postgres — ORDER BY … LIMIT с условием «после курсора».
 * В сценарии: query: { Вид: {…}, by, limit: 2, after: case_3 } (after — id последней записи прошлой страницы),
 * then: { ids: [...], more: true } (more — есть ли следующая страница).
 */
extern dec page(target: Operation, size?: valueof int32, max?: valueof int32);

/**
 * Сортировка по выбору клиента (у представления со страницами, @page): поля, по которым можно сортировать —
 * @sortable("registeredOn", "deadline", "number"). Параметр запроса sort — "deadline", "-deadline" (по убыванию), несколько —
 * через запятую; нет — порядок @orderBy; поле не из списка — 400. Последний ключ — всегда id; пустые — в конце.
 * Курсор страницы помнит порядок: с другим sort — 400 («начните с первой страницы»). В сценарии — query: { …, sort: "-deadline" }.
 */
extern dec sortable(target: Operation, ...fields: valueof string[]);

/**
 * Сводка: представление считает строки по группам (вместо списка агрегатов) — результат — список модели строки:
 * @groupBy("deal.buyerId", "q=quarter(deal.tradingDay)") @totals(#{ margin: "sum(self.tons * marginPerTon)" }) MarginByBuyer(…): Row[].
 * Ключ — поле агрегата, выражение над записью, её правилами (@rule) и связями (цепочки: deal.product, ?:), или отрезок даты или
 * момента в поясе проекта: day ("2026-11-30"), month ("2026-11"), year (2026), week (ISO: "2026-W05"), quarter ("2026-Q1").
 * Имя ключа — "имя=выражение"; без него — имя поля, функции или последнего звена. Отбор и права — как у представления.
 * Ключи — поля, итоги — от полей, @filter целиком в SQL — сводка в базе (GROUP BY); иначе отбор — в базе, связи — пачкой,
 * остальное — Go (результат тот же). В сценарии — then: { rows: [{ kind: PNO, month: "2026-11", cases: 3 }] }.
 */
extern dec groupBy(target: Operation, ...keys: valueof string[]);

/**
 * Итоги сводки (@groupBy): #{ имя: "count()" | "count(условие)" | "sum(выражение)" | "min(…)" | "max(…)" | "avg(…)"
 * | "avgWeighted(значение, вес)" } — выражение над записью, правилами и связями (целое): количество, количество по условию,
 * сумма, наименьшее, наибольшее, среднее, среднее взвешенное (Σ значение × вес / Σ вес). Пустые не считаются; сумма без
 * значений — 0, остальное — пусто (поле строки необязательное). Средние — с точностью поля строки (@scale), половина — от нуля.
 */
extern dec totals(target: Operation, totals: valueof unknown);

/**
 * Счётчик представления: GET <путь представления>/count -> { count } — сколько записей подходит (без страниц),
 * Service.<Вид>Count. В Postgres — count(*) с тем же условием, если оно целиком переводится в SQL, иначе — подсчёт в Go.
 */
extern dec count(target: Operation);
