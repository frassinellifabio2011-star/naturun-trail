import { resultText } from '../lib/stats'
import { useNavigate } from 'react-router-dom'
import { useCol, useGroup, useWhere } from '../data/store'
import type { Assigned, Attendance, Entry, Race, Session } from '../data/types'
import { today } from '../lib/dates'
import { altLabel, sessionsOf, stateOf } from '../lib/plans'
import { useSessions } from '../lib/sessions'
import { useMe } from '../lib/session'
import { MonthCalendar, type CalEvent } from './MonthCalendar'

/**
 * Il mio calendario: le sedute dei miei allenamenti personali, gli allenamenti di gruppo
 * a cui ho detto "ci sono", le uscite del weekend (sempre) e le gare a cui partecipo.
 */
export function MyCalendar({
  onOpenAssigned,
  onOpenSession,
  compact,
  fixed,
}: {
  onOpenAssigned: (id: string) => void
  onOpenSession: (s: Session) => void
  compact?: boolean
  fixed?: boolean // anche gli allenamenti fissi della settimana, pure se non hai ancora risposto
}) {
  const { me } = useMe()
  const nav = useNavigate()
  const assigned = useWhere<Assigned>('assigned', 'memberId', me?.id)
  const sessions = useSessions(8)
  const going = new Set(useGroup<Attendance>('attendance').filter((a) => a.id === me?.id && a.going).map((a) => a.parentId))
  const races = useCol<Race>('races')
  const entries = new Map(useGroup<Entry>('entries').filter((e) => e.id === me?.id).map((e) => [e.parentId, e]))

  const events: CalEvent[] = []
  for (const a of assigned)
    for (const s of sessionsOf(a))
      if (s.date) {
        const st = stateOf(a, s.key)
        const how = st === 'altro' ? ` · hai fatto altro: ${altLabel(a.alt![s.key].kind)}` : st ? ` · ${st}` : ''
        events.push({ id: `a|${a.id}`, date: s.date, label: s.text, sub: `${a.title}${how}`, tone: st === 'fatta' || st === 'altro' ? 'fatta' : 'seduta' })
      }
  for (const s of sessions) {
    if (s.cancelled) continue
    const where = s.meetPlace ? `da Ferrara ${s.time} · ritrovo ${s.meetTime ? `${s.meetTime} ` : ''}${s.meetPlace}` : `${s.time} · ${s.place}`
    if (going.has(s.id)) events.push({ id: `s|${s.id}`, date: s.date, label: s.title, sub: `Di gruppo · ${where}`, tone: 'gruppo' })
    // le uscite del weekend ci sono sempre: l'atleta poi dice "ci sono" se viene
    else if (s.kind === 'weekend') events.push({ id: `s|${s.id}`, date: s.date, label: s.title, sub: `Uscita del weekend · ${where}`, tone: 'fisso' })
    else if (fixed) events.push({ id: `s|${s.id}`, date: s.date, label: s.title, sub: `Allenamento fisso · ${where}`, tone: 'fisso' })
  }
  for (const r of races) {
    const e = entries.get(r.id)
    if (!e || r.status === 'proposta') continue
    const bits = [e.distance, e.registered ? 'iscritto' : 'iscrizione da fare', e.bib && `pettorale ${e.bib}`, resultText(e.result)]
    events.push({ id: `r|${r.id}`, date: r.date, label: r.title, sub: bits.filter(Boolean).join(' · '), tone: e.registered ? 'iscritti' : 'aperta' })
  }
  // id unici per React: più sedute della stessa scheda nello stesso giorno
  const seen = new Map<string, number>()
  for (const ev of events) {
    const n = seen.get(ev.id + ev.date) ?? 0
    seen.set(ev.id + ev.date, n + 1)
    ev.id = `${ev.id}|${ev.date}|${n}`
  }

  // se questo mese non ha più niente, si parte dal mese del prossimo impegno
  const t = today()
  const next = events.filter((e) => e.date >= t).sort((a, b) => a.date.localeCompare(b.date))[0]
  const start = next && next.date.slice(0, 7) !== t.slice(0, 7) && !events.some((e) => e.date >= t && e.date.startsWith(t.slice(0, 7))) ? next.date.slice(0, 7) : t.slice(0, 7)

  return (
    <MonthCalendar
      key={start}
      startMonth={start}
      events={events}
      legend={[
        { tone: 'seduta', label: 'Il mio allenamento' },
        { tone: 'gruppo', label: 'Di gruppo (ci sono)' },
        { tone: 'fisso', label: fixed ? 'Di gruppo, da confermare' : 'Uscita, da confermare' },
        { tone: 'iscritti', label: 'Gara, iscritto' },
        { tone: 'aperta', label: 'Gara, iscrizione da fare' },
      ]}
      onPick={(id) => {
        const [kind, ref] = id.split('|')
        if (kind === 'a') onOpenAssigned(ref)
        else if (kind === 's') {
          const s = sessions.find((x) => x.id === ref)
          if (s) onOpenSession(s)
        } else nav(`/gare?gara=${ref}`)
      }}
      empty={compact ? 'Niente in programma: di’ “ci sono” a un allenamento o partecipa a una gara.' : 'Niente in programma questo mese.'}
      compact={compact}
    />
  )
}
