// Notifiche di Naturun&Trail. Gira ogni ora su GitHub Actions (.github/workflows/notify.yml).
// Legge il database con la chiave dell'account di servizio (segreto FIREBASE_SERVICE_ACCOUNT)
// e manda gli avvisi ai telefoni iscritti. Ogni avviso parte una volta sola (registro notify_log).
//
//   NUOVA GARA PROPOSTA      → direttivo                      (appena compare)
//   ISCRIZIONI APERTE        → tutti                          (appena la gara passa ad "aperta")
//   ISCRIZIONI IN CHIUSURA   → chi non ha ancora aderito      (2 giorni prima, dalle 9)
//   CERTIFICATO IN SCADENZA  → l'atleta e il direttivo        (30 e 7 giorni prima, e il giorno stesso, dalle 9)
//   ALLENAMENTO DOMANI       → tutti                          (il giorno prima, dalle 18)
//   ALLENAMENTO ASSEGNATO    → l'atleta                       (appena l'allenatore lo assegna; aspetta se non ha telefoni iscritti)
//
// Prova senza mandare niente: DRY_RUN=1 node scripts/notify.mjs
import admin from 'firebase-admin'

const DRY = process.env.DRY_RUN === '1'
if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
  console.log('Manca il segreto FIREBASE_SERVICE_ACCOUNT: nessuna notifica mandata.')
  process.exit(0)
}
admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) })
const db = admin.firestore()

// ---------- date in ora italiana
const parts = (d) =>
  Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  )
