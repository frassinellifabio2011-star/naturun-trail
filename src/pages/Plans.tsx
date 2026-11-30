import { ClipboardList, Pencil, Plus, Trash2, UserPlus } from 'lucide-react'
import { useRef, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { deleteDoc, newId, setDoc, useCol, useDocument } from '../data/store'
import type { Assigned, Plan } from '../data/types'
import { longDate } from '../lib/dates'
import { OBJECTIVES, totalSessions } from '../lib/plans'
import { useMe } from '../lib/session'
import { Empty, Fab, Sheet } from '../components/ui'
import { PlanEditor, type PlanDraft } from '../components/PlanEditor'
import { PlanView } from '../components/PlanView'
import { AssignForm } from '../components/Personal'

/** La vecchia pagina /programmi ora è una scheda di Allenamenti */
export function Plans() {
  return <Navigate to="/allenamenti?tab=programmi" replace />
}

/**
 * Scheda "Programmi" in Allenamenti, solo per l'allenatore: i suoi modelli per obiettivo,
 * da cui parte per assegnare a ogni atleta il proprio allenamento.
 */
export function PlansTab() {
  const plans = useCol<Plan>('plans').sort((a, b) => (a.start ?? '9').localeCompare(b.start ?? '9') || b.at - a.at)
  const { isTrainer } = useMe()
  const [open, setOpen] = useState<string>()
  const [form, setForm] = useState<Plan | 'new'>()
  const [assign, setAssign] = useState<Plan>()
  if (!isTrainer) return null
  // raggruppati per obiettivo, nell'ordine dell'elenco
  const groups = [...OBJECTIVES, undefined].map((o) => ({ o, list: plans.filter((p) => (o ? p.objective === o : !p.objective || !(OBJECTIVES as readonly string[]).includes(p.objective))) })).filter((g) => g.list.length)
  return (
    <>
      <p className="intro">I tuoi programmi per obiettivo. Li vedi solo tu: da qui ne assegni uno a un atleta e lo adatti a lui, e l’atleta lo trova in “Per me”.</p>
      {plans.length === 0 && <Empty title="Nessun programma">Crea il primo con il pulsante in basso.</Empty>}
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
      <Fab onClick={() => setForm('new')}>
        <Plus /> Nuovo programma
      </Fab>
      <PlanSheet id={open} onClose={() => setOpen(undefined)} onEdit={(p) => setForm(p)} onAssign={(p) => setAssign(p)} />
      <PlanForm plan={form} onClose={() => setForm(undefined)} />
      <AssignForm open={!!assign} base={assign} onClose={() => setAssign(undefined)} />
    </>
  )
}

function PlanCard({ plan, onOpen }: { plan: Plan; onOpen: () => void }) {
  const given = useCol<Assigned>('assigned').filter((a) => a.title === plan.title).length
  return (
    <button className="plan-card" onClick={onOpen}>
      <ClipboardList />
      <span>
        <b>{plan.title}</b>
        <small>
          {plan.weeks.length} settimane · {totalSessions(plan)} sedute{plan.start ? ` · dal ${longDate(plan.start)}` : ''}
          {given ? ` · assegnato a ${given}` : ''}
        </small>
      </span>
    </button>
  )
}

const NONE = new Set<string>()

function PlanSheet({ id, onClose, onEdit, onAssign }: { id?: string; onClose: () => void; onEdit: (p: Plan) => void; onAssign: (p: Plan) => void }) {
  const plan = useDocument<Plan>('plans', id)
  const last = useRef(plan)
  if (plan) last.current = plan
  const p = plan ?? last.current
  if (!p) return null
  return (
    <Sheet open={!!id} onClose={onClose} title={p.title} wide>
      <div className="race-detail">
        <button
          className="btn big"
          onClick={() => {
            onClose()
            setTimeout(() => onAssign(p), 300)
          }}
        >
          <UserPlus /> Assegna a un atleta
        </button>
        <PlanView plan={p} done={NONE} canTick={false} onToggle={() => {}} preview />
        <div className="board-actions">
          <button className="btn ghost" onClick={() => onEdit(p)}>
            <Pencil /> Modifica
          </button>
          <button
            className="btn ghost danger"
            onClick={() => {
              if (confirm(`Eliminare il programma "${p.title}"? Gli allenamenti già assegnati restano.`)) {
                deleteDoc('plans', p.id)
                onClose()
              }
            }}
          >
            <Trash2 /> Elimina
          </button>
        </div>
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
