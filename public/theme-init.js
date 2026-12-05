// Apply the saved theme before the app and styles load, avoiding a light flash.
(function () {
  var saved = null;
  try { saved = localStorage.getItem('gg-board-theme'); } catch (_) { /* Storage may be unavailable. */ }
  var theme = saved === 'light' || saved === 'dark' ? saved : window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  document.documentElement.style.colorScheme = theme;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#12121c' : '#f7f7fc';
})();
