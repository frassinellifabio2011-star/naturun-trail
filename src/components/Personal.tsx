import { CalendarDays, Check, ClipboardList, MessageSquare, Pencil, Plus, Trash2, UserRound } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { deleteDoc, newId, setDoc, updateDoc, useCol, useWhere } from '../data/store'
import type { Assigned, Member, Plan, Session } from '../data/types'
import { MyCalendar } from './MyCalendar'
import { longDate, relDays, timeAgo, today } from '../lib/dates'
import { altLabel, changesText, markSession, sessionsOf, shortDay, stateOf, totalSessions } from '../lib/plans'
import { useMe, useNames } from '../lib/session'
import { Avatar, Empty, Fab, Field, Sheet } from './ui'
import { PlanEditor, type PlanDraft } from './PlanEditor'
import { PlanView } from './PlanView'

const total = (a: Assigned) => totalSessions(a)
const pct = (a: Assigned) => Math.round(((a.done?.length ?? 0) / Math.max(1, total(a))) * 100)

/** Scheda "Per me": gli allenamenti che l'allenatore ha assegnato a te (o, per il direttivo, a tutti) */
export function PersonalTab({ onOpenSession, initialOpen, initialFocus }: { onOpenSession: (s: Session) => void; initialOpen?: string; initialFocus?: string }) {
  const { me, isCoach, isTrainer } = useMe()
  // atleti: si parte dal calendario; staff: dall'elenco degli atleti
  const [view, setView] = useState<'calendario' | 'schede'>(() => (isCoach ? 'schede' : 'calendario'))
  const mine = useWhere<Assigned>('assigned', 'memberId', me?.id)
  const all = useCol<Assigned>(isCoach ? 'assigned' : undefined)
  const name = useNames()
  const [open, setOpen] = useState<string | undefined>(initialOpen)
  const [form, setForm] = useState(false)
  const [editing, setEditing] = useState<Assigned>()
  const list = isCoach ? all : mine
  const current = list.find((a) => a.id === open)
  // direttivo: raggruppati per atleta
  const groups = new Map<string, Assigned[]>()
  for (const a of [...list].sort((x, y) => y.at - x.at)) groups.set(a.memberId, [...(groups.get(a.memberId) ?? []), a])

  const sheets = (
    <>
      <AssignedSheet a={current} open={!!open} focus={current?.id === initialOpen ? initialFocus : undefined} onClose={() => setOpen(undefined)} onEdit={(x) => (setOpen(undefined), setEditing(x), setForm(true))} />
      <AssignForm open={form} editing={editing} onClose={() => (setForm(false), setEditing(undefined))} />
    </>
  )
  const switcher = (
    <div className="segmented small my-cal-switch" role="tablist">
      {(isCoach ? (['schede', 'calendario'] as const) : (['calendario', 'schede'] as const)).map((v) => (
        <button key={v} role="tab" className={view === v ? 'on' : ''} onClick={() => setView(v)}>
          {v === 'calendario' ? (
            <>
              <CalendarDays /> {isCoach ? 'Il mio calendario' : 'Calendario'}
            </>
          ) : (
            <>
              <ClipboardList /> {isCoach ? 'Atleti' : 'Le mie schede'}
            </>
          )}
        </button>
      ))}
    </div>
  )
  if (view === 'calendario')
    return (
      <>
        {switcher}
        <p className="intro">I tuoi allenamenti personali, quelli di gruppo a cui hai detto “ci sono” e le gare a cui partecipi.</p>
        <MyCalendar onOpenAssigned={(id) => setOpen(id)} onOpenSession={onOpenSession} />
        {sheets}
      </>
    )
  return (
    <>
      {switcher}
      <p className="intro">
        {isCoach ? 'Programmi assegnati ai singoli atleti: ognuno vede solo i propri.' : 'Gli allenamenti che l’allenatore ha preparato apposta per te.'}
      </p>
      {!isCoach && <Upcoming list={mine} onOpen={setOpen} />}
      {list.length === 0 && <Empty title="Nessun allenamento personalizzato">{isTrainer ? 'Assegnane uno con il pulsante in basso.' : isCoach ? 'Li assegna chi ha il profilo Allenatore.' : 'Quando l’allenatore te ne assegna uno, lo trovi qui.'}</Empty>}
      {[...groups.entries()].map(([memberId, items]) => (
        <section key={memberId} className="personal-group">
          {isCoach && (
            <h3 className="who-head">
              <Avatar id={memberId} name={name(memberId)} size={26} /> {name(memberId)}
            </h3>
          )}
          {items.map((a) => (
            <button key={a.id} className="plan-card" onClick={() => setOpen(a.id)}>
              <ClipboardList />
              <span>
                <b>{a.title}</b>
                <small>
                  {a.weeks.length} settimane · {total(a)} sedute · da {name(a.by)}
                  {changesText(a) && ` · ${changesText(a)}`}
                  {a.feedback ? ' · c’è una nota' : ''}
                </small>
                <span className="progress">
                  <i style={{ width: `${pct(a)}%` }} />
                </span>
              </span>
              <em>{pct(a)}%</em>
            </button>
          ))}
        </section>
      ))}
      {isTrainer && (
        <Fab onClick={() => setForm(true)}>
          <Plus /> Assegna allenamento
        </Fab>
      )}
      {sheets}
    </>
  )
}

