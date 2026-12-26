(() => {
  'use strict';
  const wide = matchMedia('(min-width:821px) and (prefers-reduced-motion:no-preference)');
  if (!window.IntersectionObserver || new URL(location.href).searchParams.has('lite')) return;

  // Use the same preview rule as the opening film. Internet throughput
  // does not measure a loopback request. Save-Data and motion still win.
  const localMedia=location.protocol==='http:' && window.isSecureContext;
  const network = navigator.connection;
  const running = new Map(), seen = new Set(), queue = new Set();
  // Observe the data rows themselves: a long caption and column labels
  // may already fill the visible portion before any values have arrived.
  const diagram = '.sensor-study,.proof-path,[data-part=statistics] .n2 tbody,[data-part=recovery] .n6 tbody,' +
    '[data-part=materials] .n3 tbody,[data-part=algorithms] .n3 tbody';
  const targets = new Set(document.querySelectorAll(
    '.copy [data-study-film],.copy [data-part=materials] .evidence,.copy [data-part=algorithms] .evidence,' + diagram));
  if (!targets.size) return;
  // The opening plate shares its observation. Deep links and static-only
  // visits keep the conservative estimate when no print was sampled.
  const slowed = () => window.uclPlateLimit ? !window.uclPlateLimit() :
    network?.saveData || (!localMedia && (/^(slow-2g|2g|3g)$/.test(network?.effectiveType || '') ||
    (network?.downlink > 0 && network.downlink < 3))) ||
    (navigator.deviceMemory > 0 && navigator.deviceMemory <= 2);
  const eligible = () => wide.matches && !document.hidden && !network?.saveData;
  const onPage = element => {
    const area = element.getBoundingClientRect();
    const height = Math.min(innerHeight, area.bottom) - Math.max(0, area.top);
    return area.width > 0 && area.height > 0 && height >= area.height * threshold;
  };

  // Each figure and table has its own reading cue. No cue depends on a
  // neighbouring print, its network budget or its download completing.
  let active, playing, constrained, enabled;
  const threshold = .42;
  const observer = new IntersectionObserver(entries => {
    for (const {target, intersectionRatio} of entries) {
      if (!eligible() || intersectionRatio < threshold) running.get(target)?.();
      // A completed fetch can still lose the race to a scroll or a language
      // switch. Count only the inserted frame actually observed in view.
      else if (target === playing?.image) seen.add(playing.key);
      else if (!running.has(target) && targets.has(target) && target.isConnected !== false) enter(target);
    }
  }, {threshold, rootMargin: '-8% 0px -4%'});

  function enter(el) {
    const part = el.closest('section').dataset.part;
    const film = el.hasAttribute('data-study-film');
    const effect = film ? 'film' : el.matches(diagram) ? 'ink-read' : 'study-turn';
    const cue = el.tagName === 'TBODY' ? el.closest('.table-wrap') : el;
    const key = part + '/' + effect;
    if (seen.has(key)) return observer.unobserve(el);
    const finish = () => {
      clearTimeout(timer);
      el.removeEventListener?.('load', ready);
      queue.delete(ready);
      running.delete(el);
      if (!film) cue.classList.remove(effect);
    };
    const ready = () => {
      if (running.get(el) !== finish) return;
      if (!eligible() || !onPage(el)) return finish();
      if (!film) {
        cue.classList.add(effect);
        seen.add(key);
        timer = setTimeout(finish, 1950);
        return;
      }
      constrained = !!slowed();
      if (constrained || !el.dataset.src) return finish();
      if (!el.complete) {
        el.addEventListener?.('load', ready, {once:true});
        return;
      }
      if (!el.naturalWidth) return finish();
      // One slot from request to restoration. A queued picture is still
      // observed, so passing it by never starts an offscreen request.
      if (active) return queue.add(ready);
      load(el, part, key);
    };
    running.set(el, finish);
    let timer = setTimeout(ready, 140);
  }

  function load(el, part, key) {
    const animation = new Image();
    let timer, controller, blobURL, current = el;
    const valid = () => active === finish && eligible() && !slowed() && onPage(el);
    const finish = () => {
      if (active !== finish) return;
      clearTimeout(timer);
      animation.onload = animation.onerror = null;
      controller?.abort();
      running.delete(current);
      if (current === animation) {
        playing = null;
        observer.unobserve(animation);
        animation.replaceWith(el);
        if (enabled && eligible() && !seen.has(key)) observer.observe(el);
      }
      animation.removeAttribute('src');
      if (blobURL) URL.revokeObjectURL(blobURL);
      active = null;
      while (!active && queue.size) {
        const next = queue.values().next().value;
        queue.delete(next);
        next();
      }
    };
    active = finish;
    running.set(el, finish);
    animation.className = el.className + (part === 'recovery' ? ' recovery-motion' : '');
    animation.alt = el.alt;
    animation.width = Number(el.getAttribute('width')) || 630;
    animation.height = Number(el.getAttribute('height')) || 450;
    animation.fetchPriority = 'low';
    animation.decoding = 'async';
    animation.onerror = finish;
    animation.onload = () => {
      if (!valid() || animation.naturalWidth === 0) return finish();
      clearTimeout(timer);
      // Transfer observation only after the loaded picture can replace the
      // responsive still. Timeouts and cancellations remain eligible on return.
      observer.unobserve(el);
      running.delete(el);
      el.replaceWith(animation);
      current = animation;
      playing = {image: animation, key};
      running.set(animation, finish);
      observer.observe(animation);
      timer = setTimeout(finish, 1740);
    };
    timer = setTimeout(finish, 2700);
    const url = el.dataset.src + '?v=drypoint';
    if (window.fetch && window.AbortController && URL.createObjectURL) {
      controller = new AbortController();
      fetch(url, {signal:controller.signal, priority:'low', mode:'same-origin'})
        .then(response => response.ok ? response.blob() : null)
        .then(blob => {
          if (!blob || !valid()) return finish();
          animation.src = blobURL = URL.createObjectURL(blob);
        }).catch(finish);
    } else animation.src = url;
  }

  function suspend() {
    enabled = false;
    observer.disconnect();
    observer.takeRecords?.();
    queue.clear();
    for (const reset of running.values()) reset();
  }
  function refresh() {
    suspend();
    constrained = !!slowed();
    enabled = eligible();
    if (enabled) targets.forEach(el => observer.observe(el));
  }
  network?.addEventListener?.('change', () => {
    if (enabled !== eligible() || constrained !== !!slowed()) refresh();
  });
  wide.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
  document.addEventListener('ucl:language', refresh);
  window.addEventListener?.('pagehide', suspend);
  window.addEventListener?.('pageshow', event => { if (event.persisted) refresh(); });
  refresh();
})();
