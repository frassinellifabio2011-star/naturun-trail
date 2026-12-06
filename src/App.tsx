import { CalendarCheck, Flag, Home as HomeIcon, Megaphone, UserRound, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import { HashRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Avatar, Logo } from './components/ui'
import { useMe } from './lib/session'
import { refreshPush } from './lib/push'
import { Athletes } from './pages/Athletes'
import { Board } from './pages/Board'
import { Home } from './pages/Home'
import { Login } from './pages/Login'
import { Profile } from './pages/Profile'
import { Races } from './pages/Races'
import { Trainings } from './pages/Trainings'
import { Stats } from './pages/Stats'
import { Club, newsSeenAt } from './pages/Club'
import { Plans } from './pages/Plans'
import { Knowledge } from './pages/Knowledge'
import { useCol } from './data/store'
import type { News } from './data/types'

export default function App() {
  return (
    <HashRouter>
      <Shell />
      <ErrorToast />
      <Splash />
    </HashRouter>
  )
}

/**
 * Schermata d'inizio: lo stemma (lo stesso della schermata di avvio dell'app Android, così
 * si passa dall'una all'altra senza stacchi) e il logo, per qualche secondo; intanto sotto
 * l'app si carica.
 */
const SPLASH_MS = 2800
function Splash() {
  const [phase, setPhase] = useState<'on' | 'out' | 'off'>('on')
  useEffect(() => {
    const a = setTimeout(() => setPhase('out'), SPLASH_MS)
    const b = setTimeout(() => setPhase('off'), SPLASH_MS + 500)
    return () => {
      clearTimeout(a)
      clearTimeout(b)
    }
  }, [])
  if (phase === 'off') return null
  return (
    <div className={`splash ${phase === 'out' ? 'out' : ''}`} onClick={() => setPhase('out')} aria-hidden="true">
      <img src="icon-512.png" alt="" className="splash-badge" />
      <img src="logo-black.png" alt="" className="splash-logo" />
      <i className="splash-bar" />
    </div>
  )
}

function Shell() {
  const { me, isBoard, state, user } = useMe()
  // notifiche: a ogni apertura il telefono si ri-registra (se le aveva attivate)
  useEffect(() => {
    if (state === 'active' && me && user) refreshPush(user.uid, me.id)
  }, [state, me?.id, user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps
  if (state !== 'active' || !me) return <Login />
  return <Inner isBoard={isBoard} name={me.name} id={me.id} />
}

function Inner({ isBoard, name, id }: { isBoard: boolean; name: string; id: string }) {
  const loc = useLocation()
  const news = useCol<News>('news')
  // pallino sul Club se c'è un avviso nuovo
  const unread = loc.pathname !== '/club' && news.some((n) => n.at > newsSeenAt())
  const nav = [
    { to: '/', label: 'Oggi', icon: HomeIcon },
    { to: '/gare', label: 'Gare', icon: Flag },
    { to: '/allenamenti', label: 'Allenamenti', icon: CalendarCheck },
    { to: '/club', label: 'Club', icon: Megaphone, dot: unread },
    ...(isBoard ? [{ to: '/atleti', label: 'Atleti', icon: Users }] : [{ to: '/profilo', label: 'Profilo', icon: UserRound }]),
  ]
  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Naturun&Trail, pagina Oggi">
          <Logo />
        </Link>
        <Link to="/profilo" className="me" aria-label="Il tuo profilo">
          <Avatar id={id} name={name} size={34} />
        </Link>
      </header>
      <main key={loc.pathname} className="route">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/gare" element={<Races />} />
          <Route path="/allenamenti" element={<Trainings />} />
          <Route path="/profilo" element={<Profile />} />
          <Route path="/statistiche" element={<Stats />} />
          <Route path="/club" element={<Club />} />
          <Route path="/programmi" element={<Plans />} />
          <Route path="/approfondimenti" element={<Knowledge />} />
          {isBoard && <Route path="/bacheca" element={<Board />} />}
          {isBoard && <Route path="/atleti" element={<Athletes />} />}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="tabbar">
        {nav.map(({ to, label, icon: Icon, dot }) => (
          <NavLink key={to} to={to} end={to === '/'}>
            <Icon />
            {dot && <i className="dot" aria-label="novità" />}
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}

/** Avviso in basso quando un salvataggio non va a buon fine */
function ErrorToast() {
  const [msg, setMsg] = useState<string>()
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const on = (e: Event) => {
      setMsg((e as CustomEvent<string>).detail)
      clearTimeout(t)
      t = setTimeout(() => setMsg(undefined), 6000)
    }
    window.addEventListener('naturun-error', on)
    // errori non gestiti (es. un salvataggio rifiutato dentro un pulsante): non mostriamo altro
    const quiet = (e: PromiseRejectionEvent) => (e.reason as { code?: string })?.code && e.preventDefault()
    window.addEventListener('unhandledrejection', quiet)
    return () => {
      window.removeEventListener('naturun-error', on)
      window.removeEventListener('unhandledrejection', quiet)
    }
  }, [])
  if (!msg) return null
  return (
    <div className="toast" role="alert" onClick={() => setMsg(undefined)}>
      {msg}
    </div>
  )
}
