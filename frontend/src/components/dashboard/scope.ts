import { useSyncExternalStore } from 'react'

/**
 * What the owner's dashboard looks at: every outlet ("all") or one branch id.
 * A view filter only: the branch the till, stock and reports use is still the
 * active branch in auth (`selectBranch`), so branch pages always have one.
 */
export type OutletScope = 'all' | number

const KEY = 'kl.outletScope'
let scope: OutletScope = read()
const listeners = new Set<() => void>()

function read(): OutletScope {
  try {
    const v = localStorage.getItem(KEY)
    return v && /^\d+$/.test(v) ? Number(v) : 'all'
  } catch {
    return 'all'
  }
}

export function setOutletScope(next: OutletScope) {
  scope = next
  try {
    localStorage.setItem(KEY, String(next))
  } catch {
    /* not remembered; still applied for this visit */
  }
  listeners.forEach((l) => l())
}

export function useOutletScope(): OutletScope {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => scope)
}
