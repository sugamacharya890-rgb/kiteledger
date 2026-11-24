import { useState } from 'react'
import { useAuth } from '../../auth'
import { setGroupView } from './brands'
import { setOutletScope } from './scope'

/** Enter one business's dashboard: switch the session's business first, then show it. */
export function useEnterBrand() {
  const { me, selectBusiness } = useAuth()
  const [busy, setBusy] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const enter = async (id: number) => {
    setError(null)
    setBusy(id)
    try {
      if (id !== me?.active_org_id) await selectBusiness(id)
      setOutletScope('all')
      setGroupView(false)
    } catch (e) {
      setError((e as Error).message || 'Couldn\'t open that business. Check the connection and try again.')
    } finally {
      setBusy(null)
    }
  }
  return { enter, busy, error }
}
