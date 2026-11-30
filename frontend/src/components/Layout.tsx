import { Suspense, useEffect, useRef, useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth'
import { api } from '../lib/api'
import { useOnline, useQueue } from '../lib/sync'
import { prefetchPage } from '../pages/routes'
import { KiteMark } from './auth/KiteMark'
import { CBMS_LABEL, useCbmsState } from './dashboard/cbms'
import { exportWorkbook } from './dashboard/data'
import { setGroupView, useGroupView } from './dashboard/brands'
import { setOutletScope, useOutletScope } from './dashboard/scope'
import { DashboardSkeleton } from './dashboard/Skeleton'
import { ErrorBoundary } from './ErrorBoundary'
import { CommandPalette, usePaletteShortcut } from './CommandPalette'
import { Icon, type IconName } from './Icon'
import { NotificationCenter } from './NotificationCenter'
import { SyncQueue } from './SyncQueue'
import { Avatar, EmptyState, PageSkeleton, Segmented } from './ui'
import { setAppearance, useAppearance, type Appearance } from '../lib/theme'
import { toast } from '../lib/toast'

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

/** The business and branch you are working in, always in view at the top of the sidebar (and in the top bar on a phone). */
function Switcher({ auth, compact, onDashboard, scope, pickOutlet }: {
  auth: Auth; compact?: boolean; onDashboard: boolean; scope: number | 'all'; pickOutlet: (id: number | 'all') => void
}) {
  const { me, branch } = auth
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()
  const group = useGroupView()
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', down)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('keydown', key) }
  }, [open])
  if (!me) return null
  const branches = me.branches
  const businesses = me.businesses
  const businessWide = auth.canOrg('dashboard.view')
  const allBrands = businessWide && businesses.length > 1 && onDashboard && group
  const allOutlets = businessWide && onDashboard && scope === 'all' && !allBrands
  const title = allBrands ? 'All businesses' : me.active_org_name ?? 'Choose a business'
  const line = allBrands ? `${businesses.length} businesses combined` : allOutlets ? `All outlets · ${branches.length}` : branch ? branch.name : 'Choose an outlet'
  const close = () => setOpen(false)
  return (
    <div className={`switcher menu ${compact ? 'switcher-compact' : ''}`} ref={ref}>
      <button type="button" className="switcher-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}
        aria-label={`Working in ${title}, ${line}. Change`}>
        <span className="switcher-icon" aria-hidden>{allBrands ? <Icon name="layers" size={16} /> : allOutlets ? <Icon name="building" size={16} /> : branch?.code ?? '—'}</span>
        <span className="switcher-text">
          <strong>{compact ? line : title}</strong>
          {!compact && <span>{line}{branch && !allOutlets && !allBrands ? ` · ${branch.code}` : ''}</span>}
        </span>
        <Icon name="chevron-up-down" size={15} className="switcher-chev" />
      </button>
      {open && (
        <div className="menu-pop switcher-pop" role="menu">
          {businesses.length > 1 && (
            <>
              <div className="menu-label">Business</div>
              {businessWide && (
                <button type="button" role="menuitemradio" aria-checked={!!allBrands} className="menu-item"
                  onClick={() => { close(); setGroupView(true); navigate('/dashboard') }}>
                  <span><Icon name="layers" size={15} /> All businesses</span><Icon name="check" size={14} className="menu-check" />
                </button>
              )}
              {businesses.map((b) => (
                <button key={b.id} type="button" role="menuitemradio" aria-checked={!allBrands && b.id === me.active_org_id} className="menu-item"
                  onClick={() => { close(); setOutletScope('all'); setGroupView(false); void auth.selectBusiness(b.id) }}>
                  <span><Icon name="building" size={15} /> {b.name}</span><Icon name="check" size={14} className="menu-check" />
                </button>
              ))}
              <div className="menu-sep" />
            </>
          )}
          <div className="menu-label">Outlet</div>
          {businessWide && branches.length > 1 && (
            <button type="button" role="menuitemradio" aria-checked={allOutlets} className="menu-item" onClick={() => { close(); setGroupView(false); pickOutlet('all') }}>
              <span><Icon name="grid" size={15} /> All outlets <span className="menu-hint">overview</span></span><Icon name="check" size={14} className="menu-check" />
            </button>
          )}
          {branches.map((b) => (
            <button key={b.id} type="button" role="menuitemradio" aria-checked={!allOutlets && !allBrands && b.id === branch?.id} className="menu-item"
              onClick={() => { close(); setGroupView(false); pickOutlet(b.id) }}>
              <span><Icon name="store" size={15} /> {b.name} <span className="menu-hint mono">{b.code}</span></span><Icon name="check" size={14} className="menu-check" />
            </button>
          ))}
          {!branches.length && <div className="menu-head"><span>No outlet yet: ask an administrator for a role at one.</span></div>}
        </div>
      )}
    </div>
  )
}

