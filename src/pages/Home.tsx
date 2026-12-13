import { AlertTriangle, CalendarDays, Check, ChevronRight, Clock, Dumbbell, Flag, MapPin, Ticket, Timer, Megaphone, SkipForward, Undo2, Vote as VoteIcon } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { setDoc, updateDoc, useCol, useDocument, useGroup, useWhere } from '../data/store'
import type { Assigned, Attendance, Entry, Member, MemberPrivate, Poll, Race, Session } from '../data/types'
import { isDnf } from '../lib/stats'
import { longDate, relDays, today } from '../lib/dates'
import { useSessions } from '../lib/sessions'
import { useMe } from '../lib/session'
import { certState } from './Athletes'
import { PushInvite } from '../components/PushSettings'
import { MyCalendar } from '../components/MyCalendar'
import { isClosed, markNewsSeen, NewsList, PollCard } from './Club'
import { useEffect, useMemo, useState } from 'react'
import { sessionsOf, totalSessions } from '../lib/plans'

/** "Oggi": prossimo allenamento, gare in arrivo e cose da fare */
export function Home() {
  const { me, isBoard } = useMe()
  const nav = useNavigate()
  const sessions = useSessions(2).filter((s) => !s.cancelled)
  const races = useCol<Race>('races')
  const myPriv = useDocument<MemberPrivate>('members_private', me?.id) ?? undefined
  const proposals = races.filter((r) => r.status === 'proposta')
  const cert = certState(myPriv)
  const hour = new Date().getHours()
  // gli avvisi sono qui sotto: guardata la Home, risultano letti
  useEffect(() => {
    const t = setTimeout(markNewsSeen, 2500)
    return () => clearTimeout(t)
  }, [])

  return (
    <div className="page home">
      <header className="hello">
        <small>{longDate(today())}</small>
        <h1>
          {hour < 13 ? 'Buongiorno' : hour < 18 ? 'Buon pomeriggio' : 'Buonasera'}, {me?.name.split(' ')[0]}
        </h1>
      </header>

      {cert.cls !== 'ok' && (
        <div className={`alert ${cert.cls}`}>
          <AlertTriangle />
          <span>
            <b>Il tuo {cert.text}</b>
            <small>Senza certificato valido non puoi allenarti né gareggiare: portalo al direttivo.</small>
          </span>
        </div>
      )}
      {isBoard && <BoardAlerts proposals={proposals.length} />}
      <PushInvite />

      <RaceDay races={races} />

      <NextWorkout />

      <NextGroup sessions={sessions} />

      <section className="home-block">
        <div className="section-head">
          <h2>
            <CalendarDays /> Il mio calendario
          </h2>
          <Link to="/allenamenti?tab=perme">Apri</Link>
        </div>
        <MyCalendar compact fixed onOpenAssigned={(id) => nav(`/allenamenti?scheda=${id}`)} onOpenSession={(x) => nav(`/allenamenti?seduta=${encodeURIComponent(x.id)}`)} />
      </section>

      <section className="home-block">
        <div className="section-head">
          <h2>
            <Megaphone /> Avvisi
          </h2>
          <Link to="/club">Tutti</Link>
        </div>
        <NewsList limit={3} />
      </section>

      <OpenPolls />
    </div>
  )
}

/**
 * Il prossimo allenamento della TUA scheda: lo fai, tocchi "Fatto" e compare il successivo.
 * Per ogni scheda conta la prima seduta non ancora fatta (anche se è di un giorno passato:
 * resta lì finché non la segni).
 */
