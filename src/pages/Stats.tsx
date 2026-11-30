import { ExternalLink, Pencil, Trophy } from 'lucide-react'
import { useMemo, useState } from 'react'
import { setDoc, useCol, useDocument, useGroup } from '../data/store'
import type { Attendance, Entry, Race, Session } from '../data/types'
import { longDate } from '../lib/dates'
import { useMe, useNames } from '../lib/session'
import { attended, bests, hms, pace, runs, type Period } from '../lib/stats'
import { Empty } from '../components/ui'

const PERIODS: { id: Period; label: string }[] = [
  { id: 'anno', label: `Quest'anno` },
  { id: 'scorso', label: 'Anno scorso' },
  { id: 'sempre', label: 'Sempre' },
]
const fmtKm = (k: number) => `${String(Math.round(k * 10) / 10).replace('.', ',')} km`
const fmtM = (m: number) => `${m.toLocaleString('it-IT')} m`

export function Stats() {
  const [tab, setTab] = useState<'io' | 'societa'>('io')
  const [period, setPeriod] = useState<Period>('anno')
  return (
    <div className="page">
      <header className="page-head">
        <h1>Statistiche</h1>
      </header>
      <StravaClub />
      <div className="segmented" role="tablist">
        <button role="tab" className={tab === 'io' ? 'on' : ''} onClick={() => setTab('io')}>
          Le mie
        </button>
        <button role="tab" className={tab === 'societa' ? 'on' : ''} onClick={() => setTab('societa')}>
          Della società
        </button>
      </div>
      <div className="chips-pick">
        {PERIODS.map((p) => (
          <button key={p.id} className={period === p.id ? 'on' : ''} onClick={() => setPeriod(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      {tab === 'io' ? <Mine period={period} /> : <Club period={period} />}
    </div>
  )
}

function useData(period: Period) {
  const races = useCol<Race>('races')
  const entries = useGroup<Entry>('entries')
  const att = useGroup<Attendance>('attendance')
  const sessions = useCol<Session>('sessions')
  return useMemo(() => ({ runs: runs(races, entries, period), att: attended(att, sessions, period), sessions }), [races, entries, att, sessions, period])
}

function Tiles({ items }: { items: [string, string | number][] }) {
  return (
    <div className="tiles">
      {items.map(([label, value]) => (
        <div key={label} className="tile">
          <b>{value}</b>
          <small>{label}</small>
        </div>
      ))}
    </div>
  )
}

function Mine({ period }: { period: Period }) {
  const { me } = useMe()
  const d = useData(period)
  const mine = d.runs.filter((r) => r.entry.id === me?.id)
  const myAtt = d.att.filter((a) => a.id === me?.id)
  const totalKm = mine.reduce((s, r) => s + (r.km ?? 0), 0)
  const totalUp = mine.reduce((s, r) => s + (r.dplus ?? 0), 0)
  const pb = bests(mine)
  return (
    <>
      <Tiles
        items={[
          ['gare corse', mine.length],
          ['km in gara', fmtKm(totalKm)],
          ['dislivello+ in gara', fmtM(totalUp)],
          ['allenamenti', myAtt.length],
        ]}
      />
      <h2 className="sub">
        <Trophy /> Record personali
      </h2>
      {pb.length === 0 ? (
        <p className="muted small">I record compaiono quando inserisci i tuoi tempi nelle gare concluse (o lo fa il direttivo).</p>
      ) : (
        <table className="stats-table">
          <thead>
            <tr>
              <th>Distanza</th>
              <th>Tempo</th>
              <th>Passo</th>
              <th>Gara</th>
            </tr>
          </thead>
          <tbody>
            {pb.map(([label, r]) => (
              <tr key={label}>
                <td>{label}</td>
                <td className="num">{hms(r.sec!)}</td>
                <td className="num">{pace(r.sec!, r.km!)}</td>
                <td>
                  {r.race.title}
                  <small>{longDate(r.race.date)}</small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <h2 className="sub">Le tue gare</h2>
      {mine.length === 0 && <Empty title="Nessuna gara in questo periodo" />}
      <ul className="run-list">
        {mine.map((r) => (
          <li key={r.race.id}>
            <span>
              <b>{r.race.title}</b>
              <small>
                {longDate(r.race.date)} · {r.entry.distance ?? r.race.distances[0]}
                {r.dplus ? ` · D+ ${fmtM(r.dplus)}` : ''}
                {r.entry.position ? ` · ${r.entry.position}°` : ''}
              </small>
            </span>
            <span className="num">
              {r.sec ? hms(r.sec) : '—'}
              {r.sec && r.km ? <small>{pace(r.sec, r.km)}</small> : null}
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}

function Club({ period }: { period: Period }) {
  const d = useData(period)
  const name = useNames()
  const raceIds = new Set(d.runs.map((r) => r.race.id))
  const totalKm = d.runs.reduce((s, r) => s + (r.km ?? 0), 0)
  const totalUp = d.runs.reduce((s, r) => s + (r.dplus ?? 0), 0)
  // chi ha corso di più
  const byAthlete = new Map<string, { races: number; km: number; up: number }>()
  for (const r of d.runs) {
    const x = byAthlete.get(r.entry.id) ?? { races: 0, km: 0, up: 0 }
    x.races++
    x.km += r.km ?? 0
    x.up += r.dplus ?? 0
    byAthlete.set(r.entry.id, x)
  }
  const top = [...byAthlete.entries()].sort((a, b) => b[1].races - a[1].races || b[1].km - a[1].km).slice(0, 5)
  // record della società sulle distanze classiche
  const records = bests(d.runs).filter(([label]) => !label.endsWith(' km') || ['5 km', '10 km'].includes(label))
  // allenamenti più frequentati
  const perSession = new Map<string, number>()
  for (const a of d.att) perSession.set(a.parentId, (perSession.get(a.parentId) ?? 0) + 1)
  const saved = new Map(d.sessions.map((s) => [s.id, s]))
  const busiest = [...perSession.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3)
  const sessionsDone = perSession.size

  return (
    <>
      <Tiles
        items={[
          ['gare', raceIds.size],
          ['partecipazioni', d.runs.length],
          ['km in gara', fmtKm(totalKm)],
          ['dislivello+ in gara', fmtM(totalUp)],
          ['presenze agli allenamenti', d.att.length],
        ]}
      />
      {sessionsDone > 0 && <p className="muted small">In media {String(Math.round((d.att.length / sessionsDone) * 10) / 10).replace('.', ',')} persone per allenamento.</p>}

      <h2 className="sub">Chi ha corso di più</h2>
      {top.length === 0 && <p className="muted small">Ancora nessuna gara conclusa in questo periodo.</p>}
      <ol className="ranking">
        {top.map(([id, x]) => (
          <li key={id}>
            <b>{name(id)}</b>
            <span>
              {x.races} {x.races === 1 ? 'gara' : 'gare'} · {fmtKm(x.km)}
              {x.up ? ` · D+ ${fmtM(x.up)}` : ''}
            </span>
          </li>
        ))}
      </ol>

      <h2 className="sub">
        <Trophy /> Record della società
      </h2>
      {records.length === 0 ? (
        <p className="muted small">Compaiono quando ci sono tempi inseriti su 5 km, 10 km, mezza o maratona.</p>
      ) : (
        <table className="stats-table">
          <thead>
            <tr>
              <th>Distanza</th>
              <th>Tempo</th>
              <th>Chi</th>
            </tr>
          </thead>
          <tbody>
            {records.map(([label, r]) => (
              <tr key={label}>
                <td>{label}</td>
                <td className="num">
                  {hms(r.sec!)}
                  <small>{pace(r.sec!, r.km!)}</small>
                </td>
                <td>
                  {name(r.entry.id)}
                  <small>
                    {r.race.title}, {longDate(r.race.date)}
                  </small>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <h2 className="sub">Allenamenti più frequentati</h2>
      {busiest.length === 0 && <p className="muted small">Le presenze contano quando gli atleti segnano "Ci sono".</p>}
      <ol className="ranking">
        {busiest.map(([id, n]) => {
          const s = saved.get(id)
          const date = s?.date ?? id.match(/(\d{4}-\d{2}-\d{2})$/)?.[1]
          return (
            <li key={id}>
              <b>{s?.title ?? (id.startsWith('mar-') ? 'Tecnica di corsa' : id.startsWith('gio-') ? 'Ritmi di corsa' : 'Allenamento')}</b>
              <span>
                {date ? longDate(date) : ''} · {n} presenti
              </span>
            </li>
          )
        })}
      </ol>
      <p className="muted small note">I km contano la distanza scelta in ogni gara; record e passo usano i tempi inseriti dal direttivo.</p>
    </>
  )
}

/** Collegamento al club della società su Strava (lo imposta il direttivo) */
function StravaClub() {
  const club = useDocument<{ id: string; owner?: string; stravaUrl?: string }>('meta', 'club')
  const { isBoard } = useMe()
  const [edit, setEdit] = useState(false)
  const [url, setUrl] = useState('')
  const link = club?.stravaUrl
  const save = async () => {
    const v = url.trim()
    await setDoc('meta', { ...(club ?? {}), id: 'club', stravaUrl: v || undefined })
    setEdit(false)
  }
  if (edit)
    return (
      <div className="strava edit">
        <label className="field">
          <span>Link del club su Strava</span>
          <input type="url" autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://www.strava.com/clubs/…" />
        </label>
        <div className="row gap">
          <button className="btn small" onClick={save} disabled={!!url.trim() && !/^https:\/\/(www\.)?strava\.(com|app\.link)\//.test(url.trim())}>
            Salva
          </button>
          <button className="btn small ghost" onClick={() => setEdit(false)}>
            Annulla
          </button>
        </div>
      </div>
    )
  if (!link)
    return isBoard ? (
      <button
        className="strava empty"
        onClick={() => {
          setUrl('')
          setEdit(true)
        }}
      >
        <b>Avete un club su Strava?</b>
        <small>Incolla il link: tutti potranno aprirlo da qui e vedere la classifica settimanale dei km.</small>
      </button>
    ) : null
  return (
    <div className="strava">
      <a className="btn big" href={link} target="_blank" rel="noreferrer">
        <ExternalLink /> Il nostro club su Strava
      </a>
      <small className="muted">Classifica settimanale dei km e attività dei membri.</small>
      {isBoard && (
        <button
          className="link"
          onClick={() => {
            setUrl(link)
            setEdit(true)
          }}
        >
          <Pencil /> Cambia link
        </button>
      )}
    </div>
  )
}
