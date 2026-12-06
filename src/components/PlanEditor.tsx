import { CalendarClock, Check, Copy, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useCol } from '../data/store'
import type { Attachment, PlanWeek, Race } from '../data/types'
import { addDays, iso, longDate, parse, today } from '../lib/dates'
import { DAY_SHORT, mondayOf, OBJECTIVES, weekRange } from '../lib/plans'
import { Field } from './ui'
import { Attachments } from './Attachments'

export interface PlanDraft {
  title: string
  objective?: string
  goal?: string
  start?: string
  raceId?: string
  weeks: PlanWeek[]
  files?: Attachment[]
}

interface Row {
  day: number | null
  text: string
}
interface WeekDraft {
  label: string
  rows: Row[]
}

/** "Settimana 3" non è un'etichetta: è il numero, che mostriamo già */
const labelOf = (title: string) => (/^settimana\s*\d+$/i.test(title.trim()) ? '' : title.replace(/^settimana\s*\d+\s*[·:–-]?\s*/i, ''))
const toDraft = (weeks: PlanWeek[]): WeekDraft[] =>
  weeks.map((w) => ({ label: labelOf(w.title), rows: w.items.map((text, i) => ({ text, day: w.days?.[i] ?? null })) }))
const EMPTY_WEEK = (): WeekDraft => ({
  label: '',
  rows: [
    { day: 1, text: '' },
    { day: 3, text: '' },
    { day: 6, text: '' },
  ],
})

/**
 * Editor delle schede: settimane con le date, una seduta per riga con il suo giorno.
 * Usato per i programmi per obiettivo e per gli allenamenti assegnati al singolo atleta.
 */
