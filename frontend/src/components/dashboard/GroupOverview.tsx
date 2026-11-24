import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth'
import { npr } from '../../lib/money'
import { count, nprCompact, pct, RankedBars, TrendChart } from '../analytics'
import { Badge, ErrorBox, PageSkeleton } from '../ui'
import { allSummaries, brandFigures, combineAnalytics, exportGroupWorkbook, loadBrands, type BrandData, type BrandFigures } from './brands'
import { periodDays, periodLabel, type Period } from './data'
import { useEnterBrand } from './enterBrand'
import { KpiGrid } from './KpiGrid'
import { LowStockCard } from './LowStockCard'
import { ShareBlocks } from './ShareBlocks'
import { ScopeBar } from './ScopeBar'
import { DashboardSkeleton } from './Skeleton'
import { loadToday } from './today'

function Health({ f }: { f: BrandFigures }) {
  if (f.issues) return <Badge tone="bad">{f.issues} to check</Badge>
  if (f.low + f.out) return <Badge tone="warn">{f.out ? `${f.out} out · ` : ''}{f.low} low</Badge>
  return <span className="muted small">Healthy</span>
}

/**
 * Mode A: every brand (business) the owner works for, combined. The four KPI
 * cards add up integer paisa from each business; then the brands ranked, and a
 * card per brand that opens its own dashboard.
 */