function Sidebar({ auth, collapsed, onCollapse, switcher }: { auth: Auth; collapsed: boolean; onCollapse: () => void; switcher: ReactNode }) {
  const location = useLocation()
  const visible = new Map(NAV.filter((n) => n.show(auth)).map((n) => [n.to, n]))
  const [open, setOpen] = useState<Record<string, boolean>>({})
  const link = (n: NavItem, label: string, icon: IconName, sub?: boolean) => (
    <NavLink key={n.to} to={n.to} data-tip={collapsed ? label : undefined} className={({ isActive }) => `nav-link ${sub ? 'nav-sub' : ''} ${isActive ? 'active' : ''}`}
      onMouseEnter={() => prefetchPage(n.to)} onFocus={() => prefetchPage(n.to)} onTouchStart={() => prefetchPage(n.to)}>
      {!sub && <Icon name={icon} size={17} />} <span className="nav-text">{label}</span>
    </NavLink>
  )
  return (
    <aside className="sidebar" aria-label="Navigation">
      {!collapsed && switcher}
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
      <button type="button" className="nav-collapse" aria-pressed={collapsed} data-tip={collapsed ? 'Expand the sidebar' : undefined} onClick={onCollapse}>
        <Icon name="chevron" size={16} className="nav-collapse-icon" /><span className="nav-text">{collapsed ? 'Expand' : 'Collapse sidebar'}</span>
      </button>
    </aside>
  )
}