export function PlanEditor({
  initial,
  onSave,
  saveLabel,
  extra,
  canSave = true,
}: {
  initial?: PlanDraft
  onSave: (d: PlanDraft) => Promise<void> | void
  saveLabel: string
  extra?: ReactNode // campi in più in cima (es. a chi assegnarlo)
  canSave?: boolean
}) {
  const races = useCol<Race>('races')
  const [title, setTitle] = useState('')
  const [objective, setObjective] = useState<string>()
  const [goal, setGoal] = useState('')
  const [start, setStart] = useState('')
  const [raceId, setRaceId] = useState('')
  const [weeks, setWeeks] = useState<WeekDraft[]>([EMPTY_WEEK()])
  const [files, setFiles] = useState<Attachment[]>([])
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setTitle(initial?.title ?? '')
    setObjective(initial?.objective)
    setGoal(initial?.goal ?? '')
    setStart(initial?.start ?? '')
    setRaceId(initial?.raceId ?? '')
    setWeeks(initial?.weeks.length ? toDraft(initial.weeks) : [EMPTY_WEEK()])
    setFiles(initial?.files ?? [])
  }, [initial])

  const upcoming = races.filter((r) => r.status !== 'proposta' && r.date >= today()).sort((a, b) => a.date.localeCompare(b.date))
  const race = races.find((r) => r.id === raceId)
  const sessions = weeks.reduce((s, w) => s + w.rows.filter((r) => r.text.trim()).length, 0)
  const ok = canSave && title.trim() && sessions > 0

  const setWeek = (wi: number, w: WeekDraft) => setWeeks(weeks.map((x, i) => (i === wi ? w : x)))
  const setRow = (wi: number, ri: number, r: Partial<Row>) => setWeek(wi, { ...weeks[wi], rows: weeks[wi].rows.map((x, i) => (i === ri ? { ...x, ...r } : x)) })
  // la scheda finisce la settimana della gara: si conta all'indietro
  const fitRace = () => race && setStart(iso(addDays(parse(mondayOf(race.date)), -(weeks.length - 1) * 7)))

  const save = async () => {
    if (!ok) return
    setBusy(true)
    const clean: PlanWeek[] = weeks
      .map((w, wi) => {
        const rows = w.rows.filter((r) => r.text.trim())
        return {
          title: w.label.trim() ? `Settimana ${wi + 1} · ${w.label.trim()}` : `Settimana ${wi + 1}`,
          items: rows.map((r) => r.text.trim()),
          days: rows.map((r) => r.day),
        }
      })
      .filter((w) => w.items.length)
    await onSave({ title: title.trim(), objective, goal: goal.trim() || undefined, start: start || undefined, raceId: raceId || undefined, weeks: clean, files: files.length ? files : undefined })
    setBusy(false)
  }

  return (
    <div className="form plan-editor">
      {extra}
      <Field label="Titolo">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="es. Mezza di primavera in 10 settimane" />
      </Field>
      <Field label="Obiettivo">
        <div className="chips-pick wrap">
          {OBJECTIVES.map((o) => (
            <button key={o} type="button" className={objective === o ? 'on' : ''} onClick={() => setObjective(objective === o ? undefined : o)}>
              {o}
            </button>
          ))}
        </div>
      </Field>
      <Field label="Indicazioni" hint="facoltativo: a chi è rivolto, ritmi, avvertenze">
        <textarea rows={3} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="es. chi corre già 30' di fila, 4 uscite a settimana; legenda dei ritmi" />
      </Field>
      <div className="two">
        <Field label="Gara obiettivo" hint="facoltativa">
          <select value={raceId} onChange={(e) => setRaceId(e.target.value)}>
            <option value="">—</option>
            {upcoming.map((r) => (
              <option key={r.id} value={r.id}>
                {r.title} ({longDate(r.date)})
              </option>
            ))}
          </select>
        </Field>
        <Field label="Inizio" hint="il lunedì della prima settimana">
          <input type="date" value={start} onChange={(e) => setStart(e.target.value ? mondayOf(e.target.value) : '')} />
        </Field>
      </div>
      {race && (
        <button type="button" className="link" onClick={fitRace}>
          <CalendarClock /> Fai finire la scheda la settimana della gara ({weeks.length} {weeks.length === 1 ? 'settimana' : 'settimane'})
        </button>
      )}

      <div className="field">
        <span className="field-label">Allegati</span>
        <Attachments files={files} onChange={setFiles} title={false} />
      </div>

      {weeks.map((w, wi) => (
        <section key={wi} className="week-edit">
          <header>
            <b>
              Settimana {wi + 1}
              {start && <small>{weekRange(start, wi)}</small>}
            </b>
            <button type="button" className="icon-btn" onClick={() => setWeeks([...weeks.slice(0, wi + 1), { label: w.label, rows: w.rows.map((r) => ({ ...r })) }, ...weeks.slice(wi + 1)])} aria-label="Duplica la settimana" title="Duplica">
              <Copy />
            </button>
            <button type="button" className="icon-btn" onClick={() => setWeeks(weeks.length > 1 ? weeks.filter((_, i) => i !== wi) : [EMPTY_WEEK()])} aria-label="Togli la settimana" title="Togli">
              <Trash2 />
            </button>
          </header>
          <input className="week-label" value={w.label} onChange={(e) => setWeek(wi, { ...w, label: e.target.value })} placeholder="Nota della settimana (es. scarico, test 10 km)" />
          {w.rows.map((r, ri) => (
            <div key={ri} className="row-edit">
              <select value={r.day ?? ''} onChange={(e) => setRow(wi, ri, { day: e.target.value === '' ? null : Number(e.target.value) })} aria-label="Giorno">
                <option value="">—</option>
                {DAY_SHORT.map((d, i) => (
                  <option key={d} value={i}>
                    {d}
                  </option>
                ))}
              </select>
              <input value={r.text} onChange={(e) => setRow(wi, ri, { text: e.target.value })} placeholder="es. 6 × 1000 m a ritmo 10 km, rec. 2'" />
              <button type="button" className="icon-btn" onClick={() => setWeek(wi, { ...w, rows: w.rows.filter((_, i) => i !== ri) })} aria-label="Togli la seduta">
                <X />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="link"
            onClick={() => {
              const used = new Set(w.rows.map((r) => r.day))
              const free = [1, 3, 5, 6, 0, 2, 4].find((d) => !used.has(d)) ?? null
              setWeek(wi, { ...w, rows: [...w.rows, { day: free, text: '' }] })
            }}
          >
            <Plus /> Seduta
          </button>
        </section>
      ))}
      <button type="button" className="btn ghost" onClick={() => setWeeks([...weeks, { label: '', rows: weeks[weeks.length - 1]?.rows.map((r) => ({ day: r.day, text: '' })) ?? EMPTY_WEEK().rows }])}>
        <Plus /> Aggiungi settimana
      </button>
      <p className="muted small">
        {weeks.length} {weeks.length === 1 ? 'settimana' : 'settimane'} · {sessions} sedute
        {start ? ` · dal ${longDate(start)}` : ' · senza date finché non scegli l’inizio'}
      </p>
      <button className="btn big" onClick={save} disabled={!ok || busy}>
        <Check /> {saveLabel}
      </button>
    </div>
  )
}
