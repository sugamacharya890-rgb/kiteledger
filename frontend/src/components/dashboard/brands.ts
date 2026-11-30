/**
 * The owner's "All brands" view: every business they work for, side by side
 * and combined. Each business is read with its own `reports/dashboard` and
 * `reports/analytics` calls (`api(..., { org })`, no session switch), and
 * every combined figure is a sum of integer paisa, formatted once on screen.
 */
import { useSyncExternalStore } from 'react'
import { api, qs } from '../../lib/api'
import { downloadXlsx, type Cell, type Sheet } from '../../lib/xlsx'
import type { BranchSummary } from '../stats'
import { taxIn, type Analytics, type DashboardData, type Daily, type Period, type Totals } from './data'
import { adShort, type Today } from './today'

// --- which view: all brands combined, or the active business ----------------------
// Not remembered across reloads on purpose: a multi-business owner always starts on the combined view.
let group = true
const listeners = new Set<() => void>()
export function setGroupView(on: boolean) {
  group = on
  listeners.forEach((l) => l())
}
export function useGroupView(): boolean {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, () => group)
}

// --- loading ---------------------------------------------------------------------
export interface Business { id: number; name: string; code: string; role: string | null }
export interface BrandData {
  business: Business
  dashboard: DashboardData | null
  analytics: Analytics | null
  /** Why this business couldn't be read (no dashboard access there, offline…). */
  error: string | null
}

export async function loadBrands(businesses: Business[], days: number): Promise<BrandData[]> {
  return Promise.all(businesses.map(async (business) => {
    try {
      const [dashboard, analytics] = await Promise.all([
        api<DashboardData>('reports/dashboard', { org: business.id }),
        api<Analytics>(`reports/analytics${qs({ days: String(days), branch: 'all' })}`, { org: business.id }),
      ])
      return { business, dashboard, analytics, error: null }
    } catch (e) {
      return { business, dashboard: null, analytics: null, error: (e as Error).message }
    }
  }))
}

// --- combining (integers only) -----------------------------------------------------
const TOTAL_KEYS = ['revenue_paisa', 'transactions', 'items', 'net_sales_paisa', 'cost_paisa', 'gross_profit_paisa',
  'discount_paisa', 'returns_paisa', 'returns_count'] as const

export const marginBp = (profit: number, net: number) => (net ? Math.round((profit * 10000) / net) : null)

export function sumTotals(list: Totals[]): Totals {
  const t = Object.fromEntries(TOTAL_KEYS.map((k) => [k, list.reduce((a, x) => a + (x[k] ?? 0), 0)])) as Record<(typeof TOTAL_KEYS)[number], number>
  return { ...t, avg_basket_paisa: t.transactions ? Math.round(t.revenue_paisa / t.transactions) : 0, margin_bp: marginBp(t.gross_profit_paisa, t.net_sales_paisa) }
}

/** One Analytics for every readable business: totals summed, days merged by date, products ranked together. */
export function combineAnalytics(brands: BrandData[], days: number): Analytics {
  const ok = brands.filter((b) => b.analytics) as (BrandData & { analytics: Analytics })[]
  const byDate = new Map<string, Daily>()
  for (const b of ok) {
    for (const d of b.analytics.daily) {
      const row = byDate.get(d.date) ?? { date: d.date, revenue_paisa: 0, transactions: 0, profit_paisa: 0, previous_revenue_paisa: 0 }
      row.revenue_paisa += d.revenue_paisa
      row.transactions += d.transactions
      row.profit_paisa += d.profit_paisa
      row.previous_revenue_paisa += d.previous_revenue_paisa
      byDate.set(d.date, row)
    }
  }
  const mix = new Map<string, { method: string; amount_paisa: number; count: number }>()
  for (const b of ok) {
    for (const m of b.analytics.payment_mix) {
      const row = mix.get(m.method) ?? { method: m.method, amount_paisa: 0, count: 0 }
      row.amount_paisa += m.amount_paisa
      row.count += m.count
      mix.set(m.method, row)
    }
  }
  return {
    days,
    current: sumTotals(ok.map((b) => b.analytics.current)),
    previous: sumTotals(ok.map((b) => b.analytics.previous)),
    daily: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
    payment_mix: [...mix.values()].sort((a, b) => b.amount_paisa - a.amount_paisa),
    // Product ids are per business: keep each with its brand, ranked together.
    top_products: ok.flatMap((b) => b.analytics.top_products.map((p) => ({ ...p, sku: `${b.business.name} · ${p.sku}` })))
      .sort((a, b) => b.revenue_paisa - a.revenue_paisa).slice(0, 10),
    categories: [],
  }
}

export const allSummaries = (brands: BrandData[]): BranchSummary[] => brands.flatMap((b) => b.dashboard?.branches ?? [])

