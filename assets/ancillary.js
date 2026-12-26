(() => {
  // Preserve direct links from Apple. Only the two language destinations
  // follow the reader's position, not the address being read or shared.
  const choices = document.querySelectorAll('.mast a[data-locale]');
  function setFragment(hash) {
    for (const link of choices) link.hash = hash;
  }
  const product = document.querySelector('.product-reader');
  if (product) {
    const chapters = product.querySelectorAll('main section[id], main .story-landing[id], main .scroll-story[id]');
    const back = product.querySelector('[data-ucl-back-top]');
    back?.addEventListener('click', () => {
      // Clear the old anchor before the smooth scroll has time to finish.
      // replaceState doesn't dispatch hashchange, so update both links now.
      if (location.hash) {
        const url = new URL(location.href);
        url.hash = '';
        history.replaceState(history.state, '', url);
      }
      setFragment('');
    });
    function readingSection() {
      if (window.scrollY < 2) return setFragment('');
      const line = innerHeight * .4;
      let chapter;
      for (const section of chapters) {
        const box = section.getBoundingClientRect();
        if (box.height && box.top <= line) chapter = section;
      }
      // A short final section may never reach the reading line.
      const last = chapters[chapters.length - 1];
      if (last && last.getBoundingClientRect().top < innerHeight &&
          window.scrollY + innerHeight >= document.documentElement.scrollHeight - 2) chapter = last;
      setFragment(chapter && chapter.id !== 'top' ? '#' + chapter.id : '');
    }
    // The pinned product animations already update on scroll. Measure the
    // section only once scrolling settles, including on older mobile engines.
    if ('onscrollend' in window) window.addEventListener('scrollend', readingSection);
    else {
      let timer;
      window.addEventListener('scroll', () => {
        clearTimeout(timer);
        timer = setTimeout(readingSection, 150);
      }, {passive:true});
    }
  }
  setFragment(location.hash);
  window.addEventListener('hashchange', () => setFragment(location.hash));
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
