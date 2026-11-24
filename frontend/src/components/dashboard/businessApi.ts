import { ApiError, api } from '../../lib/api'

// ─────────────────────────────────────────────────────────────────────────────
// TODO(before production launch): turn the emailed 6-digit code back on.
// Development only: removing a business needs just the confirmation and the
// exact name typed. Before launch set REQUIRE_EMAIL_CODE to true; that brings
// back the code step and keeps Remove locked until it passes. The code must be
// emailed and checked by the SERVER (no such endpoint yet); a code checked only
// in the browser would be no protection at all.
// ─────────────────────────────────────────────────────────────────────────────
export const REQUIRE_EMAIL_CODE = false

/**
 * The only endpoint on this server that takes a business out of use: the
 * operator console's update, switching it off (`is_active: false`). A business
 * is never deleted: its invoices, VAT books and audit log are append-only and
 * stay. Only operator accounts may call it and the shop's address hides it, so
 * for a shop account the server refuses (403/404/405) until a shop-side
 * endpoint exists; that refusal becomes the plain sentence below.
 */
export async function removeBusiness(id: number): Promise<void> {
  try {
    await api(`platform/businesses/${id}`, { method: 'PATCH', body: { is_active: false } })
  } catch (e) {
    if (e instanceof ApiError && [403, 404, 405].includes(e.status)) {
      throw new Error('This server doesn\'t let shop accounts remove a business yet. Ask your KiteLedger operator to switch it off in the operator console (Businesses → the business → Active).')
    }
    throw e
  }
}
