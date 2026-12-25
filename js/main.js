/* =========================================================
   Corona Client — site interaction
   ========================================================= */
(function () {
  'use strict';

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = window.matchMedia('(pointer: fine)').matches;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  gsap.registerPlugin(ScrollTrigger);

  /* ---------------------------------------------------- *
   *  Smooth scroll
   * ---------------------------------------------------- */
  let lenis = null;
  if (!reduced && typeof Lenis !== 'undefined') {
    lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 1, smoothWheel: true });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(t => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const goTo = target => {
    if (lenis) lenis.scrollTo(target, { offset: -70, duration: 1.1 });
    else target.scrollIntoView({ behavior: 'smooth' });
  };

  /* ---------------------------------------------------- *
   *  Preloader
   * ---------------------------------------------------- */
  const loader = $('#loader');
  const fill = $('#loaderFill');
  const pct = $('#loaderPct');
  let progress = 0, sceneReady = false, pageReady = false;

  const checkReady = () => { if (sceneReady && pageReady) revealSite(); };
  window.addEventListener('corona:ready', () => { sceneReady = true; checkReady(); });
  window.addEventListener('load', () => { pageReady = true; checkReady(); });
  if (document.readyState === 'complete') { pageReady = true; }
  // never hang on a slow CDN or a throttled tab
  setTimeout(() => { sceneReady = pageReady = true; revealSite(); }, 2600);

  const tickLoad = () => {
    const target = (sceneReady ? 55 : 0) + (pageReady ? 45 : 0);
    progress += Math.max((target - progress) * 0.14, target > progress ? 1.4 : 0);
    const v = Math.min(Math.round(progress), 100);
    if (fill) fill.style.transform = `scaleX(${v / 100})`;
    if (pct) pct.textContent = v + '%';
    if (revealed) return;
    requestAnimationFrame(tickLoad);
  };

  let revealed = false;
  function revealSite() {
    if (revealed) return;
    revealed = true;
    if (fill) fill.style.transform = 'scaleX(1)';
    if (pct) pct.textContent = '100%';
    document.body.classList.add('ready');
    gsap.to(loader, {
      opacity: 0, duration: 0.6, ease: 'power2.out',
      onComplete: () => { loader.style.display = 'none'; ScrollTrigger.refresh(); }
    });
    playIntro();
  }
  requestAnimationFrame(tickLoad);

  /* ---------------------------------------------------- *
   *  Hero intro
   * ---------------------------------------------------- */
  function playIntro() {
    if (reduced) {
      gsap.set('[data-hero], [data-hero-title] span', { opacity: 1, y: 0 });
      return;
    }
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from('[data-hero-title] span', {
      yPercent: 115, opacity: 0, duration: 1.1, stagger: 0.06
    })
      .from('[data-hero]', { y: 26, opacity: 0, duration: 0.8, stagger: 0.12 }, '-=0.65')
      .add(runCounters, '-=0.45');
  }

  /* ---------------------------------------------------- *
   *  Counters
   * ---------------------------------------------------- */
  function runCounters() {
    $$('[data-count]').forEach(el => {
      const end = parseFloat(el.dataset.count);
      if (reduced) { el.textContent = end; return; }
      const o = { v: 0 };
      gsap.to(o, {
        v: end, duration: 1.6, ease: 'power2.out',
        onUpdate: () => { el.textContent = Math.round(o.v); }
      });
    });
  }

  /* ---------------------------------------------------- *
   *  Scroll reveals
   * ---------------------------------------------------- */
  let revealsDone = false;
  function initReveals() {
    if (revealsDone) return;
    revealsDone = true;

    $$('[data-rise]').forEach(el => {
      gsap.fromTo(el,
        { y: reduced ? 0 : 34, opacity: 0 },
        {
          y: 0, opacity: 1, duration: 0.9, ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 90%', once: true }
        });
    });

    if (!reduced) {
      $$('[data-scale]').forEach(el => {
        gsap.fromTo(el, { scale: 0.94 },
          {
            scale: 1, duration: 1.1, ease: 'power3.out',
            scrollTrigger: { trigger: el, start: 'top 92%', once: true }
          });
      });

      // section headings drift a touch as they pass
      $$('.sec-head h2').forEach(h => {
        gsap.to(h, {
          scrollTrigger: { trigger: h, start: 'top bottom', end: 'bottom top', scrub: 1 },
          yPercent: -12, ease: 'none'
        });
      });
    }
  }

  /* ---------------------------------------------------- *
   *  Nav
   * ---------------------------------------------------- */
  const nav = $('#nav');
  const navLinks = $('#navLinks');
  const navToggle = $('#navToggle');

  ScrollTrigger.create({
    start: 'top -24',
    onUpdate: self => nav.classList.toggle('scrolled', self.scroll() > 24)
  });
  window.addEventListener('scroll', () => {
    nav.classList.toggle('scrolled', window.scrollY > 24);
  }, { passive: true });

  navToggle.addEventListener('click', () => {
    const open = navLinks.classList.toggle('open');
    nav.classList.toggle('menu-open', open);
    navToggle.setAttribute('aria-expanded', String(open));
    if (lenis) open ? lenis.stop() : lenis.start();
  });

  // anchor links -> smooth scroll
  $$('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const id = a.getAttribute('href');
      if (id.length < 2) return;
      const t = document.querySelector(id);
      if (!t) return;
      e.preventDefault();
      if (navLinks.classList.contains('open')) {
        navLinks.classList.remove('open');
        nav.classList.remove('menu-open');
        navToggle.setAttribute('aria-expanded', 'false');
        if (lenis) lenis.start();
      }
      goTo(t);
    });
  });

  /* ---------------------------------------------------- *
   *  Scroll progress bar
   * ---------------------------------------------------- */
  const bar = $('#progress');
  const updateBar = () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
  };
  window.addEventListener('scroll', updateBar, { passive: true });
  window.addEventListener('resize', updateBar);
  updateBar();

  /* ---------------------------------------------------- *
   *  Custom cursor + magnetic buttons
   * ---------------------------------------------------- */
  if (fine && !reduced) {
    document.body.classList.add('has-cursor');
    const cur = $('#cursor'), dot = $('#cursorDot');
    const p = { x: innerWidth / 2, y: innerHeight / 2, tx: innerWidth / 2, ty: innerHeight / 2 };

    let cursorLive = false;
    window.addEventListener('pointermove', e => {
      if (!cursorLive) {
        // jump to the pointer before showing, so it never flashes from a corner
        cursorLive = true;
        p.x = p.tx = e.clientX; p.y = p.ty = e.clientY;
        cur.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
        document.body.classList.add('cursor-live');
      }
      p.tx = e.clientX; p.ty = e.clientY;
      dot.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    }, { passive: true });

    (function loop() {
      p.x += (p.tx - p.x) * 0.18;
      p.y += (p.ty - p.y) * 0.18;
      cur.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
      requestAnimationFrame(loop);
    })();

    document.addEventListener('pointerover', e => {
      const t = e.target.closest('[data-cursor], a, button, input');
      cur.classList.toggle('on', !!t);
      cur.classList.toggle('play', !!(t && t.dataset && t.dataset.cursor === 'play'));
    });

    // magnetic
    $$('[data-magnetic]').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const mx = e.clientX - (r.left + r.width / 2);
        const my = e.clientY - (r.top + r.height / 2);
        gsap.to(el, { x: mx * 0.28, y: my * 0.34, duration: 0.5, ease: 'power3.out' });
      });
      el.addEventListener('pointerleave', () => {
        gsap.to(el, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1,0.4)' });
      });
    });
  }

  /* ---------------------------------------------------- *
   *  Tilt + spotlight cards
   * ---------------------------------------------------- */
  if (fine && !reduced) {
    $$('[data-tilt]').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        gsap.to(el, {
          rotateY: (px - 0.5) * 9, rotateX: (0.5 - py) * 9,
          duration: 0.45, ease: 'power2.out', transformPerspective: 900
        });
      });
      el.addEventListener('pointerleave', () => {
        gsap.to(el, { rotateX: 0, rotateY: 0, duration: 0.7, ease: 'power3.out' });
      });
    });
  }

  /* ---------------------------------------------------- *
   *  Trailer — lazy source + overlay play
   * ---------------------------------------------------- */
  const vid = $('#trailerVid');
  const playBtn = $('#videoPlay');
  let srcSet = false;
  const ensureSrc = () => {
    if (srcSet) return;
    srcSet = true;
    const s = document.createElement('source');
    s.src = 'assets/trailer.mp4';
    s.type = 'video/mp4';
    vid.appendChild(s);
    vid.load();
  };
  playBtn.addEventListener('click', () => {
    ensureSrc();
    vid.play();
  });
  vid.addEventListener('play', () => playBtn.classList.add('hidden'));
  vid.addEventListener('pause', () => playBtn.classList.remove('hidden'));
  vid.addEventListener('pointerdown', ensureSrc);

  /* ---------------------------------------------------- *
   *  Module explorer
   * ---------------------------------------------------- */
  const grid = $('#moduleGrid');
  const chips = $('#modChips');
  const search = $('#modSearch');
  const shown = $('#modShown');
  const noRes = $('#noResults');
  let MODULES = [], activeCat = 'All', query = '';

  const catColor = {
    'Crystal PvP': '#FF7A8A', 'Combat': '#5CF2C4', 'Movement': '#5CB8FF',
    'Survival': '#7BE3A8', 'Visuals': '#B99BFF', 'HUD': '#6FC3FF',
    'Cosmetics': '#FFB56B', 'Music': '#7BE3A8', 'Utility': '#E8D36B'
  };

  const esc = s => String(s).replace(/[&<>"]/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function render() {
    const q = query.trim().toLowerCase();
    const list = MODULES.filter(m => {
      if (activeCat !== 'All' && m.category !== activeCat) return false;
      if (!q) return true;
      return (m.name + ' ' + m.desc + ' ' + m.category).toLowerCase().includes(q);
    });

    grid.innerHTML = list.map(m => {
      const on = /^on|always on/i.test(m.default);
      const key = m.key && m.key.toLowerCase() !== 'none' ? m.key : '';
      return `<article class="mod" style="--c:${catColor[m.category] || '#5CF2C4'}" data-on="${on}">
        <header>
          <h4>${esc(m.name)}</h4>
          <button class="sw" role="switch" aria-checked="${on}" aria-label="Toggle ${esc(m.name)}"><i></i></button>
        </header>
        <p>${esc(m.desc)}</p>
        <footer>
          <span class="tag">${esc(m.category)}</span>
          ${m.settings ? `<span class="meta">${m.settings} settings</span>` : ''}
          ${key ? `<span class="meta kbd">${esc(key)}</span>` : ''}
        </footer>
      </article>`;
    }).join('');

    noRes.hidden = list.length > 0;
    shown.textContent = `Showing ${list.length} of ${MODULES.length} modules`;

    if (!reduced) {
      gsap.fromTo(grid.children,
        { opacity: 0, y: 14 },
        { opacity: 1, y: 0, duration: 0.45, stagger: 0.012, ease: 'power2.out', overwrite: true });
    }
    ScrollTrigger.refresh();
  }

  // toggle switches (local demo state)
  grid.addEventListener('click', e => {
    const sw = e.target.closest('.sw');
    if (!sw) return;
    const card = sw.closest('.mod');
    const on = card.dataset.on !== 'true';
    card.dataset.on = String(on);
    sw.setAttribute('aria-checked', String(on));
  });

  function buildChips(cats) {
    chips.innerHTML = ['All', ...cats].map(c =>
      `<button class="chip${c === 'All' ? ' on' : ''}" data-cat="${esc(c)}"
        style="--c:${catColor[c] || '#5CF2C4'}">${esc(c)}</button>`).join('');
    chips.addEventListener('click', e => {
      const b = e.target.closest('.chip');
      if (!b) return;
      activeCat = b.dataset.cat;
      $$('.chip', chips).forEach(x => x.classList.toggle('on', x === b));
      render();
    });
  }

  function buildMarquee(mods) {
    const track = $('#marqueeTrack');
    if (!track) return;
    const names = mods.map(m => m.name);
    const row = names.map(n => `<span>${esc(n)}</span>`).join('<i>◆</i>');
    track.innerHTML = row + '<i>◆</i>' + row;
  }

  fetch('data/modules.json')
    .then(r => r.json())
    .then(d => {
      MODULES = d.modules;
      $('#modTotal').textContent = d.total;
      $$('[data-count="107"]').forEach(el => { el.dataset.count = d.total; });
      buildChips(d.categories);
      buildMarquee(MODULES);
      render();
      // per-category counts on the feature cards
      $$('[data-cat-count]').forEach(el => {
        const n = MODULES.filter(m => m.category === el.dataset.catCount).length;
        el.textContent = n + ' module' + (n === 1 ? '' : 's');
      });
      initReveals();
      ScrollTrigger.refresh();
    })
    .catch(() => {
      grid.innerHTML = '<p class="no-results">Module list unavailable.</p>';
      initReveals();
    });

  // search
  search.addEventListener('input', e => { query = e.target.value; render(); });
  window.addEventListener('keydown', e => {
    if (e.key === '/' && document.activeElement !== search) {
      e.preventDefault(); search.focus();
    }
    if (e.key === 'Escape' && document.activeElement === search) {
      search.value = ''; query = ''; render(); search.blur();
    }
  });

})();
