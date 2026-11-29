// Statistiche calcolate dai dati della società: gare (con distanze e tempi) e presenze.
import type { Attendance, Entry, Race, Session } from '../data/types'
import { today } from './dates'

/** "21 km", "21,1 km", "15 km · 600 m D+" → 21 / 21.1 / 15 */
export function km(label?: string) {
  const m = label?.match(/(\d+(?:[.,]\d+)?)\s*k/i) ?? label?.match(/^\s*(\d+(?:[.,]\d+)?)\s*$/)
  return m ? Number(m[1].replace(',', '.')) : undefined
}
/** "1:42:10" o "42:10" → secondi */
export function seconds(t?: string) {
  if (!t) return undefined
  const p = t.trim().split(/[:.']/).map(Number)
  if (p.some(Number.isNaN) || p.length < 2 || p.length > 3) return undefined
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1]
}
export function hms(sec: number) {
  sec = Math.round(sec) // prima si arrotonda, così 299,8 s diventa 5:00 e non 4:60
  const h = Math.floor(sec / 3600),
    m = Math.floor((sec % 3600) / 60),
    s = sec % 60
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}
/** passo al km, es. "4:52/km" */
export const pace = (sec: number, k: number) => `${hms(sec / k)}/km`

/** Distanze "classiche": i record si confrontano su queste (con un po' di tolleranza) */
const CLASSIC = [
  { label: '5 km', km: 5 },
  { label: '10 km', km: 10 },
  { label: 'Mezza (21 km)', km: 21.0975 },
  { label: 'Maratona', km: 42.195 },
]
export function distanceLabel(k: number) {
  const c = CLASSIC.find((c) => Math.abs(c.km - k) / c.km < 0.04)
  return c ? c.label : `${String(Math.round(k * 10) / 10).replace('.', ',')} km`
}

export type Period = 'anno' | 'scorso' | 'sempre'
export function inPeriod(date: string, p: Period) {
  const y = new Date().getFullYear()
  if (p === 'sempre') return true
  return date.startsWith(String(p === 'anno' ? y : y - 1))
}

export interface Run {
  race: Race
  entry: Entry & { parentId: string }
  km?: number
  sec?: number
}

/** Le gare corse (concluse o con data passata) con distanza e tempo di ognuno */
export function runs(races: Race[], entries: (Entry & { parentId: string })[], period: Period): Run[] {
  const byId = new Map(races.map((r) => [r.id, r]))
  const out: Run[] = []
  for (const e of entries) {
    const race = byId.get(e.parentId)
    if (!race || !(race.status === 'conclusa' || race.date < today()) || race.status === 'proposta') continue
    if (!inPeriod(race.date, period)) continue
    out.push({ race, entry: e, km: km(e.distance ?? race.distances[0]), sec: seconds(e.result) })
  }
  return out.sort((a, b) => b.race.date.localeCompare(a.race.date))
}

/** Miglior tempo per distanza */
export function bests(list: Run[]) {
  const map = new Map<string, Run>()
  for (const r of list) {
    if (!r.km || !r.sec) continue
    const key = distanceLabel(r.km)
    const cur = map.get(key)
    if (!cur || r.sec < cur.sec!) map.set(key, r)
  }
  return [...map.entries()].sort((a, b) => a[1].km! - b[1].km!)
}

/** Presenze passate: "ci sono" a sedute già fatte */
export function attended(att: (Attendance & { parentId: string })[], sessions: Session[], period: Period) {
  const saved = new Map(sessions.map((s) => [s.id, s]))
  return att.filter((a) => {
    if (!a.going) return false
    // le sedute fisse hanno la data nell'id ("mar-2026-12-01"); le uscite del weekend nel documento
    const date = saved.get(a.parentId)?.date ?? a.parentId.match(/(\d{4}-\d{2}-\d{2})$/)?.[1]
    if (!date || date >= today() || saved.get(a.parentId)?.cancelled) return false
    return inPeriod(date, period)
  })
}

/** Sfida del mese: presenze agli allenamenti già fatti nel mese (AAAA-MM) */
export function monthChallenge(att: (Attendance & { parentId: string })[], sessions: Session[], month: string) {
  const saved = new Map(sessions.map((s) => [s.id, s]))
  const count = new Map<string, number>()
  for (const a of att) {
    if (!a.going) continue
    const date = saved.get(a.parentId)?.date ?? a.parentId.match(/(\d{4}-\d{2}-\d{2})$/)?.[1]
    if (!date || !date.startsWith(month) || date >= today() || saved.get(a.parentId)?.cancelled) continue
    count.set(a.id, (count.get(a.id) ?? 0) + 1)
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1])
}
export const MONTHS = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
