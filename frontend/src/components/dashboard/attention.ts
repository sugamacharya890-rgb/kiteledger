import { buildNotices, type Notice, type StockFigures } from '../../lib/notices'
import type { IconName } from '../Icon'

export interface AttentionItem { id: string; tone: Notice['tone']; title: string; detail?: string; icon: IconName; to?: string; onOpen?: () => void }

const ICON: Record<Notice['kind'], IconName> = {
  low_stock: 'boxes', out_of_stock: 'boxes', negative_stock: 'alert', unsynced: 'sync', fonepay: 'qr', conflicts: 'alert', review: 'receipt', import: 'upload',
}

/**
 * The same items the bell shows (lib/notices), worst first, for the outlets in
 * scope, plus purchase orders waiting. Device-only items (unsynced sales, failed
 * imports) stay in the bell.
 */
export function attentionItems(branches: StockFigures[], fonepay: number, pendingPos: number): AttentionItem[] {
  const items: AttentionItem[] = buildNotices({ branches, fonepayMismatches: fonepay, queue: { pending: 0, failed: 0 }, failedImports: [], muted: new Set() })
    .map((n) => ({ id: n.id, tone: n.tone, title: n.title, detail: n.detail, icon: ICON[n.kind], to: n.to }))
  if (pendingPos) items.push({ id: 'pos', tone: 'info', icon: 'truck', to: '/purchasing', title: `${pendingPos} purchase order${pendingPos === 1 ? '' : 's'} waiting`, detail: 'Ordered, not yet received' })
  return items
}
