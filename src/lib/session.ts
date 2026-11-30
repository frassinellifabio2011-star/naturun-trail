// Chi sta usando l'app.
// - Con Firebase: l'account (Google o link via email) → users/{uid} → il suo profilo in anagrafica.
// - In modalità prova: il profilo scelto dall'elenco.
import { onAuthStateChanged, type User } from 'firebase/auth'
import { useSyncExternalStore } from 'react'
import { auth } from '../firebase'
import { isDemo, useCol, useDocument } from '../data/store'
import type { AppUser, Member } from '../data/types'

// ---- account Firebase
let authUser: User | null | undefined = undefined
const authListeners = new Set<() => void>()
if (!isDemo)
  onAuthStateChanged(auth, (u) => {
    authUser = u
    authListeners.forEach((l) => l())
  })
const subAuth = (l: () => void) => {
  authListeners.add(l)
  return () => authListeners.delete(l)
}
export const useAuthUser = () => useSyncExternalStore(subAuth, () => authUser)

// ---- profilo scelto (modalità prova)
const KEY = 'naturun-me'
const demoListeners = new Set<() => void>()
export function setMe(id: string | null) {
  if (id) localStorage.setItem(KEY, id)
  else localStorage.removeItem(KEY)
  demoListeners.forEach((l) => l())
}
const subDemo = (l: () => void) => {
  demoListeners.add(l)
  return () => demoListeners.delete(l)
}

export type State = 'loading' | 'out' | 'new' | 'pending' | 'active'

export function useMe(): { me?: Member; isBoard: boolean; isCoach: boolean; isTrainer: boolean; members: Member[]; state: State; user?: User; account?: AppUser } {
  const demoId = useSyncExternalStore(subDemo, () => localStorage.getItem(KEY))
  const user = useAuthUser()
  const account = useDocument<AppUser>('users', isDemo ? undefined : (user?.uid ?? undefined))
  const active = isDemo || account?.status === 'attivo'
  const member = useDocument<Member>('members', isDemo ? (demoId ?? undefined) : active ? account?.memberId : undefined)
  const members = useCol<Member>(isDemo || active ? 'members' : undefined)

  if (isDemo) {
    const me = member ?? undefined
    const staff = !!me && me.role !== 'atleta'
    return { me, isBoard: staff, isCoach: staff, isTrainer: me?.role === 'allenatore', members, state: me ? 'active' : 'out' }
  }
  if (user === undefined) return { isBoard: false, isCoach: false, isTrainer: false, members, state: 'loading' }
  if (!user) return { isBoard: false, isCoach: false, isTrainer: false, members, state: 'out' }
  if (account === undefined) return { isBoard: false, isCoach: false, isTrainer: false, members, state: 'loading', user }
  if (account === null) return { isBoard: false, isCoach: false, isTrainer: false, members, state: 'new', user }
  if (account.status !== 'attivo' || !account.memberId) return { isBoard: false, isCoach: false, isTrainer: false, members, state: 'pending', user, account }
  if (member === undefined) return { isBoard: false, isCoach: false, isTrainer: false, members, state: 'loading', user, account }
  if (!member) return { isBoard: false, isCoach: false, isTrainer: false, members, state: 'pending', user, account }
  // direttivo e allenatori hanno gli stessi poteri
  const staff = account.role === 'direttivo' || account.role === 'allenatore'
  // le schede di allenamento le scrive solo l'allenatore
  return { me: member, isBoard: staff, isCoach: staff, isTrainer: account.role === 'allenatore', members, state: 'active', user, account }
}

/** Nome di un membro dall'id */
export function useNames() {
  const members = useCol<Member>('members')
  const map = new Map(members.map((m) => [m.id, m.name]))
  return (id: string) => map.get(id) ?? (id === 'calendario' ? 'Calendario gare' : 'Ex atleta')
}