function NextWorkout() {
  const { me } = useMe()
  const nav = useNavigate()
  const mine = useWhere<Assigned>('assigned', 'memberId', me?.id)
  const [undo, setUndo] = useState<{ id: string; key: string; text: string; skip: boolean }>()
  const t = today()

  const next = useMemo(() => {
    const cands = mine
      .map((a) => {
        const all = sessionsOf(a)
        const done = new Set(a.done ?? [])
        const skipped = new Set(a.skipped ?? [])
        const s = all.find((x) => !done.has(x.key) && !skipped.has(x.key))
        const n = all.findIndex((x) => x.key === s?.key) + 1
        return s ? { a, s, n, tot: totalSessions(a) } : undefined
      })
      .filter((x): x is NonNullable<typeof x> => !!x)
    // prima quella con la data più vicina (le sedute senza data vengono dopo)
    return cands.sort((x, y) => (x.s.date ?? '9999').localeCompare(y.s.date ?? '9999') || x.a.at - y.a.at)[0]
  }, [mine])

  useEffect(() => {
    if (!undo) return
    const h = setTimeout(() => setUndo(undefined), 7000)
    return () => clearTimeout(h)
  }, [undo])

  if (!mine.length) return null
  const finished = !next

  // Fatto: conta come seduta fatta. Salta: passa alla prossima senza contarla.
  const mark = async (skip: boolean) => {
    if (!next) return
    const field = skip ? 'skipped' : 'done'
    const list = [...new Set([...(next.a[field] ?? []), next.s.key])]
    navigator.vibrate?.(skip ? 10 : 20)
    setUndo({ id: next.a.id, key: next.s.key, text: next.s.text, skip })
    await updateDoc<Assigned>('assigned', next.a.id, { [field]: list, updatedAt: Date.now() })
  }
  const undoLast = async () => {
    if (!undo) return
    const a = mine.find((x) => x.id === undo.id)
    setUndo(undefined)
    const field = undo.skip ? 'skipped' : 'done'
    if (a) await updateDoc<Assigned>('assigned', a.id, { [field]: (a[field] ?? []).filter((k) => k !== undo.key), updatedAt: Date.now() })
  }
  // tocchi l'allenamento: si apre la tua scheda proprio su questa seduta
  const openPlan = () => next && nav(`/allenamenti?scheda=${next.a.id}&s=${next.s.key}`)

  const when = !next?.s.date ? 'Quando vuoi' : next.s.date < t ? 'Da recuperare' : next.s.date === t ? 'Oggi' : `${longDate(next.s.date)} · ${relDays(next.s.date)}`

  return (
    <section className="my-workout" aria-live="polite">
      {finished ? (
        <div className="my-workout-card done">
          <small>La tua scheda</small>
          <b>Scheda completata!</b>
          <span>Hai fatto tutte le sedute. Il tuo allenatore te ne assegnerà una nuova.</span>
        </div>
      ) : (
        <div className="my-workout-card" key={`${next.a.id}-${next.s.key}`}>
          <button className="my-workout-open" onClick={openPlan} aria-label={`Apri la scheda ${next.a.title} su questa seduta`}>
            <small>
              <Dumbbell /> Il tuo allenamento · {when}
            </small>
            <b>{next.s.text}</b>
            <span className="my-workout-plan">
              {next.a.title} · seduta {next.n} di {next.tot}
              <ChevronRight />
            </span>
          </button>
          <div className="my-workout-bar" aria-hidden="true">
            <i style={{ width: `${Math.round(((next.n - 1) / Math.max(1, next.tot)) * 100)}%` }} />
          </div>
          <div className="my-workout-actions">
            <button className="my-workout-skip" onClick={() => mark(true)}>
              <SkipForward /> Salta
            </button>
            <button className="my-workout-done" onClick={() => mark(false)}>
              <Check /> Fatto
            </button>
          </div>
        </div>
      )}
      {undo && (
        <div className="my-workout-undo">
          <span>
            {undo.skip ? 'Saltato' : 'Segnato'}: <b>{undo.text}</b>
          </span>
          <button onClick={undoLast}>
            <Undo2 /> Annulla
          </button>
        </div>
      )}
    </section>
  )
}

/** Il prossimo allenamento di gruppo: con "Fatto" lo segni e compare quello dopo */
function NextGroup({ sessions }: { sessions: Session[] }) {
  const { me } = useMe()
  const att = useGroup<Attendance>('attendance')
  const [undo, setUndo] = useState<Session>()
  useEffect(() => {
    if (!undo) return
    const h = setTimeout(() => setUndo(undefined), 7000)
    return () => clearTimeout(h)
  }, [undo])
  const doneIds = new Set(att.filter((a) => a.id === me?.id && a.done).map((a) => a.parentId))
  const next = sessions.find((s) => !doneIds.has(s.id))
  if (!me) return null
  const path = (s: Session) => `sessions/${s.id}/attendance`
  const markDone = async () => {
    if (!next) return
    navigator.vibrate?.(20)
    setUndo(next)
    await setDoc<Attendance>(path(next), { id: me.id, going: true, done: true, at: Date.now() })
  }
  const undoLast = async () => {
    if (!undo) return
    const s = undo
    setUndo(undefined)
    await setDoc<Attendance>(path(s), { id: me.id, going: true, done: false, at: Date.now() })
  }
  return (
    <>
      {next && (
        <div className="next-session" key={next.id}>
          <Link to={`/allenamenti?seduta=${encodeURIComponent(next.id)}`} className="next-session-link" aria-label={`Apri ${next.title}`} />
          <small>Prossimo allenamento di gruppo · {relDays(next.date)}</small>
          <b>{next.title}</b>
          <span>
            <Clock /> {longDate(next.date)} · {next.time}
          </span>
          <span>
            <MapPin /> {next.place}
          </span>
          <ChevronRight className="go" />
          {next.date <= today() && (
            <button className="next-session-done" onClick={markDone}>
              <Check /> Fatto
            </button>
          )}
        </div>
      )}
      {undo && (
        <div className="my-workout-undo group-undo">
          <span>
            Segnato: <b>{undo.title}</b>
          </span>
          <button onClick={undoLast}>
            <Undo2 /> Annulla
          </button>
        </div>
      )}
    </>
  )
}

