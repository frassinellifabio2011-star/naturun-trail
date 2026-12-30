// Modello dei dati: stessa forma che avranno le raccolte su Firebase (Firestore).

export type Role = 'direttivo' | 'allenatore' | 'atleta'
export const ROLE_LABEL: Record<Role, string> = { direttivo: 'Direttivo', allenatore: 'Allenatore', atleta: 'Atleta' }

/** Visibile a tutti: solo nome e ruolo */
export interface Member {
  id: string
  name: string
  role: Role
  uid?: string // account con cui entra nell'app (assente se lo gestisce il direttivo)
  createdAt: number
}

/** Solo direttivo (e l'atleta stesso): contatti, tessera, certificato, quota */
export interface MemberPrivate {
  id: string // = Member.id
  email?: string
  phone?: string
  card?: string // numero tessera
  certExpiry?: string // scadenza certificato medico (AAAA-MM-GG)
  feeYear?: number // anno della quota sociale pagata
  notes?: string
  // dati per le iscrizioni alle gare (li può compilare anche l'atleta)
  surname?: string // cognome, se il nome ne ha più di uno (es. "De Luca")
  sex?: 'M' | 'F'
  birthDate?: string // AAAA-MM-GG
  birthPlace?: string
  taxCode?: string // codice fiscale
  federation?: string // ente del tesseramento: FIDAL, UISP…
  shirt?: string // taglia maglia
}
/** Campi che l'atleta può modificare da solo (lo stesso elenco è nelle regole) */
export const SELF_FIELDS = ['surname', 'sex', 'birthDate', 'birthPlace', 'taxCode', 'phone', 'shirt'] as const

export type RaceStatus = 'proposta' | 'aperta' | 'chiusa' | 'conclusa'
export const RACE_COLUMNS: { status: RaceStatus; title: string; hint: string }[] = [
  { status: 'proposta', title: 'Proposte', hint: 'Da valutare' },
  { status: 'aperta', title: 'Iscrizioni aperte', hint: 'Chi viene?' },
  { status: 'chiusa', title: 'Gare con iscrizioni fatte', hint: 'Il direttivo ha iscritto gli atleti' },
  { status: 'conclusa', title: 'Concluse', hint: 'Risultati' },
]

export interface Race {
  id: string
  title: string
  date: string // AAAA-MM-GG
  time?: string
  place: string
  distances: string[] // es. ["10 km", "21 km"]
  kind: 'strada' | 'trail' | 'pista' | 'altro'
  url?: string
  fee?: string // es. "15 €"
  elevation?: number // dislivello positivo del percorso principale, in metri (D+)
  closesAt?: string // chiusura iscrizioni (AAAA-MM-GG)
  notes?: string
  status: RaceStatus
  proposedBy: string // Member.id, oppure "calendario" se trovata in automatico
  source?: 'podisti' | 'utmb' // gara trovata in automatico
  files?: Attachment[] // traccia GPX, regolamento…
  createdAt: number
}

/** Partecipazione di un atleta a una gara (races/{id}/entries/{memberId}) */
export interface Entry {
  id: string // = Member.id
  distance?: string
  registered?: boolean // iscrizione fatta dal direttivo
  paid?: boolean
  bib?: string // pettorale
  result?: string // tempo finale, es. "1:42:10"
  position?: string
  elevation?: number // D+ in metri del percorso fatto (se diverso da quello della gara)
  at: number
}

/** File allegato (PDF o traccia GPX) salvato in files/{id} */
export interface Attachment {
  id: string
  name: string
  size: number
}

export interface Comment {
  id: string
  by: string // Member.id
  text: string
  at: number
}

/** Allenamenti fissi della settimana (modello che si ripete) */
export interface TrainingTemplate {
  id: string
  weekday: number // 0 = domenica … 6 = sabato
  time: string
  end?: string
  place: string
  title: string
  focus: string
}

/** Una seduta: generata dal modello o creata a mano (uscite del weekend) */
export interface Session {
  id: string // per le settimanali: "<template>-<data>"
  date: string
  time: string // per le uscite: partenza da Ferrara
  end?: string
  place: string // per le uscite: luogo di partenza da Ferrara
  meetPlace?: string // uscite: ritrovo sul posto (dove parte l'allenamento)
  meetTime?: string // uscite: ora di partenza dell'allenamento sul posto
  title: string
  kind: 'settimanale' | 'weekend'
  type?: 'lungo lento' | 'collinare' | 'trail' | 'ripetute' | 'altro'
  distance?: string
  program?: string // programma della seduta
  files?: Attachment[] // PDF del programma, traccia GPX
  cancelled?: boolean
  templateId?: string
  createdAt: number
}

