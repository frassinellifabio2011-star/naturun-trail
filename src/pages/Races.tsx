import { useSearchParams } from 'react-router-dom'
import { CalendarDays, CalendarPlus, Check, ChevronRight, Clock, Columns3, ExternalLink, Flag, MapPin, Pencil, Plus, Trash2, Trophy, Users } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { deleteDoc, newId, setDoc, updateDoc, useCol, useDocument, useGroup } from '../data/store'
import { RACE_COLUMNS, type Entry, type Race, type RaceStatus } from '../data/types'
import { addDays, dayNum, daysFrom, iso, longDate, month, parse, relDays, today, weekday } from '../lib/dates'
import { Attachments } from '../components/Attachments'
import { useMe, useNames } from '../lib/session'
import { Avatar, Comments, Fab, Field, Sheet } from '../components/ui'
import { Rides, ShareRow, Weather } from '../components/EventExtras'
import { RaceAdmin } from '../components/RaceAdmin'
import { MonthCalendar } from '../components/MonthCalendar'
import { isDnf, resultText } from '../lib/stats'

export function Races() {
  const races = useCol<Race>('races')
  const { me, isBoard } = useMe()
  const [params, setParams] = useSearchParams()
  const [open, setOpen] = useState<string | undefined>(() => params.get('gara') ?? undefined)
  useEffect(() => {
    if (params.get('gara')) setParams({}, { replace: true })
  }, [params, setParams])
  const [form, setForm] = useState<Race | 'new'>()
  const [col, setCol] = useState(1) // su telefono si parte da "Iscrizioni aperte"
  const [view, setView] = useState<'colonne' | 'calendario'>(() => (localStorage.getItem('naturun-races-view') === 'calendario' ? 'calendario' : 'colonne'))
  useEffect(() => localStorage.setItem('naturun-races-view', view), [view])
  const scroller = useRef<HTMLDivElement>(null)

  // le gare passate restano in "Concluse"; le proposte e le aperte in ordine di data
  const byStatus = (s: RaceStatus) =>
    races.filter((r) => r.status === s).sort((a, b) => (s === 'conclusa' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)))

  const go = (i: number) => {
    setCol(i)
    const el = scroller.current?.children[i] as HTMLElement | undefined
    el?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' })
  }
  useEffect(() => {
    const el = scroller.current?.children[1] as HTMLElement | undefined
    if (el && scroller.current) scroller.current.scrollLeft = el.offsetLeft - 16
  }, [view])
  const onScroll = () => {
    const s = scroller.current
    if (!s) return
    const w = (s.children[0] as HTMLElement)?.offsetWidth ?? 1
    setCol(Math.round(s.scrollLeft / (w + 12)))
  }

  return (
    <div className="page board-page">
      <header className="page-head">
        <h1>Gare</h1>
        <div className="view-switch" role="tablist" aria-label="Vista">
          <button role="tab" className={view === 'colonne' ? 'on' : ''} onClick={() => setView('colonne')} aria-label="Colonne">
            <Columns3 />
          </button>
          <button role="tab" className={view === 'calendario' ? 'on' : ''} onClick={() => setView('calendario')} aria-label="Calendario">
            <CalendarDays />
          </button>
        </div>
      </header>
      {view === 'calendario' ? (
        <RaceCalendar races={races} meId={me?.id} onOpen={setOpen} />
      ) : (
        <>
      <div className="col-tabs" role="tablist">
        {RACE_COLUMNS.map((c, i) => (
          <button key={c.status} role="tab" className={col === i ? 'on' : ''} onClick={() => go(i)}>
            {c.title}
            <span>{byStatus(c.status).length}</span>
          </button>
        ))}
      </div>
      <div className="columns" ref={scroller} onScroll={onScroll}>
        {RACE_COLUMNS.map((c) => {
          const list = byStatus(c.status)
          return (
            <section key={c.status} className="column">
              <header>
                <h2>{c.title}</h2>
                <small>{c.hint}</small>
              </header>
              <div className="column-body">
                {list.length === 0 && <p className="column-empty">Nessuna gara</p>}
                {c.status === 'proposta' ? (
                  <Proposals list={list} meId={me?.id} onOpen={setOpen} />
                ) : (
                  list.map((r) => <RaceCard key={r.id} race={r} meId={me?.id} onOpen={() => setOpen(r.id)} />)
                )}
              </div>
            </section>
          )
        })}
      </div>
        </>
      )}
      <Fab onClick={() => setForm('new')}>
        <Plus />
        {isBoard ? 'Nuova gara' : 'Proponi una gara'}
      </Fab>
      <RaceSheet id={open} onClose={() => setOpen(undefined)} onEdit={(r) => setForm(r)} onReschedule={(r) => (setOpen(undefined), setTimeout(() => setForm(nextYear(r)), 300))} />
      <RaceForm race={form} onClose={() => setForm(undefined)} />
    </div>
  )
}

