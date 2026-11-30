// Installazione dell'app sul telefono: su Android/Chrome il browser ci avvisa quando si può
// installare (evento beforeinstallprompt) e noi mostriamo un pulsante.
import { useSyncExternalStore } from 'react'

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: PromptEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as PromptEvent
  emit()
})
window.addEventListener('appinstalled', () => {
  deferred = null
  emit()
})

export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
export const useCanInstall = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => !!deferred,
  )
export async function install() {
  if (!deferred) return false
  await deferred.prompt()
  const { outcome } = await deferred.userChoice
  deferred = null
  emit()
  return outcome === 'accepted'
}

/** Che telefono/browser è, per dare le istruzioni giuste */
export function platform() {
  const ua = navigator.userAgent
  if (/iPhone|iPad|iPod/.test(ua)) return /CriOS|FxiOS|EdgiOS|GSA|FBAN|FBAV|Instagram/.test(ua) ? 'ios-altro' : 'ios-safari'
  if (/; wv\)|FBAN|FBAV|Instagram|WhatsApp/.test(ua)) return 'android-app' // aperta dentro un'altra app
  if (/SamsungBrowser/.test(ua)) return 'android-samsung'
  if (/MiuiBrowser|XiaoMi/.test(ua)) return 'android-miui' // browser di Xiaomi: non installa le app web
  if (/Android/.test(ua)) return 'android-chrome'
  return 'pc'
}
