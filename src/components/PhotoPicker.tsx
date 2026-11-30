import { Camera, Trash2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { deleteDoc, setDoc } from '../data/store'
import type { Photo } from '../data/types'
import { Avatar, usePhotos } from './ui'

/** Ritaglia al centro un quadrato e lo rimpicciolisce: resta sui 15-25 KB, sta comodo nel database */
async function squareJpeg(file: File, side = 256): Promise<string> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(bmp.width, bmp.height)
  const c = document.createElement('canvas')
  c.width = c.height = side
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, side, side)
  bmp.close()
  for (const q of [0.82, 0.7, 0.55]) {
    const url = c.toDataURL('image/jpeg', q)
    if (url.length < 55000) return url
  }
  return c.toDataURL('image/jpeg', 0.4)
}

/** La propria foto profilo: tocca per cambiarla */
export function PhotoPicker({ id, name }: { id: string; name: string }) {
  const input = useRef<HTMLInputElement>(null)
  const has = !!usePhotos()(id)
  const [busy, setBusy] = useState(false)
  const pick = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try {
      await setDoc<Photo>('avatars', { id, photo: await squareJpeg(f), at: Date.now() })
    } catch {
      window.dispatchEvent(new CustomEvent('naturun-error', { detail: 'Non riesco a leggere questa foto: provane un’altra.' }))
    }
    setBusy(false)
    if (input.current) input.current.value = ''
  }
  return (
    <div className="photo-pick">
      <button className={`photo-btn ${busy ? 'busy' : ''}`} onClick={() => input.current?.click()} aria-label={has ? 'Cambia la foto profilo' : 'Aggiungi una foto profilo'}>
        <Avatar id={id} name={name} size={72} />
        <span className="cam">
          <Camera />
        </span>
      </button>
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {has && (
        <button className="link danger small" onClick={() => confirm('Togliere la foto profilo?') && deleteDoc('avatars', id)}>
          <Trash2 /> Togli foto
        </button>
      )}
    </div>
  )
}