function RaceCard({ race, meId, onOpen }: { race: Race; meId?: string; onOpen: () => void }) {
  const entries = useCol<Entry>(`races/${race.id}/entries`)
  const name = useNames()
  const mine = entries.some((e) => e.id === meId)
  const closing = race.closesAt && (race.status === 'aperta' || race.status === 'chiusa') ? daysFrom(race.closesAt) : undefined
  return (
    <button className={`race-card k-${race.kind}`} onClick={onOpen}>
      <span className="race-date">
        <small>{weekday(race.date)}</small>
        <b>{dayNum(race.date)}</b>
        <small>{month(race.date)}</small>
      </span>
      <span className="race-main">
        <b>{race.title}</b>
        <span className="race-meta">
          <MapPin /> {race.place}
        </span>
        <span className="race-chips">
          {race.distances.map((d) => (
            <i key={d}>{d}</i>
          ))}
          {race.elevation ? <i>D+ {race.elevation} m</i> : null}
          {race.kind === 'trail' && <i className="alt">trail</i>}
          {race.source && race.status === 'proposta' && <i className="auto">{race.source === 'utmb' ? 'UTMB' : 'dal calendario'}</i>}
        </span>
        <span className="race-foot">
          <span className="faces">
            {entries.slice(0, 4).map((e) => (
              <Avatar key={e.id} id={e.id} name={name(e.id)} size={22} />
            ))}
            <small>{entries.length ? `${entries.length} ${race.status === 'conclusa' ? 'hanno corso' : 'partecipano'}` : 'nessuno ancora'}</small>
          </span>
          {mine && (
            <span className="tag on">
              <Check /> ci sei
            </span>
          )}
          {closing != null && closing >= 0 && closing <= 7 && <span className="tag warn">chiude {relDays(race.closesAt!)}</span>}
        </span>
      </span>
    </button>
  )
}

/** La stessa gara l'anno dopo: 52 settimane più avanti, così resta nello stesso giorno della settimana */
const shift = (d?: string) => (d ? iso(addDays(parse(d), 364)) : undefined)
function nextYear(r: Race): Race {
  return { ...r, id: '', date: shift(r.date)!, closesAt: shift(r.closesAt), status: 'aperta', source: undefined, createdAt: 0 }
}

const NEXT: Partial<Record<RaceStatus, { to: RaceStatus; label: string }>> = {
  proposta: { to: 'aperta', label: 'Approva: apri le adesioni' },
  aperta: { to: 'chiusa', label: 'Chiudi: iscrizioni fatte' },
  chiusa: { to: 'conclusa', label: 'Segna come conclusa' },
}

