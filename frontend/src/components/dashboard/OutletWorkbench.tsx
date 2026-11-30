import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth'
import { api } from '../../lib/api'
import { npr } from '../../lib/money'
import { count } from '../analytics'
import { Icon } from '../Icon'
import type { BranchSummary } from '../stats'
import { Button, ErrorBox } from '../ui'
import { exportWorkbook, loadAnalytics, METHOD_LABELS, type Analytics, type DashboardData } from './data'
import { RemoveOutletModal } from './OutletModals'

interface Shift { id: number; register_code: string; cashier_name: string; status: string; opened_at: string }
interface BranchInfo { id: number; address: string; is_active: boolean }

/** Open tills per branch: one `pos/shifts` call per outlet, sent as that branch (the API is branch-scoped). */
function useOpenShifts(ids: number[]) {
  const [shifts, setShifts] = useState<Record<number, Shift[] | null>>({})
  const key = ids.join(',')
  useEffect(() => {
    let cancelled = false
    for (const id of key ? key.split(',').map(Number) : []) {
      api<{ results: Shift[] } | Shift[]>('pos/shifts', { branch: id })
        .then((r) => {
          const rows = Array.isArray(r) ? r : r.results
          if (!cancelled) setShifts((s) => ({ ...s, [id]: rows.filter((x) => x.status === 'open') }))
        })
        .catch(() => { if (!cancelled) setShifts((s) => ({ ...s, [id]: null })) })
    }
    return () => { cancelled = true }
  }, [key])
  return shifts
}

const issuesOf = (b: BranchSummary, fonepay: number) => b.stock_conflicts + b.negative_stock + b.needs_review + b.low_stock + b.pending_pos + fonepay

function StockHealth({ b }: { b: BranchSummary }) {
  if (b.negative_stock) return <span className="health bad">{b.negative_stock} negative</span>
  // out_of_stock includes products never stocked here; those aren't a warning, just a count.
  const ranOut = b.out_of_stock - (b.not_stocked ?? 0)
  if (ranOut > 0) return <span className="health warn">{ranOut} out</span>
  if (b.low_stock) return <span className="health warn">{b.low_stock} low</span>
  if (b.not_stocked) return <span className="health ok">Stock OK · {b.not_stocked} not stocked</span>
  return <span className="health ok">Stock OK</span>
}

const time = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kathmandu' })