function AssignedSheet({ a, open, focus, onClose, onEdit }: { a?: Assigned; open: boolean; focus?: string; onClose: () => void; onEdit: (a: Assigned) => void }) {
  const { me, isTrainer } = useMe()
  const name = useNames()
  const last = useRef(a)
  if (a) last.current = a
  const x = a ?? last.current
  const [note, setNote] = useState('')
  useEffect(() => setNote(x?.feedback ?? ''), [x?.id, x?.feedback])
  if (!x) return null
  const mineToTick = x.memberId === me?.id || isTrainer
  const done = new Set(x.done ?? [])
  const isMine = x.memberId === me?.id
  return (
    <Sheet open={open} onClose={onClose} title={x.title} wide>
      <div className="race-detail">
        <p className="lead">
          <UserRound /> Per {name(x.memberId)} · da {name(x.by)}, {timeAgo(x.at)}
        </p>
        {!isMine && <Changes a={x} />}
        <PlanView
          key={`${x.id}-${focus ?? ''}`}
          plan={x}
          done={done}
          marks={x}
          focus={focus}
          canTick={mineToTick}
          own={isMine}
          onMark={(key, state, alt) => updateDoc<Assigned>('assigned', x.id, markSession(x, key, state, alt))}
        />
        <h3>
          <MessageSquare /> Nota per l'allenatore
        </h3>
        {x.memberId === me?.id ? (
          <div className="form">
            <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Com’è andata? Fatica, dolori, tempi…" className="note-box" />
            <button className="btn small" onClick={() => updateDoc<Assigned>('assigned', x.id, { feedback: note.trim() || undefined, updatedAt: Date.now() })} disabled={note.trim() === (x.feedback ?? '')}>
              <Check /> Salva la nota
            </button>
          </div>
        ) : (
          <p className="notes">{x.feedback || <span className="muted">Nessuna nota dall'atleta.</span>}</p>
        )}
        {isTrainer && (
          <div className="board-actions">
            <button className="btn ghost" onClick={() => onEdit(x)}>
              <Pencil /> Modifica
            </button>
            <button
              className="btn ghost danger"
              onClick={() => {
                if (confirm('Togliere questo allenamento all’atleta?')) {
                  deleteDoc('assigned', x.id)
                  onClose()
                }
              }}
            >
              <Trash2 /> Togli
            </button>
          </div>
        )}
      </div>
    </Sheet>
  )
}

/** Per l'allenatore: le sedute che l'atleta ha saltato o sostituito, dalla più recente */
function Changes({ a }: { a: Assigned }) {
  const list = sessionsOf(a)
    .filter((s) => ['altro', 'saltata'].includes(stateOf(a, s.key) ?? ''))
    .reverse()
  if (!list.length) return null
  return (
    <section className="plan-changes">
      <h3>Cosa è cambiato: {changesText(a)}</h3>
      <ul>
        {list.map((s) => {
          const alt = stateOf(a, s.key) === 'altro' ? a.alt?.[s.key] : undefined
          return (
            <li key={s.key}>
              <b>{alt ? `Ha fatto altro: ${altLabel(alt.kind)}` : 'Saltato'}</b>
              {alt?.note && <p>{alt.note}</p>}
              <small>
                {s.date ? shortDay(s.date) : `Settimana ${s.wi + 1}`} · {alt ? 'invece di' : 'era'}: {s.text}
              </small>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** Assegna (o modifica) un allenamento personale; `base` = programma da cui partire */
export function AssignForm({ open, editing, base, onClose }: { open: boolean; editing?: Assigned; base?: Plan; onClose: () => void }) {
  const { me } = useMe()
  const members = useCol<Member>('members').sort((a, b) => a.name.localeCompare(b.name))
  const plans = useCol<Plan>('plans')
  const [who, setWho] = useState('')
  const [from, setFrom] = useState<PlanDraft>()
  useEffect(() => {
    if (!open) return
    setWho(editing?.memberId ?? '')
    setFrom(editing ?? base)
  }, [open, editing, base])
  const save = async (d: PlanDraft) => {
    if (!me || !who) return
    if (editing) await updateDoc<Assigned>('assigned', editing.id, { ...d, memberId: who, updatedAt: Date.now() })
    else await setDoc<Assigned>('assigned', { ...d, id: newId(), memberId: who, by: me.id, at: Date.now(), done: [] })
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={editing ? 'Modifica allenamento' : 'Assegna un allenamento'} wide>
      {open && (
        <PlanEditor
          key={`${editing?.id ?? 'new'}-${from && 'id' in from ? from.id : 'x'}`}
          initial={from}
          onSave={save}
          canSave={!!who}
          saveLabel={editing ? 'Salva' : 'Assegna'}
          extra={
            <>
              <Field label="A chi">
                <select value={who} onChange={(e) => setWho(e.target.value)}>
                  <option value="">Scegli l'atleta…</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </Field>
              {!editing && !base && plans.length > 0 && (
                <Field label="Parti da un programma" hint="facoltativo: poi lo adatti all'atleta">
                  <select defaultValue="" onChange={(e) => setFrom(plans.find((p) => p.id === e.target.value))}>
                    <option value="">—</option>
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              <p className="muted small">Lo vede solo l'atleta scelto (e il direttivo). Gli arriva una notifica.</p>
            </>
          }
        />
      )}
    </Sheet>
  )
}

/** Le prossime sedute dei tuoi allenamenti personali, in ordine di data */
function Upcoming({ list, onOpen }: { list: Assigned[]; onOpen: (id: string) => void }) {
  const t = today()
  const next = useMemo(
    () =>
      list
        .flatMap((a) => sessionsOf(a).filter((s) => s.date && s.date >= t && !stateOf(a, s.key)).map((s) => ({ ...s, a })))
        .sort((x, y) => x.date!.localeCompare(y.date!))
        .slice(0, 3),
    [list, t],
  )
  if (!next.length) return null
  return (
    <section className="upcoming">
      <h2 className="sub">Prossime sedute</h2>
      {next.map((s) => (
        <button key={`${s.a.id}-${s.key}`} className={`cal-item ${s.date === t ? 'is-today' : ''}`} onClick={() => onOpen(s.a.id)}>
          <i className="t-seduta" />
          <span>
            <b>{s.text}</b>
            <small>
              {s.date === t ? 'Oggi' : `${longDate(s.date!)} · ${relDays(s.date!)}`} · {s.a.title}
            </small>
          </span>
        </button>
      ))}
    </section>
  )
}
