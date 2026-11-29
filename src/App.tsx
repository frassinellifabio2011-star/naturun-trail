import { CalendarCheck, Flag, Home as HomeIcon, Megaphone, UserRound, Users } from 'lucide-react'
import { HashRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Avatar, Logo } from './components/ui'
import { useMe } from './lib/session'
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
import { useCol } from './data/store'
import type { News } from './data/types'

export default function App() {
  return (
    <HashRouter>
      <Shell />
    </HashRouter>
  )
}

function Shell() {
  const { me, isBoard, state } = useMe()
  if (state !== 'active' || !me) return <Login />
  return <Inner isBoard={isBoard} name={me.name} />
}

function Inner({ isBoard, name }: { isBoard: boolean; name: string }) {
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
          <Avatar name={name} size={34} />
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
