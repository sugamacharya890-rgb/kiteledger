import { useEffect, useRef, useState } from 'react'
import { dismissToast, useToasts, type Toast } from '../lib/toast'
import { Icon, type IconName } from './Icon'

const ICON: Record<Toast['kind'], IconName> = { success: 'check', warning: 'alert', error: 'x', info: 'info' }

/** One toast: leaves after its time, unless the pointer is on it. */
function ToastItem({ t }: { t: Toast }) {
  const [leaving, setLeaving] = useState(false)
  const hover = useRef(false)
  const close = () => { setLeaving(true); window.setTimeout(() => dismissToast(t.id), 200) }
  useEffect(() => {
    let left = t.ms
    let started = Date.now()
    let timer = window.setTimeout(tick, left)
    function tick() {
      if (hover.current) { timer = window.setTimeout(tick, 500); return }
      setLeaving(true)
      window.setTimeout(() => dismissToast(t.id), 200)
    }
    const el = document.getElementById(`toast-${t.id}`)
    const enter = () => { hover.current = true; left -= Date.now() - started }
    const leave = () => { hover.current = false; started = Date.now(); window.clearTimeout(timer); timer = window.setTimeout(tick, Math.max(1500, left)) }
    el?.addEventListener('pointerenter', enter)
    el?.addEventListener('pointerleave', leave)
    return () => { window.clearTimeout(timer); el?.removeEventListener('pointerenter', enter); el?.removeEventListener('pointerleave', leave) }
  }, [t.id, t.ms])
  return (
    <div id={`toast-${t.id}`} className={`toast toast-${t.kind} ${leaving ? 'is-leaving' : ''}`} role={t.kind === 'error' ? 'alert' : 'status'}>
      <span className="toast-icon"><Icon name={ICON[t.kind]} size={13} /></span>
      <div className="toast-body">
        <strong>{t.title}</strong>
        {t.detail && <span>{t.detail}</span>}
      </div>
      {t.action && <button type="button" className="toast-action" onClick={() => { void t.action!.onClick(); close() }}>{t.action.label}</button>}
      <button type="button" className="icon-btn" aria-label="Dismiss" onClick={close}><Icon name="x" size={12} /></button>
    </div>
  )
}

/** Mounted once (App): the stack of toasts. Screen readers hear each as it arrives. */
export function Toaster() {
  const items = useToasts()
  return <div className="toasts" aria-live="polite">{items.map((t) => <ToastItem key={t.id} t={t} />)}</div>
}
