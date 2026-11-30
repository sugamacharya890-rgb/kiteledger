/**
 * The branch to work in after sign-in or a reload: the server's (the session),
 * else the one remembered on this device, else the only one. Never a branch
 * the person can't open. Null leaves the choice to the app (owners).
 */
export function initialBranch(serverId: number | null | undefined, remembered: number | null | undefined, ids: number[]): number | null {
  return [serverId, remembered, ids.length === 1 ? ids[0] : null].find((x): x is number => x != null && ids.includes(x)) ?? null
}
