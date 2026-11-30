import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { api } from '../lib/api'
import { useOnline, useQueue } from '../lib/sync'
import { prefetchPage } from '../pages/routes'
import { KiteMark } from './auth/KiteMark'
import { CBMS_LABEL, useCbmsState } from './dashboard/cbms'
import { exportWorkbook } from './dashboard/data'
import { setGroupView } from './dashboard/brands'
import { setOutletScope, useOutletScope } from './dashboard/scope'
import { DashboardSkeleton } from './dashboard/Skeleton'
import { ErrorBoundary } from './ErrorBoundary'
import { Icon, initials, type IconName } from './Icon'
import { SyncQueue } from './SyncQueue'
import { PageSkeleton } from './ui'

type Auth = ReturnType<typeof useAuth>
interface NavItem {
  to: string
  label: string
  icon: IconName
  subtitle: string
  show: (a: Auth) => boolean
}

/** Owners and business admins: the dashboard is their workspace and the till is one menu away. */
const isOwner = (a: Auth) => a.canOrg('dashboard.view')

// Every page and who may open it (App.tsx builds the routes from this). Order
// matters: the first visible entry is the landing page, so owners land on the
// dashboard and cashiers on the till.
export const NAV: NavItem[] = [
  { to: '/dashboard', label: 'Dashboard', icon: 'grid', subtitle: 'Every outlet at a glance', show: (a) => a.canOrg('dashboard.view') },
  { to: '/pos', label: 'POS Till', icon: 'cart', subtitle: 'Quick billing and transaction processing', show: (a) => a.can('pos.sell') },
  { to: '/sales', label: 'Sales & Invoices', icon: 'receipt', subtitle: 'Invoices, returns and reprints', show: (a) => a.can('pos.sell') || a.can('reports.view') },
  { to: '/inventory', label: 'Stock', icon: 'boxes', subtitle: 'Manage stock on hand and movements', show: (a) => a.can('inventory.view') },
  { to: '/transfers', label: 'Transfers', icon: 'transfer', subtitle: 'Move stock between branches', show: (a) => a.can('inventory.view') },
  { to: '/stocktakes', label: 'Stocktakes', icon: 'clipboard', subtitle: 'Physical counts and variances', show: (a) => a.can('stocktake.manage') },
  { to: '/products', label: 'Products', icon: 'package', subtitle: 'Catalog, prices and barcodes', show: (a) => a.can('catalog.view') || a.canOrg('catalog.view') },
  { to: '/purchasing', label: 'Purchasing', icon: 'truck', subtitle: 'Suppliers, purchase orders and receiving', show: (a) => a.can('purchasing.manage') || a.can('reports.view') },
  { to: '/compliance', label: 'Tax & IRD', icon: 'landmark', subtitle: 'VAT registers, CBMS and fiscal years', show: (a) => a.can('reports.view') || a.canOrg('reports.view') || a.canOrg('dashboard.view') },
  { to: '/reports', label: 'Branch report', icon: 'chart', subtitle: 'Sales and stock for this branch', show: (a) => a.can('reports.view') },
  { to: '/admin', label: 'Users & outlets', icon: 'shield', subtitle: 'Users, roles, branches and audit log', show: (a) => a.canOrg('users.manage') || a.canOrg('branches.manage') || a.can('audit.view') },
  { to: '/staff', label: 'Staff & pay', icon: 'users', subtitle: 'Staff at each branch and their payments', show: (a) => a.canOrg('staff.manage') },
  { to: '/payments', label: 'FonePay', icon: 'qr', subtitle: 'FonePay QR merchant for each branch', show: (a) => a.canOrg('branches.manage') },
  { to: '/import', label: 'Import', icon: 'upload', subtitle: 'Bulk-load products and stock', show: (a) => a.can('import.run') || a.canOrg('catalog.manage') || a.canOrg('staff.manage') },
  { to: '/account', label: 'My account', icon: 'user', subtitle: 'Password, email and sign-in code', show: () => true },
  { to: '/help', label: 'Help', icon: 'help', subtitle: 'User manual', show: () => true },
]

