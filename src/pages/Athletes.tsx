import { AlertTriangle, Check, Mail, Phone, Plus, Search, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deleteDoc, getDoc, newId, setDoc, useCol } from '../data/store'
import type { Member, MemberPrivate, Role } from '../data/types'
import { daysFrom, longDate, relDays } from '../lib/dates'
import { Avatar, Empty, Fab, Field, Sheet } from '../components/ui'

export function certState(p?: MemberPrivate) {
  if (!p?.certExpiry) return { cls: 'warn', text: 'certificato mancante' }
  const n = daysFrom(p.certExpiry)
  if (n < 0) return { cls: 'bad', text: 'certificato scaduto' }
  if (n <= 30) return { cls: 'warn', text: `certificato scade ${relDays(p.certExpiry)}` }
  return { cls: 'ok', text: `certificato fino al ${longDate(p.certExpiry).replace(/^\S+ /, '')}` }
}

type Filter = 'tutti' | 'certificato' | 'quota' | 'direttivo'

/** Anagrafica: solo il direttivo vede contatti, certificati e quote */
export function Athletes() {
  const members = useCol<Member>('members').sort((a, b) => a.name.localeCompare(b.name))
  const priv = useCol<MemberPrivate>('members_private')
  const byId = new Map(priv.map((p) => [p.id, p]))
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('tutti')
  const [open, setOpen] = useState<string | 'new'>()
  const year = new Date().getFullYear()

  const certIssue = (m: Member) => certState(byId.get(m.id)).cls !== 'ok'
  const feeIssue = (m: Member) => (byId.get(m.id)?.feeYear ?? 0) < year
  const list = members.filter(
    (m) =>
      m.name.toLowerCase().includes(q.toLowerCase()) &&
      (filter === 'tutti' || (filter === 'certificato' && certIssue(m)) || (filter === 'quota' && feeIssue(m)) || (filter === 'direttivo' && m.role === 'direttivo')),
  )
  const count = { certificato: members.filter(certIssue).length, quota: members.filter(feeIssue).length }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Atleti</h1>
        <small className="muted">{members.length} tesserati</small>
      </header>
      <label className="search">
        <Search />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca per nome" />
      </label>
      <div className="chips-pick scroll">
        {(['tutti', 'certificato', 'quota', 'direttivo'] as Filter[]).map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'tutti' ? 'Tutti' : f === 'certificato' ? `Certificato da sistemare · ${count.certificato}` : f === 'quota' ? `Quota ${year} da pagare · ${count.quota}` : 'Direttivo'}
          </button>
        ))}
      </div>
      {list.length === 0 && <Empty title="Nessuno qui" />}
      <ul className="athletes">
        {list.map((m) => {
          const p = byId.get(m.id)
          const c = certState(p)
          return (
            <li key={m.id}>
              <button onClick={() => setOpen(m.id)}>
                <Avatar name={m.name} size={38} />
                <span className="ath-main">
                  <b>
                    {m.name}
                    {m.role === 'direttivo' && <i className="role">direttivo</i>}
                  </b>
                  <small className={`cert ${c.cls}`}>
                    {c.cls !== 'ok' && <AlertTriangle />}
                    {c.text}
                  </small>
                </span>
                <span className={`fee ${feeIssue(m) ? 'due' : ''}`}>{feeIssue(m) ? `quota ${year}` : <Check />}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <Fab onClick={() => setOpen('new')}>
        <Plus /> Nuovo atleta
      </Fab>
      <AthleteSheet id={open} onClose={() => setOpen(undefined)} />
    </div>
  )
}

function AthleteSheet({ id, onClose }: { id?: string | 'new'; onClose: () => void }) {
  const members = useCol<Member>('members')
  const isNew = id === 'new'
  const m = isNew ? undefined : members.find((x) => x.id === id)
  const empty = { name: '', role: 'atleta' as Role, email: '', phone: '', card: '', certExpiry: '', feeYear: '', notes: '' }
  const [f, setF] = useState(empty)
  useEffect(() => {
    if (!id) return
    const p = !isNew && id ? getDoc<MemberPrivate>('members_private', id) : undefined
    setF(
      m
        ? { name: m.name, role: m.role, email: p?.email ?? '', phone: p?.phone ?? '', card: p?.card ?? '', certExpiry: p?.certExpiry ?? '', feeYear: p?.feeYear ? String(p.feeYear) : '', notes: p?.notes ?? '' }
        : empty,
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const year = new Date().getFullYear()
  const save = async () => {
    if (!f.name.trim()) return
    const mid = m?.id ?? newId()
    await setDoc<Member>('members', { id: mid, name: f.name.trim(), role: f.role, uid: m?.uid, createdAt: m?.createdAt ?? Date.now() })
    await setDoc<MemberPrivate>('members_private', {
      id: mid,
      email: f.email.trim() || undefined,
      phone: f.phone.trim() || undefined,
      card: f.card.trim() || undefined,
      certExpiry: f.certExpiry || undefined,
      feeYear: f.feeYear ? Number(f.feeYear) : undefined,
      notes: f.notes.trim() || undefined,
    })
    onClose()
  }
  return (
    <Sheet open={!!id} onClose={onClose} title={isNew ? 'Nuovo atleta' : f.name}>
      <div className="form">
        <Field label="Nome e cognome">
          <input value={f.name} onChange={set('name')} />
        </Field>
        <div className="two">
          <Field label="Ruolo">
            <select value={f.role} onChange={set('role')}>
              <option value="atleta">Atleta</option>
              <option value="direttivo">Direttivo</option>
            </select>
          </Field>
          <Field label="Tessera n°">
            <input value={f.card} onChange={set('card')} />
          </Field>
        </div>
        <div className="two">
          <Field label="Telefono">
            <input type="tel" value={f.phone} onChange={set('phone')} />
          </Field>
          <Field label="Email" hint="per entrare nell'app">
            <input type="email" value={f.email} onChange={set('email')} />
          </Field>
        </div>
        {(f.phone || f.email) && (
          <div className="row gap">
            {f.phone && (
              <a className="btn ghost small" href={`tel:${f.phone.replace(/\s/g, '')}`}>
                <Phone /> Chiama
              </a>
            )}
            {f.phone && (
              <a className="btn ghost small" href={`https://wa.me/${f.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">
                WhatsApp
              </a>
            )}
            {f.email && (
              <a className="btn ghost small" href={`mailto:${f.email}`}>
                <Mail /> Email
              </a>
            )}
          </div>
        )}
        <div className="two">
          <Field label="Certificato medico fino al">
            <input type="date" value={f.certExpiry} onChange={set('certExpiry')} />
          </Field>
          <Field label="Quota sociale pagata">
            <select value={f.feeYear} onChange={set('feeYear')}>
              <option value="">Non pagata</option>
              {[year + 1, year, year - 1].map((y) => (
                <option key={y} value={y}>
                  Anno {y}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label="Note (le vede solo il direttivo)">
          <textarea rows={2} value={f.notes} onChange={set('notes')} />
        </Field>
        <button className="btn big" onClick={save} disabled={!f.name.trim()}>
          <Check /> Salva
        </button>
        {m && (
          <button
            className="link danger"
            onClick={() => {
              if (confirm(`Togliere ${m.name} dall'anagrafica?`)) {
                deleteDoc('members', m.id)
                deleteDoc('members_private', m.id)
                onClose()
              }
            }}
          >
            <Trash2 /> Togli dall'anagrafica
          </button>
        )}
      </div>
    </Sheet>
  )
}
