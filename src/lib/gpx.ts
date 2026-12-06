// Tracce GPX: punti, distanza, dislivello e i dati per disegnare percorso e altimetria.

export interface Track {
  name?: string
  pts: { lat: number; lon: number; ele?: number; d: number }[] // d = km dall'inizio
  km: number
  up: number // D+ in metri
  down: number
  min?: number
  max?: number
}

const R = 6371
const rad = (x: number) => (x * Math.PI) / 180
function dist(a: { lat: number; lon: number }, b: { lat: number; lon: number }) {
  const dLat = rad(b.lat - a.lat)
  const dLon = rad(b.lon - a.lon)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

export function parseGpx(xml: string): Track | undefined {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) return undefined
  let nodes = [...doc.getElementsByTagName('trkpt')]
  if (!nodes.length) nodes = [...doc.getElementsByTagName('rtept')]
  if (nodes.length < 2) return undefined
  const pts: Track['pts'] = []
  let d = 0
  for (const n of nodes) {
    const lat = Number(n.getAttribute('lat'))
    const lon = Number(n.getAttribute('lon'))
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue
    const e = n.getElementsByTagName('ele')[0]?.textContent
    const ele = e != null && e.trim() !== '' ? Number(e) : undefined
    if (pts.length) d += dist(pts[pts.length - 1], { lat, lon })
    pts.push({ lat, lon, ele: Number.isFinite(ele) ? ele : undefined, d })
  }
  // dislivello: si conta solo quando la quota cambia di almeno 5 m (toglie il "rumore" del GPS)
  let up = 0
  let down = 0
  let ref: number | undefined
  let min: number | undefined
  let max: number | undefined
  for (const p of pts) {
    if (p.ele == null) continue
    min = min == null ? p.ele : Math.min(min, p.ele)
    max = max == null ? p.ele : Math.max(max, p.ele)
    if (ref == null) ref = p.ele
    else if (Math.abs(p.ele - ref) >= 5) {
      if (p.ele > ref) up += p.ele - ref
      else down += ref - p.ele
      ref = p.ele
    }
  }
  const name = doc.querySelector('trk > name, metadata > name, rte > name')?.textContent?.trim() || undefined
  return { name, pts, km: d, up: Math.round(up), down: Math.round(down), min, max }
}

/** Al massimo n punti, presi a distanza regolare (per disegnare veloce) */
export function thin<T>(list: T[], n: number) {
  if (list.length <= n) return list
  const step = (list.length - 1) / (n - 1)
  return Array.from({ length: n }, (_, i) => list[Math.round(i * step)])
}
