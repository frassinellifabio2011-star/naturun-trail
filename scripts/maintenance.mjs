// Operazioni di manutenzione sul database, lanciate a mano da GitHub → Actions → Manutenzione.
//   TASK=delete-proposals   cancella tutte le gare nella colonna "Proposte" (con adesioni e commenti)
//   TASK=phones             elenca i telefoni iscritti alle notifiche (solo lettura)
//   TASK=retry-personal     rimanda gli avvisi "nuovo allenamento per te" degli ultimi 7 giorni
//                           finiti a vuoto (l'atleta non aveva ancora un telefono iscritto)
// Con DRY_RUN=1 mostra solo cosa farebbe.
import admin from 'firebase-admin'

const TASK = process.env.TASK
const DRY = process.env.DRY_RUN === '1'
if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.log('Manca il segreto FIREBASE_SERVICE_ACCOUNT.')
  process.exit(1)
}
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) })
const db = admin.firestore()

if (TASK === 'delete-proposals') {
  const races = (await db.collection('races').where('status', '==', 'proposta').get()).docs
  const auto = races.filter((d) => d.data().source).length
  console.log(`Gare in Proposte: ${races.length} (${auto} dal calendario, ${races.length - auto} proposte da persone)`)
  for (const d of races.filter((x) => !x.data().source)) console.log(`  - ${d.data().date} ${d.data().title}`)
  if (DRY) process.exit(0)
  let n = 0
  for (const d of races) {
    for (const sub of ['entries', 'comments', 'rides']) for (const c of (await d.ref.collection(sub).get()).docs) await c.ref.delete()
    await d.ref.delete()
    n++
  }
  console.log(`Cancellate ${n} gare proposte.`)
} else if (TASK === 'retry-personal') {
  const logs = (await db.collection('notify_log').get()).docs.filter((d) => d.id.startsWith('assigned-') && !d.data().phones && (!process.env.MATCH || d.data().body.includes(process.env.MATCH)) && Date.now() - d.data().at < 7 * 86400e3)
  for (const d of logs) console.log(`  - ${d.data().title} · ${d.data().body}`)
  if (!DRY) for (const d of logs) await d.ref.delete()
  console.log(`${DRY ? 'Da rimandare' : 'Rimessi in coda'}: ${logs.length}`)
} else if (TASK === 'phones') {
  // solo lettura: di chi sono i telefoni iscritti (nome di battesimo, tipo di telefono, preferenze)
  const names = new Map((await db.collection('members').get()).docs.map((d) => [d.id, String(d.data().name ?? '').split(' ')[0]]))
  const tokens = (await db.collection('tokens').get()).docs.map((d) => d.data())
  console.log(`Telefoni iscritti: ${tokens.length}`)
  for (const t of tokens) {
    const dev = /iPhone|iPad/.test(t.device ?? '') ? 'iPhone' : /Android/.test(t.device ?? '') ? `Android${/Redmi|Xiaomi|MIUI|POCO/i.test(t.device) ? ' (Xiaomi)' : ''}` : /Windows|Macintosh|Linux/.test(t.device ?? '') ? 'computer' : 'sconosciuto'
    const off = Object.entries(t.prefs ?? {}).filter(([, v]) => v === false).map(([k]) => k)
    console.log(`  - ${names.get(t.memberId) ?? '?'} · ${dev} · iscritto ${new Date(t.at).toISOString().slice(0, 16).replace('T', ' ')} UTC${off.length ? ` · spente: ${off.join(', ')}` : ''}`)
  }
} else {
  console.log(`Operazione sconosciuta: ${TASK}`)
  process.exit(1)
}
process.exit(0)