/** Row 3: outlets on the left, the selected one in the dark inspector on the right. */
export function OutletWorkbench({ data, selected, onSelect, orgName, canManage }: {
  data: DashboardData; selected: number | null; onSelect: (id: number) => void; orgName: string; canManage: boolean
}) {
  const ids = useMemo(() => data.branches.map((b) => b.branch_id), [data.branches])
  const shifts = useOpenShifts(ids)
  const [attentionOnly, setAttentionOnly] = useState(false)
  const fonepayBy = (code: string) => data.fonepay_mismatches.filter((m) => m.branch__code === code).length
  const attention = {
    conflicts: data.branches.reduce((a, b) => a + b.stock_conflicts, 0),
    fonepay: data.fonepay_mismatches.length,
    review: data.branches.reduce((a, b) => a + b.needs_review, 0),
    low: data.totals.low_stock,
    pos: data.totals.pending_pos,
  }
  const attentionTotal = attention.conflicts + attention.fonepay + attention.review + attention.low + attention.pos
  const ATTENTION_ROWS = [
    ['conflicts', 'Stock conflicts', 'oversold while offline', 'bad'], ['fonepay', 'FonePay mismatches', 'payment vs bill', 'bad'],
    ['review', 'Sales to review', '', 'warn'], ['low', 'Low stock', 'at or below reorder point', 'warn'], ['pos', 'Purchase orders pending', '', ''],
  ] as const
  const rows = attentionOnly ? data.branches.filter((b) => issuesOf(b, fonepayBy(b.code)) > 0) : data.branches
  const current = data.branches.find((b) => b.branch_id === selected) ?? data.branches[0]

  return (
    <div className="workbench">
      <div className="workbench-left">
      <section className="panel outlets">
        <header className="panel-head">
          <h2>Outlets <span className="muted fig">{data.branches.length}</span></h2>
          {attentionOnly && <button type="button" className="link small" onClick={() => setAttentionOnly(false)}>Show all outlets</button>}
        </header>
        <ul className="outlet-list" role="listbox" aria-label="Outlets">
          {rows.map((b) => {
            const open = shifts[b.branch_id]
            return (
              <li key={b.branch_id}>
                <button type="button" role="option" aria-selected={current?.branch_id === b.branch_id}
                  className={`outlet-row ${current?.branch_id === b.branch_id ? 'is-on' : ''}`} onClick={() => onSelect(b.branch_id)}>
                  <span className="outlet-code">{b.code}</span>
                  <span className="outlet-main">
                    <strong>{b.name}</strong>
                    <span className="outlet-meta">
                      {open === undefined ? <span className="muted">…</span>
                        : open === null ? null
                          : open.length ? <span className="till on">{open.length} till{open.length > 1 ? 's' : ''} open</span> : <span className="till">Closed</span>}
                      <StockHealth b={b} />
                    </span>
                  </span>
                  <span className="outlet-fig">
                    <strong className="fig">{npr(b.today.total_paisa)}</strong>
                    <span className="muted fig">{count(b.today.count)} bills</span>
                  </span>
                </button>
              </li>
            )
          })}
          {!rows.length && <li className="muted outlet-empty">Nothing needs attention</li>}
        </ul>
      </section>
      {/* Exceptions only: a row appears when its count is above zero; all clear is one calm line. */}
      <section className={`panel attention-card ${attentionTotal ? '' : 'is-clear'}`} aria-label="Needs attention">
        {attentionTotal === 0 ? (
          <p className="attn-clear"><Icon name="check" size={16} /> All outlets healthy <span className="muted">— 0 issues</span></p>
        ) : (
          <>
            <header className="panel-head">
              <h2>Needs attention <span className="muted fig">{attentionTotal}</span></h2>
              <button type="button" className={`attn-pill ${attentionOnly ? 'is-on' : ''}`} aria-pressed={attentionOnly} onClick={() => setAttentionOnly(!attentionOnly)}>
                {attentionOnly ? 'Showing these outlets' : 'Show only these outlets'}
              </button>
            </header>
            <ul className="attn-rows">
              {ATTENTION_ROWS.filter(([k]) => attention[k] > 0).map(([k, label, hint, tone]) => (
                <li key={k} className={tone ? `attn-${tone}` : ''}>
                  <span>{label}{hint && <span className="muted small"> · {hint}</span>}</span>
                  <strong className="fig">{attention[k]}</strong>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
      </div>
      {current && <Inspector key={current.branch_id} b={current} shifts={shifts[current.branch_id]} orgName={orgName} canManage={canManage} />}
    </div>
  )
}

function Inspector({ b, shifts, orgName, canManage }: { b: BranchSummary; shifts: Shift[] | null | undefined; orgName: string; canManage: boolean }) {
  const { me, selectBranch } = useAuth()
  const navigate = useNavigate()
  const [mix, setMix] = useState<Analytics | null>(null)
  const [info, setInfo] = useState<BranchInfo | null>(null)
  const [removing, setRemoving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [exporting, setExporting] = useState(false)
  const perms = me?.branches.find((x) => x.id === b.branch_id)?.permissions ?? []

  useEffect(() => {
    let cancelled = false
    loadAnalytics(7, b.branch_id).then((a) => { if (!cancelled) setMix(a) }).catch(() => {})
    api<BranchInfo[]>('branches').then((list) => { if (!cancelled) setInfo(list.find((x) => x.id === b.branch_id) ?? null) }).catch(() => {})
    return () => { cancelled = true }
  }, [b.branch_id])

  const go = async (path: string) => {
    await selectBranch(b.branch_id)
    navigate(path)
  }
  const mixTotal = mix?.payment_mix.reduce((a, m) => a + m.amount_paisa, 0) ?? 0
  const avg = b.today.count ? Math.round(b.today.total_paisa / b.today.count) : 0

  return (
    <section className="panel inspector" aria-label={`${b.name} details`} aria-live="polite">
      <header className="insp-head">
        <span className="insp-code">{b.code}</span>
        <div>
          <h2>{b.name}</h2>
          <p>{info?.address || b.timezone}{info && !info.is_active && <span className="insp-flag">inactive</span>}</p>
        </div>
      </header>

      <div className="insp-hero">
        <span className="insp-label">Today</span>
        <strong className="fig">{npr(b.today.total_paisa)}</strong>
        <span className="insp-sub fig">{count(b.today.count)} bills{avg ? ` · avg ${npr(avg)}` : ''}</span>
      </div>

      <dl className="insp-rows">
        <div><dt>This week</dt><dd className="fig">{npr(b.week.total_paisa)}</dd></div>
        <div><dt>This month</dt><dd className="fig">{npr(b.month.total_paisa)}</dd></div>
        <div><dt>Inventory value</dt><dd className="fig">{npr(b.inventory_value_paisa)}</dd></div>
        <div><dt>Stock</dt><dd><StockHealth b={b} /></dd></div>
      </dl>

      <div className="insp-block">
        <span className="insp-label">How customers paid <span className="insp-dim">last 7 days</span></span>
        {!mix ? <span className="insp-dim">…</span> : mixTotal === 0 ? <span className="insp-dim">No payments yet</span> : (
          <>
            <div className="mix-bar" aria-hidden>
              {mix.payment_mix.map((m) => <span key={m.method} className={`mix-${m.method}`} style={{ flexGrow: m.amount_paisa }} />)}
            </div>
            <ul className="mix-legend">
              {mix.payment_mix.map((m) => (
                <li key={m.method}><i className={`mix-${m.method}`} />{METHOD_LABELS[m.method] ?? m.method}<span className="fig">{npr(m.amount_paisa)}</span></li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="insp-block">
        <span className="insp-label">On shift</span>
        {shifts === undefined ? <span className="insp-dim">…</span>
          : shifts === null ? <span className="insp-dim">You can't see this outlet's tills</span>
            : !shifts.length ? <span className="insp-dim">No till open</span>
              : <ul className="insp-staff">{shifts.map((s) => <li key={s.id}><span>{s.cashier_name}</span><span className="insp-dim">{s.register_code} · since <span className="fig">{time(s.opened_at)}</span></span></li>)}</ul>}
      </div>

      <ErrorBox error={error} />
      <div className="insp-actions">
        <Button kind="primary" disabled={!perms.includes('reports.view')} why={perms.includes('reports.view') ? null : 'No report access at this outlet'}
          onClick={() => void go('/reports')}>Open full branch report</Button>
        <Button disabled={!perms.includes('pos.sell')} why={perms.includes('pos.sell') ? null : 'No till access at this outlet'} title={`Open the till at ${b.code}`}
          onClick={() => void go('/pos')}>Open POS Till</Button>
        <Button busy={exporting} onClick={async () => {
          setError(null)
          setExporting(true)
          try {
            await exportWorkbook({ orgName, days: 30, branch: b.branch_id, businessWide: true })
          } catch (e) {
            setError((e as Error).message)
          } finally {
            setExporting(false)
          }
        }}><Icon name="download" size={15} /> Export outlet Excel</Button>
        {canManage && <Button kind="ghost" className="insp-remove" onClick={() => setRemoving(true)}>Remove outlet…</Button>}
      </div>
      {removing && <RemoveOutletModal outlet={{ code: b.code, name: b.name }} onClose={() => setRemoving(false)} />}
    </section>
  )
}
