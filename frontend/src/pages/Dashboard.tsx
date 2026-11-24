import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { count, nprCompact, pct, TrendChart } from '../components/analytics'
import { useCbmsState } from '../components/dashboard/cbms'
import { exportWorkbook, loadAnalytics, periodDays, periodLabel, type Analytics, type DashboardData, type Period } from '../components/dashboard/data'
import { KpiGrid } from '../components/dashboard/KpiGrid'
import { RemoveBusinessModal } from '../components/dashboard/BusinessModals'
import { AddOutletModal } from '../components/dashboard/OutletModals'
import { LowStockCard } from '../components/dashboard/LowStockCard'
import { OutletWorkbench } from '../components/dashboard/OutletWorkbench'
import { ScopeBar } from '../components/dashboard/ScopeBar'
import { TopCategories } from '../components/dashboard/TopCategories'
import { GroupOverview } from '../components/dashboard/GroupOverview'
import { useGroupView } from '../components/dashboard/brands'
import { useOutletScope } from '../components/dashboard/scope'
import { SetupPill } from '../components/dashboard/SetupBanner'
import { DashboardSkeleton } from '../components/dashboard/Skeleton'
import SalesAnalytics from '../components/SalesAnalytics'
import { ReportTables } from '../components/stats'
import { TurnoverMeter } from '../components/TurnoverMeter'
import { Badge, Button, ErrorBox, fmtDate, PageSkeleton, useLoad } from '../components/ui'
import { api } from '../lib/api'
import { npr } from '../lib/money'

/**
 * The owner's home. Someone in several businesses starts on Mode A, every brand
 * combined (GroupOverview); a brand card or pill opens Mode B, that business's
 * own dashboard (below). With one business, Mode B is all there is.
 */
export default function Dashboard() {
  const { me } = useAuth()
  const group = useGroupView()
  const [period, setPeriod] = useState<Period>(7)
  const multi = (me?.businesses.length ?? 0) > 1
  return multi && group
    ? <GroupOverview period={period} onPeriod={setPeriod} />
    : <BrandDashboard period={period} onPeriod={setPeriod} />
}

