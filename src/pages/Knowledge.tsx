import { Check, ChevronLeft, Download, ExternalLink, FileText, Link2, Loader2, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { deleteDoc, newId, setDoc, useCol, useDocument } from '../data/store'
import type { Article } from '../data/types'
import { timeAgo } from '../lib/dates'
import { fmtSize, MAX_SIZE, openFile, removeFile, uploadFile } from '../lib/files'
import { useMe, useNames } from '../lib/session'
import { Empty, Fab, Field, Sheet } from '../components/ui'

const CATS: { id: Article['category']; label: string }[] = [
  { id: 'tecnica', label: 'Tecnica' },
  { id: 'alimentazione', label: 'Alimentazione' },
  { id: 'altro', label: 'Altro' },
]
const catLabel = (c: Article['category']) => CATS.find((x) => x.id === c)?.label ?? c

/** Approfondimenti: testi, link e PDF dell'allenatore su tecnica e alimentazione */
export function Knowledge() {
  const list = useCol<Article>('articles').sort((a, b) => b.at - a.at)
  const { isCoach } = useMe()
  const navigate = useNavigate()
  const [cat, setCat] = useState<Article['category'] | 'tutti'>('tutti')
  const [open, setOpen] = useState<string>()
  const [form, setForm] = useState<Article | 'new'>()
  const shown = list.filter((a) => cat === 'tutti' || a.category === cat)
  return (
    <div className="page">
      <header className="page-head with-back">
        <button className="icon-btn" onClick={() => navigate(-1)} aria-label="Indietro">
          <ChevronLeft />
        </button>
        <h1>Approfondimenti</h1>
      </header>
      <p className="intro">Materiale degli allenatori su tecnica di corsa e alimentazione: testi, link e PDF da consultare quando vuoi.</p>
      <div className="chips-pick">
        {[{ id: 'tutti' as const, label: 'Tutti' }, ...CATS].map((c) => (
          <button key={c.id} className={cat === c.id ? 'on' : ''} onClick={() => setCat(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      {shown.length === 0 && <Empty title="Ancora niente qui">{isCoach ? 'Aggiungi il primo con il pulsante in basso.' : undefined}</Empty>}
      <div className="articles">
        {shown.map((a) => (
          <button key={a.id} className="article-card" onClick={() => setOpen(a.id)}>
            <span className="tag">{catLabel(a.category)}</span>
            <b>{a.title}</b>
            {a.text && <p>{a.text.slice(0, 140)}{a.text.length > 140 ? '…' : ''}</p>}
            <small>
              {[a.files?.length && `${a.files.length} PDF`, a.links?.length && `${a.links.length} link`, timeAgo(a.at)].filter(Boolean).join(' · ')}
            </small>
          </button>
        ))}
      </div>
      {isCoach && (
        <Fab onClick={() => setForm('new')}>
          <Plus /> Nuovo approfondimento
        </Fab>
      )}
      <ArticleSheet id={open} onClose={() => setOpen(undefined)} onEdit={(a) => setForm(a)} />
      <ArticleForm article={form} onClose={() => setForm(undefined)} />
    </div>
  )
}

function ArticleSheet({ id, onClose, onEdit }: { id?: string; onClose: () => void; onEdit: (a: Article) => void }) {
  const art = useDocument<Article>('articles', id)
  const { isCoach } = useMe()
  const name = useNames()
  const [busy, setBusy] = useState<string>()
  const last = useRef(art)
  if (art) last.current = art
  const a = art ?? last.current
  if (!a) return null
  const open = async (f: { id: string; name: string }, download = false) => {
    setBusy(f.id)
    try {
      await openFile(f.id, f.name, download)
    } finally {
      setBusy(undefined)
    }
  }
  return (
    <Sheet open={!!id} onClose={onClose} title={a.title} wide>
      <div className="race-detail">
        <p className="muted small">
          {catLabel(a.category)} · {name(a.by)}, {timeAgo(a.at)}
        </p>
        {a.text && <p className="notes article-text">{a.text}</p>}
        {!!a.files?.length && (
          <>
            <h3>
              <FileText /> Documenti
            </h3>
            <ul className="file-list">
              {a.files.map((f) => (
                <li key={f.id}>
                  <FileText />
                  <span>
                    <b>{f.name}</b>
                    <small>{fmtSize(f.size)}</small>
                  </span>
                  <button className="btn small" onClick={() => open(f)} disabled={busy === f.id}>
                    {busy === f.id ? <Loader2 className="spin" /> : 'Apri'}
                  </button>
                  <button className="icon-btn" aria-label="Scarica" onClick={() => open(f, true)}>
                    <Download />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {!!a.links?.length && (
          <>
            <h3>
              <Link2 /> Link
            </h3>
            <ul className="file-list">
              {a.links.map((l, i) => (
                <li key={i}>
                  <ExternalLink />
                  <span>
                    <b>{l.label || l.url}</b>
                    <small>{new URL(l.url).hostname.replace(/^www\./, '')}</small>
                  </span>
                  <a className="btn small ghost" href={l.url} target="_blank" rel="noreferrer">
                    Apri
                  </a>
                </li>
              ))}
            </ul>
          </>
        )}
        {isCoach && (
          <div className="board-actions">
            <button className="btn ghost" onClick={() => onEdit(a)}>
              <Pencil /> Modifica
            </button>
            <button
              className="btn ghost danger"
              onClick={async () => {
                if (!confirm(`Eliminare "${a.title}" e i suoi PDF?`)) return
                for (const f of a.files ?? []) await removeFile(f.id)
                await deleteDoc('articles', a.id)
                onClose()
              }}
            >
              <Trash2 /> Elimina
            </button>
          </div>
        )}
      </div>
    </Sheet>
  )
}

const validUrl = (u: string) => /^https?:\/\/\S+\.\S+/.test(u.trim())

function ArticleForm({ article, onClose }: { article?: Article | 'new'; onClose: () => void }) {
  const { me } = useMe()
  const editing = article && article !== 'new' ? article : undefined
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<Article['category']>('tecnica')
  const [text, setText] = useState('')
  const [links, setLinks] = useState<{ label: string; url: string }[]>([])
  const [files, setFiles] = useState<NonNullable<Article['files']>>([])
  const [removed, setRemoved] = useState<string[]>([])
  const [upload, setUpload] = useState<{ name: string; p: number }>()
  const [err, setErr] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!article) return
    setTitle(editing?.title ?? '')
    setCategory(editing?.category ?? 'tecnica')
    setText(editing?.text ?? '')
    setLinks(editing?.links ?? [])
    setFiles(editing?.files ?? [])
    setRemoved([])
    setErr('')
  }, [article, editing])

  const addFiles = async (list: FileList | null) => {
    if (!list || !me) return
    setErr('')
    for (const f of [...list]) {
      try {
        setUpload({ name: f.name, p: 0 })
        const meta = await uploadFile(f, me.id, (p) => setUpload({ name: f.name, p }))
        setFiles((x) => [...x, { id: meta.id, name: meta.name, size: meta.size }])
      } catch (e) {
        setErr((e as Error).message)
      }
    }
    setUpload(undefined)
  }
  const goodLinks = links.filter((l) => validUrl(l.url))
  const ok = title.trim() && (text.trim() || goodLinks.length || files.length)
  const save = async () => {
    if (!me || !ok) return
    for (const id of removed) await removeFile(id)
    await setDoc<Article>('articles', {
      id: editing?.id ?? newId(),
      title: title.trim(),
      category,
      text: text.trim() || undefined,
      links: goodLinks.length ? goodLinks.map((l) => ({ label: l.label.trim(), url: l.url.trim() })) : undefined,
      files: files.length ? files : undefined,
      by: editing?.by ?? me.id,
      at: editing?.at ?? Date.now(),
    })
    onClose()
  }
  return (
    <Sheet open={!!article} onClose={onClose} title={editing ? 'Modifica approfondimento' : 'Nuovo approfondimento'}>
      <div className="form">
        <div className="chips-pick">
          {CATS.map((c) => (
            <button key={c.id} className={category === c.id ? 'on' : ''} onClick={() => setCategory(c.id)}>
              {c.label}
            </button>
          ))}
        </div>
        <Field label="Titolo">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="es. Cosa mangiare prima di una mezza" />
        </Field>
        <Field label="Testo" hint="facoltativo">
          <textarea rows={7} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>

        <span className="field-label">PDF</span>
        {files.map((f) => (
          <div key={f.id} className="file-row">
            <FileText />
            <span>
              {f.name} <small className="muted">{fmtSize(f.size)}</small>
            </span>
            <button
              className="icon-btn"
              aria-label="Togli"
              onClick={() => {
                setFiles((x) => x.filter((y) => y.id !== f.id))
                // i PDF appena caricati si cancellano subito; quelli già salvati al salvataggio
                if (editing?.files?.some((y) => y.id === f.id)) setRemoved((r) => [...r, f.id])
                else removeFile(f.id)
              }}
            >
              <X />
            </button>
          </div>
        ))}
        {upload && (
          <div className="file-row">
            <Loader2 className="spin" />
            <span>
              Carico {upload.name}… {Math.round(upload.p * 100)}%
            </span>
          </div>
        )}
        <button className="btn ghost small" onClick={() => input.current?.click()} disabled={!!upload}>
          <Plus /> Aggiungi PDF (max {Math.round(MAX_SIZE / 1e6)} MB)
        </button>
        <input ref={input} type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => addFiles(e.target.files).then(() => (e.target.value = ''))} />
        {err && <p className="error">{err}</p>}

        <span className="field-label">Link (video, articoli, Google Drive…)</span>
        {links.map((l, i) => (
          <div key={i} className="link-row">
            <input value={l.label} placeholder="Titolo" onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input value={l.url} placeholder="https://…" type="url" onChange={(e) => setLinks(links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
            <button className="icon-btn" aria-label="Togli link" onClick={() => setLinks(links.filter((_, j) => j !== i))}>
              <X />
            </button>
          </div>
        ))}
        <button className="btn ghost small" onClick={() => setLinks([...links, { label: '', url: '' }])}>
          <Plus /> Aggiungi link
        </button>

        <button className="btn big" onClick={save} disabled={!ok || !!upload}>
          <Check /> {editing ? 'Salva' : 'Pubblica'}
        </button>
      </div>
    </Sheet>
  )
}
