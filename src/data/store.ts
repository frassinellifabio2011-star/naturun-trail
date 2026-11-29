// Archivio dei dati, con due modalità che hanno le stesse funzioni:
// - "live": Firebase (Firestore), dati condivisi tra tutti, aggiornati in tempo reale;
// - "prova": dati di esempio solo su questo dispositivo (localStorage).
import { useSyncExternalStore } from 'react'
import {
  collection,
  collectionGroup,
  query,
  where,
  deleteDoc as fsDelete,
  deleteField,
  doc,
  getDocs as fsGetDocs,
  onSnapshot,
  setDoc as fsSet,
  updateDoc as fsUpdate,
  writeBatch,
} from 'firebase/firestore'
import { fdb } from '../firebase'
import { seed } from './seed'

type Doc = { id: string } & Record<string, unknown>

const MODE_KEY = 'naturun-mode'
export const isDemo = localStorage.getItem(MODE_KEY) === 'demo'
export function setDemoMode(on: boolean) {
  if (on) localStorage.setItem(MODE_KEY, 'demo')
  else localStorage.removeItem(MODE_KEY)
  location.hash = '#/'
  location.reload()
}

export const newId = () => Math.random().toString(36).slice(2, 10)

/** Un salvataggio rifiutato dal database: lo mostriamo a chi sta usando l'app */
function failed(e: unknown): never {
  const code = (e as { code?: string }).code ?? ''
  const msg = code.includes('permission-denied')
    ? 'Non salvato: il database non lo permette. Il direttivo deve aggiornare le regole su Firebase.'
    : code.includes('unavailable')
      ? 'Sei senza connessione: riprova quando torna.'
      : 'Non salvato: qualcosa non ha funzionato. Riprova.'
  window.dispatchEvent(new CustomEvent('naturun-error', { detail: msg }))
  throw e
}

// ---------------------------------------------------------------- prova (sul dispositivo)
type Db = Record<string, Record<string, Doc>>
const KEY = 'naturun-demo-v6'
let db: Db = isDemo ? loadDemo() : {}
const demoListeners = new Set<() => void>()
let version = 0
function loadDemo(): Db {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* dati rovinati: ripartiamo dall'esempio */
  }
  return seed()
}
function saveDemo() {
  version++
  localStorage.setItem(KEY, JSON.stringify(db))
  demoListeners.forEach((l) => l())
}
export function resetDemo() {
  db = seed()
  saveDemo()
}

// ---------------------------------------------------------------- live (Firebase)
// un ascolto per percorso, condiviso tra tutti i componenti che lo usano
type Entry = { data: unknown; listeners: Set<() => void>; unsub?: () => void; timer?: ReturnType<typeof setTimeout> }
const live = new Map<string, Entry>()
const EMPTY: unknown[] = []

