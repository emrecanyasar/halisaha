import { useSyncExternalStore } from 'react'

/** Yeni tasarımın renk teması: koyu (varsayılan) ya da açık (beyaz zemin). Bu cihazda saklanır. */
export type ThemeMode = 'dark' | 'light'

const KEY = 'halisaha:tema'
const listeners = new Set<() => void>()

export function getTheme(): ThemeMode {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

export function setTheme(mode: ThemeMode) {
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    /* depolama kapalıysa (gizli sekme vb.) tercih kaydedilmez */
  }
  listeners.forEach((l) => l())
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  const onStorage = (e: StorageEvent) => e.key === KEY && cb()
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

export function useTheme(): ThemeMode {
  return useSyncExternalStore(subscribe, getTheme, () => 'dark')
}