function RaceSheet({ id, onClose, onEdit, onReschedule }: { id?: string; onClose: () => void; onEdit: (r: Race) => void; onReschedule: (r: Race) => void }) {
  const race = useDocument<Race>('races', id)
  const entries = useCol<Entry>(id ? `races/${id}/entries` : undefined)
  const { me, isBoard } = useMe()
  const name = useNames()
  const last = useRef(race)
  if (race) last.current = race
  const r = race ?? last.current
  if (!r) return null
  const path = `races/${r.id}/entries`
  const mine = entries.find((e) => e.id === me?.id)
  const past = daysFrom(r.date) < 0
  // nelle gare con iscrizioni fatte ci si può ancora aggiungere fino alla chiusura delle iscrizioni (o fino alla gara)
  const canJoin = r.status === 'proposta' || r.status === 'aperta' || (r.status === 'chiusa' && !past && (!r.closesAt || daysFrom(r.closesAt) >= 0))
  const sorted = [...entries].sort((a, b) => name(a.id).localeCompare(name(b.id)))

  // segnato il primo iscritto, la gara passa tra quelle con le iscrizioni fatte; tolto l'ultimo, torna aperta
  const toggleRegistered = async (e: Entry) => {
    await updateDoc<Entry>(path, e.id, { registered: !e.registered })
    const others = entries.some((x) => x.id !== e.id && x.registered)
    if (!e.registered && r.status === 'aperta') await updateDoc<Race>('races', r.id, { status: 'chiusa' })
    else if (e.registered && !others && r.status === 'chiusa') await updateDoc<Race>('races', r.id, { status: 'aperta' })
  }
  const join = (distance?: string) => me && setDoc<Entry>(path, { id: me.id, distance: distance ?? r.distances[0], at: Date.now() })

  return (
    <Sheet open={!!id} onClose={onClose} title={r.title} wide>
      <div className="race-detail">
        <p className="lead">
          <Clock /> {longDate(r.date)}
          {r.time ? ` · ${r.time}` : ''} <span className="muted">({relDays(r.date)})</span>
        </p>
        <p className="lead">
          <MapPin /> {r.place}
        </p>
        <div className="race-chips big">
          {r.distances.map((d) => (
            <i key={d}>{d}</i>
          ))}
          {r.elevation ? <i>D+ {r.elevation} m</i> : null}
          {r.fee && <i className="alt">{r.fee}</i>}
        </div>
        {r.closesAt && r.status !== 'conclusa' && (
          <p className={`notice ${daysFrom(r.closesAt) <= 3 ? 'warn' : ''}`}>
            Iscrizioni entro {longDate(r.closesAt)} ({relDays(r.closesAt)})
          </p>
        )}
        {r.status === 'proposta' && <p className="notice">Proposta da {name(r.proposedBy)}: il direttivo deve ancora approvarla. Intanto puoi dire se ti interessa.</p>}
        {r.notes && <p className="notes">{r.notes}</p>}
        {r.status !== 'conclusa' && <Weather place={r.place} date={r.date} time={r.time} />}
        <ShareRow
          ev={{ title: r.title, date: r.date, time: r.time, place: r.place, details: [r.distances.join(' · '), r.fee && `quota ${r.fee}`, r.closesAt && `iscrizioni entro ${longDate(r.closesAt)}`].filter(Boolean).join(' · '), page: 'gare' }}
        />
        {r.url && (
          <a className="btn ghost" href={r.url} target="_blank" rel="noreferrer">
            <ExternalLink /> Sito della gara
          </a>
        )}
        <Attachments files={r.files} onChange={isBoard ? (files) => updateDoc<Race>('races', r.id, { files: files.length ? files : undefined }) : undefined} />

        {/* la mia partecipazione */}
        {canJoin && me && (
          <div className="join">
            {mine ? (
              <>
                <p className="join-state">
                  <Check /> Partecipi{r.distances.length > 1 ? ' alla' : ''}
                  {r.distances.length > 1 && (
                    <select value={mine.distance} onChange={(e) => updateDoc<Entry>(path, me.id, { distance: e.target.value })}>
                      {r.distances.map((d) => (
                        <option key={d}>{d}</option>
                      ))}
                    </select>
                  )}
                </p>
                <button className="btn ghost" onClick={() => deleteDoc(path, me.id)}>
                  Non partecipo più
                </button>
              </>
            ) : (
              <button className="btn big" onClick={() => join()}>
                <Check /> Partecipo
              </button>
            )}
          </div>
        )}

        {/* il mio tempo, a gara fatta */}
        {/* anche il giorno stesso della gara, per chi partecipa: il tempo si scrive appena arrivati */}
        {me && (r.status === 'conclusa' || (r.status !== 'proposta' && (past || (daysFrom(r.date) === 0 && !!mine)))) && <MyResult race={r} entry={mine} memberId={me.id} />}

        {/* chi partecipa */}
        <h3>
          <Users /> {r.status === 'conclusa' ? 'Hanno corso' : 'Partecipano'} ({entries.length})
        </h3>
        {entries.length === 0 && <p className="muted">Ancora nessuno.</p>}
        <ul className="entries">
          {sorted.map((e) => (
            <li key={e.id}>
              <Avatar id={e.id} name={name(e.id)} size={30} />
              <span className="entry-main">
                <b>{name(e.id)}</b>
                <small>
                  {[e.distance, e.bib && `pettorale ${e.bib}`, resultText(e.result), e.position && `${e.position}°`, e.elevation && `D+ ${e.elevation} m`].filter(Boolean).join(' · ') || '—'}
                </small>
              </span>
              {isBoard && r.status !== 'proposta' && (
                <span className="entry-flags">
                  <button className={`flag ${e.registered ? 'on' : ''}`} onClick={() => toggleRegistered(e)}>
                    iscritto
                  </button>
                  <button className={`flag ${e.paid ? 'on' : ''}`} onClick={() => updateDoc<Entry>(path, e.id, { paid: !e.paid })}>
                    pagato
                  </button>
                  <button
                    className="flag"
                    onClick={() => {
                      const v = prompt(r.status === 'conclusa' || past ? `Tempo di ${name(e.id)} (es. 1:42:10, oppure DNF se non ha finito)` : `Pettorale di ${name(e.id)}`, (past ? e.result : e.bib) ?? '')
                      if (v == null) return
                      updateDoc<Entry>(path, e.id, past ? { result: (isDnf(v) ? 'DNF' : v.trim()) || undefined } : { bib: v.trim() || undefined })
                    }}
                  >
                    {past ? 'tempo' : 'pett.'}
                  </button>
                </span>
              )}
              {!isBoard && e.registered && <span className="tag on">iscritto</span>}
            </li>
          ))}
        </ul>
        {isBoard && r.status === 'conclusa' && entries.some((e) => e.result) && (
          <p className="muted small">
            <Trophy /> Ognuno inserisce il proprio tempo; con "tempo" puoi correggerlo o inserirlo per chi non usa l'app.
          </p>
        )}

        {r.status !== 'conclusa' && !past && <Rides path={`races/${r.id}/rides`} />}
        {isBoard && r.status !== 'proposta' && entries.length > 0 && <RaceAdmin race={r} entries={entries} />}

        {/* azioni del direttivo */}
        {isBoard && (
          <div className="board-actions">
            {NEXT[r.status] && (
              <button className="btn" onClick={() => updateDoc<Race>('races', r.id, { status: NEXT[r.status]!.to })}>
                <ChevronRight /> {NEXT[r.status]!.label}
              </button>
            )}
            <button className="btn ghost" onClick={() => onEdit(r)}>
              <Pencil /> Modifica
            </button>
            {r.status !== 'proposta' && (
              <button className="btn ghost" onClick={() => onReschedule(r)}>
                <CalendarPlus /> Riprogramma per il {Number(shift(r.date)!.slice(0, 4))}
              </button>
            )}
            <button
              className="btn ghost danger"
              onClick={() => {
                if (confirm(`Eliminare "${r.title}"?`)) {
                  deleteDoc('races', r.id)
                  onClose()
                }
              }}
            >
              <Trash2 /> Elimina
            </button>
          </div>
        )}

        <h3>Commenti</h3>
        <Comments path={`races/${r.id}/comments`} />
      </div>
    </Sheet>
  )
}

