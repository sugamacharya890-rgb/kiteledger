import { useState } from 'react'
import { useAuth } from '../../auth'
import { api } from '../../lib/api'
import type { Me } from '../../lib/types'
import { Button, ErrorBox, Field, Modal } from '../ui'
import { setGroupView } from './brands'
import { removeBusiness, REQUIRE_EMAIL_CODE } from './businessApi'

/*
 * Adding and removing a business. On this server only an operator can do either:
 * businesses are created and switched off in the operator console
 * (`/api/v1/platform/businesses`, operator accounts only, and not reachable from
 * the shop's address). There is no shop-side endpoint, so Add collects checked
 * details for the operator and picks the new business up from `auth/me` once it
 * exists; Remove sends the real switch-off request (removeBusiness) and shows the
 * server's refusal as a plain sentence.
 */

const CODE_RE = /^[A-Z0-9-]{2,16}$/
const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()

interface Draft { name: string; pan: string; address: string; phone: string; outlet: string; code: string }

function problems(f: Draft, existing: string[]) {
  const name = f.name.trim()
  return {
    name: !name ? null
      : name.length < 2 ? 'At least 2 characters'
        : existing.some((n) => norm(n) === norm(name)) ? 'You already have a business with this name' : null,
    pan: f.pan && !/^\d{9}$/.test(f.pan) ? 'PAN is 9 digits' : null,
    code: f.code && !CODE_RE.test(f.code) ? '2 to 16 capital letters, digits or dashes, e.g. KLM' : null,
    outlet: f.code && !f.outlet.trim() ? 'Give the first outlet a name too' : null,
  }
}

/** The details as the operator console's New business form asks for them. */
function requestText(f: Draft, by: string) {
  return [
    'New KiteLedger business, please set up in the operator console (Businesses → New business):',
    `Business name: ${f.name.trim()}`,
    `PAN / VAT number: ${f.pan || 'not given'}`,
    f.address.trim() && `Address: ${f.address.trim()}`,
    f.phone.trim() && `Phone: ${f.phone.trim()}`,
    f.code ? `First outlet: ${f.outlet.trim()} (code ${f.code})` : 'First outlet: none yet',
    `Owner / admin: ${by} (give this account the org admin role)`,
  ].filter(Boolean).join('\n')
}

export function AddBusinessModal({ onClose, onOpen }: { onClose: () => void; onOpen?: (id: number) => void }) {
  const { me, refresh } = useAuth()
  const [f, setF] = useState<Draft>({ name: '', pan: '', address: '', phone: '', outlet: '', code: '' })
  const [step, setStep] = useState<'form' | 'handoff'>('form')
  const [copied, setCopied] = useState(false)
  const [checking, setChecking] = useState(false)
  const [found, setFound] = useState<{ id: number; name: string } | null | 'not-yet'>(null)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof Draft, v: string) => setF({ ...f, [k]: v })
  const p = problems(f, me?.businesses.map((b) => b.name) ?? [])
  const blocked = !f.name.trim() ? 'Enter the business name' : Object.values(p).find(Boolean) ?? null
  const by = me ? `${me.name || me.username}${me.email ? ` <${me.email}>` : ''}` : ''

  if (step === 'handoff') {
    const text = requestText(f, by)
    return (
      <Modal title={`Add ${f.name.trim()}`} onClose={onClose}>
        <p>Businesses are set up by your KiteLedger operator, because each one is separately registered (its own PAN, invoice series and VAT books).
          Send them these details; the business then appears here on its own.</p>
        <pre className="biz-request">{text}</pre>
        <ErrorBox error={error} />
        {found === 'not-yet' && <p className="muted small" role="status">Not set up yet. Check again once the operator confirms.</p>}
        {found && found !== 'not-yet' && (
          <div className="alert alert-good" role="status"><strong>{found.name}</strong> is ready and now shows in your brands and the switchers.</div>
        )}
        <div className="modal-foot">
          <Button type="button" onClick={() => setStep('form')}>Back</Button>
          <Button type="button" onClick={async () => {
            setError(null)
            try {
              await navigator.clipboard.writeText(text)
              setCopied(true)
            } catch {
              setError('Couldn\'t copy here. Select the text above and copy it.')
            }
          }}>{copied ? 'Copied' : 'Copy details'}</Button>
          {found && found !== 'not-yet' && onOpen
            ? <Button kind="primary" onClick={() => onOpen(found.id)}>Open {found.name}</Button>
            : (
              <Button kind="primary" busy={checking} onClick={async () => {
                setError(null)
                setChecking(true)
                try {
                  // auth/me is the source of truth: read it, look for the name, and refresh the switchers.
                  const m = await api<Me>('auth/me')
                  await refresh()
                  const hit = m.businesses.find((b) => norm(b.name) === norm(f.name))
                  setFound(hit ?? 'not-yet')
                } catch (e) {
                  setError((e as Error).message)
                } finally {
                  setChecking(false)
                }
              }}>Check again</Button>
            )}
        </div>
      </Modal>
    )
  }

  return (
    <Modal title="Add business" onClose={onClose}>
      <form onSubmit={(e) => {
        e.preventDefault()
        setError(null)
        if (!blocked) setStep('handoff')
      }}>
        <Field label="Business name" hint="As registered, e.g. Kelme or AL Trade Link" error={p.name}>
          <input autoFocus required maxLength={120} value={f.name} onChange={(e) => set('name', e.target.value)} />
        </Field>
        <Field label="PAN / VAT number" hint="9 digits; each business has its own" error={p.pan}>
          <input className="fig" inputMode="numeric" maxLength={9} value={f.pan} onChange={(e) => set('pan', e.target.value.replace(/\D/g, ''))} />
        </Field>
        <Field label="Address"><input maxLength={255} value={f.address} onChange={(e) => set('address', e.target.value)} /></Field>
        <Field label="Phone"><input inputMode="tel" maxLength={32} value={f.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
        <fieldset className="biz-outlet">
          <legend>First outlet <span className="muted">(optional)</span></legend>
          <Field label="Outlet name" error={p.outlet}><input maxLength={120} value={f.outlet} onChange={(e) => set('outlet', e.target.value)} /></Field>
          <Field label="Code" hint="Starts every invoice number from this outlet, e.g. KLM-2083-84-000001" error={p.code}>
            <input className="mono" maxLength={16} value={f.code} onChange={(e) => set('code', e.target.value.toUpperCase().replace(/\s/g, ''))} />
          </Field>
        </fieldset>
        <p className="muted small">VAT, invoice numbering and FonePay are set per business once it exists.</p>
        <ErrorBox error={error} />
        <div className="modal-foot">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button kind="primary" type="submit" disabled={!!blocked} why={blocked}>Continue</Button>
        </div>
      </form>
    </Modal>
  )
}

