/**
 * Whether a screen that came back into view should re-check the server: at most
 * once per ``gapMs`` (a till switched back and forth doesn't hammer it). The POS
 * catalog check is cheap: the server answers "unchanged" when nothing moved.
 */
export function dueForRefresh(lastMs: number | null, nowMs: number, gapMs = 60_000): boolean {
  return lastMs == null || nowMs - lastMs >= gapMs
}
