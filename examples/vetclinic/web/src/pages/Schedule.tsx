import { hooks } from '../api'
import type { AppointmentSlotView } from '../api/zz_api'
import { aggregateLabel } from '../api/zz_labels'
import { dayTitle, hm, shiftDay, today } from '../format'
import { go, href } from '../router'
import { Card, Loading, Problem, Status } from '../ui'

/** Расписание дня филиала: по врачам (порядок — из модели: ФИО врача, время), отменённых нет. */
export function Schedule({ clinicId, day }: { clinicId: string; day: string }) {
  const q = hooks.useClinicDay({ clinicId, day })
  const byVet = new Map<string, AppointmentSlotView[]>()
  for (const s of q.data?.items ?? []) byVet.set(s.vetName, [...(byVet.get(s.vetName) ?? []), s])
  const to = (d: string) => go('schedule', { day: d === today() ? undefined : d })
  return (
    <Card
      title={<>Расписание · {dayTitle(day)}</>}
      actions={
        <>
          <button className="ghost" onClick={() => to(shiftDay(day, -1))} aria-label="предыдущий день">←</button>
          <input type="date" value={day} onChange={e => e.target.value && to(e.target.value)} />
          <button className="ghost" onClick={() => to(shiftDay(day, 1))} aria-label="следующий день">→</button>
          {day !== today() && <button className="ghost" onClick={() => to(today())}>Сегодня</button>}
        </>
      }
    >
      <Problem error={q.error} />
      {q.isPending && <Loading />}
      {q.data && !q.data.items.length && <p className="muted">На этот день записей нет.</p>}
      <div className="vets">
        {[...byVet].map(([vet, slots]) => (
          <div className="vet" key={vet}>
            <h3>{vet}</h3>
            <ul className="slots">
              {slots.map(s => (
                <li key={s.id}>
                  <a href={href(`appointment/${s.id}`)} data-testid={`slot-${s.number}`}>
                    <time>{hm(s.startsAt)}</time>
                    <span className="pet">{s.petName}</span>
                    <span className="muted">{s.ownerPhone}</span>
                    <Status type="AppointmentStatus" value={s.status} />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="muted small">{aggregateLabel('Appointment')} — нажмите, чтобы подтвердить, отметить приход, перенести или отменить.</p>
    </Card>
  )
}
