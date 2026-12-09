// Кто работает за стойкой: сотрудник (табельный номер) и филиал. Вход Keycloak (сессия в cookie) — сервис сам знает
// участника; в разработке (демо в памяти, VET_DEV_HEADERS) — заголовки X-Actor / X-Actor-Id от выбранного здесь.
export interface Desk {
  staffId: string
  clinicId: string
}

const KEY = 'vetclinic.desk'

export function loadDesk(): Desk | undefined {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Desk | null
    return v?.staffId && v.clinicId ? v : undefined
  } catch {
    return undefined
  }
}

export function saveDesk(d: Desk | undefined) {
  try {
    if (d) localStorage.setItem(KEY, JSON.stringify(d))
    else localStorage.removeItem(KEY)
  } catch {
    /* хранилище недоступно — вход до перезагрузки */
  }
}

let current = loadDesk()
export const desk = () => current
export function setDesk(d: Desk | undefined) {
  current = d
  saveDesk(d)
}
