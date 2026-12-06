// PDF salvati nel database, divisi in pezzi (lo spazio file di Firebase richiederebbe il piano
// a pagamento). Un documento può contenere al massimo ~1 MB: usiamo pezzi da 700 KB di testo.
import { deleteDoc, fetchCol, isDemo, newId, setDoc } from '../data/store'
import type { FileMeta } from '../data/types'

export const MAX_SIZE = isDemo ? 1_000_000 : 5_000_000 // in prova i dati stanno nel telefono, che ha poco spazio
const CHUNK = 700_000

function toBase64(file: Blob): Promise<string> {
  return new Promise((ok, ko) => {
    const r = new FileReader()
    r.onload = () => ok(String(r.result).split(',')[1] ?? '')
    r.onerror = () => ko(r.error)
    r.readAsDataURL(file)
  })
}

/** Carica un PDF; onProgress da 0 a 1 */
export async function uploadFile(file: File, by: string, onProgress?: (p: number) => void) {
  if (file.size > MAX_SIZE) throw new Error(`"${file.name}" è troppo grande (massimo ${Math.round(MAX_SIZE / 1e6)} MB)`)
  const b64 = await toBase64(file)
  const id = newId()
  const n = Math.max(1, Math.ceil(b64.length / CHUNK))
  for (let i = 0; i < n; i++) {
    await setDoc(`files/${id}/chunks`, { id: String(i).padStart(3, '0'), data: b64.slice(i * CHUNK, (i + 1) * CHUNK) })
    onProgress?.((i + 1) / n)
  }
  const meta: FileMeta = { id, name: file.name, size: file.size, type: file.type || (isGpx(file.name) ? 'application/gpx+xml' : 'application/pdf'), chunks: n, by, at: Date.now() }
  await setDoc('files', meta)
  return meta
}

/** Ricompone il file dai pezzi salvati */
export async function loadBytes(id: string) {
  const chunks = (await fetchCol<{ id: string; data: string }>(`files/${id}/chunks`)).sort((a, b) => a.id.localeCompare(b.id))
  const bin = atob(chunks.map((c) => c.data).join(''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}
export const isGpx = (name: string) => name.toLowerCase().endsWith('.gpx')

/** Ricompone il file e lo apre (o lo scarica, se il telefono non sa aprirlo) */
export async function openFile(id: string, name: string, download = false) {
  const bytes = await loadBytes(id)
  const type = name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : isGpx(name) ? 'application/gpx+xml' : 'application/octet-stream'
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  // le tracce GPX si scaricano sempre: le apre l'app dell'orologio o delle mappe
  if (download || isGpx(name)) {
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
  } else window.open(url, '_blank')
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export const removeFile = (id: string) => deleteDoc('files', id)
export const fmtSize = (b: number) => (b > 1e6 ? `${(b / 1e6).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`)
