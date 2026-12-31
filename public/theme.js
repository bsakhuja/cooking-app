// Runs before the first paint, so a dark page never flashes light. Both choices are per device.
(function () {
  var dark = matchMedia('(prefers-color-scheme: dark)');
  // Page backgrounds, for the browser's own bar: [light, dark].
  var bars = { ripe: ['#fdf6f1', '#171316'], orchard: ['#ffffff', '#121614'], flame: ['#fff8f3', '#181416'] };
  function saved(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; /* storage blocked: the defaults */ }
  }
  function apply() {
    var choice = saved('theme');
    var on = choice === 'dark' || (choice !== 'light' && dark.matches);
    var palette = bars.hasOwnProperty(saved('palette')) ? saved('palette') : 'ripe';
    document.documentElement.dataset.theme = on ? 'dark' : 'light';
    document.documentElement.dataset.palette = palette;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = bars[palette][on ? 1 : 0];
  }
  dark.addEventListener('change', apply);
  addEventListener('storage', apply);
  addEventListener('themechange', apply);
  apply();
})();
