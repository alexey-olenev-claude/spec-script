import { useState } from 'react'
import { hooks } from '../api'
import type { AddPetRequest } from '../api/zz_api'
import { enumLabels } from '../api/zz_labels'
import { rub, when } from '../format'
import { href } from '../router'
import { Card, Field, Loading, Problem, Status } from '../ui'

/** Карточка владельца: контакты, питомцы (записать на приём), записи, счета; новый питомец. */
export function Owner({ id }: { id: string }) {
  const owner = hooks.useGetOwner(id)
  const pets = hooks.usePetsOfOwner({ ownerId: id })
  const appts = hooks.useAppointmentsOfOwner({ ownerId: id })
  const invoices = hooks.useInvoicesOfOwner({ ownerId: id })
  const o = owner.data
  if (owner.isPending) return <Loading what="владелец" />
  if (!o) return <Problem error={owner.error} />
  const petName = (pid: string) => pets.data?.items.find(p => p.id === pid)?.name ?? ''
  return (
    <>
      <Card title={<>{o.name} {o.status !== 'Active' && <Status type="OwnerStatus" value={o.status} />}</>}>
        <dl className="fields">
          <Field model="Owner" name="phone">{o.phone}</Field>
          <Field model="Owner" name="email">{o.email}</Field>
          {o.blockReason && <Field model="Owner" name="blockReason">{o.blockReason}</Field>}
        </dl>
      </Card>
      <Card title="Питомцы">
        <ul className="list">
          {pets.data?.items.map(p => (
            <li key={p.id} className="row">
              <span>{p.name}</span>
              <span className="muted">{enumLabels[`Species.${p.species}`] ?? p.species}</span>
              {p.status !== 'Alive' && <Status type="PetStatus" value={p.status} />}
              {p.status === 'Alive' && o.status === 'Active' && <a className="button" href={href('book', { owner: o.id, pet: p.id })}>Записать на приём</a>}
            </li>
          ))}
        </ul>
        {pets.data && !pets.data.items.length && <p className="muted">Питомцев пока нет.</p>}
        <AddPet ownerId={o.id} />
      </Card>
      <Card title="Записи">
        <ul className="list">
          {appts.data?.items.map(a => (
            <li key={a.id}>
              <a href={href(`appointment/${a.id}`)}>
                <span>{when(a.startsAt)}</span>
                <span>{petName(a.petId)}</span>
                <span className="muted">{a.reason}</span>
                <Status type="AppointmentStatus" value={a.status} />
              </a>
            </li>
          ))}
        </ul>
        {appts.data && !appts.data.items.length && <p className="muted">Записей нет.</p>}
      </Card>
      <Card title="Счета">
        <ul className="list">
          {invoices.data?.items.map(i => (
            <li key={i.id} className="row">
              <span>{i.number}</span>
              <span>{rub(i.total)}</span>
              {i.remaining > 0 && <span className="muted">к оплате {rub(i.remaining)}</span>}
              <Status type="InvoiceStatus" value={i.status} />
            </li>
          ))}
        </ul>
        {invoices.data && !invoices.data.items.length && <p className="muted">Счетов нет.</p>}
      </Card>
    </>
  )
}

function AddPet({ ownerId }: { ownerId: string }) {
  const add = hooks.useAddPet()
  const [open, setOpen] = useState(false)
  const [pet, setPet] = useState<AddPetRequest>({ name: '', species: 'Dog', sex: 'Unknown' })
  if (!open) return <button className="ghost" onClick={() => setOpen(true)}>Добавить питомца</button>
  const options = (type: string, values: string[]) => values.map(v => <option key={v} value={v}>{enumLabels[`${type}.${v}`] ?? v}</option>)
  return (
    <form className="grid" onSubmit={e => { e.preventDefault(); add.mutate({ id: ownerId, body: pet }, { onSuccess: () => { setOpen(false); setPet({ name: '', species: 'Dog', sex: 'Unknown' }) } }) }}>
      <label>Кличка<input value={pet.name} onChange={e => setPet({ ...pet, name: e.target.value })} required autoFocus /></label>
      <label>Вид<select value={pet.species} onChange={e => setPet({ ...pet, species: e.target.value as AddPetRequest['species'] })}>{options('Species', ['Dog', 'Cat', 'Bird', 'Rodent'])}</select></label>
      <label>Пол<select value={pet.sex} onChange={e => setPet({ ...pet, sex: e.target.value as AddPetRequest['sex'] })}>{options('PetSex', ['Male', 'Female', 'Unknown'])}</select></label>
      <button disabled={add.isPending}>Добавить</button>
      <Problem error={add.error} />
    </form>
  )
}
