import { useEffect, useState } from 'react'
import SalesAnalytics from '../components/SalesAnalytics'
import { ErrorBox, PageSkeleton, useLoad } from '../components/ui'
import { useAuth } from '../auth'
import { api, qs } from '../lib/api'
import { AttentionList, ReportTables, type BranchSummary, type ReportLists } from '../components/stats'
import { periodDays, periodLabel, type Analytics, type Period } from '../components/dashboard/data'
import { KpiGrid } from '../components/dashboard/KpiGrid'

export default function BranchReport() {
  const { branch } = useAuth()
  const { data, error } = useLoad(() => api<ReportLists & { summary: BranchSummary }>('reports/branch'), [branch?.id])
  const [period, setPeriod] = useState<Period>(7)
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const days = periodDays(period)
  useEffect(() => {
    let cancelled = false
    // Branch-scoped for everyone here: no ?branch=, the active branch decides.
    api<Analytics>(`reports/analytics${qs({ days: String(days) })}`).then((a) => { if (!cancelled) setAnalytics(a) }).catch(() => {})
    return () => { cancelled = true }
  }, [days, branch?.id])
  if (error) return <ErrorBox error={error} />
  if (!data) return <PageSkeleton tiles={4} />
  const s = data.summary
  return (
    <div className="dash">
      <header className="dash-head">
        <div>
          <h1>{s.name}</h1>
          <p className="dash-sub">{s.code} · branch performance · {s.timezone}</p>
        </div>
      </header>
      <div className="filter-strip">
        <span className="seg" role="radiogroup" aria-label="Period">
          {([['today', 'Today'], [7, '7D'], [30, '30D'], [90, '90D']] as [Period, string][]).map(([v, l]) => (
            <button key={String(v)} type="button" role="radio" aria-checked={period === v} title={periodLabel(v)} onClick={() => setPeriod(v)}>{l}</button>
          ))}
        </span>
      </div>
      <KpiGrid period={period} analytics={analytics} summaries={[s]} cbms={null} />
      <section className="panel" style={{ marginBottom: 16 }}>
        <header className="panel-head"><h2>Needs attention</h2></header>
        <AttentionList rows={[
          { label: 'Stock conflicts', value: s.stock_conflicts, tone: 'bad', hint: 'oversold', to: '/sales?filter=conflicts' },
          { label: 'Negative stock', value: s.negative_stock, tone: 'bad', hint: 'recount', to: '/inventory?filter=negative' },
          { label: 'Sales to review', value: s.needs_review, tone: 'warn', to: '/sales?filter=review' },
          { label: 'Low stock', value: s.low_stock, tone: 'warn', to: '/inventory?filter=low' },
          { label: 'Purchase orders pending', value: s.pending_pos, to: '/purchasing' },
        ]} />
      </section>
      <h2 className="section-title">Sales analytics</h2>
      <SalesAnalytics key={branch?.id} />
      <h2 className="section-title">Stock</h2>
      <ReportTables data={data} branchLinks />
    </div>
  )
}
