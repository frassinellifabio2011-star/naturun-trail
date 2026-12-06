import { Download, FileText, Loader2, Mountain, Plus, Route, X } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Attachment } from '../data/types'
import { fmtSize, isGpx, loadBytes, MAX_SIZE, openFile, uploadFile } from '../lib/files'
import { parseGpx, thin, type Track } from '../lib/gpx'
import { useMe } from '../lib/session'

const OK_FILE = (name: string) => /\.(pdf|gpx)$/i.test(name)
// "Sett.10.FM.pdf" dopo "Sett.9.FM.pdf"
const byName = (a: Attachment, b: Attachment) => a.name.localeCompare(b.name, 'it', { numeric: true, sensitivity: 'base' })

/**
 * File allegati (PDF e tracce GPX) di una gara, di un allenamento o di una scheda.
 * Se c'è onChange, chi può modificare aggiunge e toglie file: la modifica parte subito.
 */
export function Attachments({ files, onChange, title = true }: { files?: Attachment[]; onChange?: (f: Attachment[]) => void; title?: boolean }) {
  const list = [...(files ?? [])].sort(byName)
  if (!list.length && !onChange) return null
  return (
    <div className="attachments">
      {title && (
        <h3>
          <FileText /> Allegati
        </h3>
      )}
      {list.length > 0 && (
        <ul className="file-list">
          {list.map((f) => (
            <FileItem key={f.id} f={f} onRemove={onChange ? () => onChange(list.filter((x) => x.id !== f.id)) : undefined} />
          ))}
        </ul>
      )}
      {onChange && <AddFiles onAdd={(added) => onChange([...list, ...added])} />}
    </div>
  )
}

function FileItem({ f, onRemove }: { f: Attachment; onRemove?: () => void }) {
  const [busy, setBusy] = useState(false)
  const [track, setTrack] = useState<Track | null>()
  const gpx = isGpx(f.name)
  const open = async (download = false) => {
    setBusy(true)
    try {
      await openFile(f.id, f.name, download)
    } finally {
      setBusy(false)
    }
  }
  const showTrack = async () => {
    if (track) return setTrack(undefined)
    setBusy(true)
    try {
      setTrack(parseGpx(new TextDecoder().decode(await loadBytes(f.id))) ?? null)
    } finally {
      setBusy(false)
    }
  }
  return (
    <li className={track ? 'has-track' : ''}>
      <div className="file-line">
        {gpx ? <Route /> : <FileText />}
        <span>
          <b>{f.name}</b>
          <small>
            {gpx ? 'Traccia GPX · ' : ''}
            {fmtSize(f.size)}
          </small>
        </span>
        {gpx ? (
          <button className="btn small" onClick={showTrack} disabled={busy}>
            {busy ? <Loader2 className="spin" /> : track ? 'Chiudi' : 'Percorso'}
          </button>
        ) : (
          <button className="btn small" onClick={() => open()} disabled={busy}>
            {busy ? <Loader2 className="spin" /> : 'Apri'}
          </button>
        )}
        <button className="icon-btn" aria-label={`Scarica ${f.name}`} onClick={() => open(true)}>
          <Download />
        </button>
        {onRemove && (
          <button className="icon-btn" aria-label={`Togli ${f.name}`} onClick={() => confirm(`Togliere "${f.name}"?`) && onRemove()}>
            <X />
          </button>
        )}
      </div>
      {track === null && <p className="muted small">Non riesco a leggere questa traccia.</p>}
      {track && <TrackView t={track} />}
    </li>
  )
}

