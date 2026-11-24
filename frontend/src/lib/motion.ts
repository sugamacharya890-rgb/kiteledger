import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'
function subscribe(cb: () => void) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mq = window.matchMedia(QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => typeof window !== 'undefined' && !!window.matchMedia?.(QUERY).matches, () => false)
}

/** Where a count-up is at time ``t`` (0..1) going from ``from`` to ``to``: ease-out cubic, whole units only. */
export function countAt(from: number, to: number, t: number): number {
  const k = t >= 1 ? 1 : 1 - (1 - Math.max(0, t)) ** 3
  return Math.round(from + (to - from) * k)
}
