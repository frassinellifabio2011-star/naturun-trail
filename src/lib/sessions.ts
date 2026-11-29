// Allenamenti: quelli fissi (es. martedì e giovedì) vengono generati dal modello per le
// prossime settimane; le modifiche (programma, annullato) e le uscite del weekend sono salvate.
import { useMemo } from 'react'
import { useCol } from '../data/store'
import type { Session, TrainingTemplate } from '../data/types'
import { addDays, iso, today } from './dates'

export function useSessions(weeks = 3) {
  const templates = useCol<TrainingTemplate>('templates')
  const saved = useCol<Session>('sessions')
  return useMemo(() => {
    const byId = new Map(saved.map((s) => [s.id, s]))
    const out: Session[] = []
    const start = new Date()
    for (let i = 0; i < weeks * 7; i++) {
      const day = addDays(start, i)
      for (const t of templates.filter((t) => t.weekday === day.getDay())) {
        const date = iso(day)
        const id = `${t.id}-${date}`
        out.push({
          id,
          date,
          time: t.time,
          end: t.end,
          place: t.place,
          title: t.title,
          program: t.focus,
          kind: 'settimanale',
          templateId: t.id,
          createdAt: 0,
          ...byId.get(id),
        })
      }
    }
    // uscite del weekend e sedute aggiunte a mano (dalla data di oggi)
    for (const s of saved) if (!s.templateId && s.date >= today()) out.push(s)
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time))
  }, [templates, saved, weeks])
}
