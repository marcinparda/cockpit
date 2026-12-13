export type Theme = 'light' | 'dark';

export const THEME_STORAGE_KEY = 'theme';

/** The theme on screen: the visitor's pick on `<html data-theme>`, else the system setting. */
function activeTheme(): Theme {
  const picked = document.documentElement.getAttribute('data-theme');
  if (picked === 'light' || picked === 'dark') return picked;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

/**
 * Switches to the other theme, puts it on `<html data-theme>` and saves it, so it wins over the
 * system setting from then on. Returns the new theme.
 */
export function toggleTheme(): Theme {
  const next = activeTheme() === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Storage blocked: the theme still applies for this page.
  }
  return next;
}

/**
 * Inline `<head>` script: puts the saved choice on `<html>` before first paint. Without a saved
 * choice (or without JavaScript) the stylesheet follows `prefers-color-scheme` on its own.
 */
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}catch(e){}`;
