/**
 * Small motion pieces for the dashboard. Rules: transform/opacity only for
 * movement, 180–320ms, ease-out, nothing loops, and `prefers-reduced-motion:
 * reduce` gets the final state at once.
 */
import { useEffect, useRef, useState } from 'react'
import { countAt, useReducedMotion } from '../lib/motion'

/**
 * A figure that counts to its new value (320ms). The value is an integer
 * (paisa, a count) and every frame is rounded to a whole unit, so the formatter
 * only ever sees integers. Screen readers get the final value only.
 */
export function CountUp({ value, format, duration = 320 }: { value: number; format: (n: number) => string; duration?: number }) {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(reduced ? value : 0)
  const from = useRef(shown)
  useEffect(() => {
    if (reduced) { from.current = value; return }
    const start = performance.now()
    const begin = from.current
    let raf = 0
    const tick = (now: number) => {
      const t = (now - start) / duration
      const v = countAt(begin, value, t)
      from.current = v
      setShown(v)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration, reduced])
  return (
    <>
      <span aria-hidden>{format(reduced ? value : shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </>
  )
}

/**
 * A ring for "how far along": ``ratio`` 0..1 (capped; over 1 shows full with a
 * marker). ``null`` = nothing to compare against, drawn empty.
 */
export function ProgressRing({ ratio, size = 48, label }: { ratio: number | null; size?: number; label: string }) {
  const r = (size - 6) / 2
  const c = 2 * Math.PI * r
  const shownRatio = ratio == null ? 0 : Math.min(1, Math.max(0, ratio))
  return (
    <span className={`ring ${ratio != null && ratio >= 1 ? 'is-over' : ''}`} role="img" aria-label={label} title={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle className="ring-track" cx={size / 2} cy={size / 2} r={r} />
        <circle className="ring-fill" cx={size / 2} cy={size / 2} r={r}
          strokeDasharray={c} strokeDashoffset={c * (1 - shownRatio)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
      </svg>
      {/* Up to 100% as a percent; beyond that as a multiple, so the label always fits inside the ring. */}
      <span className="ring-text fig">{ratio == null ? '—' : ratio < 1 ? `${Math.round(ratio * 100)}%` : ratio < 10 ? `${ratio.toFixed(1)}×` : '10×+'}</span>
    </span>
  )
}
