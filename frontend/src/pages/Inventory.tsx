import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth'
import { BranchFixed } from '../components/BranchPicker'
import { Icon } from '../components/Icon'
import type { BranchAccess } from '../lib/types'
import { Availability, ProductDetail } from '../components/ProductDetail'
import { Badge, Button, EmptyRow, ErrorBox, Field, fmtDate, Guide, LoadMore, Modal, PageHead, QtyInput, SearchField, Segmented, SkeletonRows, Switch, Tabs, useLoad, usePaged, ViewOnly } from '../components/ui'
import { toast } from '../lib/toast'
import { api, cursorPath, qs, type Page } from '../lib/api'
import { npr, toRupeesInput } from '../lib/money'
import { Tile } from '../components/stats'

/** One product at this branch. ``id`` is the stock row, null while ``stocked`` is false (never stocked here). */
interface Item {
  id: number | null; product: number; stocked: boolean; sku: string; name: string; unit: string; category: string | null
  quantity_on_hand: number; reorder_point: number; reorder_qty: number; weighted_avg_cost_paisa: number
  allow_negative: boolean; value_paisa: number; supplier: number | null
}

/** What a purchase order line starts at when ordering from Inventory. */
interface ReorderLine { product: number; name: string; qty: number; cost: string }

/** Suggested order: the item's reorder quantity, or else enough to get back to
 *  twice its reorder point (at least 1). */
function reorderLine(i: Item): ReorderLine {
  const qty = i.reorder_qty > 0 ? i.reorder_qty : Math.max(1, i.reorder_point * 2 - Math.max(i.quantity_on_hand, 0))
  return { product: i.product, name: i.name, qty, cost: toRupeesInput(i.weighted_avg_cost_paisa) }
}

const FILTERS: Filter[] = ['all', 'low', 'out', 'negative', 'not_stocked']
const EMPTY_TITLE: Record<Filter, string> = {
  all: 'No products yet', low: 'Nothing is running low', out: 'Nothing is out of stock', negative: 'Nothing is below zero', not_stocked: 'Every product is stocked here',
}
const EMPTY: Record<Filter, string> = {
  all: 'Every product in the business gets a row here with what this branch has on hand. Add them on Products, or import a file.',
  low: 'A product shows here once it has a reorder point (set one with the gear icon) and its stock is at or below it.',
  out: 'Products that ran out at this branch show here.',
  negative: 'Products sold past zero show here, to be recounted.',
  not_stocked: 'Products this branch has never had show here.',
}
interface Movement {
  id: number; sku: string; name: string; type: string; qty: number; unit_cost_paisa: number; ref: string
  ref_type: string; at: string; by_name: string | null; reason: string
}

/** ``out_of_stock`` includes the ``not_stocked`` products (never stocked here). */
interface Summary { items: number; inventory_value_paisa: number; low_stock: number; out_of_stock: number; not_stocked: number; negative_stock: number }
type Filter = 'all' | 'low' | 'out' | 'negative' | 'not_stocked'

