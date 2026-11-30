/**
 * Bikram Sambat <-> AD for the date picker and labels, from the generated
 * month table (lib/bsCalendarData.ts, the server's calendar). Dates are plain
 * calendar days: ISO "YYYY-MM-DD" on the AD side, "YYYY.MM.DD" on the BS side
 * (the app's BS format). Out of the table's range: null.
 */
import { BS_ANCHOR_AD, BS_FIRST_YEAR, BS_MONTH_DAYS } from './bsCalendarData'

export interface BsDate { y: number; m: number; d: number }

export const BS_MONTHS = ['Baishakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Asoj', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra']

const DAY = 86_400_000
const utc = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) }
const ANCHOR = utc(BS_ANCHOR_AD)
const pad = (n: number, w = 2) => String(n).padStart(w, '0')

export function bsMonthDays(y: number, m: number): number | null {
  return BS_MONTH_DAYS[y - BS_FIRST_YEAR]?.[m - 1] ?? null
}

export function adToBs(iso: string): BsDate | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  let days = Math.round((utc(iso) - ANCHOR) / DAY)
  if (days < 0) return null
  for (let yi = 0; yi < BS_MONTH_DAYS.length; yi++) {
    for (let mi = 0; mi < 12; mi++) {
      const len = BS_MONTH_DAYS[yi][mi]
      if (days < len) return { y: BS_FIRST_YEAR + yi, m: mi + 1, d: days + 1 }
      days -= len
    }
  }
  return null
}

export function bsToAd({ y, m, d }: BsDate): string | null {
  const len = bsMonthDays(y, m)
  if (len == null || d < 1 || d > len) return null
  let days = 0
  for (let yi = 0; yi < y - BS_FIRST_YEAR; yi++) days += BS_MONTH_DAYS[yi].reduce((a, b) => a + b, 0)
  for (let mi = 0; mi < m - 1; mi++) days += BS_MONTH_DAYS[y - BS_FIRST_YEAR][mi]
  const t = new Date(ANCHOR + (days + d - 1) * DAY)
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`
}

export const fmtBs = (b: BsDate | null) => (b ? `${b.y}.${pad(b.m)}.${pad(b.d)}` : '')
/** "8 Kartik 2083" */
export const longBs = (b: BsDate | null) => (b ? `${b.d} ${BS_MONTHS[b.m - 1]} ${b.y}` : '')
