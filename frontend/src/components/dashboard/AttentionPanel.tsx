import { Link } from 'react-router-dom'
import { Icon } from '../Icon'
import type { AttentionItem } from './attention'

/** "Needs attention" as a grouped list: one row per kind, each opening the list where it is dealt with. */
export function AttentionPanel({ items, onLocal }: { items: AttentionItem[] | null; onLocal?: (hash: string) => void }) {
  return (
    <section className="panel attention-panel" aria-labelledby="attn-title">
      <header className="panel-head">
        <h2 id="attn-title">Needs attention {items && items.length > 0 && <span className="count-pill">{items.length}</span>}</h2>
      </header>
      {!items ? (
        <ul className="attn-list" aria-busy>{[0, 1, 2].map((i) => <li key={i} className="attn-row"><span className="skel attn-icon" /><span className="attn-main"><span className="skel skel-text" style={{ width: '60%' }} /><span className="skel skel-text" style={{ width: '40%' }} /></span></li>)}</ul>
      ) : !items.length ? (
        <div className="attn-clear">
          <span className="attn-clear-icon"><Icon name="check" size={20} /></span>
          <strong>All clear</strong>
          <p>Low and out-of-stock products, stock conflicts, FonePay mismatches and sales to review show here when they need someone.</p>
        </div>
      ) : (
        <ul className="attn-list">
          {items.map((it, i) => {
            const body = (
              <>
                <span className={`attn-icon tone-${it.tone}`}><Icon name={it.icon} size={16} /></span>
                <span className="attn-main">
                  <strong>{it.title}</strong>
                  {it.detail && <span>{it.detail}</span>}
                </span>
                {(it.to || it.onOpen) && <Icon name="chevron-right" size={14} className="chev" />}
              </>
            )
            const local = it.to?.startsWith('/dashboard#')
            return (
              <li key={it.id} style={{ '--i': i } as React.CSSProperties}>
                {it.onOpen || (local && onLocal)
                  ? <button type="button" className="attn-row" onClick={() => (it.onOpen ? it.onOpen() : onLocal!(it.to!.split('#')[1]))}>{body}</button>
                  : it.to ? <Link className="attn-row" to={it.to}>{body}</Link>
                    : <div className="attn-row">{body}</div>}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