/** Percorso visto dall'alto e altimetria, con distanza e dislivello calcolati dalla traccia */
function TrackView({ t }: { t: Track }) {
  const pts = thin(t.pts, 400)
  const lats = pts.map((p) => p.lat)
  const lons = pts.map((p) => p.lon)
  const [minLat, maxLat, minLon, maxLon] = [Math.min(...lats), Math.max(...lats), Math.min(...lons), Math.max(...lons)]
  const k = Math.cos(((minLat + maxLat) / 2) * (Math.PI / 180)) // i gradi di longitudine sono più corti
  const w = (maxLon - minLon) * k || 1e-6
  const h = maxLat - minLat || 1e-6
  const W = 320
  const H = Math.max(120, Math.min(260, (W * h) / w))
  const s = Math.min((W - 16) / w, (H - 16) / h)
  const ox = (W - w * s) / 2
  const oy = (H - h * s) / 2
  const xy = (p: { lat: number; lon: number }) => `${(ox + (p.lon - minLon) * k * s).toFixed(1)},${(oy + (maxLat - p.lat) * s).toFixed(1)}`
  const path = pts.map(xy).join(' ')
  const first = xy(pts[0]).split(',')
  const last = xy(pts[pts.length - 1]).split(',')
  const withEle = pts.filter((p) => p.ele != null)
  const lo = t.min ?? 0
  const span = Math.max(20, (t.max ?? 0) - lo)
  const PW = 320
  const PH = 90
  const prof = withEle.map((p) => `${((p.d / (t.km || 1)) * PW).toFixed(1)},${(PH - 4 - ((p.ele! - lo) / span) * (PH - 12)).toFixed(1)}`)
  return (
    <div className="track">
      <div className="track-facts">
        <span>
          <b>{t.km.toFixed(1).replace('.', ',')}</b> km
        </span>
        {withEle.length > 1 && (
          <>
            <span>
              <b>{t.up}</b> m D+
            </span>
            <span>
              <b>{t.down}</b> m D−
            </span>
            <span>
              <Mountain /> {Math.round(t.min ?? 0)}–{Math.round(t.max ?? 0)} m
            </span>
          </>
        )}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="track-map" role="img" aria-label="Percorso visto dall'alto">
        <polyline points={path} className="track-line" pathLength={1} />
        <circle cx={first[0]} cy={first[1]} r="5" className="track-start" />
        <circle cx={last[0]} cy={last[1]} r="4" className="track-end" />
      </svg>
      {prof.length > 1 && (
        <svg viewBox={`0 0 ${PW} ${PH}`} className="track-profile" role="img" aria-label="Altimetria" preserveAspectRatio="none">
          <polygon points={`0,${PH} ${prof.join(' ')} ${PW},${PH}`} />
          <polyline points={prof.join(' ')} />
        </svg>
      )}
      <p className="muted small">Pallino pieno: partenza. Scarica la traccia per caricarla sull'orologio o aprirla nell'app delle mappe.</p>
    </div>
  )
}

function AddFiles({ onAdd }: { onAdd: (f: Attachment[]) => void }) {
  const { me } = useMe()
  const input = useRef<HTMLInputElement>(null)
  const [upload, setUpload] = useState<{ name: string; p: number }>()
  const [err, setErr] = useState('')
  const add = async (list: FileList | null) => {
    if (!list || !me) return
    setErr('')
    const done: Attachment[] = []
    for (const f of [...list]) {
      if (!OK_FILE(f.name)) {
        setErr(`"${f.name}": si possono allegare solo PDF e tracce GPX`)
        continue
      }
      try {
        setUpload({ name: f.name, p: 0 })
        const meta = await uploadFile(f, me.id, (p) => setUpload({ name: f.name, p }))
        done.push({ id: meta.id, name: meta.name, size: meta.size })
      } catch (e) {
        setErr((e as Error).message)
      }
    }
    setUpload(undefined)
    if (done.length) onAdd(done)
  }
  return (
    <>
      {upload && (
        <div className="file-row">
          <Loader2 className="spin" />
          <span>
            Carico {upload.name}… {Math.round(upload.p * 100)}%
          </span>
        </div>
      )}
      <button type="button" className="btn ghost small" onClick={() => input.current?.click()} disabled={!!upload}>
        <Plus /> Allega PDF o traccia GPX
      </button>
      <small className="muted attach-hint">Massimo {Math.round(MAX_SIZE / 1e6)} MB per file. Puoi sceglierne più di uno.</small>
      {/* niente filtro sul tipo: su iPhone i .gpx risulterebbero non selezionabili */}
      <input ref={input} type="file" multiple hidden onChange={(e) => add(e.target.files).then(() => (e.target.value = ''))} />
      {err && <p className="error">{err}</p>}
    </>
  )
}
