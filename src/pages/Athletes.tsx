import { AlertTriangle, Check, Mail, Phone, Plus, Search, Trash2, UserPlus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { deleteDoc, isDemo, newId, runBatch, setDoc, updateDoc, useCol, useDocument } from '../data/store'
import type { AppUser, Member, MemberPrivate, Role } from '../data/types'
import { daysFrom, longDate, relDays } from '../lib/dates'
import { Avatar, Empty, Fab, Field, Sheet } from '../components/ui'
import { PhotoPicker } from '../components/PhotoPicker'
import { useMe } from '../lib/session'
import { emptyReg, regFrom, regToDoc, RegistrationFields, type RegData } from '../components/RegistrationFields'

export function certState(p?: MemberPrivate) {
  if (!p?.certExpiry) return { cls: 'warn', text: 'certificato mancante' }
  const n = daysFrom(p.certExpiry)
  if (n < 0) return { cls: 'bad', text: 'certificato scaduto' }
  if (n <= 30) return { cls: 'warn', text: `certificato scade ${relDays(p.certExpiry)}` }
  return { cls: 'ok', text: `certificato fino al ${longDate(p.certExpiry).replace(/^\S+ /, '')}` }
}

type Filter = 'tutti' | 'certificato' | 'quota' | 'staff'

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
      (filter === 'tutti' || (filter === 'certificato' && certIssue(m)) || (filter === 'quota' && feeIssue(m)) || (filter === 'staff' && m.role !== 'atleta')),
  )
  const count = { certificato: members.filter(certIssue).length, quota: members.filter(feeIssue).length }

  return (
    <div className="page">
      <header className="page-head">
        <h1>Atleti</h1>
        <small className="muted">{members.length} tesserati</small>
      </header>
      {!isDemo && <Requests members={members} />}
      <label className="search">
        <Search />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cerca per nome" />
      </label>
      <div className="chips-pick scroll">
        {(['tutti', 'certificato', 'quota', 'staff'] as Filter[]).map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'tutti' ? 'Tutti' : f === 'certificato' ? `Certificato da sistemare · ${count.certificato}` : f === 'quota' ? `Quota ${year} da pagare · ${count.quota}` : 'Direttivo e allenatori'}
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
                <Avatar id={m.id} name={m.name} size={38} />
                <span className="ath-main">
                  <b>
                    {m.name}
                    {m.role !== 'atleta' && <i className="role">{m.role}</i>}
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
  const { me } = useMe()
  const members = useCol<Member>('members')
  const isNew = id === 'new'
  const m = isNew ? undefined : members.find((x) => x.id === id)
  const empty = { name: '', role: 'atleta' as Role, email: '', phone: '', card: '', certExpiry: '', feeYear: '', notes: '' }
  const [f, setF] = useState(empty)
  const [reg, setReg] = useState<RegData>(emptyReg)
  const [fed, setFed] = useState('')
  const p = useDocument<MemberPrivate>('members_private', !isNew && id ? id : undefined)
  useEffect(() => {
    if (!id || (!isNew && p === undefined)) return
    setF(
      m
        ? { name: m.name, role: m.role, email: p?.email ?? '', phone: p?.phone ?? '', card: p?.card ?? '', certExpiry: p?.certExpiry ?? '', feeYear: p?.feeYear ? String(p.feeYear) : '', notes: p?.notes ?? '' }
        : empty,
    )
    setReg(regFrom(p))
    setFed(p?.federation ?? '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, p === undefined])
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const year = new Date().getFullYear()
  const save = async () => {
    if (!f.name.trim()) return
    const mid = m?.id ?? newId()
    await setDoc<Member>('members', { id: mid, name: f.name.trim(), role: f.role, uid: m?.uid, createdAt: m?.createdAt ?? Date.now() })
    // il ruolo vale anche per l'accesso all'app (lo leggono le regole di sicurezza)
    if (!isDemo && m?.uid && m.role !== f.role) await updateDoc<AppUser>('users', m.uid, { role: f.role })
    await setDoc<MemberPrivate>('members_private', {
      id: mid,
      email: f.email.trim() || undefined,
      phone: f.phone.trim() || undefined,
      card: f.card.trim() || undefined,
      certExpiry: f.certExpiry || undefined,
      feeYear: f.feeYear ? Number(f.feeYear) : undefined,
      notes: f.notes.trim() || undefined,
      federation: fed || undefined,
      ...regToDoc(reg),
    })
    onClose()
  }
  return (
    <Sheet open={!!id} onClose={onClose} title={isNew ? 'Nuovo atleta' : f.name}>
      <div className="form">
        {m && <PhotoPicker id={m.id} name={m.name} />}
        <Field label="Nome e cognome">
          <input value={f.name} onChange={set('name')} />
        </Field>
        <div className="two">
          <Field label="Ruolo">
            <select value={f.role} onChange={set('role')} disabled={m?.id === me?.id} title={m?.id === me?.id ? 'Il tuo ruolo lo cambia un altro del direttivo' : undefined}>
              <option value="atleta">Atleta</option>
              <option value="allenatore">Allenatore</option>
              <option value="direttivo">Direttivo</option>
            </select>
          </Field>
          <Field label="Tessera n°">
            <input value={f.card} onChange={set('card')} />
          </Field>
        </div>
        <Field label="Ente del tesseramento">
          <select value={fed} onChange={(e) => setFed(e.target.value)}>
            <option value="">—</option>
            {['FIDAL', 'UISP', 'CSEN', 'AICS', 'Runcard'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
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
        <RegistrationFields value={reg} onChange={setReg} name={f.name} />
        <Field label="Note (le vede solo il direttivo)">
          <textarea rows={2} value={f.notes} onChange={set('notes')} />
        </Field>
        <button className="btn big" onClick={save} disabled={!f.name.trim()}>
          <Check /> Salva
        </button>
        {m && m.id !== me?.id && (
          <button
            className="link danger"
            onClick={() => {
              if (confirm(`Togliere ${m.name} dall'anagrafica?`)) {
                deleteDoc('members', m.id)
                deleteDoc('members_private', m.id)
                if (!isDemo && m.uid) updateDoc<AppUser>('users', m.uid, { status: 'attesa', memberId: undefined, role: undefined })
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

/** Richieste di ingresso nell'app: si collegano a un atleta in anagrafica o se ne crea uno nuovo */
function Requests({ members }: { members: Member[] }) {
  const pending = useCol<AppUser>('users').filter((u) => u.status === 'attesa')
  const free = members.filter((m) => !m.uid)
  const [pick, setPick] = useState<Record<string, string>>({})
  if (!pending.length) return null
  const approve = async (u: AppUser) => {
    const choice = pick[u.id] ?? (free.find((m) => m.name.toLowerCase() === u.name.toLowerCase())?.id || 'new')
    const now = Date.now()
    if (choice === 'new') {
      const mid = newId()
      await runBatch([
        { type: 'set', path: 'members', data: { id: mid, name: u.name, role: 'atleta', uid: u.id, createdAt: now } },
        { type: 'set', path: 'members_private', data: { id: mid, email: u.email } },
        { type: 'update', path: 'users', id: u.id, data: { status: 'attivo', memberId: mid, role: 'atleta' } },
      ])
    } else {
      const m = members.find((x) => x.id === choice)!
      await runBatch([
        { type: 'update', path: 'members', id: m.id, data: { uid: u.id } },
        { type: 'update', path: 'users', id: u.id, data: { status: 'attivo', memberId: m.id, role: m.role } },
      ])
    }
  }
  return (
    <section className="requests">
      <h2>
        <UserPlus /> Chiedono di entrare ({pending.length})
      </h2>
      {pending.map((u) => {
        const same = free.find((m) => m.name.toLowerCase() === u.name.toLowerCase())
        return (
          <div key={u.id} className="request">
            <span className="req-main">
              <b>{u.name}</b>
              <small>{u.email}</small>
            </span>
            <select value={pick[u.id] ?? same?.id ?? 'new'} onChange={(e) => setPick({ ...pick, [u.id]: e.target.value })} aria-label="Collega a">
              <option value="new">Nuovo atleta</option>
              {free.map((m) => (
                <option key={m.id} value={m.id}>
                  È {m.name}
                </option>
              ))}
            </select>
            <span className="row gap">
              <button className="btn small" onClick={() => approve(u)}>
                <Check /> Approva
              </button>
              <button className="btn small ghost" onClick={() => confirm(`Rifiutare ${u.name}?`) && deleteDoc('users', u.id)} aria-label="Rifiuta">
                <X />
              </button>
            </span>
          </div>
        )
      })}
    </section>
  )
}