function RaceForm({ race, onClose }: { race?: Race | 'new'; onClose: () => void }) {
  const { me, isBoard } = useMe()
  // una gara senza id è la copia per l'anno dopo ("Riprogramma"): si salva come gara nuova
  const copy = race && race !== 'new' && !race.id ? race : undefined
  const editing = race && race !== 'new' && race.id ? race : undefined
  const [f, setF] = useState({ title: '', date: '', time: '', place: '', distances: '', kind: 'strada', url: '', fee: '', elevation: '', closesAt: '', notes: '', status: 'aperta' })
  useEffect(() => {
    if (!race) return
    const r = race === 'new' ? undefined : race
    setF({
      title: r?.title ?? '',
      date: r?.date ?? '',
      time: r?.time ?? '',
      place: r?.place ?? '',
      distances: r?.distances.join(', ') ?? '',
      kind: r?.kind ?? 'strada',
      url: r?.url ?? '',
      fee: r?.fee ?? '',
      elevation: r?.elevation ? String(r.elevation) : '',
      closesAt: r?.closesAt ?? '',
      notes: r?.notes ?? '',
      status: r?.status ?? (isBoard ? 'aperta' : 'proposta'),
    })
  }, [race, isBoard])
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const ok = f.title.trim() && f.date && f.place.trim()
  const save = async () => {
    if (!ok || !me) return
    const data: Race = {
      id: editing?.id ?? newId(),
      title: f.title.trim(),
      date: f.date,
      time: f.time || undefined,
      place: f.place.trim(),
      distances: f.distances
        .split(/[,;]/)
        .map((d) => d.trim())
        .filter(Boolean)
        .map((d) => (/^\d+([.,]\d+)?$/.test(d) ? `${d} km` : d)),
      kind: f.kind as Race['kind'],
      url: f.url.trim() || undefined,
      fee: f.fee.trim() || undefined,
      elevation: Number(f.elevation) || undefined,
      closesAt: f.closesAt || undefined,
      notes: f.notes.trim() || undefined,
      status: (isBoard ? f.status : 'proposta') as RaceStatus,
      proposedBy: editing?.proposedBy ?? me.id,
      files: (editing ?? copy)?.files,
      source: editing?.source,
      createdAt: editing?.createdAt ?? Date.now(),
    }
    await setDoc('races', data)
    onClose()
  }
  return (
    <Sheet open={!!race} onClose={onClose} title={copy ? `Riprogramma per il ${copy.date.slice(0, 4)}` : editing ? 'Modifica gara' : isBoard ? 'Nuova gara' : 'Proponi una gara'}>
      <div className="form">
        {copy && <p className="notice">Stessa gara, stesso giorno della settimana dell'anno dopo. Controlla la data sul sito della gara e salva: la gara di quest'anno resta con i suoi risultati.</p>}
        {!isBoard && !editing && <p className="notice">La tua proposta arriva al direttivo, che decide se aprire le adesioni.</p>}
        <Field label="Nome della gara">
          <input value={f.title} onChange={set('title')} placeholder="es. Trail del Cinghiale" />
        </Field>
        <div className="two">
          <Field label="Data">
            <input type="date" value={f.date} min={editing ? undefined : today()} onChange={set('date')} />
          </Field>
          <Field label="Ora partenza">
            <input type="time" value={f.time} onChange={set('time')} />
          </Field>
        </div>
        <Field label="Luogo">
          <input value={f.place} onChange={set('place')} placeholder="es. Ravenna" />
        </Field>
        <div className="two">
          <Field label="Distanze" hint="separate da virgola">
            <input value={f.distances} onChange={set('distances')} placeholder="10, 21" />
          </Field>
          <Field label="Tipo">
            <select value={f.kind} onChange={set('kind')}>
              <option value="strada">Strada</option>
              <option value="trail">Trail</option>
              <option value="pista">Pista</option>
              <option value="altro">Altro</option>
            </select>
          </Field>
        </div>
        <div className="two">
          <Field label="Dislivello+" hint="metri, facoltativo">
            <input inputMode="numeric" value={f.elevation} onChange={(e) => setF({ ...f, elevation: e.target.value.replace(/\D/g, '') })} placeholder="es. 850" />
          </Field>
          <Field label="Quota">
            <input value={f.fee} onChange={set('fee')} placeholder="es. 15 €" />
          </Field>
        </div>
        <Field label="Iscrizioni entro">
          <input type="date" value={f.closesAt} onChange={set('closesAt')} />
        </Field>
        <Field label="Sito della gara">
          <input type="url" value={f.url} onChange={set('url')} placeholder="https://…" />
        </Field>
        <Field label="Note">
          <textarea rows={3} value={f.notes} onChange={set('notes')} placeholder="Perché merita, ritrovo, trasporto…" />
        </Field>
        {isBoard && (
          <Field label="Colonna">
            <select value={f.status} onChange={set('status')}>
              {RACE_COLUMNS.map((c) => (
                <option key={c.status} value={c.status}>
                  {c.title}
                </option>
              ))}
            </select>
          </Field>
        )}
        <button className="btn big" onClick={save} disabled={!ok}>
          <Check /> {editing ? 'Salva' : copy ? 'Aggiungi al calendario' : isBoard ? 'Crea la gara' : 'Invia la proposta'}
        </button>
      </div>
    </Sheet>
  )
}

