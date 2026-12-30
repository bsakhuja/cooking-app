// Light, dark or whatever the device uses. Kept on this device, and applied before first paint so dark never flashes white.
// It is a file of its own because the Content-Security-Policy allows no inline scripts.
(() => {
  const dark = matchMedia('(prefers-color-scheme: dark)');
  let choice = 'auto';
  try { choice = localStorage.getItem('theme') || 'auto'; } catch { /* storage blocked: follow the device */ }
  const apply = () => {
    const theme = choice === 'light' || choice === 'dark' ? choice : dark.matches ? 'dark' : 'light';
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'dark' ? '#1c101c' : '#fdf6f1');
  };
  dark.addEventListener('change', apply);
  window.theme = {
    get: () => choice,
    set: (next) => {
      choice = next;
      try { localStorage.setItem('theme', next); } catch { /* lasts until the page is closed */ }
      apply();
    },
  };
  apply();
})();
