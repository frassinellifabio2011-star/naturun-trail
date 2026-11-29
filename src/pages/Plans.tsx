import { Check, ChevronLeft, ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { deleteDoc, newId, setDoc, useCol, useDocument } from '../data/store'
import type { Plan, PlanProgress } from '../data/types'
import { useMe, useNames } from '../lib/session'
import { Empty, Fab, Field, Sheet } from '../components/ui'

/** Testo → settimane: le righe "Settimana …" (o "# …") aprono una settimana, le altre sono sedute */
export function parsePlan(text: string) {
  const weeks: Plan['weeks'] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const head = line.match(/^(#+\s*|settimana\b)/i)
    if (head) weeks.push({ title: line.replace(/^#+\s*/, ''), items: [] })
    else {
      if (!weeks.length) weeks.push({ title: 'Settimana 1', items: [] })
      weeks[weeks.length - 1].items.push(line.replace(/^[-*•]\s*/, ''))
    }
  }
  return weeks.filter((w) => w.items.length)
}
export const toText = (p: Pick<Plan, "weeks">) => p.weeks.map((w) => [w.title, ...w.items.map((i) => `- ${i}`)].join('\n')).join('\n\n')
const total = (p: Plan) => p.weeks.reduce((s, w) => s + w.items.length, 0)

export function Plans() {
  const plans = useCol<Plan>('plans').sort((a, b) => b.at - a.at)
  const { isCoach } = useMe()
  const navigate = useNavigate()
  const [open, setOpen] = useState<string>()
  const [form, setForm] = useState<Plan | 'new'>()
  return (
    <div className="page">
      <header className="page-head with-back">
        <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Indietro">
          <ChevronLeft />
        </button>
        <h1>Programmi</h1>
      </header>
      <p className="intro">Schede di allenamento preparate dal direttivo: segna le sedute che fai e tieni il conto dei progressi.</p>
      {plans.length === 0 && <Empty title="Nessun programma">{isCoach ? 'Crea il primo con il pulsante in basso.' : 'Gli allenatori non ne hanno ancora pubblicati.'}</Empty>}
      <div className="plan-list">
        {plans.map((p) => (
          <PlanCard key={p.id} plan={p} onOpen={() => setOpen(p.id)} />
        ))}
      </div>
      {isCoach && (
        <Fab onClick={() => setForm('new')}>
          <Plus /> Nuovo programma
        </Fab>
      )}
      <PlanSheet id={open} onClose={() => setOpen(undefined)} onEdit={(p) => setForm(p)} />
      <PlanForm plan={form} onClose={() => setForm(undefined)} />
    </div>
  )
}

function useMyProgress(planId?: string) {
  const { me } = useMe()
  return useDocument<PlanProgress>(`plans/${planId}/progress`, planId ? me?.id : undefined) ?? undefined
}

function PlanCard({ plan, onOpen }: { plan: Plan; onOpen: () => void }) {
  const prog = useMyProgress(plan.id)
  const done = prog?.done.length ?? 0
  const pct = Math.round((done / Math.max(1, total(plan))) * 100)
  return (
    <button className="plan-card" onClick={onOpen}>
      <ClipboardList />
      <span>
        <b>{plan.title}</b>
        <small>
          {plan.weeks.length} settimane · {total(plan)} sedute{plan.goal ? ` · ${plan.goal}` : ''}
        </small>
        {done > 0 && (
          <span className="progress">
            <i style={{ width: `${pct}%` }} />
          </span>
        )}
      </span>
      {done > 0 && <em>{pct}%</em>}
    </button>
  )
}

function PlanSheet({ id, onClose, onEdit }: { id?: string; onClose: () => void; onEdit: (p: Plan) => void }) {
  const plan = useDocument<Plan>('plans', id)
  const followers = useCol<PlanProgress>(id ? `plans/${id}/progress` : undefined)
  const { me, isCoach } = useMe()
  const name = useNames()
  const prog = useMyProgress(id)
  const last = useRef(plan)
  if (plan) last.current = plan
  const p = plan ?? last.current
  if (!p) return null
  const done = new Set(prog?.done ?? [])
  const toggle = (key: string) => {
    if (!me) return
    const next = new Set(done)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setDoc<PlanProgress>(`plans/${p.id}/progress`, { id: me.id, done: [...next], at: Date.now() })
  }
  const pct = Math.round((done.size / Math.max(1, total(p))) * 100)
  return (
    <Sheet open={!!id} onClose={onClose} title={p.title} wide>
      <div className="race-detail">
        {p.goal && <p className="lead">{p.goal}</p>}
        <div className="plan-progress">
          <span className="progress big">
            <i style={{ width: `${pct}%` }} />
          </span>
          <small>
            {done.size} di {total(p)} sedute fatte ({pct}%)
          </small>
        </div>
        {p.weeks.map((w, wi) => {
          const wDone = w.items.filter((_, si) => done.has(`${wi}-${si}`)).length
          return (
            <section key={wi} className="plan-week">
              <h3>
                {w.title}
                <small>
                  {wDone}/{w.items.length}
                </small>
              </h3>
              {w.items.map((item, si) => (
                <label key={si} className="check-item">
                  <input type="checkbox" checked={done.has(`${wi}-${si}`)} onChange={() => toggle(`${wi}-${si}`)} />
                  <span className={done.has(`${wi}-${si}`) ? 'done' : ''}>{item}</span>
                </label>
              ))}
            </section>
          )
        })}
        {followers.length > 0 && (
          <p className="muted small">
            Lo seguono: {followers
              .filter((f) => f.done.length)
              .map((f) => `${name(f.id)} (${Math.round((f.done.length / Math.max(1, total(p))) * 100)}%)`)
              .join(', ') || 'nessuno ancora'}
          </p>
        )}
        {isCoach && (
          <div className="board-actions">
            <button className="btn ghost" onClick={() => onEdit(p)}>
              <Pencil /> Modifica
            </button>
            <button
              className="btn ghost danger"
              onClick={() => {
                if (confirm(`Eliminare "${p.title}" e i progressi di tutti?`)) {
                  deleteDoc('plans', p.id)
                  onClose()
                }
              }}
            >
              <Trash2 /> Elimina
            </button>
          </div>
        )}
      </div>
    </Sheet>
  )
}

const EXAMPLE = `Settimana 1
- 30' corsa lenta
- 6 × 1' veloce, 2' piano
- 45' lungo lento

Settimana 2
- 35' corsa lenta
- 5 × 3' a ritmo gara
- 55' lungo lento`

function PlanForm({ plan, onClose }: { plan?: Plan | 'new'; onClose: () => void }) {
  const { me } = useMe()
  const editing = plan && plan !== 'new' ? plan : undefined
  const [title, setTitle] = useState('')
  const [goal, setGoal] = useState('')
  const [text, setText] = useState('')
  useEffect(() => {
    if (!plan) return
    setTitle(editing?.title ?? '')
    setGoal(editing?.goal ?? '')
    setText(editing ? toText(editing) : '')
  }, [plan, editing])
  const weeks = parsePlan(text)
  const ok = title.trim() && weeks.length
  const save = async () => {
    if (!me || !ok) return
    await setDoc<Plan>('plans', { id: editing?.id ?? newId(), title: title.trim(), goal: goal.trim() || undefined, weeks, by: editing?.by ?? me.id, at: editing?.at ?? Date.now() })
    onClose()
  }
  return (
    <Sheet open={!!plan} onClose={onClose} title={editing ? 'Modifica programma' : 'Nuovo programma'}>
      <div className="form">
        <Field label="Titolo">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="es. Preparazione mezza maratona" />
        </Field>
        <Field label="Obiettivo / a chi è rivolto" hint="facoltativo">
          <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="es. chi corre già 30' di fila, 3 uscite a settimana" />
        </Field>
        <Field label="Programma" hint={`Una riga "Settimana …" per ogni settimana, poi una seduta per riga. ${weeks.length ? `Ora: ${weeks.length} settimane, ${weeks.reduce((s, w) => s + w.items.length, 0)} sedute.` : ''}`}>
          <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE} />
        </Field>
        <button className="btn big" onClick={save} disabled={!ok}>
          <Check /> {editing ? 'Salva' : 'Pubblica il programma'}
        </button>
      </div>
    </Sheet>
  )
}
