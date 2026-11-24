import { nprCompact } from '../analytics'

export interface SharePart { key: string; label: string; value: number; slot: number }

/**
 * Each brand's share of combined revenue as one row of blocks (widths from
 * integer paisa). A block opens that brand. Colours are the fixed categorical
 * slots, and every block carries its name and share in text as well.
 */
export function ShareBlocks({ parts, onSelect }: { parts: SharePart[]; onSelect?: (key: string) => void }) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  const shown = parts.filter((p) => p.value > 0)
  if (!total) return null
  return (
    <div className="share-blocks" role="list" aria-label="Share of revenue by brand">
      {shown.map((p, i) => {
        const share = p.value / total
        return (
          <button key={p.key} type="button" role="listitem" className={`share-block cat-${p.slot}`}
            style={{ flexGrow: p.value, '--i': i } as React.CSSProperties}
            title={`${p.label}: ${nprCompact(p.value)} (${(share * 100).toFixed(1)}%)`}
            aria-label={`${p.label}, ${(share * 100).toFixed(1)}% of revenue. Open.`}
            onClick={onSelect ? () => onSelect(p.key) : undefined}>
            {share >= 0.12 && <><span className="share-name">{p.label}</span><span className="share-pct fig">{Math.round(share * 100)}%</span></>}
          </button>
        )
      })}
    </div>
  )
}
