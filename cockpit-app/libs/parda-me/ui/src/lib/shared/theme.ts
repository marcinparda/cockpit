export type ThemeChoice = 'system' | 'light' | 'dark';

export const THEME_STORAGE_KEY = 'theme';

/** The saved choice, or `system` when nothing valid is saved (or storage is unavailable). */
export function readThemeChoice(): ThemeChoice {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    return saved === 'light' || saved === 'dark' ? saved : 'system';
  } catch {
    return 'system';
  }
}

/**
 * Applies a choice to `<html data-theme>` and saves it. `system` removes both, so the stylesheet's
 * `prefers-color-scheme` rules decide.
 */
export function applyThemeChoice(choice: ThemeChoice): void {
  const root = document.documentElement;
  try {
    if (choice === 'system') {
      root.removeAttribute('data-theme');
      localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      root.setAttribute('data-theme', choice);
      localStorage.setItem(THEME_STORAGE_KEY, choice);
    }
  } catch {
    // Storage blocked: the theme still applies for this page.
  }
}

/**
 * Inline `<head>` script: puts the saved choice on `<html>` before first paint. Without a saved
 * choice (or without JavaScript) the stylesheet follows `prefers-color-scheme` on its own.
 */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}`;
