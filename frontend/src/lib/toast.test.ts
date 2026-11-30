import { beforeEach, describe, expect, it } from 'vitest'
import { dismissToast, toast, toastsNow } from './toast'

describe('toast store', () => {
  beforeEach(() => toastsNow().forEach((t) => dismissToast(t.id)))

  it('keeps the four newest on screen', () => {
    for (const n of [1, 2, 3, 4, 5]) toast.success(`t${n}`)
    expect(toastsNow().map((t) => t.title)).toEqual(['t2', 't3', 't4', 't5'])
  })

  it('dismisses by id', () => {
    const a = toast.info('a')
    toast.info('b')
    dismissToast(a)
    expect(toastsNow().map((t) => t.title)).toEqual(['b'])
  })

  it('gives errors and undoable actions more time than plain successes', () => {
    toast.success('saved')
    toast.success('voided', { action: { label: 'Undo', onClick: () => {} } })
    toast.error('failed')
    const [saved, voided, failed] = toastsNow()
    expect(saved.ms).toBeLessThan(voided.ms)
    expect(voided.ms).toBeLessThan(failed.ms)
    expect(voided.action?.label).toBe('Undo')
  })
})
