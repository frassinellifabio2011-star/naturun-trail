import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { addDays, iso, longDate, parse, relDays, today } from '../lib/dates'

export interface CalEvent {
  id: string
  date: string // AAAA-MM-GG
  label: string
  sub?: string
  tone: string // classe del colore: es. "proposta", "aperta"…
  mine?: boolean // ci partecipi
}

const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre']
const DAYS = ['L', 'M', 'M', 'G', 'V', 'S', 'D']

/**
 * Calendario del mese: ogni evento è una barretta colorata nel suo giorno.
 * Toccando un giorno compare l'elenco di quel giorno; sotto, l'elenco del mese.
 */
export function MonthCalendar({
  events,
  legend,
  onPick,
  startMonth,
  empty,
  compact,
}: {
  events: CalEvent[]
  legend: { tone: string; label: string }[]
  onPick: (id: string) => void
  startMonth?: string // AAAA-MM
  empty?: ReactNode
  compact?: boolean // sotto, invece dell'elenco del mese, i prossimi 3 impegni
}) {
  const [ym, setYm] = useState(() => startMonth ?? today().slice(0, 7))
  const [day, setDay] = useState<string>()
  const byDate = useMemo(() => {
    const m = new Map<string, CalEvent[]>()
    for (const e of events) m.set(e.date, [...(m.get(e.date) ?? []), e])
    return m
  }, [events])

  const first = parse(`${ym}-01`)
  const lead = (first.getDay() + 6) % 7 // lunedì = 0
  const start = addDays(first, -lead)
  const cells = Array.from({ length: 42 }, (_, i) => iso(addDays(start, i)))
  const weeks = cells[35].slice(0, 7) === ym ? 6 : 5
  const shift = (n: number) => {
    const d = new Date(first.getFullYear(), first.getMonth() + n, 1)
    setYm(iso(d).slice(0, 7))
    setDay(undefined)
  }
  const monthEvents = events.filter((e) => e.date.startsWith(ym)).sort((a, b) => a.date.localeCompare(b.date))
  const t = today()
  const upcoming = [...events].filter((e) => e.date >= t).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3)
  const list = day ? (byDate.get(day) ?? []) : compact ? upcoming : monthEvents

  return (
    <div className="cal">
      <div className="cal-head">
        <button className="icon-btn" onClick={() => shift(-1)} aria-label="Mese precedente">
          <ChevronLeft />
        </button>
        <b>
          {MONTHS[first.getMonth()]} {first.getFullYear()}
        </b>
        <button className="icon-btn" onClick={() => shift(1)} aria-label="Mese successivo">
          <ChevronRight />
        </button>
      </div>
      <div className="cal-legend">
        {legend.map((l) => (
          <span key={l.tone}>
            <i className={`t-${l.tone}`} /> {l.label}
          </span>
        ))}
      </div>
      <div className="cal-grid" key={ym}>
        {DAYS.map((d, i) => (
          <span key={i} className="cal-dow">
            {d}
          </span>
        ))}
        {cells.slice(0, weeks * 7).map((d) => {
          const evs = byDate.get(d) ?? []
          const out = !d.startsWith(ym)
          return (
            <button
              key={d}
              className={`cal-day ${out ? 'out' : ''} ${d === t ? 'today' : ''} ${d === day ? 'sel' : ''} ${evs.length ? 'has' : ''}`}
              onClick={() => setDay(d === day || !evs.length ? undefined : d)}
              aria-label={`${longDate(d)}${evs.length ? `, ${evs.length} eventi` : ''}`}
            >
              <span className="n">{Number(d.slice(8))}</span>
              <span className="bars">
                {evs.slice(0, 3).map((e) => (
                  <i key={e.id} className={`t-${e.tone} ${e.mine ? 'mine' : ''}`}>
                    <span>{e.label}</span>
                  </i>
                ))}
                {evs.length > 3 && <small>+{evs.length - 3}</small>}
              </span>
            </button>
          )
        })}
      </div>
      <div className="cal-list">
        <h3>{day ? longDate(day) : compact ? 'Prossimi impegni' : `In ${MONTHS[first.getMonth()].toLowerCase()}`}</h3>
        {list.length === 0 && <p className="muted small">{empty ?? 'Niente in programma.'}</p>}
        {list.map((e) => (
          <button key={e.id} className="cal-item" onClick={() => onPick(e.id)}>
            <i className={`t-${e.tone}`} />
            <span>
              <b>{e.label}</b>
              <small>
                {day ? '' : `${compact ? relDays(e.date) : longDate(e.date)}`}
                {e.sub ? `${day ? '' : ' · '}${e.sub}` : ''}
              </small>
            </span>
            {e.mine && <em>ci sei</em>}
            <ChevronRight />
          </button>
        ))}
      </div>
    </div>
  )
}
