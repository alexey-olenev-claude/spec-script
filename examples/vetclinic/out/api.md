<!-- Сгенерировано из go/api/zz_openapi.json и модели командой specscript render / gen. Не редактировать. -->

# HTTP API

Участник — по умолчанию заголовки X-Actor и X-Actor-Id (api.WithActor — свой способ). Машиночитаемый контракт — `go/api/zz_openapi.json` (и `GET /openapi.json` у сервиса). Ошибка — JSON `{ "error": код, "field"?, "detail"? }`; коды отказов по правилам модели — в ответе 422. Команды возвращают агрегат после команды и его версию в `ETag`; `If-Match` — выполнить, только если версия не менялась.

<a id="codes"></a>**Коды ответов:**

| Код | Когда |
| --- | --- |
| 400 | параметр не соответствует типу или неизвестен; запрос не соответствует DTO или значение вне типа |
| 401 | нет участника |
| 403 | роль не читает этот агрегат; представление не разрешено участнику; команда не разрешена участнику |
| 404 | не найден или не виден участнику; не найден связанный агрегат; не найден |
| 409 | агрегат с таким id уже есть; изменён одновременно другим запросом |
| 412 | If-Match не совпал с версией |
| 422 | отказ по правилу модели |

<a id="содержание"></a>

## Содержание

