import { useId, useRef, useState } from 'react'

/**
 * Six code boxes backed by one real input, so typing, autofill from the SMS/email
 * suggestion bar ("one-time-code"), paste of "123 456" and backspace all behave
 * like a normal text box. The boxes are only a picture of what's typed.
 */
export function OtpInput({ value, onChange, onPasteFailed, autoFocus, invalid, describedBy, label = '6-digit code' }: {
  value: string
  /** Gets whatever was typed or pasted; the caller strips non-digits. */
  onChange: (raw: string) => void
  onPasteFailed?: () => void
  autoFocus?: boolean
  invalid?: boolean
  describedBy?: string
  label?: string
}) {
  const id = useId()
  const ref = useRef<HTMLInputElement>(null)
  const [focused, setFocused] = useState(false)
  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText
  const toEnd = () => {
    const el = ref.current
    if (el) requestAnimationFrame(() => el.setSelectionRange(el.value.length, el.value.length))
  }
  return (
    <div className="field kl-otp-field">
      <span className="kl-otp-label">
        <label className="field-label" htmlFor={id}>{label}</label>
        {canPaste && (
          <button type="button" className="link" title="Paste the code you copied from the email"
            onClick={async () => {
              try {
                onChange(await navigator.clipboard.readText())
                ref.current?.focus()
              } catch {
                onPasteFailed?.()
              }
            }}>Paste</button>
        )}
      </span>
      <div className={`kl-otp ${focused ? 'is-focused' : ''} ${invalid ? 'is-invalid' : ''}`}>
        <input ref={ref} id={id} className="kl-otp-input" autoFocus={autoFocus} inputMode="numeric" autoComplete="one-time-code"
          pattern="[0-9]{6}" maxLength={6} required spellCheck={false} aria-describedby={describedBy} aria-invalid={invalid || undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onPaste={(e) => { e.preventDefault(); onChange(e.clipboardData.getData('text')) }}
          onFocus={() => { setFocused(true); toEnd() }} onBlur={() => setFocused(false)} onClick={toEnd} />
        <div className="kl-otp-boxes" aria-hidden>
          {Array.from({ length: 6 }, (_, i) => {
            const active = focused && (i === value.length || (i === 5 && value.length === 6))
            return (
              <span key={i} className={`kl-otp-box ${value[i] ? 'is-filled' : ''} ${active ? 'is-active' : ''}`}>
                {value[i] ?? (active ? <span className="kl-caret" /> : '')}
              </span>
            )
          })}
        </div>
      </div>
    </div>
  )
}
