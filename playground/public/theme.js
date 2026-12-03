/* global document, localStorage */
// Dark by default for everyone. Runs before the first paint, so a visitor who chose light (the
// theme switch remembers it in this browser only) never sees a dark flash.
(function () {
  try {
    if (localStorage.getItem('theme') === 'light') document.documentElement.dataset.theme = 'light';
  } catch {
    // Storage blocked: stay dark.
  }
})();
