// Meteo previsto per gare e uscite, da Open-Meteo (gratuito, senza chiave).
// Si manda solo il nome del luogo e la data: nessun dato delle persone.

const GEO_KEY = 'naturun-geo'
const geoCache: Record<string, [number, number] | null> = JSON.parse(localStorage.getItem(GEO_KEY) ?? '{}')

/** "Campo scuola, Ferrara" → prova il testo intero, poi le parti separate da virgole */
async function geocode(place: string): Promise<[number, number] | null> {
  const key = place.trim().toLowerCase()
  if (key in geoCache) return geoCache[key]
  const parts = place.split(/[,(]/).map((p) => p.replace(/[)]/g, '').trim()).filter((p) => p.length > 2)
  const tries = [...new Set([place.trim(), ...parts.reverse()])]
  let found: [number, number] | null = null
  for (const q of tries) {
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=1&language=it`).then((x) => x.json()).catch(() => null)
    const g = r?.results?.[0]
    if (g) {
      found = [g.latitude, g.longitude]
      break
    }
  }
  geoCache[key] = found
  localStorage.setItem(GEO_KEY, JSON.stringify(geoCache))
  return found
}

const CODES: [number[], string][] = [
  [[0], 'sereno'],
  [[1, 2], 'poco nuvoloso'],
  [[3], 'nuvoloso'],
  [[45, 48], 'nebbia'],
  [[51, 53, 55, 56, 57], 'pioviggine'],
  [[61, 63, 66, 80, 81], 'pioggia'],
  [[65, 67, 82], 'pioggia forte'],
  [[71, 73, 75, 77, 85, 86], 'neve'],
  [[95, 96, 99], 'temporale'],
]
const describe = (c: number) => CODES.find(([list]) => list.includes(c))?.[1] ?? '—'

export interface Forecast {
  text: string
  temp: number
  rain: number // probabilità di pioggia %
  wind: number // km/h
  min: number
  max: number
}

/** Previsione per il giorno e l'ora dell'evento (fino a 10 giorni avanti) */
export async function forecast(place: string, date: string, time = '09:00'): Promise<Forecast | null> {
  const pos = await geocode(place)
  if (!pos) return null
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${pos[0]}&longitude=${pos[1]}` +
    `&hourly=temperature_2m,precipitation_probability,weather_code,wind_speed_10m&daily=temperature_2m_min,temperature_2m_max` +
    `&timezone=Europe%2FRome&start_date=${date}&end_date=${date}`
  const r = await fetch(url).then((x) => x.json()).catch(() => null)
  if (!r?.hourly?.time) return null
  const hour = Math.min(23, Math.max(0, Number(time.slice(0, 2)) || 9))
  const i = r.hourly.time.findIndex((t: string) => t.endsWith(`T${String(hour).padStart(2, '0')}:00`))
  if (i < 0) return null
  return {
    text: describe(r.hourly.weather_code[i]),
    temp: Math.round(r.hourly.temperature_2m[i]),
    rain: r.hourly.precipitation_probability[i] ?? 0,
    wind: Math.round(r.hourly.wind_speed_10m[i]),
    min: Math.round(r.daily.temperature_2m_min[0]),
    max: Math.round(r.daily.temperature_2m_max[0]),
  }
}
