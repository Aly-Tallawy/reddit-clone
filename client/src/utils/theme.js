const KEY = "theme";
export const EVENT = "themechange";

export function getTheme() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === "dark" || saved === "light") return saved;
  } catch {
    // storage blocked: fall back to the system setting
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function applyTheme(theme, remember = true) {
  document.documentElement.dataset.theme = theme;
  // Tell every theme switch on the page (header button, user menu) to update.
  window.dispatchEvent(new CustomEvent(EVENT, { detail: theme }));
  if (!remember) return;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // not saved, but still applied for this visit
  }
}
