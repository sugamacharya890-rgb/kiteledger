/**
 * Shapes of the reporting endpoints the owner dashboard reads, and the Excel
 * workbook built from them. Every figure comes from an existing endpoint:
 * `reports/dashboard` (per-branch summaries and stock lists), `reports/branch`
 * (one branch, for people without the business-wide dashboard) and
 * `reports/analytics` (period totals, daily series, products, payment mix).
 */
import { api, qs } from '../../lib/api'
import { downloadXlsx, type Cell, type Sheet } from '../../lib/xlsx'
import type { BranchSummary, ReportLists } from '../stats'
import { adShort, loadToday, type Today } from './today'

export interface DashboardData extends ReportLists {
  totals: { today: number; week: number; month: number; inventory_value_paisa: number; stock_conflicts: number; pending_pos: number; low_stock: number }
  branches: BranchSummary[]
  fonepay_mismatches: { id: number; branch__code: string | null; prn: string; kind: string; found_at: string }[]
}

export interface Totals {
  revenue_paisa: number; transactions: number; items: number; avg_basket_paisa: number; net_sales_paisa: number
  cost_paisa: number; gross_profit_paisa: number; margin_bp: number | null; discount_paisa: number
  returns_paisa: number; returns_count: number
}
export interface Daily { date: string; revenue_paisa: number; transactions: number; profit_paisa: number; previous_revenue_paisa: number }
export interface Analytics {
  days: number
  current: Totals; previous: Totals
  daily: Daily[]
  payment_mix: { method: string; amount_paisa: number; count: number }[]
  top_products: { product_id: number; sku: string; name: string; qty: number; revenue_paisa: number; profit_paisa: number; margin_bp: number | null }[]
  /** Revenue per product category, ranked (the server folds the tail into "Other (n)"). */
  categories: { category: string; revenue_paisa: number; net_paisa: number; profit_paisa: number; margin_bp: number | null; other?: boolean }[]
  /** Per outlet in scope, for the period (the dashboard's outlet comparison). */
  branches?: { code: string; name: string; revenue_paisa: number; previous_revenue_paisa: number; transactions: number }[]
}

/** "Today" is read from the per-branch day totals and the last day of the 7-day series. */
export type Period = 'today' | 7 | 30 | 90
export const PERIODS: [Period, string][] = [['today', 'Today'], [7, 'Last 7 days'], [30, 'Last 30 days'], [90, 'Last 90 days']]
export const periodDays = (p: Period) => (p === 'today' ? 7 : p)
export const periodLabel = (p: Period) => PERIODS.find(([v]) => v === p)![1]

export const METHOD_LABELS: Record<string, string> = { cash: 'Cash', fonepay: 'FonePay QR', card: 'Card', wallet: 'Wallet', bank: 'Bank transfer' }

export function loadAnalytics(days: number, branch: number | 'all') {
  return api<Analytics>(`reports/analytics${qs({ days: String(days), branch: branch === 'all' ? 'all' : String(branch) })}`)
}

/** Tax collected in the period: what customers paid less net sales (both integer paisa). */
export const taxIn = (t: Totals) => Math.max(0, t.revenue_paisa - t.net_sales_paisa)
const pctText = (bp: number | null) => (bp == null ? '' : `${(bp / 100).toFixed(1)}%`)
const money = (paisa: number): Cell => ({ paisa })

