import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { api } from '../lib/api'
import { buildNotices, dismissImport, failedImports, mutedKinds, type Notice, type StockFigures } from '../lib/notices'
import { useQueue } from '../lib/sync'
import { Icon, type IconName } from './Icon'

const ICON: Record<Notice['kind'], IconName> = {
  low_stock: 'boxes', out_of_stock: 'boxes', negative_stock: 'alert', unsynced: 'sync', fonepay: 'qr', conflicts: 'alert', review: 'receipt', import: 'upload',
}

interface Server { branches: StockFigures[]; fonepay?: number }

/**
 * Reads the figures this person may see, using endpoints the app already
 * calls: the business dashboard (owners), the branch report (reports.view) or
 * the stock summary (inventory.view). Refreshed when opened, every two minutes
 * and when the tab comes back.
 */
function useServerFigures(): [Server | null, () => void] {
  const auth = useAuth()
  const [data, setData] = useState<Server | null>(null)
  const branchId = auth.branch?.id
  const orgId = auth.me?.active_org_id
  const owner = auth.canOrg('dashboard.view')
  const reports = auth.can('reports.view')
  const stock = auth.can('inventory.view')
  const load = useCallback(() => {
    const run = async (): Promise<Server | null> => {
      if (owner) {
        const d = await api<{ branches: StockFigures[]; fonepay_mismatches: unknown[] }>('reports/dashboard')
        return { branches: d.branches, fonepay: d.fonepay_mismatches.length }
      }
      if (reports && branchId) {
        const r = await api<{ summary: StockFigures }>('reports/branch')
        return { branches: [r.summary] }
      }
      if (stock && branchId) {
        const s = await api<Omit<StockFigures, 'code'>>('inventory/summary/')
        return { branches: [{ code: auth.branch!.code, ...s }] }
      }
      return { branches: [] }
    }
    run().then(setData).catch(() => {}) // offline or no access: keep what was shown
  }, [owner, reports, stock, branchId, orgId, auth.branch])
  useEffect(() => {
    load()
    const t = window.setInterval(load, 120_000)
    const vis = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', vis)
    return () => { window.clearInterval(t); document.removeEventListener('visibilitychange', vis) }
  }, [load])
  return [data, load]
}

/** The bell in the top bar: things that need someone, each linking to where it is fixed. */
export function NotificationCenter({ onOpenQueue }: { onOpenQueue: () => void }) {
  const [open, setOpen] = useState(false)
  const [server, reload] = useServerFigures()
  const queue = useQueue()
  const [, bump] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  useEffect(() => {
    const on = () => bump((n) => n + 1)
    window.addEventListener('kl-notices', on)
    return () => window.removeEventListener('kl-notices', on)
  }, [])
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open])

  const items = buildNotices({
    branches: server?.branches ?? [], fonepayMismatches: server?.fonepay,
    queue: { pending: queue.length, failed: queue.filter((q) => q.status === 'error').length },
    failedImports: failedImports(), muted: mutedKinds(),
  })
  const urgent = items.filter((n) => n.tone === 'bad').length
  const go = (n: Notice) => {
    setOpen(false)
    if (n.action === 'queue') onOpenQueue()
    else if (n.to) navigate(n.to)
  }

  return (
    <div className="menu bell" ref={ref}>
      <button type="button" className="icon-btn" aria-haspopup="dialog" aria-expanded={open}
        aria-label={items.length ? `Notifications, ${items.length} need attention` : 'Notifications, all clear'}
        data-tip={open ? undefined : 'Notifications'} onClick={() => { if (!open) reload(); setOpen(!open) }}>
        <Icon name="bell" size={19} />
        {items.length > 0 && <span className="count-dot" style={urgent ? undefined : { background: 'var(--warn)' }}>{items.length}</span>}
      </button>
      {open && (
        <div className="popover notices" role="dialog" aria-label="Notifications">
          <div className="notices-head"><strong>Needs attention</strong><span className="muted small">{items.length ? `${items.length}` : ''}</span></div>
          {!items.length ? (
            <div className="notices-empty">
              <span className="empty-icon" style={{ margin: '0 auto 8px' }}><Icon name="check" size={22} /></span>
              All clear. Low stock, sales waiting to sync, FonePay and stock problems show up here.
            </div>
          ) : items.map((n) => (
            <div key={n.id} style={{ position: 'relative' }}>
              <button type="button" className="notice" onClick={() => go(n)}>
                <span className={`notice-icon ${n.tone}`}><Icon name={ICON[n.kind]} size={15} /></span>
                <span className="notice-body"><strong>{n.title}</strong><span>{n.detail}</span></span>
                <Icon name="chevron-right" size={14} className="faint" />
              </button>
              {n.kind === 'import' && (
                <button type="button" className="icon-btn" style={{ position: 'absolute', right: 30, top: 8, width: 24, height: 24 }}
                  aria-label="Dismiss" onClick={() => dismissImport(Number(n.id.slice(7)))}><Icon name="x" size={12} /></button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
