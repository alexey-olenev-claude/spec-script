import { useSyncExternalStore } from 'react'

// Адреса экранов — в hash (#/schedule?day=…): сервис отдаёт index.html на любой путь, а адрес удобно копировать.
export interface Route {
  path: string[]
  query: URLSearchParams
}

const read = (): Route => {
  const [p, q] = location.hash.replace(/^#\/?/, '').split('?')
  return { path: p ? p.split('/').map(decodeURIComponent) : [], query: new URLSearchParams(q ?? '') }
}
let snap = read()
const listeners = new Set<() => void>()
addEventListener('hashchange', () => {
  snap = read()
  listeners.forEach(l => l())
})

export const useRoute = () =>
  useSyncExternalStore(cb => (listeners.add(cb), () => listeners.delete(cb)), () => snap)

export function go(path: string, query: Record<string, string | undefined> = {}) {
  const q = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1]))
  location.hash = '/' + path + (q.size ? '?' + q : '')
}

export const href = (path: string, query: Record<string, string | undefined> = {}) => {
  const q = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => !!e[1]))
  return '#/' + path + (q.size ? '?' + q : '')
}
