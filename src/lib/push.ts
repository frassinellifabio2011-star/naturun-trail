// Notifiche sul telefono (Firebase Cloud Messaging).
// Ogni telefono iscritto ha un "token" salvato in tokens/{token} con le sue preferenze;
// i messaggi li manda il controllo automatico su GitHub (scripts/notify.mjs).
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { app } from '../firebase'
import { deleteDoc, isDemo, setDoc, updateDoc } from '../data/store'

// chiave pubblica "push web" del progetto (Impostazioni progetto → Cloud Messaging)
const VAPID = 'BOl07qH30SEqkFUktjd3hFWUIrLezpQzoqnFBKILtTT4fg2gQquUSygPS_Id98gkgopzq6CJS2AV2g_mvH0ZjTY'
const KEY = 'naturun-push'

export interface PushPrefs {
  gare: boolean // nuove gare, iscrizioni aperte
  scadenze: boolean // chiusura iscrizioni, certificato
  allenamenti: boolean // promemoria il giorno prima
  avvisi?: boolean // avvisi e sondaggi del direttivo
}
export const DEFAULT_PREFS: PushPrefs = { gare: true, scadenze: true, allenamenti: true, avvisi: true }

export interface PushToken {
  id: string // il token
  uid: string
  memberId: string
  prefs: PushPrefs
  device: string
  at: number
}

type Local = { token: string; prefs: PushPrefs } | null
const listeners = new Set<() => void>()
let local: Local = read()
function read(): Local {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? 'null')
  } catch {
    return null
  }
}
function write(v: Local) {
  local = v
  if (v) localStorage.setItem(KEY, JSON.stringify(v))
  else localStorage.removeItem(KEY)
  listeners.forEach((l) => l())
}
export const usePushLocal = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => local,
  )

export type PushSupport = 'checking' | 'ok' | 'ios-install' | 'unsupported' | 'denied' | 'demo'
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent)
const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

/** Si possono attivare le notifiche su questo telefono? */
export function usePushSupport(): PushSupport {
  const [s, setS] = useState<PushSupport>('checking')
  useEffect(() => {
    if (isDemo) return setS('demo')
    // su iPhone le notifiche funzionano solo con l'app aggiunta alla schermata Home
    if (isIOS() && !standalone()) return setS('ios-install')
    isSupported()
      .then((ok) => setS(!ok || !('Notification' in window) ? 'unsupported' : Notification.permission === 'denied' ? 'denied' : 'ok'))
      .catch(() => setS('unsupported'))
  }, [])
  return s
}

async function registration() {
  // un service worker apposta, separato da quello che rende l'app installabile
  return navigator.serviceWorker.register('./firebase-messaging-sw.js', { scope: './fcm/' })
}

export async function enablePush(uid: string, memberId: string) {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error(perm === 'denied' ? 'denied' : 'dismissed')
  const reg = await registration()
  const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg })
  const prefs = local?.prefs ?? DEFAULT_PREFS
  await setDoc<PushToken>('tokens', { id: token, uid, memberId, prefs, device: navigator.userAgent.slice(0, 120), at: Date.now() })
  // se il token è cambiato, togliamo il vecchio
  if (local?.token && local.token !== token) deleteDoc('tokens', local.token).catch(() => {})
  write({ token, prefs })
}

/**
 * All'apertura dell'app: se su questo telefono le notifiche erano attive, lo ri-registra.
 * Serve quando Google cambia il token o quando il server lo ha tolto perché non valido:
 * altrimenti il telefono crederebbe di essere iscritto senza ricevere più niente.
 */
export async function refreshPush(uid: string, memberId: string) {
  if (isDemo || !local || !('Notification' in window)) return
  // permesso tolto dalle impostazioni del telefono: l'app deve mostrare "attiva" di nuovo
  if (Notification.permission !== 'granted') {
    const t = local.token
    write(null)
    await deleteDoc('tokens', t).catch(() => {})
    return
  }
  try {
    if (!(await isSupported())) return
    const reg = await registration()
    const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg })
    const prefs = local.prefs
    await setDoc<PushToken>('tokens', { id: token, uid, memberId, prefs, device: navigator.userAgent.slice(0, 120), at: Date.now() })
    if (local.token !== token) deleteDoc('tokens', local.token).catch(() => {})
    write({ token, prefs })
  } catch (e) {
    console.warn('Notifiche: ri-registrazione non riuscita', e)
  }
}

export async function setPushPrefs(prefs: PushPrefs) {
  if (!local) return
  write({ ...local, prefs })
  await updateDoc<PushToken>('tokens', local.token, { prefs, at: Date.now() })
}

export async function disablePush() {
  if (!local) return
  const t = local.token
  write(null)
  await deleteDoc('tokens', t).catch(() => {})
  await deleteToken(getMessaging(app)).catch(() => {})
}

/** All'uscita dall'account il telefono smette di ricevere */
export const forgetPush = () => disablePush()
