(function () {
  try {
    var t = localStorage.getItem('trivial_theme');
    if (t === 'light') {
      var r = document.documentElement;
      r.dataset.theme = 'light';
      r.classList.remove('dark');
      var m = document.querySelector('meta[name="theme-color"]');
      if (m) m.setAttribute('content', '#ffffff');
      var s = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (s) s.setAttribute('content', 'default');
    }
  } catch (_e) {}
})();
