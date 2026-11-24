/** The KiteLedger emblem: a kite of two facets. Colours come from the surrounding tokens. */
export function KiteMark({ size = 32 }: { size?: number }) {
  return (
    <svg className="kl-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden focusable="false">
      <path d="M16 3 27 14 16 29 5 14Z" fill="var(--kl-ink, var(--text-primary))" />
      <path d="M16 3 27 14H16Z" fill="var(--kl-mark-facet, var(--accent))" />
      <path d="M16 3v26M5 14h22" fill="none" stroke="var(--kl-card, var(--surface-1))" strokeWidth="1" opacity="0.5" />
    </svg>
  )
}
