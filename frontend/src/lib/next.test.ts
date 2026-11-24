import { describe, expect, it } from 'vitest'
import { loginUrl, safeNext } from './next'

describe('safeNext', () => {
  it('keeps paths on this site', () => {
    expect(safeNext('/pos')).toBe('/pos')
    expect(safeNext('/sales/12?tab=lines')).toBe('/sales/12?tab=lines')
  })
  it('refuses other sites and the sign-in pages', () => {
    for (const bad of [null, '', 'pos', 'https://evil.example', '//evil.example', '/\\evil.example', '/login', '/login?next=/pos', '/signup']) {
      expect(safeNext(bad)).toBeNull()
    }
    expect(safeNext('/loginx')).toBe('/loginx')
  })
})

describe('loginUrl', () => {
  it('carries the page to come back to', () => {
    expect(loginUrl('/pos?x=1')).toBe('/login?next=%2Fpos%3Fx%3D1')
    expect(loginUrl('/')).toBe('/login')
    expect(loginUrl('/login')).toBe('/login')
  })
})
