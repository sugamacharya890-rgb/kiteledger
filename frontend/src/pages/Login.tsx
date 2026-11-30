import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { AuthShell, StepHead } from '../components/auth/AuthShell'
import { OtpInput } from '../components/auth/OtpInput'
import { MIN_PASSWORD, PasswordChecks, PasswordInput } from '../components/auth/PasswordInput'
import { Icon } from '../components/Icon'
import { Button, ErrorBox, Field } from '../components/ui'
import { ApiError, api, formatWait } from '../lib/api'
import { toast } from '../lib/toast'
import { useOnline } from '../lib/sync'

type Step = 'signin' | 'otp' | 'forgot' | 'reset' | 'signup'

/** Shown instead of the error while sign-in is paused (429 / locked); the countdown is on the button. */
function LockNotice() {
  return (
    <div className="alert alert-error kl-notice" role="alert">
      <Icon name="lock" size={16} />
      <span><strong>Sign-in paused.</strong> Too many attempts from this account or network. You can try again when the timer below runs out.</span>
    </div>
  )
}

function OfflineNotice() {
  return (
    <div className="alert alert-warn kl-notice" role="status">
      <Icon name="wifi" size={16} />
      <span><strong>Offline.</strong> Only people who signed in on this device in the last 24 hours can sign in until the connection returns.</span>
    </div>
  )
}

