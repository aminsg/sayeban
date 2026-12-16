(function () {
  var lang = 'fa';
  try { lang = localStorage.getItem('sayeban_lang') || 'fa'; } catch (e) {}
  if (lang !== 'en') lang = 'fa';
  var s = document.createElement('script');
  s.src = lang === 'en' ? 'app.en.js' : 'app.fa.js';
  s.async = false;
  document.head.appendChild(s);
})();