// UCL · Services & Products. Load motion only on the visible product introduction.
(() => {
  const slot = document.querySelector('[data-ucl-case]');
  if (!slot) return;
  const still = slot.querySelector('img');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const folder = new URL('.', still.src);
  let onScreen = false, movie, fallback, unavailable = false;
  const active = () => document.documentElement.dataset.page === 'products'
      && onScreen && !document.hidden && !reduced.matches && !navigator.connection?.saveData;

  function layer(node) {
    node.style.cssText = still.style.cssText;
    node.style.visibility = 'hidden';
    slot.append(node);
  }
  function reveal(node) {
    if (!active() || !node.isConnected) return;
    node.style.visibility = 'visible';
    still.style.visibility = 'hidden';
  }
  function alternate() {
    if (!active() || fallback) return;
    const img = new Image();
    img.alt = '';
    fallback = img;
    img.onload = () => reveal(img);
    layer(img);
    img.src = new URL('loop.webp', folder);
  }
  function failed(v) {
    if (movie !== v) return;
    still.style.visibility = '';
    movie = null;
    unavailable = true;
    v.pause();
    v.remove();
    alternate();
  }
  function start() {
    const v = document.createElement('video');
    const hevc = v.canPlayType('video/mp4; codecs="hvc1"');
    const webm = v.canPlayType('video/webm; codecs="vp9"');
    // Safari may advertise VP9 yet decode only its colour plane.
    const apple = !!hevc && (!webm || navigator.vendor === 'Apple Computer, Inc.' || CSS.supports('-webkit-touch-callout','none'));
    if (!apple && !webm) { unavailable = true; alternate(); return; }
    movie = v;
    v.defaultMuted = v.muted = v.loop = v.playsInline = true;
    v.disablePictureInPicture = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline','');
    v.onerror = () => failed(v);
    v.onplaying = () => {
      if (v !== movie) return;
      if (!v.dataset.clear) {
        // Reject opaque black backgrounds on video decoders that ignore alpha.
        try {
          const test = document.createElement('canvas');
          test.width = test.height = 1;
          const ctx = test.getContext('2d');
          ctx.drawImage(v, 16, 16, 1, 1, 0, 0, 1, 1);
          if (ctx.getImageData(0, 0, 1, 1).data[3] > 32) { failed(v); return; }
          v.dataset.clear = 'true';
        } catch { failed(v); return; }
      }
      reveal(v);
    };
    layer(v);
    v.src = new URL(apple ? 'loop.mp4' : 'loop.webm', folder);
  }
  function sync() {
    if (!active()) {
      if (movie) { movie.pause(); movie.style.visibility = 'hidden'; }
      if (fallback) { fallback.remove(); fallback = null; }
      still.style.visibility = '';
      return;
    }
    if (!movie && !unavailable) start();
    if (unavailable) { alternate(); return; }
    const v = movie;
    if (v.paused) {
      v.play().catch(error => {
        if (error.name === 'NotSupportedError') failed(v);
      });
    } else if (v.dataset.clear) reveal(v);
  }
  const observer = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    sync();
  });
  observer.observe(slot);
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('ucl:pagechange', sync);
  window.addEventListener('pageshow', sync);
})();
