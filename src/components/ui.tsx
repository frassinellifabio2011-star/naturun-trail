import { Send, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { newId, setDoc, useCol, deleteDoc } from '../data/store'
import type { Comment, Photo } from '../data/types'
import { timeAgo } from '../lib/dates'
import { useMe, useNames } from '../lib/session'

/** Pannello che sale dal basso. Si chiude col tasto Indietro di Android, con Esc o toccando fuori. */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; wide?: boolean }) {
  const [shown, setShown] = useState(open)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!open) {
      const t = setTimeout(() => setShown(false), 260)
      return () => clearTimeout(t)
    }
    setShown(true)
    history.pushState({ sheet: true }, '')
    const onPop = () => closeRef.current()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && history.back()
    window.addEventListener('popstate', onPop)
    window.addEventListener('keydown', onKey)
    document.body.classList.add('locked')
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('locked')
      if (history.state?.sheet) history.back()
    }
  }, [open])
  if (!shown) return null
  return createPortal(
    <div className={`sheet-wrap ${open ? 'in' : 'out'}`} onClick={() => history.back()}>
      <div className={`sheet ${wide ? 'wide' : ''}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="sheet-head">
          <span className="grab" />
          {title && <h2>{title}</h2>}
          <button className="icon-btn" onClick={() => history.back()} aria-label="Chiudi">
            <X />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

/** Logo della società: nero sul chiaro, bianco sul tema scuro (o sempre bianco con light) */
export function Logo({ light, className }: { light?: boolean; className?: string }) {
  return light ? (
    <img src="logo-white.png" alt="Naturun&Trail – run to fun" className={`logo ${className ?? ''}`} />
  ) : (
    <picture className={`logo ${className ?? ''}`}>
      <source srcSet="logo-white.png" media="(prefers-color-scheme: dark)" />
      <img src="logo-black.png" alt="Naturun&Trail – run to fun" />
    </picture>
  )
}

/** Foto profilo di tutti (avatars/{memberId}): un solo ascolto condiviso */
export function usePhotos() {
  const list = useCol<Photo>('avatars')
  return (id?: string) => (id ? list.find((p) => p.id === id)?.photo : undefined)
}

/** Faccina: la foto se c'è, altrimenti le iniziali */
export function Avatar({ name, size = 32, id }: { name: string; size?: number; id?: string }) {
  const photo = usePhotos()(id)
  if (photo) return <img className="avatar photo" src={photo} alt="" width={size} height={size} style={{ width: size, height: size }} aria-hidden />
  const ini = name
    .split(/\s+/)
    .filter((w) => /^[A-Za-zÀ-ÿ]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('')
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }} aria-hidden>
      {ini || '·'}
    </span>
  )
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <b>{title}</b>
      {children && <p>{children}</p>}
    </div>
  )
}

/** Commenti sotto una gara o un allenamento */
export function Comments({ path }: { path: string }) {
  const list = useCol<Comment>(path).sort((a, b) => a.at - b.at)
  const { me, isBoard } = useMe()
  const name = useNames()
  const [text, setText] = useState('')
  const send = async () => {
    if (!text.trim() || !me) return
    await setDoc<Comment>(path, { id: newId(), by: me.id, text: text.trim(), at: Date.now() })
    setText('')
  }
  return (
    <div className="comments">
      {list.map((c) => (
        <div key={c.id} className={`comment ${c.by === me?.id ? 'mine' : ''}`}>
          <Avatar id={c.by} name={name(c.by)} size={28} />
          <div>
            <span className="comment-meta">
              <b>{name(c.by)}</b> · {timeAgo(c.at)}
              {(c.by === me?.id || isBoard) && (
                <button className="link" onClick={() => confirm('Eliminare il commento?') && deleteDoc(path, c.id)}>
                  elimina
                </button>
              )}
            </span>
            <p>{c.text}</p>
          </div>
        </div>
      ))}
      <div className="comment-box">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} placeholder="Scrivi un commento…" />
        <button className="icon-btn solid" onClick={send} disabled={!text.trim()} aria-label="Invia">
          <Send />
        </button>
      </div>
    </div>
  )
}

export function Fab({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button className="fab" onClick={onClick}>
      {children}
    </button>
  )
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}
