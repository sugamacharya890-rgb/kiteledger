import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../lib/api'
import { Icon } from '../Icon'
import { useLoad } from '../ui'

interface SetupStatus { products: boolean; stock: boolean; suppliers: boolean; staff: boolean; sale: boolean }

const STEPS: { key: keyof SetupStatus; title: string; why: string; to: string; action: string }[] = [
  { key: 'products', title: 'Add your products', why: 'Name, price and VAT. Give opening stock in the same form', to: '/products', action: 'Products' },
  { key: 'stock', title: 'Put stock in', why: "The till can't sell what a branch doesn't have: opening stock, Inventory → Adjust, or a purchase", to: '/inventory', action: 'Inventory' },
  { key: 'suppliers', title: 'Add a supplier', why: 'So purchases record who you bought from and the VAT you can claim', to: '/purchasing', action: 'Purchasing' },
  { key: 'staff', title: 'Add your staff', why: 'Each person gets their own login and a role per branch', to: '/admin', action: 'Outlets & Team' },
  { key: 'sale', title: 'Make your first sale', why: 'Open a shift on a till, scan or search, take payment', to: '/pos', action: 'POS Till' },
]

const KEY = 'kl.setupDismissed'
const dismissed = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

/**
 * First-run checklist as a small pill in the dashboard header: progress ring,
 * "Setup 4/5"; it opens into the steps, can be dismissed for this device, and
 * disappears once everything is done.
 */
export function SetupPill() {
  const { data } = useLoad(() => api<SetupStatus>('setup-status'), [])
  const [open, setOpen] = useState(false)
  const [hidden, setHidden] = useState(dismissed)
  if (!data || hidden) return null
  const done = STEPS.filter((s) => data[s.key]).length
  if (done === STEPS.length) return null
  return (
    <div className="setup-pill-wrap">
      <span className="setup-pill">
        <button type="button" className="setup-pill-main" aria-expanded={open} onClick={() => setOpen(!open)} title="What's left to set up">
          <span className="setup-ring" aria-hidden style={{ ['--p' as string]: `${(done / STEPS.length) * 100}%` }} />
          Setup <span className="fig">{done}/{STEPS.length}</span>
        </button>
        <button type="button" className="setup-pill-x" aria-label="Dismiss setup" title="Dismiss (it won't come back on this device)"
          onClick={() => { try { localStorage.setItem(KEY, '1') } catch { /* this visit only */ } setHidden(true) }}>
          <Icon name="x" size={12} />
        </button>
      </span>
      {open && (
        <div className="setup-pop" role="dialog" aria-label="Setup steps">
          <ol className="setup-list">
            {STEPS.map((s) => (
              <li key={s.key} className={data[s.key] ? 'done' : ''}>
                <span className="setup-tick" aria-label={data[s.key] ? 'Done' : 'To do'}>{data[s.key] && <Icon name="check" size={14} />}</span>
                <span><span className="setup-title">{s.title}</span><span className="setup-why">{s.why}</span></span>
                {data[s.key] ? <span /> : <Link className="btn btn-default" to={s.to}>{s.action}</Link>}
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  )
}
