import { useState } from 'react'
import { api } from '../../lib/api'
import { Button, ErrorBox, Field, Modal } from '../ui'

/** POST /branches (needs branches.manage): the same call as Users & access → Branches. */
export function AddOutletModal({ onClose, onAdded }: { onClose: () => void; onAdded: () => void }) {
  const [f, setF] = useState({ name: '', code: '', address: '', timezone: 'Asia/Kathmandu' })
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const codeProblem = f.code && !/^[A-Z0-9-]{2,16}$/.test(f.code) ? '2 to 16 capital letters, digits or dashes, e.g. KLM' : null
  return (
    <Modal title="Add outlet" onClose={onClose}>
      <form onSubmit={async (e) => {
        e.preventDefault()
        setError(null)
        setBusy(true)
        try {
          await api('branches', { body: { name: f.name.trim(), code: f.code, address: f.address.trim(), timezone: f.timezone } })
          onAdded()
        } catch (err) {
          setError((err as Error).message)
        } finally {
          setBusy(false)
        }
      }}>
        <ErrorBox error={error} />
        <Field label="Outlet name"><input autoFocus required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Kelme, Peak or Caliber" /></Field>
        <Field label="Code" hint="Starts every invoice number from this outlet, e.g. KLM-2083-84-000001" error={codeProblem}>
          <input required maxLength={16} value={f.code} className="mono" onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase().replace(/\s/g, '') })} />
        </Field>
        <Field label="Address"><input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></Field>
        <p className="muted small">Registers (tills), FonePay and staff for the new outlet are set up in Users &amp; access.</p>
        <div className="modal-foot">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button kind="primary" type="submit" busy={busy} disabled={!f.name.trim() || !f.code || !!codeProblem}
            why={!f.name.trim() || !f.code ? 'Enter a name and a code' : codeProblem}>Add outlet</Button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * Removing an outlet must be confirmed with a 6-digit code emailed to the owner
 * and the outlet's name typed out. The server has neither an outlet-removal
 * endpoint nor a code check for it yet, so this says so instead of pretending:
 * a code checked only in the browser would be no protection at all.
 */
export function RemoveOutletModal({ outlet, onClose }: { outlet: { code: string; name: string }; onClose: () => void }) {
  const [typed, setTyped] = useState('')
  const matches = typed.trim() === outlet.name.trim() || typed.trim().toUpperCase() === outlet.code
  return (
    <Modal title={`Remove ${outlet.code}`} onClose={onClose}>
      <p>Removing <strong>{outlet.name}</strong> stops new sales there. Its invoices, stock history and reports are kept: tax records can never be deleted.</p>
      <ol className="remove-steps">
        <li className={matches ? 'done' : ''}>
          <Field label={`Type the outlet name or code (${outlet.code}) to confirm`}>
            <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} />
          </Field>
        </li>
        <li>
          <span className="field-label">6-digit code from your email</span>
          <div className="alert alert-warn" role="status">
            Not available on this server yet. Removing an outlet needs a server change: an endpoint that emails the owner a code and checks
            it before removing. Until then an outlet can be switched off by an administrator in Users &amp; access → Branches (Edit → untick Active).
          </div>
        </li>
      </ol>
      <div className="modal-foot">
        <Button type="button" onClick={onClose}>Close</Button>
        <Button kind="danger" disabled why="Needs the emailed-code check on the server">Remove outlet</Button>
      </div>
    </Modal>
  )
}
