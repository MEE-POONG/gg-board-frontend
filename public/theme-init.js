// Apply the saved theme before the app and styles load, avoiding a light flash.
(function () {
  var saved = null;
  var siteMeta = null;
  try { saved = localStorage.getItem('gg-board-theme'); } catch (_) { /* Storage may be unavailable. */ }
  try { siteMeta = JSON.parse(localStorage.getItem('gg-board-site-theme') || 'null'); } catch (_) { /* Ignore malformed cache. */ }
  var theme = saved === 'light' || saved === 'dark' ? saved : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  if (siteMeta && typeof siteMeta.id === 'string') {
    document.documentElement.dataset.siteTheme = siteMeta.id;
  }
  document.documentElement.style.colorScheme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  var darkColor = (siteMeta && siteMeta.meta && siteMeta.meta.dark) || '#0d111a';
  var lightColor = (siteMeta && siteMeta.meta && siteMeta.meta.light) || '#f5f7fb';
  if (meta) meta.content = theme === 'dark' ? darkColor : lightColor;
})();