- [1. Порода](#api-breed) — [GET /breeds/{id}](#op-getbreed) · [GET /breeds/views/breed-list](#op-breedlist) · [POST /breeds](#op-createbreed) · [POST /breeds/{id}/update](#op-updatebreed) · [POST /breeds/{id}/set-breed-active](#op-setbreedactive)
- [2. Услуга](#api-priceitem) — [GET /price-items/{id}](#op-getpriceitem) · [GET /price-items/views/price-item-list](#op-priceitemlist) · [POST /price-items](#op-createpriceitem) · [POST /price-items/{id}/update](#op-updatepriceitem) · [POST /price-items/{id}/set-price-item-active](#op-setpriceitemactive)
- [3. Сотрудник](#api-staff) — [GET /staffs/{id}](#op-getstaff) · [GET /staffs/views/staff-by-position](#op-staffbyposition) · [POST /staffs](#op-hire) · [POST /staffs/{id}/change-position](#op-changeposition) · [POST /staffs/{id}/dismiss](#op-dismiss)
- [4. Филиал](#api-clinic) — [GET /clinics/{id}](#op-getclinic) · [GET /clinics/views/open-clinics](#op-openclinics) · [GET /clinics/views/clinics-of-staff](#op-clinicsofstaff) · [POST /clinics](#op-openclinic) · [POST /clinics/{id}/update-info](#op-updateinfo) · [POST /clinics/{id}/assign-staff](#op-assignstaff) · [POST /clinics/{id}/unassign-staff](#op-unassignstaff) · [POST /clinics/{id}/suspend](#op-suspend) · [POST /clinics/{id}/resume](#op-resume)
- [5. Питомец](#api-pet) — [GET /pets/{id}](#op-getpet) · [GET /pets/views/pets-of-owner](#op-petsofowner) · [GET /pets/views/pet-by-chip](#op-petbychip) · [POST /pets/{id}/update](#op-updatepet) · [POST /pets/{id}/set-chip](#op-setchip) · [POST /pets/{id}/add-allergy](#op-addallergy) · [POST /pets/{id}/remove-allergy](#op-removeallergy) · [POST /pets/{id}/update-extra](#op-updateextra) · [POST /pets/{id}/mark-deceased](#op-markdeceased)
- [6. Владелец](#api-owner) — [GET /owners/{id}](#op-getowner) · [GET /owners/views/owner-by-phone](#op-ownerbyphone) · [POST /owners](#op-register) · [POST /owners/{id}/update-contacts](#op-updatecontacts) · [POST /owners/{id}/add-pet](#op-addpet) · [POST /owners/{id}/block](#op-block) · [POST /owners/{id}/unblock](#op-unblock)
- [7. Вид животного](#api-dictspecies) — [GET /dict-specieses/{id}](#op-getdictspecies) · [GET /dict-specieses/views/dict-species-list](#op-dictspecieslist) · [POST /dict-specieses/{id}/update](#op-updatedictspecies) · [POST /dict-specieses/{id}/set-dict-species-active](#op-setdictspeciesactive)
- [8. Схемы](#api-schemas) — [BreedView](#s-breedview) · [PriceItemView](#s-priceitemview) · [StaffView](#s-staffview) · [ClinicView](#s-clinicview) · [PetView](#s-petview) · [OwnerView](#s-ownerview) · [DictSpeciesView](#s-dictspeciesview) · [CreateBreedRequest](#s-createbreedrequest) · [UpdateBreedRequest](#s-updatebreedrequest) · [SetBreedActiveRequest](#s-setbreedactiverequest) · [CreatePriceItemRequest](#s-createpriceitemrequest) · [UpdatePriceItemRequest](#s-updatepriceitemrequest) · [SetPriceItemActiveRequest](#s-setpriceitemactiverequest) · [HireRequest](#s-hirerequest) · [ChangePositionRequest](#s-changepositionrequest) · [DismissRequest](#s-dismissrequest) · [OpenClinicRequest](#s-openclinicrequest) · [UpdateInfoRequest](#s-updateinforequest) · [AssignStaffRequest](#s-assignstaffrequest) · [UnassignStaffRequest](#s-unassignstaffrequest) · [SuspendRequest](#s-suspendrequest) · [ResumeRequest](#s-resumerequest) · [UpdatePetRequest](#s-updatepetrequest) · [SetChipRequest](#s-setchiprequest) · [AddAllergyRequest](#s-addallergyrequest) · [RemoveAllergyRequest](#s-removeallergyrequest) · [UpdateExtraRequest](#s-updateextrarequest) · [MarkDeceasedRequest](#s-markdeceasedrequest) · [RegisterRequest](#s-registerrequest) · [UpdateContactsRequest](#s-updatecontactsrequest) · [AddPetRequest](#s-addpetrequest) · [BlockRequest](#s-blockrequest) · [UnblockRequest](#s-unblockrequest) · [UpdateDictSpeciesRequest](#s-updatedictspeciesrequest) · [SetDictSpeciesActiveRequest](#s-setdictspeciesactiverequest) · [Error](#s-error) · [BreedList](#s-breedlist) · [PriceItemList](#s-priceitemlist) · [StaffList](#s-stafflist) · [ClinicList](#s-cliniclist) · [PetList](#s-petlist) · [OwnerList](#s-ownerlist) · [DictSpeciesList](#s-dictspecieslist)

<a id="api-breed"></a>

## 1. Порода · `Breed`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/breeds/{id}`](#op-getbreed) | Порода по id | администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/breeds/views/breed-list`](#op-breedlist) | BreedList | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети |
| POST | [`/breeds`](#op-createbreed) | CreateBreed | администратор сети |
| POST | [`/breeds/{id}/update`](#op-updatebreed) | UpdateBreed | администратор сети |
| POST | [`/breeds/{id}/set-breed-active`](#op-setbreedactive) | SetBreedActive | администратор сети |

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

### 1.3. POST `/breeds` — CreateBreed

- **В модели:** [CreateBreed](model.md#createbreed) — `CreateBreed: создаёт Breed → Active`.
- **Кто:** администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [CreateBreedRequest](#s-createbreedrequest) (можно пустое).
- **Ответ 201:** создан Breed — [BreedView](#s-breedview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryCodeInvalid](model.md#dictionarycodeinvalid) `DictionaryCodeInvalid`, [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-updatebreed"></a>

### 1.4. POST `/breeds/{id}/update` — UpdateBreed

- **В модели:** [UpdateBreed](model.md#updatebreed) — `UpdateBreed: Active, Inactive → статус не меняется`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdateBreedRequest](#s-updatebreedrequest) (можно пустое).
- **Ответ 200:** Breed после команды — [BreedView](#s-breedview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-setbreedactive"></a>

### 1.5. POST `/breeds/{id}/set-breed-active` — SetBreedActive

- **В модели:** [SetBreedActive](model.md#setbreedactive) — `SetBreedActive: Active, Inactive → Active | Inactive`.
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
| POST | [`/price-items`](#op-createpriceitem) | CreatePriceItem | администратор сети |
| POST | [`/price-items/{id}/update`](#op-updatepriceitem) | UpdatePriceItem | администратор сети |
| POST | [`/price-items/{id}/set-price-item-active`](#op-setpriceitemactive) | SetPriceItemActive | администратор сети |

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

### 2.3. POST `/price-items` — CreatePriceItem

- **В модели:** [CreatePriceItem](model.md#createpriceitem) — `CreatePriceItem: создаёт PriceItem → Active`.
- **Кто:** администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [CreatePriceItemRequest](#s-createpriceitemrequest) (можно пустое).
- **Ответ 201:** создан PriceItem — [PriceItemView](#s-priceitemview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryCodeInvalid](model.md#dictionarycodeinvalid) `DictionaryCodeInvalid`, [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-updatepriceitem"></a>

### 2.4. POST `/price-items/{id}/update` — UpdatePriceItem

- **В модели:** [UpdatePriceItem](model.md#updatepriceitem) — `UpdatePriceItem: Active, Inactive → статус не меняется`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdatePriceItemRequest](#s-updatepriceitemrequest) (можно пустое).
- **Ответ 200:** PriceItem после команды — [PriceItemView](#s-priceitemview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-setpriceitemactive"></a>

### 2.5. POST `/price-items/{id}/set-price-item-active` — SetPriceItemActive

- **В модели:** [SetPriceItemActive](model.md#setpriceitemactive) — `SetPriceItemActive: Active, Inactive → Active | Inactive`.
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

<a id="api-clinic"></a>

## 4. Филиал · `Clinic`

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

### 4.1. GET `/clinics/{id}` — Филиал по id

- **В модели:** [Филиал по id](model.md#clinic).
- **Кто:** администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Clinic — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-openclinics"></a>

### 4.2. GET `/clinics/views/open-clinics` — Работающие филиалы

- **В модели:** [Работающие филиалы](model.md#openclinics) — `OpenClinics: self.status == 'Open'`.
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Clinic по порядку — [ClinicList](#s-cliniclist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-clinicsofstaff"></a>

### 4.3. GET `/clinics/views/clinics-of-staff` — Филиалы сотрудника

- **В модели:** [Филиалы сотрудника](model.md#clinicsofstaff) — `ClinicsOfStaff: input.staffId in self.vetIds || input.staffId in self.nurseIds || input.staffId in self.receptionistIds || input.staffId in self.managerIds`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `staffId` (в запросе, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Clinic по порядку — [ClinicList](#s-cliniclist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-openclinic"></a>

### 4.4. POST `/clinics` — Открыть филиал

- **В модели:** [Открыть филиал](model.md#openclinic) — `OpenClinic: создаёт Clinic → Open`.
- **Кто:** администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [OpenClinicRequest](#s-openclinicrequest) (можно пустое).
- **Ответ 201:** создан Clinic — [ClinicView](#s-clinicview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [ClinicCodeInvalid](model.md#cliniccodeinvalid) `ClinicCodeInvalid`, [NameEmpty](model.md#nameempty) `NameEmpty`, [PhoneInvalid](model.md#phoneinvalid) `PhoneInvalid`.

<a id="op-updateinfo"></a>

### 4.5. POST `/clinics/{id}/update-info` — Изменить сведения

- **В модели:** [Изменить сведения](model.md#updateinfo) — `UpdateInfo: Open, Suspended → статус не меняется`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdateInfoRequest](#s-updateinforequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [NameEmpty](model.md#nameempty) `NameEmpty`, [PhoneInvalid](model.md#phoneinvalid) `PhoneInvalid`.

<a id="op-assignstaff"></a>

### 4.6. POST `/clinics/{id}/assign-staff` — Включить в персонал

- **В модели:** [Включить в персонал](model.md#assignstaff) — `AssignStaff: Open, Suspended → статус не меняется`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [AssignStaffRequest](#s-assignstaffrequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [AlreadyOnStaff](model.md#alreadyonstaff) `AlreadyOnStaff`, [StaffNotActive](model.md#staffnotactive) `StaffNotActive`.

<a id="op-unassignstaff"></a>

### 4.7. POST `/clinics/{id}/unassign-staff` — Исключить из персонала

- **В модели:** [Исключить из персонала](model.md#unassignstaff) — `UnassignStaff: Open, Suspended → статус не меняется`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UnassignStaffRequest](#s-unassignstaffrequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [NotOnStaff](model.md#notonstaff) `NotOnStaff`.

<a id="op-suspend"></a>

### 4.8. POST `/clinics/{id}/suspend` — Временно закрыть

- **В модели:** [Временно закрыть](model.md#suspend) — `Suspend: Open → Suspended`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [SuspendRequest](#s-suspendrequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [ClinicSuspended](model.md#clinicsuspended) `ClinicSuspended`.

<a id="op-resume"></a>

### 4.9. POST `/clinics/{id}/resume` — Открыть снова

- **В модели:** [Открыть снова](model.md#resume) — `Resume: Suspended → Open`.
- **Кто:** администратор сети, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [ResumeRequest](#s-resumerequest) (можно пустое).
- **Ответ 200:** Clinic после команды — [ClinicView](#s-clinicview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [ClinicNotSuspended](model.md#clinicnotsuspended) `ClinicNotSuspended`.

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
- **Отказы по правилам (422):** [ChipTaken](model.md#chiptaken) `ChipTaken`, [PetDeceased](model.md#petdeceased) `PetDeceased`.

[↑ к содержанию](#содержание)

<a id="api-owner"></a>

## 6. Владелец · `Owner`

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

### 6.1. GET `/owners/{id}` — Владелец по id

- **В модели:** [Владелец по id](model.md#owner).
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Owner — [OwnerView](#s-ownerview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-ownerbyphone"></a>

### 6.2. GET `/owners/views/owner-by-phone` — Владелец по телефону

- **В модели:** [Владелец по телефону](model.md#ownerbyphone) — `OwnerByPhone: self.phone == input.phone`.
- **Кто:** администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `phone` (в запросе, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** Owner по порядку — [OwnerList](#s-ownerlist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-register"></a>

### 6.3. POST `/owners` — Зарегистрировать владельца

- **В модели:** [Зарегистрировать владельца](model.md#register) — `Register: создаёт Owner → Active`.
- **Кто:** администратор регистратуры.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Тело:** [RegisterRequest](#s-registerrequest) (можно пустое).
- **Ответ 201:** создан Owner — [OwnerView](#s-ownerview); заголовки `ETag`, `Location`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [422](#codes).
- **Отказы по правилам (422):** [EmailInvalid](model.md#emailinvalid) `EmailInvalid`, [NameEmpty](model.md#nameempty) `NameEmpty`, [PhoneInvalid](model.md#phoneinvalid) `PhoneInvalid`, [PhoneTaken](model.md#phonetaken) `PhoneTaken`.

<a id="op-updatecontacts"></a>

### 6.4. POST `/owners/{id}/update-contacts` — Изменить контакты

- **В модели:** [Изменить контакты](model.md#updatecontacts) — `UpdateContacts: Active, Blocked → статус не меняется`.
- **Кто:** владелец питомца, администратор регистратуры.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdateContactsRequest](#s-updatecontactsrequest) (можно пустое).
- **Ответ 200:** Owner после команды — [OwnerView](#s-ownerview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [EmailInvalid](model.md#emailinvalid) `EmailInvalid`, [NameEmpty](model.md#nameempty) `NameEmpty`, [NotYourRecord](model.md#notyourrecord) `NotYourRecord`, [PhoneInvalid](model.md#phoneinvalid) `PhoneInvalid`, [PhoneTaken](model.md#phonetaken) `PhoneTaken`.

<a id="op-addpet"></a>

### 6.5. POST `/owners/{id}/add-pet` — Завести питомца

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

### 6.6. POST `/owners/{id}/block` — Заблокировать

- **В модели:** [Заблокировать](model.md#block) — `Block: Active → Blocked`.
- **Кто:** управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [BlockRequest](#s-blockrequest) (можно пустое).
- **Ответ 200:** Owner после команды — [OwnerView](#s-ownerview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [OwnerBlocked](model.md#ownerblocked) `OwnerBlocked`, [PhoneTaken](model.md#phonetaken) `PhoneTaken`, [ReasonEmpty](model.md#reasonempty) `ReasonEmpty`.

<a id="op-unblock"></a>

### 6.7. POST `/owners/{id}/unblock` — Разблокировать

- **В модели:** [Разблокировать](model.md#unblock) — `Unblock: Blocked → Active`.
- **Кто:** управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UnblockRequest](#s-unblockrequest) (можно пустое).
- **Ответ 200:** Owner после команды — [OwnerView](#s-ownerview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [OwnerNotBlocked](model.md#ownernotblocked) `OwnerNotBlocked`, [PhoneTaken](model.md#phonetaken) `PhoneTaken`.

[↑ к содержанию](#содержание)

<a id="api-dictspecies"></a>

## 7. Вид животного · `DictSpecies`

| Метод | Путь | Что | Кто |
| --- | --- | --- | --- |
| GET | [`/dict-specieses/{id}`](#op-getdictspecies) | Вид животного по id | администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом |
| GET | [`/dict-specieses/views/dict-species-list`](#op-dictspecieslist) | DictSpeciesList | владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети |
| POST | [`/dict-specieses/{id}/update`](#op-updatedictspecies) | UpdateDictSpecies | администратор сети |
| POST | [`/dict-specieses/{id}/set-dict-species-active`](#op-setdictspeciesactive) | SetDictSpeciesActive | администратор сети |

<a id="op-getdictspecies"></a>

### 7.1. GET `/dict-specieses/{id}` — Вид животного по id

- **В модели:** [Вид животного по id](model.md#dictspecies).
- **Кто:** администратор сети, владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** DictSpecies — [DictSpeciesView](#s-dictspeciesview); заголовки `ETag`.
- **Ошибки:** [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-dictspecieslist"></a>

### 7.2. GET `/dict-specieses/views/dict-species-list` — DictSpeciesList

- **В модели:** [DictSpeciesList](model.md#dictspecieslist) — `DictSpeciesList: true`.
- **Кто:** владелец питомца, администратор регистратуры, врач, медсестра, управляющий филиалом, администратор сети.
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели).
- **Ответ 200:** DictSpecies по порядку — [DictSpeciesList](#s-dictspecieslist).
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes).

<a id="op-updatedictspecies"></a>

### 7.3. POST `/dict-specieses/{id}/update` — UpdateDictSpecies

- **В модели:** [UpdateDictSpecies](model.md#updatedictspecies) — `UpdateDictSpecies: Active, Inactive → статус не меняется`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [UpdateDictSpeciesRequest](#s-updatedictspeciesrequest) (можно пустое).
- **Ответ 200:** DictSpecies после команды — [DictSpeciesView](#s-dictspeciesview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes) · [422](#codes).
- **Отказы по правилам (422):** [DictionaryPeriodInvalid](model.md#dictionaryperiodinvalid) `DictionaryPeriodInvalid`.

<a id="op-setdictspeciesactive"></a>

### 7.4. POST `/dict-specieses/{id}/set-dict-species-active` — SetDictSpeciesActive

- **В модели:** [SetDictSpeciesActive](model.md#setdictspeciesactive) — `SetDictSpeciesActive: Active, Inactive → Active | Inactive`.
- **Кто:** администратор сети.
- **Параметры:** `id` (в пути, строка).
- **Заголовки:** `X-Actor`; `X-Actor-Id` (необязательный) — кто именно выполняет команду (actor.id в модели); `If-Match` (необязательный) — ETag из GET: выполнить, только если агрегат не менялся.
- **Тело:** [SetDictSpeciesActiveRequest](#s-setdictspeciesactiverequest) (можно пустое).
- **Ответ 200:** DictSpecies после команды — [DictSpeciesView](#s-dictspeciesview); заголовки `ETag`.
- **Ошибки:** [400](#codes) · [401](#codes) · [403](#codes) · [404](#codes) · [409](#codes) · [412](#codes).

[↑ к содержанию](#содержание)

<a id="api-schemas"></a>

## 8. Схемы

Тела запросов и ответов (JSON). Поля — как в модели; «только чтение» — вычисляемые.

<a id="s-breedview"></a>

### 8.1. `BreedView`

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

### 8.2. `PriceItemView`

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

### 8.3. `StaffView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Active`, `Dismissed`) | да |  |
| `name` | строка | да |  |
| `position` | строка (`Vet`, `Nurse`, `Receptionist`, `Manager`) | да |  |
| `dismissedOn` | дата, может быть null | да |  |
| `allowed` | список: строка (`ChangePosition`, `Dismiss`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-clinicview"></a>

### 8.4. `ClinicView`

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

<a id="s-petview"></a>

### 8.5. `PetView`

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

<a id="s-ownerview"></a>

### 8.6. `OwnerView`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `id` | строка | да |  |
| `status` | строка (`Active`, `Blocked`) | да |  |
| `name` | строка | да |  |
| `phone` | строка | да |  |
| `email` | строка, может быть null | да |  |
| `blockReason` | строка, может быть null | да |  |
| `allowed` | список: строка (`UpdateContacts`, `AddPet`, `Block`, `Unblock`) | да | только чтение; команды, которые участник запроса может вызвать сейчас: роль, статус и проверки без параметров команды (проверки с параметрами — только при вызове) |

<a id="s-dictspeciesview"></a>

### 8.7. `DictSpeciesView`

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

### 8.8. `CreateBreedRequest`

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

### 8.9. `UpdateBreedRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | нет |  |
| `validFrom` | дата, может быть null | нет |  |
| `validTo` | дата, может быть null | нет |  |
| `species` | строка (`Dog`, `Cat`, `Bird`, `Rodent`) | да |  |

<a id="s-setbreedactiverequest"></a>

### 8.10. `SetBreedActiveRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `active` | да/нет | нет |  |

<a id="s-createpriceitemrequest"></a>

### 8.11. `CreatePriceItemRequest`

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

### 8.12. `UpdatePriceItemRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | нет |  |
| `validFrom` | дата, может быть null | нет |  |
| `validTo` | дата, может быть null | нет |  |
| `price` | целое | да |  |

<a id="s-setpriceitemactiverequest"></a>

### 8.13. `SetPriceItemActiveRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `active` | да/нет | нет |  |

<a id="s-hirerequest"></a>

### 8.14. `HireRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `employeeId` | строка | да |  |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `position` | строка (`Vet`, `Nurse`, `Receptionist`, `Manager`) | да |  |

<a id="s-changepositionrequest"></a>

### 8.15. `ChangePositionRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `position` | строка (`Vet`, `Nurse`, `Receptionist`, `Manager`) | да |  |

<a id="s-dismissrequest"></a>

### 8.16. `DismissRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-openclinicrequest"></a>

### 8.17. `OpenClinicRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `code` | строка | да |  |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `address` | строка | да | сервер нормализует: убирает пробелы по краям |
| `phone` | строка | да |  |

<a id="s-updateinforequest"></a>

### 8.18. `UpdateInfoRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `address` | строка | да | сервер нормализует: убирает пробелы по краям |
| `phone` | строка | да |  |

<a id="s-assignstaffrequest"></a>

### 8.19. `AssignStaffRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `staffId` | строка | да | ID: Staff |

<a id="s-unassignstaffrequest"></a>

### 8.20. `UnassignStaffRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `staffId` | строка | да |  |

<a id="s-suspendrequest"></a>

### 8.21. `SuspendRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-resumerequest"></a>

### 8.22. `ResumeRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-updatepetrequest"></a>

### 8.23. `UpdatePetRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `birthDate` | дата, может быть null | нет |  |
| `color` | строка, может быть null | нет | сервер нормализует: убирает пробелы по краям |
| `specialMarks` | строка, может быть null | нет | сервер нормализует: убирает пробелы по краям |

<a id="s-setchiprequest"></a>

### 8.24. `SetChipRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `chipNumber` | строка | да |  |

<a id="s-addallergyrequest"></a>

### 8.25. `AddAllergyRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `allergy` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-removeallergyrequest"></a>

### 8.26. `RemoveAllergyRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `allergy` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-updateextrarequest"></a>

### 8.27. `UpdateExtraRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `extra` | объект | да |  |

<a id="s-markdeceasedrequest"></a>

### 8.28. `MarkDeceasedRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-registerrequest"></a>

### 8.29. `RegisterRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `phone` | строка | да |  |
| `email` | строка, может быть null | нет | сервер нормализует: убирает пробелы по краям, латиницу — в строчные |

<a id="s-updatecontactsrequest"></a>

### 8.30. `UpdateContactsRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `phone` | строка | да |  |
| `email` | строка, может быть null | нет | сервер нормализует: убирает пробелы по краям, латиницу — в строчные |

<a id="s-addpetrequest"></a>

### 8.31. `AddPetRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `name` | строка | да | сервер нормализует: убирает пробелы по краям |
| `species` | строка (`Dog`, `Cat`, `Bird`, `Rodent`) | да |  |
| `breedCode` | строка, может быть null | нет | ID: Breed |
| `birthDate` | дата, может быть null | нет |  |
| `sex` | строка (`Male`, `Female`, `Unknown`) | да |  |

<a id="s-blockrequest"></a>

### 8.32. `BlockRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `reason` | строка | да | сервер нормализует: убирает пробелы по краям |

<a id="s-unblockrequest"></a>

### 8.33. `UnblockRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |

<a id="s-updatedictspeciesrequest"></a>

### 8.34. `UpdateDictSpeciesRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `title` | строка | да |  |
| `sortOrder` | целое | да |  |
| `description` | строка, может быть null | нет |  |
| `validFrom` | дата, может быть null | нет |  |
| `validTo` | дата, может быть null | нет |  |
| `vaccinationIntervalDays` | целое | да |  |

<a id="s-setdictspeciesactiverequest"></a>

### 8.35. `SetDictSpeciesActiveRequest`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `active` | да/нет | нет |  |

<a id="s-error"></a>

### 8.36. `Error`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `error` | строка | да | код ошибки |
| `field` | строка | нет |  |
| `detail` | строка | нет |  |

<a id="s-breedlist"></a>

### 8.37. `BreedList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [BreedView](#s-breedview) | да |  |

<a id="s-priceitemlist"></a>

### 8.38. `PriceItemList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [PriceItemView](#s-priceitemview) | да |  |

<a id="s-stafflist"></a>

### 8.39. `StaffList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [StaffView](#s-staffview) | да |  |

<a id="s-cliniclist"></a>

### 8.40. `ClinicList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [ClinicView](#s-clinicview) | да |  |

<a id="s-petlist"></a>

### 8.41. `PetList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [PetView](#s-petview) | да |  |

<a id="s-ownerlist"></a>

### 8.42. `OwnerList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [OwnerView](#s-ownerview) | да |  |

<a id="s-dictspecieslist"></a>

### 8.43. `DictSpeciesList`

| Поле | Тип | Обязательно | Описание |
| --- | --- | --- | --- |
| `items` | список: [DictSpeciesView](#s-dictspeciesview) | да |  |

[↑ к содержанию](#содержание)
