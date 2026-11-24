/**
 * Where to go after signing in. `?next=` only ever holds a path on this site:
 * anything else (another origin, "//evil.example", "/\evil", the sign-in
 * pages themselves) is ignored so a link can't bounce someone off-site.
 */
export function safeNext(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return null
  if (/^\/(login|signup)(?:[/?#]|$)/.test(raw)) return null
  return raw
}

/** The sign-in URL that brings someone back to `path` afterwards. */
export function loginUrl(path: string): string {
  const next = safeNext(path)
  return next && next !== '/' ? `/login?next=${encodeURIComponent(next)}` : '/login'
}
