// Gare dal calendario: ogni settimana aggiunge alle "Proposte" le gare dei prossimi 6 mesi.
//   - Emilia-Romagna, Veneto, Toscana: tutte (da Calendario Podisti.net)
//   - resto d'Italia: maratone e mezze maratone (Podisti.net) e trail del circuito UTMB (utmb.world)
// Ogni gara viene proposta una volta sola (registro import_log): se il direttivo la elimina non torna.
// Le proposte automatiche passate e mai approvate vengono tolte.
//
// Prova senza database:   LOCAL=1 node scripts/import-races.mjs
// Prova col database:     DRY_RUN=1 node scripts/import-races.mjs   (serve FIREBASE_SERVICE_ACCOUNT)

const LOCAL = process.env.LOCAL === '1'
const DRY = process.env.DRY_RUN === '1'
const UA = 'NaturunTrail-calendario/1.0 (app della societa, una lettura a settimana)'
const NEAR = ['emilia-romagna', 'emilia romagna', 'veneto', 'toscana']
const HORIZON_DAYS = 183

const today = new Date().toISOString().slice(0, 10)
const horizon = new Date(Date.now() + HORIZON_DAYS * 86400e3).toISOString().slice(0, 10)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// in prova locale le pagine si tengono in una cartella, per non rileggerle dal sito
const CACHE = process.env.CACHE_DIR
const fs = CACHE ? await import('node:fs') : null
const get = async (url) => {
  const file = CACHE && `${CACHE}/${Buffer.from(url).toString('base64url').slice(-80)}`
  if (file && fs.existsSync(file)) return fs.readFileSync(file, 'utf8')
  const r = await fetch(url, { headers: { 'User-Agent': UA } })
  if (!r.ok) throw new Error(`${url}: ${r.status}`)
  const t = await r.text()
  if (file) fs.writeFileSync(file, t)
  return t
}
const decode = (s) =>
  s
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
const norm = (s) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b(\d+)\s*(a|o|°|esima|esimo)?\b/g, ' ')
    .trim()
import { createHash } from 'node:crypto'
// impronta univoca dell'indirizzo della gara (prima usavamo la coda del testo: due gare potevano coincidere)
const keyOf = (url) => createHash('sha1').update(url).digest('hex')

/** "10km - 21,097km - 42,195km" → [10, 21.097, 42.195] */
function kms(text) {
  return [...(text ?? '').matchAll(/(\d+(?:[.,]\d+)?)\s*k?m/gi)].map((m) => Number(m[1].replace(',', '.'))).filter((n) => n > 0 && n < 400)
}
const fmtKm = (k) => (Math.abs(k - 42.195) < 0.3 ? 'Maratona' : Math.abs(k - 21.097) < 0.2 ? 'Mezza (21,1 km)' : `${String(Math.round(k * 10) / 10).replace('.', ',')} km`)

// ---------------------------------------------------------------- Podisti.net
async function podisti(known) {
  const xml = await get('https://calendario.podisti.net/gara-sitemap.xml')
  const urls = [...xml.matchAll(/<loc>([^<]+\/gara\/[^<]+)<\/loc>/g)].map((m) => m[1]).filter((u) => !known.has(keyOf(u)))
  console.log(`Podisti.net: ${urls.length} schede di gara da leggere`)
  const out = []
  for (const url of urls) {
    await sleep(400) // gentile con il sito
    let html
    try {
      html = await get(url)
    } catch (e) {
      console.log('  salto', url, e.message)
      continue
    }
    const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)]
      .map((m) => {
        try {
          return JSON.parse(m[1])
        } catch {
          return null
        }
      })
      .find((j) => j?.['@type'] === 'SportsEvent')
    const text = decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ')
    const field = (label) => text.match(new RegExp(`${label}:\\s*(.*?)\\s*(?:🏆|🏅|📌|📏|🔗|📧|📞|Classifica:|Luogo:|Distanza|Sito:|Email:|Telefono:|Descrizione:|Apri in Google Maps|$)`))?.[1]?.trim()
    const name = decode(ld?.name ?? text.match(/← Torna indietro (.*?) Data:/)?.[1] ?? '').trim()
    const date = ld?.startDate ?? (() => {
      const d = field('Data')?.match(/(\d{2})\/(\d{2})\/(\d{4})/)
      return d ? `${d[3]}-${d[2]}-${d[1]}` : undefined
    })()
    if (!name || !date) {
      out.push({ url, skip: true })
      continue
    }
    const luogo = field('Luogo') ?? '' // "Toscana / Firenze"
    const region = luogo.split('/')[0]?.trim() ?? ''
    const loc = field('Località') ?? luogo.split('/')[1]?.trim() ?? ''
    const time = loc.match(/Orario:\s*(\d{1,2})[:.,](\d{2})/)
    const place = loc.replace(/⏰.*$|Orario:.*$/, '').trim()
    const distances = kms(field('Distanza/e') ?? field('Distanza'))
    const site = field('Sito')
    out.push({
      url,
      name,
      date,
      region,
      place,
      time: time ? `${time[1].padStart(2, '0')}:${time[2]}` : undefined,
      distances,
      site: site && !/^-|^n\.?d/i.test(site) ? (site.startsWith('http') ? site : `https://${site}`) : undefined,
      trail: /trail|sky|ultra|vertical|eco ?maratona/i.test(name),
    })
  }
  return out
}

