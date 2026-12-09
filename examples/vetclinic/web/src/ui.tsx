import type { ReactNode } from 'react'
import { ApiError } from './api/zz_api'
import { enumLabel, fieldLabel } from './api/zz_labels'

/** Статус — подписью из модели и цветом по смыслу. */
export function Status({ type, value }: { type: string; value: string }) {
  return <span className={`status status-${value}`}>{enumLabel(type, value)}</span>
}

/** Ошибка запроса: текст из модели (подпись или описание ошибки), иначе — по статусу ответа. */
export function Problem({ error }: { error: unknown }) {
  if (!error) return null
  const title = error instanceof ApiError ? error.title : 'Нет связи с сервисом'
  return (
    <div className="problem" role="alert">
      {title}
    </div>
  )
}

export function Loading({ what }: { what?: string }) {
  return <div className="muted">Загрузка{what ? ` — ${what}` : ''}…</div>
}

/** Поле карточки: подпись — из модели (fieldLabel). */
export function Field({ model, name, children }: { model: string; name: string; children: ReactNode }) {
  return (
    <div className="field">
      <dt>{fieldLabel(model, name)}</dt>
      <dd>{children ?? '—'}</dd>
    </div>
  )
}

export function Card({ title, actions, children }: { title: ReactNode; actions?: ReactNode; children: ReactNode }) {
  return (
    <section className="card">
      <header>
        <h2>{title}</h2>
        {actions && <div className="actions">{actions}</div>}
      </header>
      {children}
    </section>
  )
}