function liveEntry(key: string, start: (set: (d: unknown) => void) => () => void): Entry {
  let e = live.get(key)
  if (!e) {
    e = { data: undefined, listeners: new Set() }
    live.set(key, e)
  }
  if (!e.unsub) {
    const entry = e
    entry.unsub = start((d) => {
      entry.data = d
      entry.listeners.forEach((l) => l())
    })
  }
  return e
}
const subs = new Map<string, (l: () => void) => () => void>()
function subscribeLive(key: string, start: (set: (d: unknown) => void) => () => void) {
  const known = subs.get(key)
  if (known) return known
  const fn = (l: () => void) => {
    const e = liveEntry(key, start)
    clearTimeout(e.timer)
    e.listeners.add(l)
    return () => {
      e.listeners.delete(l)
      // si smette di ascoltare poco dopo che nessuno lo usa più (evita di riaprire a ogni cambio pagina)
      if (!e.listeners.size)
        e.timer = setTimeout(() => {
          if (!e.listeners.size) {
            e.unsub?.()
            e.unsub = undefined
          }
        }, 30000)
    }
  }
  subs.set(key, fn)
  return fn
}
const colStart = (path: string) => (set: (d: unknown) => void) =>
  onSnapshot(
    collection(fdb, path),
    (snap) => set(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
    (err) => {
      console.warn('Lettura non permessa', path, err.code)
      set(EMPTY)
    },
  )
const docStart = (path: string, id: string) => (set: (d: unknown) => void) =>
  onSnapshot(
    doc(fdb, path, id),
    (snap) => set(snap.exists() ? { ...snap.data(), id: snap.id } : null),
    (err) => {
      console.warn('Lettura non permessa', `${path}/${id}`, err.code)
      set(null)
    },
  )

// ---------------------------------------------------------------- funzioni comuni
const demoSubscribe = (l: () => void) => {
  demoListeners.add(l)
  return () => demoListeners.delete(l)
}
const cache = new Map<string, { v: number; data: unknown }>()
const noop = () => () => {}

/** Elenco "vivo" di una raccolta: si aggiorna da solo quando i dati cambiano */
export function useCol<T>(path: string | undefined): T[] {
  return useSyncExternalStore(
    !path ? noop : isDemo ? demoSubscribe : subscribeLive(`c:${path}`, colStart(path)),
    () => {
      if (!path) return EMPTY as T[]
      if (!isDemo) return ((live.get(`c:${path}`)?.data as T[]) ?? EMPTY) as T[]
      const c = cache.get(path)
      if (c && c.v === version) return c.data as T[]
      const data = Object.values(db[path] ?? {}) as unknown as T[]
      cache.set(path, { v: version, data })
      return data
    },
  )
}

/** Un documento "vivo". undefined = sto caricando, null = non esiste */
const groupStart = (name: string) => (set: (d: unknown) => void) =>
  onSnapshot(
    collectionGroup(fdb, name),
    (snap) => set(snap.docs.map((d) => ({ ...d.data(), id: d.id, parentId: d.ref.parent.parent?.id ?? '' }))),
    (err) => {
      console.warn('Lettura non permessa', name, err.code)
      set(EMPTY)
    },
  )

/**
 * Tutti i documenti di un tipo di sottoraccolta, da ogni gara o seduta (es. tutte le
 * presenze di tutti gli allenamenti). parentId = la gara/seduta a cui appartengono.
 */
export function useGroup<T>(name: string): (T & { parentId: string })[] {
  return useSyncExternalStore(isDemo ? demoSubscribe : subscribeLive(`g:${name}`, groupStart(name)), () => {
    if (!isDemo) return ((live.get(`g:${name}`)?.data as (T & { parentId: string })[]) ?? EMPTY) as (T & { parentId: string })[]
    const k = `g:${name}`
    const c = cache.get(k)
    if (c && c.v === version) return c.data as (T & { parentId: string })[]
    const data = Object.entries(db)
      .filter(([p]) => p.endsWith(`/${name}`))
      .flatMap(([p, docs]) => Object.values(docs).map((d) => ({ ...d, parentId: p.split('/')[1] })))
    cache.set(k, { v: version, data })
    return data as unknown as (T & { parentId: string })[]
  })
}

const queryStart = (path: string, field: string, value: string) => (set: (d: unknown) => void) =>
  onSnapshot(
    query(collection(fdb, path), where(field, '==', value)),
    (snap) => set(snap.docs.map((d) => ({ ...d.data(), id: d.id }))),
    (err) => {
      console.warn('Lettura non permessa', path, err.code)
      set(EMPTY)
    },
  )

/** Solo i documenti di una raccolta con campo = valore (es. gli allenamenti assegnati a me) */
export function useWhere<T>(path: string, field: string, value: string | undefined): T[] {
  return useSyncExternalStore(
    !value ? noop : isDemo ? demoSubscribe : subscribeLive(`q:${path}:${field}:${value}`, queryStart(path, field, value)),
    () => {
      if (!value) return EMPTY as T[]
      if (!isDemo) return ((live.get(`q:${path}:${field}:${value}`)?.data as T[]) ?? EMPTY) as T[]
      const k = `q:${path}:${field}:${value}`
      const c = cache.get(k)
      if (c && c.v === version) return c.data as T[]
      const data = Object.values(db[path] ?? {}).filter((d) => d[field] === value) as unknown as T[]
      cache.set(k, { v: version, data })
      return data
    },
  )
}

export function useDocument<T>(path: string, id: string | undefined): T | undefined | null {
  return useSyncExternalStore(
    !id ? noop : isDemo ? demoSubscribe : subscribeLive(`d:${path}/${id}`, docStart(path, id)),
    () => {
      if (!id) return undefined
      if (!isDemo) return live.get(`d:${path}/${id}`)?.data as T | undefined | null
      return (db[path]?.[id] as unknown as T) ?? null
    },
  )
}

export async function setDoc<T extends { id: string }>(path: string, data: T) {
  if (isDemo) {
    db = { ...db, [path]: { ...(db[path] ?? {}), [data.id]: { ...data } as unknown as Doc } }
    return saveDemo()
  }
  await fsSet(doc(fdb, path, data.id), data).catch(failed)
}

export async function updateDoc<T>(path: string, id: string, changes: Partial<T>) {
  if (isDemo) {
    const old = db[path]?.[id]
    if (!old) return
    db = { ...db, [path]: { ...db[path], [id]: { ...old, ...changes } as Doc } }
    return saveDemo()
  }
  // un campo messo a "undefined" va tolto dal documento
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(changes as object)) out[k] = v === undefined ? deleteField() : v
  await fsUpdate(doc(fdb, path, id), out).catch(failed)
}

