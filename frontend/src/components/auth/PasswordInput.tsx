import { useState } from 'react'
import { Icon } from '../Icon'

/** Password field with a Show/Hide toggle and a Caps Lock warning (shared tills). */
export function PasswordInput({ value, onChange, autoComplete, autoFocus, minLength }: {
  value: string; onChange: (v: string) => void; autoComplete: string; autoFocus?: boolean; minLength?: number
}) {
  const [shown, setShown] = useState(false)
  const [caps, setCaps] = useState(false)
  const track = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState('CapsLock'))
  return (
    <>
      <span className="password-input">
        <input type={shown ? 'text' : 'password'} autoComplete={autoComplete} autoFocus={autoFocus} minLength={minLength}
          value={value} onChange={(e) => onChange(e.target.value)} onKeyUp={track} onKeyDown={track} onBlur={() => setCaps(false)} required />
        <button type="button" className="link" aria-pressed={shown} aria-label={shown ? 'Hide password' : 'Show password'}
          onClick={() => setShown(!shown)}>{shown ? 'Hide' : 'Show'}</button>
      </span>
      {caps && <span className="field-hint caps-hint" role="status">Caps Lock is on</span>}
    </>
  )
}

export const MIN_PASSWORD = 10

/** Two plain checks under a new password: long enough, and the confirmation matches. The server still decides. */
export function PasswordChecks({ password, confirm }: { password: string; confirm: string }) {
  const long = password.length >= MIN_PASSWORD
  const match = confirm.length > 0 && confirm === password
  return (
    <ul className="kl-checks" aria-live="polite">
      <li className={long ? 'is-ok' : ''}>
        <Icon name={long ? 'check' : 'minus'} size={14} />
        At least {MIN_PASSWORD} characters
      </li>
      <li className={match ? 'is-ok' : confirm && !match ? 'is-bad' : ''}>
        <Icon name={match ? 'check' : confirm ? 'x' : 'minus'} size={14} />
        {match ? 'Passwords match' : confirm ? 'Don\'t match yet' : 'Passwords match'}
      </li>
    </ul>
  )
}
