import { describe, expect, it } from 'vitest'
import { branchChoices, branchLabel } from './branches'
import type { BranchAccess } from './types'

const b = (id: number, code: string, permissions: string[]): BranchAccess =>
  ({ id, code, name: `Branch ${code}`, timezone: 'Asia/Kathmandu', role: 'x', permissions })

describe('branchChoices', () => {
  const all = [b(1, 'KTM', ['import.run', 'inventory.adjust']), b(2, 'PKR', ['inventory.adjust']), b(3, 'BRT', [])]

  it('offers only branches where the permission is held', () => {
    expect(branchChoices(all, 'inventory.adjust', 1).options.map((x) => x.code)).toEqual(['KTM', 'PKR'])
    expect(branchChoices(all, 'stocktake.manage', 1).options).toEqual([])
  })

  it('starts on the current branch when allowed, else the first allowed one', () => {
    expect(branchChoices(all, 'inventory.adjust', 2).initial).toBe(2)
    expect(branchChoices(all, 'inventory.adjust', 3).initial).toBe(1)
    expect(branchChoices(all, 'stocktake.manage', 1).initial).toBeNull()
  })

  it('locks when there is only one choice (a branch-role user)', () => {
    expect(branchChoices(all, 'import.run', 2)).toMatchObject({ initial: 1, locked: true })
    expect(branchChoices(all, 'inventory.adjust', 1).locked).toBe(false)
  })
})

describe('branchLabel', () => {
  it('names the branch in full with its code', () => {
    expect(branchLabel({ name: 'Kathmandu — New Road', code: 'KTM' })).toBe('Kathmandu — New Road (KTM)')
  })
})
