/**
 * The notification centre's items: things that need someone, read from data
 * the API already returns (dashboard / branch report / stock summary) plus two
 * things only this device knows (sales waiting to sync, imports that failed).
 * Which kinds show is a per-device preference (Account → Notifications).
 */
export type NoticeKind = 'low_stock' | 'out_of_stock' | 'negative_stock' | 'unsynced' | 'fonepay' | 'conflicts' | 'review' | 'import'
export interface Notice { id: string; kind: NoticeKind; tone: 'warn' | 'bad' | 'info'; title: string; detail: string; to?: string; action?: 'queue' }

export const NOTICE_LABELS: Record<NoticeKind, string> = {
  low_stock: 'Low stock', out_of_stock: 'Out of stock', negative_stock: 'Stock below zero', unsynced: 'Sales waiting to sync',
  fonepay: 'FonePay problems', conflicts: 'Stock conflicts', review: 'Sales to review', import: 'Failed imports',
}

/** Per-branch figures, as reports/dashboard (branches[]) and reports/branch (summary) return them. */
export interface StockFigures { code: string; low_stock: number; out_of_stock: number; not_stocked?: number; negative_stock: number; stock_conflicts?: number; needs_review?: number }

export interface NoticeInput {
  branches: StockFigures[]
  fonepayMismatches?: number
  queue: { pending: number; failed: number }
  failedImports: FailedImport[]
  muted: Set<NoticeKind>
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const where = (rows: { code: string }[]) => rows.map((r) => r.code).join(', ')

export function buildNotices(i: NoticeInput): Notice[] {
  const out: Notice[] = []
  const sum = (f: (b: StockFigures) => number) => i.branches.reduce((a, b) => a + f(b), 0)
  const at = (f: (b: StockFigures) => number) => i.branches.filter((b) => f(b) > 0)
  if (i.queue.pending) {
    out.push({ id: 'unsynced', kind: 'unsynced', tone: i.queue.failed ? 'bad' : 'warn', action: 'queue',
      title: `${plural(i.queue.pending, 'sale')} waiting to sync`,
      detail: i.queue.failed ? `${i.queue.failed} failed: open the queue to see why` : 'Made offline on this device; they send when the connection is back' })
  }
  const conflicts = (b: StockFigures) => b.stock_conflicts ?? 0
  if (sum(conflicts)) out.push({ id: 'conflicts', kind: 'conflicts', tone: 'bad', to: '/sales?filter=conflicts',
    title: `${plural(sum(conflicts), 'stock conflict')}`, detail: `Sold more than was on hand · ${where(at(conflicts))}` })
  if (i.fonepayMismatches) out.push({ id: 'fonepay', kind: 'fonepay', tone: 'bad', to: '/dashboard#fonepay-mismatches',
    title: `${plural(i.fonepayMismatches, 'FonePay mismatch', 'FonePay mismatches')}`, detail: 'A payment and its bill disagree' })
  const negative = (b: StockFigures) => b.negative_stock
  if (sum(negative)) out.push({ id: 'negative', kind: 'negative_stock', tone: 'bad', to: '/inventory?filter=negative',
    title: `${plural(sum(negative), 'product')} below zero`, detail: `Recount these shelves · ${where(at(negative))}` })
  // Out of stock counts products that ran out, not ones a branch never carried.
  const ranOut = (b: StockFigures) => b.out_of_stock - (b.not_stocked ?? 0) - b.negative_stock
  if (sum(ranOut) > 0) out.push({ id: 'out', kind: 'out_of_stock', tone: 'warn', to: '/inventory?filter=out',
    title: `${plural(sum(ranOut), 'product')} out of stock`, detail: where(at(ranOut)) })
  const low = (b: StockFigures) => b.low_stock
  if (sum(low)) out.push({ id: 'low', kind: 'low_stock', tone: 'warn', to: '/inventory?filter=low',
    title: `${plural(sum(low), 'product')} running low`, detail: `At or below the reorder point · ${where(at(low))}` })
  const review = (b: StockFigures) => b.needs_review ?? 0
  if (sum(review)) out.push({ id: 'review', kind: 'review', tone: 'info', to: '/sales?filter=review',
    title: `${plural(sum(review), 'sale')} to review`, detail: where(at(review)) })
  for (const f of i.failedImports) {
    out.push({ id: `import-${f.at}`, kind: 'import', tone: 'bad', to: '/import',
      title: `${f.kind === 'products' ? 'Products' : f.kind === 'opening-stock' ? 'Opening stock' : 'Staff'} import failed`,
      detail: `${f.file} · ${f.errors} ${f.errors === 1 ? 'row' : 'rows'} with errors` })
  }
  return out.filter((n) => !i.muted.has(n.kind))
}

// --- device-local pieces ----------------------------------------------------------------
export interface FailedImport { at: number; kind: string; file: string; errors: number }
const IMPORTS = 'kl.failedImports'
const MUTED = 'kl.notices.muted'
const read = <T,>(k: string, fallback: T): T => { try { return JSON.parse(localStorage.getItem(k) ?? '') as T } catch { return fallback } }
const write = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* this visit only */ } window.dispatchEvent(new Event('kl-notices')) }

export const failedImports = (): FailedImport[] => read<FailedImport[]>(IMPORTS, [])
/** Import screen: remember a commit that failed (kept until dismissed or a later import of that kind succeeds). */
export function recordImport(kind: string, file: string, errors: number) {
  const rest = failedImports().filter((f) => f.kind !== kind)
  write(IMPORTS, errors ? [...rest, { at: Date.now(), kind, file, errors }].slice(-5) : rest)
}
export const dismissImport = (at: number) => write(IMPORTS, failedImports().filter((f) => f.at !== at))
export const mutedKinds = (): Set<NoticeKind> => new Set(read<NoticeKind[]>(MUTED, []))
export function setMuted(kind: NoticeKind, muted: boolean) {
  const s = mutedKinds()
  if (muted) s.add(kind)
  else s.delete(kind)
  write(MUTED, [...s])
}
