import { npr } from '../../lib/money'
import { count, Delta, nprCompact, TrendChart } from '../analytics'
import { CountUp } from '../motion'
import type { BranchSummary } from '../stats'
import type { Analytics, Period } from './data'

/**
 * The dashboard's one hero: revenue for the period as a large figure, its
 * change against the period before, and the smooth area chart (this period vs
 * the one before, hover crosshair, arrow keys). "Today" reads the day totals
 * from the outlet summaries and draws the last 7 days.
 */
export function RevenueHero({ period, analytics, summaries, scopeText }: {
  period: Period; analytics: Analytics | null; summaries: BranchSummary[]; scopeText: string
}) {
  const isToday = period === 'today'
  const daily = analytics?.daily ?? []
  const last = daily[daily.length - 1]
  const todayRevenue = summaries.reduce((a, b) => a + b.today.total_paisa, 0)
  const revenue = isToday ? todayRevenue : analytics?.current.revenue_paisa
  const bills = isToday ? summaries.reduce((a, b) => a + b.today.count, 0) : analytics?.current.transactions
  return (
    <section className="panel hero" aria-label="Revenue">
      <header className="hero-head">
        <div className="hero-fig">
          <span className="hero-label">{isToday ? 'Revenue today' : `Revenue, last ${analytics?.days ?? (period as number)} days`}</span>
          {revenue == null || !analytics
            ? <span className="skel" style={{ width: 220, height: 36, marginTop: 6 }} aria-label="Loading" />
            : <strong className="fig"><CountUp value={revenue} format={npr} /></strong>}
          <span className="hero-sub">
            {analytics && (isToday
              ? last && <Delta now={todayRevenue} before={last.previous_revenue_paisa} label="same day last week" />
              : <Delta now={analytics.current.revenue_paisa} before={analytics.previous.revenue_paisa} label={`previous ${analytics.days} days`} />)}
            {bills != null && analytics && <span className="muted"> · {count(bills)} bill{bills === 1 ? '' : 's'}</span>}
          </span>
        </div>
        <span className="hero-scope muted small">{scopeText}{isToday ? ' · chart shows the last 7 days' : ''}</span>
      </header>
      {analytics
        ? <TrendChart title="Revenue per day" seriesLabel="This period" previousLabel="Period before" format={npr} axisFormat={nprCompact} height={260}
            points={daily.map((d) => ({ date: d.date, value: d.revenue_paisa, previous: d.previous_revenue_paisa, extra: [['Bills', count(d.transactions)]] }))} />
        : <div className="hero-chart-skel" aria-hidden><span className="skel" /></div>}
    </section>
  )
}
