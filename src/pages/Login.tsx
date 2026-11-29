import { ChevronRight, Hourglass, Loader2, Mail } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { isDemo, setDemoMode, useDocument } from '../data/store'
import { logout, requestAccess, sendEmailLink, setupClub, signInGoogle } from '../lib/auth'
import { setMe, useMe } from '../lib/session'
import { Avatar } from '../components/ui'

function Frame({ children, lead }: { children: ReactNode; lead?: string }) {
  return (
    <div className="login">
      <div className="login-hero">
        <span className="wordmark big">
          NATURUN<em>&amp;</em>TRAIL
        </span>
        <p>{lead ?? 'Gare, allenamenti e iscrizioni della società, in un posto solo.'}</p>
      </div>
      <div className="login-body">{children}</div>
    </div>
  )
}

/** Ingresso: dipende da chi sei (non entrato, nuovo, in attesa) */
export function Login() {
  const { state, user, account } = useMe()
  if (isDemo) return <DemoLogin />
  if (state === 'loading')
    return (
      <Frame>
        <p className="muted center">
          <Loader2 className="spin" /> Un attimo…
        </p>
      </Frame>
    )
  if (state === 'new') return <Welcome name={user?.displayName ?? ''} />
  if (state === 'pending')
    return (
      <Frame lead="Richiesta inviata.">
        <div className="wait">
          <Hourglass />
          <b>Ciao {account?.name.split(' ')[0]}, ci sei quasi</b>
          <p>Il direttivo deve approvare il tuo ingresso. Appena lo fa, questa pagina si aggiorna da sola.</p>
        </div>
        <button className="btn ghost" onClick={logout}>
          Esci
        </button>
      </Frame>
    )
  return <SignIn />
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [mode, setMode] = useState<'pick' | 'email' | 'sent'>('pick')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    setErr('')
    try {
      await f()
    } catch (e) {
      setErr(errorText((e as { code?: string }).code))
    }
    setBusy(false)
  }
  return (
    <Frame>
      {mode === 'pick' && (
        <div className="signin">
          <button className="btn big google" onClick={() => run(signInGoogle)} disabled={busy}>
            <GoogleMark /> Entra con Google
          </button>
          <button className="btn big ghost" onClick={() => setMode('email')} disabled={busy}>
            <Mail /> Entra con l'email
          </button>
          <p className="muted small">Entra con l'account che preferisci: al primo accesso ti chiederò il nome.</p>
        </div>
      )}
      {mode === 'email' && (
        <form
          className="signin"
          onSubmit={(e) => {
            e.preventDefault()
            run(async () => {
              await sendEmailLink(email.trim())
              setMode('sent')
            })
          }}
        >
          <label className="field">
            <span>La tua email</span>
            <input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="nome@esempio.it" />
          </label>
          <button className="btn big" disabled={busy || !email.includes('@')}>
            {busy ? <Loader2 className="spin" /> : <Mail />} Mandami il link
          </button>
          <button type="button" className="link" onClick={() => setMode('pick')}>
            Indietro
          </button>
        </form>
      )}
      {mode === 'sent' && (
        <div className="wait">
          <Mail />
          <b>Controlla la posta</b>
          <p>
            Ti ho mandato un link a <b>{email}</b>. Aprilo da questo telefono per entrare (guarda anche nello spam).
          </p>
          <button className="link" onClick={() => setMode('email')}>
            Non è arrivato? Riprova
          </button>
        </div>
      )}
      {err && <p className="error">{err}</p>}
      <button className="link demo-link" onClick={() => setDemoMode(true)}>
        Prova l'app con dati di esempio
      </button>
    </Frame>
  )
}

function Welcome({ name: initial }: { name: string }) {
  const club = useDocument<{ owner: string }>('meta', 'club')
  const [name, setName] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const go = async (f: () => Promise<void>) => {
    setBusy(true)
    try {
      await f()
    } catch (e) {
      setErr(errorText((e as { code?: string }).code))
      setBusy(false)
    }
  }
  if (club === undefined)
    return (
      <Frame>
        <p className="muted center">
          <Loader2 className="spin" /> Un attimo…
        </p>
      </Frame>
    )
  const first = club === null
  return (
    <Frame lead={first ? 'Benvenuto! Sei il primo: configuriamo la società.' : 'Benvenuto! Chiedi di entrare nella società.'}>
      <div className="signin">
        <label className="field">
          <span>Nome e cognome</span>
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        {first ? (
          <>
            <p className="muted small">Diventerai il primo membro del direttivo: potrai aggiungere atleti, approvare chi entra e nominare altri del direttivo.</p>
            <button className="btn big" disabled={busy || !name.trim()} onClick={() => go(() => setupClub(name.trim()))}>
              {busy && <Loader2 className="spin" />} Configura Naturun&amp;Trail
            </button>
          </>
        ) : (
          <button className="btn big" disabled={busy || !name.trim()} onClick={() => go(() => requestAccess(name.trim()))}>
            {busy && <Loader2 className="spin" />} Chiedi di entrare
          </button>
        )}
        <button className="link" onClick={logout}>
          Esci
        </button>
        {err && <p className="error">{err}</p>}
      </div>
    </Frame>
  )
}

function errorText(code?: string) {
  if (!code) return 'Qualcosa non ha funzionato. Riprova.'
  if (code.includes('network')) return 'Sei senza connessione: riprova quando torna.'
  if (code.includes('unauthorized-domain')) return 'Questo indirizzo non è ancora autorizzato su Firebase (domini autorizzati).'
  if (code.includes('operation-not-allowed')) return 'Questo modo di accesso non è ancora attivo su Firebase.'
  if (code.includes('invalid-email')) return 'L’email non sembra corretta.'
  if (code.includes('permission-denied')) return 'Operazione non permessa: le regole del database non lo consentono.'
  if (code.includes('quota') || code.includes('too-many')) return 'Troppi tentativi per oggi: riprova più tardi o entra con Google.'
  return `Qualcosa non ha funzionato (${code}). Riprova.`
}

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z" />
    </svg>
  )
}

/** Modalità prova: si sceglie chi essere */
function DemoLogin() {
  const { members } = useMe()
  const board = members.filter((m) => m.role === 'direttivo')
  const athletes = members.filter((m) => m.role === 'atleta').sort((a, b) => a.name.localeCompare(b.name))
  const pick = (id: string) => {
    location.hash = '#/'
    setMe(id)
  }
  return (
    <Frame>
      <p className="demo-tag">Modalità prova · scegli chi vuoi essere</p>
      <h2>Direttivo</h2>
      {board.map((m) => (
        <button key={m.id} className="who" onClick={() => pick(m.id)}>
          <Avatar name={m.name} size={36} />
          <span>
            <b>{m.name}</b>
            <small>Vede e modifica tutto</small>
          </span>
          <ChevronRight />
        </button>
      ))}
      <h2>Atleti</h2>
      {athletes.map((m) => (
        <button key={m.id} className="who" onClick={() => pick(m.id)}>
          <Avatar name={m.name} size={36} />
          <span>
            <b>{m.name}</b>
            <small>Partecipa, segna le presenze, propone gare</small>
          </span>
          <ChevronRight />
        </button>
      ))}
      <button className="link demo-link" onClick={() => setDemoMode(false)}>
        Torna all'app vera
      </button>
    </Frame>
  )
}
