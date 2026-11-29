import { ChevronRight } from 'lucide-react'
import { setMe, useMe } from '../lib/session'
import { Avatar } from '../components/ui'

/** Ingresso. In modalità prova si sceglie chi essere; con Firebase sarà "Entra con Google". */
export function Login() {
  const { members } = useMe()
  const board = members.filter((m) => m.role === 'direttivo')
  const athletes = members.filter((m) => m.role === 'atleta').sort((a, b) => a.name.localeCompare(b.name))
  return (
    <div className="login">
      <div className="login-hero">
        <span className="wordmark big">
          NATURUN<em>&amp;</em>TRAIL
        </span>
        <p>Gare, allenamenti e iscrizioni della società, in un posto solo.</p>
      </div>
      <div className="login-body">
        <p className="demo-tag">Modalità prova · scegli chi vuoi essere</p>
        <h2>Direttivo</h2>
        {board.map((m) => (
          <button key={m.id} className="who" onClick={() => {
              location.hash = '#/'
              setMe(m.id)
            }}>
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
          <button key={m.id} className="who" onClick={() => {
              location.hash = '#/'
              setMe(m.id)
            }}>
            <Avatar name={m.name} size={36} />
            <span>
              <b>{m.name}</b>
              <small>Partecipa, segna le presenze, propone gare</small>
            </span>
            <ChevronRight />
          </button>
        ))}
      </div>
    </div>
  )
}
