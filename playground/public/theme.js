/* global document, localStorage, Element */
// Dark by default for everyone. A [data-theme-toggle] button switches to light by setting
// data-theme="light" on <html>, and the choice is remembered in this browser only.
(function () {
  var root = document.documentElement;
  try {
    if (localStorage.getItem('theme') === 'light') root.dataset.theme = 'light';
  } catch {
    // Storage blocked: stay dark.
  }
  document.addEventListener('click', function (event) {
    var target =
      event.target instanceof Element ? event.target.closest('[data-theme-toggle]') : null;
    if (target === null) return;
    var light = root.dataset.theme !== 'light';
    if (light) root.dataset.theme = 'light';
    else delete root.dataset.theme;
    try {
      localStorage.setItem('theme', light ? 'light' : 'dark');
    } catch {
      // Storage blocked: the switch still applies to this page.
    }
  });
})();
