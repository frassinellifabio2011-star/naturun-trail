import { Check, ClipboardList, MessageSquare, Plus, Trash2, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { deleteDoc, newId, setDoc, updateDoc, useCol, useWhere } from '../data/store'
import type { Assigned, Member, Plan } from '../data/types'
import { timeAgo } from '../lib/dates'
import { useMe, useNames } from '../lib/session'
import { parsePlan, toText } from '../pages/Plans'
import { Avatar, Empty, Fab, Field, Sheet } from './ui'

const total = (a: Assigned) => a.weeks.reduce((s, w) => s + w.items.length, 0)
const pct = (a: Assigned) => Math.round(((a.done?.length ?? 0) / Math.max(1, total(a))) * 100)

/** Scheda "Per me": gli allenamenti che l'allenatore ha assegnato a te (o, per il direttivo, a tutti) */
export function PersonalTab() {
  const { me, isCoach } = useMe()
  const mine = useWhere<Assigned>('assigned', 'memberId', me?.id)
  const all = useCol<Assigned>(isCoach ? 'assigned' : undefined)
  const name = useNames()
  const [open, setOpen] = useState<string>()
  const [form, setForm] = useState(false)
  const list = isCoach ? all : mine
  const current = list.find((a) => a.id === open)
  // direttivo: raggruppati per atleta
  const groups = new Map<string, Assigned[]>()
  for (const a of [...list].sort((x, y) => y.at - x.at)) groups.set(a.memberId, [...(groups.get(a.memberId) ?? []), a])

  return (
    <>
      <p className="intro">
        {isCoach ? 'Programmi assegnati ai singoli atleti: ognuno vede solo i propri.' : 'Gli allenamenti che l’allenatore ha preparato apposta per te.'}
      </p>
      {list.length === 0 && <Empty title="Nessun allenamento personalizzato">{isCoach ? 'Assegnane uno con il pulsante in basso.' : 'Quando l’allenatore te ne assegna uno, lo trovi qui.'}</Empty>}
      {[...groups.entries()].map(([memberId, items]) => (
        <section key={memberId} className="personal-group">
          {isCoach && (
            <h3 className="who-head">
              <Avatar name={name(memberId)} size={26} /> {name(memberId)}
            </h3>
          )}
          {items.map((a) => (
            <button key={a.id} className="plan-card" onClick={() => setOpen(a.id)}>
              <ClipboardList />
              <span>
                <b>{a.title}</b>
                <small>
                  {a.weeks.length} settimane · {total(a)} sedute · da {name(a.by)}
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
      {isCoach && (
        <Fab onClick={() => setForm(true)}>
          <Plus /> Assegna allenamento
        </Fab>
      )}
      <AssignedSheet a={current} open={!!open} onClose={() => setOpen(undefined)} />
      <AssignForm open={form} onClose={() => setForm(false)} />
    </>
  )
}

function AssignedSheet({ a, open, onClose }: { a?: Assigned; open: boolean; onClose: () => void }) {
  const { me, isCoach } = useMe()
  const name = useNames()
  const last = useRef(a)
  if (a) last.current = a
  const x = a ?? last.current
  const [note, setNote] = useState('')
  useEffect(() => setNote(x?.feedback ?? ''), [x?.id, x?.feedback])
  if (!x) return null
  const mineToTick = x.memberId === me?.id || isCoach
  const done = new Set(x.done ?? [])
  const toggle = (key: string) => {
    const next = new Set(done)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    updateDoc<Assigned>('assigned', x.id, { done: [...next], updatedAt: Date.now() })
  }
  return (
    <Sheet open={open} onClose={onClose} title={x.title} wide>
      <div className="race-detail">
        <p className="lead">
          <UserRound /> Per {name(x.memberId)} · da {name(x.by)}, {timeAgo(x.at)}
        </p>
        {x.goal && <p className="notes">{x.goal}</p>}
        <div className="plan-progress">
          <span className="progress big">
            <i style={{ width: `${pct(x)}%` }} />
          </span>
          <small>
            {done.size} di {total(x)} sedute fatte ({pct(x)}%)
          </small>
        </div>
        {x.weeks.map((w, wi) => (
          <section key={wi} className="plan-week">
            <h3>
              {w.title}
              <small>
                {w.items.filter((_, si) => done.has(`${wi}-${si}`)).length}/{w.items.length}
              </small>
            </h3>
            {w.items.map((item, si) => (
              <label key={si} className="check-item">
                <input type="checkbox" checked={done.has(`${wi}-${si}`)} disabled={!mineToTick} onChange={() => toggle(`${wi}-${si}`)} />
                <span className={done.has(`${wi}-${si}`) ? 'done' : ''}>{item}</span>
              </label>
            ))}
          </section>
        ))}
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
        {isCoach && (
          <div className="board-actions">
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

function AssignForm({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { me } = useMe()
  const members = useCol<Member>('members').sort((a, b) => a.name.localeCompare(b.name))
  const plans = useCol<Plan>('plans')
  const [who, setWho] = useState('')
  const [title, setTitle] = useState('')
  const [goal, setGoal] = useState('')
  const [text, setText] = useState('')
  const weeks = parsePlan(text)
  const ok = who && title.trim() && weeks.length
  const fromPlan = (id: string) => {
    const p = plans.find((x) => x.id === id)
    if (!p) return
    setTitle(p.title)
    setGoal(p.goal ?? '')
    setText(toText(p))
  }
  const save = async () => {
    if (!me || !ok) return
    await setDoc<Assigned>('assigned', { id: newId(), memberId: who, title: title.trim(), goal: goal.trim() || undefined, weeks, by: me.id, at: Date.now(), done: [] })
    setWho('')
    setTitle('')
    setGoal('')
    setText('')
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title="Assegna un allenamento">
      <div className="form">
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
        {plans.length > 0 && (
          <Field label="Parti da un programma" hint="facoltativo: poi lo modifichi per lui/lei">
            <select defaultValue="" onChange={(e) => fromPlan(e.target.value)}>
              <option value="">—</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </Field>
        )}
        <Field label="Titolo">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="es. Ripresa dopo l'infortunio" />
        </Field>
        <Field label="Indicazioni" hint="facoltativo">
          <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="es. ritmi tranquilli, niente salite per 2 settimane" />
        </Field>
        <Field
          label="Programma"
          hint={`Una riga "Settimana …" per ogni settimana, poi una seduta per riga.${weeks.length ? ` Ora: ${weeks.length} settimane, ${weeks.reduce((s, w) => s + w.items.length, 0)} sedute.` : ''}`}
        >
          <textarea rows={10} value={text} onChange={(e) => setText(e.target.value)} placeholder={"Settimana 1\n- 30' corsa lenta\n- 20' + 6 allunghi"} />
        </Field>
        <p className="muted small">Lo vede solo l'atleta scelto (e il direttivo). Gli arriva una notifica.</p>
        <button className="btn big" onClick={save} disabled={!ok}>
          <Check /> Assegna
        </button>
      </div>
    </Sheet>
  )
}
