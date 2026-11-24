import { describe, expect, it } from 'vitest'
import type { BranchSummary } from '../stats'
import { brandFigures, combineAnalytics, groupSheets, sumTotals, type BrandData } from './brands'
import type { Analytics, Totals } from './data'

const totals = (revenue: number, net: number, profit: number, bills: number): Totals => ({
  revenue_paisa: revenue, transactions: bills, items: bills, avg_basket_paisa: 0, net_sales_paisa: net, cost_paisa: net - profit,
  gross_profit_paisa: profit, margin_bp: null, discount_paisa: 0, returns_paisa: 0, returns_count: 0,
})
const outlet = (id: number, today: number, inventory: number, low = 0): BranchSummary => ({
  branch_id: id, code: `B${id}`, name: `Outlet ${id}`, timezone: 'Asia/Kathmandu',
  today: { total_paisa: today, count: today ? 2 : 0 }, week: { total_paisa: today, count: 0 }, month: { total_paisa: today, count: 0 },
  inventory_value_paisa: inventory, low_stock: low, out_of_stock: 0, negative_stock: 0, stock_conflicts: 0, needs_review: 0, pending_pos: 0,
} as BranchSummary)
const brand = (id: number, current: Totals, outlets: BranchSummary[], daily: Analytics['daily'] = []): BrandData => ({
  business: { id, name: `Brand ${id}`, code: `b${id}`, role: 'OrgAdmin' },
  dashboard: { branches: outlets, fonepay_mismatches: [], totals: {} } as unknown as BrandData['dashboard'],
  analytics: { days: 7, current, previous: totals(0, 0, 0, 0), daily, payment_mix: [], top_products: [], categories: [] },
  error: null,
})

describe('all brands combined', () => {
  it('adds integer paisa and works the margin out from the sums', () => {
    const t = sumTotals([totals(11300, 10000, 2500, 3), totals(5650, 5000, 500, 1)])
    expect([t.revenue_paisa, t.net_sales_paisa, t.gross_profit_paisa, t.transactions]).toEqual([16950, 15000, 3000, 4])
    expect(t.margin_bp).toBe(2000)
    expect(t.avg_basket_paisa).toBe(4238) // 16950 / 4 rounded half-up
    expect(Number.isInteger(t.revenue_paisa)).toBe(true)
  })

  it('merges days by date and leaves out a business it could not read', () => {
    const a = brand(1, totals(300, 300, 30, 1), [outlet(1, 100, 1000)], [{ date: '2026-11-23', revenue_paisa: 100, transactions: 1, profit_paisa: 10, previous_revenue_paisa: 0 }])
    const b = brand(2, totals(200, 200, 20, 1), [outlet(2, 0, 500)], [{ date: '2026-11-23', revenue_paisa: 200, transactions: 1, profit_paisa: 20, previous_revenue_paisa: 5 }])
    const denied: BrandData = { business: { id: 3, name: 'No access', code: 'x', role: null }, dashboard: null, analytics: null, error: 'Forbidden' }
    const c = combineAnalytics([a, b, denied], 7)
    expect(c.current.revenue_paisa).toBe(500)
    expect(c.daily).toEqual([{ date: '2026-11-23', revenue_paisa: 300, transactions: 2, profit_paisa: 30, previous_revenue_paisa: 5 }])
    expect(brandFigures(denied, 7)).toBeNull()
  })

  it('copes with no sales and a single outlet', () => {
    const empty = brand(1, totals(0, 0, 0, 0), [outlet(1, 0, 0)])
    const f = brandFigures(empty, 'today')!
    expect([f.revenue, f.profit, f.invoices, f.outlets, f.margin]).toEqual([0, 0, 0, 1, null])
    expect(combineAnalytics([], 30).current.margin_bp).toBeNull()
    expect(groupSheets([empty], 7, null).map((s) => s.name)).toEqual(['Summary', 'Brands', 'Outlets', 'Daily', 'Top products'])
  })
})
