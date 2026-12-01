import { describe, expect, it } from 'vitest'
import { firstName, greeting } from './today'

describe('greeting', () => {
  // Nepal is UTC+05:45, whatever the browser's own zone.
  it('follows the hour in Kathmandu', () => {
    expect(greeting(new Date('2026-11-30T00:15:00Z'))).toBe('Good morning') // 06:00
    expect(greeting(new Date('2026-11-30T06:14:00Z'))).toBe('Good morning') // 11:59
    expect(greeting(new Date('2026-11-30T06:15:00Z'))).toBe('Good afternoon') // 12:00
    expect(greeting(new Date('2026-11-30T11:14:00Z'))).toBe('Good afternoon') // 16:59
    expect(greeting(new Date('2026-11-30T11:15:00Z'))).toBe('Good evening') // 17:00
    expect(greeting(new Date('2026-11-29T18:30:00Z'))).toBe('Good morning') // 00:15 next day
  })
})

describe('firstName', () => {
  it('takes the first word, or nothing', () => {
    expect(firstName('Sita Rai')).toBe('Sita')
    expect(firstName('  admin ')).toBe('admin')
    expect(firstName('')).toBe('')
    expect(firstName(undefined)).toBe('')
  })
})
