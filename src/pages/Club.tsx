import { BarChart3, BookOpen, Check, ChevronRight, KanbanSquare, Megaphone, Pencil, Pin, Plus, Trash2, Vote as VoteIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { deleteDoc, fetchCol, newId, setDoc, updateDoc, useCol } from '../data/store'
import type { News, Poll, Vote } from '../data/types'
import { daysFrom, longDate, timeAgo, today } from '../lib/dates'
import { useMe, useNames } from '../lib/session'
import { Avatar, Empty, Field, Sheet } from '../components/ui'
import { StravaClub } from '../components/StravaClub'

const SEEN = 'naturun-news-seen'
export const markNewsSeen = () => localStorage.setItem(SEEN, String(Date.now()))
export const newsSeenAt = () => Number(localStorage.getItem(SEEN) ?? 0)

/** Club: avvisi, sondaggi e collegamenti */
export function Club() {
  const { isBoard } = useMe()
  const [newsForm, setNewsForm] = useState<News | 'new'>()
  const [pollForm, setPollForm] = useState(false)
  useEffect(() => {
    // aperto il Club, gli avvisi risultano letti
    const t = setTimeout(markNewsSeen, 1500)
    return () => clearTimeout(t)
  }, [])
  return (
    <div className="page">
      <header className="page-head">
        <h1>Club</h1>
      </header>
      <StravaClub />
      <nav className="club-links">
        <Link to="/approfondimenti">
          <BookOpen />
          <span>
            <b>Approfondimenti</b>
            <small>Tecnica, alimentazione: testi, PDF e link</small>
          </span>
          <ChevronRight />
        </Link>
        <Link to="/statistiche">
          <BarChart3 />
          <span>
            <b>Statistiche</b>
            <small>Record, km, dislivello, presenze</small>
          </span>
          <ChevronRight />
        </Link>
        {isBoard && (
          <Link to="/bacheca">
            <KanbanSquare />
            <span>
              <b>Bacheca del direttivo</b>
              <small>Cose da fare, materiale, trasferte</small>
            </span>
            <ChevronRight />
          </Link>
        )}
      </nav>

      <div className="section-head">
        <h2>
          <Megaphone /> Avvisi
        </h2>
        {isBoard && (
          <button className="link" onClick={() => setNewsForm('new')}>
            <Plus /> Nuovo avviso
          </button>
        )}
      </div>
      <NewsList onEdit={(n) => setNewsForm(n)} />

      <div className="section-head" style={{ marginTop: 26 }}>
        <h2>
          <VoteIcon /> Sondaggi
        </h2>
        {isBoard && (
          <button className="link" onClick={() => setPollForm(true)}>
            <Plus /> Nuovo sondaggio
          </button>
        )}
      </div>
      <Polls />

      <NewsForm news={newsForm} onClose={() => setNewsForm(undefined)} />
      <PollForm open={pollForm} onClose={() => setPollForm(false)} />
    </div>
  )
}

// ---------------------------------------------------------------- avvisi
export function NewsList({ onEdit, limit }: { onEdit?: (n: News) => void; limit?: number }) {
  const news = useCol<News>('news')
  const { isBoard } = useMe()
  const name = useNames()
  const [seen] = useState(newsSeenAt)
  const list = [...news].sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.at - a.at).slice(0, limit)
  if (!list.length) return <Empty title="Nessun avviso">{isBoard ? 'Scrivi il primo: arriva come notifica a tutti.' : undefined}</Empty>
  return (
    <div className="news-list">
      {list.map((n) => (
        <article key={n.id} className={`news ${n.pinned ? 'pinned' : ''}`}>
          <header>
            {n.pinned && <Pin />}
            <b>{n.title}</b>
            {n.at > seen && <i className="new-tag">nuovo</i>}
          </header>
          <p>{n.text}</p>
          <footer>
            {name(n.by)} · {timeAgo(n.at)}
            {isBoard && onEdit && (
              <>
                <button className="link" onClick={() => onEdit(n)}>
                  modifica
                </button>
                <button className="link danger" onClick={() => confirm('Eliminare questo avviso?') && deleteDoc('news', n.id)}>
                  elimina
                </button>
              </>
            )}
          </footer>
        </article>
      ))}
    </div>
  )
}

