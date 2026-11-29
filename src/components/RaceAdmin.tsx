import { Download, Wallet } from 'lucide-react'
import { useCol } from '../data/store'
import type { Entry, Member, MemberPrivate, Race } from '../data/types'
import { useNames } from '../lib/session'

const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 })
/** "25 €", "€ 12,50", "15" → 25 / 12.5 / 15 */
const feeOf = (fee?: string) => {
  const m = fee?.replace(',', '.').match(/\d+(\.\d+)?/)
  return m ? Number(m[0]) : undefined
}

/** Solo direttivo: cassa della gara e lista degli iscritti per l'organizzatore */
export function RaceAdmin({ race, entries }: { race: Race; entries: Entry[] }) {
  const members = useCol<Member>('members')
  const priv = useCol<MemberPrivate>('members_private')
  const name = useNames()
  const fee = feeOf(race.fee)
  const paid = entries.filter((e) => e.paid)
  const unpaid = entries.filter((e) => !e.paid)

  const download = () => {
    const byPriv = new Map(priv.map((p) => [p.id, p]))
    const byMember = new Map(members.map((m) => [m.id, m]))
    const rows = [
      ['Cognome e nome', 'Tessera', 'Distanza', 'Pettorale', 'Iscritto', 'Pagato', 'Email', 'Telefono'],
      ...[...entries]
        .sort((a, b) => name(a.id).localeCompare(name(b.id)))
        .map((e) => {
          const p = byPriv.get(e.id)
          const full = byMember.get(e.id)?.name ?? name(e.id)
          // "Mario Rossi" → "Rossi Mario", come vogliono di solito gli organizzatori
          const parts = full.trim().split(/\s+/)
          const surnameFirst = parts.length > 1 ? `${parts.slice(1).join(' ')} ${parts[0]}` : full
          return [surnameFirst, p?.card ?? '', e.distance ?? race.distances[0] ?? '', e.bib ?? '', e.registered ? 'sì' : 'no', e.paid ? 'sì' : 'no', p?.email ?? '', p?.phone ?? '']
        }),
    ]
    // punto e virgola + segno iniziale: Excel in italiano lo apre già in colonne, con le lettere accentate giuste
    const csv = '﻿' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    a.download = `Iscritti ${race.title} ${race.date}.csv`
    a.click()
  }

  return (
    <div className="race-admin">
      <h3>
        <Wallet /> Cassa
      </h3>
      {fee == null ? (
        <p className="muted small">Inserisci la quota nella gara (Modifica → Quota) per vedere i conti.</p>
      ) : (
        <div className="cash">
          <span>
            <small>Da incassare</small>
            <b>{euro(fee * entries.length)}</b>
          </span>
          <span>
            <small>Incassato</small>
            <b>{euro(fee * paid.length)}</b>
          </span>
          <span>
            <small>Manca</small>
            <b>{euro(fee * unpaid.length)}</b>
          </span>
        </div>
      )}
      {unpaid.length > 0 && <p className="muted small">Devono ancora pagare: {unpaid.map((e) => name(e.id)).join(', ')}.</p>}
      <button className="btn ghost small" onClick={download} disabled={!entries.length}>
        <Download /> Scarica lista iscritti (Excel)
      </button>
    </div>
  )
}
