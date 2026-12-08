<!-- Сгенерировано из go/api/zz_openapi.json и модели командой specscript render / gen. Не редактировать. -->

# HTTP API

Участник — по умолчанию заголовки X-Actor и X-Actor-Id (api.WithActor — свой способ). Машиночитаемый контракт — `go/api/zz_openapi.json` (и `GET /openapi.json` у сервиса). Ошибка — JSON `{ "error": код, "field"?, "detail"? }`; коды отказов по правилам модели — в ответе 422. Команды возвращают агрегат после команды и его версию в `ETag`; `If-Match` — выполнить, только если версия не менялась.

<a id="codes"></a>**Коды ответов:**

| Код | Когда |
| --- | --- |
| 400 | параметр не соответствует типу или неизвестен; запрос не соответствует DTO или значение вне типа |
| 401 | нет участника |
| 403 | роль не читает этот агрегат; представление не разрешено участнику; команда не разрешена участнику; участник без идентификатора |
| 404 | не найден или не виден участнику; не найден связанный агрегат; не найден |
| 409 | агрегат с таким id уже есть; изменён одновременно другим запросом |
| 412 | If-Match не совпал с версией |
| 422 | отказ по правилу модели |

<a id="содержание"></a>

## Содержание

- [1. Порода](#api-breed) — [GET /breeds/{id}](#op-getbreed) · [GET /breeds/views/breed-list](#op-breedlist) · [POST /breeds](#op-createbreed) · [POST /breeds/{id}/update](#op-updatebreed) · [POST /breeds/{id}/set-breed-active](#op-setbreedactive)
- [2. Услуга](#api-priceitem) — [GET /price-items/{id}](#op-getpriceitem) · [GET /price-items/views/price-item-list](#op-priceitemlist) · [POST /price-items](#op-createpriceitem) · [POST /price-items/{id}/update](#op-updatepriceitem) · [POST /price-items/{id}/set-price-item-active](#op-setpriceitemactive)
- [3. Сотрудник](#api-staff) — [GET /staffs/{id}](#op-getstaff) · [GET /staffs/views/staff-by-position](#op-staffbyposition) · [POST /staffs](#op-hire) · [POST /staffs/{id}/change-position](#op-changeposition) · [POST /staffs/{id}/dismiss](#op-dismiss)
- [4. Владелец](#api-owner) — [GET /owners/{id}](#op-getowner) · [GET /owners/views/owner-by-phone](#op-ownerbyphone) · [POST /owners](#op-register) · [POST /owners/{id}/update-contacts](#op-updatecontacts) · [POST /owners/{id}/add-pet](#op-addpet) · [POST /owners/{id}/block](#op-block) · [POST /owners/{id}/unblock](#op-unblock)
- [5. Питомец](#api-pet) — [GET /pets/{id}](#op-getpet) · [GET /pets/views/pets-of-owner](#op-petsofowner) · [GET /pets/views/pet-by-chip](#op-petbychip) · [POST /pets/{id}/update](#op-updatepet) · [POST /pets/{id}/set-chip](#op-setchip) · [POST /pets/{id}/add-allergy](#op-addallergy) · [POST /pets/{id}/remove-allergy](#op-removeallergy) · [POST /pets/{id}/update-extra](#op-updateextra) · [POST /pets/{id}/mark-deceased](#op-markdeceased)
- [6. Запись на приём](#api-appointment) — [GET /appointments/{id}](#op-getappointment) · [GET /appointments/views/appointments-of-owner](#op-appointmentsofowner) · [GET /appointments/views/clinic-day](#op-clinicday) · [POST /appointments/request](#op-request) · [POST /appointments/book](#op-book) · [POST /appointments/walk-in](#op-walkin) · [POST /appointments/{id}/confirm](#op-confirm) · [POST /appointments/{id}/cancel](#op-cancel) · [POST /appointments/{id}/check-in](#op-checkin) · [POST /appointments/{id}/reschedule](#op-reschedule)
- [7. Филиал](#api-clinic) — [GET /clinics/{id}](#op-getclinic) · [GET /clinics/views/open-clinics](#op-openclinics) · [GET /clinics/views/clinics-of-staff](#op-clinicsofstaff) · [POST /clinics](#op-openclinic) · [POST /clinics/{id}/update-info](#op-updateinfo) · [POST /clinics/{id}/assign-staff](#op-assignstaff) · [POST /clinics/{id}/unassign-staff](#op-unassignstaff) · [POST /clinics/{id}/suspend](#op-suspend) · [POST /clinics/{id}/resume](#op-resume)
- [8. Вид животного](#api-dictspecies) — [GET /dict-specieses/{id}](#op-getdictspecies) · [GET /dict-specieses/views/dict-species-list](#op-dictspecieslist) · [POST /dict-specieses/{id}/update](#op-updatedictspecies) · [POST /dict-specieses/{id}/set-dict-species-active](#op-setdictspeciesactive)
- [9. Прочее](#api-other) — [GET /notifications](#op-listnotifications)
- [10. Схемы](#api-schemas) — [AppointmentSlotView](#s-appointmentslotview) · [BreedView](#s-breedview) · [PriceItemView](#s-priceitemview) · [StaffView](#s-staffview) · [OwnerView](#s-ownerview) · [PetView](#s-petview) · [AppointmentView](#s-appointmentview) · [ClinicView](#s-clinicview) · [DictSpeciesView](#s-dictspeciesview) · [CreateBreedRequest](#s-createbreedrequest) · [UpdateBreedRequest](#s-updatebreedrequest) · [SetBreedActiveRequest](#s-setbreedactiverequest) · [CreatePriceItemRequest](#s-createpriceitemrequest) · [UpdatePriceItemRequest](#s-updatepriceitemrequest) · [SetPriceItemActiveRequest](#s-setpriceitemactiverequest) · [HireRequest](#s-hirerequest) · [ChangePositionRequest](#s-changepositionrequest) · [DismissRequest](#s-dismissrequest) · [RegisterRequest](#s-registerrequest) · [UpdateContactsRequest](#s-updatecontactsrequest) · [AddPetRequest](#s-addpetrequest) · [BlockRequest](#s-blockrequest) · [UnblockRequest](#s-unblockrequest) · [UpdatePetRequest](#s-updatepetrequest) · [SetChipRequest](#s-setchiprequest) · [AddAllergyRequest](#s-addallergyrequest) · [RemoveAllergyRequest](#s-removeallergyrequest) · [UpdateExtraRequest](#s-updateextrarequest) · [MarkDeceasedRequest](#s-markdeceasedrequest) · [RequestRequest](#s-requestrequest) · [BookRequest](#s-bookrequest) · [WalkInRequest](#s-walkinrequest) · [ConfirmRequest](#s-confirmrequest) · [CancelRequest](#s-cancelrequest) · [CheckInRequest](#s-checkinrequest) · [RescheduleRequest](#s-reschedulerequest) · [OpenClinicRequest](#s-openclinicrequest) · [UpdateInfoRequest](#s-updateinforequest) · [AssignStaffRequest](#s-assignstaffrequest) · [UnassignStaffRequest](#s-unassignstaffrequest) · [SuspendRequest](#s-suspendrequest) · [ResumeRequest](#s-resumerequest) · [UpdateDictSpeciesRequest](#s-updatedictspeciesrequest) · [SetDictSpeciesActiveRequest](#s-setdictspeciesactiverequest) · [Error](#s-error) · [BreedList](#s-breedlist) · [PriceItemList](#s-priceitemlist) · [StaffList](#s-stafflist) · [OwnerList](#s-ownerlist) · [PetList](#s-petlist) · [AppointmentList](#s-appointmentlist) · [AppointmentSlotList](#s-appointmentslotlist) · [ClinicList](#s-cliniclist) · [DictSpeciesList](#s-dictspecieslist) · [NotificationView](#s-notificationview) · [NotificationList](#s-notificationlist)

<a id="api-breed"></a>

## 1. Порода · `Breed`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/breeds/{id}`](#op-getbreed) | Порода по id | администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/breeds/views/breed-list`](#op-breedlist) | BreedList | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети |
| POST | [`/breeds`](#op-createbreed) | Добавить значение | администратор сети |
| POST | [`/breeds/{id}/update`](#op-updatebreed) | Исправить значение | администратор сети |
| POST | [`/breeds/{id}/set-breed-active`](#op-setbreedactive) | Действует / не действует | администратор сети |

<a id="op-getbreed"></a>

### 1.1. GET `/breeds/{id}` — Порода по id

- **В модели:** [Порода по id](model.md#breed).
- **Кто:** администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Breed — [BreedView](#s-breedview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-breedlist"></a>

### 1.2. GET `/breeds/views/breed-list` — BreedList

- **В модели:** [BreedList](model.md#breedlist) — `BreedList: true`.
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Breed по порядку — [BreedList](#s-breedlist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-createbreed"></a>

### 1.3. POST `/breeds` — Добавить значение

- **В модели:** [Добавить значение](model.md#createbreed) — `CreateBreed: создаёт Breed → Active`.
- **Кто:** администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [CreateBreedRequest](#s-createbreedrequest) (можно пустое).
- **Ответ 201:** создан Breed — [BreedView](#s-breedview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryCodeInvalid](model.md#dictionarycodeinvalid) `DictionaryCodeInvalid`, [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-updatebreed"></a>

### 1.4. POST `/breeds/{id}/update` — Исправить значение

- **В модели:** [Исправить значение](model.md#updatebreed) — `UpdateBreed: Active, Inactive → статус не меняется`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdateBreedRequest](#s-updatebreedrequest) (можно пустое).
- **Ответ 200:** Breed после команды — [BreedView](#s-breedview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-setbreedactive"></a>

### 1.5. POST `/breeds/{id}/set-breed-active` — Действует / не действует

- **В модели:** [Действует / не действует](model.md#setbreedactive) — `SetBreedActive: Active, Inactive → Active | Inactive`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [SetBreedActiveRequest](#s-setbreedactiverequest) (можно пустое).
- **Ответ 200:** Breed после команды — [BreedView](#s-breedview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes).

[↑ к содержанию](#содержание)

<a id="api-priceitem"></a>

## 2. Услуга · `PriceItem`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/price-items/{id}`](#op-getpriceitem) | Услуга по id | администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/price-items/views/price-item-list`](#op-priceitemlist) | PriceItemList | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети |
| POST | [`/price-items`](#op-createpriceitem) | Добавить значение | администратор сети |
| POST | [`/price-items/{id}/update`](#op-updatepriceitem) | Исправить значение | администратор сети |
| POST | [`/price-items/{id}/set-price-item-active`](#op-setpriceitemactive) | Действует / не действует | администратор сети |

<a id="op-getpriceitem"></a>

### 2.1. GET `/price-items/{id}` — Услуга по id

- **В модели:** [Услуга по id](model.md#priceitem).
- **Кто:** администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** PriceItem — [PriceItemView](#s-priceitemview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-priceitemlist"></a>

### 2.2. GET `/price-items/views/price-item-list` — PriceItemList

- **В модели:** [PriceItemList](model.md#priceitemlist) — `PriceItemList: true`.
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** PriceItem по порядку — [PriceItemList](#s-priceitemlist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-createpriceitem"></a>

### 2.3. POST `/price-items` — Добавить значение

- **В модели:** [Добавить значение](model.md#createpriceitem) — `CreatePriceItem: создаёт PriceItem → Active`.
- **Кто:** администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [CreatePriceItemRequest](#s-createpriceitemrequest) (можно пустое).
- **Ответ 201:** создан PriceItem — [PriceItemView](#s-priceitemview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryCodeInvalid](model.md#dictionarycodeinvalid) `DictionaryCodeInvalid`, [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-updatepriceitem"></a>

### 2.4. POST `/price-items/{id}/update` — Исправить значение

- **В модели:** [Исправить значение](model.md#updatepriceitem) — `UpdatePriceItem: Active, Inactive → статус не меняется`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdatePriceItemRequest](#s-updatepriceitemrequest) (можно пустое).
- **Ответ 200:** PriceItem после команды — [PriceItemView](#s-priceitemview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-setpriceitemactive"></a>

### 2.5. POST `/price-items/{id}/set-price-item-active` — Действует / не действует

- **В модели:** [Действует / не действует](model.md#setpriceitemactive) — `SetPriceItemActive: Active, Inactive → Active | Inactive`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [SetPriceItemActiveRequest](#s-setpriceitemactiverequest) (можно пустое).
- **Ответ 200:** PriceItem после команды — [PriceItemView](#s-priceitemview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes).

[↑ к содержанию](#содержание)

<a id="api-staff"></a>

## 3. Сотрудник · `Staff`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/staffs/{id}`](#op-getstaff) | Сотрудник по id | администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/staffs/views/staff-by-position`](#op-staffbyposition) | Сотрудники по должности | администратор сети, управляющий филиалом |
| POST | [`/staffs`](#op-hire) | Принять на работу | администратор сети |
| POST | [`/staffs/{id}/change-position`](#op-changeposition) | Сменить должность | администратор сети |
| POST | [`/staffs/{id}/dismiss`](#op-dismiss) | Уволить | администратор сети |

<a id="op-getstaff"></a>

### 3.1. GET `/staffs/{id}` — Сотрудник по id

- **В модели:** [Сотрудник по id](model.md#staff).
- **Кто:** администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Staff — [StaffView](#s-staffview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-staffbyposition"></a>

### 3.2. GET `/staffs/views/staff-by-position` — Сотрудники по должности

- **В модели:** [Сотрудники по должности](model.md#staffbyposition) — `StaffByPosition: self.status == 'Active' && self.position == input.position`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `position` (в запросе, строка (`Vet`, `Nurse`, `Receptionist`, `Manager`)).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Staff по порядку — [StaffList](#s-stafflist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-hire"></a>

### 3.3. POST `/staffs` — Принять на работу

- **В модели:** [Принять на работу](model.md#hire) — `Hire: создаёт Staff → Active`.
- **Кто:** администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [HireRequest](#s-hirerequest) (можно пустое).
- **Ответ 201:** создан Staff — [StaffView](#s-staffview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [EmployeeIdInvalid](model.md#employeeidinvalid) `EmployeeIdInvalid`, [NameEmpty](model.md#nameempty) `NameEmpty`, [StaffIsDismissed](model.md#staffisdismissed) `StaffIsDismissed`.

<a id="op-changeposition"></a>

### 3.4. POST `/staffs/{id}/change-position` — Сменить должность

- **В модели:** [Сменить должность](model.md#changeposition) — `ChangePosition: Active → статус не меняется`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [ChangePositionRequest](#s-changepositionrequest) (можно пустое).
- **Ответ 200:** Staff после команды — [StaffView](#s-staffview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [StaffIsDismissed](model.md#staffisdismissed) `StaffIsDismissed`.

<a id="op-dismiss"></a>

### 3.5. POST `/staffs/{id}/dismiss` — Уволить

- **В модели:** [Уволить](model.md#dismiss) — `Dismiss: Active → Dismissed`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [DismissRequest](#s-dismissrequest) (можно пустое).
- **Ответ 200:** Staff после команды — [StaffView](#s-staffview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [StaffIsDismissed](model.md#staffisdismissed) `StaffIsDismissed`.

[↑ к содержанию](#содержание)

<a id="api-owner"></a>

## 4. Владелец · `Owner`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/owners/{id}`](#op-getowner) | Владелец по id | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/owners/views/owner-by-phone`](#op-ownerbyphone) | Владелец по телефону | администратор регистратуры, врач, медсестра, управляющий филиалом |
| POST | [`/owners`](#op-register) | Зарегистрировать владельца | администратор регистратуры |
| POST | [`/owners/{id}/update-contacts`](#op-updatecontacts) | Изменить контакты | владелец питомца, администратор регистратуры |
| POST | [`/owners/{id}/add-pet`](#op-addpet) | Завести питомца | владелец питомца, администратор регистратуры |
| POST | [`/owners/{id}/block`](#op-block) | Заблокировать | управляющий филиалом |
| POST | [`/owners/{id}/unblock`](#op-unblock) | Разблокировать | управляющий филиалом |

<a id="op-getowner"></a>

### 4.1. GET `/owners/{id}` — Владелец по id

- **В модели:** [Владелец по id](model.md#owner).
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Owner — [OwnerView](#s-ownerview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-ownerbyphone"></a>

### 4.2. GET `/owners/views/owner-by-phone` — Владелец по телефону

- **В модели:** [Владелец по телефону](model.md#ownerbyphone) — `OwnerByPhone: self.phone == input.phone`.
- **Кто:** администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `phone` (в запросе, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Owner по порядку — [OwnerList](#s-ownerlist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-register"></a>

### 4.3. POST `/owners` — Зарегистрировать владельца

- **В модели:** [Зарегистрировать владельца](model.md#register) — `Register: создаёт Owner → Active`.
- **Кто:** администратор регистратуры.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [RegisterRequest](#s-registerrequest) (можно пустое).
- **Ответ 201:** создан Owner — [OwnerView](#s-ownerview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [EmailInvalid](model.md#emailinvalid) `EmailInvalid`, [NameEmpty](model.md#nameempty) `NameEmpty`, [PhoneInvalid](model.md#phoneinvalid) `PhoneInvalid`, [PhoneTaken](model.md#phonetaken) `PhoneTaken`.

<a id="op-updatecontacts"></a>

### 4.4. POST `/owners/{id}/update-contacts` — Изменить контакты

- **В модели:** [Изменить контакты](model.md#updatecontacts) — `UpdateContacts: Active, Blocked → статус не меняется`.
- **Кто:** владелец питомца, администратор регистратуры.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdateContactsRequest](#s-updatecontactsrequest) (можно пустое).
- **Ответ 200:** Owner после команды — [OwnerView](#s-ownerview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [EmailInvalid](model.md#emailinvalid) `EmailInvalid`, [NameEmpty](model.md#nameempty) `NameEmpty`, [NotYourRecord](model.md#notyourrecord) `NotYourRecord`, [PhoneInvalid](model.md#phoneinvalid) `PhoneInvalid`, [PhoneTaken](model.md#phonetaken) `PhoneTaken`.

<a id="op-addpet"></a>

### 4.5. POST `/owners/{id}/add-pet` — Завести питомца

- **В модели:** [Завести питомца](model.md#addpet) — `AddPet: Active → статус не меняется`.
- **Кто:** владелец питомца, администратор регистратуры.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [AddPetRequest](#s-addpetrequest) (можно пустое).
- **Ответ 200:** Owner после команды — [OwnerView](#s-ownerview); заголовки `ETag`.
- **Ответ 201:** создан Pet — [PetView](#s-petview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [BreedOfOtherSpecies](model.md#breedofotherspecies) `BreedOfOtherSpecies`, [ChipTaken](model.md#chiptaken) `ChipTaken`, [NameEmpty](model.md#nameempty) `NameEmpty`, [NotYourRecord](model.md#notyourrecord) `NotYourRecord`, [OwnerBlocked](model.md#ownerblocked) `OwnerBlocked`, [PhoneTaken](model.md#phonetaken) `PhoneTaken`.

<a id="op-block"></a>

### 4.6. POST `/owners/{id}/block` — Заблокировать

- **В модели:** [Заблокировать](model.md#block) — `Block: Active → Blocked`.
- **Кто:** управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [BlockRequest](#s-blockrequest) (можно пустое).
- **Ответ 200:** Owner после команды — [OwnerView](#s-ownerview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [OwnerBlocked](model.md#ownerblocked) `OwnerBlocked`, [PhoneTaken](model.md#phonetaken) `PhoneTaken`, [ReasonEmpty](model.md#reasonempty) `ReasonEmpty`.

<a id="op-unblock"></a>

### 4.7. POST `/owners/{id}/unblock` — Разблокировать

- **В модели:** [Разблокировать](model.md#unblock) — `Unblock: Blocked → Active`.
- **Кто:** управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UnblockRequest](#s-unblockrequest) (можно пустое).
- **Ответ 200:** Owner после команды — [OwnerView](#s-ownerview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [OwnerNotBlocked](model.md#ownernotblocked) `OwnerNotBlocked`, [PhoneTaken](model.md#phonetaken) `PhoneTaken`.

[↑ к содержанию](#содержание)

<a id="api-pet"></a>

## 5. Питомец · `Pet`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/pets/{id}`](#op-getpet) | Питомец по id | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/pets/views/pets-of-owner`](#op-petsofowner) | Питомцы владельца | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/pets/views/pet-by-chip`](#op-petbychip) | Питомец по чипу | администратор регистратуры, врач, медсестра |
| POST | [`/pets/{id}/update`](#op-updatepet) | Изменить сведения | владелец питомца, администратор регистратуры, врач |
| POST | [`/pets/{id}/set-chip`](#op-setchip) | Записать чип | врач, медсестра |
| POST | [`/pets/{id}/add-allergy`](#op-addallergy) | Добавить аллергию | врач, медсестра |
| POST | [`/pets/{id}/remove-allergy`](#op-removeallergy) | Убрать аллергию | врач |
| POST | [`/pets/{id}/update-extra`](#op-updateextra) | Изменить дополнительные сведения | администратор регистратуры, врач |
| POST | [`/pets/{id}/mark-deceased`](#op-markdeceased) | Отметить смерть | врач, администратор регистратуры |

<a id="op-getpet"></a>

### 5.1. GET `/pets/{id}` — Питомец по id

- **В модели:** [Питомец по id](model.md#pet).
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Pet — [PetView](#s-petview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-petsofowner"></a>

### 5.2. GET `/pets/views/pets-of-owner` — Питомцы владельца

- **В модели:** [Питомцы владельца](model.md#petsofowner) — `PetsOfOwner: self.ownerId == input.ownerId`.
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `ownerId` (в запросе, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Pet по порядку — [PetList](#s-petlist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [422](#codes).
- **Отказы по правилам (422):** [NotYourRecord](model.md#notyourrecord) `NotYourRecord`.

<a id="op-petbychip"></a>

### 5.3. GET `/pets/views/pet-by-chip` — Питомец по чипу

- **В модели:** [Питомец по чипу](model.md#petbychip) — `PetByChip: has(self.chipNumber) && self.chipNumber == input.chipNumber`.
- **Кто:** администратор регистратуры, врач, медсестра.
- **Параметры:** `chipNumber` (в запросе, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Pet по порядку — [PetList](#s-petlist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-updatepet"></a>

### 5.4. POST `/pets/{id}/update` — Изменить сведения

- **В модели:** [Изменить сведения](model.md#updatepet) — `UpdatePet: Alive → статус не меняется`.
- **Кто:** владелец питомца, администратор регистратуры, врач.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdatePetRequest](#s-updatepetrequest) (можно пустое).
- **Ответ 200:** Pet после команды — [PetView](#s-petview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [ChipTaken](model.md#chiptaken) `ChipTaken`, [NameEmpty](model.md#nameempty) `NameEmpty`, [NotYourPet](model.md#notyourpet) `NotYourPet`, [PetDeceased](model.md#petdeceased) `PetDeceased`.

<a id="op-setchip"></a>

### 5.5. POST `/pets/{id}/set-chip` — Записать чип

- **В модели:** [Записать чип](model.md#setchip) — `SetChip: Alive → статус не меняется`.
- **Кто:** врач, медсестра.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [SetChipRequest](#s-setchiprequest) (можно пустое).
- **Ответ 200:** Pet после команды — [PetView](#s-petview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [ChipInvalid](model.md#chipinvalid) `ChipInvalid`, [ChipTaken](model.md#chiptaken) `ChipTaken`, [PetDeceased](model.md#petdeceased) `PetDeceased`.

<a id="op-addallergy"></a>

### 5.6. POST `/pets/{id}/add-allergy` — Добавить аллергию

- **В модели:** [Добавить аллергию](model.md#addallergy) — `AddAllergy: Alive → статус не меняется`.
- **Кто:** врач, медсестра.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [AddAllergyRequest](#s-addallergyrequest) (можно пустое).
- **Ответ 200:** Pet после команды — [PetView](#s-petview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AllergyKnown](model.md#allergyknown) `AllergyKnown`, [ChipTaken](model.md#chiptaken) `ChipTaken`, [NameEmpty](model.md#nameempty) `NameEmpty`, [PetDeceased](model.md#petdeceased) `PetDeceased`.

<a id="op-removeallergy"></a>

### 5.7. POST `/pets/{id}/remove-allergy` — Убрать аллергию

- **В модели:** [Убрать аллергию](model.md#removeallergy) — `RemoveAllergy: Alive → статус не меняется`.
- **Кто:** врач.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [RemoveAllergyRequest](#s-removeallergyrequest) (можно пустое).
- **Ответ 200:** Pet после команды — [PetView](#s-petview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AllergyUnknown](model.md#allergyunknown) `AllergyUnknown`, [ChipTaken](model.md#chiptaken) `ChipTaken`, [PetDeceased](model.md#petdeceased) `PetDeceased`.

<a id="op-updateextra"></a>

### 5.8. POST `/pets/{id}/update-extra` — Изменить дополнительные сведения

- **В модели:** [Изменить дополнительные сведения](model.md#updateextra) — `UpdateExtra: Alive → статус не меняется`.
- **Кто:** администратор регистратуры, врач.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdateExtraRequest](#s-updateextrarequest) (можно пустое).
- **Ответ 200:** Pet после команды — [PetView](#s-petview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [ChipTaken](model.md#chiptaken) `ChipTaken`, [PetDeceased](model.md#petdeceased) `PetDeceased`.

<a id="op-markdeceased"></a>

### 5.9. POST `/pets/{id}/mark-deceased` — Отметить смерть

- **В модели:** [Отметить смерть](model.md#markdeceased) — `MarkDeceased: Alive → Deceased`.
- **Кто:** врач, администратор регистратуры.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [MarkDeceasedRequest](#s-markdeceasedrequest) (можно пустое).
- **Ответ 200:** Pet после команды — [PetView](#s-petview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AlreadyCheckedIn](model.md#alreadycheckedin) `AlreadyCheckedIn`, [AppointmentClosed](model.md#appointmentclosed) `AppointmentClosed`, [AppointmentNumberTaken](model.md#appointmentnumbertaken) `AppointmentNumberTaken`, [ChipTaken](model.md#chiptaken) `ChipTaken`, [PetDeceased](model.md#petdeceased) `PetDeceased`, [SlotTaken](model.md#slottaken) `SlotTaken`.

[↑ к содержанию](#содержание)

<a id="api-appointment"></a>

## 6. Запись на приём · `Appointment`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/appointments/{id}`](#op-getappointment) | Запись на приём по id | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети |
| GET | [`/appointments/views/appointments-of-owner`](#op-appointmentsofowner) | Мои записи | владелец питомца, администратор регистратуры |
| GET | [`/appointments/views/clinic-day`](#op-clinicday) | Расписание филиала на день | администратор регистратуры, врач, медсестра, управляющий филиалом |
| POST | [`/appointments/request`](#op-request) | Записаться | владелец питомца |
| POST | [`/appointments/book`](#op-book) | Записать | администратор регистратуры |
| POST | [`/appointments/walk-in`](#op-walkin) | Принять без записи | администратор регистратуры |
| POST | [`/appointments/{id}/confirm`](#op-confirm) | Подтвердить | администратор регистратуры |
| POST | [`/appointments/{id}/cancel`](#op-cancel) | Отменить | владелец питомца, администратор регистратуры |
| POST | [`/appointments/{id}/check-in`](#op-checkin) | Отметить приход | администратор регистратуры |
| POST | [`/appointments/{id}/reschedule`](#op-reschedule) | Перенести | администратор регистратуры |

<a id="op-getappointment"></a>

### 6.1. GET `/appointments/{id}` — Запись на приём по id

- **В модели:** [Запись на приём по id](model.md#appointment).
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Appointment — [AppointmentView](#s-appointmentview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-appointmentsofowner"></a>

### 6.2. GET `/appointments/views/appointments-of-owner` — Мои записи

- **В модели:** [Мои записи](model.md#appointmentsofowner) — `AppointmentsOfOwner: self.ownerId == input.ownerId`.
- **Кто:** владелец питомца, администратор регистратуры.
- **Параметры:** `ownerId` (в запросе, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Appointment по порядку — [AppointmentList](#s-appointmentlist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [422](#codes).
- **Отказы по правилам (422):** [NotYourRecord](model.md#notyourrecord) `NotYourRecord`.

<a id="op-clinicday"></a>

### 6.3. GET `/appointments/views/clinic-day` — Расписание филиала на день

- **В модели:** [Расписание филиала на день](model.md#clinicday) — `ClinicDay: self.clinicId == input.clinicId && date(self.startsAt) == input.day && self.status != 'Cancelled'`.
- **Кто:** администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `clinicId` (в запросе, строка); `day` (в запросе, дата).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** AppointmentSlot по порядку — [AppointmentSlotList](#s-appointmentslotlist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-request"></a>

### 6.4. POST `/appointments/request` — Записаться

- **В модели:** [Записаться](model.md#request) — `Request: создаёт Appointment → Requested`.
- **Кто:** владелец питомца.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [RequestRequest](#s-requestrequest) (можно пустое).
- **Ответ 201:** создан Appointment — [AppointmentView](#s-appointmentview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AppointmentClosed](model.md#appointmentclosed) `AppointmentClosed`, [AppointmentNumberTaken](model.md#appointmentnumbertaken) `AppointmentNumberTaken`, [ClinicSuspended](model.md#clinicsuspended) `ClinicSuspended`, [NotClinicVet](model.md#notclinicvet) `NotClinicVet`, [NotYourPet](model.md#notyourpet) `NotYourPet`, [NotYourRecord](model.md#notyourrecord) `NotYourRecord`, [OwnerBlocked](model.md#ownerblocked) `OwnerBlocked`, [PetDeceased](model.md#petdeceased) `PetDeceased`, [ReasonEmpty](model.md#reasonempty) `ReasonEmpty`, [SlotTaken](model.md#slottaken) `SlotTaken`, [StartsInPast](model.md#startsinpast) `StartsInPast`.

<a id="op-book"></a>

### 6.5. POST `/appointments/book` — Записать

- **В модели:** [Записать](model.md#book) — `Book: создаёт Appointment → Confirmed`.
- **Кто:** администратор регистратуры.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [BookRequest](#s-bookrequest) (можно пустое).
- **Ответ 201:** создан Appointment — [AppointmentView](#s-appointmentview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AppointmentClosed](model.md#appointmentclosed) `AppointmentClosed`, [AppointmentNumberTaken](model.md#appointmentnumbertaken) `AppointmentNumberTaken`, [ClinicSuspended](model.md#clinicsuspended) `ClinicSuspended`, [NotClinicStaff](model.md#notclinicstaff) `NotClinicStaff`, [NotClinicVet](model.md#notclinicvet) `NotClinicVet`, [NotYourPet](model.md#notyourpet) `NotYourPet`, [OwnerBlocked](model.md#ownerblocked) `OwnerBlocked`, [PetDeceased](model.md#petdeceased) `PetDeceased`, [ReasonEmpty](model.md#reasonempty) `ReasonEmpty`, [SlotTaken](model.md#slottaken) `SlotTaken`, [StartsInPast](model.md#startsinpast) `StartsInPast`.

<a id="op-walkin"></a>

### 6.6. POST `/appointments/walk-in` — Принять без записи

- **В модели:** [Принять без записи](model.md#walkin) — `WalkIn: создаёт Appointment → CheckedIn`.
- **Кто:** администратор регистратуры.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [WalkInRequest](#s-walkinrequest) (можно пустое).
- **Ответ 201:** создан Appointment — [AppointmentView](#s-appointmentview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AppointmentClosed](model.md#appointmentclosed) `AppointmentClosed`, [AppointmentNumberTaken](model.md#appointmentnumbertaken) `AppointmentNumberTaken`, [ClinicSuspended](model.md#clinicsuspended) `ClinicSuspended`, [NotClinicStaff](model.md#notclinicstaff) `NotClinicStaff`, [NotClinicVet](model.md#notclinicvet) `NotClinicVet`, [NotYourPet](model.md#notyourpet) `NotYourPet`, [OwnerBlocked](model.md#ownerblocked) `OwnerBlocked`, [PetDeceased](model.md#petdeceased) `PetDeceased`, [ReasonEmpty](model.md#reasonempty) `ReasonEmpty`, [SlotTaken](model.md#slottaken) `SlotTaken`.

<a id="op-confirm"></a>

### 6.7. POST `/appointments/{id}/confirm` — Подтвердить

- **В модели:** [Подтвердить](model.md#confirm) — `Confirm: Requested → Confirmed`.
- **Кто:** администратор регистратуры.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [ConfirmRequest](#s-confirmrequest) (можно пустое).
- **Ответ 200:** Appointment после команды — [AppointmentView](#s-appointmentview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AlreadyCheckedIn](model.md#alreadycheckedin) `AlreadyCheckedIn`, [AlreadyConfirmed](model.md#alreadyconfirmed) `AlreadyConfirmed`, [AppointmentClosed](model.md#appointmentclosed) `AppointmentClosed`, [AppointmentNumberTaken](model.md#appointmentnumbertaken) `AppointmentNumberTaken`, [NotClinicStaff](model.md#notclinicstaff) `NotClinicStaff`, [SlotTaken](model.md#slottaken) `SlotTaken`.

<a id="op-cancel"></a>

### 6.8. POST `/appointments/{id}/cancel` — Отменить

- **В модели:** [Отменить](model.md#cancel) — `Cancel: Requested, Confirmed → Cancelled`.
- **Кто:** владелец питомца, администратор регистратуры.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [CancelRequest](#s-cancelrequest) (можно пустое).
- **Ответ 200:** Appointment после команды — [AppointmentView](#s-appointmentview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AlreadyCheckedIn](model.md#alreadycheckedin) `AlreadyCheckedIn`, [AppointmentClosed](model.md#appointmentclosed) `AppointmentClosed`, [AppointmentNumberTaken](model.md#appointmentnumbertaken) `AppointmentNumberTaken`, [CancelTooLate](model.md#canceltoolate) `CancelTooLate`, [NotClinicStaff](model.md#notclinicstaff) `NotClinicStaff`, [NotYourAppointment](model.md#notyourappointment) `NotYourAppointment`, [ReasonEmpty](model.md#reasonempty) `ReasonEmpty`, [SlotTaken](model.md#slottaken) `SlotTaken`.

<a id="op-checkin"></a>

### 6.9. POST `/appointments/{id}/check-in` — Отметить приход

- **В модели:** [Отметить приход](model.md#checkin) — `CheckIn: Confirmed → CheckedIn`.
- **Кто:** администратор регистратуры.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [CheckInRequest](#s-checkinrequest) (можно пустое).
- **Ответ 200:** Appointment после команды — [AppointmentView](#s-appointmentview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AlreadyCheckedIn](model.md#alreadycheckedin) `AlreadyCheckedIn`, [AppointmentClosed](model.md#appointmentclosed) `AppointmentClosed`, [AppointmentNumberTaken](model.md#appointmentnumbertaken) `AppointmentNumberTaken`, [NotClinicStaff](model.md#notclinicstaff) `NotClinicStaff`, [NotConfirmed](model.md#notconfirmed) `NotConfirmed`, [SlotTaken](model.md#slottaken) `SlotTaken`.

<a id="op-reschedule"></a>

### 6.10. POST `/appointments/{id}/reschedule` — Перенести

- **В модели:** [Перенести](model.md#reschedule) — `Reschedule: Requested, Confirmed → статус не меняется`.
- **Кто:** администратор регистратуры.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [RescheduleRequest](#s-reschedulerequest) (можно пустое).
- **Ответ 200:** Appointment после команды — [AppointmentView](#s-appointmentview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AlreadyCheckedIn](model.md#alreadycheckedin) `AlreadyCheckedIn`, [AppointmentClosed](model.md#appointmentclosed) `AppointmentClosed`, [AppointmentNumberTaken](model.md#appointmentnumbertaken) `AppointmentNumberTaken`, [NotClinicStaff](model.md#notclinicstaff) `NotClinicStaff`, [NotClinicVet](model.md#notclinicvet) `NotClinicVet`, [SlotTaken](model.md#slottaken) `SlotTaken`, [StartsInPast](model.md#startsinpast) `StartsInPast`.

[↑ к содержанию](#содержание)

<a id="api-clinic"></a>

## 7. Филиал · `Clinic`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/clinics/{id}`](#op-getclinic) | Филиал по id | администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/clinics/views/open-clinics`](#op-openclinics) | Работающие филиалы | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети |
| GET | [`/clinics/views/clinics-of-staff`](#op-clinicsofstaff) | Филиалы сотрудника | администратор сети, управляющий филиалом |
| POST | [`/clinics`](#op-openclinic) | Открыть филиал | администратор сети |
| POST | [`/clinics/{id}/update-info`](#op-updateinfo) | Изменить сведения | администратор сети, управляющий филиалом |
| POST | [`/clinics/{id}/assign-staff`](#op-assignstaff) | Включить в персонал | администратор сети, управляющий филиалом |
| POST | [`/clinics/{id}/unassign-staff`](#op-unassignstaff) | Исключить из персонала | администратор сети, управляющий филиалом |
| POST | [`/clinics/{id}/suspend`](#op-suspend) | Временно закрыть | администратор сети, управляющий филиалом |
| POST | [`/clinics/{id}/resume`](#op-resume) | Открыть снова | администратор сети, управляющий филиалом |

<a id="op-getclinic"></a>

### 7.1. GET `/clinics/{id}` — Филиал по id

- **В модели:** [Филиал по id](model.md#clinic).
- **Кто:** администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Clinic — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-openclinics"></a>

### 7.2. GET `/clinics/views/open-clinics` — Работающие филиалы

- **В модели:** [Работающие филиалы](model.md#openclinics) — `OpenClinics: self.status == 'Open'`.
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Clinic по порядку — [ClinicList](#s-cliniclist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-clinicsofstaff"></a>

### 7.3. GET `/clinics/views/clinics-of-staff` — Филиалы сотрудника

- **В модели:** [Филиалы сотрудника](model.md#clinicsofstaff) — `ClinicsOfStaff: input.staffId in self.vetIds || input.staffId in self.nurseIds || input.staffId in self.receptionistIds || input.staffId in self.managerIds`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `staffId` (в запросе, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Clinic по порядку — [ClinicList](#s-cliniclist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-openclinic"></a>

### 7.4. POST `/clinics` — Открыть филиал

- **В модели:** [Открыть филиал](model.md#openclinic) — `OpenClinic: создаёт Clinic → Open`.
- **Кто:** администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [OpenClinicRequest](#s-openclinicrequest) (можно пустое).
- **Ответ 201:** создан Clinic — [ClinicView](#s-clinicview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [ClinicCodeInvalid](model.md#cliniccodeinvalid) `ClinicCodeInvalid`, [NameEmpty](model.md#nameempty) `NameEmpty`, [PhoneInvalid](model.md#phoneinvalid) `PhoneInvalid`.

<a id="op-updateinfo"></a>

### 7.5. POST `/clinics/{id}/update-info` — Изменить сведения

- **В модели:** [Изменить сведения](model.md#updateinfo) — `UpdateInfo: Open, Suspended → статус не меняется`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdateInfoRequest](#s-updateinforequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [NameEmpty](model.md#nameempty) `NameEmpty`, [PhoneInvalid](model.md#phoneinvalid) `PhoneInvalid`.

<a id="op-assignstaff"></a>

### 7.6. POST `/clinics/{id}/assign-staff` — Включить в персонал

- **В модели:** [Включить в персонал](model.md#assignstaff) — `AssignStaff: Open, Suspended → статус не меняется`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [AssignStaffRequest](#s-assignstaffrequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AlreadyOnStaff](model.md#alreadyonstaff) `AlreadyOnStaff`, [StaffNotActive](model.md#staffnotactive) `StaffNotActive`.

<a id="op-unassignstaff"></a>

### 7.7. POST `/clinics/{id}/unassign-staff` — Исключить из персонала

- **В модели:** [Исключить из персонала](model.md#unassignstaff) — `UnassignStaff: Open, Suspended → статус не меняется`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UnassignStaffRequest](#s-unassignstaffrequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [NotOnStaff](model.md#notonstaff) `NotOnStaff`.

<a id="op-suspend"></a>

### 7.8. POST `/clinics/{id}/suspend` — Временно закрыть

- **В модели:** [Временно закрыть](model.md#suspend) — `Suspend: Open → Suspended`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [SuspendRequest](#s-suspendrequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [ClinicSuspended](model.md#clinicsuspended) `ClinicSuspended`, [HasFutureAppointments](model.md#hasfutureappointments) `HasFutureAppointments`.

<a id="op-resume"></a>

### 7.9. POST `/clinics/{id}/resume` — Открыть снова

- **В модели:** [Открыть снова](model.md#resume) — `Resume: Suspended → Open`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [ResumeRequest](#s-resumerequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [ClinicNotSuspended](model.md#clinicnotsuspended) `ClinicNotSuspended`.

[↑ к содержанию](#содержание)

<a id="api-dictspecies"></a>

## 8. Вид животного · `DictSpecies`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/dict-specieses/{id}`](#op-getdictspecies) | Вид животного по id | администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/dict-specieses/views/dict-species-list`](#op-dictspecieslist) | DictSpeciesList | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети |
| POST | [`/dict-specieses/{id}/update`](#op-updatedictspecies) | Исправить значение | администратор сети |
| POST | [`/dict-specieses/{id}/set-dict-species-active`](#op-setdictspeciesactive) | Действует / не действует | администратор сети |

<a id="op-getdictspecies"></a>

### 8.1. GET `/dict-specieses/{id}` — Вид животного по id

- **В модели:** [Вид животного по id](model.md#dictspecies).
- **Кто:** администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** DictSpecies — [DictSpeciesView](#s-dictspeciesview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-dictspecieslist"></a>

### 8.2. GET `/dict-specieses/views/dict-species-list` — DictSpeciesList

- **В модели:** [DictSpeciesList](model.md#dictspecieslist) — `DictSpeciesList: true`.
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** DictSpecies по порядку — [DictSpeciesList](#s-dictspecieslist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-updatedictspecies"></a>

### 8.3. POST `/dict-specieses/{id}/update` — Исправить значение

- **В модели:** [Исправить значение](model.md#updatedictspecies) — `UpdateDictSpecies: Active, Inactive → статус не меняется`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdateDictSpeciesRequest](#s-updatedictspeciesrequest) (можно пустое).
- **Ответ 200:** DictSpecies после команды — [DictSpeciesView](#s-dictspeciesview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-setdictspeciesactive"></a>

### 8.4. POST `/dict-specieses/{id}/set-dict-species-active` — Действует / не действует

- **В модели:** [Действует / не действует](model.md#setdictspeciesactive) — `SetDictSpeciesActive: Active, Inactive → Active | Inactive`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [SetDictSpeciesActiveRequest](#s-setdictspeciesactiverequest) (можно пустое).
- **Ответ 200:** DictSpecies после команды — [DictSpeciesView](#s-dictspeciesview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes).

[↑ к содержанию](#содержание)

<a id="api-other"></a>

## 9. Прочее

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/notifications`](#op-listnotifications) | Уведомления участника | администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |

<a id="op-listnotifications"></a>

### 9.1. GET `/notifications` — Уведомления участника

- **В модели:** [Уведомления участника](model.md#уведомления) — `Уведомления участника запроса после курсора`.
- **Кто:** администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `after` (в запросе, целое, необязательный); `limit` (в запросе, целое, необязательный).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** уведомления по возрастанию курсора — [NotificationList](#s-notificationlist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes).

[↑ к содержанию](#содержание)

<a id="api-schemas"></a>

## 10. Схемы

Тела запросов и ответов (JSON). Поля — как в модели; «только чтение» — вычисляемые.

<a id="s-appointmentslotview"></a>

### 10.1. `AppointmentSlotView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `number` | строка | да |  |
| `startsAt` | строка | да |  |
| `status` | строка (`Requested`, `Confirmed`, `CheckedIn`, `Completed`, `Cancelled`, `NoShow`) | да |  |
| `petName` | строка | да |  |
| `vetName` | строка | да |  |
| `ownerPhone` | строка | да |  |

<a id="s-breedview"></a>

### 10.2. `BreedView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Active`, `Inactive`) | да |  |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | да |  |
| `validFrom` | дата, может быть null | да |  |
| `validTo` | дата, может быть null | да |  |
| `species` | строка (`Dog`, `Cat`, `Bird`, `Rodent`) | да |  |
| `allowed` | список: строка (`UpdateBreed`, `SetBreedActive`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-priceitemview"></a>

### 10.3. `PriceItemView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Active`, `Inactive`) | да |  |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | да |  |
| `validFrom` | дата, может быть null | да |  |
| `validTo` | дата, может быть null | да |  |
| `price` | целое | да |  |
| `allowed` | список: строка (`UpdatePriceItem`, `SetPriceItemActive`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-staffview"></a>

### 10.4. `StaffView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Active`, `Dismissed`) | да |  |
| `name` | строка | да |  |
| `position` | строка (`Vet`, `Nurse`, `Receptionist`, `Manager`) | да |  |
| `dismissedOn` | дата, может быть null | да |  |
| `allowed` | список: строка (`ChangePosition`, `Dismiss`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-ownerview"></a>

### 10.5. `OwnerView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Active`, `Blocked`) | да |  |
| `name` | строка | да |  |
| `phone` | строка | да |  |
| `email` | строка, может быть null | да |  |
| `blockReason` | строка, может быть null | да |  |
| `allowed` | список: строка (`UpdateContacts`, `AddPet`, `Block`, `Unblock`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-petview"></a>

### 10.6. `PetView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Alive`, `Deceased`) | да |  |
| `ownerId` | строка | да | ID: Owner |
| `name` | строка | да |  |
| `species` | строка (`Dog`, `Cat`, `Bird`, `Rodent`) | да |  |
| `breedCode` | строка, может быть null | да | ID: Breed |
| `birthDate` | дата, может быть null | да |  |
| `sex` | строка (`Male`, `Female`, `Unknown`) | да |  |
| `chipNumber` | строка, может быть null | да |  |
| `allergies` | список: строка | да |  |
| `color` | строка, может быть null | да |  |
| `specialMarks` | строка, может быть null | да |  |
| `extra` | объект | да |  |
| `diedOn` | дата, может быть null | да |  |
| `allowed` | список: строка (`UpdatePet`, `SetChip`, `AddAllergy`, `RemoveAllergy`, `UpdateExtra`, `MarkDeceased`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-appointmentview"></a>

### 10.7. `AppointmentView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Requested`, `Confirmed`, `CheckedIn`, `Completed`, `Cancelled`, `NoShow`) | да |  |
| `number` | строка | да |  |
| `clinicId` | строка | да | ID: Clinic |
| `petId` | строка | да | ID: Pet |
| `ownerId` | строка | да | ID: Owner |
| `vetId` | строка | да | ID: Staff |
| `startsAt` | строка | да |  |
| `reason` | строка | да |  |
| `checkedInAt` | строка, может быть null | да |  |
| `remindedAt` | строка, может быть null | да |  |
| `cancelReason` | строка, может быть null | да |  |
| `allowed` | список: строка (`Confirm`, `Cancel`, `CheckIn`, `Reschedule`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-clinicview"></a>

### 10.8. `ClinicView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Open`, `Suspended`) | да |  |
| `name` | строка | да |  |
| `address` | строка | да |  |
| `phone` | строка | да |  |
| `vetIds` | список: строка | да |  |
| `nurseIds` | список: строка | да |  |
| `receptionistIds` | список: строка | да |  |
| `managerIds` | список: строка | да |  |
| `allowed` | список: строка (`UpdateInfo`, `AssignStaff`, `UnassignStaff`, `Suspend`, `Resume`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-dictspeciesview"></a>

### 10.9. `DictSpeciesView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Active`, `Inactive`) | да |  |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | да |  |
| `validFrom` | дата, может быть null | да |  |
| `validTo` | дата, может быть null | да |  |
| `vaccinationIntervalDays` | целое | да |  |
| `allowed` | список: строка (`UpdateDictSpecies`, `SetDictSpeciesActive`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-createbreedrequest"></a>

### 10.10. `CreateBreedRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `code` | строка | да | сервер нормализует: убирает пробелы по краям |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | нет |  |
| `validFrom` | дата, может быть null | нет |  |
| `validTo` | дата, может быть null | нет |  |
| `species` | строка (`Dog`, `Cat`, `Bird`, `Rodent`) | да |  |

<a id="s-updatebreedrequest"></a>

### 10.11. `UpdateBreedRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | нет |  |
| `validFrom` | дата, может быть null | нет |  |
| `validTo` | дата, может быть null | нет |  |
| `species` | строка (`Dog`, `Cat`, `Bird`, `Rodent`) | да |  |

<a id="s-setbreedactiverequest"></a>

### 10.12. `SetBreedActiveRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `active` | да/нет | нет |  |

<a id="s-createpriceitemrequest"></a>

### 10.13. `CreatePriceItemRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `code` | строка | да | сервер нормализует: убирает пробелы по краям |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | нет |  |
| `validFrom` | дата, может быть null | нет |  |
| `validTo` | дата, может быть null | нет |  |
| `price` | целое | да |  |

<a id="s-updatepriceitemrequest"></a>

### 10.14. `UpdatePriceItemRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | нет |  |
| `validFrom` | дата, может быть null | нет |  |
| `validTo` | дата, может быть null | нет |  |
| `price` | целое | да |  |

<a id="s-setpriceitemactiverequest"></a>

### 10.15. `SetPriceItemActiveRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `active` | да/нет | нет |  |

<a id="s-hirerequest"></a>

### 10.16. `HireRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `employeeId` | строка | да |  |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `position` | строка (`Vet`, `Nurse`, `Receptionist`, `Manager`) | да |  |

<a id="s-changepositionrequest"></a>

### 10.17. `ChangePositionRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `position` | строка (`Vet`, `Nurse`, `Receptionist`, `Manager`) | да |  |

<a id="s-dismissrequest"></a>

### 10.18. `DismissRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-registerrequest"></a>

### 10.19. `RegisterRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `phone` | строка | да |  |
| `email` | строка, может быть null | нет | сервер нормализует: убирает пробелы по краям, латиницу — в строчные |

<a id="s-updatecontactsrequest"></a>

### 10.20. `UpdateContactsRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `phone` | строка | да |  |
| `email` | строка, может быть null | нет | сервер нормализует: убирает пробелы по краям, латиницу — в строчные |

<a id="s-addpetrequest"></a>

### 10.21. `AddPetRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `species` | строка (`Dog`, `Cat`, `Bird`, `Rodent`) | да |  |
| `breedCode` | строка, может быть null | нет | ID: Breed |
| `birthDate` | дата, может быть null | нет |  |
| `sex` | строка (`Male`, `Female`, `Unknown`) | да |  |

<a id="s-blockrequest"></a>

### 10.22. `BlockRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `reason` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-unblockrequest"></a>

### 10.23. `UnblockRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-updatepetrequest"></a>

### 10.24. `UpdatePetRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `birthDate` | дата, может быть null | нет |  |
| `color` | строка, может быть null | нет | сервер нормализует: убирает пробелы по краям |
| `specialMarks` | строка, может быть null | нет | сервер нормализует: убирает пробелы по краям |

<a id="s-setchiprequest"></a>

### 10.25. `SetChipRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `chipNumber` | строка | да |  |

<a id="s-addallergyrequest"></a>

### 10.26. `AddAllergyRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `allergy` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-removeallergyrequest"></a>

### 10.27. `RemoveAllergyRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `allergy` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-updateextrarequest"></a>

### 10.28. `UpdateExtraRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `extra` | объект | да |  |

<a id="s-markdeceasedrequest"></a>

### 10.29. `MarkDeceasedRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-requestrequest"></a>

### 10.30. `RequestRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `clinicId` | строка | да | ID: Clinic |
| `petId` | строка | да | ID: Pet |
| `ownerId` | строка | да | ID: Owner |
| `vetId` | строка | да | ID: Staff |
| `startsAt` | строка | да |  |
| `reason` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-bookrequest"></a>

### 10.31. `BookRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `clinicId` | строка | да | ID: Clinic |
| `petId` | строка | да | ID: Pet |
| `ownerId` | строка | да | ID: Owner |
| `vetId` | строка | да | ID: Staff |
| `startsAt` | строка | да |  |
| `reason` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-walkinrequest"></a>

### 10.32. `WalkInRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `clinicId` | строка | да | ID: Clinic |
| `petId` | строка | да | ID: Pet |
| `ownerId` | строка | да | ID: Owner |
| `vetId` | строка | да | ID: Staff |
| `reason` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-confirmrequest"></a>

### 10.33. `ConfirmRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-cancelrequest"></a>

### 10.34. `CancelRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `reason` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-checkinrequest"></a>

### 10.35. `CheckInRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-reschedulerequest"></a>

### 10.36. `RescheduleRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `startsAt` | строка | да |  |
| `vetId` | строка | да |  |

<a id="s-openclinicrequest"></a>

### 10.37. `OpenClinicRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `code` | строка | да |  |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `address` | строка | да | сервер нормализует: убирает пробелы по краям |
| `phone` | строка | да |  |

<a id="s-updateinforequest"></a>

### 10.38. `UpdateInfoRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `address` | строка | да | сервер нормализует: убирает пробелы по краям |
| `phone` | строка | да |  |

<a id="s-assignstaffrequest"></a>

### 10.39. `AssignStaffRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `staffId` | строка | да | ID: Staff |

<a id="s-unassignstaffrequest"></a>

### 10.40. `UnassignStaffRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `staffId` | строка | да |  |

<a id="s-suspendrequest"></a>

### 10.41. `SuspendRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-resumerequest"></a>

### 10.42. `ResumeRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-updatedictspeciesrequest"></a>

### 10.43. `UpdateDictSpeciesRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | нет |  |
| `validFrom` | дата, может быть null | нет |  |
| `validTo` | дата, может быть null | нет |  |
| `vaccinationIntervalDays` | целое | да |  |

<a id="s-setdictspeciesactiverequest"></a>

### 10.44. `SetDictSpeciesActiveRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `active` | да/нет | нет |  |

<a id="s-error"></a>

### 10.45. `Error`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `error` | строка | да | код ошибки |
| `field` | строка | нет |  |
| `reason` | строка | нет | причина неверного запроса (400): по ней клиент показывает свой текст (specrt.Messages) |
| `detail` | строка | нет |  |

<a id="s-breedlist"></a>

### 10.46. `BreedList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [BreedView](#s-breedview) | да |  |

<a id="s-priceitemlist"></a>

### 10.47. `PriceItemList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [PriceItemView](#s-priceitemview) | да |  |

<a id="s-stafflist"></a>

### 10.48. `StaffList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [StaffView](#s-staffview) | да |  |

<a id="s-ownerlist"></a>

### 10.49. `OwnerList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [OwnerView](#s-ownerview) | да |  |

<a id="s-petlist"></a>

### 10.50. `PetList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [PetView](#s-petview) | да |  |

<a id="s-appointmentlist"></a>

### 10.51. `AppointmentList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [AppointmentView](#s-appointmentview) | да |  |

<a id="s-appointmentslotlist"></a>

### 10.52. `AppointmentSlotList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [AppointmentSlotView](#s-appointmentslotview) | да |  |

<a id="s-cliniclist"></a>

### 10.53. `ClinicList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [ClinicView](#s-clinicview) | да |  |

<a id="s-dictspecieslist"></a>

### 10.54. `DictSpeciesList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [DictSpeciesView](#s-dictspeciesview) | да |  |

<a id="s-notificationview"></a>

### 10.55. `NotificationView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | целое | да | постоянный номер уведомления |
| `seq` | целое | да | курсор: растёт при записи и при снятии |
| `event` | строка | да | событие модели |
| `text` | строка | да | текст |
| `link` | строка | да | куда ведёт (может быть пустым) |
| `key` | строка | да | ключ для снятия (может быть пустым) |
| `withdrawn` | да/нет | да | снято: убрать у получателя |
| `at` | строка | да |  |

<a id="s-notificationlist"></a>

### 10.56. `NotificationList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [NotificationView](#s-notificationview) | да |  |
| `cursor` | целое | да | значение after для следующего запроса |

[↑ к содержанию](#содержание)
