// Operazioni di manutenzione sul database, lanciate a mano da GitHub → Actions → Manutenzione.
//   TASK=delete-proposals   cancella tutte le gare nella colonna "Proposte" (con adesioni e commenti)
//   TASK=phones             elenca i telefoni iscritti alle notifiche (solo lettura)
//   TASK=retry-personal     rimanda gli avvisi "nuovo allenamento per te" degli ultimi 7 giorni
//                           finiti a vuoto (l'atleta non aveva ancora un telefono iscritto)
//   TASK=add-races          aggiunge le gare di scripts/data/races-2027.json in "Iscrizioni aperte"
//                           (senza mandare un avviso per ciascuna; quelle già presenti le salta)
//   TASK=add-plan           aggiunge un programma dell'allenatore, o un PDF a un programma. Il contenuto
//                           arriva nell'ingresso "payload" (JSON compresso), che non finisce nei log
//                           pubblici e nel codice: i programmi li vedono solo gli allenatori.
// Con DRY_RUN=1 mostra solo cosa farebbe.
import admin from 'firebase-admin'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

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
} else if (TASK === 'add-races') {
  const list = JSON.parse(readFileSync(new URL('./data/races-2027.json', import.meta.url), 'utf8'))
  const norm = (t) => String(t).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
  const have = (await db.collection('races').get()).docs.map((d) => ({ id: d.id, ...d.data() }))
  let n = 0
  for (const r of list) {
    const dup = have.find((h) => h.id === r.id || (norm(h.title) === norm(r.title) && String(h.date).slice(0, 4) === r.date.slice(0, 4)))
    if (dup) {
      console.log(`  = già presente: ${dup.date} ${dup.title}`)
      continue
    }
    console.log(`  + ${r.date} ${r.title} · ${r.place}`)
    if (DRY) continue
    await db.collection('races').doc(r.id).set({ ...r, status: 'aperta', proposedBy: 'calendario', createdAt: Date.now() })
    // niente avviso "Iscrizioni aperte" per ognuna: sarebbero decine di notifiche
    await db.collection('notify_log').doc(`open-${r.id}`).set({ at: Date.now(), title: 'Iscrizioni aperte', body: `${r.title} (aggiunta in blocco, avviso non mandato)`, phones: 0 })
    n++
  }
  console.log(`${DRY ? 'Da aggiungere' : 'Aggiunte'}: ${DRY ? list.length : n} gare.`)
} else if (TASK === 'races-to-proposals') {
  // le gare aggiunte in blocco (id "cal27-…") passano in "Proposte", senza un avviso al direttivo per ciascuna
  const list = (await db.collection('races').get()).docs.filter((d) => d.id.startsWith('cal27-') && d.data().status !== 'proposta')
  for (const d of list) {
    console.log(`  → Proposte: ${d.data().date} ${d.data().title}`)
    if (DRY) continue
    await db.collection('notify_log').doc(`prop-${d.id}`).set({ at: Date.now(), title: 'Nuova gara proposta', body: `${d.data().title} (spostata in blocco, avviso non mandato)`, phones: 0 })
    await d.ref.update({ status: 'proposta' })
  }
  console.log(`${DRY ? 'Da spostare' : 'Spostate in Proposte'}: ${list.length} gare.`)
} else if (TASK === 'add-plan') {
  // il contenuto si legge dall'evento di GitHub, non da una variabile: così non compare nel log
  const raw = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8')).inputs?.payload ?? ''
  const data = JSON.parse(gunzipSync(Buffer.from(raw, 'base64')).toString('utf8'))
  if (data.plan) {
    const users = (await db.collection('users').get()).docs.map((d) => d.data())
    const trainers = users.filter((u) => u.status === 'attivo' && u.role === 'allenatore' && u.memberId)
    const names = new Map((await db.collection('members').get()).docs.map((d) => [d.id, d.data().name]))
    console.log(`Allenatori: ${trainers.map((t) => names.get(t.memberId)).join(', ') || 'nessuno'}`)
    const by = trainers[0]?.memberId
    if (!by) throw new Error('Nessun allenatore: assegna prima il ruolo Allenatore a qualcuno.')
    const ref = db.collection('plans').doc(data.plan.id)
    const old = await ref.get()
    const plan = { ...data.plan, by: old.exists ? old.data().by : by, at: old.exists ? old.data().at : Date.now(), updatedAt: Date.now(), ...(old.exists && old.data().files ? { files: old.data().files } : {}) }
    console.log(`${old.exists ? 'Aggiorno' : 'Aggiungo'} il programma "${plan.title}": ${plan.weeks.length} settimane, ${plan.weeks.reduce((s, w) => s + w.items.length, 0)} sedute`)
    if (!DRY) await ref.set(plan)
  }
  if (data.file) {
    // PDF salvato a pezzi come quelli caricati dall'app (files/{id} + chunks), poi allegato al programma
    const { planId, id, name, data: b64 } = data.file
    const CHUNK = 700_000
    const n = Math.max(1, Math.ceil(b64.length / CHUNK))
    const size = Buffer.from(b64, 'base64').length
    const ref = db.collection('plans').doc(planId)
    const plan = await ref.get()
    if (!plan.exists) throw new Error(`Programma ${planId} non trovato`)
    console.log(`Allego ${name} (${Math.round(size / 1000)} KB) a "${plan.data().title}"`)
    if (!DRY) {
      for (let i = 0; i < n; i++) await db.doc(`files/${id}/chunks/${String(i).padStart(3, '0')}`).set({ id: String(i).padStart(3, '0'), data: b64.slice(i * CHUNK, (i + 1) * CHUNK) })
      await db.doc(`files/${id}`).set({ id, name, size, type: 'application/pdf', chunks: n, by: plan.data().by, at: Date.now() })
      const files = (plan.data().files ?? []).filter((f) => f.id !== id)
      await ref.update({ files: [...files, { id, name, size }] })
    }
  }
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
