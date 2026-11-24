import { describe, expect, it } from 'vitest'
import { smoothPath } from './curves'

/** Every y the path's control points reach: a monotone curve stays inside the data's range. */
const ys = (d: string) => [...d.matchAll(/-?\d+(?:\.\d+)?,(-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]))

describe('smoothPath', () => {
  it('is empty without points and straight for one or two', () => {
    expect(smoothPath([])).toBe('')
    expect(smoothPath([[0, 10], [10, 20]])).toBe('M0.0,10.0L10.0,20.0')
  })
  it('never dips below a zero-sales day or rises above the peak', () => {
    // y grows downwards in SVG: 100 = the zero line, 20 = the peak.
    const d = smoothPath([[0, 100], [10, 100], [20, 20], [30, 100], [40, 60]])
    const all = ys(d)
    expect(Math.max(...all)).toBeLessThanOrEqual(100)
    expect(Math.min(...all)).toBeGreaterThanOrEqual(20)
    expect(d.startsWith('M0.0,100.0C')).toBe(true)
  })
})