export default function Login() {
  const { login, verifyOtp, resendOtp, signUp } = useAuth()
  const online = useOnline()
  const navigate = useNavigate()
  const location = useLocation()
  // /signup opens "Activate your account" (the link in the invite email).
  const [step, setStep] = useState<Step>(location.pathname === '/signup' ? 'signup' : 'signin')
  const [names, setNames] = useState({ first_name: '', last_name: '' })
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [email, setEmail] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0) // seconds until another code can be sent
  const [lockedFor, setLockedFor] = useState(0) // seconds until signing in may be tried again

  useEffect(() => {
    if (lockedFor <= 0) return
    const t = setTimeout(() => setLockedFor(lockedFor - 1), 1000)
    return () => clearTimeout(t)
  }, [lockedFor])

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  // The address bar follows the invite flow (/signup) and the sign-in page (/login), keeping ?next=.
  const showPath = (path: '/login' | '/signup') => {
    if (location.pathname !== path) navigate({ pathname: path, search: location.search }, { replace: true })
  }

  const go = (next: Step, message: string | null = null) => {
    setStep(next)
    setError(null)
    setNotice(message)
    setCode('')
    showPath(next === 'signup' ? '/signup' : '/login')
  }

  /** Runs a step's action with the busy flag and error display. */
  const run = (fn: () => Promise<void>) => async (e?: React.FormEvent) => {
    e?.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await fn()
    } catch (err) {
      const message = (err as Error).message
      if (!(err instanceof ApiError)) {
        setError(message)
        return
      }
      // The server says which limit or problem it was (code) and how long to wait (retryAfter).
      switch (err.code) {
        case 'login_expired': // the code step outlived the password check: start over
          setPassword('')
          go('signin')
          break
        case 'locked': // too many failed sign-ins for this account or network
        case 'rate_limited': // nginx: too many requests from this network
          setLockedFor(err.retryAfter ?? 30)
          break
        case 'otp_wait': // a code was just sent / hourly code limit
        case 'reset_limit':
          setCooldown(err.retryAfter ?? 60)
          break
        case 'otp_spent': // that code is dead: clear it and let them ask for a new one
          setCode('')
          setCooldown(0)
          break
        case 'csrf': // stale CSRF token (e.g. the tab was open for days): fetch a fresh one
          await api('auth/csrf').catch(() => {})
          setError('This page was out of date and has been refreshed. Press the button again.')
          return
      }
      setError(message)
    } finally {
      setBusy(false)
    }
  }

  const signIn = run(async () => {
    const r = await login(identifier.trim(), password)
    if (r.otp) {
      setSentTo(r.sentTo)
      setCooldown(60)
      go('otp')
    }
  })
  const verify = run(() => verifyOtp(code))
  // Auto-submit gets the 6 digits directly: `code` state is still the previous keystroke here.
  const verifyCode = (c: string) => void run(() => verifyOtp(c))()
  const resend = run(async () => {
    setSentTo(await resendOtp())
    setCooldown(60)
    setNotice('A new code is on its way')
  })
  const requestReset = run(async () => {
    await api('auth/csrf')
    const r = await api<{ detail: string }>('auth/password/forgot', { body: { email: email.trim() } })
    setCooldown(60)
    go('reset', r.detail)
  })
  /** Same endpoint and reply as "Forgot password?": a code goes out only if an
   *  active account uses that email, and the reply never says which. */
  const sendSignupCode = run(async () => {
    await api('auth/csrf')
    await api('auth/password/forgot', { body: { email: email.trim() } })
    setCooldown(60)
    setNotice(`If ${email.trim()} was added by your administrator, a code is on its way. It expires in 15 minutes`)
  })
  // Once signed in, App's routes send /signup and /login on to ?next= or the first page.
  const signup = run(async () => {
    if (newPassword !== confirm) throw new Error('The two passwords don\'t match')
    await signUp({ email: email.trim(), code, password: newPassword, ...names })
  })
  const reset = run(async () => {
    if (newPassword !== confirm) throw new Error('The two passwords don\'t match')
    const r = await api<{ detail: string }>('auth/password/reset', { body: { email: email.trim(), code, password: newPassword } })
    setPassword('')
    setNewPassword('')
    setConfirm('')
    setIdentifier(email.trim())
    go('signin', r.detail)
  })

  /** Digits only (pasting "123 456" works); the sign-in step submits itself at 6 digits. */
  const takeCode = (raw: string, autoSubmit?: (code: string) => void) => {
    const v = raw.replace(/\D/g, '').slice(0, 6)
    setCode(v)
    if (v.length === 6 && autoSubmit && !busy) autoSubmit(v)
  }
  const pasteBlocked = () => setError('Your browser blocked pasting. Press Ctrl+V (or long-press) in the code boxes instead')
  const codeInput = (autoSubmit?: (code: string) => void, autoFocus = true) => (
    <OtpInput value={code} autoFocus={autoFocus} describedBy="code-help" invalid={step === 'otp' && !!error}
      onChange={(raw) => takeCode(raw, autoSubmit)} onPasteFailed={pasteBlocked} />
  )
  const errorOrLock = lockedFor > 0 ? <LockNotice /> : <ErrorBox error={error} />
  // Outcomes ("a new code is on its way", "password changed") are toasts; problems stay in the form.
  useEffect(() => {
    if (!notice) return
    toast.success(notice)
    setNotice(null)
  }, [notice])

  return (
    <AuthShell stage={step === 'forgot' ? 'reset' : step} below={<TestLoginPanel />}>
      <div key={step} className="kl-step">
        {step === 'signin' && (
          <form onSubmit={signIn}>
            <StepHead title="Sign in">Use your username or work email</StepHead>
            {!online && <OfflineNotice />}
            {errorOrLock}
            <Field label="Username or email">
              <input autoFocus autoComplete="username" autoCapitalize="none" spellCheck={false} value={identifier} onChange={(e) => setIdentifier(e.target.value)} required />
            </Field>
            <Field label="Password">
              <PasswordInput autoComplete="current-password" value={password} onChange={setPassword} />
            </Field>
            <Button kind="primary" type="submit" busy={busy} disabled={lockedFor > 0} className="btn-block btn-xl">
              {lockedFor > 0 ? <>Try again in <span className="kl-num">{formatWait(lockedFor)}</span></> : 'Sign in'}
            </Button>
            <p className="login-links">
              <button type="button" className="link" disabled={!online} title={online ? '' : 'Password resets need a connection'}
                onClick={() => { setEmail(identifier.includes('@') ? identifier.trim() : ''); go('forgot') }}>
                Forgot password?
              </button>
              <button type="button" className="link" onClick={() => { setEmail(identifier.includes('@') ? identifier.trim() : ''); go('signup') }}>
                Activate an invited account
              </button>
            </p>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={verify}>
            <StepHead title="Check your email">
              <span id="code-help">We sent a 6-digit code to <strong>{sentTo}</strong>. It's valid for 10 minutes.</span>
            </StepHead>
            {errorOrLock}
            {codeInput(verifyCode)}
            <Button kind="primary" type="submit" busy={busy} disabled={lockedFor > 0} className="btn-block btn-xl">
              {lockedFor > 0 ? <>Try again in <span className="kl-num">{formatWait(lockedFor)}</span></> : 'Verify and sign in'}
            </Button>
            <p className="login-links">
              <button type="button" className="link" disabled={cooldown > 0 || busy} onClick={() => void resend()}>
                {cooldown > 0 ? <>Resend code in <span className="kl-num">{formatWait(cooldown)}</span></> : 'Resend code'}
              </button>
              <button type="button" className="link" onClick={() => { setPassword(''); go('signin') }}>Use a different account</button>
            </p>
          </form>
        )}

        {step === 'signup' && (
          <form onSubmit={signup}>
            <StepHead title="Activate your account">
              <span id="code-help">Get a code by email, then set your password.</span>
            </StepHead>
            <ErrorBox error={error} />
            <Field label="Work email">
              <span className="password-input kl-inline-action">
                <input autoFocus type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                <button type="button" className="link" disabled={!email.includes('@') || cooldown > 0 || busy || !online}
                  title={online ? '' : 'Needs a connection'} onClick={() => void sendSignupCode()}>
                  {cooldown > 0 ? <>Resend in <span className="kl-num">{formatWait(cooldown)}</span></> : 'Send code'}
                </button>
              </span>
            </Field>
            {codeInput(undefined, false)}
            <div className="kl-pair">
              <Field label="First name"><input autoComplete="given-name" value={names.first_name} onChange={(e) => setNames({ ...names, first_name: e.target.value })} /></Field>
              <Field label="Last name"><input autoComplete="family-name" value={names.last_name} onChange={(e) => setNames({ ...names, last_name: e.target.value })} /></Field>
            </div>
            <Field label="New password">
              <PasswordInput autoComplete="new-password" minLength={MIN_PASSWORD} value={newPassword} onChange={setNewPassword} />
            </Field>
            <Field label="Confirm password">
              <input type="password" autoComplete="new-password" minLength={MIN_PASSWORD} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </Field>
            <PasswordChecks password={newPassword} confirm={confirm} />
            <Button kind="primary" type="submit" busy={busy} disabled={!online} why={online ? null : 'Activating an account needs a connection'} className="btn-block btn-xl">
              Activate and sign in
            </Button>
            <p className="login-links">
              <button type="button" className="link" onClick={() => go('signin')}>I already have a password</button>
            </p>
          </form>
        )}

        {step === 'forgot' && (
          <form onSubmit={requestReset}>
            <StepHead title="Reset your password">We'll email a 6-digit code to the address on your account</StepHead>
            <ErrorBox error={error} />
            <Field label="Email">
              <input autoFocus type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Button kind="primary" type="submit" busy={busy} disabled={cooldown > 0} className="btn-block btn-xl">
              {cooldown > 0 ? <>Send again in <span className="kl-num">{formatWait(cooldown)}</span></> : 'Send reset code'}
            </Button>
            <p className="login-links">
              <button type="button" className="link" onClick={() => go('reset')}>I already have a code</button>
              <button type="button" className="link" onClick={() => go('signin')}>Back to sign in</button>
            </p>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={reset}>
            <StepHead title="Choose a new password">
              <span id="code-help">Enter the code emailed to {email ? <strong>{email}</strong> : 'you'} and a new password</span>
            </StepHead>
            <ErrorBox error={error} />
            <Field label="Email">
              <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            {codeInput()}
            <Field label="New password">
              <PasswordInput autoComplete="new-password" minLength={MIN_PASSWORD} value={newPassword} onChange={setNewPassword} />
            </Field>
            <Field label="Confirm new password">
              <input type="password" autoComplete="new-password" minLength={MIN_PASSWORD} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </Field>
            <PasswordChecks password={newPassword} confirm={confirm} />
            <Button kind="primary" type="submit" busy={busy} className="btn-block btn-xl">Change password</Button>
            <p className="login-links">
              <button type="button" className="link" disabled={cooldown > 0 || busy || !email.includes('@')} onClick={() => void requestReset()}>
                {cooldown > 0 ? <>Send a new code in <span className="kl-num">{formatWait(cooldown)}</span></> : 'Send a new code'}
              </button>
              <button type="button" className="link" onClick={() => go('signin')}>Back to sign in</button>
            </p>
          </form>
        )}
      </div>
    </AuthShell>
  )
}