const now = parts(new Date())
const TODAY = `${now.year}-${now.month}-${now.day}`
const HOUR = Number(now.hour)
const addDays = (iso, n) => {
  const d = new Date(`${iso}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
const weekday = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay()
const WD = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato']
const MO = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre']
const nice = (iso) => `${WD[weekday(iso)]} ${Number(iso.slice(8))} ${MO[Number(iso.slice(5, 7)) - 1]}`

// ---------- dati
const all = async (path) => (await db.collection(path).get()).docs.map((d) => ({ ...d.data(), id: d.id }))
const [users, members, priv, tokens, races, templates, sessions, logDocs, news, polls, assigned, articles] = await Promise.all(
  ['users', 'members', 'members_private', 'tokens', 'races', 'templates', 'sessions', 'notify_log', 'news', 'polls', 'assigned', 'articles'].map(all),
)
const sent = new Set(logDocs.map((d) => d.id))
const firstRun = logDocs.length === 0 // la prima volta si segna tutto come già mandato, senza disturbare
const activeMembers = new Set(users.filter((u) => u.status === 'attivo' && u.memberId).map((u) => u.memberId))
// direttivo e allenatori
const board = new Set(users.filter((u) => u.status === 'attivo' && (u.role === 'direttivo' || u.role === 'allenatore') && u.memberId).map((u) => u.memberId))
const nameOf = new Map(members.map((m) => [m.id, m.name]))
console.log(`Ora italiana ${TODAY} ${HOUR}:00 · ${activeMembers.size} membri attivi · ${tokens.length} telefoni iscritti${firstRun ? ' · primo giro' : ''}`)
console.log(`Nel database: ${races.length} gare, ${news.length} avvisi, ${polls.length} sondaggi`)

let count = 0
const badTokens = new Set()
/**
 * Manda un avviso una volta sola. kind = gare | scadenze | allenamenti | avvisi (preferenze del telefono).
 * waitForPhone: per gli avvisi personali, se la persona non ha ancora un telefono iscritto
 * non lo segniamo come mandato: parte appena attiva le notifiche.
 */
async function notify(key, memberIds, kind, title, body, url, { waitForPhone = false } = {}) {
  const safeKey = key.replace(/\//g, '_')
  if (sent.has(safeKey)) return
  const targets = tokens.filter((t) => memberIds.has(t.memberId) && activeMembers.has(t.memberId) && t.prefs?.[kind] !== false).map((t) => t.id)
  if (waitForPhone && !targets.length && !firstRun) {
    console.log(`(in attesa: nessun telefono iscritto) ${title} · ${body}`)
    return
  }
  sent.add(safeKey)
  if (!firstRun && targets.length && !DRY) {
    const res = await admin.messaging().sendEachForMulticast({
      tokens: targets,
      data: { title, body, url, tag: safeKey },
      webpush: { headers: { Urgency: 'high', TTL: '86400' } },
    })
    res.responses.forEach((r, i) => {
      const code = r.error?.code ?? ''
      if (/registration-token-not-registered|invalid-registration-token|invalid-argument/.test(code)) badTokens.add(targets[i])
    })
    console.log(`→ ${title} · ${body} — ${res.successCount}/${targets.length} telefoni`)
    count++
  } else console.log(`${firstRun ? '(primo giro, non mandata)' : DRY ? '(prova)' : '(nessun telefono)'} ${title} · ${body}`)
  if (!DRY) await db.collection('notify_log').doc(safeKey).set({ at: Date.now(), title, body, phones: targets.length })
}

// ---------- prova: un avviso a tutti i telefoni iscritti, poi basta
if (process.env.TEST === '1') {
  const targets = tokens.filter((t) => activeMembers.has(t.memberId))
  console.log(`Prova: ${targets.length} telefoni iscritti (${[...new Set(targets.map((t) => nameOf.get(t.memberId)))].join(', ') || 'nessuno'})`)
  if (targets.length) {
    const res = await admin.messaging().sendEachForMulticast({
      tokens: targets.map((t) => t.id),
      data: { title: 'Prova notifiche', body: 'Se leggi questo messaggio, le notifiche di Naturun&Trail funzionano.', url: '#/', tag: 'prova' },
      webpush: { headers: { Urgency: 'high', TTL: '3600' } },
    })
    res.responses.forEach((r, i) => console.log(`  ${nameOf.get(targets[i].memberId)}: ${r.success ? 'inviata' : r.error?.code}`))
  }
  process.exit(0)
}

// ---------- gare
for (const r of races) {
  // le gare trovate in automatico non mandano un avviso ciascuna (vedi il riepilogo settimanale)
  if (r.status === 'proposta' && r.date >= TODAY && !r.source)
    await notify(`prop-${r.id}`, board, 'gare', 'Nuova gara proposta', `${nameOf.get(r.proposedBy) ?? 'Un atleta'} propone ${r.title} (${nice(r.date)})`, '#/gare')
  if (r.status === 'aperta' && r.date >= TODAY) {
    await notify(`open-${r.id}`, activeMembers, 'gare', 'Iscrizioni aperte', `${r.title} · ${nice(r.date)} · ${r.place}`, '#/gare')
    if (r.closesAt && r.closesAt === addDays(TODAY, 2) && HOUR >= 9) {
      const joined = new Set((await db.collection(`races/${r.id}/entries`).get()).docs.map((d) => d.id))
      const notYet = new Set([...activeMembers].filter((m) => !joined.has(m)))
      await notify(`close-${r.id}-${r.closesAt}`, notYet, 'scadenze', 'Iscrizioni in chiusura', `${r.title}: aderisci entro ${nice(r.closesAt)}`, '#/gare')
      await notify(`close-board-${r.id}-${r.closesAt}`, board, 'scadenze', 'Iscrizioni in chiusura', `${r.title}: chiudono ${nice(r.closesAt)}, hanno aderito in ${joined.size}`, '#/gare')
    }
  }
}

// ---------- tempi da inserire: il giorno dopo la gara, a chi ha corso e non l'ha ancora scritto
if (HOUR >= 10)
  for (const r of races) {
    if (r.status === 'proposta' || r.date !== addDays(TODAY, -1)) continue
    const entries = (await db.collection(`races/${r.id}/entries`).get()).docs.map((d) => ({ ...d.data(), id: d.id }))
    const missing = new Set(entries.filter((e) => !e.result).map((e) => e.id))
    if (missing.size) await notify(`result-${r.id}`, missing, 'gare', 'Com’è andata?', `Inserisci il tuo tempo della ${r.title}`, '#/gare')
  }

// ---------- avvisi e sondaggi del direttivo (solo quelli degli ultimi 2 giorni)
const recent = (t) => Date.now() - t < 2 * 86400e3
for (const n of news) if (recent(n.at)) await notify(`news-${n.id}`, activeMembers, 'avvisi', n.title, n.text.slice(0, 160), '#/club')
for (const p of polls) if (recent(p.at)) await notify(`poll-${p.id}`, activeMembers, 'avvisi', 'Nuovo sondaggio', p.question, '#/club')

for (const a of articles)
  if (recent(a.at)) await notify(`article-${a.id}`, activeMembers, 'avvisi', 'Nuovo approfondimento', `${a.title} (${a.category === 'alimentazione' ? 'alimentazione' : a.category === 'tecnica' ? 'tecnica' : 'da leggere'})`, '#/approfondimenti')

// allenamenti personalizzati: solo all'atleta a cui sono assegnati.
// Se non ha ancora attivato le notifiche, l'avviso aspetta (fino a 7 giorni).
for (const a of assigned)
  if (Date.now() - a.at < 7 * 86400e3)
    await notify(`assigned-${a.id}`, new Set([a.memberId]), 'allenamenti', 'Nuovo allenamento per te', `${nameOf.get(a.by) ?? 'L’allenatore'} ti ha preparato: ${a.title}`, '#/allenamenti', { waitForPhone: true })

// ---------- quota sociale: il 1° di febbraio, marzo e aprile a chi non l'ha ancora pagata
const YEAR = Number(TODAY.slice(0, 4))
if (['02', '03', '04'].includes(TODAY.slice(5, 7)) && TODAY.slice(8) === '01' && HOUR >= 10) {
  const due = new Set(priv.filter((p) => activeMembers.has(p.id) && (p.feeYear ?? 0) < YEAR).map((p) => p.id))
  for (const id of due)
    await notify(`fee-${id}-${YEAR}-${TODAY.slice(5, 7)}`, new Set([id]), 'scadenze', `Quota sociale ${YEAR}`, 'Risulta ancora da pagare: mettiti d’accordo con il direttivo', '#/profilo')
}

// ---------- sfida del mese: il primo giorno, il vincitore del mese appena finito
if (TODAY.slice(8) === '01' && HOUR >= 10) {
  const prev = addDays(TODAY, -1).slice(0, 7)
  const byId = new Map(sessions.map((s) => [s.id, s]))
  const att = (await db.collectionGroup('attendance').get()).docs.map((d) => ({ ...d.data(), id: d.id, parentId: d.ref.parent.parent?.id ?? '' }))
  const count = new Map()
  for (const a of att) {
    if (!a.going) continue
    const date = byId.get(a.parentId)?.date ?? a.parentId.match(/(\d{4}-\d{2}-\d{2})$/)?.[1]
    if (!date?.startsWith(prev) || byId.get(a.parentId)?.cancelled) continue
    count.set(a.id, (count.get(a.id) ?? 0) + 1)
  }
  const rank = [...count.entries()].sort((a, b) => b[1] - a[1])
  if (rank.length) {
    const top = rank[0][1]
    const winners = rank.filter(([, n]) => n === top).map(([id]) => nameOf.get(id) ?? 'un atleta')
    const monthName = MO[Number(prev.slice(5)) - 1]
    await notify(`challenge-${prev}`, activeMembers, 'avvisi', `Sfida di ${monthName}`, `${winners.length > 1 ? 'Vincono' : 'Vince'} ${winners.join(' e ')} con ${top} presenze agli allenamenti. Complimenti!`, '#/club')
  }
}

// ---------- riepilogo settimanale delle gare trovate dal calendario (lunedì dalle 9)
if (weekday(TODAY) === 1 && HOUR >= 9) {
  const fresh = races.filter((r) => r.source && r.status === 'proposta' && Date.now() - (r.createdAt ?? 0) < 7 * 86400e3)
  if (fresh.length)
    await notify(`calendar-${TODAY}`, board, 'gare', 'Calendario gare', `${fresh.length} nuove gare tra le proposte: approva quelle che interessano`, '#/gare')
}

// ---------- certificati medici
if (HOUR >= 9)
  for (const p of priv) {
    if (!p.certExpiry || !activeMembers.has(p.id)) continue
    for (const n of [30, 7, 0]) {
      if (p.certExpiry !== addDays(TODAY, n)) continue
      const when = n === 0 ? 'scade oggi' : `scade tra ${n} giorni (${nice(p.certExpiry)})`
      await notify(`cert-${p.id}-${p.certExpiry}-${n}`, new Set([p.id]), 'scadenze', 'Certificato medico', `Il tuo certificato ${when}: portane uno nuovo al direttivo`, '#/profilo')
      const others = new Set([...board].filter((b) => b !== p.id))
      await notify(`cert-board-${p.id}-${p.certExpiry}-${n}`, others, 'scadenze', 'Certificato in scadenza', `${nameOf.get(p.id) ?? 'Un atleta'}: ${when}`, '#/atleti')
    }
  }

// ---------- allenamenti di domani
if (HOUR >= 18) {
  const tomorrow = addDays(TODAY, 1)
  const byId = new Map(sessions.map((s) => [s.id, s]))
  const list = [
    ...templates.filter((t) => t.weekday === weekday(tomorrow)).map((t) => ({ ...t, id: `${t.id}-${tomorrow}`, ...byId.get(`${t.id}-${tomorrow}`) })),
    ...sessions.filter((s) => !s.templateId && s.date === tomorrow),
  ]
  for (const s of list) {
    if (s.cancelled) continue
    await notify(`train-${s.id}`, activeMembers, 'allenamenti', `Domani: ${s.title}`, `${s.time}${s.end ? `–${s.end}` : ''} · ${s.place}${s.distance ? ` · ${s.distance}` : ''}`, '#/allenamenti')
  }
}

// il primo giro è fatto: dalla prossima volta gli avvisi partono davvero
if (firstRun && !DRY) await db.collection('notify_log').doc('_inizio').set({ at: Date.now() })

// ---------- pulizia
for (const t of badTokens) await db.collection('tokens').doc(t).delete()
if (badTokens.size) console.log(`Tolti ${badTokens.size} telefoni non più iscritti`)
console.log(`Fatto: ${count} avvisi mandati.`)
process.exit(0)