function NewsForm({ news, onClose }: { news?: News | 'new'; onClose: () => void }) {
  const { me } = useMe()
  const editing = news && news !== 'new' ? news : undefined
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [pinned, setPinned] = useState(false)
  useEffect(() => {
    if (!news) return
    setTitle(editing?.title ?? '')
    setText(editing?.text ?? '')
    setPinned(!!editing?.pinned)
  }, [news, editing])
  const save = async () => {
    if (!me || !title.trim() || !text.trim()) return
    await setDoc<News>('news', { id: editing?.id ?? newId(), title: title.trim(), text: text.trim(), pinned: pinned || undefined, by: editing?.by ?? me.id, at: editing?.at ?? Date.now() })
    onClose()
  }
  return (
    <Sheet open={!!news} onClose={onClose} title={editing ? 'Modifica avviso' : 'Nuovo avviso'}>
      <div className="form">
        {!editing && <p className="notice">Arriva come notifica a tutti quelli che le hanno attivate.</p>}
        <Field label="Titolo">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="es. Cena sociale venerdì 12" />
        </Field>
        <Field label="Testo">
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <label className="check-item">
          <input type="checkbox" checked={pinned} onChange={(e) => setPinned(e.target.checked)} />
          <span>Fissa in cima</span>
        </label>
        <button className="btn big" onClick={save} disabled={!title.trim() || !text.trim()}>
          <Check /> {editing ? 'Salva' : 'Pubblica'}
        </button>
      </div>
    </Sheet>
  )
}

// ---------------------------------------------------------------- sondaggi
function Polls() {
  const polls = useCol<Poll>('polls')
  const list = [...polls].sort((a, b) => Number(isClosed(a)) - Number(isClosed(b)) || b.at - a.at)
  if (!list.length) return <Empty title="Nessun sondaggio" />
  return (
    <div className="polls">
      {list.map((p) => (
        <PollCard key={p.id} poll={p} />
      ))}
    </div>
  )
}
const FACES = 4
export const isClosed = (p: Poll) => !!p.closesAt && daysFrom(p.closesAt) < 0