/** One business's figures for the chosen period ("today" from the outlets' day totals). */
export interface BrandFigures {
  revenue: number; profit: number; margin: number | null; invoices: number; tax: number
  inventory: number; outlets: number; low: number; out: number; issues: number
}
export function brandFigures(b: BrandData, period: Period): BrandFigures | null {
  if (!b.dashboard || !b.analytics) return null
  const s = b.dashboard.branches
  const sum = (f: (x: BranchSummary) => number) => s.reduce((a, x) => a + f(x), 0)
  const c = b.analytics.current
  const last = b.analytics.daily[b.analytics.daily.length - 1]
  const today = period === 'today'
  return {
    revenue: today ? sum((x) => x.today.total_paisa) : c.revenue_paisa,
    profit: today ? last?.profit_paisa ?? 0 : c.gross_profit_paisa,
    margin: today ? null : c.margin_bp,
    invoices: today ? sum((x) => x.today.count) : c.transactions,
    tax: today ? 0 : taxIn(c),
    inventory: sum((x) => x.inventory_value_paisa),
    outlets: s.length,
    low: sum((x) => x.low_stock),
    out: sum((x) => x.out_of_stock - (x.not_stocked ?? 0)), // ran out; never-stocked products aren't counted here
    issues: sum((x) => x.stock_conflicts + x.negative_stock + x.needs_review) + b.dashboard.fonepay_mismatches.length,
  }
}

// --- the combined workbook ---------------------------------------------------------
const money = (paisa: number): Cell => ({ paisa })
const pctText = (bp: number | null) => (bp == null ? '' : `${(bp / 100).toFixed(1)}%`)

export function groupSheets(brands: BrandData[], days: number, today: Today | null): Sheet[] {
  const all = combineAnalytics(brands, days)
  const c = all.current
  const summaries = allSummaries(brands)
  const readable = brands.filter((b) => b.analytics)
  return [
    { name: 'Summary', rows: [
      ['Item', 'Value'],
      ['Brands', readable.map((b) => b.business.name).join(', ')],
      ['Period', `Last ${days} days (each outlet's local day, today included)`],
      ['Period ends', today ? `${today.today_bs} BS (${adShort(today.today_ad)})` : ''],
      ['Revenue (Rs)', money(c.revenue_paisa)],
      ['Bills issued', c.transactions],
      ['Net sales (Rs)', money(c.net_sales_paisa)],
      ['Tax in sales (Rs)', money(taxIn(c))],
      ['Gross profit (Rs)', money(c.gross_profit_paisa)],
      ['Margin on net sales', pctText(c.margin_bp)],
      ['Inventory value now (Rs)', money(summaries.reduce((a, b) => a + b.inventory_value_paisa, 0))],
      ...brands.filter((b) => b.error).map((b) => [`Not included: ${b.business.name}`, b.error] as Cell[]),
    ] },
    { name: 'Brands', rows: [
      ['Brand', 'Outlets', 'Revenue (Rs)', 'Bills', 'Net sales (Rs)', 'Tax (Rs)', 'Gross profit (Rs)', 'Margin', 'Inventory (Rs)', 'Low stock', 'Out of stock'],
      ...readable.map((b) => {
        const f = brandFigures(b, days as Period)!
        const t = b.analytics!.current
        return [b.business.name, f.outlets, money(t.revenue_paisa), t.transactions, money(t.net_sales_paisa), money(taxIn(t)),
          money(t.gross_profit_paisa), pctText(t.margin_bp), money(f.inventory), f.low, f.out]
      }),
    ] },
    { name: 'Outlets', rows: [
      ['Brand', 'Code', 'Outlet', 'Today (Rs)', 'Bills today', 'This week (Rs)', 'This month (Rs)', 'Inventory (Rs)', 'Low stock', 'Out of stock'],
      ...readable.flatMap((b) => b.dashboard!.branches.map((o) => [b.business.name, o.code, o.name, money(o.today.total_paisa), o.today.count,
        money(o.week.total_paisa), money(o.month.total_paisa), money(o.inventory_value_paisa), o.low_stock, o.out_of_stock])),
    ] },
    { name: 'Daily', rows: [
      ['Date (AD)', 'Revenue (Rs)', 'Bills', 'Gross profit (Rs)', 'Same day, previous period (Rs)'],
      ...all.daily.map((d) => [adShort(d.date), money(d.revenue_paisa), d.transactions, money(d.profit_paisa), money(d.previous_revenue_paisa)]),
    ] },
    { name: 'Top products', rows: [
      ['Brand', 'SKU', 'Product', 'Qty', 'Revenue (Rs)', 'Gross profit (Rs)', 'Margin'],
      ...readable.flatMap((b) => b.analytics!.top_products.map((p) => [b.business.name, p.sku, p.name, p.qty, money(p.revenue_paisa), money(p.profit_paisa), pctText(p.margin_bp)])),
    ] },
  ]
}

export function exportGroupWorkbook(brands: BrandData[], days: number, today: Today | null) {
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date())
  downloadXlsx(`KiteLedger-all-brands-${date}`, groupSheets(brands, days, today))
}