// ---------------------------------------------------------------- UTMB (trail del circuito in Italia)
async function utmb(known) {
  const r = JSON.parse(await get('https://api.utmb.world/search/races?lang=it&countryCodes=IT&limit=100'))
  const out = []
  const months = { gennaio: 1, febbraio: 2, marzo: 3, aprile: 4, maggio: 5, giugno: 6, luglio: 7, agosto: 8, settembre: 9, ottobre: 10, novembre: 11, dicembre: 12 }
  for (const x of r.races ?? []) {
    const url = typeof x.slug === 'string' && x.slug.startsWith('http') ? x.slug : `https://utmb.world/race/${x.id}`
    if (known.has(keyOf(url))) continue
    const d = String(x.startDate ?? '').match(/(\d{1,2})\s+(\w+)\s+(\d{4})/)
    if (!d || !months[d[2].toLowerCase()]) continue
    const date = `${d[3]}-${String(months[d[2].toLowerCase()]).padStart(2, '0')}-${d[1].padStart(2, '0')}`
    const k = kms(x.name)
    out.push({ url, name: x.name, date, region: 'utmb', place: String(x.startLocation ?? '').replace(/,\s*Italy$/, ''), distances: k, site: url, trail: true, utmb: true })
  }
  return out
}

// ---------------------------------------------------------------- scelta
function wanted(r) {
  if (r.skip || !r.date || r.date < today || r.date > horizon) return false
  if (r.utmb) return true
  // vicino: le gare vere (almeno un percorso da 10 km) e i trail, non le camminate brevi
  if (NEAR.includes(norm(r.region))) return r.trail || r.distances.some((k) => k >= 10)
  // resto d'Italia: maratone e mezze
  return r.distances.some((k) => Math.abs(k - 42.195) < 0.3 || Math.abs(k - 21.097) < 0.2)
}

function toRace(r) {
  const id = `cal-${keyOf(r.url).slice(0, 20)}`
  return {
    id,
    title: r.name.replace(/\s+/g, ' ').trim(),
    date: r.date,
    time: r.time,
    place: r.place || r.region,
    distances: [...new Set(r.distances.sort((a, b) => a - b).map(fmtKm))].slice(0, 5),
    kind: r.trail ? 'trail' : 'strada',
    url: r.site ?? r.url,
    notes: `Trovata in automatico su ${r.utmb ? 'utmb.world (circuito UTMB)' : 'Calendario Podisti.net'}: ${r.url}`,
    status: 'proposta',
    proposedBy: 'calendario',
    source: r.utmb ? 'utmb' : 'podisti',
    createdAt: Date.now(),
  }
}

// ---------------------------------------------------------------- via
let db, admin
const known = new Set()
const existing = []
if (!LOCAL) {
  if (!process.env.FIREBASE_SERVICE_ACCOUNT) {
    console.log('Manca il segreto FIREBASE_SERVICE_ACCOUNT: niente da fare.')
    process.exit(0)
  }
  admin = (await import('firebase-admin')).default
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)) })
  db = admin.firestore()
  db.settings({ ignoreUndefinedProperties: true }) // i campi vuoti (es. orario mancante) si saltano
  for (const d of (await db.collection('import_log').get()).docs) known.add(d.id)
  for (const d of (await db.collection('races').get()).docs) existing.push({ ...d.data(), id: d.id })
}

const found = [...(await utmb(known).catch((e) => (console.log('UTMB non disponibile:', e.message), []))), ...(await podisti(known))]
const picked = found.filter(wanted)
// niente doppioni: stessa data e nome simile a una gara già in app
const same = (a, b) => a.date === b.date && (norm(a.title).includes(norm(b.title).slice(0, 12)) || norm(b.title).includes(norm(a.title).slice(0, 12)))
const races = picked.map(toRace).filter((r, i, all) => !existing.some((e) => same(e, r)) && all.findIndex((x) => same(x, r)) === i)

// statistiche per settimana, per capire il volume
const weeks = new Map()
for (const r of races) {
  const w = r.date.slice(0, 7)
  weeks.set(w, (weeks.get(w) ?? 0) + 1)
}
console.log(`Lette ${found.length} gare, scelte ${races.length} (dei prossimi 6 mesi). Per mese: ${[...weeks.entries()].sort().map(([m, n]) => `${m}: ${n}`).join(', ')}`)
console.log(`Per tipo: ${races.filter((r) => r.source === 'utmb').length} UTMB, ${races.filter((r) => r.kind === 'trail').length} trail, ${races.filter((r) => r.kind === 'strada').length} strada`)
for (const r of races.slice(0, 12)) console.log(`  + ${r.date} ${r.title} · ${r.place} · ${r.distances.join(', ')}`)

if (LOCAL || DRY) process.exit(0)

// scrive le proposte e segna tutto il letto come visto
let batch = db.batch(),
  n = 0
const flush = async () => {
  if (n) await batch.commit()
  batch = db.batch()
  n = 0
}
for (const r of races) {
  batch.set(db.collection('races').doc(r.id), r)
  if (++n >= 400) await flush()
}
for (const f of found) {
  batch.set(db.collection('import_log').doc(keyOf(f.url)), { at: Date.now(), name: f.name ?? null, date: f.date ?? null })
  if (++n >= 400) await flush()
}
await flush()
// pulizia: proposte automatiche passate e mai approvate
let removed = 0
for (const r of existing) if (r.source && r.status === 'proposta' && r.date < today) {
  await db.collection('races').doc(r.id).delete()
  removed++
}
console.log(`Aggiunte ${races.length} proposte, tolte ${removed} proposte automatiche passate.`)
process.exit(0)
