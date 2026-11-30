import { BarChart3, ChevronRight, LogOut, RotateCcw, Smartphone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PushSettings } from '../components/PushSettings'
import { forgetPush } from '../lib/push'
import { regFrom, regToDoc, RegistrationFields, taxCodeOk, type RegData } from '../components/RegistrationFields'
import { updateDoc } from '../data/store'
import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { install, isInstalled, platform, useCanInstall } from '../lib/install'
import { isDemo, resetDemo, setDemoMode, useDocument } from '../data/store'
import { logout } from '../lib/auth'
import { ROLE_LABEL, type MemberPrivate } from '../data/types'
import { setMe, useMe } from '../lib/session'
import { PhotoPicker } from '../components/PhotoPicker'
import { certState } from './Athletes'

export function Profile() {
  const { me, account } = useMe()
  const p = useDocument<MemberPrivate>('members_private', me?.id) ?? undefined
  if (!me) return null
  const cert = certState(p)
  const year = new Date().getFullYear()
  return (
    <div className="page">
      <header className="page-head">
        <h1>Profilo</h1>
      </header>
      <div className="profile-card">
        <PhotoPicker id={me.id} name={me.name} />
        <div>
          <b>{me.name}</b>
          <small>{ROLE_LABEL[me.role]}</small>
        </div>
      </div>
      <ul className="facts">
        <li>
          <span>Certificato medico</span>
          <b className={`cert ${cert.cls}`}>{cert.text}</b>
        </li>
        <li>
          <span>Quota sociale {year}</span>
          <b>{(p?.feeYear ?? 0) >= year ? 'pagata' : 'da pagare'}</b>
        </li>
        {p?.card && (
          <li>
            <span>Tessera</span>
            <b>{p.card}</b>
          </li>
        )}
      </ul>
      <p className="muted small">Per correggere questi dati scrivi al direttivo.</p>
      <MyRegistration memberId={me.id} name={me.name} p={p} />
      <Link to="/statistiche" className="stats-link">
        <BarChart3 />
        <span>
          <b>Le mie statistiche</b>
          <small>Gare corse, km, record personali, presenze</small>
        </span>
        <ChevronRight />
      </Link>

      <h2 className="sub">App</h2>
      <div className="settings">
        <PushSettings />
        <InstallSetting />
      </div>

      {!isDemo && (
        <div className="demo-box">
          <b>Account</b>
          <p>Sei entrato come {account?.email ?? me.name}.</p>
          <button className="btn ghost" onClick={async () => {
              if (!confirm('Uscire dall’app?')) return
              await forgetPush()
              await logout()
            }}>
            <LogOut /> Esci
          </button>
        </div>
      )}
      {isDemo && (
      <div className="demo-box">
        <b>Modalità prova</b>
        <p>I dati sono di esempio e restano su questo dispositivo. Puoi entrare come un'altra persona per vedere cosa vede un atleta o il direttivo.</p>
        <div className="row gap">
          <button className="btn ghost" onClick={() => setMe(null)}>
            <LogOut /> Cambia persona
          </button>
          <button className="btn ghost" onClick={() => confirm('Rimettere i dati di esempio iniziali?') && resetDemo()}>
            <RotateCcw /> Ricomincia
          </button>
          <button className="btn ghost" onClick={() => setDemoMode(false)}>
            Torna all'app vera
          </button>
        </div>
      </div>
      )}
    </div>
  )
}

const HOW: Record<string, string> = {
  'android-chrome': 'In Chrome: menu ⋮ in alto a destra → "Installa app" (o "Aggiungi a schermata Home").',
  'android-samsung': 'In Samsung Internet: menu ≡ in basso → "Aggiungi pagina a" → "Schermata Home".',
  'android-miui': 'Il browser Xiaomi non installa le app: apri questo link in Chrome, poi menu ⋮ → "Installa app" (o "Aggiungi a schermata Home").',
  'android-app': 'Sei dentro un\'altra app (es. WhatsApp): tocca ⋮ → "Apri in Chrome", poi menu ⋮ → "Installa app".',
  'ios-safari': 'In Safari: tasto Condividi (quadrato con la freccia) → "Aggiungi alla schermata Home" → Aggiungi.',
  'ios-altro': 'Su iPhone si installa solo da Safari: copia il link, aprilo in Safari, poi Condividi → "Aggiungi alla schermata Home".',
  pc: 'In Chrome o Edge: icona di installazione nella barra degli indirizzi, oppure menu → "Installa".',
}

function InstallSetting() {
  const can = useCanInstall()
  if (isInstalled())
    return (
      <div className="setting">
        <Smartphone />
        <span>
          <b>App installata</b>
          <small>La stai usando dalla schermata Home.</small>
        </span>
      </div>
    )
  return (
    <div className="setting">
      <Smartphone />
      <span>
        <b>Installala sul telefono</b>
        <small>{HOW[platform()]}</small>
        {platform().startsWith('android-') && platform() !== 'android-samsung' && (
          <small>Su Xiaomi, Redmi e POCO, se l'icona non compare: Impostazioni → App → Gestisci app → Chrome → Altre autorizzazioni → consenti "Scorciatoie della schermata Home", poi riprova.</small>
        )}
        {can && (
          <button className="btn small" style={{ alignSelf: 'flex-start', marginTop: 6 }} onClick={() => install()}>
            <Smartphone /> Installa l'app
          </button>
        )}
        <small>Funziona anche senza installarla: basta aprire il link nel browser.</small>
      </span>
    </div>
  )
}

/** L'atleta completa da sé i dati che servono per iscriverlo alle gare */
function MyRegistration({ memberId, name, p }: { memberId: string; name: string; p?: MemberPrivate }) {
  const [open, setOpen] = useState(false)
  const [reg, setReg] = useState<RegData>(regFrom(p))
  const [phone, setPhone] = useState(p?.phone ?? '')
  const [saved, setSaved] = useState(false)
  useEffect(() => {
    setReg(regFrom(p))
    setPhone(p?.phone ?? '')
  }, [p])
  const missing = [!p?.sex && 'sesso', !p?.birthDate && 'data di nascita', !p?.taxCode && 'codice fiscale'].filter(Boolean) as string[]
  const save = async () => {
    await updateDoc<MemberPrivate>('members_private', memberId, { ...regToDoc(reg), phone: phone.trim() || undefined })
    setSaved(true)
    setOpen(false)
    setTimeout(() => setSaved(false), 3000)
  }
  if (!open)
    return (
      <button className={`reg-cta ${missing.length ? 'todo' : ''}`} onClick={() => setOpen(true)}>
        <span>
          <b>I miei dati per le iscrizioni</b>
          <small>{saved ? 'Salvati, grazie!' : missing.length ? `Mancano: ${missing.join(', ')}. Servono al direttivo per iscriverti alle gare.` : 'Completi. Tocca per controllarli.'}</small>
        </span>
        {saved ? <Check /> : <ChevronRight />}
      </button>
    )
  return (
    <div className="reg-box">
      <RegistrationFields value={reg} onChange={setReg} name={name} />
      <label className="field">
        <span>Telefono</span>
        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </label>
      <div className="row gap">
        <button className="btn" onClick={save} disabled={!taxCodeOk(reg.taxCode)}>
          <Check /> Salva
        </button>
        <button className="btn ghost" onClick={() => setOpen(false)}>
          Annulla
        </button>
      </div>
    </div>
  )
}
