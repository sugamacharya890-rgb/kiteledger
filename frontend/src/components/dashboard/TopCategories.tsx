import { Link } from 'react-router-dom'
import { npr } from '../../lib/money'
import { nprCompact, pct, RankedBars } from '../analytics'
import { PageSkeleton } from '../ui'
import type { Analytics } from './data'

/**
 * Sales by product category for one business (Mode B). Read from
 * `reports/analytics` → `categories`, which the server ranks by revenue and
 * folds past seven into "Other (n)". (Brands themselves are businesses: they
 * are compared on the All brands view.)
 */
export function TopCategories({ analytics, periodText, canEditCatalog }: { analytics: Analytics | null; periodText: string; canEditCatalog: boolean }) {
  const rows = analytics?.categories ?? []
  const total = rows.reduce((a, c) => a + c.revenue_paisa, 0)
  const onlyUncategorised = rows.length === 1 && rows[0].category === 'Uncategorised'
  return (
    <section className="panel top-categories">
      <header className="panel-head"><h2>Top categories</h2><span className="muted small">{periodText}</span></header>
      {!analytics ? <PageSkeleton rows={4} />
        : !rows.length ? (
          <p className="brands-empty">No sales in this period yet. Categories show here, ranked by revenue, once bills are issued.</p>
        ) : (
          <>
            <RankedBars label="Revenue by category" rows={rows.map((c) => ({
              key: c.category, label: c.category,
              sub: total ? `${((c.revenue_paisa / total) * 100).toFixed(1)}% of sales` : undefined,
              value: c.revenue_paisa, display: nprCompact(c.revenue_paisa),
              note: <span className="muted small" title={`Gross profit ${npr(c.profit_paisa)}`}>{pct(c.margin_bp)}</span>,
            }))} />
            <p className="muted small brands-foot">
              {onlyUncategorised
                ? <>Products have no category yet. Give products a category {canEditCatalog ? <Link to="/products">in Products</Link> : 'in Products'} to rank them here.</>
                : 'Share of sales · margin on the right'}
            </p>
          </>
        )}
    </section>
  )
}
