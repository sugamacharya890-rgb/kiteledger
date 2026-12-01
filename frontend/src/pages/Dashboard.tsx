import { useEffect, useState } from 'react'
import { useAuth } from '../auth'
import { count, nprCompact, RankedBars } from '../components/analytics'
import { AttentionPanel } from '../components/dashboard/AttentionPanel'
import { attentionItems } from '../components/dashboard/attention'
import { RevenueHero } from '../components/dashboard/RevenueHero'
import { SkeletonBars, TopProducts } from '../components/dashboard/TopProducts'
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
import { setOutletScope, useOutletScope } from '../components/dashboard/scope'
import { SetupPill } from '../components/dashboard/SetupBanner'
import { DashboardSkeleton } from '../components/dashboard/Skeleton'
import { firstName, greeting } from '../components/dashboard/today'
import SalesAnalytics from '../components/SalesAnalytics'
import { ReportTables } from '../components/stats'
import { TurnoverMeter } from '../components/TurnoverMeter'
import { Badge, ErrorBox, fmtDate, TabPanel, Tabs, useLoad } from '../components/ui'
import { api } from '../lib/api'

type InsightTab = 'products' | 'categories' | 'patterns' | 'outlets' | 'stock' | 'fonepay'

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
  const { me, canOrg, refresh, selectBranch } = useAuth()
  const scope = useOutletScope()
  const [inspect, setInspect] = useState<number | null>(typeof scope === 'number' ? scope : null)
  const [adding, setAdding] = useState(false)
  const [removingBusiness, setRemovingBusiness] = useState(false)
  const [tab, setTab] = useState<InsightTab>(() => (window.location.hash === '#fonepay-mismatches' ? 'fonepay' : 'products'))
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
  const scopeName = inScope === 'all' ? (data.branches.length === 1 ? `${data.branches[0].code} · ${data.branches[0].name}` : `All ${data.branches.length} outlets`) : `${summaries[0].code} · ${summaries[0].name}`
  const lists = inScope === 'all' ? data : {
    ...data,
    low_stock: data.low_stock.filter((r) => r.branch === summaries[0].code),
    slow_movers: data.slow_movers.filter((r) => r.branch === summaries[0].code),
    stock_conflicts: data.stock_conflicts.filter((r) => r.branch__code === summaries[0].code),
  }

  const items = attentionItems(summaries, inScope === 'all' ? data.fonepay_mismatches.length
    : data.fonepay_mismatches.filter((m) => m.branch__code === summaries[0].code).length, summaries.reduce((a, b) => a + b.pending_pos, 0))
  const openLocal = (hash: string) => {
    setTab(hash === 'fonepay-mismatches' ? 'fonepay' : 'stock')
    requestAnimationFrame(() => document.getElementById('insights')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }
  const periodText = period === 'today' ? 'Today' : periodLabel(period)
  const compare = period === 'today'
    ? data.branches.map((b) => ({ code: b.code, name: b.name, id: b.branch_id, value: b.today.total_paisa, bills: b.today.count }))
    : (analytics?.branches ?? []).map((b) => ({ code: b.code, name: b.name, id: data.branches.find((x) => x.code === b.code)?.branch_id, value: b.revenue_paisa, bills: b.transactions }))
  // With one outlet (or one chosen) Top products sits beside Needs attention, so the tabs start at Categories.
  const comparing = inScope === 'all' && data.branches.length > 1
  const tabs: [InsightTab, string][] = [...(comparing ? [['products', 'Top products'] as [InsightTab, string]] : []),
    ['categories', 'Categories'], ['patterns', 'Hours & payments'], ['outlets', 'Outlets'], ['stock', 'Stock lists']]
  if (data.fonepay_mismatches.length) tabs.push(['fonepay', 'FonePay'])
  const shownTab: InsightTab = tabs.some(([k]) => k === tab) ? tab : tabs[0][0]

  return (
    <div className="dash dash-enter" key={me?.active_org_id ?? 0}>
      <header className="dash-head">
        <div>
          <p className="dash-greet">{greeting()}{firstName(me?.name) ? `, ${firstName(me?.name)}` : ''}</p>
          <h1>{me?.active_org_name ?? 'Dashboard'}</h1>
          <p className="dash-sub">{scopeName} · {periodText} · each outlet's local day</p>
        </div>
        <span className="dash-head-actions">
          <SetupPill />
        </span>
      </header>

      <ScopeBar group={false} period={period} onPeriod={onPeriod} outlets={data.branches} outlet={inScope}
        onAddOutlet={canManage ? () => setAdding(true) : undefined}
        onRemoveBusiness={canManage && activeBusiness ? () => setRemovingBusiness(true) : undefined}
        onExport={() => exportWorkbook({ orgName: me?.active_org_name ?? 'business', days, branch: inScope, businessWide: true })} />

      <ErrorBox error={analyticsError} />
      <RevenueHero period={period} analytics={analytics} summaries={summaries} scopeText={inScope === 'all' ? `${data.branches.length} outlet${data.branches.length === 1 ? '' : 's'}` : summaries[0].name} />
      <KpiGrid period={period} analytics={analytics} summaries={summaries} cbms={cbms} />

      <div className="dash-pair">
        <AttentionPanel items={items} onLocal={openLocal} />
        {comparing ? (
          <section className="panel">
            <header className="panel-head"><h2>Outlets</h2><span className="muted small">{periodText} · revenue</span></header>
            {period !== 'today' && !analytics ? <SkeletonBars /> : (
              <RankedBars label="Revenue by outlet" rows={[...compare].sort((a, b) => b.value - a.value).map((b) => ({
                key: b.code, label: b.name, sub: `${b.code} · ${count(b.bills)} bill${b.bills === 1 ? '' : 's'}`,
                value: b.value, display: nprCompact(b.value),
                onSelect: b.id ? () => { setOutletScope(b.id!); if (me?.branches.some((x) => x.id === b.id)) void selectBranch(b.id!) } : undefined,
              }))} />
            )}
            <p className="panel-foot muted small">Choose an outlet to see only its figures.</p>
          </section>
        ) : (
          <TopProducts analytics={analytics} periodText={periodText} limit={5} />
        )}
      </div>

      <section className="insights" id="insights" aria-label="More insights">
        <header className="insights-head">
          <h2>More insights</h2>
          <Tabs value={shownTab} onChange={setTab} tabs={tabs} />
        </header>
        <TabPanel k={shownTab}>
          {shownTab === 'products' && <TopProducts analytics={analytics} periodText={periodText} limit={10} />}
          {shownTab === 'categories' && <TopCategories analytics={analytics} periodText={periodText} canEditCatalog={canOrg('catalog.manage')} />}
          {shownTab === 'patterns' && <SalesAnalytics branches={data.branches.map((b) => ({ id: b.branch_id, code: b.code, name: b.name }))} />}
          {shownTab === 'outlets' && <OutletWorkbench data={data} selected={inspect} onSelect={setInspect} orgName={me?.active_org_name ?? 'business'} canManage={canManage} />}
          {shownTab === 'stock' && (
            <div className="insights-stack">
              <LowStockCard rows={lists.low_stock} />
              <ReportTables data={lists} />
              <TurnoverMeter />
            </div>
          )}
          {shownTab === 'fonepay' && (
            <section className="panel flush" id="fonepay-mismatches">
              <header className="panel-head pad"><h2>FonePay reconciliation mismatches</h2><span className="muted small">A payment and its bill disagree</span></header>
              <table className="table">
                <thead><tr><th>Outlet</th><th>PRN</th><th>Kind</th><th>Found</th></tr></thead>
                <tbody>
                  {data.fonepay_mismatches.map((m) => (
                    <tr key={m.id}><td>{m.branch__code ?? '—'}</td><td className="mono">{m.prn}</td><td><Badge tone="bad">{m.kind.replace(/_/g, ' ')}</Badge></td><td>{fmtDate(m.found_at)}</td></tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </TabPanel>
      </section>

      {removingBusiness && activeBusiness && <RemoveBusinessModal business={activeBusiness} onClose={() => setRemovingBusiness(false)} />}
      {adding && <AddOutletModal onClose={() => setAdding(false)} onAdded={() => { setAdding(false); void refresh(); dash.reload() }} />}
    </div>
  )
}
