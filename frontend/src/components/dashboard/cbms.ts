import { useEffect, useState } from 'react'
import { api } from '../../lib/api'

export type CbmsState = 'live' | 'standby' | 'paused'

/** One request per business, shared by the header pill and the dashboard card. */
const cache = new Map<number, Promise<CbmsState | null>>()

function load(orgId: number): Promise<CbmsState | null> {
  if (!cache.has(orgId)) {
    cache.set(orgId, api<{ cbms_enabled: boolean; cbms_paused_reason: string }>('compliance/settings')
      .then((s) => (!s.cbms_enabled ? 'standby' : s.cbms_paused_reason ? 'paused' : 'live') as CbmsState)
      .catch(() => { cache.delete(orgId); return null }))
  }
  return cache.get(orgId)!
}

/** IRD CBMS posting state of the active business. `compliance/settings` needs branches.manage, so others get null. */
export function useCbmsState(orgId: number | null | undefined, allowed: boolean): CbmsState | null {
  const [state, setState] = useState<CbmsState | null>(null)
  useEffect(() => {
    if (!allowed || !orgId) return
    let cancelled = false
    load(orgId).then((s) => { if (!cancelled) setState(s) })
    return () => { cancelled = true }
  }, [orgId, allowed])
  return allowed && orgId ? state : null
}

export const CBMS_LABEL: Record<CbmsState, string> = { live: 'Live', standby: 'Standby', paused: 'Paused' }