export default function Inventory() {
  const { can, branch } = useAuth()
  const [tab, setTab] = useState<'stock' | 'movements'>('stock')
  // The filter lives in the URL (?filter=low), so the dashboard's "Low stock" can link straight here.
  const [params, setParams] = useSearchParams()
  const filter: Filter = FILTERS.includes(params.get('filter') as Filter) ? (params.get('filter') as Filter) : 'all'
  const setFilter = (f: Filter) => setParams(f === 'all' ? {} : { filter: f }, { replace: true })
  const navigate = useNavigate()
  const [ordering, setOrdering] = useState(false)
  const [orderError, setOrderError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [adjusting, setAdjusting] = useState<Item | null>(null)
  const [settings, setSettings] = useState<Item | null>(null)
  const [viewing, setViewing] = useState<Item | null>(null)
  const summary = useLoad(() => api<Summary>(`inventory/summary/${qs({ b: branch?.id })}`), [branch?.id])
  const flags = { low: filter === 'low' ? 1 : null, out: filter === 'out' ? 1 : null, negative: filter === 'negative' ? 1 : null, not_stocked: filter === 'not_stocked' ? 1 : null }
  const stock = usePaged<Item>(tab === 'movements' ? null : `inventory/${qs({ q, ...flags, b: branch?.id })}`)
  const moves = usePaged<Movement>(tab === 'movements' ? `movements/${qs({ b: branch?.id })}` : null)
  const canAdjust = can('inventory.adjust')
  const canOrder = can('purchasing.manage')
  const order = (items: Item[]) => {
    const suppliers = new Set(items.map((i) => i.supplier))
    navigate('/purchasing', { state: { reorder: items.map(reorderLine), supplier: suppliers.size === 1 ? [...suppliers][0] : null } })
  }
  /** Every item in the current filter (not just the loaded page), then a new PO with them. */
  const orderAll = async () => {
    setOrdering(true)
    setOrderError(null)
    try {
      const all: Item[] = []
      let path: string | null = `inventory/${qs({ ...flags, b: branch?.id })}`
      while (path && all.length < 500) {
        const page: Page<Item> = await api<Page<Item>>(path)
        all.push(...page.results)
        path = page.next ? cursorPath(page.next) : null
      }
      order(all)
    } catch (e) {
      setOrderError((e as Error).message)
    } finally {
      setOrdering(false)
    }
  }
  const s = summary.data
  const refresh = () => { stock.reload(); summary.reload() }

  return (
    <div>
      <PageHead title="Stock" sub={`${branch?.name ?? ''}${branch ? ` (${branch.code})` : ''} · every product in the business, with what this branch has on hand`}>
        <Tabs value={tab} onChange={setTab} tabs={[['stock', 'On hand'], ['movements', 'Movements']]} />
      </PageHead>
      {!canAdjust && <ViewOnly>Adjusting stock and reorder points needs a stock role at this branch (manager or inventory clerk). Ask your manager if something here looks wrong.</ViewOnly>}
      <Guide id="inventory" title="Stock at this branch">
        <ul>
          <li>Every product in the business has a row. <strong>Not stocked here</strong> means this branch has never had any (0 on hand). Every change is logged under <strong>Movements</strong>.</li>
          <li>Stock comes in through <strong>Purchasing → Receive goods</strong>, or <strong>Adjust → In</strong> for opening stock and found items.</li>
          <li>It goes out through sales, transfers and <strong>Adjust → Out</strong> (damage, loss). Set a reorder point with the gear icon to get low-stock warnings.</li>
        </ul>
      </Guide>
      <div className="tiles">
        <Tile label="Products tracked" value={s?.items ?? '—'} active={tab === 'stock' && filter === 'all'}
          onClick={() => { setTab('stock'); setFilter('all') }} action="Show all" />
        <Tile label="Stock value" value={s ? npr(s.inventory_value_paisa) : '—'} sub="on hand × weighted-avg cost" />
        <Tile label="Low stock" value={s?.low_stock ?? '—'} tone={s?.low_stock ? 'warn' : undefined} sub="at or below reorder point"
          active={tab === 'stock' && filter === 'low'} onClick={() => { setTab('stock'); setFilter('low') }}
          action={s?.low_stock ? 'Show items' : 'Set reorder points'} />
        <Tile label="Out of stock" value={s?.out_of_stock ?? '—'} tone={s?.out_of_stock ? 'bad' : undefined}
          sub={s?.negative_stock ? `${s.negative_stock} below zero — recount` : s?.not_stocked ? `${s.not_stocked} never stocked here` : 'nothing on hand'}
          active={tab === 'stock' && (filter === 'out' || filter === 'negative')}
          onClick={() => { setTab('stock'); setFilter(s?.negative_stock && !s.out_of_stock ? 'negative' : 'out') }}
          action={s?.out_of_stock || s?.negative_stock ? 'Show items' : undefined} />
      </div>
      <ErrorBox error={stock.error || moves.error || summary.error} />
      {tab === 'stock' ? (
        <>
          <div className="toolbar">
            <Segmented label="Show" value={filter} onChange={setFilter}
              options={[['all', 'All'], ['low', 'Low'], ['out', 'Out'], ['not_stocked', 'Not stocked here'], ['negative', 'Below zero']]} />
            <SearchField className="toolbar-search" placeholder="Search product or SKU" value={q} onChange={setQ} />
          </div>
          {(filter === 'low' || filter === 'out') && stock.items.length > 0 && (
            <div className="alert alert-warn restock-bar">
              <span>
                {filter === 'low' ? `${s?.low_stock ?? stock.items.length} product(s) at or below their reorder point.` : `${s?.out_of_stock ?? stock.items.length} product(s) with nothing on hand.`}
                {' '}Order them from a supplier, or ask another branch to send some: the sending branch starts the
                transfer from its own <strong>Transfers</strong> screen.
              </span>
              <span className="row-actions">
                {canOrder
                  ? <Button kind="primary" busy={ordering} onClick={() => void orderAll()}><Icon name="truck" size={16} /> Order these</Button>
                  : <span className="muted small">Ask someone with purchasing access to order them.</span>}
              </span>
            </div>
          )}
          <ErrorBox error={orderError} />
          {filter === 'negative' && stock.items.length > 0 && (
            <div className="alert alert-warn">Below zero means more was sold than the system knew about. Count these shelves and correct them with <strong>Adjust</strong>, or start a <strong>Stocktake</strong>.</div>
          )}
          <div className="card flush">
            <table className="table">
              <thead>
                <tr><th>Product</th><th className="hide-sm">Category</th><th className="num">On hand</th><th className="num hide-sm">Reorder at</th><th className="num hide-sm">Avg cost</th><th className="num hide-sm">Value</th><th className="hide-sm">Availability</th><th /></tr>
              </thead>
              <tbody>
                {stock.items.map((i) => (
                  <tr key={i.product} className="clickable" onClick={() => setViewing(i)}>
                    <td>
                      <div className="cell-user">
                        <span className="prod-thumb"><Icon name="package" size={18} /></span>
                        <div>
                          <div className="cell-strong">{i.name}</div>
                          <div className="mono muted small">{i.sku}{i.allow_negative && <> · <Badge>neg. allowed</Badge></>}</div>
                        </div>
                      </div>
                    </td>
                    <td className="hide-sm">{i.category ?? <span className="muted">—</span>}</td>
                    <td className={`num ${i.quantity_on_hand < 0 ? 'text-bad' : i.stocked && i.quantity_on_hand <= i.reorder_point ? 'text-warn' : ''}`}>
                      {i.quantity_on_hand} <span className="muted small">{i.unit}</span>
                    </td>
                    <td className="num hide-sm">{i.reorder_point || <span className="zero">—</span>}</td>
                    <td className="num hide-sm">{i.stocked ? npr(i.weighted_avg_cost_paisa) : <span className="zero">—</span>}</td>
                    <td className="num hide-sm">{i.stocked ? npr(i.value_paisa) : <span className="zero">—</span>}</td>
                    <td className="hide-sm"><Availability onHand={i.quantity_on_hand} reorderPoint={i.reorder_point} stocked={i.stocked} /></td>
                    <td className="row-actions" onClick={(e) => e.stopPropagation()}>
                      {canOrder && (i.quantity_on_hand <= 0 || i.quantity_on_hand <= i.reorder_point) && (
                        <Button kind="ghost" title="New purchase order for this product" onClick={() => order([i])}>Order</Button>
                      )}
                      {canAdjust && <Button kind="ghost" onClick={() => setAdjusting(i)}>Adjust</Button>}
                      {canAdjust && <button className="icon-btn" title="Stock settings" aria-label="Stock settings" onClick={() => setSettings(i)}><Icon name="settings" size={16} /></button>}
                    </td>
                  </tr>
                ))}
                {!stock.items.length && stock.loading && <SkeletonRows cols={8} />}
                {!stock.items.length && !stock.loading && (q
                  ? <EmptyRow cols={8} icon="search" title={`No products match “${q}”`} action={<Button onClick={() => setQ('')}>Clear search</Button>}>Search looks at names and SKUs.</EmptyRow>
                  : <EmptyRow cols={8} icon={filter === 'all' ? 'boxes' : 'check'} title={EMPTY_TITLE[filter]}
                      action={filter === 'all' ? <Link className="btn btn-primary" to="/products">Add products</Link> : <Button onClick={() => setFilter('all')}>Show all products</Button>}>
                      {EMPTY[filter]}
                    </EmptyRow>)}
              </tbody>
            </table>
            <LoadMore more={stock.more} loading={stock.loading} />
          </div>
        </>
      ) : (
        <div className="card flush">
          <table className="table">
            <thead><tr><th>When</th><th>Product</th><th className="hide-sm">Type</th><th className="num">Qty</th><th className="num hide-sm">Unit cost</th><th className="hide-sm">Ref</th><th className="hide-sm">By</th><th className="hide-sm">Reason</th></tr></thead>
            <tbody>
              {moves.items.map((m) => (
                <tr key={m.id}>
                  <td>{fmtDate(m.at)}</td>
                  <td><span className="cell-strong">{m.name}</span> <span className="mono muted small">{m.sku}</span></td>
                  <td className="hide-sm"><span className="cap">{m.type.replace(/_/g, ' ')}</span></td>
                  <td className={`num fig ${m.qty < 0 ? 'text-bad' : 'text-good'}`}>{m.qty > 0 ? `+${m.qty}` : m.qty.toString().replace('-', '−')}</td>
                  <td className="num hide-sm">{npr(m.unit_cost_paisa)}</td>
                  <td className="muted small hide-sm">{m.ref_type} {m.ref}</td>
                  <td className="hide-sm">{m.by_name}</td>
                  <td className="small hide-sm">{m.reason}</td>
                </tr>
              ))}
              {!moves.items.length && moves.loading && <SkeletonRows cols={8} />}
              {!moves.items.length && !moves.loading && (
                <EmptyRow cols={8} icon="layers" title="No stock movements yet"
                  action={canOrder ? <Link className="btn btn-default" to="/purchasing">Receive goods</Link> : undefined}>
                  Every sale, purchase, transfer and adjustment at this branch is logged here, newest first.
                </EmptyRow>
              )}
            </tbody>
          </table>
          <LoadMore more={moves.more} loading={moves.loading} />
        </div>
      )}
      {viewing && (
        <ProductDetail
          productId={viewing.product}
          stock={viewing}
          onClose={() => setViewing(null)}
          actions={canAdjust && (
            <>
              <Button onClick={() => { setAdjusting(viewing); setViewing(null) }}>Adjust stock</Button>
              <Button kind="ghost" onClick={() => { setSettings(viewing); setViewing(null) }}><Icon name="settings" size={16} /> Settings</Button>
            </>
          )}
        />
      )}
      {adjusting && branch && <AdjustModal item={adjusting} branch={branch} onClose={() => setAdjusting(null)} onDone={() => { setAdjusting(null); refresh() }} />}
      {settings && branch && <SettingsModal item={settings} branch={branch} onClose={() => setSettings(null)} onDone={() => { setSettings(null); refresh() }} />}
    </div>
  )
}

/** The row is this branch's stock, so the branch is shown (and sent), not picked. */
function AdjustModal({ item, branch, onClose, onDone }: { item: Item; branch: BranchAccess; onClose: () => void; onDone: () => void }) {
  const [dir, setDir] = useState<'in' | 'out'>('out')
  const [qty, setQty] = useState(1)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)
  const n = qty
  return (
    <Modal title={`Adjust ${item.name}`} onClose={onClose}>
      <ErrorBox error={error} />
      <p className="muted">On hand at {branch.code}: {item.quantity_on_hand}. Adjustments are logged as stock movements at the current average cost.</p>
      <BranchFixed name={branch.name} code={branch.code} />
      <div className="form-grid">
        <Field label="Direction" hint={dir === 'out' ? 'Damage, loss, expiry' : 'Found, correction, opening stock'}>
          <Segmented label="Direction" value={dir} onChange={setDir} options={[['out', <><Icon name="minus" size={14} /> Remove</>], ['in', <><Icon name="plus" size={14} /> Add</>]]} />
        </Field>
        <Field label="Quantity"><QtyInput className="" min={1} value={qty} onChange={setQty} /></Field>
      </div>
      <Field label="Reason"><input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      <div className="modal-foot">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          kind="primary"
          disabled={!(n > 0) || !reason.trim()}
          why={!(n > 0) ? 'Enter a quantity' : 'Enter a reason (it goes in the stock movement log)'}
          onClick={async () => {
            setError(null)
            try {
              await api('inventory/adjust/', { branch: branch.id, body: { branch: branch.id, product: item.product, qty: dir === 'in' ? n : -n, reason } })
              toast.success(`${item.name}: ${dir === 'in' ? 'added' : 'removed'} ${n}`, { detail: `Logged as a stock movement at ${branch.code}` })
              onDone()
            } catch (e) {
              setError((e as Error).message)
            }
          }}
        >
          Save adjustment
        </Button>
      </div>
    </Modal>
  )
}

