// Runs before the first paint, so a dark page never flashes light. The choice is per device.
(function () {
  var dark = matchMedia('(prefers-color-scheme: dark)');
  function apply() {
    var choice = null;
    try { choice = localStorage.getItem('theme'); } catch (e) { /* storage blocked: follow the device */ }
    var on = choice === 'dark' || (choice !== 'light' && dark.matches);
    document.documentElement.dataset.theme = on ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = on ? '#1c101c' : '#fdf6f1';
  }
  dark.addEventListener('change', apply);
  addEventListener('storage', apply);
  addEventListener('themechange', apply);
  apply();
})();
