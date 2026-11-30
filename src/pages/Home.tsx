import { AlertTriangle, ChevronRight, Clock, Flag, MapPin, Megaphone, Vote as VoteIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCol, useDocument, useGroup } from '../data/store'
import type { Entry, Member, MemberPrivate, Poll, Race } from '../data/types'
import { longDate, relDays, today } from '../lib/dates'
import { useSessions } from '../lib/sessions'
import { useMe } from '../lib/session'
import { certState } from './Athletes'
import { PushInvite } from '../components/PushSettings'
import { isClosed, markNewsSeen, NewsList, PollCard } from './Club'
import { useEffect } from 'react'

/** "Oggi": prossimo allenamento, gare in arrivo e cose da fare */
export function Home() {
  const { me, isBoard } = useMe()
  const sessions = useSessions(2).filter((s) => !s.cancelled)
  const races = useCol<Race>('races')
  const myPriv = useDocument<MemberPrivate>('members_private', me?.id) ?? undefined
  const next = sessions[0]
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

      {next && (
        <Link to="/allenamenti" className="next-session">
          <small>Prossimo allenamento · {relDays(next.date)}</small>
          <b>{next.title}</b>
          <span>
            <Clock /> {longDate(next.date)} · {next.time}
          </span>
          <span>
            <MapPin /> {next.place}
          </span>
          <ChevronRight className="go" />
        </Link>
      )}

      <MyRaces />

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

/** Le gare a cui partecipi nei prossimi due mesi */
function MyRaces() {
  const { me } = useMe()
  const races = useCol<Race>('races')
  const mine = new Map(useGroup<Entry>('entries').filter((e) => e.id === me?.id).map((e) => [e.parentId, e]))
  const t = today()
  const list = races
    .filter((r) => mine.has(r.id) && r.date >= t && r.status !== 'conclusa' && r.date <= addMonths(t, 2))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3)
  if (!list.length) return null
  return (
    <section className="home-block">
      <div className="section-head">
        <h2>
          <Flag /> Le tue gare
        </h2>
        <Link to="/gare">Tutte</Link>
      </div>
      <div className="mini-races">
        {list.map((r) => {
          const e = mine.get(r.id)!
          return (
            <Link key={r.id} to="/gare" className="mini-race">
              <span>
                <b>{r.title}</b>
                <small>
                  {longDate(r.date)} · {relDays(r.date)}
                  {e.distance ? ` · ${e.distance}` : ''}
                </small>
              </span>
              <i className={e.registered ? 'on' : ''}>{e.registered ? 'iscritto' : 'ci vai'}</i>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
const addMonths = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00`)
  x.setMonth(x.getMonth() + n)
  return x.toISOString().slice(0, 10)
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
