import type { ReactNode } from 'react'
import { npr } from '../../lib/money'
import { count, Delta, pct } from '../analytics'
import { CountUp } from '../motion'
import type { BranchSummary } from '../stats'
import { periodLabel, taxIn, type Analytics, type Period } from './data'
import { adShort, useToday } from './today'

/** Daily bars, quiet grey with the latest day in the accent. Purely a picture: the figure above carries the number. */
function MicroBars({ values, highlightLast }: { values: number[]; highlightLast?: boolean }) {
  const max = Math.max(1, ...values)
  const n = values.length
  const gap = n > 40 ? 1 : 2
  const w = Math.max(1, (120 - gap * (n - 1)) / n)
  return (
    <svg className="kpi-bars" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden>
      {values.map((v, i) => {
        const h = Math.max(1.5, (v / max) * 30)
        return <rect key={i} x={i * (w + gap)} y={32 - h} width={w} height={h} rx={Math.min(1.5, w / 2)}
          className={highlightLast && i === n - 1 ? 'is-now' : ''} />
      })}
    </svg>
  )
}

function Sparkline({ values }: { values: number[] }) {
  const n = values.length
  if (n < 2) return <svg className="kpi-spark" viewBox="0 0 120 32" aria-hidden />
  const min = Math.min(0, ...values)
  const max = Math.max(1, ...values)
  const y = (v: number) => 30 - ((v - min) / (max - min || 1)) * 28
  const d = values.map((v, i) => `${i ? 'L' : 'M'}${((i * 120) / (n - 1)).toFixed(1)},${y(v).toFixed(1)}`).join('')
  return (
    <svg className="kpi-spark" viewBox="0 0 120 32" preserveAspectRatio="none" aria-hidden>
      <path d={`${d}L120,32L0,32Z`} className="area" />
      <path d={d} className="line" />
    </svg>
  )
}

function Kpi({ label, value, foot, aside, extra, i = 0 }: { label: ReactNode; value: ReactNode | null; foot?: ReactNode; aside?: ReactNode; extra?: ReactNode; i?: number }) {
  return (
    <section className="kpi" style={{ '--i': i } as React.CSSProperties}>
      <div className="kpi-head"><span className="kpi-label">{label}</span>{extra}</div>
      {value == null ? <span className="shimmer kpi-value-skel" aria-label="Loading" /> : <div className="kpi-value fig">{value}</div>}
      <div className="kpi-foot"><span className="kpi-sub">{foot}</span>{aside}</div>
    </section>
  )
}

/**
 * Under the revenue hero: four figures for the outlets in scope. `today` reads the day totals
 * from the branch summaries and the last day of the 7-day series.
 */
export function KpiGrid({ period, analytics, summaries, cbms }: {
  period: Period; analytics: Analytics | null
  summaries: BranchSummary[]; cbms: 'live' | 'standby' | 'paused' | null
}) {
  const today = useToday()
  // The period in both calendars where the server gives both: today's date.
  const periodLine = today ? `to ${today.today_bs} BS` : ''
  const daily = analytics?.daily ?? []
  const last = daily[daily.length - 1]
  const c = analytics?.current
  const p = analytics?.previous
  const isToday = period === 'today'
  const todayRevenue = summaries.reduce((a, b) => a + b.today.total_paisa, 0)
  const todayBills = summaries.reduce((a, b) => a + b.today.count, 0)
  const inventory = summaries.reduce((a, b) => a + b.inventory_value_paisa, 0)
  const low = summaries.reduce((a, b) => a + b.low_stock, 0)
  // out_of_stock includes products never stocked at an outlet; the pill counts the ones that ran out.
  const notStocked = summaries.reduce((a, b) => a + (b.not_stocked ?? 0), 0)
  const out = summaries.reduce((a, b) => a + b.out_of_stock, 0) - notStocked

  const bills = isToday ? todayBills : c?.transactions
  const profit = isToday ? last?.profit_paisa : c?.gross_profit_paisa

  const avg = isToday ? (todayBills ? Math.round(todayRevenue / todayBills) : 0) : c?.avg_basket_paisa ?? 0
  return (
    <div className="kpi-grid">
      <Kpi
        label="Gross profit"
        value={profit == null ? null : <CountUp value={profit} format={npr} />}
        foot={isToday
          ? <span className="muted">Margin shows for 7, 30 or 90 days</span>
          : c && (c.margin_bp == null
            ? <span className="muted">No sales in this period</span>
            : <><span className="kpi-chip">{pct(c.margin_bp)} margin</span> {p && <Delta now={c.gross_profit_paisa} before={p.gross_profit_paisa} label="before" />}</>)}
        aside={<Sparkline values={daily.map((d) => d.profit_paisa)} />}
      />
      <Kpi
        label="Bills"
        i={1}
        value={bills == null || (!isToday && !c) ? null : <CountUp value={bills} format={count} />}
        foot={<span className="muted">{bills ? <>Avg bill <span className="fig">{npr(avg)}</span></> : isToday ? 'No bills yet today' : 'No bills in this period'}</span>}
        aside={<MicroBars values={daily.map((d) => d.transactions)} highlightLast={isToday} />}
      />
      <Kpi
        label="Inventory value"
        value={<CountUp value={inventory} format={npr} />}
        i={2}
        foot={<span className="muted">At average cost{notStocked ? ` · ${count(notStocked)} not stocked` : ''}</span>}
        aside={(low + out) > 0
          ? <span className="kpi-pill warn fig">{low} low{out ? ` · ${out} out` : ''}</span>
          : <span className="kpi-pill good">Stock healthy</span>}
      />
      <Kpi
        label={isToday ? 'Tax, last 7 days' : 'Tax collected'}
        extra={periodLine && <span className="kpi-period fig" title={today ? `${periodLabel(period)}, ending ${adShort(today.today_ad)}` : undefined}>{periodLine}</span>}
        value={c ? <CountUp value={taxIn(c)} format={npr} /> : null}
        i={3}
        foot={<span className="muted" title="VAT and any other tax on these invoices: what customers paid less net sales">VAT on these invoices</span>}
        aside={cbms ? <span className={`kpi-pill ${cbms === 'live' ? 'good' : cbms === 'paused' ? 'warn' : 'quiet'}`}>CBMS {cbms}</span> : undefined}
      />
    </div>
  )
}
