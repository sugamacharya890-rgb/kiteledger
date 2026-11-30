/**
 * Appearance: light, dark or follow the system. Stored on this device and
 * applied to <html data-theme> before the first paint (main.tsx), so nothing
 * flashes. "system" follows the OS live.
 */
import { useSyncExternalStore } from 'react'

export type Appearance = 'light' | 'dark' | 'system'
const KEY = 'kl.appearance'
const LEGACY_KEY = 'kl.theme' // the old sign-in screen's own switch
const media = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null)

export function readAppearance(): Appearance {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
    return localStorage.getItem(LEGACY_KEY) === 'dark' ? 'dark' : 'system'
  } catch {
    return 'system'
  }
}

export const resolve = (a: Appearance): 'light' | 'dark' => (a === 'system' ? (media()?.matches ? 'dark' : 'light') : a)

const listeners = new Set<() => void>()
function apply() {
  const theme = resolve(readAppearance())
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#161618' : '#f5f5f7')
  listeners.forEach((l) => l())
}

export function setAppearance(a: Appearance) {
  try {
    localStorage.setItem(KEY, a)
    localStorage.removeItem(LEGACY_KEY)
  } catch {
    /* not remembered; still applied for this visit */
  }
  apply()
}

/** Call once at startup. */
export function initAppearance() {
  apply()
  media()?.addEventListener('change', () => { if (readAppearance() === 'system') apply() })
}

export function useAppearance(): [Appearance, 'light' | 'dark'] {
  const a = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb) }, readAppearance, () => 'system' as Appearance)
  return [a, resolve(a)]
}
