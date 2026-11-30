import { ClipboardList, Pencil, Plus, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { deleteDoc, newId, setDoc, useCol, useDocument } from '../data/store'
import type { Plan, PlanProgress } from '../data/types'
import { longDate } from '../lib/dates'
import { OBJECTIVES, totalSessions } from '../lib/plans'
import { useMe, useNames } from '../lib/session'
import { Empty, Fab, Sheet } from '../components/ui'
import { PlanEditor, type PlanDraft } from '../components/PlanEditor'
import { PlanView } from '../components/PlanView'

/** La vecchia pagina /programmi ora è una scheda di Allenamenti */
export function Plans() {
  return <Navigate to="/allenamenti?tab=programmi" replace />
}

/** Scheda "Programmi" in Allenamenti: le schede per obiettivo, divise per settimane con le date */
export function PlansTab() {
  const plans = useCol<Plan>('plans').sort((a, b) => (a.start ?? '9').localeCompare(b.start ?? '9') || b.at - a.at)
  const { isTrainer } = useMe()
  const [open, setOpen] = useState<string>()
  const [form, setForm] = useState<Plan | 'new'>()
  // raggruppati per obiettivo, nell'ordine dell'elenco
  const groups = [...OBJECTIVES, undefined].map((o) => ({ o, list: plans.filter((p) => (o ? p.objective === o : !p.objective || !(OBJECTIVES as readonly string[]).includes(p.objective))) })).filter((g) => g.list.length)
  return (
    <>
      <p className="intro">Schede di allenamento per obiettivo, settimana per settimana con le date. Segna le sedute che fai.{isTrainer ? '' : ' Le prepara l’allenatore.'}</p>
      {plans.length === 0 && <Empty title="Nessun programma">{isTrainer ? 'Crea il primo con il pulsante in basso.' : 'L’allenatore non ne ha ancora pubblicati.'}</Empty>}
      {groups.map((g) => (
        <section key={g.o ?? 'altro'} className="plan-group">
          <h2 className="sub">{g.o ?? 'Altri programmi'}</h2>
          <div className="plan-list">
            {g.list.map((p) => (
              <PlanCard key={p.id} plan={p} onOpen={() => setOpen(p.id)} />
            ))}
          </div>
        </section>
      ))}
      {isTrainer && (
        <Fab onClick={() => setForm('new')}>
          <Plus /> Nuovo programma
        </Fab>
      )}
      <PlanSheet id={open} onClose={() => setOpen(undefined)} onEdit={(p) => setForm(p)} />
      <PlanForm plan={form} onClose={() => setForm(undefined)} />
    </>
  )
}

function useMyProgress(planId?: string) {
  const { me } = useMe()
  return useDocument<PlanProgress>(`plans/${planId}/progress`, planId ? me?.id : undefined) ?? undefined
}

function PlanCard({ plan, onOpen }: { plan: Plan; onOpen: () => void }) {
  const prog = useMyProgress(plan.id)
  const done = prog?.done.length ?? 0
  const pct = Math.round((done / Math.max(1, totalSessions(plan))) * 100)
  return (
    <button className="plan-card" onClick={onOpen}>
      <ClipboardList />
      <span>
        <b>{plan.title}</b>
        <small>
          {plan.weeks.length} settimane · {totalSessions(plan)} sedute{plan.start ? ` · dal ${longDate(plan.start)}` : ''}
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
  const { me, isTrainer } = useMe()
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
  const following = followers.filter((f) => f.done.length)
  return (
    <Sheet open={!!id} onClose={onClose} title={p.title} wide>
      <div className="race-detail">
        <PlanView plan={p} done={done} canTick={!!me} onToggle={toggle} />
        {following.length > 0 && (
          <p className="muted small">
            Lo seguono: {following.map((f) => `${name(f.id)} (${Math.round((f.done.length / Math.max(1, totalSessions(p))) * 100)}%)`).join(', ')}
          </p>
        )}
        {isTrainer && (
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

function PlanForm({ plan, onClose }: { plan?: Plan | 'new'; onClose: () => void }) {
  const { me } = useMe()
  const editing = plan && plan !== 'new' ? plan : undefined
  const save = async (d: PlanDraft) => {
    if (!me) return
    await setDoc<Plan>('plans', { ...d, id: editing?.id ?? newId(), by: editing?.by ?? me.id, at: editing?.at ?? Date.now(), updatedAt: Date.now() })
    onClose()
  }
  return (
    <Sheet open={!!plan} onClose={onClose} title={editing ? 'Modifica programma' : 'Nuovo programma'} wide>
      {plan && <PlanEditor key={editing?.id ?? 'new'} initial={editing} onSave={save} saveLabel={editing ? 'Salva' : 'Pubblica il programma'} />}
    </Sheet>
  )
}