const SUB: Record<string, string[]> = {
  races: ['entries', 'comments', 'rides'],
  sessions: ['attendance', 'comments', 'rides'],
  polls: ['votes'],
  plans: ['progress'],
  files: ['chunks'],
}
export async function deleteDoc(path: string, id: string) {
  if (isDemo) {
    if (!db[path]?.[id]) return
    const col = { ...db[path] }
    delete col[id]
    db = { ...db, [path]: col }
    for (const p of Object.keys(db)) if (p.startsWith(`${path}/${id}/`)) delete db[p]
    return saveDemo()
  }
  // su Firebase le sottoraccolte (partecipanti, commenti, presenze) vanno tolte a mano
  for (const sub of SUB[path] ?? []) {
      const snap = await fsGetDocs(collection(fdb, path, id, sub)).catch(() => undefined)
      for (const d of snap?.docs ?? []) await fsDelete(d.ref)
    }
  await fsDelete(doc(fdb, path, id)).catch(failed)
}

/** Legge una volta tutti i documenti di una raccolta (senza restare in ascolto) */
export async function fetchCol<T>(path: string): Promise<T[]> {
  if (isDemo) return Object.values(db[path] ?? {}) as unknown as T[]
  const snap = await fsGetDocs(collection(fdb, path))
  return snap.docs.map((d) => ({ ...d.data(), id: d.id }) as T)
}

/** Più scritture insieme: o vanno tutte o nessuna */
export async function runBatch(ops: ({ type: 'set'; path: string; data: Doc } | { type: 'update'; path: string; id: string; data: Record<string, unknown> })[]) {
  if (isDemo) {
    for (const o of ops) o.type === 'set' ? await setDoc(o.path, o.data) : await updateDoc(o.path, o.id, o.data)
    return
  }
  const b = writeBatch(fdb)
  for (const o of ops) {
    if (o.type === 'set') b.set(doc(fdb, o.path, o.data.id), o.data)
    else {
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(o.data)) out[k] = v === undefined ? deleteField() : v
      b.update(doc(fdb, o.path, o.id), out)
    }
  }
  await b.commit().catch(failed)
}

window.addEventListener('storage', (e) => {
  if (isDemo && e.key === KEY && e.newValue) {
    db = JSON.parse(e.newValue)
    version++
    demoListeners.forEach((l) => l())
  }
})
