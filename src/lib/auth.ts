// Accesso con Google o con un link via email, prima configurazione della società e
// richieste di ingresso.
import {
  GoogleAuthProvider,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth'
import { auth } from '../firebase'
import { newId, runBatch, setDoc } from '../data/store'
import type { AppUser } from '../data/types'

const EMAIL_KEY = 'naturun-email'

export async function signInGoogle() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  try {
    await signInWithPopup(auth, provider)
  } catch (e) {
    const code = (e as { code?: string }).code ?? ''
    // alcuni telefoni (app installata su iPhone) non aprono la finestrella: si va alla pagina di Google
    if (/popup-blocked|operation-not-supported|web-storage-unsupported/.test(code)) await signInWithRedirect(auth, provider)
    else if (!/popup-closed|cancelled-popup/.test(code)) throw e
  }
}

export async function sendEmailLink(email: string) {
  await sendSignInLinkToEmail(auth, email, { url: location.origin + location.pathname, handleCodeInApp: true })
  localStorage.setItem(EMAIL_KEY, email)
}

/** Aperto il link ricevuto per email: completa l'accesso */
export async function completeEmailLink() {
  if (!isSignInWithEmailLink(auth, location.href)) return
  let email = localStorage.getItem(EMAIL_KEY)
  if (!email) email = prompt('Per sicurezza, scrivi di nuovo la tua email')
  if (!email) return
  try {
    await signInWithEmailLink(auth, email, location.href)
    localStorage.removeItem(EMAIL_KEY)
  } finally {
    history.replaceState(null, '', location.pathname + '#/')
  }
}

export const logout = () => signOut(auth)

/** Chi entra per primo configura la società e diventa il primo del direttivo */
export async function setupClub(name: string) {
  const u = auth.currentUser
  if (!u) return
  const mid = newId()
  const now = Date.now()
  await runBatch([
    { type: 'set', path: 'meta', data: { id: 'club', owner: u.uid, createdAt: now } },
    { type: 'set', path: 'users', data: { id: u.uid, email: u.email ?? undefined, name, status: 'attivo', memberId: mid, role: 'direttivo', at: now } },
    { type: 'set', path: 'members', data: { id: mid, name, role: 'direttivo', uid: u.uid, createdAt: now } },
    { type: 'set', path: 'members_private', data: { id: mid, email: u.email ?? undefined } },
    // gli allenamenti fissi indicati sul sito della società
    { type: 'set', path: 'templates', data: { id: 'mar', weekday: 2, time: '18:45', end: '20:00', place: 'Campo scuola, Ferrara', title: 'Tecnica di corsa', focus: 'Postura, efficienza del movimento, prevenzione infortuni' } },
    { type: 'set', path: 'templates', data: { id: 'gio', weekday: 4, time: '18:45', end: '20:00', place: 'Campo scuola, Ferrara', title: 'Ritmi di corsa', focus: 'Velocità, resistenza, lavori specifici per le gare' } },
    { type: 'set', path: 'lists', data: { id: 'l1', title: 'Da fare', order: 0 } },
    { type: 'set', path: 'lists', data: { id: 'l2', title: 'In corso', order: 1 } },
    { type: 'set', path: 'lists', data: { id: 'l3', title: 'Fatto', order: 2 } },
  ])
}

/** Un nuovo atleta chiede di entrare: il direttivo lo approva dalla pagina Atleti */
export async function requestAccess(name: string) {
  const u = auth.currentUser
  if (!u) return
  await setDoc<AppUser>('users', { id: u.uid, email: u.email ?? undefined, name, status: 'attesa', at: Date.now() })
}