/** TESTING PHASE ONLY: one-click sign-in as any user. The server answers 404
 *  unless IMS_TEST_LOGIN is on and the request is from a private network, so
 *  on a live server this renders nothing. */
function TestLoginPanel() {
  const { testLogin } = useAuth()
  const [users, setUsers] = useState<{ username: string; name: string; roles: string[] }[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState('')
  useEffect(() => {
    api<{ users: { username: string; name: string; roles: string[] }[] }>('auth/test-login')
      .then((r) => setUsers(r.users))
      .catch(() => setUsers(null))
  }, [])
  if (!users) return null
  return (
    <details className="kl-test-login">
      <summary>Test sign-in <span className="muted">· testing phase only</span></summary>
      <p className="muted small">No password or emailed code. Turn off with IMS_TEST_LOGIN=false</p>
      <ErrorBox error={error} />
      <ul>
        {users.map((u) => (
          <li key={u.username}>
            <button className="kl-test-user" disabled={!!busy} onClick={async () => {
              setBusy(u.username)
              setError(null)
              try {
                await testLogin(u.username)
              } catch (e) {
                setError((e as Error).message)
              } finally {
                setBusy('')
              }
            }}>
              <span><strong>{u.name}</strong> <span className="mono muted">@{u.username}</span></span>
              <span className="muted small">{u.roles.join(', ') || 'no roles'}</span>
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
