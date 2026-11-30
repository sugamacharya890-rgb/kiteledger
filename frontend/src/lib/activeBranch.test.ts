import { describe, expect, it } from 'vitest'
import { initialBranch } from './activeBranch'

describe('initialBranch', () => {
  it('prefers the session, then this device, then the only branch', () => {
    expect(initialBranch(1, 2, [1, 2, 3])).toBe(1)
    expect(initialBranch(null, 2, [1, 2, 3])).toBe(2)
    expect(initialBranch(null, null, [7])).toBe(7)
    expect(initialBranch(null, null, [1, 2])).toBeNull()
  })

  it('ignores a branch that is no longer open to this person', () => {
    expect(initialBranch(9, 2, [1, 2])).toBe(2)
    expect(initialBranch(9, 8, [1, 2])).toBeNull()
  })
})