export function PollCard({ poll, tools = true }: { poll: Poll; tools?: boolean }) {
  const votes = useCol<Vote>(`polls/${poll.id}/votes`)
  const { me, isBoard } = useMe()
  const name = useNames()
  const [who, setWho] = useState<number>()
  const [edit, setEdit] = useState(false)
  const mine = votes.find((v) => v.id === me?.id)
  const closed = isClosed(poll)
  const counts = poll.options.map((_, i) => votes.filter((v) => v.choices.includes(i)).sort((a, b) => a.at - b.at))
  const max = Math.max(1, ...counts.map((c) => c.length))
  const vote = (i: number) => {
    if (!me || closed) return
    const cur = mine?.choices ?? []
    const choices = poll.multi ? (cur.includes(i) ? cur.filter((x) => x !== i) : [...cur, i]) : cur.includes(i) ? [] : [i]
    if (!choices.length) deleteDoc(`polls/${poll.id}/votes`, me.id)
    else setDoc<Vote>(`polls/${poll.id}/votes`, { id: me.id, choices, at: Date.now() })
  }
  return (
    <article className={`poll ${closed ? 'closed' : ''}`}>
      <b className="q">
        {poll.question}
        {!closed && !mine && me && <i className="to-vote">da votare</i>}
      </b>
      <small className="muted">
        {votes.length} {votes.length === 1 ? 'risposta' : 'risposte'}
        {poll.multi ? ' · più scelte possibili' : ''}
        {poll.closesAt ? (closed ? ' · chiuso' : ` · chiude ${longDate(poll.closesAt)}`) : ''}
      </small>
      <div className="options">
        {poll.options.map((o, i) => {
          const on = mine?.choices.includes(i)
          return (
            <div key={i} className="opt-wrap">
              <div
                role="button"
                tabIndex={closed ? -1 : 0}
                aria-disabled={closed}
                className={`opt ${on ? 'on' : ''}`}
                onClick={() => vote(i)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && vote(i)}
              >
                <span className="bar" style={{ width: `${(counts[i].length / max) * 100}%` }} />
                <span className="opt-label">
                  {on && <Check />} {o}
                </span>
                <button
                  className="count"
                  aria-label={`${counts[i].length} voti: vedi chi`}
                  aria-expanded={who === i}
                  onClick={(e) => {
                    e.stopPropagation()
                    setWho(who === i ? undefined : i)
                  }}
                >
                  {counts[i].length > 0 && (
                    <span className="faces">
                      {counts[i].slice(0, FACES).map((v) => (
                        <Avatar key={v.id} id={v.id} name={name(v.id)} size={24} />
                      ))}
                    </span>
                  )}
                  <span className="n">{counts[i].length}</span>
                </button>
              </div>
              {who === i && counts[i].length > 0 && (
                <ul className="voters">
                  {counts[i].map((v) => (
                    <li key={v.id}>
                      <Avatar id={v.id} name={name(v.id)} size={26} />
                      <span>{v.id === me?.id ? 'Tu' : name(v.id)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )
        })}
      </div>
      {isBoard && tools && (
        <div className="row gap">
          <button className="link" onClick={() => setEdit(true)}>
            <Pencil /> modifica
          </button>
          {!closed && (
            <button className="link" onClick={() => updateDoc<Poll>('polls', poll.id, { closesAt: yesterday() })}>
              Chiudi il sondaggio
            </button>
          )}
          <button className="link danger" onClick={() => confirm('Eliminare il sondaggio e le risposte?') && deleteDoc('polls', poll.id)}>
            <Trash2 /> elimina
          </button>
        </div>
      )}
      {isBoard && tools && <PollForm open={edit} poll={poll} onClose={() => setEdit(false)} />}
    </article>
  )
}
const yesterday = () => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function PollForm({ open, poll, onClose }: { open: boolean; poll?: Poll; onClose: () => void }) {
  const { me } = useMe()
  const [q, setQ] = useState('')
  const [opts, setOpts] = useState('')
  const [multi, setMulti] = useState(false)
  const [closesAt, setClosesAt] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) return
    setQ(poll?.question ?? '')
    setOpts(poll?.options.join('\n') ?? '')
    setMulti(!!poll?.multi)
    setClosesAt(poll?.closesAt ?? '')
  }, [open, poll])
  const options = [
    ...new Set(
      opts
        .split('\n')
        .map((o) => o.trim())
        .filter(Boolean),
    ),
  ]
  const ok = q.trim() && options.length >= 2
  // risposte già votate che spariscono con la modifica
  const lost = poll ? poll.options.filter((o) => !options.includes(o)) : []
  const save = async () => {
    if (!me || !ok) return
    setBusy(true)
    if (!poll) {
      await setDoc<Poll>('polls', { id: newId(), question: q.trim(), options, multi: multi || undefined, closesAt: closesAt || undefined, by: me.id, at: Date.now() })
    } else {
      // i voti puntano alla posizione della risposta: li si riallinea seguendo il testo
      const path = `polls/${poll.id}/votes`
      const votes = await fetchCol<Vote>(path)
      for (const v of votes) {
        let choices = v.choices.map((i) => options.indexOf(poll.options[i])).filter((i) => i >= 0)
        if (!multi) choices = choices.slice(0, 1)
        if (!choices.length) await deleteDoc(path, v.id)
        else if (choices.join() !== v.choices.join()) await setDoc<Vote>(path, { ...v, choices })
      }
      await updateDoc<Poll>('polls', poll.id, { question: q.trim(), options, multi: multi || undefined, closesAt: closesAt || undefined })
    }
    setBusy(false)
    if (!poll) {
      setQ('')
      setOpts('')
      setMulti(false)
      setClosesAt('')
    }
    onClose()
  }
  return (
    <Sheet open={open} onClose={onClose} title={poll ? 'Modifica sondaggio' : 'Nuovo sondaggio'}>
      <div className="form">
        <Field label="Domanda">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="es. Che taglia di maglietta?" />
        </Field>
        <Field label="Risposte" hint={poll ? 'una per riga: i voti restano sulle risposte con lo stesso testo' : 'una per riga, almeno due'}>
          <textarea rows={5} value={opts} onChange={(e) => setOpts(e.target.value)} placeholder={'S\nM\nL\nXL'} />
        </Field>
        {lost.length > 0 && (
          <p className="notice warn">
            Togli {lost.length === 1 ? 'la risposta' : 'le risposte'} «{lost.join('», «')}»: chi l'aveva scelta dovrà votare di nuovo.
          </p>
        )}
        <div className="two">
          <Field label="Chiude il" hint={poll ? 'vuoto = resta aperto' : 'facoltativo'}>
            <input type="date" value={closesAt} min={poll ? undefined : today()} onChange={(e) => setClosesAt(e.target.value)} />
          </Field>
          <label className="check-item" style={{ alignSelf: 'end', minHeight: 48 }}>
            <input type="checkbox" checked={multi} onChange={(e) => setMulti(e.target.checked)} />
            <span>Più scelte</span>
          </label>
        </div>
        <button className="btn big" onClick={save} disabled={!ok || busy}>
          <Check /> {poll ? 'Salva le modifiche' : 'Pubblica il sondaggio'}
        </button>
      </div>
    </Sheet>
  )
}
