import { useEffect, useState, type ReactNode } from 'react'
import { api } from '../../lib/api'
import { useOnline } from '../../lib/sync'
import './auth.css'
import { KiteMark } from './KiteMark'
import { readTheme, saveTheme, themeAttr, type Theme } from './theme'

interface Brand { name: string; name_np: string; today_ad: string; today_bs: string; today_bs_text: string }

/** Which auth view is showing: drives the left stage's pose, overlay and caption. */
export type Stage = 'signin' | 'otp' | 'signup' | 'reset'

const CAPTIONS: Record<Stage, [string, string]> = {
  signin: ['Multi-branch retail & inventory, unified', 'Billing, stock and VAT for every branch, in one ledger.'],
  otp: ['One more step', 'A 6-digit code from your email keeps shared tills safe.'],
  signup: ['Set up your workspace access in seconds', 'Your administrator added you. Confirm your email and choose a password.'],
  reset: ['Back in, securely', 'A one-time code sent to your email lets you set a new password.'],
}
const STAGES = Object.keys(CAPTIONS) as Stage[]

/** Today's BS/AD date from the server (retried: the first request after a restart can fail). */
function useBrand() {
  const [brand, setBrand] = useState<Brand | null>(null)
  useEffect(() => {
    let cancelled = false
    const load = (attempt: number) =>
      api<Brand>('auth/brand').then((b) => { if (!cancelled) setBrand(b) })
        .catch(() => { if (!cancelled && attempt < 4) setTimeout(() => load(attempt + 1), 2000 * attempt) })
    load(1)
    return () => { cancelled = true }
  }, [])
  return brand
}

const adShort = (iso: string) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

function ThemeButton({ theme, onChange }: { theme: Theme; onChange: (t: Theme) => void }) {
  const dark = theme === 'dark'
  return (
    <button type="button" className="kl-icon-btn" aria-label={dark ? 'Use light appearance' : 'Use dark appearance'}
      title={dark ? 'Light appearance' : 'Dark appearance'} onClick={() => onChange(dark ? 'light' : 'dark')}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {dark
          ? <path d="M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1.5v2M12 20.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1.5 12h2M20.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
          : <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />}
      </svg>
    </button>
  )
}

/** Which screen the laptop shows for each view. */
type Screen = 'ledger' | 'invite' | 'reset' | 'verify'
const SCREEN_FOR: Record<Stage, Screen> = { signin: 'ledger', signup: 'invite', reset: 'reset', otp: 'verify' }
const SCREENS: Screen[] = ['ledger', 'invite', 'reset', 'verify']

/** `--i` staggers each piece's entrance when its screen fades in. */
const at = (i: number) => ({ '--i': i }) as React.CSSProperties

const LockIcon = () => <svg viewBox="0 0 24 24"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3" /></svg>
const ShieldIcon = () => <svg viewBox="0 0 24 24"><path d="M12 3 5 6v5c0 4.5 3 7.7 7 9 4-1.3 7-4.5 7-9V6zM9 12l2 2 4-4" /></svg>
const MailIcon = () => <svg viewBox="0 0 24 24"><path d="M4 6h16v12H4zM4 7l8 6 8-6" /></svg>
const CheckIcon = () => <svg viewBox="0 0 16 16"><path d="M4 8.5l2.5 2.5L12 5.5" /></svg>

/** Multi-branch ledger: three figures, a calm trend line, one activity bar per branch. */
function LedgerScreen() {
  return (
    <>
      <div className="kl-ui-tiles" style={at(0)}>
        {[0, 1, 2].map((i) => <div key={i} className="kl-ui-tile"><i style={{ width: '45%' }} /><b style={{ width: `${55 + i * 12}%` }} /></div>)}
      </div>
      <div className="kl-ui-chart" style={at(1)}>
        <svg viewBox="0 0 300 90" preserveAspectRatio="none">
          <path className="kl-ui-area" d="M0 72 C30 68 45 50 75 54 S120 30 150 38 S200 22 225 26 S270 12 300 14 V90 H0Z" />
          <path className="kl-ui-line" d="M0 72 C30 68 45 50 75 54 S120 30 150 38 S200 22 225 26 S270 12 300 14" />
        </svg>
      </div>
      <div className="kl-ui-branches" style={at(2)}>
        {[78, 62, 46].map((w, i) => (
          <div key={i}><span className="kl-ui-tag" /><span className="kl-ui-track"><span style={{ width: `${w}%` }} /></span></div>
        ))}
      </div>
    </>
  )
}

/** Invite / onboarding: the person's access card, three setup steps, two access rows. */
function InviteScreen() {
  return (
    <div className="kl-scr-center">
      <div className="kl-ui-card kl-ui-person" style={at(0)}>
        <span className="kl-ui-avatar" />
        <div><i style={{ width: 92 }} /><i style={{ width: 58 }} /></div>
        <span className="kl-ui-pill" />
      </div>
      <div className="kl-ui-steps" style={at(1)}><span className="is-done" /><span className="is-done" /><span /></div>
      <div className="kl-ui-card kl-ui-access" style={at(2)}>
        {[0, 1].map((i) => <div key={i}><i style={{ width: i ? 70 : 96 }} /><span className={`kl-ui-switch ${i ? '' : 'is-on'}`} /></div>)}
      </div>
    </div>
  )
}

