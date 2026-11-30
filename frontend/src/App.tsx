import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { useAuth, wasSignedIn } from './auth'
import { KiteMark } from './components/auth/KiteMark'
import { Layout, NAV } from './components/Layout'
import { loginUrl, safeNext } from './lib/next'
import { PAGES, prefetchPage, prefetchWhenIdle } from './pages/routes'

// Only people who are signed out need the sign-in page, and only the second
// screen needs the customer display: neither is in the first download.
const Login = lazy(() => import('./pages/Login'))

// Start downloading the screen in the address bar now, in parallel with the
// session check, instead of after it.
prefetchPage(`/${window.location.pathname.split('/')[1] ?? ''}`)
const CustomerDisplay = lazy(() => import('./pages/CustomerDisplay'))
const TabletDisplay = lazy(() => import('./pages/TabletDisplay'))

/** The sign-in page's outline, shaped like it (icon, name, card), while its code loads. */
function LoginSkeleton() {
  return (
    <div className="kl kl-skeleton" aria-busy="true" aria-label="Loading">
      <div className="kl-center">
        <span className="skel kl-icon-skel" />
        <span className="skel skel-text" style={{ width: 160, height: 20 }} />
        <div className="kl-card">
          <div className="kl-card-inner">
            <span className="skel skel-text" style={{ width: 120, height: 18, alignSelf: 'center' }} />
            {[0, 1].map((i) => <span key={i} className="skel" style={{ height: 40, borderRadius: 9 }} />)}
            <span className="skel" style={{ height: 44, borderRadius: 11, marginTop: 8 }} />
          </div>
        </div>
      </div>
    </div>
  )
}

/**
 * Between sign-in and the first screen (the session check, `auth/me`): the
 * KiteLedger mark and a short progress line that eases towards full once,
 * never a spinner. The shell then fades in.
 */
function WorkspaceLoading() {
  return (
    <div className="ws-loading" role="status" aria-live="polite">
      <KiteMark size={40} />
      <strong>KiteLedger</strong>
      <span className="ws-loading-text">Loading workspace…</span>
      <span className="ws-progress" aria-hidden><span /></span>
    </div>
  )
}

export default function App() {
  const auth = useAuth()
  const location = useLocation()
  // Owners aren't asked for an outlet; keep a valid one chosen (the last used, else the first)
  // so branch pages (till, stock, reports) work at once. Switch any time from the top bar.
  const needsBranch = !!auth.me && !auth.branch && auth.me.branches.length > 0
  const firstBranch = auth.me?.branches[0]?.id
  useEffect(() => {
    if (needsBranch && firstBranch) void auth.selectBranch(firstBranch)
  }, [needsBranch, firstBranch, auth])
  // Customer-facing window: no login, it only mirrors the POS in this browser.
  if (window.location.pathname === '/customer-display') return <Suspense fallback={null}><CustomerDisplay /></Suspense>
  // A separate tablet as customer display: no login either, it pairs with a till by code. Typed by hand, so forgiving.
  if (/^\/display\/*$/i.test(window.location.pathname)) return <Suspense fallback={null}><TabletDisplay /></Suspense>
  // While the session is checked, show the outline of where you're about to land.
  if (auth.loading) return wasSignedIn() ? <WorkspaceLoading /> : <LoginSkeleton />
  if (!auth.me) {
    // Signed out on an app page: the address bar says /login and remembers the page for afterwards.
    if (location.pathname !== '/login' && location.pathname !== '/signup') {
      return <Navigate to={loginUrl(location.pathname + location.search)} replace />
    }
    return <Suspense fallback={<LoginSkeleton />}><Login /></Suspense>
  }
  // Nothing stops anyone after sign-in: the business used last on this device (else the first) is
  // already chosen (auth.applyMe), owners land on the all-outlets dashboard, and businesses and
  // outlets are switched from the dashboard and the top bar.
  // Routes depend on branch permissions (can()), so wait until an outlet is chosen:
  // otherwise the landing redirect runs a moment before the branch is known and
  // sends a cashier to a page that needs none (My account) instead of the till.
  if (needsBranch) return <WorkspaceLoading />
  return <SignedIn />
}

function SignedIn() {
  const auth = useAuth()
  // Route guards mirror backend permissions for UX only; the API is the authority.
  const allowed = NAV.filter((n) => n.show(auth))
  const paths = allowed.map((n) => n.to).join(',')
  // Just signed in on /login or /signup: go to ?next= (a page on this site) or the first page this person can open.
  const [params] = useSearchParams()
  const landing = safeNext(params.get('next')) ?? allowed[0]?.to ?? '/'
  // Once the first screen is up, fetch the till's code in idle time for people who sell
  // (the busiest screen, and the one that must open instantly).
  useEffect(() => {
    if (paths.split(',').includes('/pos')) prefetchWhenIdle(['/pos'])
  }, [paths])
  // Each page is lazy; the Suspense around it lives in Layout, so the sidebar stays put while it loads.
  return (
    <Suspense fallback={<WorkspaceLoading />}>
      <Routes>
        <Route path="/login" element={<Navigate to={landing} replace />} />
        <Route path="/signup" element={<Navigate to={landing} replace />} />
        <Route element={<Layout />}>
          {allowed.map((n) => {
            const Page = PAGES[n.to]
            return <Route key={n.to} path={`${n.to}/*`} element={<Page />} />
          })}
          <Route path="*" element={<Navigate to={allowed[0]?.to ?? '/'} replace />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
