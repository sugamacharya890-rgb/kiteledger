import { afterEach, describe, expect, it, vi } from 'vitest'
import { removeBusiness, REQUIRE_EMAIL_CODE } from './businessApi'

const respond = (status: number, body: unknown) => {
  vi.stubGlobal('document', { cookie: '' })
  const f = vi.fn(async () => new Response(JSON.stringify(body), { status }))
  vi.stubGlobal('fetch', f)
  return f
}

describe('removeBusiness', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('switches the business off (never deletes it)', async () => {
    const f = respond(200, { id: 2, is_active: false })
    await removeBusiness(2)
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/v1/platform/businesses/2')
    expect([init.method, init.body]).toEqual(['PATCH', JSON.stringify({ is_active: false })])
  })

  it.each([403, 404, 405])('turns a %i into a plain "not available yet" sentence', async (status) => {
    respond(status, { detail: 'Platform admins only.' })
    await expect(removeBusiness(2)).rejects.toThrow(/doesn't let shop accounts remove a business yet/)
  })

  it('passes other refusals through with the server\'s own words', async () => {
    respond(400, { detail: 'Close the open shifts first.' })
    await expect(removeBusiness(2)).rejects.toThrow('Close the open shifts first.')
  })

  it('is flagged as development-only (email code off)', () => {
    expect(REQUIRE_EMAIL_CODE).toBe(false)
  })
})
