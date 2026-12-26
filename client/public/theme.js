// Runs before the first paint, so the page never flashes the wrong theme.
(function () {
  var saved = null;
  try { saved = localStorage.getItem('driveflow.theme'); } catch (e) { /* storage can be switched off */ }
  var dark = saved === 'dark' || (saved !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = dark ? '#151619' : '#ffffff';
})();