/** Presenza (sessions/{id}/attendance/{memberId}) */
export interface Attendance {
  id: string
  going: boolean
  done?: boolean // l'atleta l'ha fatto (spuntato dalla schermata Oggi)
  at: number
}

export interface BoardList {
  id: string
  title: string
  order: number
}
export interface BoardCard {
  id: string
  listId: string
  title: string
  desc?: string
  due?: string
  done?: boolean
  label?: 'urgente' | 'materiale' | 'trasferta' | 'soldi' | 'comunicazione'
  checklist?: { text: string; done: boolean }[]
  order: number
  createdAt: number
}

/** Chi entra nell'app (users/{uid}): collegato a un membro dell'anagrafica dopo l'approvazione */
export interface AppUser {
  id: string // uid dell'account
  email?: string
  name: string
  status: 'attesa' | 'attivo'
  memberId?: string
  role?: Role // copia del ruolo, letta dalle regole di sicurezza
  at: number
}

/** Avviso del direttivo (news/{id}) */
export interface News {
  id: string
  title: string
  text: string
  by: string // Member.id
  pinned?: boolean
  at: number
}

/** Foto profilo (avatars/{memberId}): JPEG piccolo salvato come testo (data URL) */
export interface Photo {
  id: string // = Member.id
  photo: string
  at: number
}

/** Sondaggio (polls/{id}); i voti in polls/{id}/votes/{memberId} */
export interface Poll {
  id: string
  question: string
  options: string[]
  multi?: boolean // più risposte possibili
  closesAt?: string // AAAA-MM-GG
  by: string
  at: number
}
export interface Vote {
  id: string // = Member.id
  choices: number[]
  at: number
}

/** Passaggi in auto per una gara o un'uscita (races|sessions/{id}/rides/{memberId}) */
export interface Ride {
  id: string // = Member.id
  kind: 'offro' | 'cerco'
  seats?: number // posti liberi, se offre
  from?: string // da dove parte
  note?: string
  at: number
}

/**
 * Una settimana di una scheda: le sedute (items) e, per ognuna, il giorno della settimana
 * (days[i]: 0 = lunedì … 6 = domenica; assente = giorno libero).
 */
export interface PlanWeek {
  title: string
  items: string[]
  days?: (number | null)[]
}

/** Programma di allenamento per obiettivo (plans/{id}); i progressi in plans/{id}/progress/{memberId} */
export interface Plan {
  id: string
  title: string
  objective?: string // es. "Mezza maratona"
  goal?: string // a chi è rivolto, indicazioni
  start?: string // lunedì della prima settimana (AAAA-MM-GG): dà le date alle sedute
  raceId?: string // gara obiettivo
  weeks: PlanWeek[]
  files?: Attachment[] // PDF delle settimane, tracce GPX
  by: string
  at: number
  updatedAt?: number
}
export interface PlanProgress {
  id: string // = Member.id
  done: string[] // "settimana-seduta", es. "0-2"
  at: number
}

export type AltKind = 'trail' | 'forza' | 'bici' | 'nuoto' | 'stretching' | 'altro'
/** Quello che l'atleta ha fatto al posto della seduta dell'allenatore */
export interface AltWorkout {
  kind: AltKind
  note?: string
  at: number
}

/** Allenamento personalizzato assegnato dall'allenatore a un atleta (assigned/{id}) */
export interface Assigned {
  id: string
  memberId: string // a chi è assegnato
  title: string
  objective?: string
  goal?: string
  start?: string // lunedì della prima settimana
  raceId?: string
  weeks: PlanWeek[]
  by: string // chi l'ha assegnato
  at: number
  done?: string[] // sedute fatte, "settimana-seduta"
  skipped?: string[] // sedute saltate (non contano come fatte)
  alt?: Record<string, AltWorkout> // sedute sostituite: al loro posto l'atleta ha fatto altro
  files?: Attachment[]
  feedback?: string // nota dell'atleta per l'allenatore
  updatedAt?: number
}

/** Approfondimento tecnico o sull'alimentazione (articles/{id}) */
export interface Article {
  id: string
  title: string
  category: 'tecnica' | 'alimentazione' | 'altro'
  text?: string
  links?: { label: string; url: string }[]
  files?: { id: string; name: string; size: number }[]
  by: string
  at: number
}

/** File (PDF) salvato nel database a pezzi: files/{id} + files/{id}/chunks/{n} */
export interface FileMeta {
  id: string
  name: string
  size: number
  type: string
  chunks: number
  by: string
  at: number
}
