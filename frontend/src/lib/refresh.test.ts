import { describe, expect, it } from 'vitest'
import { dueForRefresh } from './refresh'

describe('dueForRefresh', () => {
  it('refreshes the first time and after the gap, not before', () => {
    expect(dueForRefresh(null, 1000)).toBe(true)
    expect(dueForRefresh(1000, 1000 + 59_999)).toBe(false)
    expect(dueForRefresh(1000, 1000 + 60_000)).toBe(true)
    expect(dueForRefresh(1000, 1000 + 5_000, 5_000)).toBe(true)
  })
})