/** The sidebar: a few sections; one with several pages opens into them. */
const SECTIONS: { label: string; icon: IconName; pages: string[]; hide?: (a: Auth) => boolean }[] = [
  { label: 'Dashboard', icon: 'grid', pages: ['/dashboard'] },
  { label: 'POS Till', icon: 'cart', pages: ['/pos'], hide: isOwner },
  { label: 'Sales & Invoices', icon: 'receipt', pages: ['/sales'] },
  { label: 'Inventory', icon: 'boxes', pages: ['/inventory', '/transfers', '/stocktakes', '/products'] },
  { label: 'Purchasing', icon: 'truck', pages: ['/purchasing'] },
  { label: 'Tax & Reports', icon: 'landmark', pages: ['/compliance', '/reports'] },
  { label: 'Outlets & Team', icon: 'users', pages: ['/admin', '/staff'] },
  { label: 'Settings', icon: 'settings', pages: ['/payments', '/import', '/account', '/help'] },
]

function readFlag(key: string) {
  try { return localStorage.getItem(key) === '1' } catch { return false }
}
function writeFlag(key: string, on: boolean) {
  try { if (on) localStorage.setItem(key, '1'); else localStorage.removeItem(key) } catch { /* this visit only */ }
}

/** A button that opens a small menu; closes on outside click and Escape. */
function Menu({ label, button, className, children }: { label: string; button: ReactNode; className?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open])
  return (
    <div className={`menu ${className ?? ''}`} ref={ref}>
      <button type="button" className="tb-pill" aria-haspopup="menu" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}>
        {button}
        <Icon name="chevron" size={14} className="tb-chev" />
      </button>
      {open && <div className="menu-pop" role="menu">{children(() => setOpen(false))}</div>}
    </div>
  )
}

