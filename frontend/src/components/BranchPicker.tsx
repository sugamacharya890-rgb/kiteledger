import { useState } from 'react'
import { useAuth } from '../auth'
import { branchChoices, branchLabel } from '../lib/branches'
import { Icon } from './Icon'
import { Field } from './ui'

/**
 * Which branch a write goes to, chosen on screen and sent in the body as
 * ``branch`` (the server checks ``perm`` there: accounts.permissions.target_branch).
 * Starts on the branch you're working in. Someone who may do this at only one
 * branch (a branch-role user) sees it locked.
 */
export function useBranchChoice(perm: string) {
  const { me, branch } = useAuth()
  const { options, initial, locked } = branchChoices(me?.branches ?? [], perm, branch?.id)
  const [picked, setPicked] = useState<number | null>(null)
  // A pick that is no longer allowed (business switched) falls back to the start.
  const value = picked != null && options.some((b) => b.id === picked) ? picked : initial
  return { value, set: setPicked, options, locked, chosen: options.find((b) => b.id === value) ?? null }
}

export type BranchChoice = ReturnType<typeof useBranchChoice>

export function BranchPicker({ choice, label = 'Branch', hint }: { choice: BranchChoice; label?: string; hint?: string }) {
  if (!choice.options.length) {
    return <Field label={label}><span className="text-bad small">You can't do this at any branch. Ask an administrator for a role.</span></Field>
  }
  if (choice.locked) {
    return (
      <Field label={label} hint={hint ?? 'Your role is at this branch only'}>
        <span className="input-icon" title="Your role is at this branch only">
          <Icon name="lock" size={15} />
          <input readOnly value={branchLabel(choice.options[0])} aria-readonly />
        </span>
      </Field>
    )
  }
  return (
    <Field label={label} hint={hint}>
      <span className="input-icon">
        <Icon name="store" size={15} />
        <select value={choice.value ?? ''} onChange={(e) => choice.set(Number(e.target.value))}>
          {choice.options.map((b) => <option key={b.id} value={b.id}>{branchLabel(b)}</option>)}
        </select>
      </span>
    </Field>
  )
}

/** A write about a row that belongs to one branch (e.g. that branch's stock line): shown, not chosen. */
export function BranchFixed({ name, code, label = 'Branch' }: { name: string; code: string; label?: string }) {
  return (
    <Field label={label}>
      <span className="input-icon">
        <Icon name="store" size={15} />
        <input readOnly value={branchLabel({ name, code })} aria-readonly />
      </span>
    </Field>
  )
}
