/**
 * Toasts: short notes about something that just happened ("Saved", "Sale
 * voided · Undo"). Top-right on desktop, top on a phone, stacked, gone after a
 * few seconds (hovering keeps them). Form problems stay next to their fields;
 * this is for outcomes. Rendered by components/Toaster.tsx.
 */
import { useSyncExternalStore } from 'react'

export type ToastKind = 'success' | 'warning' | 'error' | 'info'
export interface Toast {
  id: number
  kind: ToastKind
  title: string
  detail?: string
  action?: { label: string; onClick: () => void | Promise<void> }
  ms: number
}
type Opts = { detail?: string; action?: Toast['action']; ms?: number }

let items: Toast[] = []
let next = 1
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

export function dismissToast(id: number) {
  items = items.filter((t) => t.id !== id)
  emit()
}

function push(kind: ToastKind, title: string, opts: Opts = {}) {
  const t: Toast = { id: next++, kind, title, detail: opts.detail, action: opts.action,
    // Something to undo or an error stays a little longer; nobody should have to race it.
    ms: opts.ms ?? (kind === 'error' ? 8000 : opts.action ? 7000 : 4500) }
  items = [...items.slice(-3), t] // at most four on screen
  emit()
  return t.id
}

export const toast = {
  success: (title: string, opts?: Opts) => push('success', title, opts),
  warning: (title: string, opts?: Opts) => push('warning', title, opts),
  error: (title: string, opts?: Opts) => push('error', title, opts),
  info: (title: string, opts?: Opts) => push('info', title, opts),
}

/** What is on screen now (tests, and the renderer through useToasts). */
export const toastsNow = () => items

export function useToasts(): Toast[] {
  return useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb) }, () => items, () => items)
}
