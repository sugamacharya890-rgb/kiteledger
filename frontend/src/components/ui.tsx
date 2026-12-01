import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icon, initials, type IconName } from './Icon'
import { api, cursorPath, type Page } from '../lib/api'
import { moneyProblem, normalizeNumber, parseWhole } from '../lib/money'

export function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const reload = useCallback(() => {
    setLoading(true)
    fn()
      .then((d) => {
        setData(d)
        setError(null)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(reload, [reload])
  return { data, error, loading, reload, setData }
}

/** Cursor-paginated list with "Load more". */
export function usePaged<T>(path: string | null) {
  const [items, setItems] = useState<T[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(
    async (p: string, append: boolean) => {
      setLoading(true)
      try {
        const page = await api<Page<T>>(p)
        setItems((cur) => (append ? [...cur, ...page.results] : page.results))
        setNext(page.next)
        setError(null)
      } catch (e) {
        setError((e as Error).message)
      } finally {
        setLoading(false)
      }
    },
    [],
  )
  const reload = useCallback(() => {
    if (path) void load(path, false)
  }, [path, load])
  useEffect(reload, [reload])
  return { items, loading, error, reload, more: next ? () => load(cursorPath(next), true) : null }
}

/** `why`: shown next to the button while it is disabled, so a grey button
 *  always says what's missing ("Choose a supplier to save"). */
export function Button({
  kind = 'default', busy, why, children, ...rest
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'default' | 'primary' | 'danger' | 'ghost'; busy?: boolean; why?: string | null }) {
  // Busy keeps the label in place (no width jump) under a small spinner, and says so to screen readers.
  const button = (
    <button {...rest} className={`btn btn-${kind} ${busy ? 'is-busy' : ''} ${rest.className ?? ''}`} disabled={rest.disabled || busy}
      aria-busy={busy || undefined} title={rest.title || (rest.disabled && why) || undefined}>
      {children}
    </button>
  )
  if (!(rest.disabled && why && !busy)) return button
  return <><span className="muted small foot-why" role="note">{why}</span>{button}</>
}

/** A labelled input. `error` (shown in red, replacing the hint) says what's wrong with what was typed. */
export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-hint bad" role="alert">{error}</span> : hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

/**
 * Whole-number box for quantities. Unlike <input type="number">: the mouse
 * wheel can't change it, it can be emptied while typing (no jump back to 1, so
 * backspace + 5 gives 5, not 15), Nepali digits work, and decimals/letters are
 * refused as you type (a "." shows "Whole numbers only" rather than turning 1.5 into 15). The parent only ever gets a whole number in [min, max];
 * an empty or too-small box snaps back to `min` when you leave it. Focus
 * selects the number, so typing replaces it.
 */
export function QtyInput({ value, onChange, min = 0, max, className = 'input-sm', ...rest }: {
  value: number; onChange: (n: number) => void; min?: number; max?: number
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'min' | 'max'>) {
  const [text, setText] = useState(String(value))
  useEffect(() => {
    setText((t) => (parseWhole(t) === value ? t : String(value)))
  }, [value])
  const take = (raw: string, el: HTMLInputElement) => {
    // A decimal point or comma is never dropped (that turned "1.5" into 15): the
    // box shows what was typed, outlined as invalid with the browser's bubble
    // saying why, and goes back to the last whole number when you leave it.
    if (/[.,]/.test(raw)) {
      setText(raw) // shown as typed and marked invalid; the parent keeps the last whole number
      el.setCustomValidity('Whole numbers only (no decimals or commas)')
      el.reportValidity()
      return
    }
    el.setCustomValidity('')
    // Digits only (and a leading minus when negatives are allowed); over max becomes max.
    let clean = normalizeNumber(raw).replace(min < 0 ? /(?!^-)\D/g : /\D/g, '')
    const typed = parseWhole(clean)
    if (typed != null && max != null && typed > max) clean = String(max)
    setText(clean)
    const n = parseWhole(clean)
    if (n != null && n >= min) onChange(n)
  }
  return (
    <input {...rest} className={className} inputMode="numeric" autoComplete="off" value={text}
      onFocus={(e) => { e.target.select(); rest.onFocus?.(e) }}
      onChange={(e) => take(e.target.value, e.target)}
      aria-invalid={/[.,]/.test(text) || undefined}
      onBlur={(e) => {
        e.target.setCustomValidity('')
        if (/[.,]/.test(text)) {
          setText(String(value))
          rest.onBlur?.(e)
          return
        }
        const n = parseWhole(text)
        if (n == null || n < min) {
          setText(String(min))
          onChange(min)
        }
        rest.onBlur?.(e)
      }} />
  )
}

/**
 * Rupee box: keeps what you type as text (so "12" can become "120.50" without
 * the cursor jumping), accepts "Rs 500", "500/-" and Nepali digits, and shows
 * why an amount isn't usable. `onChange` gets the text; parse with toPaisa().
 */
export function MoneyInput({ value, onChange, ...rest }: {
  value: string; onChange: (raw: string) => void
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  // Focus selects what's there, so typing replaces a pre-filled amount (the
  // tendered box opens with the total) instead of appending to it.
  return <input {...rest} inputMode="decimal" autoComplete="off" value={value} aria-invalid={!!moneyProblem(value)}
    onFocus={(e) => { e.target.select(); rest.onFocus?.(e) }} onChange={(e) => onChange(e.target.value)} />
}

/**
 * Dialog. Once something has been typed into it, a stray click on the
 * backdrop no longer closes it (a half-filled form used to vanish), and Escape
 * asks first. The × button and the form's own Cancel close it as before.
 */
export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const edited = useRef(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      if (!edited.current || window.confirm('Close without saving? What you typed here will be lost.')) onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  // Rendered into <body>: a page that animates or blurs (transform, filter) would otherwise
  // become the backdrop's containing block and shrink the "full-screen" dim to the page box.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !edited.current && onClose()}>
      <div className={`modal ${wide ? 'modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onInput={() => { edited.current = true }}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><Icon name="x" size={14} /></button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

export function ErrorBox({ error }: { error: string | null | undefined }) {
  return error ? <div className="alert alert-error" role="alert"><Icon name="alert-circle" size={16} /><span>{error}</span></div> : null
}

/**
 * Segmented control (macOS / iOS): one choice of a few, instead of a row of
 * pills. Arrow keys move the choice; the selected segment slides in place.
 */
export function Segmented<T extends string | number>({ value, onChange, options, label, size }: {
  value: T; onChange: (v: T) => void; options: [T, ReactNode][]; label: string; size?: 'sm'
}) {
  const move = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const next = options[(i + d + options.length) % options.length][0]
    onChange(next)
    ;(e.currentTarget.parentElement?.children[(i + d + options.length) % options.length] as HTMLElement | undefined)?.focus()
  }
  return (
    <span className={`segmented ${size === 'sm' ? 'seg-sm' : ''}`} role="radiogroup" aria-label={label}>
      {options.map(([v, text], i) => (
        <button key={String(v)} type="button" role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1}
          onClick={() => onChange(v)} onKeyDown={(e) => move(e, i)}>{text}</button>
      ))}
    </span>
  )
}

/** On/off setting (iOS switch). Use for settings that apply at once, not for form choices that are saved later. */
export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return <input type="checkbox" role="switch" className="switch" aria-label={label} checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
}

/** An empty list says what goes there and offers the one action that fills it. */
export function EmptyState({ icon = 'inbox', title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} size={24} /></span>
      <strong>{title}</strong>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

/** A table row holding an EmptyState across all columns. */
export function EmptyRow({ cols, ...props }: { cols: number } & React.ComponentProps<typeof EmptyState>) {
  return <tr><td colSpan={cols} className="empty-cell"><EmptyState {...props} /></td></tr>
}

/** Filled search box (macOS toolbar search). */
export function SearchField({ value, onChange, placeholder = 'Search', className, autoFocus }: {
  value: string; onChange: (v: string) => void; placeholder?: string; className?: string; autoFocus?: boolean
}) {
  return (
    <span className={`input-icon search-field ${className ?? 'search'}`}>
      <Icon name="search" size={15} />
      <input type="search" value={value} placeholder={placeholder} aria-label={placeholder} autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape' && value) { e.stopPropagation(); onChange('') } }} />
    </span>
  )
}

export function Avatar({ name, size, accent }: { name: string | null | undefined; size?: 'sm' | 'lg'; accent?: boolean }) {
  return <span className={`avatar ${size ? `avatar-${size}` : ''} ${accent ? 'avatar-accent' : ''}`} aria-hidden>{initials(name)}</span>
}

export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'good' | 'warn' | 'bad' | 'info'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>
}

const STATUS_TONES: Record<string, 'neutral' | 'good' | 'warn' | 'bad' | 'info'> = {
  paid: 'good', received: 'good', finished: 'good', closed: 'neutral', success: 'good',
  open: 'info', ordered: 'info', in_transit: 'info', counting: 'info', partial: 'warn', draft: 'neutral',
  voided: 'bad', cancelled: 'bad', payment_orphan: 'bad', failed: 'bad', expired: 'bad',
}
// Normal, finished states read as plain text; a badge marks something to look at.
const QUIET_STATUSES = new Set(['paid', 'received', 'finished', 'closed', 'success', 'draft'])
export function Status({ value }: { value: string }) {
  const label = value.replace(/_/g, ' ')
  if (QUIET_STATUSES.has(value)) return <span className="status-quiet">{label.charAt(0).toUpperCase() + label.slice(1)}</span>
  return <Badge tone={STATUS_TONES[value] ?? 'neutral'}>{label}</Badge>
}

export function PageHead({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) {
  return (
    <div className="page-head">
      <div className="page-title">
        <h1>{title}</h1>
        {sub && <span className="page-sub">{sub}</span>}
      </div>
      <div className="page-actions">{children}</div>
    </div>
  )
}

export function LoadMore({ more, loading }: { more: (() => void) | null; loading: boolean }) {
  if (!more) return null
  return (
    <div className="load-more">
      <Button kind="ghost" onClick={more} busy={loading}>Show more</Button>
    </div>
  )
}

export function fmtDate(iso: string | null | undefined, withTime = true) {
  if (!iso) return '—'
  const d = new Date(iso)
  return withTime
    ? d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** Page sections as a segmented control; arrow keys move between them. Wrap the content in <TabPanel> so it cross-fades. */
export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: [T, string][] }) {
  const move = (e: React.KeyboardEvent, i: number) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const j = (i + d + tabs.length) % tabs.length
    onChange(tabs[j][0])
    ;(e.currentTarget.parentElement?.children[j] as HTMLElement | undefined)?.focus()
  }
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([k, label], i) => (
        <button key={k} type="button" role="tab" aria-selected={value === k} tabIndex={value === k ? 0 : -1}
          className={value === k ? 'tab active' : 'tab'} onClick={() => onChange(k)} onKeyDown={(e) => move(e, i)}>
          {label}
        </button>
      ))}
    </div>
  )
}

/** Tab content that cross-fades when the tab changes (``k`` = the current tab). */
export function TabPanel({ k, children }: { k: string; children: ReactNode }) {
  return <div key={k} className="tab-panel" role="tabpanel">{children}</div>
}

/** "How this page works": a short note at the top of a page. Hidden per
 *  browser once dismissed, and brought back with the small link it leaves. */
export function Guide({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const key = `ims.guide.${id}`
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(key) !== 'hidden'
    } catch {
      return true
    }
  })
  const toggle = (v: boolean) => {
    setOpen(v)
    try {
      if (v) localStorage.removeItem(key)
      else localStorage.setItem(key, 'hidden')
    } catch {
      /* private mode: just this visit */
    }
  }
  if (!open) return <button type="button" className="link guide-reopen" onClick={() => toggle(true)}>How this page works</button>
  return (
    <aside className="guide" aria-label={title}>
      <div className="guide-head">
        <strong>{title}</strong>
        <button type="button" className="link" onClick={() => toggle(false)}>Hide</button>
      </div>
      <div className="guide-body">{children}</div>
    </aside>
  )
}

/** For people who can open a page but not change anything on it: says so,
 *  instead of leaving them looking for buttons their role doesn't get. */
export function ViewOnly({ children }: { children: ReactNode }) {
  return <div className="alert alert-info" role="note"><Icon name="eye" size={16} /><span><strong>View only.</strong> {children}</span></div>
}

/**
 * Placeholders shaped like what's coming, so the page doesn't jump when it
 * arrives. Static grey blocks: the style rules forbid looping animation.
 * `aria-busy` tells screen readers something is loading.
 */
export function SkeletonRows({ cols, rows = 6 }: { cols: number; rows?: number }) {
  return (
    <>
      {Array.from({ length: rows }, (_, r) => (
        <tr key={r} className="skel-row" aria-hidden>
          {Array.from({ length: cols }, (_, c) => <td key={c}><span className="skel skel-text" style={{ width: `${55 + ((r * 7 + c * 13) % 40)}%` }} /></td>)}
        </tr>
      ))}
    </>
  )
}

export function PageSkeleton({ tiles = 0, rows = 8 }: { tiles?: number; rows?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading">
      <div className="page-head"><span className="skel skel-title" /></div>
      {tiles > 0 && (
        <div className="tiles">
          {Array.from({ length: tiles }, (_, i) => <div key={i} className="tile"><span className="skel skel-text" /><span className="skel skel-figure" /></div>)}
        </div>
      )}
      <div className="card flush">
        <table className="table"><tbody><SkeletonRows cols={5} rows={rows} /></tbody></table>
      </div>
    </div>
  )
}

/**
 * A button that opens a small menu (macOS pull-down): closes on outside click,
 * Escape, or when an item calls ``close``. Items use .menu-item / .menu-sep.
 */
export function Menu({ label, button, className, buttonClass = 'tb-pill', align, chevron = true, children }: {
  label: string; button: ReactNode; className?: string; buttonClass?: string; align?: 'right'; chevron?: boolean
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); (ref.current?.firstElementChild as HTMLElement | null)?.focus() } }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open])
  return (
    <div className={`menu ${className ?? ''}`} ref={ref}>
      <button type="button" className={buttonClass} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={label} onClick={() => setOpen(!open)}>
        {button}
        {chevron && <Icon name="chevron" size={14} className="tb-chev" />}
      </button>
      {open && <div className={`menu-pop ${align ?? ''}`} role="menu">{children(() => setOpen(false))}</div>}
    </div>
  )
}
