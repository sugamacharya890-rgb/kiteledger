import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { api, qs, type Page } from '../lib/api'
import { npr } from '../lib/money'
import { Icon, type IconName } from './Icon'

export interface PaletteScreen { to: string; label: string; icon: IconName; subtitle: string }
interface ProductHit { id: number; sku: string; name: string; sale_price_paisa: number }
type Item = { key: string; group: string; icon: IconName; label: string; hint: string; run: () => void }

/** Opens with ⌘K / Ctrl+K anywhere in the app (and the top bar's search). */
export function usePaletteShortcut(setOpen: (fn: (o: boolean) => boolean) => void) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [setOpen])
}

/**
 * Command palette: type to jump to any screen you can open, or to a product
 * by name, SKU or barcode. Arrow keys move, Enter opens, Esc closes.
 */
export function CommandPalette({ screens, products, onClose }: { screens: PaletteScreen[]; products: boolean; onClose: () => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<ProductHit[]>([])
  const [active, setActive] = useState(0)
  const navigate = useNavigate()
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const term = q.trim()
    if (!products || term.length < 2) { setHits([]); return }
    let cancelled = false
    const t = window.setTimeout(() => {
      api<Page<ProductHit>>(`products/${qs({ q: term, page_size: 6 })}`).then((r) => { if (!cancelled) setHits(r.results) }).catch(() => {})
    }, 180)
    return () => { cancelled = true; window.clearTimeout(t) }
  }, [q, products])

  const items = useMemo<Item[]>(() => {
    const term = q.trim().toLowerCase()
    const go = (to: string) => () => { onClose(); navigate(to) }
    const pages = screens
      .filter((s) => !term || `${s.label} ${s.subtitle}`.toLowerCase().includes(term))
      .map((s) => ({ key: s.to, group: 'Go to', icon: s.icon, label: s.label, hint: s.subtitle, run: go(s.to) }))
    const prods = hits.map((p) => ({ key: `p${p.id}`, group: 'Products', icon: 'package' as IconName, label: p.name, hint: `${p.sku} · ${npr(p.sale_price_paisa)}`,
      run: go(`/products?q=${encodeURIComponent(p.sku)}`) }))
    return [...pages, ...prods]
  }, [q, screens, hits, navigate, onClose])

  useEffect(() => setActive(0), [q])
  useEffect(() => {
    list.current?.querySelector<HTMLElement>('.palette-item.is-active')?.scrollIntoView({ block: 'nearest' })
  }, [active])

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Enter') { e.preventDefault(); items[active]?.run() }
    else if (e.key === 'Escape') { e.preventDefault(); onClose() }
  }

  let lastGroup = ''
  return createPortal(
    <div className="palette-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette" role="dialog" aria-modal="true" aria-label="Go to a screen or product">
        <div className="palette-input">
          <Icon name="search" size={20} className="faint" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            placeholder={products ? 'Go to a screen or find a product…' : 'Go to a screen…'} aria-label="Search screens and products"
            role="combobox" aria-expanded aria-controls="palette-list" aria-activedescendant={items[active] ? `pal-${items[active].key}` : undefined} />
          <kbd>esc</kbd>
        </div>
        <div className="palette-list" id="palette-list" role="listbox" ref={list}>
          {items.map((it, i) => {
            const head = it.group !== lastGroup ? <div className="palette-group" role="presentation">{(lastGroup = it.group)}</div> : null
            return (
              <div key={it.key}>
                {head}
                <button type="button" id={`pal-${it.key}`} role="option" aria-selected={i === active}
                  className={`palette-item ${i === active ? 'is-active' : ''}`} onMouseMove={() => setActive(i)} onClick={it.run}>
                  <Icon name={it.icon} size={17} /><span>{it.label}</span><small>{it.hint}</small>
                </button>
              </div>
            )
          })}
          {!items.length && <div className="notices-empty">{q.trim().length < 2 ? 'Type a screen or product name.' : `Nothing matches “${q.trim()}”.`}</div>}
        </div>
        <div className="palette-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>⌘</kbd> <kbd>K</kbd> toggle</span></div>
      </div>
    </div>,
    document.body,
  )
}