/** The account menu: who you are and where, appearance, account, help, sign out. */
function UserMenu({ auth, owner, roleLabel }: { auth: Auth; owner: boolean; roleLabel: string }) {
  const { me, branch } = auth
  const [appearance] = useAppearance()
  return (
    <Menu label="Account" className="tb-user" button={<Avatar name={me?.name || me?.username} size="sm" accent />}>
      {(close) => (
        <>
          <div className="menu-head user-head">
            <Avatar name={me?.name || me?.username} accent />
            <span><strong>{me?.name || me?.username}</strong><span>{roleLabel}{branch ? ` · ${branch.code}` : ''}</span></span>
          </div>
          <div className="menu-sep" />
          {owner && auth.can('pos.sell') && (
            <NavLink to="/pos" className="menu-item" onClick={close}>
              <span><Icon name="cart" size={15} /> Open POS Till</span><span className="menu-hint mono">{branch?.code}</span>
            </NavLink>
          )}
          <NavLink to="/account" className="menu-item" onClick={close}><span><Icon name="user" size={15} /> My account</span></NavLink>
          <div className="menu-row">
            <span>Appearance</span>
            <Segmented size="sm" label="Appearance" value={appearance} onChange={(a: Appearance) => setAppearance(a)}
              options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'Auto']]} />
          </div>
          <NavLink to="/help" className="menu-item" onClick={close}><span><Icon name="help" size={15} /> Help</span></NavLink>
          <div className="menu-sep" />
          <button type="button" className="menu-item" onClick={() => { close(); void auth.logout() }}><span><Icon name="logout" size={15} /> Sign out</span></button>
        </>
      )}
    </Menu>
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
  const [palette, setPalette] = useState(false)
  usePaletteShortcut(setPalette)
  const [collapsed, setCollapsed] = useState(() => readFlag('kl.navCollapsed'))
  const [drawer, setDrawer] = useState(false)
  const [exporting, setExporting] = useState(false)
  const roleLabel = (me?.org_role ?? branch?.role ?? '').replace(/([a-z])([A-Z])/g, '$1 $2')
  const businessWide = auth.canOrg('dashboard.view')
  const owner = isOwner(auth)
  const branches = me?.branches ?? []
  const cbms = useCbmsState(me?.active_org_id, auth.canOrg('branches.manage'))
  const home = NAV.find((n) => n.show(auth))?.to ?? '/'
  const screens = NAV.filter((n) => n.show(auth)).map(({ to, label, icon, subtitle }) => ({ to, label, icon, subtitle }))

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
  const pickOutlet = (id: number | 'all') => {
    setOutletScope(id)
    if (id === 'all') { if (!onDashboard) navigate('/dashboard') } else void auth.selectBranch(id)
  }

  const doExport = async () => {
    setExporting(true)
    try {
      await exportWorkbook({
        orgName: me?.active_org_name ?? 'business', days: 30,
        branch: businessWide ? (onDashboard ? scope : 'all') : 'all', businessWide,
      })
      toast.success('Excel workbook downloaded', { detail: 'Last 30 days: outlets, products, payments and stock lists' })
    } catch (e) {
      toast.error('Export failed', { detail: (e as Error).message })
    } finally {
      setExporting(false)
    }
  }
  const switcher = (compact?: boolean) => branches.length > 0 || (me?.businesses.length ?? 0) > 1
    ? <Switcher auth={auth} compact={compact} onDashboard={onDashboard} scope={scope} pickOutlet={pickOutlet} />
    : null

  return (
    <div className={`shell app-shell ${collapsed ? 'nav-collapsed' : ''} ${drawer ? 'nav-open' : ''}`}>
      {showQueue && pending > 0 && <SyncQueue queue={queue} onClose={() => setShowQueue(false)} />}
      {palette && <CommandPalette screens={screens} products={auth.can('catalog.view') || auth.canOrg('catalog.view')} onClose={() => setPalette(false)} />}
      <header className="topbar">
        <button type="button" className="icon-btn tb-burger" aria-label="Menu" aria-expanded={drawer} onClick={() => setDrawer(!drawer)}>
          <Icon name="menu" size={18} />
        </button>
        <NavLink to={home} className="tb-brand" aria-label="KiteLedger home">
          <span className="tb-app-icon" aria-hidden><KiteMark size={18} /></span>
          <span className="tb-brand-text"><strong>KiteLedger</strong></span>
        </NavLink>
        <div className="tb-phone-switcher">{switcher(true)}</div>
        <button type="button" className="tb-search" onClick={() => setPalette(true)} aria-label="Search screens and products (Command K)">
          <Icon name="search" size={15} /><span>Search</span><kbd>⌘K</kbd>
        </button>
        <span className="spacer" />
        <DatePill />
        {cbms && (
          <NavLink to="/compliance" className={`tb-status ${cbms}`} data-tip="IRD CBMS real-time posting (Tax & IRD → settings)">
            IRD CBMS: {CBMS_LABEL[cbms]}
          </NavLink>
        )}
        {(!online || pending > 0 || auth.offlineSession) && (
          <span className="tb-sync" role="status">
            {!online && <span className="tb-flag warn"><Icon name="wifiOff" size={13} /> Offline</span>}
            {auth.offlineSession && <span className="tb-flag warn">Offline sign-in</span>}
            {pending > 0 && (
              <button type="button" className={`tb-flag ${errors ? 'bad' : 'warn'}`} data-tip="Sales made offline, waiting to sync" onClick={() => setShowQueue(true)}>
                <Icon name="sync" size={13} /><span className="fig">{pending}</span> to sync{errors ? `, ${errors} failed` : ''}
              </button>
            )}
          </span>
        )}
        {!dashScoped && (businessWide || auth.can('reports.view')) && (
          <button type="button" className={`icon-btn tb-export ${exporting ? 'is-busy' : ''}`} onClick={() => void doExport()} disabled={exporting}
            aria-label="Export Excel workbook (last 30 days)" data-tip="Export Excel (last 30 days)">
            <Icon name="download" size={18} />
          </button>
        )}
        <NotificationCenter onOpenQueue={() => setShowQueue(true)} />
        <UserMenu auth={auth} owner={owner} roleLabel={roleLabel} />
      </header>

      <div className="shell-body">
        <Sidebar auth={auth} collapsed={collapsed} switcher={switcher()} onCollapse={() => { writeFlag('kl.navCollapsed', !collapsed); setCollapsed(!collapsed) }} />
        {drawer && <div className="nav-scrim" onClick={() => setDrawer(false)} aria-hidden />}
        <main className="content">
          {me?.test_login && (
            <div className="alert alert-warn test-login-banner" role="status">
              <Icon name="alert" size={16} /><span>Test sign-in is on: anyone on this network can sign in as any user. Set <code>IMS_TEST_LOGIN=false</code> before real use</span>
            </div>
          )}
          {branch || me?.org_role
            ? <ErrorBoundary key={location.pathname}><Suspense fallback={onDashboard ? <DashboardSkeleton /> : <PageSkeleton tiles={location.pathname.startsWith('/inventory') ? 4 : 0} />}><Outlet /></Suspense></ErrorBoundary>
            : me?.is_platform_admin && !me.businesses.length
              ? <EmptyState icon="shield" title="This is an operator account">Businesses, branches and admin accounts are managed in the operator console.</EmptyState>
              : !branches.length
                ? <EmptyState icon="store" title="No outlet yet">Ask an administrator to give you a role at an outlet; it appears here as soon as they do.</EmptyState>
                : <PageSkeleton />}
        </main>
      </div>
    </div>
  )
}
