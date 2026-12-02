// Wird synchron im <head> geladen, damit kein helles Aufblitzen im Dark Mode entsteht.
// Gespeicherte Wahl hat Vorrang, sonst gilt die Systemeinstellung.
(function () {
  var theme;
  try { theme = localStorage.getItem('wiki-theme'); } catch (e) {}
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
})();
