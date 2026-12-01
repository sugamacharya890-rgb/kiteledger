/**
 * The signed-in person's own settings, laid out like iOS Settings: grouped
 * inset lists. Changes that need a password or a code open in a sheet; the
 * outcome is a toast. Appearance and notification choices are this device's.
 */
import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '../auth'
import { Icon, type IconName } from '../components/Icon'
import { Avatar, Badge, Button, ErrorBox, Field, Modal, Segmented, Switch } from '../components/ui'
import { api } from '../lib/api'
import { mutedKinds, NOTICE_LABELS, setMuted, type NoticeKind } from '../lib/notices'
import { setAppearance, useAppearance, type Appearance } from '../lib/theme'
import { toast } from '../lib/toast'
import type { Me } from '../lib/types'

/** A sheet's busy / error state around an API call; success closes it with a toast. */
function useAction(onDone: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const run = async (fn: () => Promise<string | void>) => {
    setBusy(true)
    setError(null)
    try {
      const msg = await fn()
      if (msg) {
        toast.success(msg)
        onDone()
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return { busy, error, run }
}

function Group({ title, foot, children }: { title?: string; foot?: ReactNode; children: ReactNode }) {
  return (
    <section className="group">
      {title && <h2 className="group-title">{title}</h2>}
      <div className="group-body">{children}</div>
      {foot && <p className="group-foot">{foot}</p>}
    </section>
  )
}

function RowIcon({ name, tone }: { name: IconName; tone?: 'gray' | 'green' | 'orange' | 'red' | 'indigo' }) {
  return <span className={`row-icon ${tone ?? ''}`}><Icon name={name} size={16} /></span>
}

/** A settings row. With onClick it is a button with a chevron. */
function Row({ icon, label, sub, value, onClick, children, danger }: {
  icon?: ReactNode; label: ReactNode; sub?: ReactNode; value?: ReactNode; onClick?: () => void; children?: ReactNode; danger?: boolean
}) {
  const inner = (
    <>
      {icon}
      <span className="row-main">
        <strong className={danger ? 'row-danger' : undefined}>{label}</strong>
        {sub && <span>{sub}</span>}
      </span>
      {value !== undefined && <span className="row-value">{value}</span>}
      {children}
      {onClick && <Icon name="chevron-right" size={14} className="chev" />}
    </>
  )
  const cls = `row ${icon ? 'has-icon' : ''}`
  return onClick
    ? <button type="button" className={cls} onClick={onClick}>{inner}</button>
    : <div className={cls}>{inner}</div>
}

/** "OrgAdmin" / "branch_manager" → "Org admin" / "Branch manager". */
const roleName = (r: string) => r.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ').toLowerCase()

type Sheet = 'password' | 'email' | 'code' | 'everywhere' | null

export default function Account() {
  const { me, offlineSession, branch } = useAuth()
  const [sheet, setSheet] = useState<Sheet>(null)
  if (!me) return null
  const close = () => setSheet(null)
  const online = !offlineSession
  const role = me.org_role ?? branch?.role ?? me.branches[0]?.role ?? null
  const codeLocked = me.otp_required && !me.otp_enabled
  const codeWhy = !online ? 'Needs a connection' : codeLocked ? 'Your role requires it, so it stays on' : !me.email ? 'Add an email address first' : null

  return (
    <div className="settings-page">
      <header className="settings-hero">
        <Avatar name={me.name || me.username} size="lg" accent />
        <div>
          <h1>{me.name || me.username}</h1>
          <p className="page-sub">
            <span className="mono">{me.username}</span>
            {role && <> · <span className="cap">{roleName(role)}</span></>}
            {me.active_org_name && <> at {me.active_org_name}</>}
          </p>
        </div>
      </header>

      {offlineSession && (
        <div className="alert alert-warn"><Icon name="wifi" size={16} /><span>You're signed in offline. Password, email and sign-in changes need a connection; appearance and notifications still work.</span></div>
      )}

      <Group title="Profile" foot="Your name and role are set by the owner or a manager in Staff.">
        <Row icon={<RowIcon name="user" tone="gray" />} label="Name" value={me.name || '—'} />
        <Row icon={<RowIcon name="key" tone="gray" />} label="Username" value={<span className="mono">{me.username}</span>} />
        {me.businesses.length > 0 && (
          <Row icon={<RowIcon name="building" tone="gray" />} label={me.businesses.length === 1 ? 'Business' : 'Businesses'}
            value={me.businesses.length === 1 ? me.businesses[0].name : `${me.businesses.length}`} />
        )}
        <Row icon={<RowIcon name="store" tone="gray" />} label="Branches you work in"
          value={me.branches.length ? (me.branches.length <= 2 ? me.branches.map((b) => b.code).join(', ') : `${me.branches.length}`) : 'None'} />
      </Group>

      <Group title="Sign-in & security" foot="The sign-in code is a 6-digit code we email after your password, so a password alone can't get in.">
        <Row icon={<RowIcon name="lock" />} label="Password" sub="Changing it signs out your other devices"
          onClick={online ? () => setSheet('password') : undefined} value={online ? 'Change' : 'Needs a connection'} />
        <Row icon={<RowIcon name="shield" tone="green" />} label="Sign-in code" sub={codeWhy ?? (me.otp_enabled ? 'On: asked for at every sign-in' : 'Off')}>
          <Switch label="Sign-in code" checked={me.otp_required} disabled={!!codeWhy} onChange={() => setSheet('code')} />
        </Row>
      </Group>

      <Group title="Email" foot="Sign-in codes and password reset codes go to this address.">
        <Row icon={<RowIcon name="mail" tone="indigo" />} label={me.email || 'No email yet'}
          sub={me.email ? undefined : 'Add one to reset a forgotten password'}
          value={me.email ? (me.email_verified ? <Badge tone="good">Verified</Badge> : <Badge tone="warn">Not verified</Badge>) : undefined} />
        {online && <Row label={<span className="row-link">{me.email ? 'Change email…' : 'Add email…'}</span>} onClick={() => setSheet('email')} />}
      </Group>

      <Group title="Sessions" foot="Lost a phone or used a shared computer? This signs out every device except this one.">
        <Row icon={<RowIcon name="monitor" tone="gray" />} label="This device" sub={offlineSession ? 'Signed in offline' : 'Signed in now'} value={<Badge tone="good">Current</Badge>} />
        {online && <Row label={<span className="row-link danger">Sign out everywhere else…</span>} onClick={() => setSheet('everywhere')} />}
      </Group>

      <AppearanceGroup />
      <NotificationGroup />

      {sheet === 'password' && <ChangePassword onClose={close} />}
      {sheet === 'email' && <ChangeEmail hasEmail={!!me.email} onClose={close} />}
      {sheet === 'code' && <SignInCode me={me} onClose={close} />}
      {sheet === 'everywhere' && <SignOutEverywhere onClose={close} />}
    </div>
  )
}

function AppearanceGroup() {
  const [appearance, resolved] = useAppearance()
  const options: [Appearance, ReactNode][] = [
    ['light', <><Icon name="sun" size={14} /> Light</>],
    ['dark', <><Icon name="moon" size={14} /> Dark</>],
    ['system', <><Icon name="monitor" size={14} /> Auto</>],
  ]
  return (
    <Group title="Appearance" foot={appearance === 'system' ? `Follows this device's setting (now ${resolved}).` : 'Saved on this device only.'}>
      <div className="row appearance-row">
        <Segmented label="Appearance" value={appearance} onChange={setAppearance} options={options} />
      </div>
    </Group>
  )
}

function useMuted(): Set<NoticeKind> {
  const [muted, setMutedState] = useState(mutedKinds)
  useEffect(() => {
    const on = () => setMutedState(mutedKinds())
    window.addEventListener('kl-notices', on)
    return () => window.removeEventListener('kl-notices', on)
  }, [])
  return muted
}

function NotificationGroup() {
  const muted = useMuted()
  const kinds = Object.keys(NOTICE_LABELS) as NoticeKind[]
  return (
    <Group title="Notifications" foot="What the bell in the top bar shows. Saved on this device only; it doesn't change what anyone else sees.">
      {kinds.map((k) => (
        <Row key={k} label={NOTICE_LABELS[k]}>
          <Switch label={NOTICE_LABELS[k]} checked={!muted.has(k)} onChange={(on) => setMuted(k, !on)} />
        </Row>
      ))}
    </Group>
  )
}

function SheetActions({ children }: { children: ReactNode }) {
  return <div className="sheet-actions">{children}</div>
}

function ChangePassword({ onClose }: { onClose: () => void }) {
  const a = useAction(onClose)
  const [f, setF] = useState({ current: '', next: '', confirm: '' })
  const mismatch = f.confirm && f.next !== f.confirm ? 'The two new passwords don\'t match.' : null
  return (
    <Modal title="Change password" onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault()
        void a.run(async () => {
          if (f.next !== f.confirm) throw new Error('The two new passwords don\'t match.')
          await api('auth/password/change', { body: { current_password: f.current, new_password: f.next } })
          return 'Password changed. Your other devices have been signed out.'
        })
      }}>
        <ErrorBox error={a.error} />
        <Field label="Current password"><input type="password" autoFocus autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} required /></Field>
        <Field label="New password" hint="At least 10 characters; not a common password"><input type="password" autoComplete="new-password" minLength={10} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} required /></Field>
        <Field label="Confirm new password" error={mismatch}><input type="password" autoComplete="new-password" minLength={10} value={f.confirm} aria-invalid={!!mismatch} onChange={(e) => setF({ ...f, confirm: e.target.value })} required /></Field>
        <SheetActions>
          <Button type="button" kind="ghost" onClick={onClose}>Cancel</Button>
          <Button kind="primary" type="submit" busy={a.busy}>Change password</Button>
        </SheetActions>
      </form>
    </Modal>
  )
}

