// Collegamento al progetto Firebase della società.
// Questi valori identificano l'app e sono pubblici per natura: la protezione dei dati
// la fanno le regole del database (firestore.rules).
import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: 'AIzaSyCsXvtvUdWrtfzDbdeOFc6N3hBbL--XjWM',
  authDomain: 'naturun-trail.firebaseapp.com',
  projectId: 'naturun-trail',
  storageBucket: 'naturun-trail.firebasestorage.app',
  messagingSenderId: '1070864966343',
  appId: '1:1070864966343:web:822b0f8c1213c6ee0a54e2',
}

export const app = initializeApp(firebaseConfig)
export const auth = getAuth(app)
auth.languageCode = 'it'
// i dati restano anche sul telefono: l'app si apre e si usa pure senza connessione
export const fdb = initializeFirestore(app, {
  ignoreUndefinedProperties: true,
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
})
