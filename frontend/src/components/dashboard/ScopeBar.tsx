import { useState } from 'react'
import { useAuth } from '../../auth'
import { toast } from '../../lib/toast'
import { Icon } from '../Icon'
import type { BranchSummary } from '../stats'
import { Button, ErrorBox, Menu, Segmented } from '../ui'
import { setGroupView } from './brands'
import { AddBusinessModal } from './BusinessModals'
import { useEnterBrand } from './enterBrand'
import { PERIODS, type Period } from './data'
import { setOutletScope, type OutletScope } from './scope'

const SHORT: Record<string, string> = { today: 'Today', 7: '7 days', 30: '30 days', 90: '90 days' }

/**
 * The dashboard's switcher. Left: All brands or one brand (when there are
 * several), and that brand's outlets. Right: the period, Export and a "more"
 * menu (add outlet, add or remove a business). Names and ids come from
 * `auth/me` and `reports/dashboard` only.
 */
export function ScopeBar({ group, period, onPeriod, outlets, outlet, onAddOutlet, onRemoveBusiness, onExport }: {
  group: boolean
  period: Period
  onPeriod: (p: Period) => void
  /** Inside a brand: its outlets and which one is shown. */
  outlets?: BranchSummary[]
  outlet?: OutletScope
  onAddOutlet?: () => void
  onRemoveBusiness?: () => void
  onExport: () => Promise<void>
}) {
  const { me, offlineSession, selectBranch, canOrg } = useAuth()
  const { enter, busy, error } = useEnterBrand()
  const [addingBusiness, setAddingBusiness] = useState(false)
  const [exporting, setExporting] = useState(false)
  if (!me) return null
  const multi = me.businesses.length > 1
  const canAddBusiness = canOrg('branches.manage')

  const pickOutlet = (id: OutletScope) => {
    setOutletScope(id)
    // Like the top bar: the outlet shown becomes the active branch, so its till and report open from here.
    if (id !== 'all' && me.branches.some((b) => b.id === id)) void selectBranch(id)
  }
  const brandValue = group ? 'all' : String(me.active_org_id)
  const brandOptions: [string, string][] = [['all', 'All brands'], ...me.businesses.map((b): [string, string] => [String(b.id), busy === b.id ? 'Opening…' : b.name])]
  const manyOutlets = !group && outlets && outlets.length > 1

  return (
    <div className="scope-bar">
      <div className="scope-left">
        {multi && (
          <Segmented label="Brand" value={brandValue} options={brandOptions} onChange={(v) => {
            if (v === 'all') { setGroupView(true); return }
            if (offlineSession) { toast.warning('Opening another business needs a connection'); return }
            void enter(Number(v))
          }} />
        )}
        {manyOutlets && (outlets.length <= 5
          ? <Segmented size="sm" label="Outlet" value={String(outlet)} onChange={(v) => pickOutlet(v === 'all' ? 'all' : Number(v))}
              options={[['all', 'All outlets'], ...outlets.map((b): [string, string] => [String(b.branch_id), b.name])]} />
          : (
            <select className="scope-select" aria-label="Outlet" value={String(outlet)} onChange={(e) => pickOutlet(e.target.value === 'all' ? 'all' : Number(e.target.value))}>
              <option value="all">All outlets</option>
              {outlets.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.code} · {b.name}</option>)}
            </select>
          ))}
      </div>
      <div className="scope-right">
        <Segmented label="Period" value={period} onChange={onPeriod} options={PERIODS.map(([v]) => [v, SHORT[String(v)]])} />
        <Button busy={exporting} title={group ? 'One workbook: every brand combined, then each brand' : `Workbook for ${me.active_org_name ?? 'this business'}`}
          onClick={async () => {
            setExporting(true)
            try {
              await onExport()
              toast.success('Excel workbook downloaded')
            } catch (e) {
              toast.error('Export failed', { detail: (e as Error).message })
            } finally {
              setExporting(false)
            }
          }}><Icon name="download" size={15} /> Export</Button>
        {(onAddOutlet || canAddBusiness || onRemoveBusiness) && (
          <Menu label="More dashboard actions" align="right" buttonClass="btn btn-default btn-icon" chevron={false} button={<Icon name="more" size={18} className="icon-more" />}>
            {(close) => (
              <>
                {onAddOutlet && <button type="button" role="menuitem" className="menu-item" onClick={() => { close(); onAddOutlet() }}><span><Icon name="store" size={15} /> Add outlet…</span></button>}
                {canAddBusiness && <button type="button" role="menuitem" className="menu-item" onClick={() => { close(); setAddingBusiness(true) }}><span><Icon name="building" size={15} /> Add business…</span></button>}
                {onRemoveBusiness && <><div className="menu-sep" /><button type="button" role="menuitem" className="menu-item menu-danger" onClick={() => { close(); onRemoveBusiness() }}><span><Icon name="trash" size={15} /> Remove this business…</span></button></>}
              </>
            )}
          </Menu>
        )}
      </div>
      <ErrorBox error={error} />
      {addingBusiness && <AddBusinessModal onClose={() => setAddingBusiness(false)}
        onOpen={(id) => { setAddingBusiness(false); void enter(id) }} />}
    </div>
  )
}
