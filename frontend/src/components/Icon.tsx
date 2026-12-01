/**
 * One icon set, drawn for this app: outline, 24×24 grid, the same stroke
 * (1.6 at 24, scaled with size), round caps and joins, optical weight close to
 * SF Symbols "regular". No icon package. Each name says what it means, not
 * what it looks like; audit notes beside the ones that are easy to misuse.
 */
const PATHS = {
  // navigation
  grid: 'M4 4h6.5v6.5H4zM13.5 4H20v6.5h-6.5zM4 13.5h6.5V20H4zM13.5 13.5H20V20h-6.5z', // dashboard
  cart: 'M3 4h2.2l2.1 10.6a1.5 1.5 0 0 0 1.5 1.2h8.4a1.5 1.5 0 0 0 1.5-1.2L20 7.5H6.1M9.5 20.2h.01M17.5 20.2h.01', // POS till
  receipt: 'M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21zM9 8h6M9 11.5h6M9 15h3.5', // sales & invoices
  boxes: 'M12 3.5 19.5 7.5v9L12 20.5 4.5 16.5v-9zM4.5 7.5 12 11.5l7.5-4M12 11.5v9', // stock on hand
  package: 'M4 8.5 12 4.5l8 4v7l-8 4-8-4zM4 8.5l8 4 8-4M12 12.5v7M8 6.5l8 4', // products (catalog)
  transfer: 'M4 8h14l-3.5-3.5M20 16H6l3.5 3.5', // stock transfer between branches
  clipboard: 'M9 4.5h6v2.5H9zM9 5.5H6.5v15h11v-15H15M9.5 13l2 2 3.5-4', // stocktake (count)
  truck: 'M2.5 6.5h11v9h-11zM13.5 9.5h4.2l2.8 3.2v2.8h-7M6.5 18.5a1.8 1.8 0 1 0 0-.01M17 18.5a1.8 1.8 0 1 0 0-.01', // purchasing
  landmark: 'M3.5 20.5h17M5.5 20.5v-9M18.5 20.5v-9M9.5 20.5v-9M14.5 20.5v-9M3 10.5 12 4l9 6.5z', // tax & IRD (government) only
  building: 'M5 20.5V5.5a1 1 0 0 1 1-1h8a1 1 0 0 1 1 1v15M15 9.5h3a1 1 0 0 1 1 1v10M3.5 20.5h17M8 8.5h1M11 8.5h1M8 12h1M11 12h1M8 15.5h1M11 15.5h1', // a business
  store: 'M4 9.5 5.5 4.5h13L20 9.5M4 9.5v11h16v-11M4 9.5c0 1.4 1.3 2.5 2.7 2.5S9.3 10.9 9.3 9.5c0 1.4 1.3 2.5 2.7 2.5s2.7-1.1 2.7-2.5c0 1.4 1.3 2.5 2.6 2.5S20 10.9 20 9.5M10 20.5v-5h4v5', // a branch / outlet
  chart: 'M4 4v16h16M8 16v-4M12 16V8M16 16v-6', // reports
  shield: 'M12 3.5 5 6.2v5.6c0 4.3 3 7.4 7 8.7 4-1.3 7-4.4 7-8.7V6.2zM9.3 12l1.9 1.9 3.6-3.8', // users & roles
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-5.5 6-5.5s6 2.2 6 5.5M16 4.3a3.5 3.5 0 0 1 0 6.4M21 20c0-2.7-1.6-4.6-4-5.3', // staff / team
  user: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c0-3.9 3.4-6.5 7.5-6.5s7.5 2.6 7.5 6.5', // one person / my account
  settings: 'M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4zM10.4 3.5h3.2l.5 2.4 1.7 1 2.3-.8 1.6 2.8-1.8 1.6v2l1.8 1.6-1.6 2.8-2.3-.8-1.7 1-.5 2.4h-3.2l-.5-2.4-1.7-1-2.3.8-1.6-2.8 1.8-1.6v-2L4.3 8.9l1.6-2.8 2.3.8 1.7-1z',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.6 9.4a2.5 2.5 0 0 1 4.9.6c0 1.7-2.5 2.1-2.5 3.7M12 16.8v.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.8v.01',
  upload: 'M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4.5 15v4.5h15V15', // choose a file to send in (import, photo)
  download: 'M12 4v11.5M7.5 11 12 15.5l4.5-4.5M4.5 15v4.5h15V15', // export / save a file
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM17.5 14H20M14 20h1M6.5 6.5h1v1h-1zM16.5 6.5h1v1h-1zM6.5 16.5h1v1h-1z', // FonePay QR
  wallet: 'M4 7.5V18a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5V9a1.5 1.5 0 0 0-1.5-1.5H5.5A1.5 1.5 0 0 1 4 6V6a1.5 1.5 0 0 1 1.5-1.5H17M16 13.5h.01', // payments
  card: 'M3 6.5a1.5 1.5 0 0 1 1.5-1.5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5zM3 10h18M6.5 15h4',
  coins: 'M9 13.5a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM14.5 10.1a5 5 0 1 1-4.4 9.4',
  // actions
  search: 'M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20.5 20.5l-5-5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  x: 'M6.5 6.5l11 11M17.5 6.5l-11 11',
  check: 'M5 12.5l4.5 4.5L19 7.5', // a plain tick (put it in a circle with CSS when needed)
  'check-circle': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8.2 12.3l2.6 2.6 5-5.3',
  trash: 'M4.5 6.5h15M9.5 6.5V4.5h5v2M6.5 6.5l1 13a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1l1-13M10.2 10.5v6M13.8 10.5v6',
  undo: 'M8.5 5 4 9.5 8.5 14M4 9.5h10a5.5 5.5 0 0 1 0 11h-3',
  sync: 'M19.5 12a7.5 7.5 0 0 1-13.2 4.9M4.5 12a7.5 7.5 0 0 1 13.2-4.9M17.7 3.5v3.6h-3.6M6.3 20.5v-3.6h3.6',
  logout: 'M14.5 4.5h-8a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h8M10.5 12h10M17 8.5l3.5 3.5-3.5 3.5',
  printer: 'M7 9V3.5h10V9M7 17.5H4.5v-7a1.5 1.5 0 0 1 1.5-1.5h12a1.5 1.5 0 0 1 1.5 1.5v7H17M7 14h10v6.5H7z',
  tag: 'M3.5 3.5h7.5l9.5 9.5-7.5 7.5-9.5-9.5zM8 8h.01',
  percent: 'M18.5 5.5l-13 13M7.5 9.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16.5 18.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  pause: 'M8.5 5v14M15.5 5v14',
  play: 'M7 4.8v14.4L19 12z',
  lock: 'M6 11h12v9.5H6zM8.5 11V7.8a3.5 3.5 0 0 1 7 0V11',
  key: 'M15 14a5 5 0 1 0-4.6-3L3.5 18v2.5H6V19h2v-2h2l1.5-1.5A5 5 0 0 0 15 14zM16.5 7.5h.01',
  mail: 'M3.5 5.5h17v13h-17zM3.5 6.5 12 13l8.5-6.5',
  eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  calendar: 'M4 6a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v13.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM4 9.5h16M8.5 3.5v3M15.5 3.5v3',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5V12l3 2',
  filter: 'M4 5.5h16M7 12h10M10 18.5h4',
  external: 'M14 4.5h5.5V10M19.5 4.5 11 13M17.5 14v5.5h-13v-13H10',
  image: 'M4 5h16v14H4zM4 15.5l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01',
  layers: 'M12 3.5 21 8l-9 4.5L3 8zM3 12l9 4.5 9-4.5M3 16l9 4.5 9-4.5',
  // state
  bell: 'M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2h-14zM10 20.5a2 2 0 0 0 4 0',
  alert: 'M12 4 21 19.5H3zM12 10v4.2M12 16.8v.01', // something needs attention
  'alert-circle': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7.5v5.2M12 15.8v.01', // an error
  trending: 'M3.5 16.5 9 11l3.5 3.5 8-8M15 6.5h5.5V12',
  wifi: 'M3 9.5a13.5 13.5 0 0 1 18 0M5.8 12.8a9.5 9.5 0 0 1 12.4 0M8.7 16a5.3 5.3 0 0 1 6.6 0M12 19.3v.01',
  wifiOff: 'M3.5 3.5l17 17M8.7 16a5.3 5.3 0 0 1 6.6 0M5.8 12.8a9.5 9.5 0 0 1 3.6-2M3 9.5a13.5 13.5 0 0 1 3.2-2.2M11 5.5a13.5 13.5 0 0 1 10 4M16.7 11.4a9.5 9.5 0 0 1 1.5 1.4M12 19.3v.01',
  inbox: 'M3.5 13.5 6.2 5.5h11.6l2.7 8M3.5 13.5V18.5h17v-5M3.5 13.5H8.5a3.5 3.5 0 0 0 7 0h5', // empty lists
  // appearance
  sun: 'M12 16.5a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zM12 2.5v1.8M12 19.7v1.8M4.6 4.6l1.3 1.3M18.1 18.1l1.3 1.3M2.5 12h1.8M19.7 12h1.8M4.6 19.4l1.3-1.3M18.1 5.9l1.3-1.3',
  moon: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z',
  monitor: 'M3.5 5h17v11h-17zM9 20.5h6M12 16v4.5',
  command: 'M9 6.5V17.5M15 6.5v11M9 9.5h6M9 14.5h6M9 9.5H7a2.5 2.5 0 1 1 2-4M15 9.5h2a2.5 2.5 0 1 0-2-4M9 14.5H7a2.5 2.5 0 1 0 2 4M15 14.5h2a2.5 2.5 0 1 1-2 4',
  // chevrons and arrows
  chevron: 'M6.5 9.5 12 15l5.5-5.5', // opens downwards (menus, disclosure)
  'chevron-right': 'M9.5 6 15 12l-5.5 6',
  'chevron-left': 'M14.5 6 9 12l5.5 6',
  'chevron-up-down': 'M8 9.5l4-4 4 4M8 14.5l4 4 4-4', // a picker (switcher)
  'arrow-right': 'M4.5 12h15M14 6.5l5.5 5.5-5.5 5.5',
  'arrow-left': 'M19.5 12h-15M10 6.5 4.5 12l5.5 5.5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  more: 'M6 12h.01M12 12h.01M18 12h.01', // more actions (…); drawn heavier by .icon-more
} as const

export type IconName = keyof typeof PATHS

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={`icon ${className ?? ''}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d={PATHS[name]} />
    </svg>
  )
}

/** Two-letter initials for avatar circles. */
export function initials(name: string | null | undefined) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : parts[0][1] ?? '')).toUpperCase()
}
