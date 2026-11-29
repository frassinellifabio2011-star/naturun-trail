import { AlertTriangle, BarChart3, ChevronRight, Clock, Flag, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useCol, useDocument } from '../data/store'
import type { Entry, Member, MemberPrivate, Race } from '../data/types'
import { daysFrom, longDate, relDays, today } from '../lib/dates'
import { useSessions } from '../lib/sessions'
import { useMe } from '../lib/session'
import { certState } from './Athletes'
import { PushInvite } from '../components/PushSettings'
import { LatestNews, MonthChallenge, newsSeenAt } from './Club'
import type { News } from '../data/types'

/** "Oggi": prossimo allenamento, gare in arrivo e cose da fare */
export function Home() {
  const { me, isBoard } = useMe()
  const sessions = useSessions(2).filter((s) => !s.cancelled)
  const races = useCol<Race>('races')
  const myPriv = useDocument<MemberPrivate>('members_private', me?.id) ?? undefined
  const next = sessions[0]
  const open = races.filter((r) => r.status === 'aperta' && r.date >= today()).sort((a, b) => a.date.localeCompare(b.date))
  const proposals = races.filter((r) => r.status === 'proposta')
  const cert = certState(myPriv)
  const hour = new Date().getHours()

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
      <FreshNews />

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

      <MonthChallenge compact />

      <Link to="/statistiche" className="stats-link">
        <BarChart3 />
        <span>
          <b>Statistiche</b>
          <small>Le tue gare, i record personali, la società</small>
        </span>
        <ChevronRight />
      </Link>

      <section>
        <div className="section-head">
          <h2>Gare con adesioni aperte</h2>
          <Link to="/gare">Tutte</Link>
        </div>
        {open.length === 0 && <p className="muted">Nessuna al momento.</p>}
        <div className="mini-races">
          {open.slice(0, 4).map((r) => (
            <MiniRace key={r.id} r={r} meId={me?.id} />
          ))}
        </div>
      </section>
    </div>
  )
}

function MiniRace({ r, meId }: { r: Race; meId?: string }) {
  const entries = useCol<Entry>(`races/${r.id}/entries`)
  const mine = entries.some((e) => e.id === meId)
  return (
    <Link to="/gare" className="mini-race">
      <Flag />
      <span>
        <b>{r.title}</b>
        <small>
          {longDate(r.date)} · {r.place}
        </small>
        {r.closesAt && daysFrom(r.closesAt) >= 0 && <small className={daysFrom(r.closesAt) <= 3 ? 'warn' : ''}>iscrizioni entro {relDays(r.closesAt)}</small>}
      </span>
      <i className={mine ? 'on' : ''}>{mine ? 'ci sei' : `${entries.length} vanno`}</i>
    </Link>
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

/** L'ultimo avviso, finché non apri il Club */
function FreshNews() {
  const news = useCol<News>('news')
  if (!news.some((n) => n.at > newsSeenAt())) return null
  return (
    <section className="fresh-news">
      <div className="section-head">
        <h2>Nuovo avviso</h2>
        <Link to="/club">Tutti</Link>
      </div>
      <LatestNews />
    </section>
  )
}
