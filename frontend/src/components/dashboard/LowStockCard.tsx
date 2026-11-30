import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth'
import { count } from '../analytics'
import { Icon } from '../Icon'

export interface LowRow { branch: string; sku: string; name: string; on_hand: number; reorder_point: number; reorder_qty: number; kind?: 'low' | 'out'; brand?: { id: number; name: string } }

/**
 * Stocked items that are low (at or below their reorder point) or out (nothing
 * on hand), worst first; the title counts both, as the server sends them
 * (reporting.queries.low_stock_alerts). Products never stocked at an outlet
 * aren't alerts. Each row is drawn each drawn as on-hand
 * against the reorder point. Links open Stock or Purchasing at that outlet:
 * inside a brand the outlet becomes the active branch first; on All brands
 * ``onEnterBrand`` opens that business before going there.
 */
export function LowStockCard({ rows, onEnterBrand, limit = 6 }: {
  rows: LowRow[]; onEnterBrand?: (id: number) => Promise<void>; limit?: number
}) {
  const { me, selectBranch } = useAuth()
  const navigate = useNavigate()
  const sorted = [...rows].sort((a, b) => a.on_hand / Math.max(1, a.reorder_point) - b.on_hand / Math.max(1, b.reorder_point))
  const shown = sorted.slice(0, limit)
  const outletOf = (code: string) => me?.branches.find((b) => b.code === code)
  const canHere = (code: string, perm: string) => !!outletOf(code)?.permissions.includes(perm)

  const go = async (r: LowRow, path: string) => {
    if (r.brand && r.brand.id !== me?.active_org_id && onEnterBrand) {
      await onEnterBrand(r.brand.id)
      navigate(path)
      return
    }
    const outlet = outletOf(r.branch)
    if (outlet) await selectBranch(outlet.id)
    navigate(path)
  }

  return (
    <section className="panel low-stock" aria-labelledby="low-stock-title">
      <header className="panel-head">
        <h2 id="low-stock-title">Low or out of stock <span className="muted fig">{rows.length}</span></h2>
        {rows.length > limit && <span className="muted small">Worst {limit} shown</span>}
      </header>
      {!rows.length ? (
        <p className="low-clear"><Icon name="check" size={16} /> Every stocked item is above its reorder point.</p>
      ) : (
        <ul className="low-list">
          {shown.map((r) => {
            const ratio = r.reorder_point > 0 ? Math.min(1, Math.max(0, r.on_hand / r.reorder_point)) : 0
            // Links are offered only where this person can open them; on All brands the outlet's
            // permissions aren't known until that business is opened, so the page itself decides.
            const other = !!r.brand && r.brand.id !== me?.active_org_id
            return (
              <li key={`${r.brand?.id ?? ''}:${r.branch}:${r.sku}`}>
                <div className="low-main">
                  <span className="low-name">{r.name}</span>
                  <span className="muted small">{r.brand ? `${r.brand.name} · ` : ''}{r.branch} · {r.sku} · {(r.kind ?? (r.on_hand <= 0 ? 'out' : 'low')) === 'out' ? <span className="text-bad">Out</span> : <span className="text-warn">Low</span>}</span>
                </div>
                <div className="low-bar" role="img" aria-label={`${count(r.on_hand)} on hand, reorder at ${count(r.reorder_point)}`}>
                  <span className={r.on_hand <= 0 ? 'is-out' : ''} style={{ transform: `scaleX(${ratio})` }} />
                </div>
                <span className="low-fig fig">{count(r.on_hand)}<span className="muted"> / {count(r.reorder_point)}</span></span>
                <span className="low-actions">
                  {(other || canHere(r.branch, 'inventory.view')) && <button type="button" className="link small" onClick={() => void go(r, '/inventory')}>Stock</button>}
                  {(other || canHere(r.branch, 'purchasing.manage')) && <button type="button" className="link small" onClick={() => void go(r, '/purchasing')}>Order {count(r.reorder_qty)}</button>}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
