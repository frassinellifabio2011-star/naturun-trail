import { Field } from './ui'

export interface RegData {
  surname: string
  sex: string
  birthDate: string
  birthPlace: string
  taxCode: string
  shirt: string
}
export const emptyReg: RegData = { surname: '', sex: '', birthDate: '', birthPlace: '', taxCode: '', shirt: '' }
export const regFrom = (p?: { surname?: string; sex?: string; birthDate?: string; birthPlace?: string; taxCode?: string; shirt?: string } | null): RegData => ({
  surname: p?.surname ?? '',
  sex: p?.sex ?? '',
  birthDate: p?.birthDate ?? '',
  birthPlace: p?.birthPlace ?? '',
  taxCode: p?.taxCode ?? '',
  shirt: p?.shirt ?? '',
})
export const regToDoc = (r: RegData) => ({
  surname: r.surname.trim() || undefined,
  sex: (r.sex || undefined) as 'M' | 'F' | undefined,
  birthDate: r.birthDate || undefined,
  birthPlace: r.birthPlace.trim() || undefined,
  taxCode: r.taxCode.trim().toUpperCase() || undefined,
  shirt: r.shirt || undefined,
})

/** Codice fiscale: 16 caratteri, lettere e cifre nelle posizioni giuste (controllo leggero) */
export const taxCodeOk = (s: string) => !s.trim() || /^[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]$/i.test(s.trim())

/** Dati che gli organizzatori chiedono per iscrivere un atleta */
export function RegistrationFields({ value, onChange, name }: { value: RegData; onChange: (v: RegData) => void; name: string }) {
  const set = (k: keyof RegData) => (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value })
  const words = name.trim().split(/\s+/)
  return (
    <fieldset className="reg">
      <legend>Dati per le iscrizioni alle gare</legend>
      <div className="two">
        <Field label="Sesso">
          <select value={value.sex} onChange={set('sex')}>
            <option value="">—</option>
            <option value="M">M</option>
            <option value="F">F</option>
          </select>
        </Field>
        <Field label="Data di nascita">
          <input type="date" value={value.birthDate} onChange={set('birthDate')} />
        </Field>
      </div>
      <div className="two">
        <Field label="Luogo di nascita">
          <input value={value.birthPlace} onChange={set('birthPlace')} placeholder="es. Ferrara" />
        </Field>
        <Field label="Taglia maglia">
          <select value={value.shirt} onChange={set('shirt')}>
            <option value="">—</option>
            {['XS', 'S', 'M', 'L', 'XL', 'XXL'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Codice fiscale" hint={taxCodeOk(value.taxCode) ? undefined : 'Controlla: sembra incompleto (16 caratteri)'}>
        <input value={value.taxCode} onChange={set('taxCode')} maxLength={16} style={{ textTransform: 'uppercase' }} />
      </Field>
      {words.length > 2 && (
        <Field label="Cognome" hint={`Il nome ha più parole: scrivi qui il cognome esatto (es. "${words.slice(-2).join(' ')}")`}>
          <input value={value.surname} onChange={set('surname')} />
        </Field>
      )}
    </fieldset>
  )
}

/** "Mario De Luca" (+ cognome "De Luca") → { cognome, nome } */
export function splitName(full: string, surname?: string) {
  const name = full.trim()
  if (surname && name.toLowerCase().includes(surname.toLowerCase())) {
    const first = name.replace(new RegExp(surname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), '').replace(/\s+/g, ' ').trim()
    return { last: surname.trim(), first }
  }
  const w = name.split(/\s+/)
  return w.length > 1 ? { first: w[0], last: w.slice(1).join(' ') } : { first: name, last: '' }
}
