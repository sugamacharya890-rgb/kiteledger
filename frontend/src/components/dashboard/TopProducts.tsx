import { Link } from 'react-router-dom'
import { npr } from '../../lib/money'
import { count, pct } from '../analytics'
import { EmptyState } from '../ui'
import type { Analytics } from './data'

/** Loading outline for a ranked bar list. */
export function SkeletonBars({ rows = 4 }: { rows?: number }) {
  return (
    <div className="ranked" aria-busy aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="ranked-row">
          <span className="ranked-label"><span className="skel skel-text" style={{ width: '70%' }} /><span className="skel skel-text" style={{ width: '45%' }} /></span>
          <span className="skel" style={{ height: 10, width: `${80 - i * 15}%` }} />
          <span />
        </div>
      ))}
    </div>
  )
}

/** Best sellers by revenue for the period: name and SKU, quantity, revenue, margin. */
export function TopProducts({ analytics, periodText, limit, brandOf }: {
  analytics: Pick<Analytics, 'top_products'> | null; periodText: string; limit: number
  /** All brands: which business a SKU belongs to. */
  brandOf?: (sku: string) => string | undefined
}) {
  const rows = analytics?.top_products.slice(0, limit) ?? []
  return (
    <section className="panel flush top-products-panel">
      <header className="panel-head pad"><h2>Top products</h2><span className="muted small">{periodText} · by revenue</span></header>
      {analytics && !rows.length ? (
        <EmptyState icon="tag" title="No sales in this period"
          action={<Link className="btn btn-default" to="/pos">Open the till</Link>}>
          Products show here, best seller first, once bills are issued.
        </EmptyState>
      ) : (
        <table className="table top-products">
          <thead><tr><th>Product</th><th className="num">Qty</th><th className="num">Revenue</th><th className="num">Margin</th></tr></thead>
          <tbody>
            {!analytics ? Array.from({ length: Math.min(limit, 5) }, (_, i) => (
              <tr key={i} className="skel-row"><td><span className="skel skel-text" style={{ width: '60%' }} /></td><td /><td><span className="skel skel-text" /></td><td /></tr>
            )) : rows.map((p, i) => (
              <tr key={p.sku} style={{ '--i': i } as React.CSSProperties}>
                <td><span className="tp-name">{p.name}</span><span className="tp-sku">{brandOf?.(p.sku) ? `${brandOf(p.sku)} · ` : ''}{p.sku}</span></td>
                <td className="num">{count(p.qty)}</td>
                <td className="num">{npr(p.revenue_paisa)}</td>
                <td className="num muted">{pct(p.margin_bp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}
