import { useState } from 'react'
import { useAuth } from '../../auth'
import { Icon } from '../Icon'
import type { BranchSummary } from '../stats'
import { Button, ErrorBox } from '../ui'
import { setGroupView } from './brands'
import { AddBusinessModal } from './BusinessModals'
import { useEnterBrand } from './enterBrand'
import type { Period } from './data'
import { setOutletScope, type OutletScope } from './scope'

const PERIOD_PILLS: [Period, string][] = [['today', 'Today'], [7, '7D'], [30, '30D'], [90, '90D']]

/**
 * The dashboard's only switcher (the top bar hides its menus on this page).
 * Left: All brands or one brand, and that brand's outlets when it has several.
 * Right: the period, Add outlet (inside a brand) and Export Excel.
 * Names and ids come from `auth/me` and `reports/dashboard` only.
 */
export function ScopeBar({ group, period, onPeriod, outlets, outlet, onAddOutlet, onExport }: {
  group: boolean
  period: Period
  onPeriod: (p: Period) => void
  /** Inside a brand: its outlets and which one is shown. */
  outlets?: BranchSummary[]
  outlet?: OutletScope
  onAddOutlet?: () => void
  onExport: () => Promise<void>
}) {
  const { me, offlineSession, selectBranch, canOrg } = useAuth()
  const { enter, busy, error } = useEnterBrand()
  const [addingBusiness, setAddingBusiness] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  if (!me) return null
  const multi = me.businesses.length > 1

  const pickOutlet = (id: OutletScope) => {
    setOutletScope(id)
    // Like the top bar: the outlet shown becomes the active branch, so its till and report open from here.
    if (id !== 'all' && me.branches.some((b) => b.id === id)) void selectBranch(id)
  }

  return (
    <div className="scope-bar">
      <div className="scope-main">
        <div className="scope-left">
          {multi && !group && (
            <button type="button" className="scope-back" onClick={() => setGroupView(true)}>
              <span aria-hidden>←</span> All brands
            </button>
          )}
          {multi && (
            <div className="outlet-pills" role="radiogroup" aria-label="Brand">
              {group && <button type="button" role="radio" className="opill" aria-checked>All brands</button>}
              {me.businesses.map((b) => {
                const on = !group && b.id === me.active_org_id
                const blocked = offlineSession && b.id !== me.active_org_id
                return (
                  <button key={b.id} type="button" role="radio" className="opill" aria-checked={on}
                    disabled={busy !== null || blocked} title={blocked ? 'Opening another business needs a connection' : b.code}
                    onClick={() => { if (!on) void enter(b.id) }}>
                    {busy === b.id ? '…' : b.name}
                  </button>
                )
              })}
            </div>
          )}
          {!multi && <span className="scope-title">{me.active_org_name}</span>}
          {canOrg('branches.manage') && (
            <button type="button" className="opill opill-add" onClick={() => setAddingBusiness(true)}><span aria-hidden>+</span> Add business</button>
          )}
        </div>
        <div className="scope-right">
          <span className="seg" role="radiogroup" aria-label="Period">
            {PERIOD_PILLS.map(([v, l]) => <button key={String(v)} type="button" role="radio" aria-checked={period === v} onClick={() => onPeriod(v)}>{l}</button>)}
          </span>
          {onAddOutlet && <Button onClick={onAddOutlet}><Icon name="plus" size={15} /> Add outlet</Button>}
          <Button kind="primary" busy={exporting} title={group ? 'One workbook: every brand combined, then each brand' : `Workbook for ${me.active_org_name ?? 'this business'}`}
            onClick={async () => {
              setExportError(null)
              setExporting(true)
              try {
                await onExport()
              } catch (e) {
                setExportError((e as Error).message)
              } finally {
                setExporting(false)
              }
            }}><Icon name="download" size={15} /> Export Excel</Button>
        </div>
      </div>
      {!group && outlets && outlets.length > 1 && (
        <div className="outlet-pills scope-outlets" role="radiogroup" aria-label="Outlet">
          <button type="button" role="radio" className="opill opill-sm" aria-checked={outlet === 'all'} onClick={() => pickOutlet('all')}>All outlets</button>
          {outlets.map((b) => (
            <button key={b.branch_id} type="button" role="radio" className="opill opill-sm" aria-checked={outlet === b.branch_id}
              title={b.code} onClick={() => pickOutlet(b.branch_id)}>{b.name}</button>
          ))}
        </div>
      )}
      <ErrorBox error={error ?? exportError} />
      {addingBusiness && <AddBusinessModal onClose={() => setAddingBusiness(false)}
        onOpen={(id) => { setAddingBusiness(false); void enter(id) }} />}
    </div>
  )
}
