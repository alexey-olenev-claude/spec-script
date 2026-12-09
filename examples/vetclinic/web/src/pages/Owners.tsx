import { useEffect, useState } from 'react'
import { hooks } from '../api'
import { go, href } from '../router'
import { Card, Loading, Problem, Status } from '../ui'

/** Поиск владельца по словам (часть ФИО и телефона, в любом порядке — правило модели), новый владелец. */
export function Owners({ q }: { q: string }) {
  const [text, setText] = useState(q)
  // запрос — в адресе (назад из карточки возвращает к тем же результатам); 300 мс после ввода
  useEffect(() => {
    const t = setTimeout(() => text.trim() !== q && go('owners', { q: text.trim() || undefined }), 300)
    return () => clearTimeout(t)
  }, [text, q])
  const found = hooks.useFindOwnersPages({ q, limit: 20 }, { enabled: !!q })
  const items = found.data?.pages.flatMap(p => p.items) ?? []
  return (
    <>
      <Card title="Владельцы">
        <input className="search" placeholder="ФИО или телефон: «иванов 0001»" value={text} onChange={e => setText(e.target.value)} autoFocus />
        <Problem error={found.error} />
        {q && found.isPending && <Loading />}
        {q && found.data && !items.length && <p className="muted">Никого не нашли — проверьте запрос или зарегистрируйте владельца ниже.</p>}
        <ul className="list">
          {items.map(o => (
            <li key={o.id}>
              <a href={href(`owner/${o.id}`)}>
                <span>{o.name}</span>
                <span className="muted">{o.phone}</span>
                {o.status !== 'Active' && <Status type="OwnerStatus" value={o.status} />}
              </a>
            </li>
          ))}
        </ul>
        {found.hasNextPage && <button className="ghost" onClick={() => found.fetchNextPage()}>Ещё</button>}
      </Card>
      <Register />
    </>
  )
}

function Register() {
  const register = hooks.useRegister({ onSuccess: o => go(`owner/${o.id}`) })
  const [name, setName] = useState(''), [phone, setPhone] = useState('+7'), [email, setEmail] = useState('')
  return (
    <Card title="Новый владелец">
      <form className="grid" onSubmit={e => { e.preventDefault(); register.mutate({ body: { name, phone, email: email || null } }) }}>
        <label>ФИО<input value={name} onChange={e => setName(e.target.value)} required /></label>
        <label>Телефон<input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+79160000000" required /></label>
        <label>E-mail<input value={email} onChange={e => setEmail(e.target.value)} type="email" /></label>
        <button disabled={register.isPending}>Зарегистрировать</button>
      </form>
      <Problem error={register.error} />
    </Card>
  )
}
