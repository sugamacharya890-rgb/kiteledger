/** Appearance of the signed-out screens: light unless dark was chosen on this device. */
export type Theme = 'light' | 'dark'
export const THEME_KEY = 'kl.theme'

export function readTheme(): Theme {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  } catch {
    return 'light' // storage blocked (private mode)
  }
}

export function saveTheme(t: Theme) {
  try {
    if (t === 'dark') localStorage.setItem(THEME_KEY, t)
    else localStorage.removeItem(THEME_KEY)
  } catch {
    /* not remembered; still applied for this visit */
  }
}

/** Value for `data-theme` on the `.kl` root. */
export const themeAttr = (t: Theme) => t
