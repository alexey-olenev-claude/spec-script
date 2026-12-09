import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import { setDesk } from '../session'
import { Problem } from '../ui'

/** Вход за стойку: табельный номер и филиал. В продакшене участника даёт вход Keycloak (api.auth), здесь — разработка. */
export function Login({ onDone }: { onDone: () => void }) {
  const clinics = useQuery({ queryKey: ['api', 'openClinics', 'login'], queryFn: ({ signal }) => api.openClinics({ signal }) })
  const [staffId, setStaffId] = useState('')
  const [clinicId, setClinicId] = useState('')
  const [error, setError] = useState<unknown>()
  const chosen = clinicId || clinics.data?.items[0]?.id || ''
  return (
    <main className="login">
      <form
        className="card"
        onSubmit={async e => {
          e.preventDefault()
          setError(undefined)
          try {
            const s = await api.getStaff(staffId.trim())
            const c = await api.getClinic(chosen)
            if (!c.receptionistIds.includes(s.id)) throw new Error('не в регистратуре филиала')
            setDesk({ staffId: s.id, clinicId: c.id })
            onDone()
          } catch (x) {
            setError(x)
          }
        }}
      >
        <h1>Регистратура</h1>
        <label>
          Табельный номер
          <input value={staffId} onChange={e => setStaffId(e.target.value)} inputMode="numeric" autoFocus required />
        </label>
        <label>
          Филиал
          <select value={chosen} onChange={e => setClinicId(e.target.value)}>
            {clinics.data?.items.map(c => (
              <option key={c.id} value={c.id}>
                {c.name} — {c.address}
              </option>
            ))}
          </select>
        </label>
        <Problem error={clinics.error} />
        {error instanceof Error && !(error as { status?: number }).status ? (
          <div className="problem">Сотрудник {error.message}</div>
        ) : (
          <Problem error={error} />
        )}
        <button type="submit" disabled={!staffId || !chosen}>
          Войти
        </button>
        <p className="muted">Демо: табельный номер 1003 (Смирнова Ольга).</p>
      </form>
    </main>
  )
}
