import { describe, expect, it } from 'vitest'
import { buildNotices, type NoticeInput } from './notices'

const base: NoticeInput = { branches: [], queue: { pending: 0, failed: 0 }, failedImports: [], muted: new Set() }

describe('buildNotices', () => {
  it('is empty when nothing needs anyone', () => {
    expect(buildNotices(base)).toEqual([])
  })

  it('counts products that ran out, not ones a branch never carried', () => {
    const n = buildNotices({ ...base, branches: [{ code: 'KTM', low_stock: 2, out_of_stock: 5, not_stocked: 4, negative_stock: 0 }] })
    expect(n.map((x) => x.title)).toEqual(['1 product out of stock', '2 products running low'])
    expect(n[0].to).toBe('/inventory?filter=out')
  })

  it('puts problems first and names the branches', () => {
    const n = buildNotices({ ...base, fonepayMismatches: 1, queue: { pending: 3, failed: 1 },
      branches: [{ code: 'KTM', low_stock: 1, out_of_stock: 0, negative_stock: 0, stock_conflicts: 2 }, { code: 'PKR', low_stock: 0, out_of_stock: 0, negative_stock: 0, stock_conflicts: 1 }] })
    expect(n.map((x) => x.kind)).toEqual(['unsynced', 'conflicts', 'fonepay', 'low_stock'])
    expect(n[0]).toMatchObject({ tone: 'bad', action: 'queue', title: '3 sales waiting to sync' })
    expect(n[1].detail).toContain('KTM, PKR')
    expect(n[2].title).toBe('1 FonePay mismatch')
  })

  it('leaves out the kinds muted on this device and lists failed imports', () => {
    const n = buildNotices({ ...base, muted: new Set(['low_stock']),
      branches: [{ code: 'KTM', low_stock: 4, out_of_stock: 0, negative_stock: 0 }],
      failedImports: [{ at: 1, kind: 'products', file: 'p.csv', errors: 2 }] })
    expect(n.map((x) => x.title)).toEqual(['Products import failed'])
    expect(n[0].detail).toBe('p.csv · 2 rows with errors')
  })
})