/** Il giorno della gara, in cima alla Home: la tua gara di oggi. Si tocca e si apre la sua scheda (anche per il tempo) */
function RaceDay({ races }: { races: Race[] }) {
  const { me } = useMe()
  const entries = useGroup<Entry>('entries')
  const t = today()
  const mine = new Map(entries.filter((e) => e.id === me?.id).map((e) => [e.parentId, e]))
  const list = races.filter((r) => r.date === t && r.status !== 'proposta' && mine.has(r.id)).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
  if (!list.length) return null
  return (
    <>
      {list.map((r) => {
        const e = mine.get(r.id)!
        const dist = e.distance ?? (r.distances.length === 1 ? r.distances[0] : undefined)
        return (
          <div className="next-session race-day" key={r.id}>
            <Link to={`/gare?gara=${encodeURIComponent(r.id)}`} className="next-session-link" aria-label={`Apri la gara ${r.title}`} />
            <small>
              <Flag /> Oggi gareggi
            </small>
            <b>{r.title}</b>
            <span>
              <Clock /> {r.time ? `Partenza alle ${r.time}` : 'Oggi'}
              {dist ? ` · ${dist}` : ''}
            </span>
            <span>
              <MapPin /> {r.place}
            </span>
            {e.bib && (
              <span>
                <Ticket /> Pettorale {e.bib}
              </span>
            )}
            <span className="race-day-result">
              <Timer /> {!e.result ? 'Dopo la gara tocca qui e inserisci il tuo tempo' : isDnf(e.result) ? 'Ritirato (DNF)' : `Il tuo tempo: ${e.result}`}
            </span>
            <ChevronRight className="go" />
          </div>
        )
      })}
    </>
  )
}

/** Sondaggi aperti: si vota da qui */
function OpenPolls() {
  const polls = useCol<Poll>('polls')
  const open = polls.filter((p) => !isClosed(p)).sort((a, b) => b.at - a.at)
  if (!open.length) return null
  return (
    <section className="home-block">
      <div className="section-head">
        <h2>
          <VoteIcon /> Sondaggi aperti
        </h2>
        <Link to="/club">Tutti</Link>
      </div>
      <div className="polls">
        {open.map((p) => (
          <PollCard key={p.id} poll={p} tools={false} />
        ))}
      </div>
    </section>
  )
}


function BoardAlerts({ proposals }: { proposals: number }) {
  const members = useCol<Member>('members')
  const priv = useCol<MemberPrivate>('members_private')
  const byId = new Map(priv.map((p) => [p.id, p]))
  const certs = members.filter((m) => certState(byId.get(m.id)).cls !== 'ok').length
  if (!proposals && !certs) return null
  return (
    <div className="board-alerts">
      {proposals > 0 && (
        <Link to="/gare" className="alert info">
          <Flag />
          <span>
            <b>{proposals === 1 ? '1 gara proposta' : `${proposals} gare proposte`} dagli atleti</b>
            <small>Da approvare o scartare</small>
          </span>
          <ChevronRight />
        </Link>
      )}
      {certs > 0 && (
        <Link to="/atleti" className="alert warn">
          <AlertTriangle />
          <span>
            <b>{certs === 1 ? '1 certificato' : `${certs} certificati`} da sistemare</b>
            <small>Scaduti, in scadenza o mancanti</small>
          </span>
          <ChevronRight />
        </Link>
      )}
    </div>
  )
}