/** "1:42:10" → { h: "1", m: "42", s: "10" }; "42:10" → { h: "", m: "42", s: "10" } */
function splitTime(t?: string) {
  const p = !t || isDnf(t) ? [] : t.split(':')
  return p.length === 3 ? { h: p[0], m: p[1], s: p[2] } : p.length === 2 ? { h: '', m: p[0], s: p[1] } : { h: '', m: '', s: '' }
}
const digits = (v: string, n: number) => v.replace(/\D/g, '').slice(0, n)

/**
 * Ognuno scrive il proprio tempo (e la posizione) a gara fatta.
 * Ore, minuti e secondi in tre caselle: sul telefono basta la tastiera dei numeri, senza i due punti.
 */
function MyResult({ race, entry, memberId }: { race: Race; entry?: Entry; memberId: string }) {
  const path = `races/${race.id}/entries`
  const [t, setT] = useState(() => splitTime(entry?.result))
  const [dnf, setDnf] = useState(isDnf(entry?.result))
  const [pos, setPos] = useState(entry?.position ?? '')
  const [dist, setDist] = useState(entry?.distance ?? race.distances[0] ?? '')
  const [dplus, setDplus] = useState(String(entry?.elevation ?? race.elevation ?? ''))
  const [edit, setEdit] = useState(!entry?.result)
  const mRef = useRef<HTMLInputElement>(null)
  const sRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    setT(splitTime(entry?.result))
    setDnf(isDnf(entry?.result))
    setPos(entry?.position ?? '')
    setEdit(!entry?.result)
  }, [entry?.result, entry?.position])
  const h = Number(t.h || 0),
    m = Number(t.m || 0),
    s = Number(t.s || 0)
  const timeOk = (t.m !== '' || t.h !== '') && m < 60 && s < 60 && h * 3600 + m * 60 + s > 0
  const valid = dnf || timeOk
  const result = dnf ? 'DNF' : h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
  const save = async () => {
    if (!valid) return
    const data = { result, position: dnf ? undefined : pos.trim() || undefined, distance: dist || undefined, elevation: Number(dplus) || undefined, at: Date.now() }
    if (entry) await updateDoc<Entry>(path, memberId, data)
    else await setDoc<Entry>(path, { id: memberId, ...data })
    setEdit(false)
  }
  // scritte 2 cifre, si passa da sola alla casella dopo
  const part = (k: 'h' | 'm' | 's', next?: React.RefObject<HTMLInputElement | null>) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = digits(e.target.value, 2)
    setT((x) => ({ ...x, [k]: v }))
    if (v.length === 2) next?.current?.focus()
  }
  if (!entry && !edit) return null
  if (!edit && entry?.result)
    return (
      <div className={`my-result done ${isDnf(entry.result) ? 'dnf' : ''}`}>
        {isDnf(entry.result) ? <Flag /> : <Trophy />}
        <span>
          <b>{isDnf(entry.result) ? 'Ritirato (DNF)' : `Il tuo tempo: ${entry.result}`}</b>
          <small>{[entry.distance, !isDnf(entry.result) && (entry.elevation ?? race.elevation) && `D+ ${entry.elevation ?? race.elevation} m`, entry.position && `${entry.position}° posto`].filter(Boolean).join(' · ')}</small>
        </span>
        <button className="link" onClick={() => setEdit(true)}>
          Modifica
        </button>
      </div>
    )
  return (
    <div className="my-result">
      <b>{entry ? 'Com’è andata? Inserisci il tuo tempo' : 'Hai corso anche tu? Aggiungi il tuo tempo'}</b>
      <div className={`time-boxes ${dnf ? 'off' : ''}`} role="group" aria-label="Tempo">
        <label>
          <input value={t.h} onChange={part('h', mRef)} placeholder="0" inputMode="numeric" disabled={dnf} aria-label="Ore" />
          <small>ore</small>
        </label>
        <i aria-hidden="true">:</i>
        <label>
          <input ref={mRef} value={t.m} onChange={part('m', sRef)} placeholder="00" inputMode="numeric" disabled={dnf} aria-label="Minuti" />
          <small>minuti</small>
        </label>
        <i aria-hidden="true">:</i>
        <label>
          <input ref={sRef} value={t.s} onChange={part('s')} placeholder="00" inputMode="numeric" disabled={dnf} aria-label="Secondi" />
          <small>secondi</small>
        </label>
      </div>
      {!dnf && (t.m !== '' || t.s !== '') && (m >= 60 || s >= 60) && <small className="time-err">Minuti e secondi arrivano al massimo a 59.</small>}
      <label className="check-item dnf-check">
        <input type="checkbox" checked={dnf} onChange={(e) => setDnf(e.target.checked)} />
        <span>
          <b>DNF</b> · non ho finito la gara
        </span>
      </label>
      <div className="two">
        {!dnf && (
          <Field label="Posizione" hint="facoltativa">
            <input value={pos} onChange={(e) => setPos(e.target.value.replace(/\D/g, ''))} placeholder="es. 154" inputMode="numeric" />
          </Field>
        )}
        {race.distances.length > 1 && (
          <Field label="Distanza">
            <select value={dist} onChange={(e) => setDist(e.target.value)}>
              {race.distances.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </Field>
        )}
        {!dnf && (
          <Field label="Dislivello+" hint="metri del tuo percorso">
            <input value={dplus} onChange={(e) => setDplus(e.target.value.replace(/\D/g, ''))} placeholder="es. 850" inputMode="numeric" />
          </Field>
        )}
      </div>
      <button className="btn" onClick={save} disabled={!valid}>
        <Check /> {dnf ? 'Salva: non ho finito' : 'Salva il tempo'}
      </button>
    </div>
  )
}

