import { useEffect, useMemo, useRef, useState } from 'react'
import { adToBs, BS_MONTHS, bsMonthDays, bsToAd, fmtBs, longBs, type BsDate } from '../lib/bs'
import { Icon } from './Icon'
import { Segmented } from './ui'

const AD_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const pad = (n: number) => String(n).padStart(2, '0')
/** Today in Nepal (outlets keep Nepal time), as YYYY-MM-DD. */
export const todayNepal = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date())
const adLong = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

interface Cell { iso: string; label: number; sub: string }

function bsMonthCells(y: number, m: number): Cell[] | null {
  const days = bsMonthDays(y, m)
  if (days == null) return null
  return Array.from({ length: days }, (_, i) => {
    const iso = bsToAd({ y, m, d: i + 1 })!
    return { iso, label: i + 1, sub: String(Number(iso.slice(8))) }
  })
}

function adMonthCells(y: number, m: number): Cell[] {
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return Array.from({ length: days }, (_, i) => {
    const iso = `${y}-${pad(m)}-${pad(i + 1)}`
    return { iso, label: i + 1, sub: String(adToBs(iso)?.d ?? '') }
  })
}

/**
 * A date, chosen and shown in both calendars ("8 Kartik 2083 · 25 Oct 2026").
 * The value is an AD ISO date (what the API takes). The month grid can be BS
 * (default, with the AD day under each date) or AD; arrow keys move the day,
 * Enter picks it, Esc closes.
 */
export function DatePicker({ value, onChange, label = 'Date', allowEmpty }: {
  value: string; onChange: (iso: string) => void; label?: string; allowEmpty?: boolean
}) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<'bs' | 'ad'>('bs')
  const base = value || todayNepal()
  const [view, setView] = useState(() => monthOf(base, 'bs'))
  const ref = useRef<HTMLDivElement>(null)
  const today = todayNepal()

  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key, true)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key, true) }
  }, [open])

  const cells = useMemo(() => (mode === 'bs' ? bsMonthCells(view.y, view.m) : adMonthCells(view.y, view.m)) ?? [], [mode, view])
  const lead = cells.length ? new Date(`${cells[0].iso}T00:00:00`).getDay() : 0 // weekday of the 1st (Sunday first, as in Nepal)
  const title = mode === 'bs' ? `${BS_MONTHS[view.m - 1]} ${view.y}` : `${AD_MONTHS[view.m - 1]} ${view.y}`
  const step = (d: number) => setView((v) => { const m = v.m + d; return m < 1 ? { y: v.y - 1, m: 12 } : m > 12 ? { y: v.y + 1, m: 1 } : { y: v.y, m } })
  const pick = (iso: string) => { onChange(iso); setOpen(false) }
  const switchMode = (m: 'bs' | 'ad') => { setMode(m); setView(monthOf(value || today, m)) }
  const bs = value ? adToBs(value) : null

  const onGridKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!d) return
    e.preventDefault()
    const days = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.cal-day')]
    const i = days.indexOf(document.activeElement as HTMLButtonElement)
    days[Math.min(days.length - 1, Math.max(0, (i < 0 ? 0 : i) + d))]?.focus()
  }

  return (
    <div className="datepick" ref={ref}>
      <button type="button" className="datepick-btn" aria-haspopup="dialog" aria-expanded={open} aria-label={`${label}: ${value ? `${longBs(bs)}, ${adLong(value)}` : 'not set'}`}
        onClick={() => { setView(monthOf(value || today, mode)); setOpen(!open) }}>
        <span>{value ? <>{longBs(bs) || fmtBs(bs)} <span className="muted">· {adLong(value)}</span></> : <span className="muted">Choose a date</span>}</span>
        <Icon name="calendar" size={16} />
      </button>
      {open && (
        <div className="popover" role="dialog" aria-label={`Choose ${label.toLowerCase()}`}>
          <div className="cal-head">
            <button type="button" className="icon-btn" aria-label="Previous month" onClick={() => step(-1)}><Icon name="chevron-left" size={16} /></button>
            <strong aria-live="polite">{title}</strong>
            <button type="button" className="icon-btn" aria-label="Next month" onClick={() => step(1)}><Icon name="chevron-right" size={16} /></button>
          </div>
          <div className="cal-grid" role="grid" onKeyDown={onGridKey}>
            {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <span key={i} className="cal-dow" aria-hidden>{d}</span>)}
            {Array.from({ length: lead }, (_, i) => <span key={`l${i}`} />)}
            {cells.map((c) => (
              <button key={c.iso} type="button" className={`cal-day ${c.iso === value ? 'is-selected' : ''} ${c.iso === today ? 'is-today' : ''}`}
                aria-label={`${longBs(adToBs(c.iso))}, ${adLong(c.iso)}`} aria-pressed={c.iso === value} onClick={() => pick(c.iso)}>
                {c.label}<small>{c.sub}</small>
              </button>
            ))}
            {!cells.length && <span className="muted small" style={{ gridColumn: '1 / -1' }}>Outside the calendar this app knows (BS 2000–2099).</span>}
          </div>
          <div className="cal-foot">
            <Segmented size="sm" label="Calendar" value={mode} onChange={switchMode} options={[['bs', 'BS'], ['ad', 'AD']]} />
            <span style={{ display: 'flex', gap: 4 }}>
              {allowEmpty && value && <button type="button" className="btn btn-ghost btn-sm" onClick={() => pick('')}>Clear</button>}
              <button type="button" className="btn btn-sm" onClick={() => pick(today)}>Today</button>
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

function monthOf(iso: string, mode: 'bs' | 'ad'): { y: number; m: number } {
  if (mode === 'ad') return { y: Number(iso.slice(0, 4)), m: Number(iso.slice(5, 7)) }
  const b: BsDate | null = adToBs(iso)
  return b ? { y: b.y, m: b.m } : { y: 2083, m: 1 }
}
