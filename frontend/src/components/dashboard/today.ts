import { useEffect, useState } from 'react'
import { api } from '../../lib/api'

export interface Today { today_bs: string; today_ad: string }
let cached: Promise<Today | null> | null = null

/** Today's BS and AD date from the server (`auth/brand`), fetched once per page load. */
export function loadToday(): Promise<Today | null> {
  cached ??= api<Today>('auth/brand').catch(() => { cached = null; return null })
  return cached
}

export function useToday(): Today | null {
  const [t, setT] = useState<Today | null>(null)
  useEffect(() => { let c = false; loadToday().then((v) => { if (!c) setT(v) }); return () => { c = true } }, [])
  return t
}

export const adShort = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })

/** "Good morning" / "Good afternoon" / "Good evening" by the hour in Nepal (outlets keep Nepal time). */
export function greeting(now: Date = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Kathmandu' }).format(now))
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

/** The first word of a person's name, for the greeting ("Sita Rai" → "Sita"); empty when unknown. */
export const firstName = (name?: string | null) => (name ?? '').trim().split(/\s+/)[0] ?? ''