/**
 * Removing a business: what happens, then the exact name typed (and, once
 * REQUIRE_EMAIL_CODE is on, the emailed code). On success the switchers and the
 * All brands view are refreshed from `auth/me`.
 */
export function RemoveBusinessModal({ business, onClose }: { business: { id: number; name: string; code: string }; onClose: () => void }) {
  const { me, refresh, selectBusiness } = useAuth()
  const [understood, setUnderstood] = useState(false)
  const [typed, setTyped] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const nameOk = typed === business.name
  const why = !understood ? 'Read and tick the first step'
    : !nameOk ? 'Type the business name exactly'
      : REQUIRE_EMAIL_CODE ? 'Needs the emailed-code check on the server' : null

  const remove = async () => {
    setError(null)
    setBusy(true)
    try {
      await removeBusiness(business.id)
      // Move off the removed business: to another one if there is one, then re-read auth/me.
      const next = me?.businesses.find((b) => b.id !== business.id)
      setGroupView(true)
      if (next) await selectBusiness(next.id)
      else await refresh()
      onClose()
    } catch (e) {
      setError((e as Error).message || 'Couldn\'t remove the business. Check the connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={`Remove ${business.name}`} onClose={onClose}>
      <ol className="remove-steps">
        <li className={understood ? 'done' : ''}>
          <p><strong>What removing does.</strong> Every outlet of {business.name} stops selling, its tills can't sign in, and everyone loses
            access to it. Its invoices, credit notes, stock history, VAT books and audit log are kept: issued tax records can never be deleted.</p>
          <label className="check"><input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} /> I understand</label>
        </li>
        {REQUIRE_EMAIL_CODE && (
          <li>
            <span className="field-label">6-digit code from your email</span>
            <div className="alert alert-warn" role="status">
              Not available on this server yet. It needs an endpoint that emails you a code and checks it before removing the business.
            </div>
          </li>
        )}
        <li className={nameOk ? 'done' : ''}>
          <Field label={`Type the business name exactly: ${business.name}`} error={typed && !nameOk ? 'Doesn\'t match yet (capitals and spaces count)' : null}>
            <input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" spellCheck={false} disabled={!understood || busy} />
          </Field>
        </li>
      </ol>
      <ErrorBox error={error} />
      <div className="modal-foot">
        <Button type="button" onClick={onClose}>Cancel</Button>
        <Button kind="danger" busy={busy} disabled={!!why} why={why} onClick={() => void remove()}>Remove business</Button>
      </div>
    </Modal>
  )
}