function SettingsModal({ item, branch, onClose, onDone }: { item: Item; branch: BranchAccess; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ reorder_point: item.reorder_point, reorder_qty: item.reorder_qty, allow_negative: item.allow_negative })
  const [error, setError] = useState<string | null>(null)
  return (
    <Modal title={`${item.name} — stock settings`} onClose={onClose}>
      <ErrorBox error={error} />
      <BranchFixed name={branch.name} code={branch.code} />
      <div className="form-grid">
        <Field label="Reorder point"><QtyInput className="" min={0} value={f.reorder_point} onChange={(n) => setF({ ...f, reorder_point: n })} /></Field>
        <Field label="Reorder quantity"><QtyInput className="" min={0} value={f.reorder_qty} onChange={(n) => setF({ ...f, reorder_qty: n })} /></Field>
      </div>
      <div className="switch-row">
        <span><strong>Allow selling below zero</strong><span className="muted small">For fast movers whose count lags; flagged for recount</span></span>
        <Switch label="Allow selling below zero" checked={f.allow_negative} onChange={(v) => setF({ ...f, allow_negative: v })} />
      </div>
      <div className="modal-foot">
        <Button onClick={onClose}>Cancel</Button>
        <Button kind="primary" onClick={async () => {
          setError(null)
          try {
            // By product, so a product never stocked here can get a reorder point too.
            await api('inventory/settings/', { branch: branch.id, body: { branch: branch.id, product: item.product, ...f } })
            toast.success('Stock settings saved', { detail: `${item.name} at ${branch.code}` })
            onDone()
          } catch (e) {
            setError((e as Error).message)
          }
        }}>Save</Button>
      </div>
    </Modal>
  )
}