export function GroupOverview({ period, onPeriod }: { period: Period; onPeriod: (p: Period) => void }) {
  const { me } = useAuth()
  const businesses = useMemo(() => me?.businesses ?? [], [me?.businesses])
  const days = periodDays(period)
  const key = `${businesses.map((b) => b.id).join(',')}:${days}`
  const [loaded, setLoaded] = useState<{ key: string; brands: BrandData[] } | null>(null)
  const { enter, busy, error: enterError } = useEnterBrand()
  useEffect(() => {
    let cancelled = false
    loadBrands(businesses, days).then((brands) => { if (!cancelled) setLoaded({ key, brands }) })
    return () => { cancelled = true }
  }, [businesses, days, key])

  if (!loaded) return <DashboardSkeleton />
  // A new period keeps the brand cards but shows the figures as loading, never last period's numbers.
  const fresh = loaded.key === key
  const brands = loaded.brands
  const readable = brands.filter((b) => b.analytics && b.dashboard)
  const combined = fresh ? combineAnalytics(brands, days) : null
  const summaries = allSummaries(brands)
  const figures = new Map(brands.map((b) => [b.business.id, fresh ? brandFigures(b, period) : null]))
  const ranked = readable.map((b) => ({ b, f: figures.get(b.business.id) })).filter((r): r is { b: BrandData; f: BrandFigures } => !!r.f)
    .sort((x, y) => y.f.revenue - x.f.revenue)
  const totalRevenue = ranked.reduce((a, r) => a + r.f.revenue, 0)
  const unreadable = brands.filter((b) => b.error)
  const periodText = periodLabel(period === 'today' ? 7 : period)

  return (
    <div className="dash dash-enter">
      <header className="dash-head">
        <h1>All brands</h1>
        <p className="dash-sub">{readable.length} brand{readable.length === 1 ? '' : 's'} · {summaries.length} outlet{summaries.length === 1 ? '' : 's'} · {periodLabel(period)} · combined</p>
      </header>

      <ScopeBar group period={period} onPeriod={onPeriod} onExport={async () => exportGroupWorkbook(brands, days, await loadToday())} />
      <ErrorBox error={enterError} />
      {unreadable.length > 0 && (
        <p className="alert alert-warn">
          Not included: {unreadable.map((b) => b.business.name).join(', ')}. {unreadable.length === 1 ? 'It needs' : 'They need'} the business dashboard
          permission there, and a connection.
        </p>
      )}

      <KpiGrid period={period} analytics={combined} summaries={summaries} cbms={null} />

      <div className="dash-analytics">
        <section className="panel">
          <header className="panel-head"><h2>Top performing brands</h2><span className="muted small">{periodLabel(period)} · by revenue</span></header>
          {!fresh ? <PageSkeleton rows={4} /> : totalRevenue === 0 ? (
            <p className="brands-empty">No sales in this period yet. Brands are ranked here by revenue once bills are issued.</p>
          ) : (
            <>
            <ShareBlocks parts={ranked.map(({ b, f }, i) => ({ key: String(b.business.id), label: b.business.name, value: f.revenue, slot: (i % 5) + 1 }))}
              onSelect={(key) => void enter(Number(key))} />
            <RankedBars label="Revenue by brand" rows={ranked.map(({ b, f }) => ({
              key: String(b.business.id), label: b.business.name,
              sub: `${((f.revenue / totalRevenue) * 100).toFixed(1)}% · ${count(f.invoices)} bills${f.margin == null ? '' : ` · ${pct(f.margin)} margin`}`,
              value: f.revenue, display: nprCompact(f.revenue), note: <Health f={f} />,
              onSelect: () => void enter(b.business.id),
            }))} />
            </>
          )}
        </section>
        <section className="panel">
          <header className="panel-head"><h2>Revenue, all brands</h2><span className="muted small">{periodText} vs the period before</span></header>
          {combined
            ? <TrendChart title="Revenue per day, all brands" seriesLabel="Revenue" previousLabel="Previous period" format={npr} axisFormat={nprCompact}
                points={combined.daily.map((d) => ({ date: d.date, value: d.revenue_paisa, previous: d.previous_revenue_paisa, extra: [['Bills', count(d.transactions)]] }))} />
            : <PageSkeleton rows={4} />}
        </section>
      </div>

      <section className="brand-grid" aria-label="Brands">
        {brands.map((b) => {
          const f = figures.get(b.business.id)
          return (
            <button key={b.business.id} type="button" className="brand-card" disabled={busy !== null || !!b.error}
              title={b.error ?? `Open the ${b.business.name} dashboard`} onClick={() => void enter(b.business.id)}>
              <span className="brand-card-head">
                <strong>{b.business.name}</strong>
                <span className="muted small">{busy === b.business.id ? 'Opening…' : b.dashboard ? `${b.dashboard.branches.length} outlet${b.dashboard.branches.length === 1 ? '' : 's'}` : 'No access'}</span>
              </span>
              {b.error ? <span className="muted small">{b.error}</span> : (
                <>
                  <span className="brand-card-fig fig">{f ? npr(f.revenue) : '…'}</span>
                  <span className="muted small">{period === 'today' ? 'Today' : periodLabel(period)}{f ? ` · ${count(f.invoices)} bills` : ''}</span>
                  <dl className="brand-card-rows">
                    <div><dt>Gross profit</dt><dd className="fig">{f ? npr(f.profit) : '…'}{f?.margin != null && <span className="muted"> · {pct(f.margin)}</span>}</dd></div>
                    <div><dt>Inventory</dt><dd className="fig">{f ? npr(f.inventory) : '…'}</dd></div>
                    <div><dt>Stock</dt><dd>{f ? <Health f={f} /> : '…'}</dd></div>
                  </dl>
                  <span className="brand-card-open">Open dashboard <span aria-hidden>→</span></span>
                </>
              )}
            </button>
          )
        })}
      </section>

      <div className="dash-ops">
        <LowStockCard onEnterBrand={enter}
          rows={readable.flatMap((b) => b.dashboard!.low_stock.map((r) => ({ ...r, brand: { id: b.business.id, name: b.business.name } })))} />
        <section className="panel dash-products">
          <header className="panel-head"><h2>Top products, all brands</h2><span className="muted small">{periodText}</span></header>
          <table className="table top-products">
            <thead><tr><th>Product</th><th className="num">Qty</th><th className="num">Revenue (Rs)</th><th className="num">Margin</th></tr></thead>
            <tbody>
              {combined?.top_products.slice(0, 8).map((p) => (
                <tr key={p.sku}>
                  <td><span className="tp-name">{p.name}</span><span className="tp-sku">{p.sku}</span></td>
                  <td className="num">{count(p.qty)}</td>
                  <td className="num">{npr(p.revenue_paisa).replace(/^Rs /, '')}</td>
                  <td className="num">{pct(p.margin_bp)}</td>
                </tr>
              ))}
              {combined && !combined.top_products.length && <tr><td colSpan={4} className="empty">No sales in this period</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  )
}
