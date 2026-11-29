import { AlertTriangle, Download, Loader2, Wallet } from 'lucide-react'
import { useState } from 'react'
import { useCol, useDocument } from '../data/store'
import type { Entry, Member, MemberPrivate, Race } from '../data/types'
import { useNames } from '../lib/session'
import { splitName } from './RegistrationFields'

const euro = (n: number) => n.toLocaleString('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 })
/** "25 €", "€ 12,50", "15" → 25 / 12.5 / 15 */
const feeOf = (fee?: string) => {
  const m = fee?.replace(',', '.').match(/\d+(\.\d+)?/)
  return m ? Number(m[0]) : undefined
}
const itDate = (iso?: string) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : '')
export const TEAM_DEFAULT = 'Polisportiva Otello Putinati'

/** Solo direttivo: cassa della gara e lista degli iscritti per l'organizzatore */
export function RaceAdmin({ race, entries }: { race: Race; entries: Entry[] }) {
  const members = useCol<Member>('members')
  const priv = useCol<MemberPrivate>('members_private')
  const club = useDocument<{ teamName?: string }>('meta', 'club')
  const name = useNames()
  const [busy, setBusy] = useState(false)
  const fee = feeOf(race.fee)
  const paid = entries.filter((e) => e.paid)
  const unpaid = entries.filter((e) => !e.paid)
  const byPriv = new Map(priv.map((p) => [p.id, p]))
  const byMember = new Map(members.map((m) => [m.id, m]))

  // a chi mancano dati per l'iscrizione, o ha il certificato scaduto il giorno della gara
  const problems = entries
    .map((e) => {
      const p = byPriv.get(e.id)
      const miss = [!p?.sex && 'sesso', !p?.birthDate && 'data di nascita', !p?.taxCode && 'codice fiscale', !p?.card && 'tessera'].filter(Boolean)
      const cert = !p?.certExpiry ? 'certificato mancante' : p.certExpiry < race.date ? 'certificato scaduto alla data della gara' : ''
      return { id: e.id, miss: [...miss, cert].filter(Boolean) as string[] }
    })
    .filter((x) => x.miss.length)

  const download = async () => {
    setBusy(true)
    try {
      const { default: writeXlsxFile } = await import('write-excel-file/browser')
      const team = club?.teamName ?? TEAM_DEFAULT
      const H = (v: string) => ({ value: v, fontWeight: 'bold' as const, backgroundColor: '#E8E8E6' })
      const t = (v?: string) => (v ? { value: v, type: String } : null)
      const header = ['Cognome', 'Nome', 'Sesso', 'Data di nascita', 'Luogo di nascita', 'Codice fiscale', 'Ente', 'Tessera', 'Certificato fino al', 'Società', 'Distanza', 'Pettorale', 'Taglia', 'Email', 'Telefono', 'Iscritto', 'Pagato'].map(H)
      const rows = [...entries]
        .map((e) => {
          const p = byPriv.get(e.id)
          const n = splitName(byMember.get(e.id)?.name ?? name(e.id), p?.surname)
          return { e, p, n }
        })
        .sort((a, b) => a.n.last.localeCompare(b.n.last) || a.n.first.localeCompare(b.n.first))
        .map(({ e, p, n }) => [
          t(n.last),
          t(n.first),
          t(p?.sex),
          t(itDate(p?.birthDate)),
          t(p?.birthPlace),
          t(p?.taxCode),
          t(p?.federation),
          t(p?.card),
          t(itDate(p?.certExpiry)),
          t(team),
          t(e.distance ?? race.distances[0]),
          t(e.bib),
          t(p?.shirt),
          t(p?.email),
          t(p?.phone),
          t(e.registered ? 'sì' : 'no'),
          t(e.paid ? 'sì' : 'no'),
        ])
      const blob = await writeXlsxFile(
        [
          {
            sheet: 'Iscritti',
            data: [header, ...rows] as never,
            stickyRowsCount: 1,
            columns: [16, 14, 7, 13, 16, 19, 9, 13, 14, 26, 10, 10, 8, 26, 16, 9, 9].map((width) => ({ width })),
          },
        ],
        {},
      ).toBlob()
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `Iscritti ${race.title} ${race.date}.xlsx`
      a.click()
    } finally {
      setBusy(false)
    }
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

      <h3>
        <Download /> Lista per l'iscrizione
      </h3>
      {problems.length > 0 && (
        <div className="missing">
          <AlertTriangle />
          <span>
            <b>Da completare prima di mandarla</b>
            {problems.map((x) => (
              <small key={x.id}>
                {name(x.id)}: {x.miss.join(', ')}
              </small>
            ))}
            <small className="muted">Gli atleti possono completare i propri dati da Profilo → "I miei dati per le iscrizioni".</small>
          </span>
        </div>
      )}
      <button className="btn ghost small" onClick={download} disabled={!entries.length || busy}>
        {busy ? <Loader2 className="spin" /> : <Download />} Scarica lista iscritti (Excel)
      </button>
    </div>
  )
}