function ChangeEmail({ hasEmail, onClose }: { hasEmail: boolean; onClose: () => void }) {
  const { refresh } = useAuth()
  const a = useAction(onClose)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [code, setCode] = useState('')
  return (
    <Modal title={hasEmail ? 'Change email' : 'Add email'} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault()
        void a.run(async () => {
          if (!sentTo) {
            setSentTo((await api<{ sent_to: string }>('auth/email', { body: { email, password } })).sent_to)
            setPassword('')
            return
          }
          await api<Me>('auth/email/verify', { body: { code } })
          await refresh()
          return 'Email changed and verified.'
        })
      }}>
        <ErrorBox error={a.error} />
        <div className="sheet-step" key={sentTo ? 'code' : 'email'}>
          {!sentTo ? (
            <>
              <Field label="New email"><input type="email" autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
              <Field label="Your password" hint="To confirm it's you"><input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
              <SheetActions>
                <Button type="button" kind="ghost" onClick={onClose}>Cancel</Button>
                <Button kind="primary" type="submit" busy={a.busy}>Send code</Button>
              </SheetActions>
            </>
          ) : (
            <>
              <p className="muted">Enter the 6-digit code we sent to <strong>{sentTo}</strong>.</p>
              <Field label="Code"><input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} className="code-input" value={code} onChange={(e) => setCode(e.target.value)} required /></Field>
              <SheetActions>
                <Button type="button" kind="ghost" onClick={() => setSentTo(null)}>Back</Button>
                <Button kind="primary" type="submit" busy={a.busy}>Confirm email</Button>
              </SheetActions>
            </>
          )}
        </div>
      </form>
    </Modal>
  )
}

