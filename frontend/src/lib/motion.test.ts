import { describe, expect, it } from 'vitest'
import { countAt } from './motion'

describe('countAt', () => {
  it('starts, ends and stays on whole paisa', () => {
    expect(countAt(0, 1234567, 0)).toBe(0)
    expect(countAt(0, 1234567, 1)).toBe(1234567)
    expect(countAt(0, 1234567, 2)).toBe(1234567)
    for (const t of [0.1, 0.33, 0.5, 0.9]) expect(Number.isInteger(countAt(0, 1234567, t))).toBe(true)
  })
  it('eases out: past halfway at the half', () => {
    expect(countAt(0, 1000, 0.5)).toBeGreaterThan(500)
    expect(countAt(1000, 0, 0.5)).toBeLessThan(500)
  })
})
