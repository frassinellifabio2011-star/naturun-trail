import { CalendarDays, Check, CheckSquare, Plus, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { deleteDoc, newId, setDoc, updateDoc, useCol, useDocument } from '../data/store'
import type { BoardCard, BoardList } from '../data/types'
import { daysFrom, longDate, relDays } from '../lib/dates'
import { Field, Sheet } from '../components/ui'

const LABELS: { id: NonNullable<BoardCard['label']>; text: string }[] = [
  { id: 'urgente', text: 'Urgente' },
  { id: 'trasferta', text: 'Trasferta' },
  { id: 'materiale', text: 'Materiale' },
  { id: 'soldi', text: 'Soldi' },
  { id: 'comunicazione', text: 'Comunicazione' },
]

/** Bacheca libera del direttivo: colonne e schede come Trello */
export function Board() {
  const lists = useCol<BoardList>('lists').sort((a, b) => a.order - b.order)
  const cards = useCol<BoardCard>('cards')
  const [open, setOpen] = useState<string>()
  const [drag, setDrag] = useState<string>()

  const addCard = async (listId: string, title: string) => {
    const inList = cards.filter((c) => c.listId === listId)
    await setDoc<BoardCard>('cards', { id: newId(), listId, title, order: inList.length ? Math.max(...inList.map((c) => c.order)) + 1 : 0, createdAt: Date.now() })
  }
  const move = (cardId: string, listId: string) => {
    const inList = cards.filter((c) => c.listId === listId && c.id !== cardId)
    updateDoc<BoardCard>('cards', cardId, { listId, order: inList.length ? Math.max(...inList.map((c) => c.order)) + 1 : 0 })
  }

  return (
    <div className="page board-page">
      <header className="page-head">
        <h1>Bacheca</h1>
        <small className="muted">Solo direttivo</small>
      </header>
      <div className="columns free">
        {lists.map((l) => (
          <section
            key={l.id}
            className={`column ${drag ? 'drop' : ''}`}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => {
              if (drag) move(drag, l.id)
              setDrag(undefined)
            }}
          >
            <header>
              <input
                className="list-title"
                defaultValue={l.title}
                onBlur={(e) => e.target.value.trim() && e.target.value !== l.title && updateDoc<BoardList>('lists', l.id, { title: e.target.value.trim() })}
              />
              <small>{cards.filter((c) => c.listId === l.id).length}</small>
            </header>
            <div className="column-body">
              {cards
                .filter((c) => c.listId === l.id)
                .sort((a, b) => a.order - b.order)
                .map((c) => (
                  <button key={c.id} className={`todo-card ${c.done ? 'done' : ''}`} draggable onDragStart={() => setDrag(c.id)} onDragEnd={() => setDrag(undefined)} onClick={() => setOpen(c.id)}>
                    {c.label && <span className={`label l-${c.label}`}>{LABELS.find((x) => x.id === c.label)?.text}</span>}
                    <b>{c.title}</b>
                    <span className="todo-meta">
                      {c.due && (
                        <span className={daysFrom(c.due) < 0 && !c.done ? 'late' : daysFrom(c.due) <= 3 && !c.done ? 'soon' : ''}>
                          <CalendarDays /> {relDays(c.due)}
                        </span>
                      )}
                      {c.checklist?.length ? (
                        <span>
                          <CheckSquare /> {c.checklist.filter((x) => x.done).length}/{c.checklist.length}
                        </span>
                      ) : null}
                      {c.done && (
                        <span>
                          <Check /> fatto
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              <AddInline placeholder="Aggiungi una scheda…" onAdd={(t) => addCard(l.id, t)} />
            </div>
          </section>
        ))}
        <section className="column add-col">
          <AddInline
            placeholder="Nuova colonna…"
            onAdd={(t) => setDoc<BoardList>('lists', { id: newId(), title: t, order: lists.length ? lists[lists.length - 1].order + 1 : 0 })}
          />
        </section>
      </div>
      <CardSheet id={open} lists={lists} onClose={() => setOpen(undefined)} onMove={move} />
    </div>
  )
}

function AddInline({ placeholder, onAdd }: { placeholder: string; onAdd: (t: string) => void }) {
  const [v, setV] = useState('')
  const [on, setOn] = useState(false)
  if (!on)
    return (
      <button className="add-inline" onClick={() => setOn(true)}>
        <Plus /> {placeholder.replace('…', '')}
      </button>
    )
  const done = () => {
    if (v.trim()) onAdd(v.trim())
    setV('')
  }
  return (
    <div className="add-inline-form">
      <input autoFocus value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && done()} onBlur={() => (done(), setOn(false))} placeholder={placeholder} />
    </div>
  )
}

function CardSheet({ id, lists, onClose, onMove }: { id?: string; lists: BoardList[]; onClose: () => void; onMove: (card: string, list: string) => void }) {
  const card = useDocument<BoardCard>('cards', id)
  const last = useRef(card)
  if (card) last.current = card
  const c = card ?? last.current
  const [item, setItem] = useState('')
  const [desc, setDesc] = useState('')
  useEffect(() => setDesc(c?.desc ?? ''), [c?.id, c?.desc])
  if (!c) return null
  const up = (changes: Partial<BoardCard>) => updateDoc<BoardCard>('cards', c.id, changes)
  const list = c.checklist ?? []
  return (
    <Sheet open={!!id} onClose={onClose} title={c.title}>
      <div className="form">
        <Field label="Titolo">
          <input defaultValue={c.title} key={c.id} onBlur={(e) => e.target.value.trim() && up({ title: e.target.value.trim() })} />
        </Field>
        <div className="two">
          <Field label="Colonna">
            <select value={c.listId} onChange={(e) => onMove(c.id, e.target.value)}>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Scadenza">
            <input type="date" value={c.due ?? ''} onChange={(e) => up({ due: e.target.value || undefined })} />
          </Field>
        </div>
        {c.due && <p className="muted small">{longDate(c.due)}</p>}
        <div className="chips-pick">
          {LABELS.map((l) => (
            <button key={l.id} className={c.label === l.id ? 'on' : ''} onClick={() => up({ label: c.label === l.id ? undefined : l.id })}>
              {l.text}
            </button>
          ))}
        </div>
        <Field label="Descrizione">
          <textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} onBlur={() => desc !== (c.desc ?? '') && up({ desc: desc.trim() || undefined })} placeholder="Dettagli, chi se ne occupa…" />
        </Field>
        <div className="checklist">
          <span className="field-label">Cose da fare</span>
          {list.map((x, i) => (
            <label key={i} className="check-item">
              <input type="checkbox" checked={x.done} onChange={() => up({ checklist: list.map((y, j) => (j === i ? { ...y, done: !y.done } : y)) })} />
              <span className={x.done ? 'done' : ''}>{x.text}</span>
              <button className="link danger" onClick={() => up({ checklist: list.filter((_, j) => j !== i) })}>
                togli
              </button>
            </label>
          ))}
          <input
            value={item}
            onChange={(e) => setItem(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && item.trim()) {
                up({ checklist: [...list, { text: item.trim(), done: false }] })
                setItem('')
              }
            }}
            placeholder="Aggiungi una voce e premi Invio"
          />
        </div>
        <div className="board-actions">
          <button className="btn" onClick={() => up({ done: !c.done })}>
            <Check /> {c.done ? 'Da rifare' : 'Fatto'}
          </button>
          <button
            className="btn ghost danger"
            onClick={() => {
              if (confirm('Eliminare la scheda?')) {
                deleteDoc('cards', c.id)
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
