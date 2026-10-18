const THEME_KEY = 'pmc-theme';

export function initTheme(): void {
  const saved = localStorage.getItem(THEME_KEY);
  const systemPrefersDark = window.matchMedia(
    '(prefers-color-scheme: dark)',
  ).matches;

  let theme: 'light' | 'dark' = 'light';
  if (saved === 'dark' || (!saved && systemPrefersDark)) theme = 'dark';

  document.documentElement.setAttribute('data-bs-theme', theme);
}

export function getTheme(): 'light' | 'dark' {
  return document.documentElement.getAttribute('data-bs-theme') === 'dark'
    ? 'dark'
    : 'light';
}

export function toggleTheme(): void {
  const current = getTheme();
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-bs-theme', next);
  localStorage.setItem(THEME_KEY, next);
}