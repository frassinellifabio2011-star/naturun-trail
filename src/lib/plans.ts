// Schede di allenamento: settimane con date e sedute nei giorni.
import type { AltKind, AltWorkout, Assigned, PlanWeek } from '../data/types'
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

/** Allenamenti che l'atleta può fare al posto di quello assegnato */
export const ALT_KINDS: { id: AltKind; label: string }[] = [
  { id: 'trail', label: 'Trail' },
  { id: 'forza', label: 'Forza' },
  { id: 'bici', label: 'Bici' },
  { id: 'nuoto', label: 'Nuoto' },
  { id: 'stretching', label: 'Stretching' },
  { id: 'altro', label: 'Altro' },
]
export const altLabel = (k: AltKind) => ALT_KINDS.find((x) => x.id === k)?.label ?? 'Altro'

/** Com'è finita una seduta: fatta, sostituita con altro, saltata. undefined = ancora da fare */
export type SessionState = 'fatta' | 'altro' | 'saltata' | undefined
export function stateOf(a: Pick<Assigned, 'done' | 'skipped' | 'alt'>, key: string): SessionState {
  return a.done?.includes(key) ? 'fatta' : a.alt?.[key] ? 'altro' : a.skipped?.includes(key) ? 'saltata' : undefined
}

/** Le modifiche da salvare per dare a una seduta un solo stato (togliendola dagli altri) */
export function markSession(a: Pick<Assigned, 'done' | 'skipped' | 'alt'>, key: string, state: SessionState, alt?: { kind: AltKind; note?: string }): Partial<Assigned> {
  const list = (old: string[] | undefined, on: boolean) => [...(old ?? []).filter((k) => k !== key), ...(on ? [key] : [])]
  const out: Partial<Assigned> = { updatedAt: Date.now() }
  if (state === 'fatta' || a.done?.includes(key)) out.done = list(a.done, state === 'fatta')
  if (state === 'saltata' || a.skipped?.includes(key)) out.skipped = list(a.skipped, state === 'saltata')
  if (state === 'altro' || a.alt?.[key]) {
    const next: Record<string, AltWorkout> = { ...a.alt }
    delete next[key]
    const note = alt?.note?.trim()
    if (state === 'altro' && alt) next[key] = { kind: alt.kind, ...(note ? { note } : {}), at: Date.now() }
    out.alt = next
  }
  return out
}

/** "2 sostituite · 1 saltata" (vuoto se l'atleta ha seguito la scheda) */
export function changesText(a: Pick<Assigned, 'done' | 'skipped' | 'alt' | 'weeks'>) {
  const st = sessionsOf(a).map((s) => stateOf(a, s.key))
  const alt = st.filter((x) => x === 'altro').length
  const skip = st.filter((x) => x === 'saltata').length
  return [alt && `${alt} ${alt === 1 ? 'sostituita' : 'sostituite'}`, skip && `${skip} ${skip === 1 ? 'saltata' : 'saltate'}`].filter(Boolean).join(' · ')
}
