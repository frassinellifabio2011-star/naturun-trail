import { Ban, Car, Check, Clock, Flag, MapPin, Mountain, Pencil, Plus, Settings2, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { deleteDoc, newId, setDoc, updateDoc, useCol } from '../data/store'
import type { Attendance, Session, TrainingTemplate } from '../data/types'
import { dayNum, longDate, month, relDays, today, weekday } from '../lib/dates'
import { useSessions } from '../lib/sessions'
import { useMe, useNames } from '../lib/session'
import { Avatar, Comments, Empty, Fab, Field, Sheet } from '../components/ui'
import { Rides, ShareRow, Weather } from '../components/EventExtras'
import { PersonalTab } from '../components/Personal'
import { PlansTab } from './Plans'
import { Attachments } from '../components/Attachments'
import { useSearchParams } from 'react-router-dom'

const TYPES = ['lungo lento', 'collinare', 'trail', 'ripetute', 'altro'] as const

export function Trainings() {
  const all = useSessions(3)
  const { me, isCoach, isTrainer } = useMe()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<'settimanale' | 'weekend' | 'programmi' | 'perme'>(() =>
    params.get('tab') === 'programmi' ? 'programmi' : params.get('tab') === 'perme' || params.get('scheda') ? 'perme' : [0, 5, 6].includes(new Date().getDay()) ? 'weekend' : 'settimanale',
  )
  // aperti da un altro punto dell'app (es. il calendario in Oggi)
  const [openAssigned] = useState(() => params.get('scheda') ?? undefined)
  const [focusKey] = useState(() => params.get('s') ?? undefined) // la seduta della scheda
  const [openSession, setOpenSession] = useState(() => params.get('seduta') ?? undefined)
  useEffect(() => {
    if (params.get('tab') || params.get('scheda') || params.get('seduta') || params.get('s')) setParams({}, { replace: true })
  }, [params, setParams])
  // i programmi li vede solo l'allenatore
  useEffect(() => {
    if (tab === 'programmi' && me && !isTrainer) setTab('perme')
  }, [tab, me, isTrainer])
  const [open, setOpen] = useState<Session>()
  const [form, setForm] = useState<Session | 'new'>()
  const [fixed, setFixed] = useState(false)
  useEffect(() => {
    if (!openSession) return
    const s = all.find((x) => x.id === openSession)
    if (s) {
      setTab(s.kind)
      setOpen(s)
      setOpenSession(undefined)
    }
  }, [openSession, all])
  const list = all.filter((s) => s.kind === tab)
  const current = open && all.find((s) => s.id === open.id)

  return (
    <div className="page">
      <header className="page-head">
        <h1>Allenamenti</h1>
      </header>
      <div className={`segmented ${isTrainer ? 'four' : 'three'}`} role="tablist">
        <button role="tab" className={tab === 'settimanale' ? 'on' : ''} onClick={() => setTab('settimanale')}>
          Settimana
        </button>
        <button role="tab" className={tab === 'weekend' ? 'on' : ''} onClick={() => setTab('weekend')}>
          Weekend
        </button>
        {isTrainer && (
          <button role="tab" className={tab === 'programmi' ? 'on' : ''} onClick={() => setTab('programmi')}>
            Programmi
          </button>
        )}
        <button role="tab" className={tab === 'perme' ? 'on' : ''} onClick={() => setTab('perme')}>
          {isCoach ? 'Personali' : 'Per me'}
        </button>
      </div>
      {tab === 'perme' && <PersonalTab onOpenSession={setOpen} initialOpen={openAssigned} initialFocus={focusKey} />}
      {tab === 'programmi' && isTrainer && <PlansTab />}
      {(tab === 'settimanale' || tab === 'weekend') && (
        <>
      {tab === 'weekend' && <p className="intro">Uscite collettive in base alle gare in programma: lungo lento, collinare, trail.</p>}
      {tab === 'settimanale' && isCoach && (
        <button className="link right" onClick={() => setFixed(true)}>
          <Settings2 /> Allenamenti fissi
        </button>
      )}
      <div className="session-list">
        {list.length === 0 && (
          <Empty title={tab === 'weekend' ? 'Nessuna uscita in programma' : 'Nessun allenamento'}>
            {tab === 'weekend' && isCoach ? 'Aggiungi la prossima uscita con il pulsante in basso.' : 'Torna a dare un’occhiata più avanti.'}
          </Empty>
        )}
        {list.map((s) => (
          <SessionCard key={s.id} s={s} onOpen={() => setOpen(s)} />
        ))}
      </div>
      {isCoach && tab === 'weekend' && (
        <Fab onClick={() => setForm('new')}>
          <Plus /> Nuova uscita
        </Fab>
      )}
        </>
      )}
      <SessionSheet s={current ?? open} open={!!open} onClose={() => setOpen(undefined)} onEdit={(s) => setForm(s)} />
      <SessionForm s={form} onClose={() => setForm(undefined)} />
      <FixedTrainings open={fixed} onClose={() => setFixed(false)} />
    </div>
  )
}

function useAttendance(id: string) {
  const list = useCol<Attendance>(`sessions/${id}/attendance`)
  return { yes: list.filter((a) => a.going), no: list.filter((a) => !a.going), list }
}

function MyToggle({ s, compact }: { s: Session; compact?: boolean }) {
  const { me } = useMe()
  const { list } = useAttendance(s.id)
  if (!me || s.cancelled) return null
  const mine = list.find((a) => a.id === me.id)
  const path = `sessions/${s.id}/attendance`
  const set = (going: boolean) => {
    if (mine?.going === going) deleteDoc(path, me.id)
    else setDoc<Attendance>(path, { id: me.id, going, at: Date.now() })
  }
  return (
    <span className={`rsvp ${compact ? 'compact' : ''}`} onClick={(e) => e.stopPropagation()}>
      <button className={mine?.going === true ? 'yes on' : 'yes'} onClick={() => set(true)}>
        <Check /> Ci sono
      </button>
      <button className={mine?.going === false ? 'no on' : 'no'} onClick={() => set(false)}>
        <X /> No
      </button>
    </span>
  )
}

function SessionCard({ s, onOpen }: { s: Session; onOpen: () => void }) {
  const { yes } = useAttendance(s.id)
  const name = useNames()
  return (
    <div className={`session-card ${s.cancelled ? 'cancelled' : ''} ${s.date === today() ? 'today' : ''}`} onClick={onOpen} role="button" tabIndex={0}>
      <span className="race-date">
        <small>{weekday(s.date)}</small>
        <b>{dayNum(s.date)}</b>
        <small>{month(s.date)}</small>
      </span>
      <span className="race-main">
        <b>
          {s.title}
          {s.type && s.kind === 'weekend' && <i className="type">{s.type}</i>}
        </b>
        <span className="race-meta">
          <span>
            {s.meetPlace ? <Car /> : <Clock />} {s.time}
            {s.end ? `–${s.end}` : ''}
          </span>
          <span>
            <MapPin /> {s.place}
          </span>
        </span>
        {s.meetPlace && (
          <span className="race-meta">
            <span>
              <Flag /> {s.meetTime ? `${s.meetTime} · ` : ''}
              {s.meetPlace}
            </span>
          </span>
        )}
        {!!(s.distance || s.files?.length) && (
          <span className="race-meta">
            {[s.distance, s.files?.length && (s.files.some((f) => /\.gpx$/i.test(f.name)) ? 'traccia GPX' : `${s.files.length} allegati`)].filter(Boolean).join(' · ')}
          </span>
        )}
        {s.cancelled ? (
          <span className="tag warn">
            <Ban /> annullato
          </span>
        ) : (
          <span className="race-foot">
            <span className="faces">
              {yes.slice(0, 5).map((a) => (
                <Avatar key={a.id} id={a.id} name={name(a.id)} size={22} />
              ))}
              <small>{yes.length ? `${yes.length} ci sono` : relDays(s.date)}</small>
            </span>
            <MyToggle s={s} compact />
          </span>
        )}
      </span>
    </div>
  )
}

function SessionSheet({ s, open, onClose, onEdit }: { s?: Session; open: boolean; onClose: () => void; onEdit: (s: Session) => void }) {
  const { isCoach } = useMe()
  const name = useNames()
  const { yes, no } = useAttendance(s?.id ?? '-')
  const last = useRef(s)
  if (s) last.current = s
  const x = s ?? last.current
  if (!x) return null
  // le sedute fisse si salvano solo quando le modifichi (programma, annullata)
  const persist = (changes: Partial<Session>) => setDoc<Session>('sessions', { ...x, ...changes })
  return (
    <Sheet open={open} onClose={onClose} title={x.title} wide>
      <div className="race-detail">
        {x.meetPlace ? (
          <div className="meet">
            <p className="lead">
              <Clock /> {longDate(x.date)} <span className="muted">({relDays(x.date)})</span>
            </p>
            <div className="meet-steps">
              <div>
                <Car />
                <span>
                  <small>Partenza da Ferrara</small>
                  <b>
                    {x.time} · {x.place}
                  </b>
                </span>
              </div>
              <div>
                <Flag />
                <span>
                  <small>Ritrovo e partenza dell'allenamento</small>
                  <b>
                    {x.meetTime ? `${x.meetTime} · ` : ''}
                    {x.meetPlace}
                  </b>
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <p className="lead">
              <Clock /> {longDate(x.date)} · {x.time}
              {x.end ? `–${x.end}` : ''} <span className="muted">({relDays(x.date)})</span>
            </p>
            <p className="lead">
              <MapPin /> {x.place}
            </p>
          </>
        )}
        {(x.type || x.distance) && (
          <div className="race-chips big">
            {x.type && (
              <i>
                <Mountain /> {x.type}
              </i>
            )}
            {x.distance && <i className="alt">{x.distance}</i>}
          </div>
        )}
        {x.cancelled && <p className="notice warn">Allenamento annullato.</p>}
        {!x.cancelled && <Weather place={x.meetPlace ?? x.place} date={x.date} time={x.meetTime ?? x.time} />}
        {!x.cancelled && (
          <ShareRow
            ev={{
              title: x.title,
              date: x.date,
              time: x.time,
              end: x.end,
              place: x.place,
              details: [x.meetPlace && `Ritrovo: ${x.meetTime ? `${x.meetTime}, ` : ''}${x.meetPlace}`, x.distance, x.program].filter(Boolean).join(' · '),
              page: 'allenamenti',
            }}
          />
        )}
        {x.program && (
          <>
            <h3>Programma</h3>
            <p className="notes">{x.program}</p>
          </>
        )}
        <Attachments files={x.files} onChange={isCoach ? (files) => persist({ files: files.length ? files : undefined }) : undefined} />
        {!x.cancelled && (
          <div className="join">
            <MyToggle s={x} />
          </div>
        )}
        <h3>Ci sono ({yes.length})</h3>
        <div className="people">
          {yes.length === 0 && <span className="muted">Ancora nessuno.</span>}
          {yes.map((a) => (
            <span key={a.id} className="person">
              <Avatar id={a.id} name={name(a.id)} size={26} /> {name(a.id)}
            </span>
          ))}
        </div>
        {no.length > 0 && (
          <p className="muted small">
            Non ci sono: {no.map((a) => name(a.id)).join(', ')}
          </p>
        )}
        {isCoach && (
          <div className="board-actions">
            <button
              className="btn ghost"
              onClick={() => {
                const v = prompt('Programma della seduta', x.program ?? '')
                if (v != null) persist({ program: v.trim() || undefined })
              }}
            >
              <Pencil /> Programma
            </button>
            {x.kind === 'weekend' && (
              <button className="btn ghost" onClick={() => onEdit(x)}>
                <Pencil /> Modifica
              </button>
            )}
            <button className="btn ghost" onClick={() => persist({ cancelled: !x.cancelled })}>
              <Ban /> {x.cancelled ? 'Ripristina' : 'Annulla'}
            </button>
            {x.kind === 'weekend' && (
              <button
                className="btn ghost danger"
                onClick={() => {
                  if (confirm('Eliminare questa uscita?')) {
                    deleteDoc('sessions', x.id)
                    onClose()
                  }
                }}
              >
                <Trash2 /> Elimina
              </button>
            )}
          </div>
        )}
        {x.kind === 'weekend' && !x.cancelled && <Rides path={`sessions/${x.id}/rides`} />}
        <h3>Commenti</h3>
        <Comments path={`sessions/${x.id}/comments`} />
      </div>
    </Sheet>
  )
}

function SessionForm({ s, onClose }: { s?: Session | 'new'; onClose: () => void }) {
  const editing = s && s !== 'new' ? s : undefined
  const [f, setF] = useState({ title: '', date: '', time: '08:30', place: '', meetPlace: '', meetTime: '', type: 'lungo lento', distance: '', program: '' })
  useEffect(() => {
    if (!s) return
    const x = s === 'new' ? undefined : s
    setF({
      title: x?.title ?? '',
      date: x?.date ?? '',
      time: x?.time ?? '08:30',
      place: x?.place ?? '',
      meetPlace: x?.meetPlace ?? '',
      meetTime: x?.meetTime ?? '',
      type: x?.type ?? 'lungo lento',
      distance: x?.distance ?? '',
      program: x?.program ?? '',
    })
  }, [s])
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const ok = f.date && f.place.trim()
  const save = async () => {
    if (!ok) return
    await setDoc<Session>('sessions', {
      id: editing?.id ?? newId(),
      kind: 'weekend',
      title: f.title.trim() || f.type[0].toUpperCase() + f.type.slice(1),
      date: f.date,
      time: f.time,
      place: f.place.trim(),
      meetPlace: f.meetPlace.trim() || undefined,
      meetTime: f.meetPlace.trim() && f.meetTime ? f.meetTime : undefined,
      type: f.type as Session['type'],
      files: editing?.files,
      distance: f.distance.trim() || undefined,
      program: f.program.trim() || undefined,
      createdAt: editing?.createdAt ?? Date.now(),
    })
    onClose()
  }
  return (
    <Sheet open={!!s} onClose={onClose} title={editing ? 'Modifica uscita' : 'Nuova uscita del weekend'}>
      <div className="form">
        <div className="chips-pick types">
          {TYPES.map((t) => (
            <button key={t} className={f.type === t ? 'on' : ''} onClick={() => setF({ ...f, type: t })}>
              {t}
            </button>
          ))}
        </div>
        <Field label="Titolo" hint="facoltativo: altrimenti uso il tipo">
          <input value={f.title} onChange={set('title')} placeholder="es. Lungo lento sulle mura" />
        </Field>
        <Field label="Data">
          <input type="date" value={f.date} min={today()} onChange={set('date')} />
        </Field>
        <fieldset className="meet-edit">
          <legend>
            <Car /> Partenza da Ferrara
          </legend>
          <div className="two narrow-first">
            <Field label="Ora">
              <input type="time" value={f.time} onChange={set('time')} />
            </Field>
            <Field label="Luogo">
              <input value={f.place} onChange={set('place')} placeholder="es. Parcheggio Ex MOF" />
            </Field>
          </div>
        </fieldset>
        <fieldset className="meet-edit">
          <legend>
            <Flag /> Ritrovo e partenza dell'allenamento
          </legend>
          <div className="two narrow-first">
            <Field label="Ora partenza">
              <input type="time" value={f.meetTime} onChange={set('meetTime')} />
            </Field>
            <Field label="Luogo di ritrovo">
              <input value={f.meetPlace} onChange={set('meetPlace')} placeholder="es. Rifugio Monte Grande, Teolo" />
            </Field>
          </div>
          <small className="muted">Facoltativo: se l'allenamento parte da Ferrara, lascia vuoto.</small>
        </fieldset>
        <Field label="Distanza / dislivello">
          <input value={f.distance} onChange={set('distance')} placeholder="es. 18 km · 300 m D+" />
        </Field>
        <Field label="Programma e note">
          <textarea rows={3} value={f.program} onChange={set('program')} placeholder="Ritmo, gruppi, auto condivise…" />
        </Field>
        <button className="btn big" onClick={save} disabled={!ok}>
          <Check /> {editing ? 'Salva' : 'Crea l’uscita'}
        </button>
      </div>
    </Sheet>
  )
}

const WD = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato']

/** Allenamenti che si ripetono ogni settimana (solo direttivo) */
function FixedTrainings({ open, onClose }: { open: boolean; onClose: () => void }) {
  const list = useCol<TrainingTemplate>('templates').sort((a, b) => a.weekday - b.weekday)
  const edit = (t: TrainingTemplate, k: keyof TrainingTemplate, v: string | number) => updateDoc<TrainingTemplate>('templates', t.id, { [k]: v })
  return (
    <Sheet open={open} onClose={onClose} title="Allenamenti fissi">
      <div className="form">
        <p className="muted small">Si ripetono ogni settimana. Le modifiche valgono per le prossime sedute.</p>
        {list.map((t) => (
          <div key={t.id} className="fixed-row">
            <div className="two">
              <Field label="Giorno">
                <select value={t.weekday} onChange={(e) => edit(t, 'weekday', Number(e.target.value))}>
                  {WD.map((d, i) => (
                    <option key={d} value={i}>
                      {d}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Orario">
                <span className="row">
                  <input type="time" value={t.time} onChange={(e) => edit(t, 'time', e.target.value)} />
                  <input type="time" value={t.end ?? ''} onChange={(e) => edit(t, 'end', e.target.value)} />
                </span>
              </Field>
            </div>
            <Field label="Titolo">
              <input value={t.title} onChange={(e) => edit(t, 'title', e.target.value)} />
            </Field>
            <Field label="Luogo">
              <input value={t.place} onChange={(e) => edit(t, 'place', e.target.value)} />
            </Field>
            <Field label="Obiettivo">
              <input value={t.focus} onChange={(e) => edit(t, 'focus', e.target.value)} />
            </Field>
            <button className="link danger" onClick={() => confirm('Togliere questo allenamento fisso?') && deleteDoc('templates', t.id)}>
              Togli
            </button>
          </div>
        ))}
        <button
          className="btn ghost"
          onClick={() => setDoc<TrainingTemplate>('templates', { id: newId(), weekday: 6, time: '09:00', place: 'Campo scuola, Ferrara', title: 'Allenamento', focus: '' })}
        >
          <Plus /> Aggiungi un allenamento fisso
        </button>
      </div>
    </Sheet>
  )
}