/** Proposte: prima quelle degli atleti, poi quelle trovate in automatico (le prossime 6 settimane) */
function Proposals({ list, meId, onOpen }: { list: Race[]; meId?: string; onOpen: (id: string) => void }) {
  const [all, setAll] = useState(false)
  const people = list.filter((r) => !r.source)
  const auto = list.filter((r) => r.source)
  const soon = auto.filter((r) => daysFrom(r.date) <= 42)
  const shown = all ? auto : soon
  return (
    <>
      {people.map((r) => (
        <RaceCard key={r.id} race={r} meId={meId} onOpen={() => onOpen(r.id)} />
      ))}
      {auto.length > 0 && (
        <p className="column-sub">
          Dal calendario gare · {auto.length}
          <small>Approva quelle che interessano, elimina le altre: non torneranno.</small>
        </p>
      )}
      {shown.map((r) => (
        <RaceCard key={r.id} race={r} meId={meId} onOpen={() => onOpen(r.id)} />
      ))}
      {auto.length > shown.length && (
        <button className="add-inline" onClick={() => setAll(true)}>
          Mostra le altre {auto.length - shown.length} (oltre 6 settimane)
        </button>
      )}
    </>
  )
}

const TONE: Record<RaceStatus, string> = { proposta: 'proposta', aperta: 'aperta', chiusa: 'iscritti', conclusa: 'conclusa' }

/** Calendario delle gare: un colore per colonna, così si riconoscono a colpo d'occhio */
function RaceCalendar({ races, meId, onOpen }: { races: Race[]; meId?: string; onOpen: (id: string) => void }) {
  const entries = useGroup<Entry>('entries')
  const mine = new Set(entries.filter((e) => e.id === meId).map((e) => e.parentId))
  // le proposte trovate in automatico sono tante: nel calendario solo quelle degli atleti
  const shown = races.filter((r) => !(r.status === 'proposta' && r.source))
  return (
    <MonthCalendar
      events={shown.map((r) => ({
        id: r.id,
        date: r.date,
        label: r.title,
        sub: [r.place, r.distances.join(' · '), r.elevation ? `D+ ${r.elevation} m` : ''].filter(Boolean).join(' · '),
        tone: TONE[r.status],
        mine: mine.has(r.id),
      }))}
      legend={[
        { tone: 'proposta', label: 'Proposte' },
        { tone: 'aperta', label: 'Iscrizioni aperte' },
        { tone: 'iscritti', label: 'Iscrizioni fatte' },
        { tone: 'conclusa', label: 'Concluse' },
      ]}
      onPick={onOpen}
      empty="Nessuna gara in questo mese."
    />
  )
}
