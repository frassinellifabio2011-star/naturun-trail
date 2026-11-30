import { CalendarPlus, Car, CloudSun, MapPin, Share2, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deleteDoc, setDoc, useCol } from '../data/store'
import type { Ride } from '../data/types'
import { daysFrom, longDate } from '../lib/dates'
import { useMe, useNames } from '../lib/session'
import { forecast, type Forecast } from '../lib/weather'
import { Avatar, Field } from './ui'

export interface EventInfo {
  title: string
  date: string
  time?: string
  end?: string
  place: string
  details?: string // distanze, programma…
  page: 'gare' | 'allenamenti'
}

const APP_URL = 'https://frassinellifabio2011-star.github.io/naturun-trail/'
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)

/** Condividi (WhatsApp), calendario e mappa */
export function ShareRow({ ev }: { ev: EventInfo }) {
  const text = [
    `*${ev.title}*`,
    `${longDate(ev.date)}${ev.time ? ` ore ${ev.time}` : ''}`,
    ev.place,
    ev.details,
    `Dettagli e adesioni: ${APP_URL}#/${ev.page}`,
  ]
    .filter(Boolean)
    .join('\n')
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ text })
        return
      } catch {
        /* annullato: proviamo WhatsApp */
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank')
  }
  const addToCalendar = () => {
    const start = `${ev.date.replace(/-/g, '')}T${(ev.time ?? '09:00').replace(':', '')}00`
    const endTime = ev.end ?? addHours(ev.time ?? '09:00', ev.page === 'gare' ? 3 : 1.5)
    const end = `${ev.date.replace(/-/g, '')}T${endTime.replace(':', '')}00`
    if (isIOS()) {
      // su iPhone un file .ics si apre direttamente nel Calendario
      const ics = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Naturun&Trail//IT',
        'BEGIN:VEVENT',
        `UID:${start}-${encodeURIComponent(ev.title)}@naturun`,
        `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
        `DTSTART;TZID=Europe/Rome:${start}`,
        `DTEND;TZID=Europe/Rome:${end}`,
        `SUMMARY:${ev.title}`,
        `LOCATION:${ev.place}`,
        `DESCRIPTION:${(ev.details ?? '').replace(/\n/g, '\\n')}`,
        'END:VEVENT',
        'END:VCALENDAR',
      ].join('\r\n')
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
      a.download = `${ev.title}.ics`
      a.click()
    } else
      window.open(
        `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(ev.title)}&dates=${start}/${end}&ctz=Europe/Rome&location=${encodeURIComponent(ev.place)}&details=${encodeURIComponent(ev.details ?? '')}`,
        '_blank',
      )
  }
  return (
    <div className="share-row">
      <button className="btn ghost small" onClick={share}>
        <Share2 /> Condividi
      </button>
      <button className="btn ghost small" onClick={addToCalendar}>
        <CalendarPlus /> Calendario
      </button>
      <a className="btn ghost small" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(ev.place)}`} target="_blank" rel="noreferrer">
        <MapPin /> Mappa
      </a>
    </div>
  )
}
function addHours(t: string, h: number) {
  const [a, b] = t.split(':').map(Number)
  const m = a * 60 + b + h * 60
  return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

/** Meteo previsto (solo per i prossimi 10 giorni) */
export function Weather({ place, date, time }: { place: string; date: string; time?: string }) {
  const [f, setF] = useState<Forecast | null | undefined>()
  const n = daysFrom(date)
  useEffect(() => {
    if (n < 0 || n > 10) return
    let alive = true
    forecast(place, date, time).then((x) => alive && setF(x))
    return () => {
      alive = false
    }
  }, [place, date, time, n])
  if (n < 0 || n > 10 || !f) return null
  return (
    <div className="weather">
      <CloudSun />
      <span>
        <b>
          {f.text}, {f.temp}°
        </b>
        <small>
          pioggia {f.rain}% · vento {f.wind} km/h · min {f.min}° max {f.max}°
        </small>
      </span>
    </div>
  )
}

/** Passaggi in auto: chi offre posti e chi li cerca */
export function Rides({ path }: { path: string }) {
  const list = useCol<Ride>(path)
  const { me } = useMe()
  const name = useNames()
  const mine = list.find((r) => r.id === me?.id)
  const [form, setForm] = useState<'offro' | 'cerco'>()
  const [seats, setSeats] = useState('3')
  const [from, setFrom] = useState('')
  const offers = list.filter((r) => r.kind === 'offro')
  const needs = list.filter((r) => r.kind === 'cerco')
  const free = offers.reduce((s, r) => s + (r.seats ?? 0), 0)
  const save = async () => {
    if (!me || !form) return
    await setDoc<Ride>(path, { id: me.id, kind: form, seats: form === 'offro' ? Math.max(1, Number(seats) || 1) : undefined, from: from.trim() || undefined, at: Date.now() })
    setForm(undefined)
  }
  return (
    <div className="rides">
      <h3>
        <Car /> Passaggi in auto
      </h3>
      {list.length === 0 && <p className="muted small">Nessuno ancora. Se vai in auto, offri un passaggio.</p>}
      {offers.length > 0 && (
        <p className="muted small">
          {offers.length} {offers.length === 1 ? 'auto' : 'auto'} · {free} posti liberi{needs.length ? ` · ${needs.length} cercano un passaggio` : ''}
        </p>
      )}
      <ul className="ride-list">
        {[...offers, ...needs].map((r) => (
          <li key={r.id}>
            <Avatar id={r.id} name={name(r.id)} size={28} />
            <span>
              <b>{name(r.id)}</b>
              <small>
                {r.kind === 'offro' ? `offre ${r.seats} ${r.seats === 1 ? 'posto' : 'posti'}` : 'cerca un passaggio'}
                {r.from ? ` · da ${r.from}` : ''}
              </small>
            </span>
            {r.id === me?.id && (
              <button className="icon-btn" aria-label="Togli" onClick={() => deleteDoc(path, r.id)}>
                <Trash2 />
              </button>
            )}
          </li>
        ))}
      </ul>
      {!mine && !form && (
        <div className="row gap">
          <button className="btn ghost small" onClick={() => setForm('offro')}>
            Offro un passaggio
          </button>
          <button className="btn ghost small" onClick={() => setForm('cerco')}>
            Cerco un passaggio
          </button>
        </div>
      )}
      {form && (
        <div className="ride-form">
          <div className="two">
            {form === 'offro' && (
              <Field label="Posti liberi">
                <input inputMode="numeric" value={seats} onChange={(e) => setSeats(e.target.value.replace(/\D/g, ''))} />
              </Field>
            )}
            <Field label="Parto da" hint="facoltativo">
              <input value={from} onChange={(e) => setFrom(e.target.value)} placeholder="es. Ferrara centro" />
            </Field>
          </div>
          <div className="row gap">
            <button className="btn small" onClick={save}>
              {form === 'offro' ? 'Offro' : 'Cerco'} il passaggio
            </button>
            <button className="btn ghost small" onClick={() => setForm(undefined)}>
              Annulla
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