/** Mode B: one business (the active one), all its outlets or one. */
function BrandDashboard({ period, onPeriod }: { period: Period; onPeriod: (p: Period) => void }) {
  const { me, canOrg, refresh } = useAuth()
  const scope = useOutletScope()
  const [inspect, setInspect] = useState<number | null>(typeof scope === 'number' ? scope : null)
  const [adding, setAdding] = useState(false)
  const [removingBusiness, setRemovingBusiness] = useState(false)
  const [more, setMore] = useState(false)
  const dash = useLoad(() => api<DashboardData>('reports/dashboard'), [me?.active_org_id])
  const data = dash.data
  // A scope pointing at a branch that isn't in this business (switched business) means "all".
  const inScope = typeof scope === 'number' && data?.branches.some((b) => b.branch_id === scope) ? scope : 'all'
  const days = periodDays(period)
  // Figures belong to the period and outlets they were asked for: a stale answer
  // shows as a loading outline, never as the new period's numbers.
  const key = `${me?.active_org_id}:${days}:${inScope}`
  const [loaded, setLoaded] = useState<{ key: string; data: Analytics } | null>(null)
  const [analyticsError, setAnalyticsError] = useState<string | null>(null)
  useEffect(() => {
    let cancelled = false
    loadAnalytics(days, inScope)
      .then((a) => { if (!cancelled) { setLoaded({ key, data: a }); setAnalyticsError(null) } })
      .catch((e) => { if (!cancelled) setAnalyticsError((e as Error).message) })
    return () => { cancelled = true }
  }, [days, inScope, key])
  const analytics = loaded?.key === key ? loaded.data : null
  const canManage = canOrg('branches.manage')
  const cbms = useCbmsState(me?.active_org_id, canManage)
  // The header's outlet picker moves the inspector too (adjusted while rendering, not in an effect).
  const [seenScope, setSeenScope] = useState(scope)
  if (seenScope !== scope) {
    setSeenScope(scope)
    if (typeof scope === 'number') setInspect(scope)
  }

  if (dash.error) return <ErrorBox error={dash.error} />
  if (!data) return <DashboardSkeleton />

  const activeBusiness = me?.businesses.find((b) => b.id === me.active_org_id)
  const summaries = inScope === 'all' ? data.branches : data.branches.filter((b) => b.branch_id === inScope)
  const scopeName = inScope === 'all' ? `All outlets · ${data.branches.length} outlet${data.branches.length === 1 ? '' : 's'}` : `${summaries[0].code} · ${summaries[0].name}`
  const lists = inScope === 'all' ? data : {
    ...data,
    low_stock: data.low_stock.filter((r) => r.branch === summaries[0].code),
    slow_movers: data.slow_movers.filter((r) => r.branch === summaries[0].code),
    stock_conflicts: data.stock_conflicts.filter((r) => r.branch__code === summaries[0].code),
  }

  return (
    <div className="dash dash-enter" key={me?.active_org_id ?? 0}>
      <header className="dash-head">
        <div>
          <h1>{me?.active_org_name ?? 'Dashboard'}</h1>
          <p className="dash-sub">{scopeName} · {periodLabel(period)} · each outlet's local day</p>
        </div>
        <span className="dash-head-actions">
          <SetupPill />
          {canManage && activeBusiness && <Button kind="ghost" onClick={() => setRemovingBusiness(true)}>Remove business…</Button>}
        </span>
      </header>

      <ScopeBar group={false} period={period} onPeriod={onPeriod} outlets={data.branches} outlet={inScope}
        onAddOutlet={canManage ? () => setAdding(true) : undefined}
        onExport={() => exportWorkbook({ orgName: me?.active_org_name ?? 'business', days, branch: inScope, businessWide: true })} />

      <KpiGrid period={period} analytics={analytics} summaries={summaries} cbms={cbms} />
      <ErrorBox error={analyticsError} />

      <OutletWorkbench data={data} selected={inspect} onSelect={setInspect} orgName={me?.active_org_name ?? 'business'} canManage={canManage} />

      <div className="dash-analytics">
        <section className="panel">
          <header className="panel-head"><h2>Revenue</h2><span className="muted small">{periodLabel(period === 'today' ? 7 : period)} vs the period before</span></header>
          {analytics
            ? <TrendChart title="Revenue per day" seriesLabel="Revenue" previousLabel="Previous period" format={npr} axisFormat={nprCompact}
                points={analytics.daily.map((d) => ({ date: d.date, value: d.revenue_paisa, previous: d.previous_revenue_paisa, extra: [['Bills', count(d.transactions)]] }))} />
            : <PageSkeleton rows={4} />}
        </section>
        <TopCategories analytics={analytics} periodText={periodLabel(period === 'today' ? 7 : period)} canEditCatalog={canOrg('catalog.manage')} />
      </div>
      <div className="dash-ops">
        <LowStockCard rows={lists.low_stock} />
        <section className="panel dash-products">
          <header className="panel-head"><h2>Top products</h2><span className="muted small">{periodLabel(period === 'today' ? 7 : period)}</span></header>
          <table className="table top-products">
            <thead><tr><th>Product</th><th className="num">Qty</th><th className="num">Revenue (Rs)</th><th className="num">Margin</th></tr></thead>
            <tbody>
              {analytics?.top_products.slice(0, 8).map((p) => (
                <tr key={p.product_id}>
                  <td><span className="tp-name">{p.name}</span><span className="tp-sku">{p.sku}</span></td>
                  <td className="num">{count(p.qty)}</td>
                  <td className="num">{npr(p.revenue_paisa).replace(/^Rs /, '')}</td>
                  <td className="num">{pct(p.margin_bp)}</td>
                </tr>
              ))}
              {analytics && !analytics.top_products.length && <tr><td colSpan={4} className="empty">No sales in this period</td></tr>}
            </tbody>
          </table>
        </section>
      </div>

      <details className="dash-more" open={more} onToggle={(e) => setMore((e.target as HTMLDetailsElement).open)}>
        <summary>Detailed analytics, stock lists and turnover</summary>
        {more && (
          <div className="dash-more-body">
            <SalesAnalytics branches={data.branches.map((b) => ({ id: b.branch_id, code: b.code, name: b.name }))} />
            <TurnoverMeter />
            <ReportTables data={lists} />
            {data.fonepay_mismatches.length > 0 && (
              <section className="card" id="fonepay-mismatches">
                <h2>FonePay reconciliation mismatches</h2>
                <table className="table">
                  <thead><tr><th>Branch</th><th>PRN</th><th>Kind</th><th>Found</th></tr></thead>
                  <tbody>
                    {data.fonepay_mismatches.map((m) => (
                      <tr key={m.id}><td>{m.branch__code ?? '—'}</td><td>{m.prn}</td><td><Badge tone="bad">{m.kind.replace(/_/g, ' ')}</Badge></td><td>{fmtDate(m.found_at)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
          </div>
        )}
      </details>

      {removingBusiness && activeBusiness && <RemoveBusinessModal business={activeBusiness} onClose={() => setRemovingBusiness(false)} />}
      {adding && <AddOutletModal onClose={() => setAdding(false)} onAdded={() => { setAdding(false); void refresh(); dash.reload() }} />}
    </div>
  )
}
