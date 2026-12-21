(() => {
  'use strict';
  const desktop = matchMedia('(min-width:821px) and (prefers-reduced-motion:no-preference)');
  if (!window.IntersectionObserver || navigator.connection?.saveData || new URL(location.href).searchParams.has('lite')) return;
  const shown = new Set(), running = new Set();
  const observe = new IntersectionObserver(entries => {
    for (const item of entries) {
      if (!desktop.matches || item.intersectionRatio < .42) continue;
      const el = item.target;
      observe.unobserve(el);
      const chapter = el.closest('section');
      const key = chapter.dataset.part;
      if (shown.has(key)) continue;
      shown.add(key);
      chapter.classList.add('study-turn');
      const still = el.getAttribute('src');
      const restore = () => {
        running.delete(restore);
        chapter.classList.remove('study-turn');
        if (still) {
          el.onload = el.onerror = null;
          el.setAttribute('src', still);
        }
      };
      running.add(restore);
      if (still) {
        el.onerror = restore;
        el.onload = () => setTimeout(restore, 1840);
        el.src = el.dataset.src;
      } else setTimeout(restore, 1950);
    }
  }, {threshold:.42,rootMargin:'-8% 0px -4%'});
  const refresh = () => {
    observe.disconnect();
    for (const reset of running) reset();
    if (!desktop.matches) return;
    document.querySelectorAll('.copy [data-study-film],.copy [data-part=materials] .evidence,.copy [data-part=algorithms] .evidence')
      .forEach(el => observe.observe(el));
  };
  desktop.addEventListener('change', refresh);
  refresh();
})();
