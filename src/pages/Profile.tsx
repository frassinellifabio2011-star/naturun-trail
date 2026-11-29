import { BarChart3, ChevronRight, LogOut, RotateCcw, Smartphone } from 'lucide-react'
import { Link } from 'react-router-dom'
import { PushSettings } from '../components/PushSettings'
import { forgetPush } from '../lib/push'
import { isDemo, resetDemo, setDemoMode, useDocument } from '../data/store'
import { logout } from '../lib/auth'
import type { MemberPrivate } from '../data/types'
import { setMe, useMe } from '../lib/session'
import { Avatar } from '../components/ui'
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
        <Avatar name={me.name} size={64} />
        <div>
          <b>{me.name}</b>
          <small>{me.role === 'direttivo' ? 'Direttivo' : 'Atleta'}</small>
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
        <div className="setting">
          <Smartphone />
          <span>
            <b>Installala sul telefono</b>
            <small>Android: menu ⋮ → "Installa app". iPhone: Condividi → "Aggiungi alla schermata Home".</small>
          </span>
        </div>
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