/** Password reset: a lock, an empty six-slot code, the address the code goes to. */
function ResetScreen() {
  return (
    <div className="kl-scr-center">
      <span className="kl-ui-badge" style={at(0)}><LockIcon /></span>
      <div className="kl-ui-slots" style={at(1)}>{Array.from({ length: 6 }, (_, i) => <span key={i} />)}</div>
      <div className="kl-ui-card kl-ui-line-card" style={at(2)}><span className="kl-ui-mini"><MailIcon /></span><i style={{ width: 110 }} /></div>
    </div>
  )
}

/** Sign-in code check: a shield, four of six slots filled, a nearly full progress bar. */
function VerifyScreen() {
  return (
    <div className="kl-scr-center">
      <span className="kl-ui-badge" style={at(0)}><ShieldIcon /></span>
      <div className="kl-ui-slots" style={at(1)}>{Array.from({ length: 6 }, (_, i) => <span key={i} className={i < 4 ? 'is-filled' : i === 4 ? 'is-next' : ''} />)}</div>
      <div className="kl-ui-progress" style={at(2)}><span /></div>
    </div>
  )
}

const SCREEN_UI: Record<Screen, () => React.JSX.Element> = { ledger: LedgerScreen, invite: InviteScreen, reset: ResetScreen, verify: VerifyScreen }

/** The laptop's app: the sidebar stays put; the main area cross-fades between screens. */
function ScreenUi({ stage }: { stage: Stage }) {
  const current = SCREEN_FOR[stage]
  return (
    <div className="kl-ui">
      <div className="kl-ui-side">
        <i className="kl-ui-logo" />
        {[70, 55, 80, 60, 45].map((w, i) => <i key={i} className={i === SCREENS.indexOf(current) ? 'is-on' : ''} style={{ width: `${w}%` }} />)}
      </div>
      <div className="kl-ui-main">
        {SCREENS.map((sc) => {
          const Body = SCREEN_UI[sc]
          return <div key={sc} className={`kl-scr kl-scr-${sc} ${sc === current ? 'is-on' : ''}`}><Body /></div>
        })}
      </div>
    </div>
  )
}

/** The floating glass pill over the laptop: adds one fact the screen doesn't show. */
function Overlay({ stage }: { stage: Stage }) {
  switch (stage) {
    case 'signin':
      return <div className="kl-chip-row"><span className="kl-chip-dot" /><i style={{ width: 72 }} /><b /></div>
    case 'otp':
      return <div className="kl-chip-icon"><MailIcon /><div><i style={{ width: 76 }} /><i style={{ width: 48 }} /></div></div>
    case 'signup':
      return <div className="kl-chip-icon"><span className="kl-chip-check"><CheckIcon /></span><div><i style={{ width: 84 }} /><i style={{ width: 56 }} /></div></div>
    case 'reset':
      return <div className="kl-chip-icon"><MailIcon /><div><i style={{ width: 70 }} /><i style={{ width: 46 }} /></div></div>
  }
}

/** Left stage: one laptop that eases into a new pose per view, with cross-fading overlay and caption. */
function StageVisual({ stage }: { stage: Stage }) {
  return (
    <aside className="kl-stage" data-stage={stage}>
      <div className="kl-stage-brand"><KiteMark size={28} /><span><strong>KiteLedger</strong><span>by Paperkite</span></span></div>
      <div className="kl-stage-inner">
        <div className="kl-device" aria-hidden>
          <div className="kl-device-screen"><ScreenUi stage={stage} /></div>
          <div className="kl-device-base" />
          {STAGES.map((s) => (
            <div key={s} className={`kl-overlay kl-overlay-${s} ${s === stage ? 'is-on' : ''}`}><Overlay stage={s} /></div>
          ))}
        </div>
        <div className="kl-captions">
          {STAGES.map((s) => (
            <div key={s} className={`kl-caption ${s === stage ? 'is-on' : ''}`} aria-hidden={s !== stage}>
              <h2>{CAPTIONS[s][0]}</h2>
              <p>{CAPTIONS[s][1]}</p>
            </div>
          ))}
        </div>
      </div>
    </aside>
  )
}

/**
 * The frame of every signed-out screen: the stage on the left (desktop and
 * tablet), the form panel on the right with a static date line and the
 * appearance switch at its foot.
 */
export function AuthShell({ stage = 'signin', children, below }: { stage?: Stage; children: ReactNode; below?: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readTheme)
  const brand = useBrand()
  const online = useOnline()
  const choose = (t: Theme) => { setTheme(t); saveTheme(t) }
  useEffect(() => {
    document.title = `${{ signin: 'Sign in', otp: 'Sign-in code', signup: 'Activate account', reset: 'Reset password' }[stage]} · KiteLedger`
  }, [stage])
  return (
    <div className="kl" data-theme={themeAttr(theme)}>
      <StageVisual stage={stage} />
      <div className="kl-panel">
        <div className="kl-stack">
          <main className="kl-card">
            <div className="kl-emblem"><KiteMark /></div>
            {children}
          </main>
          {below}
        </div>
        <footer className="kl-util">
          {!online && <span className="kl-offline">Offline</span>}
          {brand && <span className="kl-num">{brand.today_bs} BS · {adShort(brand.today_ad)}</span>}
          <ThemeButton theme={theme} onChange={choose} />
        </footer>
      </div>
    </div>
  )
}

/** Title and one short line of context at the top of each step. */
export function StepHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="kl-step-head">
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  )
}
