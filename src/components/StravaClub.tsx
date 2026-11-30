import { ExternalLink, Pencil } from 'lucide-react'
import { useState } from 'react'
import { setDoc, useDocument } from '../data/store'
import { useMe } from '../lib/session'

/** Collegamento al club della società su Strava (lo imposta il direttivo) */
export function StravaClub() {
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