/** One workbook: summary, outlets, daily, products, categories, payments, stock lists. */
export function workbookSheets({ dashboard, branchSummaries, analytics, scopeLabel, today }: {
  dashboard: ReportLists | null; branchSummaries: BranchSummary[]; analytics: Analytics; scopeLabel: string; today: Today | null
}): Sheet[] {
  const c = analytics.current
  const inventory = branchSummaries.reduce((a, b) => a + b.inventory_value_paisa, 0)
  const sheets: Sheet[] = [
    { name: 'Summary', rows: [
      ['Item', 'Value'],
      ['Outlets', scopeLabel],
      ['Period', `Last ${analytics.days} days (each branch's local day, today included)`],
      ['Period ends', today ? `${today.today_bs} BS (${adShort(today.today_ad)})` : ''],
      ['Revenue (Rs)', money(c.revenue_paisa)],
      ['Bills issued', c.transactions],
      ['Net sales (Rs)', money(c.net_sales_paisa)],
      ['Tax in sales (Rs)', money(taxIn(c))],
      ['Gross profit (Rs)', money(c.gross_profit_paisa)],
      ['Margin on net sales', pctText(c.margin_bp)],
      ['Discounts (Rs)', money(c.discount_paisa)],
      ['Returns (Rs)', money(c.returns_paisa)],
      ['Inventory value now (Rs)', money(inventory)],
      ['Exported', `${today ? `${today.today_bs} BS, ` : ''}${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kathmandu' })} NPT`],
    ] },
    { name: 'Outlets', rows: [
      ['Code', 'Outlet', 'Today (Rs)', 'Bills today', 'This week (Rs)', 'This month (Rs)', 'Inventory (Rs)', 'Low stock', 'Out of stock', 'Of which never stocked', 'Negative stock', 'Stock conflicts', 'Sales to review', 'Purchase orders pending'],
      ...branchSummaries.map((b) => [b.code, b.name, money(b.today.total_paisa), b.today.count, money(b.week.total_paisa), money(b.month.total_paisa),
        money(b.inventory_value_paisa), b.low_stock, b.out_of_stock, b.not_stocked ?? 0, b.negative_stock, b.stock_conflicts, b.needs_review, b.pending_pos]),
    ] },
    { name: 'Daily', rows: [
      ['Date (AD)', 'Revenue (Rs)', 'Bills', 'Gross profit (Rs)', 'Same day, previous period (Rs)'],
      ...analytics.daily.map((d) => [adShort(d.date), money(d.revenue_paisa), d.transactions, money(d.profit_paisa), money(d.previous_revenue_paisa)]),
    ] },
    { name: 'Top products', rows: [
      ['SKU', 'Product', 'Qty', 'Revenue (Rs)', 'Gross profit (Rs)', 'Margin'],
      ...analytics.top_products.map((p) => [p.sku, p.name, p.qty, money(p.revenue_paisa), money(p.profit_paisa), pctText(p.margin_bp)]),
    ] },
    { name: 'Categories', rows: [
      ['Category', 'Revenue (Rs)', 'Net sales (Rs)', 'Gross profit (Rs)', 'Margin'],
      ...(analytics.categories ?? []).map((c) => [c.category, money(c.revenue_paisa), money(c.net_paisa), money(c.profit_paisa), pctText(c.margin_bp)]),
    ] },
    { name: 'Payments', rows: [
      ['Method', 'Amount (Rs)', 'Payments'],
      ...analytics.payment_mix.map((m) => [METHOD_LABELS[m.method] ?? m.method, money(m.amount_paisa), m.count]),
    ] },
  ]
  if (dashboard) {
    sheets.push(
      { name: 'Low stock', rows: [['Branch', 'SKU', 'Product', 'On hand', 'Reorder at', 'Reorder qty'],
        ...dashboard.low_stock.map((r) => [r.branch, r.sku, r.name, r.on_hand, r.reorder_point, r.reorder_qty])] },
      { name: 'Slow movers', rows: [['Branch', 'SKU', 'Product', 'On hand', 'Value (Rs)'],
        ...dashboard.slow_movers.map((r) => [r.branch, r.sku, r.name, r.on_hand, money(r.value_paisa)])] },
    )
  }
  return sheets
}

const slug = (s: string) => s.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'business'
const fileDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date())

/**
 * Fetch and download the workbook. Business-wide when the person may see the
 * dashboard (optionally one branch), otherwise their active branch only.
 */
export async function exportWorkbook({ orgName, days, branch, businessWide }: {
  orgName: string; days: number; branch: number | 'all'; businessWide: boolean
}) {
  if (businessWide) {
    const [dashboard, analytics, today] = await Promise.all([api<DashboardData>('reports/dashboard'), loadAnalytics(days, branch), loadToday()])
    const summaries = branch === 'all' ? dashboard.branches : dashboard.branches.filter((b) => b.branch_id === branch)
    const scopeLabel = branch === 'all' ? `All outlets (${summaries.length})` : summaries.map((b) => `${b.code} ${b.name}`).join(', ')
    const lists = branch === 'all' ? dashboard : {
      ...dashboard,
      low_stock: dashboard.low_stock.filter((r) => summaries.some((b) => b.code === r.branch)),
      slow_movers: dashboard.slow_movers.filter((r) => summaries.some((b) => b.code === r.branch)),
    }
    downloadXlsx(`KiteLedger-${slug(orgName)}-${branch === 'all' ? 'all-outlets' : slug(summaries[0]?.code ?? 'outlet')}-${fileDate()}`,
      workbookSheets({ dashboard: lists, branchSummaries: summaries, analytics, scopeLabel, today }))
    return
  }
  const [report, analytics, today] = await Promise.all([api<ReportLists & { summary: BranchSummary }>('reports/branch'), api<Analytics>(`reports/analytics${qs({ days: String(days) })}`), loadToday()])
  downloadXlsx(`KiteLedger-${slug(orgName)}-${slug(report.summary.code)}-${fileDate()}`,
    workbookSheets({ dashboard: report, branchSummaries: [report.summary], analytics, scopeLabel: `${report.summary.code} ${report.summary.name}`, today }))
}
