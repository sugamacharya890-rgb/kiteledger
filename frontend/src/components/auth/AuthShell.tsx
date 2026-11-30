import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { api } from '../../lib/api'
import { setAppearance, useAppearance, type Appearance } from '../../lib/theme'
import { useOnline } from '../../lib/sync'
import { Icon } from '../Icon'
import { Segmented } from '../ui'
import './auth.css'
import { KiteMark } from './KiteMark'

interface Brand { name: string; name_np: string; today_ad: string; today_bs: string; today_bs_text: string }

/** Which signed-out step is showing: sets the tab title and the slide direction. */
export type Stage = 'signin' | 'otp' | 'signup' | 'reset'
const ORDER: Stage[] = ['signin', 'otp', 'reset', 'signup']
const TITLES: Record<Stage, string> = { signin: 'Sign in', otp: 'Sign-in code', signup: 'Activate account', reset: 'Reset password' }

/** The business (or group) name and today's date, from the server; retried, since the first request after a restart can fail. */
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

const adShort = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/**
 * The card's height follows its content with a spring, so moving between the
 * sign-in, code, reset and activate steps never jumps.
 */
function useAutoHeight() {
  const inner = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState<number | undefined>(undefined)
  useLayoutEffect(() => {
    const el = inner.current
    if (!el) return
    const ro = new ResizeObserver(() => setHeight(el.offsetHeight))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return { inner, height }
}

/**
 * Every signed-out screen: the app icon and the business name above one card,
 * centred on a quiet background, like signing in on a Mac. The steps slide
 * inside the card (further along the flow from the right, back from the
 * left). Below: today's date in both calendars, the appearance switch and an
 * offline note.
 */
export function AuthShell({ stage = 'signin', children, below }: { stage?: Stage; children: ReactNode; below?: ReactNode }) {
  const brand = useBrand()
  const online = useOnline()
  const [appearance] = useAppearance()
  const { inner, height } = useAutoHeight()
  const [prev, setPrev] = useState(stage)
  const [dir, setDir] = useState<'fwd' | 'back'>('fwd')
  if (prev !== stage) {
    setDir(ORDER.indexOf(stage) >= ORDER.indexOf(prev) ? 'fwd' : 'back')
    setPrev(stage)
  }
  useEffect(() => { document.title = `${TITLES[stage]} · KiteLedger` }, [stage])

  return (
    <div className="kl">
      <div className="kl-center">
        <header className="kl-brand">
          <span className="kl-app-icon" aria-hidden><KiteMark size={34} /></span>
          <h1 className="kl-name">{brand?.name || 'KiteLedger'}</h1>
          {brand?.name_np && <p className="kl-name-np" lang="ne">{brand.name_np}</p>}
        </header>
        <main className="kl-card" style={{ height }}>
          <div ref={inner} className="kl-card-inner">
            <div key={stage} className={`kl-step kl-step-${dir}`}>{children}</div>
          </div>
        </main>
        {below}
        <footer className="kl-util">
          {!online && <span className="kl-offline"><Icon name="wifiOff" size={14} /> Offline</span>}
          {brand && <span className="kl-date">{brand.today_bs_text} BS · {adShort(brand.today_ad)}</span>}
          <Segmented size="sm" label="Appearance" value={appearance} onChange={(a: Appearance) => setAppearance(a)}
            options={[
              ['light', <><Icon name="sun" size={14} /><span className="sr-only">Light</span></>],
              ['dark', <><Icon name="moon" size={14} /><span className="sr-only">Dark</span></>],
              ['system', 'Auto'],
            ]} />
        </footer>
        {brand?.name && <p className="kl-product">KiteLedger by Paperkite</p>}
      </div>
    </div>
  )
}

/** Title and one short line of context at the top of each step. */
export function StepHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="kl-step-head">
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </header>
  )
}
