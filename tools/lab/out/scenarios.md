<!-- Сгенерировано из spec/*.scenarios.yaml и модели (названия — @label). Не редактировать. -->

# Сценарии

Бизнес-сценарии — источник истины для поведения: 75, из них отказов 15. Каждый — «Дано / Когда / Тогда»; по ним проверяются симулятор модели и сгенерированный код. Описание модели — [model.md](model.md).

<a id="содержание"></a>

## Содержание

- [1. Заявки с числовыми ключами](#ch-case) (75, из них отказов 15)
   - [1.1. Основное](#ch-case-main) (75, из них отказов 15)

<a id="ch-case"></a>

## 1. Заявки с числовыми ключами

*Источник: `spec/case.scenarios.yaml`*

- **1.1. Основное**
   - [1.1.1. Открыть заявку — id выдаёт код (UUID)](#sc-open-ok)
   - [1.1.2. Подзадача — id выдаёт база (число), ссылка на заявку — по её UUID](#sc-add-task-ok)
   - [1.1.3. Закрыть — новые подзадачи отменяются; момент закрытия — время команды](#sc-close-ok)
   - [1.1.4. Предыдущая заявка открыта — отказ](#sc-close-previous-open) — отказ «CaseNotOpen»
   - [1.1.5. Завершить подзадачу открытой заявки](#sc-finish-ok)
   - [1.1.6. Заявка закрыта — отказ](#sc-finish-closed) — отказ «CaseNotOpen»
   - [1.1.7. Создать подразделение](#sc-unit-create)
   - [1.1.8. Подзадачи заявки](#sc-tasks-of-case)
   - [1.1.9. Заявки подразделения](#sc-cases-of-unit)
   - [1.1.10. (проверка инструмента) нечисловой id отклоняется](#sc-given-bad-id)
   - [1.1.11. Добавить значение справочника — код задаёт сотрудник](#sc-dict-create)
   - [1.1.12. Такой код уже есть — отказ](#sc-dict-create-dup) — отказ «AlreadyExists»
   - [1.1.13. Изменить значение (и неактивное тоже)](#sc-dict-update)
   - [1.1.14. Сделать неактивным](#sc-dict-deactivate)
   - [1.1.15. Список значений — по порядку, затем по коду](#sc-dict-list)
   - [1.1.16. Системный справочник — значения есть сразу](#sc-sysdict-list)
   - [1.1.17. У системного значения меняется название и порядок](#sc-sysdict-update)
   - [1.1.18. Системное значение отключается и включается](#sc-sysdict-deactivate)
   - [1.1.19. Код не по формату — отказ](#sc-dict-bad-code) — отказ «DictionaryCodeInvalid»
   - [1.1.20. «Действует по» раньше «действует с» — отказ](#sc-dict-bad-period) — отказ «DictionaryPeriodInvalid»
   - [1.1.21. Общий справочник каналов — объединение кодов двух перечислений](#sc-channel-list)
   - [1.1.22. Свой ключ-строка — код задаёт сотрудник](#sc-own-region)
   - [1.1.23. Свой ключ-число — год; ссылки на регион и прошлый период](#sc-own-period)
   - [1.1.24. Период этого года уже есть — отказ](#sc-own-period-dup) — отказ «AlreadyExists»
   - [1.1.25. Команда по своему ключу и связь на агрегат того же вида](#sc-own-period-rename)
   - [1.1.26. Периоды региона](#sc-own-periods-of-region)
   - [1.1.27. Заявка ссылается на подзадачу, подзадача — на заявку](#sc-l34-cycle)
   - [1.1.28. Подзадача ссылается на заявку, которой нет в given](#sc-l34-dangling)
   - [1.1.29. Две подзадачи одной заявки, сама заявка — после них](#sc-l34-dangling-then-given)
   - [1.1.30. Номера заявок из given заняты — новая получает следующий](#sc-l34-number-next)
   - [1.1.31. Такая заявка подразделения уже есть — отказ (длинное имя индекса)](#sc-l34-duplicate) — отказ «DuplicateCase»
   - [1.1.32. Подзадача получает тип заявки — значения справочника в given нет](#sc-l35-dict-copy)
   - [1.1.33. Повтор — фабрика создаёт связь, если указано предыдущее обращение](#sc-l36-repeat)
   - [1.1.34. Без предыдущего обращения связи нет](#sc-l36-no-repeat)
   - [1.1.35. Сотрудник — ключ задаёт фабрика (табельный номер)](#sc-key-staff-create)
   - [1.1.36. Совет — UUID выдаёт код](#sc-key-board-create)
   - [1.1.37. Эксперт совета — ссылка на сотрудника в членстве; сотрудника из образца нет в given](#sc-key-board-add-expert)
   - [1.1.38. Советы эксперта](#sc-key-boards-of-expert)
   - [1.1.39. Заявка ссылается на совет (UUID) и на сотрудника (суррогатный ключ)](#sc-key-case-refs)
   - [1.1.40. Момент закрытия — время команды (в поясе сценария)](#sc-time-close-at)
   - [1.1.41. Срок — конец дня через 15 дней по Москве](#sc-time-deadline)
   - [1.1.42. Просроченные — срок раньше времени запроса](#sc-time-overdue)
   - [1.1.43. Закрытые с момента — параметр-момент с поясом](#sc-time-closed-since)
   - [1.1.44. Настраиваемые поля — слияние, null удаляет ключ](#sc-extra-update)
   - [1.1.45. Профиль полей не выполнен — отказ (заглушка внешнего правила)](#sc-extra-invalid) — отказ «ExtraInvalid»
   - [1.1.46. Отбор по «системному» ключу настраиваемых полей](#sc-extra-high-priority)
   - [1.1.47. Участник берёт заявку себе — сотрудника нет в given](#sc-l44-take)
   - [1.1.48. Отдать заявку сотруднику из параметра — его нет в given](#sc-l44-give)
   - [1.1.49. Срок подзадачи — конец дня по Москве, а не дата из параметра](#sc-l46-create-set)
   - [1.1.50. Момент в элементах проекции — в любом поясе](#sc-l46-items-moment)
   - [1.1.51. Срочное замечание создаёт подзадачу](#sc-l46-remark-urgent)
   - [1.1.52. Обычное замечание — без подзадачи](#sc-l46-remark-plain)
   - [1.1.53. Закрытую больше 30 дней назад заявку можно перенести в архив](#sc-l47-archive)
   - [1.1.54. Раньше 30 дней после закрытия — в архив нельзя](#sc-l47-too-early) — отказ «TooEarlyToArchive»
   - [1.1.55. Эскалация связанной заявки — подзадача и связь с прежней](#sc-l49-escalate-linked)
   - [1.1.56. Эскалация без прежней заявки — только подзадача (общий @creates — в каждой ветке)](#sc-l49-escalate)
   - [1.1.57. Список созданных — подзадача и связь, по порядку](#sc-l49-split-linked)
   - [1.1.58. Список созданных — связь по условию не создаётся](#sc-l49-split)
   - [1.1.59. Каналы ответа — список значений, по порядку](#sc-l48-channels)
   - [1.1.60. Вид заявки — только на уровень не ниже (уровни из справочника)](#sc-l50-kind-up)
   - [1.1.61. Ниже по уровню — нельзя](#sc-l50-kind-down) — отказ «KindLevelDown»
   - [1.1.62. Уровень, изменённый администратором, действует в правилах](#sc-l50-kind-edited-level)
   - [1.1.63. Работа и её проверка — проверка ссылается на работу, созданную в той же ветке](#sc-l51-plan)
   - [1.1.64. Уровень вне диапазона smallint — отказ ввода](#sc-l54-level-range) — отказ «InvalidInput»
   - [1.1.65. Внешнее правило по всей заявке не выполнено — отказ](#sc-l55-fields-missing) — отказ «FieldsMissing»
   - [1.1.66. Новое название — в заявку, прежнее — в заметки подзадач (всё по состоянию до команды)](#sc-l57-retitle)
   - [1.1.67. Настраиваемое поле с ключом, занятым полем модели, — отказ](#sc-l56-extra-reserved) — отказ «InvalidInput»
   - [1.1.68. Два @creates — создаются оба, по порядку](#sc-l59-fork)
   - [1.1.69. Продление — за рабочий день до срока; срок +10 рабочих дней](#sc-l61-extension)
   - [1.1.70. В последний рабочий день продлить нельзя](#sc-l61-extension-late) — отказ «ExtensionTooLate»
   - [1.1.71. Календарь года — даты и целые колонками-массивами, по порядку](#sc-l65-publish-year)
   - [1.1.72. Проверка заявки — одна на заявку](#sc-l66-start-review)
   - [1.1.73. Вторую проверку той же заявки не начать](#sc-l66-start-review-twice) — отказ «ReviewExists»
   - [1.1.74. Завершить проверку](#sc-l66-finish-review)
   - [1.1.75. Завершённые проверки](#sc-l66-reviews-done)

<a id="ch-case-main"></a>

### 1.1. Основное

<a id="sc-open-ok"></a>

#### 1.1.1. Открыть заявку — id выдаёт код (UUID)

```
Дано:   unit «Active»
Когда:  Clerk — Open { title: Новая, unitId: unit_5, unitIds: [unit_5], tags: [срочно; банк], kind: Жалоба, inChannel: Портал, outChannel: СМС }
Тогда:  создан: заявка «Open» { номер: КНО-2026-00001, название: Новая, unitId: unit_5, unitIds: [unit_5], tags: [срочно; банк] }
        + событие «CaseOpened»
```

<a id="sc-add-task-ok"></a>

#### 1.1.2. Подзадача — id выдаёт база (число), ссылка на заявку — по её UUID

```
Дано:   заявка «Open»
Когда:  Clerk — AddTask { note: позвонить, dueOn: 2026-11-20 }
Тогда:  создан: task «New» { id: task_1, caseId: case_1, note: позвонить }
        + событие «TaskAdded» { заявка: case_1, вывод: позвонить }
        + уведомление case_1: «Подзадача: позвонить»
```

<a id="sc-close-ok"></a>

#### 1.1.3. Закрыть — новые подзадачи отменяются; момент закрытия — время команды

```
Дано:   заявка «Open»
        task «New» { id: task_11 }
        task «Done» { id: task_12 }
Когда:  Clerk — Close
Тогда:  заявка «Closed»
        + task «Cancelled» { id: task_11 }
        + task «Done» { id: task_12 }
        + событие «TaskCancelled»
        + событие «CaseClosed»
```

<a id="sc-close-previous-open"></a>

#### 1.1.4. Предыдущая заявка открыта — отказ · отказ

```
Дано:   заявка «Open» { previousId: case_2 }
        заявка «Open» { id: case_2 }
Когда:  Clerk — Close (case_1)
Тогда:  отказ «CaseNotOpen»
```

<a id="sc-finish-ok"></a>

#### 1.1.5. Завершить подзадачу открытой заявки

```
Дано:   заявка «Open»
        task «New»
Когда:  Clerk — Finish
Тогда:  task «Done»
```

<a id="sc-finish-closed"></a>

#### 1.1.6. Заявка закрыта — отказ · отказ

```
Дано:   заявка «Closed»
        task «New»
Когда:  Clerk — Finish
Тогда:  отказ «CaseNotOpen»
```

<a id="sc-unit-create"></a>

#### 1.1.7. Создать подразделение

```
Дано:   ничего
Когда:  Clerk — CreateUnit { name: Новый }
Тогда:  создан: unit «Active» { name: Новый }
```

<a id="sc-tasks-of-case"></a>

#### 1.1.8. Подзадачи заявки

```
Дано:   заявка «Open»
        заявка «Open» { id: case_2 }
        task «New» { id: task_11, note: б }
        task «New» { id: task_12, note: а }
        task «New» { id: task_13, caseId: case_2 }
Когда:  Clerk смотрит «TasksOfCase» { caseId: case_1 }
Тогда:  task: task_12, task_11 (по порядку)
```

<a id="sc-cases-of-unit"></a>

#### 1.1.9. Заявки подразделения

```
Дано:   unit «Active»
        заявка «Open» { unitId: unit_5, unitIds: [unit_5] }
        заявка «Open» { id: case_2 }
Когда:  Clerk смотрит «CasesOfUnit» { unitId: 5 }
Тогда:  заявка: case_1 (по порядку)
```

<a id="sc-given-bad-id"></a>

#### 1.1.10. (проверка инструмента) нечисловой id отклоняется

```
Дано:   task «New» { id: task_13 }
        заявка «Open»
Когда:  Clerk — Finish (task_13)
Тогда:  task «Done»
```

<a id="sc-dict-create"></a>

#### 1.1.11. Добавить значение справочника — код задаёт сотрудник

```
Дано:   ничего
Когда:  Clerk — CreateCaseType { code:  complaint , title: Жалоба, sortOrder: 2, region: Москва }
Тогда:  создан: casetype «действует» { код: complaint, название: Жалоба, порядок: 2, регион: Москва }
```

<a id="sc-dict-create-dup"></a>

#### 1.1.12. Такой код уже есть — отказ · отказ

```
Дано:   casetype «действует» { код: complaint }
Когда:  Clerk — CreateCaseType { code: complaint, title: Жалоба, sortOrder: 2 }
Тогда:  отказ «AlreadyExists»
```

<a id="sc-dict-update"></a>

#### 1.1.13. Изменить значение (и неактивное тоже)

```
Дано:   casetype «не действует» { код: complaint, регион: Москва }
Когда:  Clerk — UpdateCaseType { title: Жалоба клиента, sortOrder: 5, validFrom: 2026-01-01 }
Тогда:  casetype «не действует» { название: Жалоба клиента, порядок: 5, действует с: 2026-01-01, регион: — }
```

<a id="sc-dict-deactivate"></a>

#### 1.1.14. Сделать неактивным

```
Дано:   casetype «действует» { код: complaint }
Когда:  Clerk — SetCaseTypeActive { active: нет }
Тогда:  casetype «не действует»
```

<a id="sc-dict-list"></a>

#### 1.1.15. Список значений — по порядку, затем по коду

```
Дано:   casetype «действует» { код: b, порядок: 2 }
        casetype «не действует» { код: a, порядок: 2 }
        casetype «действует» { код: c, порядок: 1 }
Когда:  System смотрит «CaseTypeList»
Тогда:  casetype: c, a, b (по порядку)
```

<a id="sc-sysdict-list"></a>

#### 1.1.16. Системный справочник — значения есть сразу

```
Дано:   ничего
Когда:  Clerk смотрит «DictCaseKindList»
Тогда:  dictcasekind: Complaint, Request (по порядку)
```

<a id="sc-sysdict-update"></a>

#### 1.1.17. У системного значения меняется название и порядок

```
Дано:   dictcasekind «действует» { код: Complaint, название: Жалоба, порядок: 1, внешний контроль: да, level: 2 }
Когда:  Clerk — UpdateDictCaseKind (Complaint) { title: Претензия, sortOrder: 9, level: 4 }
Тогда:  dictcasekind «действует» { код: Complaint, название: Претензия, порядок: 9, внешний контроль: да, level: 4 }
```

<a id="sc-sysdict-deactivate"></a>

#### 1.1.18. Системное значение отключается и включается

```
Дано:   dictcasekind «не действует» { код: Request, название: Запрос, порядок: 2 }
Когда:  Clerk — SetDictCaseKindActive (Request) { active: да }
Тогда:  dictcasekind «действует» { код: Request }
```

<a id="sc-dict-bad-code"></a>

#### 1.1.19. Код не по формату — отказ · отказ

```
Дано:   ничего
Когда:  Clerk — CreateCaseType { code: Жалоба 1, title: Жалоба, sortOrder: 2 }
Тогда:  отказ «DictionaryCodeInvalid»
```

<a id="sc-dict-bad-period"></a>

#### 1.1.20. «Действует по» раньше «действует с» — отказ · отказ

```
Дано:   casetype «действует» { код: complaint }
Когда:  Clerk — UpdateCaseType { title: Жалоба, sortOrder: 2, validFrom: 2026-05-01, validTo: 2026-01-01 }
Тогда:  отказ «DictionaryPeriodInvalid»
```

<a id="sc-channel-list"></a>

#### 1.1.21. Общий справочник каналов — объединение кодов двух перечислений

```
Дано:   ничего
Когда:  Clerk смотрит «DictChannelList»
Тогда:  канал: Mail, Portal, Sms (по порядку)
```

<a id="sc-own-region"></a>

#### 1.1.22. Свой ключ-строка — код задаёт сотрудник

```
Дано:   ничего
Когда:  Clerk — CreateRegion { code: spb, name: Петербург }
Тогда:  создан: region «Active» { id: spb, name: Петербург }
```

<a id="sc-own-period"></a>

#### 1.1.23. Свой ключ-число — год; ссылки на регион и прошлый период

```
Дано:   region «Active»
        period «Active»
Когда:  Clerk — OpenPeriod { year: 2027, note: следующий, regionId: msk, previousId: period_2026 }
Тогда:  создан: period «Active» { id: period_2027, note: следующий, regionId: msk, previousId: period_2026 }
```

<a id="sc-own-period-dup"></a>

#### 1.1.24. Период этого года уже есть — отказ · отказ

```
Дано:   period «Active»
Когда:  Clerk — OpenPeriod { year: 2026, note: ещё раз }
Тогда:  отказ «AlreadyExists»
```

<a id="sc-own-period-rename"></a>

#### 1.1.25. Команда по своему ключу и связь на агрегат того же вида

```
Дано:   period «Active» { previousId: period_2025 }
        period «Active» { id: period_2025, regionId: — }
Когда:  Clerk — RenamePeriod (period_2026) { note: новый }
Тогда:  period { id: period_2026, note: новый }
```

<a id="sc-own-periods-of-region"></a>

#### 1.1.26. Периоды региона

```
Дано:   region «Active»
        period «Active»
        period «Active» { id: period_2025, regionId: — }
Когда:  Clerk смотрит «PeriodsOfRegion» { regionId: msk }
Тогда:  period: period_2026 (по порядку)
```

<a id="sc-l34-cycle"></a>

#### 1.1.27. Заявка ссылается на подзадачу, подзадача — на заявку

```
Дано:   task «New» { id: task_11, caseId: case_1 }
        заявка «Open» { lastTaskId: task_11 }
Когда:  Clerk — Finish
Тогда:  task «Done» { caseId: case_1 }
        + заявка «Open» { lastTaskId: task_11 }
```

<a id="sc-l34-dangling"></a>

#### 1.1.28. Подзадача ссылается на заявку, которой нет в given

```
Дано:   task «New» { id: task_11, caseId: case_9 }
Когда:  System — Cancel
Тогда:  task «Cancelled» { caseId: case_9 }
        + событие «TaskCancelled»
```

<a id="sc-l34-dangling-then-given"></a>

#### 1.1.29. Две подзадачи одной заявки, сама заявка — после них

```
Дано:   task «New» { id: task_11, caseId: case_2 }
        task «New» { id: task_12, caseId: case_2 }
        заявка «Open» { id: case_2, название: Вторая }
        заявка «Closed» { id: case_3 }
Когда:  Clerk — Finish (task_12)
Тогда:  task «Done» { id: task_12 }
        + заявка «Open» { id: case_2, название: Вторая, номер: КНО-2026-00002 }
```

<a id="sc-l34-number-next"></a>

#### 1.1.30. Номера заявок из given заняты — новая получает следующий

```
Дано:   unit «Active»
        заявка «Open»
        заявка «Open» { id: case_2 }
Когда:  Clerk — Open { title: Третья, unitIds: [], tags: [], kind: Запрос, inChannel: Почта }
Тогда:  создан: заявка «Open» { id: case_3, название: Третья }
        + событие «CaseOpened»
```

<a id="sc-l34-duplicate"></a>

#### 1.1.31. Такая заявка подразделения уже есть — отказ (длинное имя индекса) · отказ

```
Дано:   unit «Active»
        заявка «Open» { название: Дубль, unitId: unit_5 }
Когда:  Clerk — Open { title: Дубль, unitId: unit_5, unitIds: [], tags: [], kind: Запрос, inChannel: Почта }
Тогда:  отказ «DuplicateCase»
```

<a id="sc-l35-dict-copy"></a>

#### 1.1.32. Подзадача получает тип заявки — значения справочника в given нет

```
Дано:   заявка «Open» { caseTypeCode: complaint }
Когда:  Clerk — AddTask { note: позвонить, dueOn: 2026-11-20 }
Тогда:  создан: task «New» { caseId: case_1, caseTypeCode: complaint }
        + событие «TaskAdded»
```

<a id="sc-l36-repeat"></a>

#### 1.1.33. Повтор — фабрика создаёт связь, если указано предыдущее обращение

```
Дано:   unit «Active»
        заявка «Closed» { id: case_5 }
Когда:  Clerk — Open { title: Повтор, unitIds: [], tags: [], kind: Запрос, inChannel: Почта, previousId: case_5 }
Тогда:  создан: заявка «Open» { id: case_6, previousId: case_5 }
        + создан: link «Active» { id: link_1, childCaseId: case_6, parentCaseId: case_5 }
        + событие «CaseOpened»
```

<a id="sc-l36-no-repeat"></a>

#### 1.1.34. Без предыдущего обращения связи нет

```
Дано:   unit «Active»
Когда:  Clerk — Open { title: Первая, unitIds: [], tags: [], kind: Запрос, inChannel: Почта }
Тогда:  создан: заявка «Open» { id: case_1 }
        + событие «CaseOpened»
```

<a id="sc-key-staff-create"></a>

#### 1.1.35. Сотрудник — ключ задаёт фабрика (табельный номер)

```
Дано:   ничего
Когда:  Clerk — CreateStaff { code: exp-7, name: Петров }
Тогда:  создан: staff «Active» { id: exp-7, name: Петров }
```

<a id="sc-key-board-create"></a>

#### 1.1.36. Совет — UUID выдаёт код

```
Дано:   ничего
Когда:  Clerk — CreateBoard { name: Новый }
Тогда:  создан: board «Open» { id: board_1, name: Новый, expertIds: [] }
```

<a id="sc-key-board-add-expert"></a>

#### 1.1.37. Эксперт совета — ссылка на сотрудника в членстве; сотрудника из образца нет в given

```
Дано:   staff «Active» { id: exp-2, name: Сидоров }
        board «Open»
Когда:  Clerk — AddExpert { staffId: exp-2 }
Тогда:  board { expertIds: [exp-1; exp-2] }
```

<a id="sc-key-boards-of-expert"></a>

#### 1.1.38. Советы эксперта

```
Дано:   board «Open»
        board «Open» { id: board_2, expertIds: [exp-3] }
Когда:  Clerk смотрит «BoardsOfExpert» { staffId: exp-3 }
Тогда:  board: board_2 (по порядку)
```

<a id="sc-key-case-refs"></a>

#### 1.1.39. Заявка ссылается на совет (UUID) и на сотрудника (суррогатный ключ)

```
Дано:   заявка «Open» { boardId: board_1, ownerId: exp-1 }
        task «New»
Когда:  Clerk — Finish
Тогда:  task «Done»
        + заявка { boardId: board_1, ownerId: exp-1 }
```

<a id="sc-time-close-at"></a>

#### 1.1.40. Момент закрытия — время команды (в поясе сценария)

```
Дано:   заявка «Open»
Когда:  Clerk — Close, в 2026-11-03T10:00:00+03:00
Тогда:  заявка «Closed» { закрыта: 2026-11-03T07:00:00Z }
        + событие «CaseClosed»
```

<a id="sc-time-deadline"></a>

#### 1.1.41. Срок — конец дня через 15 дней по Москве

```
Дано:   заявка «Open»
Когда:  Clerk — SetDeadline { days: 15 }, в 2026-11-08T23:30:00+03:00
Тогда:  заявка { срок ответа: 2026-11-23T23:59:59+03:00 }
```

<a id="sc-time-overdue"></a>

#### 1.1.42. Просроченные — срок раньше времени запроса

```
Дано:   заявка «Open» { срок ответа: 2026-11-23T20:59:59Z }
        заявка «Open» { id: case_2, срок ответа: 2026-11-30T20:59:59Z }
        заявка «Open» { id: case_3 }
Когда:  Clerk смотрит «Overdue»
Тогда:  заявка: case_1 (по порядку)
```

<a id="sc-time-closed-since"></a>

#### 1.1.43. Закрытые с момента — параметр-момент с поясом

```
Дано:   заявка «Closed» { закрыта: 2026-11-03T07:00:00Z }
        заявка «Closed» { id: case_2, закрыта: 2026-10-01T07:00:00Z }
Когда:  Clerk смотрит «ClosedSince» { since: 2026-11-01T00:00:00+03:00 }
Тогда:  заявка: case_1 (по порядку)
```

<a id="sc-extra-update"></a>

#### 1.1.44. Настраиваемые поля — слияние, null удаляет ключ

```
Дано:   заявка «Open» { настраиваемые поля: { region: msk, channel: mail } }
Когда:  Clerk — UpdateExtra { extra: { channel: —, pages: 3 } }
Тогда:  заявка { настраиваемые поля: { region: msk, pages: 3 } }
```

<a id="sc-extra-invalid"></a>

#### 1.1.45. Профиль полей не выполнен — отказ (заглушка внешнего правила) · отказ

```
Дано:   заявка «Open»
Когда:  Clerk — UpdateExtra { extra: { pages: x } }
Тогда:  отказ «ExtraInvalid»
```

<a id="sc-extra-high-priority"></a>

#### 1.1.46. Отбор по «системному» ключу настраиваемых полей

```
Дано:   заявка «Open» { настраиваемые поля: { priority: high } }
        заявка «Open» { id: case_2, настраиваемые поля: { priority: low } }
        заявка «Open» { id: case_3 }
Когда:  Clerk смотрит «HighPriority»
Тогда:  заявка: case_1 (по порядку)
```

<a id="sc-l44-take"></a>

#### 1.1.47. Участник берёт заявку себе — сотрудника нет в given

```
Дано:   заявка «Open»
Когда:  Clerk emp-5 — TakeCase
Тогда:  заявка «Open»
```

<a id="sc-l44-give"></a>

#### 1.1.48. Отдать заявку сотруднику из параметра — его нет в given

```
Дано:   заявка «Open»
Когда:  Clerk — GiveCase { ownerId: exp-8 }
Тогда:  заявка { ownerId: exp-8 }
```

<a id="sc-l46-create-set"></a>

#### 1.1.49. Срок подзадачи — конец дня по Москве, а не дата из параметра

```
Дано:   заявка «Open»
Когда:  Clerk — AddTask { note: сверить, dueOn: 2026-11-12 }
Тогда:  заявка «Open»
        + создан: task { note: сверить, срок: 2026-11-12T20:59:59Z }
        + событие «TaskAdded»
```

<a id="sc-l46-items-moment"></a>

#### 1.1.50. Момент в элементах проекции — в любом поясе

```
Дано:   заявка «Open»
        task «New» { note: проверить, срок: 2026-11-12T20:59:59Z }
Когда:  Clerk смотрит «TaskDues» { caseId: case_1 }
Тогда:  1) {"note":"проверить","dueOn":"2026-11-12T23:59:59+03:00"}
```

<a id="sc-l46-remark-urgent"></a>

#### 1.1.51. Срочное замечание создаёт подзадачу

```
Дано:   заявка «Open»
Когда:  Clerk — Remark { urgent: да, remark: позвонить }
Тогда:  заявка «Open»
        + создан: task «New» { note: срочно }
```

<a id="sc-l46-remark-plain"></a>

#### 1.1.52. Обычное замечание — без подзадачи

```
Дано:   заявка «Open»
Когда:  Clerk — Remark { urgent: нет, remark: позвонить }
Тогда:  заявка «Open»
```

<a id="sc-l47-archive"></a>

#### 1.1.53. Закрытую больше 30 дней назад заявку можно перенести в архив

```
Дано:   заявка «Closed» { закрыта: 2026-10-01T09:00:00Z }
Когда:  Clerk — Archive, в 2026-11-05T09:00:00Z
Тогда:  заявка «Closed» { в архиве: 2026-11-05T09:00:00Z, минут от закрытия до архива: 50400 }
```

<a id="sc-l47-too-early"></a>

#### 1.1.54. Раньше 30 дней после закрытия — в архив нельзя · отказ

```
Дано:   заявка «Closed» { закрыта: 2026-10-20T09:00:00Z }
Когда:  Clerk — Archive, в 2026-11-05T09:00:00Z
Тогда:  отказ «TooEarlyToArchive»
```

<a id="sc-l49-escalate-linked"></a>

#### 1.1.55. Эскалация связанной заявки — подзадача и связь с прежней

```
Дано:   заявка «Open» { id: case_1, previousId: case_2 }
        заявка «Closed» { id: case_2 }
Когда:  Clerk — Escalate (case_1), в 2026-11-05T09:00:00Z
Тогда:  заявка «Open» { id: case_1 }
        + создан: task «New» { caseId: case_1, note: эскалация, срок: 2026-11-05T20:59:59Z }
        + создан: link «Active» { childCaseId: case_1, parentCaseId: case_2 }
        + событие «TaskAdded» { заявка: case_1, вывод: эскалация }
```

<a id="sc-l49-escalate"></a>

#### 1.1.56. Эскалация без прежней заявки — только подзадача (общий @creates — в каждой ветке)

```
Дано:   заявка «Open»
Когда:  Clerk — Escalate, в 2026-11-05T09:00:00Z
Тогда:  заявка «Open»
        + создан: task «New» { note: эскалация }
        + событие «TaskAdded»
```

<a id="sc-l49-split-linked"></a>

#### 1.1.57. Список созданных — подзадача и связь, по порядку

```
Дано:   заявка «Open» { id: case_1, previousId: case_2 }
        заявка «Closed» { id: case_2 }
Когда:  Clerk — Split (case_1)
Тогда:  заявка «Open» { id: case_1 }
        + создан: task «New» { note: копия }
        + создан: link «Active» { childCaseId: case_1, parentCaseId: case_2 }
        + событие «TaskAdded»
```

<a id="sc-l49-split"></a>

#### 1.1.58. Список созданных — связь по условию не создаётся

```
Дано:   заявка «Open»
Когда:  Clerk — Split
Тогда:  заявка «Open»
        + создан: task «New» { note: копия }
        + событие «TaskAdded»
```

<a id="sc-l48-channels"></a>

#### 1.1.59. Каналы ответа — список значений, по порядку

```
Дано:   заявка «Open»
Когда:  Clerk — SetChannels { outChannels: [СМС; Электронная почта] }
Тогда:  заявка «Open» { каналы ответа: [СМС; Электронная почта] }
```

<a id="sc-l50-kind-up"></a>

#### 1.1.60. Вид заявки — только на уровень не ниже (уровни из справочника)

```
Дано:   заявка «Open» { kind: Запрос }
Когда:  Clerk — SetKind { kind: Жалоба }
Тогда:  заявка «Open» { kind: Жалоба }
```

<a id="sc-l50-kind-down"></a>

#### 1.1.61. Ниже по уровню — нельзя · отказ

```
Дано:   заявка «Open» { kind: Жалоба }
Когда:  Clerk — SetKind { kind: Запрос }
Тогда:  отказ «KindLevelDown»
```

<a id="sc-l50-kind-edited-level"></a>

#### 1.1.62. Уровень, изменённый администратором, действует в правилах

```
Дано:   заявка «Open» { kind: Жалоба }
        dictcasekind «действует» { код: Request, название: Запрос, порядок: 2, внешний контроль: нет, level: 5 }
Когда:  Clerk — SetKind { kind: Запрос }
Тогда:  заявка «Open» { kind: Запрос }
```

<a id="sc-l51-plan"></a>

#### 1.1.63. Работа и её проверка — проверка ссылается на работу, созданную в той же ветке

```
Дано:   заявка «Open»
Когда:  Clerk — Plan
Тогда:  заявка «Open»
        + создан: task { note: работа }
        + создан: task { note: проверка, parentTaskId: task_1 }
        + событие «TaskAdded»
```

<a id="sc-l54-level-range"></a>

#### 1.1.64. Уровень вне диапазона smallint — отказ ввода · отказ

```
Дано:   dictcasekind «действует» { код: Complaint, название: Жалоба, порядок: 1, внешний контроль: да, level: 2 }
Когда:  Clerk — UpdateDictCaseKind (Complaint) { title: Жалоба, sortOrder: 1, level: 40000 }
Тогда:  отказ «InvalidInput»
```

<a id="sc-l55-fields-missing"></a>

#### 1.1.65. Внешнее правило по всей заявке не выполнено — отказ · отказ

```
Дано:   заявка «Open»
Когда:  Clerk — SetChannels { outChannels: [СМС] }
Тогда:  отказ «FieldsMissing»
```

<a id="sc-l57-retitle"></a>

#### 1.1.66. Новое название — в заявку, прежнее — в заметки подзадач (всё по состоянию до команды)

```
Дано:   заявка «Open» { id: case_1, название: Старое }
        task «New» { id: task_1, caseId: case_1, note: x }
Когда:  Clerk — Retitle (case_1) { title: Новое }
Тогда:  заявка { id: case_1, название: Новое }
        + task { id: task_1, note: было: Старое }
```

<a id="sc-l56-extra-reserved"></a>

#### 1.1.67. Настраиваемое поле с ключом, занятым полем модели, — отказ · отказ

```
Дано:   заявка «Open»
Когда:  Clerk — UpdateExtra { extra: { closed_at: 2026-11-01T00:00:00Z } }
Тогда:  отказ «InvalidInput»
```

<a id="sc-l59-fork"></a>

#### 1.1.68. Два @creates — создаются оба, по порядку

```
Дано:   заявка «Open» { id: case_1, previousId: case_2 }
        заявка «Closed» { id: case_2 }
Когда:  Clerk — Fork (case_1)
Тогда:  заявка «Open» { id: case_1 }
        + создан: task { note: ответвление }
        + создан: link { childCaseId: case_1, parentCaseId: case_2 }
```

<a id="sc-l61-extension"></a>

#### 1.1.69. Продление — за рабочий день до срока; срок +10 рабочих дней

```
Дано:   заявка «Open» { срок ответа: 2026-11-13T20:59:59Z }
        workcalendar «Active» { id: 2026, holidays: [2026-11-04] }
Когда:  Clerk — RequestExtension, в 2026-11-12T10:00:00+03:00
Тогда:  заявка { срок ответа: 2026-11-27T20:59:59Z }
```

<a id="sc-l61-extension-late"></a>

#### 1.1.70. В последний рабочий день продлить нельзя · отказ

```
Дано:   заявка «Open» { срок ответа: 2026-11-13T20:59:59Z }
        workcalendar «Active» { id: 2026, holidays: [2026-11-04] }
Когда:  Clerk — RequestExtension, в 2026-11-13T10:00:00+03:00
Тогда:  отказ «ExtensionTooLate»
```

<a id="sc-l65-publish-year"></a>

#### 1.1.71. Календарь года — даты и целые колонками-массивами, по порядку

```
Дано:   ничего
Когда:  Clerk — PublishYear { year: 2027, holidays: [2027-01-01; 2027-01-07], workdays: [2027-11-06], shortHours: [7; 7] }
Тогда:  создан: workcalendar { id: 2027, holidays: [2027-01-01; 2027-01-07], workdays: [2027-11-06], часы сокращённых дней: [7; 7] }
```

<a id="sc-l66-start-review"></a>

#### 1.1.72. Проверка заявки — одна на заявку

```
Дано:   заявка «Open» { id: case_1 }
Когда:  Clerk — StartReview (case_1) { score: 5 }, в 2026-11-05T10:00:00+03:00
Тогда:  заявка «Open» { id: case_1 }
        + создан: review «Open» { caseId: case_1, оценка: 5, начата: 2026-11-05 }
```

<a id="sc-l66-start-review-twice"></a>

#### 1.1.73. Вторую проверку той же заявки не начать · отказ

```
Дано:   заявка «Open» { id: case_1 }
        review «Open» { id: review_1, caseId: case_1 }
Когда:  Clerk — StartReview (case_1) { score: 3 }
Тогда:  отказ «ReviewExists»
```

<a id="sc-l66-finish-review"></a>

#### 1.1.74. Завершить проверку

```
Дано:   заявка «Open» { id: case_1 }
        review «Open» { id: review_1, caseId: case_1 }
Когда:  Clerk — FinishReview { note: замечаний нет }
Тогда:  review «Done» { id: review_1, вывод: замечаний нет }
```

<a id="sc-l66-reviews-done"></a>

#### 1.1.75. Завершённые проверки

```
Дано:   заявка «Open» { id: case_1 }
        заявка «Open» { id: case_2 }
        заявка «Open» { id: case_3 }
        review «Done» { id: review_1, caseId: case_1, начата: 2026-11-03 }
        review «Open» { id: review_2, caseId: case_2, начата: 2026-11-01 }
        review «Done» { id: review_3, caseId: case_3, начата: 2026-11-02 }
Когда:  Clerk смотрит «ReviewsDone»
Тогда:  review: review_3, review_1 (по порядку)
```

[↑ к содержанию](#содержание)
