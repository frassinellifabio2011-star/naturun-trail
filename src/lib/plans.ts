// Schede di allenamento: settimane con date e sedute nei giorni.
import type { PlanWeek } from '../data/types'
import { addDays, iso, parse } from './dates'

export const OBJECTIVES = ['5–10 km', 'Mezza maratona', 'Maratona', 'Trail', 'Ultra trail', 'Base e ripresa', 'Altro'] as const
export const DAY_SHORT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom']

/** Il lunedì della settimana di una data */
export function mondayOf(date: string) {
  const d = parse(date)
  return iso(addDays(d, -((d.getDay() + 6) % 7)))
}
/** Lunedì della settimana wi (0 = la prima) */
export const weekMonday = (start: string, wi: number) => iso(addDays(parse(start), wi * 7))
/** Data di una seduta, se la scheda ha una data di inizio e la seduta un giorno */
export function sessionDate(start: string | undefined, wi: number, day: number | null | undefined) {
  if (!start || day == null) return undefined
  return iso(addDays(parse(start), wi * 7 + day))
}
const MO = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']
const dm = (s: string) => `${Number(s.slice(8))} ${MO[Number(s.slice(5, 7)) - 1]}`
/** "2–8 dic" o "30 dic – 5 gen" */
export function weekRange(start: string, wi: number) {
  const a = weekMonday(start, wi)
  const b = iso(addDays(parse(a), 6))
  return a.slice(5, 7) === b.slice(5, 7) ? `${Number(a.slice(8))}–${dm(b)}` : `${dm(a)} – ${dm(b)}`
}
export const shortDay = (s: string) => `${DAY_SHORT[(parse(s).getDay() + 6) % 7]} ${dm(s)}`

/** Tutte le sedute in ordine: settimana, giorno, posizione */
export function sessionsOf(p: { weeks: PlanWeek[]; start?: string }) {
  const out: { wi: number; si: number; key: string; text: string; day: number | null; date?: string }[] = []
  p.weeks.forEach((w, wi) => {
    const list = w.items.map((text, si) => ({ wi, si, key: `${wi}-${si}`, text, day: w.days?.[si] ?? null, date: sessionDate(p.start, wi, w.days?.[si]) }))
    list.sort((a, b) => (a.day ?? 9) - (b.day ?? 9) || a.si - b.si)
    out.push(...list)
  })
  return out
}
export const totalSessions = (p: { weeks: PlanWeek[] }) => p.weeks.reduce((s, w) => s + w.items.length, 0)
