import type { BranchAccess } from './types'

/** "Kathmandu — New Road (KTM)": how a branch is named wherever someone picks one. */
export const branchLabel = (b: Pick<BranchAccess, 'name' | 'code'>) => `${b.name} (${b.code})`

/**
 * The branches someone may write to for ``perm`` (their permissions there, as
 * the server will check them), and the one to start on: the branch they're
 * working in if it's allowed, else the first. With one choice the picker is
 * shown locked.
 */
export function branchChoices(branches: BranchAccess[], perm: string, current: number | null | undefined) {
  const options = branches.filter((b) => b.permissions.includes(perm))
  const initial = options.find((b) => b.id === current)?.id ?? options[0]?.id ?? null
  return { options, initial, locked: options.length === 1 }
}
