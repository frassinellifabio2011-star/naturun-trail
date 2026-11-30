import { Bell, BellOff, Loader2, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { DEFAULT_PREFS, disablePush, enablePush, setPushPrefs, usePushLocal, usePushSupport, type PushPrefs } from '../lib/push'
import { useMe } from '../lib/session'

const LABELS: Record<keyof PushPrefs, [string, string]> = {
  gare: ['Gare', 'Nuove gare proposte e iscrizioni aperte'],
  scadenze: ['Scadenze', 'Iscrizioni in chiusura, certificato medico'],
  allenamenti: ['Allenamenti', 'Promemoria alle 18 del giorno prima e allenamenti assegnati a te dall’allenatore'],
  avvisi: ['Avvisi', 'Comunicazioni e sondaggi del direttivo, sfida del mese'],
}

function useEnable() {
  const { user, me } = useMe()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const on = async () => {
    if (!user || !me) return
    setBusy(true)
    setErr('')
    try {
      await enablePush(user.uid, me.id)
    } catch (e) {
      const m = (e as Error).message
      setErr(
        m === 'denied'
          ? 'Le notifiche sono bloccate per questa app: riattivale dalle impostazioni del telefono (Notifiche → browser o app).'
          : m === 'dismissed'
            ? 'Non hai dato il permesso: riprova quando vuoi.'
            : 'Non sono riuscito ad attivarle. Riprova tra poco.',
      )
    }
    setBusy(false)
  }
  return { on, busy, err }
}

/** Sezione del Profilo */
export function PushSettings() {
  const support = usePushSupport()
  const local = usePushLocal()
  const { on, busy, err } = useEnable()
  const prefs = local?.prefs ?? DEFAULT_PREFS

  return (
    <div className="setting push">
      {local ? <Bell /> : <BellOff />}
      <span>
        <b>Notifiche su questo telefono</b>
        {support === 'demo' && <small>In modalità prova le notifiche non arrivano.</small>}
        {support === 'ios-install' && (
          <small>Su iPhone arrivano solo con l'app installata: Condividi → "Aggiungi alla schermata Home", poi aprila da lì e torna qui.</small>
        )}
        {support === 'unsupported' && <small>Questo browser non riceve notifiche. Su Android usa Chrome; su iPhone installa l'app sulla schermata Home.</small>}
        {support === 'denied' && <small>Le notifiche sono bloccate: riattivale dalle impostazioni del telefono per questa app o per il browser.</small>}
        {support === 'ok' && !local && (
          <>
            <small>Nuove gare, scadenze delle iscrizioni e del certificato, promemoria degli allenamenti.</small>
            <button className="btn small" onClick={on} disabled={busy}>
              {busy ? <Loader2 className="spin" /> : <Bell />} Attiva le notifiche
            </button>
          </>
        )}
        {local && (
          <>
            <small>Attive. Scegli cosa ricevere:</small>
            <span className="toggles">
              {(Object.keys(LABELS) as (keyof PushPrefs)[]).map((k) => (
                <label key={k} className="toggle">
                  <input type="checkbox" checked={prefs[k] !== false} onChange={() => setPushPrefs({ ...prefs, [k]: prefs[k] === false })} />
                  <span>
                    <b>{LABELS[k][0]}</b>
                    <small>{LABELS[k][1]}</small>
                  </span>
                </label>
              ))}
            </span>
            <button className="link" onClick={() => disablePush()}>
              Disattiva su questo telefono
            </button>
          </>
        )}
        {err && <small className="error">{err}</small>}
      </span>
    </div>
  )
}

const DISMISS = 'naturun-push-dismissed'

/** Invito nella pagina Oggi, finché non le attivi (o lo chiudi) */
export function PushInvite() {
  const support = usePushSupport()
  const local = usePushLocal()
  const { on, busy } = useEnable()
  const [hidden, setHidden] = useState(() => localStorage.getItem(DISMISS) === '1')
  if (local || hidden || (support !== 'ok' && support !== 'ios-install')) return null
  return (
    <div className="alert invite">
      <Bell />
      <span>
        <b>Ricevi gli avvisi</b>
        <small>
          {support === 'ios-install' ? (
            <>
              Su iPhone: installa l'app sulla schermata Home, poi attivale dal <Link to="/profilo">Profilo</Link>.
            </>
          ) : (
            'Nuove gare, scadenze e promemoria degli allenamenti.'
          )}
        </small>
        {support === 'ok' && (
          <button className="btn small" onClick={on} disabled={busy}>
            {busy ? <Loader2 className="spin" /> : <Bell />} Attiva
          </button>
        )}
      </span>
      <button
        className="icon-btn"
        aria-label="Chiudi"
        onClick={() => {
          localStorage.setItem(DISMISS, '1')
          setHidden(true)
        }}
      >
        <X />
      </button>
    </div>
  )
}
