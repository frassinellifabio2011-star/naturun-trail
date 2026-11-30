// Dati di esempio per la modalità prova. Gli allenamenti fissi sono quelli indicati sul
// sito della società; persone, date e iscrizioni sono inventate.
import { iso, addDays } from '../lib/dates'

type Db = Record<string, Record<string, { id: string } & Record<string, unknown>>>

export function seed(): Db {
  const now = Date.now()
  const today = new Date()
  const d = (n: number) => iso(addDays(today, n))
  const people: [string, string, 'direttivo' | 'allenatore' | 'atleta'][] = [
    ['dir', 'Direttivo (prova)', 'direttivo'],
    ['a1', 'Giulia Bianchi', 'atleta'],
    ['a2', 'Marco Rossi', 'atleta'],
    ['a3', 'Sara Ferri', 'atleta'],
    ['a4', 'Luca Gallo', 'atleta'],
    ['a5', 'Elena Conti', 'atleta'],
    ['a6', 'Paolo Neri', 'atleta'],
    ['a7', 'Chiara Villa', 'atleta'],
    ['a8', 'Davide Serra', 'atleta'],
    ['a9', 'Anna Marchi', 'atleta'],
    ['coach', 'Allenatore (prova)', 'allenatore'],
  ]
  const members = Object.fromEntries(people.map(([id, name, role]) => [id, { id, name, role, createdAt: now }]))
  const priv = Object.fromEntries(
    people.map(([id], i) => [
      id,
      {
        id,
        email: `${id}@esempio.it`,
        phone: `+39 333 000 00${String(i).padStart(2, '0')}`,
        card: `UISP-${2400 + i}`,
        // alcuni certificati scaduti o in scadenza, per vedere gli avvisi
        certExpiry: d(i === 2 ? -10 : i === 4 ? 12 : i === 6 ? 25 : 120 + i * 20),
        feeYear: i % 4 === 3 ? today.getFullYear() - 1 : today.getFullYear(),
        ...(i % 3 !== 1 ? { sex: i % 2 ? 'F' : 'M', birthDate: `19${70 + i * 3}-0${(i % 9) + 1}-1${i % 9}`, taxCode: `RSSMRA${70 + i}A0${i}D548X`.slice(0, 16), federation: 'UISP', birthPlace: 'Ferrara' } : {}),
      },
    ]),
  )

  const race = (id: string, title: string, inDays: number, place: string, distances: string[], kind: string, status: string, extra: object = {}) => [
    id,
    { id, title, date: d(inDays), time: '09:00', place, distances, kind, status, proposedBy: 'dir', createdAt: now, ...extra },
  ]
  // lunedì della settimana, spostato di n giorni
  const monday = (shift: number) => {
    const x = new Date(Date.now() + shift * 86400e3)
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7))
    return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  }
  const races = Object.fromEntries([
    race('r1', 'Trail del Cinghiale', 45, 'Appennino', ['15 km', '28 km'], 'trail', 'proposta', { elevation: 1250, proposedBy: 'a2', notes: 'Bel percorso nei boschi, chi viene?' }),
    race('r2', 'Ravenna Half Marathon', 20, 'Ravenna', ['10 km', '21 km'], 'strada', 'aperta', { closesAt: d(6), fee: '25 €', url: 'https://example.org' }),
    race('r3', 'Francolino 2026', 9, 'Francolino (FE)', ['7 km', '14 km'], 'strada', 'aperta', { closesAt: d(2), fee: '8 €' }),
    race('r4', '50 di Romagna', 32, 'Faenza', ['50 km'], 'strada', 'chiusa', { fee: '40 €' }),
    race('r5', 'Ronda Ghibellina', -12, 'Castiglion Fiorentino', ['22 km', '45 km'], 'trail', 'conclusa', { elevation: 1100 }),
    race('r6', 'Ravenna Half Marathon', -40, 'Ravenna', ['10 km', '21,1 km'], 'strada', 'conclusa'),
    race('r7', 'Corri Ferrara', -70, 'Ferrara', ['10 km'], 'strada', 'conclusa'),
  ])
  const entries = (list: [string, object][]) => Object.fromEntries(list.map(([id, e]) => [id, { id, at: now, ...e }]))

  const templates = {
    mar: { id: 'mar', weekday: 2, time: '18:45', end: '20:00', place: 'Campo scuola, Ferrara', title: 'Tecnica di corsa', focus: 'Postura, efficienza del movimento, prevenzione infortuni' },
    gio: { id: 'gio', weekday: 4, time: '18:45', end: '20:00', place: 'Campo scuola, Ferrara', title: 'Ritmi di corsa', focus: 'Velocità, resistenza, lavori specifici per le gare' },
  }
  // prossimo sabato e domenica
  const toSat = (6 - today.getDay() + 7) % 7 || 7
  const sessions = {
    w1: { id: 'w1', date: d(toSat), time: '08:30', place: 'Parco Urbano, Ferrara', title: 'Lungo lento', kind: 'weekend', type: 'lungo lento', distance: '18–22 km', program: 'Ritmo tranquillo, si parla! Gruppi per passo.', createdAt: now },
    w2: { id: 'w2', date: d(toSat + 1), time: '08:00', place: 'Colli Euganei', title: 'Uscita trail', kind: 'weekend', type: 'trail', distance: '15 km · 600 m D+', program: 'Ritrovo al parcheggio, auto condivise da Ferrara alle 7:00.', createdAt: now },
  }

  const lists = {
    l1: { id: 'l1', title: 'Da fare', order: 0 },
    l2: { id: 'l2', title: 'In corso', order: 1 },
    l3: { id: 'l3', title: 'Fatto', order: 2 },
  }
  const card = (id: string, listId: string, title: string, order: number, extra: object = {}) => [id, { id, listId, title, order, createdAt: now, ...extra }]
  const cards = Object.fromEntries([
    card('c1', 'l1', 'Ordinare le nuove magliette', 0, { label: 'materiale', due: d(14), checklist: [{ text: 'Raccogliere le taglie', done: true }, { text: 'Preventivo', done: false }] }),
    card('c2', 'l1', 'Prenotare il pullman per la 50 di Romagna', 1, { label: 'trasferta', due: d(10) }),
    card('c3', 'l2', 'Rinnovo tesseramenti', 0, { label: 'soldi', desc: 'Raccogliere le quote entro fine mese.' }),
    card('c4', 'l3', 'Foto di gruppo per il sito', 0, { label: 'comunicazione', done: true }),
  ])

  // presenze agli allenamenti fissi delle ultime settimane
  function pastAttendance() {
    const out: Record<string, Record<string, { id: string } & Record<string, unknown>>> = {}
    for (let i = 1; i <= 42; i++) {
      const day = addDays(today, -i)
      const tpl = day.getDay() === 2 ? 'mar' : day.getDay() === 4 ? 'gio' : undefined
      if (!tpl) continue
      const who = people.filter((_, k) => (k + i) % 3 !== 0).map(([id]) => id)
      out[`sessions/${tpl}-${iso(day)}/attendance`] = Object.fromEntries(who.map((id) => [id, { id, going: true, at: now }]))
    }
    return out
  }

  return {
    members,
    members_private: priv,
    races,
    'races/r1/entries': entries([['a2', {}], ['a5', {}]]),
    'races/r2/entries': entries([['a1', { distance: '21 km' }], ['a3', { distance: '10 km' }], ['a4', { distance: '21 km', registered: true, paid: true }], ['a7', { distance: '21 km' }]]),
    'races/r3/entries': entries([['a1', { distance: '14 km' }], ['a6', { distance: '7 km' }]]),
    'races/r4/entries': entries([['a2', { registered: true, paid: true, bib: '412' }], ['a8', { registered: true, paid: false }]]),
    'races/r5/entries': entries([['a2', { distance: '22 km', registered: true, paid: true, result: '2:31:40' }], ['a9', { distance: '22 km', registered: true, paid: true, result: '2:58:02' }]]),
    'races/r6/entries': entries([['a1', { distance: '21,1 km', registered: true, paid: true, result: '1:52:30' }], ['a2', { distance: '21,1 km', registered: true, paid: true, result: '1:38:05' }], ['a4', { distance: '10 km', registered: true, paid: true, result: '44:12' }], ['dir', { distance: '10 km', registered: true, paid: true, result: '49:40' }]]),
    'races/r7/entries': entries([['a1', { distance: '10 km', result: '51:20' }], ['a2', { distance: '10 km', result: '41:58' }], ['a3', { distance: '10 km', result: '55:03' }], ['a4', { distance: '10 km', result: '45:30' }]]),
    ...pastAttendance(),
    news: {
      n1: { id: 'n1', title: 'Cena sociale venerdì 19', text: 'Ci troviamo alle 20:30 in pizzeria vicino al campo scuola. Segnatevi nel sondaggio qui sotto entro mercoledì!', by: 'dir', pinned: true, at: now - 5 * 3600e3 },
      n2: { id: 'n2', title: 'Nuove magliette', text: 'Sono arrivate le maglie tecniche: si ritirano agli allenamenti del martedì.', by: 'dir', at: now - 4 * 86400e3 },
    },
    polls: {
      p1: { id: 'p1', question: 'Vieni alla cena sociale?', options: ['Sì', 'No', 'Forse'], by: 'dir', at: now - 5 * 3600e3, closesAt: d(4) },
      p2: { id: 'p2', question: 'Che taglia di maglietta?', options: ['S', 'M', 'L', 'XL'], by: 'dir', at: now - 6 * 86400e3 },
    },
    'polls/p1/votes': Object.fromEntries([['a1', [0]], ['a2', [0]], ['a3', [2]], ['a6', [0]], ['a8', [1]]].map(([id, choices]) => [id, { id, choices, at: now }])),
    'polls/p2/votes': Object.fromEntries([['a1', [0]], ['a2', [1]], ['a4', [2]], ['a5', [1]]].map(([id, choices]) => [id, { id, choices, at: now }])),
    plans: {
      pl1: {
        id: 'pl1',
        title: 'Verso la mezza maratona',
        objective: 'Mezza maratona',
        goal: 'Per chi corre già 40 minuti di fila, 3 uscite a settimana',
        raceId: 'r2',
        start: monday(-7),
        by: 'coach',
        at: now,
        weeks: [
          { title: 'Settimana 1', items: ["40' corsa lenta", "6 × 1' veloce, 2' piano", "60' lungo lento"], days: [1, 3, 6] },
          { title: 'Settimana 2 · carico', items: ["45' corsa lenta", "5 × 3' a ritmo gara", "70' lungo lento"], days: [1, 3, 6] },
          { title: 'Settimana 3 · scarico prima della gara', items: ["45' corsa lenta con allunghi", "3 × 8' a ritmo gara", "80' lungo lento"], days: [1, 3, 6] },
        ],
      },
    },
    assigned: {
      as1: {
        id: 'as1',
        memberId: 'a1',
        title: 'Ripresa dopo la mezza',
        objective: 'Base e ripresa',
        goal: 'Due settimane tranquille, niente ripetute',
        start: monday(0),
        by: 'coach',
        at: now - 86400e3,
        done: ['0-0'],
        weeks: [
          { title: 'Settimana 1', items: ["30' corsa lenta", "40' corsa lenta + 4 allunghi"], days: [2, 5] },
          { title: 'Settimana 2', items: ["45' corsa lenta", "50' collinare facile"], days: [1, 4] },
        ],
      },
      as2: { id: 'as2', memberId: 'a2', title: 'Lavori per il 10 km sotto i 40', by: 'dir', at: now - 2 * 86400e3, done: [], weeks: [{ title: 'Settimana 1', items: ["10 × 400 m a 3'45\"/km", "60' lungo lento"] }] },
    },
    articles: {
      ar1: {
        id: 'ar1',
        title: 'Cosa mangiare prima di una mezza maratona',
        category: 'alimentazione',
        text: 'La sera prima: un piatto di pasta o riso, niente fritti e verdure crude in quantità.\n\nLa mattina: colazione almeno 2 ore e mezza prima della partenza, con carboidrati facili (fette biscottate, marmellata, banana) e poca fibra.\n\nDurante: acqua ai ristori; un gel verso il 12° km se ci sei abituato. Mai provare cose nuove il giorno della gara.',
        links: [{ label: 'Idratazione nella corsa (video)', url: 'https://www.youtube.com/results?search_query=idratazione+corsa' }],
        by: 'coach',
        at: now - 2 * 86400e3,
      },
      ar2: {
        id: 'ar2',
        title: 'Esercizi di tecnica: skip e calciata',
        category: 'tecnica',
        text: 'Skip basso, skip alto e calciata dietro: 2 × 20 m ciascuno, recupero camminando. Busto dritto, braccia che lavorano, appoggio sull’avampiede.',
        by: 'coach',
        at: now - 6 * 86400e3,
      },
    },
    'plans/pl1/progress': { a1: { id: 'a1', done: ['0-0', '0-1', '0-2', '1-0'], at: now } },
    'races/r2/rides': { a3: { id: 'a3', kind: 'offro', seats: 3, from: 'Ferrara centro', at: now }, a7: { id: 'a7', kind: 'cerco', at: now } },
    'races/r2/comments': { k1: { id: 'k1', by: 'a3', text: 'Qualcuno parte da Ferrara? Ho 3 posti in macchina', at: now - 3600e3 } },
    templates,
    sessions,
    lists,
    cards,
  }
}
