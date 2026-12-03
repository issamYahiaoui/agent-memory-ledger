'use client';

/** Switches between the dark default and light, and remembers the choice in this browser. */
export function ThemeButton() {
  const toggle = () => {
    const root = document.documentElement;
    const light = root.dataset['theme'] !== 'light';
    if (light) root.dataset['theme'] = 'light';
    else delete root.dataset['theme'];
    try {
      localStorage.setItem('theme', light ? 'light' : 'dark');
    } catch {
      // Storage blocked: the switch still applies to this page.
    }
  };
  return (
    <button
      type="button"
      className="theme"
      onClick={toggle}
      aria-label="Switch between dark and light theme"
    >
      Theme
    </button>
  );
}
