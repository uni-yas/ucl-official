(() => {
  // Keep Apple's support/privacy anchors when switching language. The product
  // URL itself always wins over any prior corporate language preference.
  const choices = document.querySelectorAll('.mast a[data-locale]');
  function setFragment() {
    for (const link of choices) link.hash = location.hash;
  }
  setFragment();
  window.addEventListener('hashchange', setFragment);
  for (const link of choices) link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const lang = link.dataset.locale;
    try {
      localStorage.setItem('ucl-language', lang);
      localStorage.setItem('ucl-site-language', lang);
      sessionStorage.setItem('ucl-tab-language', lang);
    } catch {}
    if (lang === document.documentElement.lang) event.preventDefault();
  });
})();
