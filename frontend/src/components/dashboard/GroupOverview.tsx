import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../auth'
import { npr } from '../../lib/money'
import { useNavigate } from 'react-router-dom'
import { count, nprCompact, pct, RankedBars } from '../analytics'
import { Icon } from '../Icon'
import { Badge, ErrorBox, TabPanel, Tabs } from '../ui'
import { AttentionPanel } from './AttentionPanel'
import { attentionItems, type AttentionItem } from './attention'
import { RevenueHero } from './RevenueHero'
import { SkeletonBars, TopProducts } from './TopProducts'
import { allSummaries, brandFigures, combineAnalytics, exportGroupWorkbook, loadBrands, type BrandData, type BrandFigures } from './brands'
import { periodDays, periodLabel, type Period } from './data'
import { useEnterBrand } from './enterBrand'
import { KpiGrid } from './KpiGrid'
import { LowStockCard } from './LowStockCard'
import { ScopeBar } from './ScopeBar'
import { DashboardSkeleton } from './Skeleton'
import { firstName, greeting, loadToday } from './today'

type GroupTab = 'brands' | 'products' | 'stock'

function Health({ f }: { f: BrandFigures }) {
  if (f.issues) return <Badge tone="bad">{f.issues} to check</Badge>
  if (f.low + f.out) return <Badge tone="warn">{f.out ? `${f.out} out · ` : ''}{f.low} low</Badge>
  return <Badge tone="good">Healthy</Badge>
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
  const navigate = useNavigate()
  const [tab, setTab] = useState<GroupTab>('brands')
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
  const periodText = period === 'today' ? 'Last 7 days' : periodLabel(period)

  const items: AttentionItem[] = readable.flatMap((b) => {
    const d = b.dashboard!
    return attentionItems(d.branches, d.fonepay_mismatches.length, d.branches.reduce((a, x) => a + x.pending_pos, 0)).map((it) => ({
      ...it, id: `${b.business.id}:${it.id}`, detail: `${b.business.name}${it.detail ? ` · ${it.detail}` : ''}`,
      onOpen: it.to ? () => void enter(b.business.id).then(() => navigate(it.to!.startsWith('/dashboard') ? '/dashboard' : it.to!)) : undefined,
    }))
  })
  const heroSummaries = summaries
  const tabs: [GroupTab, string][] = [['brands', 'Brands'], ['products', 'Top products'], ['stock', 'Low stock']]

  return (
    <div className="dash dash-enter">
      <header className="dash-head">
        <div>
          <p className="dash-greet">{greeting()}{firstName(me?.name) ? `, ${firstName(me?.name)}` : ''}</p>
          <h1>All brands</h1>
          <p className="dash-sub">{readable.length} brand{readable.length === 1 ? '' : 's'} · {summaries.length} outlet{summaries.length === 1 ? '' : 's'} · {period === 'today' ? 'Today' : periodLabel(period)} · combined</p>
        </div>
      </header>

      <ScopeBar group period={period} onPeriod={onPeriod} onExport={async () => exportGroupWorkbook(brands, days, await loadToday())} />
      <ErrorBox error={enterError} />
      {unreadable.length > 0 && (
        <p className="alert alert-warn">
          Not included: {unreadable.map((b) => b.business.name).join(', ')}. {unreadable.length === 1 ? 'It needs' : 'They need'} the business dashboard
          permission there, and a connection.
        </p>
      )}

      <RevenueHero period={period} analytics={combined} summaries={heroSummaries} scopeText={`${readable.length} brands combined`} />
      <KpiGrid period={period} analytics={combined} summaries={summaries} cbms={null} />

      <div className="dash-pair">
        <AttentionPanel items={fresh ? items : null} />
        <section className="panel">
          <header className="panel-head"><h2>Brands</h2><span className="muted small">{period === 'today' ? 'Today' : periodLabel(period)} · revenue</span></header>
          {!fresh ? <SkeletonBars rows={Math.max(2, brands.length)} /> : (
            <RankedBars label="Revenue by brand" rows={ranked.map(({ b, f }) => ({
              key: String(b.business.id), label: b.business.name,
              sub: `${totalRevenue ? `${((f.revenue / totalRevenue) * 100).toFixed(0)}% · ` : ''}${count(f.invoices)} bill${f.invoices === 1 ? '' : 's'}${f.margin == null ? '' : ` · ${pct(f.margin)} margin`}`,
              value: f.revenue, display: nprCompact(f.revenue), note: <Health f={f} />,
              onSelect: () => void enter(b.business.id),
            }))} />
          )}
          <p className="panel-foot muted small">Choose a brand to open its own dashboard.</p>
        </section>
      </div>

      <section className="insights" aria-label="More insights">
        <header className="insights-head">
          <h2>More insights</h2>
          <Tabs value={tab} onChange={setTab} tabs={tabs} />
        </header>
        <TabPanel k={tab}>
          {tab === 'brands' && (
            <div className="brand-grid">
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
                        <span className="brand-card-fig fig">{f ? npr(f.revenue) : <span className="skel" style={{ width: 140, height: 26 }} />}</span>
                        <span className="muted small">{period === 'today' ? 'Today' : periodLabel(period)}{f ? ` · ${count(f.invoices)} bills` : ''}</span>
                        <dl className="brand-card-rows">
                          <div><dt>Gross profit</dt><dd className="fig">{f ? npr(f.profit) : '…'}{f?.margin != null && <span className="muted"> · {pct(f.margin)}</span>}</dd></div>
                          <div><dt>Inventory</dt><dd className="fig">{f ? npr(f.inventory) : '…'}</dd></div>
                          <div><dt>Stock</dt><dd>{f ? <Health f={f} /> : '…'}</dd></div>
                        </dl>
                        <span className="brand-card-open">Open dashboard <Icon name="chevron-right" size={14} /></span>
                      </>
                    )}
                  </button>
                )
              })}
            </div>
          )}
          {tab === 'products' && <TopProducts analytics={combined} periodText={periodText} limit={10} />}
          {tab === 'stock' && (
            <LowStockCard onEnterBrand={enter} limit={12}
              rows={readable.flatMap((b) => b.dashboard!.low_stock.map((r) => ({ ...r, brand: { id: b.business.id, name: b.business.name } })))} />
          )}
        </TabPanel>
      </section>
    </div>
  )
}