function SignInCode({ me, onClose }: { me: Me; onClose: () => void }) {
  const { refresh } = useAuth()
  const a = useAction(onClose)
  const [password, setPassword] = useState('')
  const turningOn = !me.otp_enabled
  return (
    <Modal title={turningOn ? 'Turn on sign-in code' : 'Turn off sign-in code'} onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault()
        void a.run(async () => {
          await api('auth/2fa', { body: { enabled: turningOn, password } })
          await refresh()
          return turningOn ? 'Sign-in code turned on. You\'ll need it next time you sign in.' : 'Sign-in code turned off.'
        })
      }}>
        <p className="muted">{turningOn
          ? <>After your password, we'll email a 6-digit code to <strong>{me.email}</strong>.</>
          : 'Your password alone will be enough to sign in.'}</p>
        <ErrorBox error={a.error} />
        <Field label="Your password"><input type="password" autoFocus autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></Field>
        <SheetActions>
          <Button type="button" kind="ghost" onClick={onClose}>Cancel</Button>
          <Button kind={turningOn ? 'primary' : 'danger'} type="submit" busy={a.busy}>{turningOn ? 'Turn on' : 'Turn off'}</Button>
        </SheetActions>
      </form>
    </Modal>
  )
}

function SignOutEverywhere({ onClose }: { onClose: () => void }) {
  const a = useAction(onClose)
  return (
    <Modal title="Sign out everywhere else?" onClose={onClose}>
      <p className="muted">Every other phone, tablet and computer signed in as you will need your password again. This device stays signed in.</p>
      <ErrorBox error={a.error} />
      <SheetActions>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="danger" busy={a.busy} onClick={() => void a.run(async () => {
          await api('auth/sign-out-everywhere', { method: 'POST' })
          return 'Your other devices have been signed out.'
        })}>Sign out other devices</Button>
      </SheetActions>
    </Modal>
  )
}