/** Today's BS and AD date from the server, refreshed every half hour (so it turns over at midnight). */
function DatePill() {
  const [d, setD] = useState<{ today_bs: string; today_ad: string } | null>(null)
  useEffect(() => {
    const load = () => api<{ today_bs: string; today_ad: string }>('auth/brand').then(setD).catch(() => {})
    load()
    const t = setInterval(load, 30 * 60 * 1000)
    return () => clearInterval(t)
  }, [])
  if (!d) return null
  const ad = new Date(`${d.today_ad}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  return <span className="tb-date" title="Today in Bikram Sambat and the Gregorian calendar"><span className="fig">{d.today_bs}</span> BS<span className="tb-sep">·</span>{ad}</span>
}

function Sidebar({ auth, collapsed, onCollapse }: { auth: Auth; collapsed: boolean; onCollapse: () => void }) {
  const location = useLocation()
  const visible = new Map(NAV.filter((n) => n.show(auth)).map((n) => [n.to, n]))
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const link = (n: NavItem, label: string, icon: IconName, sub?: boolean) => (
    <NavLink key={n.to} to={n.to} title={collapsed ? label : undefined} className={({ isActive }) => `nav-link ${sub ? 'nav-sub' : ''} ${isActive ? 'active' : ''}`}
      onMouseEnter={() => prefetchPage(n.to)} onFocus={() => prefetchPage(n.to)} onTouchStart={() => prefetchPage(n.to)}>
      {!sub && <Icon name={icon} size={17} />} <span className="nav-text">{label}</span>
    </NavLink>
  )
  return (
    <aside className="sidebar" aria-label="Navigation">
      <nav className="nav-tree">
        {SECTIONS.map((s) => {
          if (s.hide?.(auth)) return null
          const pages = s.pages.map((p) => visible.get(p)).filter((n): n is NavItem => !!n)
          if (!pages.length) return null
          if (pages.length === 1 || collapsed) return link(pages[0], s.label, s.icon)
          const here = pages.some((p) => location.pathname.startsWith(p.to))
          const isOpen = open[s.label] ?? here
          return (
            <div key={s.label} className={`nav-group-wrap ${here ? 'has-active' : ''}`}>
              <button type="button" className="nav-link nav-parent" aria-expanded={isOpen} onClick={() => setOpen({ ...open, [s.label]: !isOpen })}>
                <Icon name={s.icon} size={17} /> <span className="nav-text">{s.label}</span>
                <Icon name="chevron" size={14} className="nav-caret" />
              </button>
              <div className="nav-children" hidden={!isOpen}>{pages.map((p) => link(p, p.label, p.icon, true))}</div>
            </div>
          )
        })}
      </nav>
      <button type="button" className="nav-collapse" aria-pressed={collapsed} title={collapsed ? 'Expand the menu' : 'Collapse the menu'} onClick={onCollapse}>
        <Icon name="chevron" size={16} className="nav-collapse-icon" /><span className="nav-text">{collapsed ? 'Expand' : 'Collapse'}</span>
      </button>
    </aside>
  )
}

export function Layout() {
  const auth = useAuth()
  const { me, branch } = auth
  const location = useLocation()
  const navigate = useNavigate()
  const online = useOnline()
  const queue = useQueue()
  const scope = useOutletScope()
  const pending = queue.length
  const errors = queue.filter((q) => q.status === 'error').length
  const [showQueue, setShowQueue] = useState(false)
  const [collapsed, setCollapsed] = useState(() => readFlag('kl.navCollapsed'))
  const [drawer, setDrawer] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)
  const roleLabel = (me?.org_role ?? branch?.role ?? '').replace(/([a-z])([A-Z])/g, '$1 $2')
  const businessWide = auth.canOrg('dashboard.view')
  const owner = isOwner(auth)
  const branches = me?.branches ?? []
  const cbms = useCbmsState(me?.active_org_id, auth.canOrg('branches.manage'))
  const home = NAV.find((n) => n.show(auth))?.to ?? '/'

  // Tab title: the page, then the product.
  useEffect(() => {
    const page = NAV.find((n) => location.pathname.startsWith(n.to))
    document.title = page ? `${page.label} · KiteLedger` : 'KiteLedger'
  }, [location.pathname])

  // The drawer (narrow screens) closes when the page changes.
  const [seenPath, setSeenPath] = useState(location.pathname)
  if (seenPath !== location.pathname) {
    setSeenPath(location.pathname)
    setDrawer(false)
  }

  const onDashboard = location.pathname.startsWith('/dashboard')
  const dashScoped = onDashboard && businessWide
  const outletLabel = onDashboard && businessWide && scope === 'all'
    ? `All outlets (${branches.length})`
    : branch ? `${branch.code} · ${branch.name}` : 'Choose outlet'
  const pickOutlet = (id: number | 'all') => {
    setOutletScope(id)
    if (id === 'all') { if (!onDashboard) navigate('/dashboard') } else void auth.selectBranch(id)
  }

  const doExport = async () => {
    setExportError(null)
    setExporting(true)
    try {
      await exportWorkbook({
        orgName: me?.active_org_name ?? 'business', days: 30,
        branch: businessWide ? (onDashboard ? scope : 'all') : 'all', businessWide,
      })
    } catch (e) {
      setExportError((e as Error).message)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className={`shell app-shell ${collapsed ? 'nav-collapsed' : ''} ${drawer ? 'nav-open' : ''}`}>
      {showQueue && pending > 0 && <SyncQueue queue={queue} onClose={() => setShowQueue(false)} />}
      <header className="topbar">
        <button type="button" className="icon-btn tb-burger" aria-label="Menu" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>
          <Icon name="menu" size={18} />
        </button>
        <NavLink to={home} className="tb-brand" aria-label="KiteLedger home">
          <KiteMark size={24} />
          <span className="tb-brand-text"><strong>KiteLedger</strong><span>by Paperkite</span></span>
        </NavLink>

        {/* On the owner's dashboard its scope bar is the only switcher; every other page keeps these
            (the till, stock and branch pages need an outlet, and people without the dashboard switch here). */}
        <div className="tb-context">
          {!dashScoped && (me?.businesses.length ?? 0) > 1 && (
            <Menu label="Business" className="tb-business" button={<><Icon name="building" size={15} /><span className="tb-pill-text">{me?.active_org_name ?? 'Choose business'}</span></>}>
              {(close) => me!.businesses.map((b) => (
                <button key={b.id} type="button" role="menuitemradio" aria-checked={b.id === me!.active_org_id} className="menu-item"
                  onClick={() => { close(); setOutletScope('all'); setGroupView(false); void auth.selectBusiness(b.id) }}>
                  <span>{b.name}</span><span className="menu-hint mono">{b.code}</span>
                </button>
              ))}
            </Menu>
          )}
          {!dashScoped && branches.length > 0 && (
            <Menu label="Outlet" className="tb-outlet" button={<><Icon name="store" size={15} /><span className="tb-pill-text">{outletLabel}</span></>}>
              {(close) => (
                <>
                  {businessWide && branches.length > 1 && (
                    <>
                      <button type="button" role="menuitemradio" aria-checked={onDashboard && scope === 'all'} className="menu-item"
                        onClick={() => { close(); pickOutlet('all') }}>
                        <span>All outlets <span className="menu-hint">overview</span></span><span className="menu-hint fig">{branches.length}</span>
                      </button>
                      <div className="menu-sep" />
                    </>
                  )}
                  {branches.map((b) => (
                    <button key={b.id} type="button" role="menuitemradio" aria-checked={b.id === branch?.id && !(onDashboard && scope === 'all')} className="menu-item"
                      onClick={() => { close(); pickOutlet(b.id) }}>
                      <span>{b.name}</span><span className="menu-hint mono">{b.code}</span>
                    </button>
                  ))}
                </>
              )}
            </Menu>
          )}
        </div>

        <span className="spacer" />
        <DatePill />
        {cbms && (
          <NavLink to="/compliance" className={`tb-status ${cbms}`} title="IRD CBMS real-time posting (Tax & IRD → settings)">
            IRD CBMS: {CBMS_LABEL[cbms]}
          </NavLink>
        )}
        {(!online || pending > 0 || auth.offlineSession) && (
          <span className="tb-sync" role="status">
            {!online && <span className="tb-flag warn">Offline</span>}
            {auth.offlineSession && <span className="tb-flag warn">Offline sign-in</span>}
            {pending > 0 && (
              <button type="button" className={`tb-flag ${errors ? 'bad' : 'warn'}`} title="Sales made offline, waiting to sync" onClick={() => setShowQueue(true)}>
                <span className="fig">{pending}</span> to sync{errors ? `, ${errors} failed` : ''}
              </button>
            )}
          </span>
        )}
        {!dashScoped && (businessWide || auth.can('reports.view')) && (
          <button type="button" className="tb-pill tb-export" onClick={() => void doExport()} disabled={exporting}
            title={exportError ?? 'Excel workbook: last 30 days, outlets, products, payments and stock lists'}>
            <Icon name="download" size={15} /><span className="tb-pill-text">{exporting ? 'Exporting…' : exportError ? 'Export failed' : 'Export Excel'}</span>
          </button>
        )}
        <Menu label="Account" className="tb-user" button={<span className="avatar avatar-sm">{initials(me?.name || me?.username)}</span>}>
          {(close) => (
            <>
              <div className="menu-head"><strong>{me?.name || me?.username}</strong><span>{roleLabel}</span></div>
              <div className="menu-sep" />
              {owner && auth.can('pos.sell') && (
                <NavLink to="/pos" className="menu-item" onClick={close}>
                  <span><Icon name="cart" size={15} /> Open POS Till</span><span className="menu-hint mono">{branch?.code}</span>
                </NavLink>
              )}
              <NavLink to="/account" className="menu-item" onClick={close}><span><Icon name="user" size={15} /> My account</span></NavLink>
              <NavLink to="/help" className="menu-item" onClick={close}><span><Icon name="help" size={15} /> Help</span></NavLink>
              <div className="menu-sep" />
              <button type="button" className="menu-item" onClick={() => { close(); void auth.logout() }}><span><Icon name="logout" size={15} /> Log out</span></button>
            </>
          )}
        </Menu>
      </header>

      <div className="shell-body">
        <Sidebar auth={auth} collapsed={collapsed} onCollapse={() => { writeFlag('kl.navCollapsed', !collapsed); setCollapsed(!collapsed) }} />
        {drawer && <div className="nav-scrim" onClick={() => setDrawer(false)} aria-hidden />}
        <main className="content">
          {me?.test_login && (
            <div className="alert alert-warn test-login-banner" role="status">
              Test sign-in is on: anyone on this network can sign in as any user. Set <code>IMS_TEST_LOGIN=false</code> before real use
            </div>
          )}
          {branch || me?.org_role
            ? <ErrorBoundary key={location.pathname}><Suspense fallback={onDashboard ? <DashboardSkeleton /> : <PageSkeleton tiles={location.pathname.startsWith('/inventory') ? 4 : 0} />}><Outlet /></Suspense></ErrorBoundary>
            : me?.is_platform_admin && !me.businesses.length
              ? <div className="empty">This is an operator account. Businesses, branches and admin accounts are managed in the operator console</div>
              : !branches.length
                ? <div className="empty">You have no outlet yet: ask an administrator to give you a role at one.</div>
                : <PageSkeleton />}
        </main>
      </div>
    </div>
  )
}
