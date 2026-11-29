// Chi sta usando l'app. In modalità prova si sceglie il profilo dall'elenco;
// con Firebase sarà l'account Google collegato al profilo dell'atleta.
import { useSyncExternalStore } from 'react'
import { useCol } from '../data/store'
import type { Member } from '../data/types'

const KEY = 'naturun-me'
const listeners = new Set<() => void>()

export function setMe(id: string | null) {
  if (id) localStorage.setItem(KEY, id)
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}
const getId = () => localStorage.getItem(KEY)
const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useMe() {
  const id = useSyncExternalStore(subscribe, getId)
  const members = useCol<Member>('members')
  const me = members.find((m) => m.id === id)
  return { me, isBoard: me?.role === 'direttivo', members }
}

/** Nome di un membro dall'id */
export function useNames() {
  const members = useCol<Member>('members')
  const map = new Map(members.map((m) => [m.id, m.name]))
  return (id: string) => map.get(id) ?? 'Ex atleta'
}
