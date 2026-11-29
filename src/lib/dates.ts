// Date in formato AAAA-MM-GG (ora locale) e piccoli aiuti per mostrarle in italiano.

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
export const addDays = (d: Date, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}
export const today = () => iso(new Date())

/** Giorni da oggi (negativo = passato) */
export const daysFrom = (s: string) => Math.round((parse(s).getTime() - parse(today()).getTime()) / 86400e3)

const WD = ['dom', 'lun', 'mar', 'mer', 'gio', 'ven', 'sab']
const WD_LONG = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato']
const MO = ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic']

export const weekday = (s: string, long = false) => (long ? WD_LONG : WD)[parse(s).getDay()]
export const dayNum = (s: string) => parse(s).getDate()
export const month = (s: string) => MO[parse(s).getMonth()]
export const longDate = (s: string) => `${weekday(s, true)} ${dayNum(s)} ${month(s)}`

/** "oggi", "domani", "tra 5 giorni", "3 giorni fa" */
export function relDays(s: string) {
  const n = daysFrom(s)
  if (n === 0) return 'oggi'
  if (n === 1) return 'domani'
  if (n === -1) return 'ieri'
  return n > 0 ? `tra ${n} giorni` : `${-n} giorni fa`
}

export function timeAgo(t: number) {
  const m = Math.round((Date.now() - t) / 60e3)
  if (m < 1) return 'ora'
  if (m < 60) return `${m} min fa`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h fa`
  const g = Math.round(h / 24)
  return g === 1 ? 'ieri' : `${g} giorni fa`
}
