// Archivio dei dati. In "modalità prova" i dati stanno sul dispositivo (localStorage);
// le funzioni hanno la stessa forma di Firestore (raccolte con percorso, documenti con id),
// così il passaggio a Firebase cambia solo questo file.
import { useSyncExternalStore } from 'react'
import { seed } from './seed'

type Doc = { id: string } & Record<string, unknown>
type Db = Record<string, Record<string, Doc>> // percorso raccolta → id → documento

const KEY = 'naturun-demo-v1'
let db: Db = load()
const listeners = new Set<() => void>()
let version = 0

function load(): Db {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* dati rovinati: ripartiamo dall'esempio */
  }
  return seed()
}
function save() {
  version++
  localStorage.setItem(KEY, JSON.stringify(db))
  listeners.forEach((l) => l())
}
window.addEventListener('storage', (e) => {
  if (e.key === KEY && e.newValue) {
    db = JSON.parse(e.newValue)
    version++
    listeners.forEach((l) => l())
  }
})

export const newId = () => Math.random().toString(36).slice(2, 10)

export function getDocs<T>(path: string): T[] {
  return Object.values(db[path] ?? {}) as unknown as T[]
}
export function getDoc<T>(path: string, id: string): T | undefined {
  return db[path]?.[id] as unknown as T | undefined
}
export async function setDoc<T extends { id: string }>(path: string, data: T) {
  db = { ...db, [path]: { ...(db[path] ?? {}), [data.id]: { ...data } as unknown as Doc } }
  save()
}
export async function updateDoc<T>(path: string, id: string, changes: Partial<T>) {
  const old = db[path]?.[id]
  if (!old) return
  db = { ...db, [path]: { ...db[path], [id]: { ...old, ...changes } as Doc } }
  save()
}
export async function deleteDoc(path: string, id: string) {
  if (!db[path]?.[id]) return
  const col = { ...db[path] }
  delete col[id]
  db = { ...db, [path]: col }
  // elimina anche le sottoraccolte (es. races/ID/entries)
  for (const p of Object.keys(db)) if (p.startsWith(`${path}/${id}/`)) delete db[p]
  save()
}

/** Ricomincia dai dati di esempio */
export function resetDemo() {
  db = seed()
  save()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
// cache per restituire lo stesso array finché i dati non cambiano
const cache = new Map<string, { v: number; data: unknown }>()

/** Elenco "vivo" di una raccolta: si aggiorna da solo quando i dati cambiano */
export function useCol<T>(path: string | undefined): T[] {
  return useSyncExternalStore(subscribe, () => {
    if (!path) return EMPTY as T[]
    const c = cache.get(path)
    if (c && c.v === version) return c.data as T[]
    const data = getDocs<T>(path)
    cache.set(path, { v: version, data })
    return data
  })
}
export function useDocument<T>(path: string, id: string | undefined): T | undefined {
  const all = useCol<T & { id: string }>(id ? path : undefined)
  return all.find((d) => d.id === id)
}
const EMPTY: unknown[] = []
