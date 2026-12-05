/* Page behaviour: nav, reveals,
   live GitHub numbers, the KV-cache simulator and small niceties. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const GLYPHS = '01アイウエオカキクケコサシスセソ<>/{}=+*#λΣ∂∇';
  const rand = a => a[(Math.random() * a.length) | 0];

  /* ---------------- nav ---------------- */
  const nav = $('#nav');
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 16);
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });

  const toggle = $('.nav__toggle');
  const menu = $('#mobile-menu');
  const setMenu = (open, restore = false) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    menu.hidden = !open;
    nav.classList.toggle('is-open', open);
    if (restore) toggle.focus({ preventScroll: true });
  };
  toggle.addEventListener('click', () => setMenu(menu.hidden));
  $$('a', menu).forEach(a => a.addEventListener('click', () => {
    setMenu(false);
    const target = document.getElementById(a.hash.slice(1));
    if (target) { target.tabIndex = -1; target.focus({ preventScroll: true }); }
  }));
  nav.addEventListener('nav:close', () => { if (!menu.hidden) setMenu(false, true); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menu.hidden) setMenu(false, true); });
  window.matchMedia('(max-width: 880px)').addEventListener('change', () => { if (!menu.hidden) setMenu(false); });

  // Highlight the section in view
  const links = $$('.nav__links a');
  const byId = Object.fromEntries(links.map(a => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      links.forEach(l => l.classList.remove('is-active'));
      if (byId[en.target.id]) byId[en.target.id].classList.add('is-active');
    });
  }, { rootMargin: '-45% 0px -50% 0px' });
  ['top', ...Object.keys(byId)].forEach(id => { const el = document.getElementById(id); if (el) spy.observe(el); });

  /* ---------------- reveal + axon pulses ---------------- */
  const revealer = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (!en.isIntersecting) return;
      en.target.classList.add('is-in');
      revealer.unobserve(en.target);
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  $$('[data-reveal]').forEach(el => revealer.observe(el));

  const lit = new IntersectionObserver(entries => {
    entries.forEach(en => en.target.classList.toggle('is-lit', en.isIntersecting));
  }, { rootMargin: '0px 0px -30% 0px' });
  $$('.section').forEach(el => lit.observe(el));

  /* ---------------- skill notes on hover, focus, or tap ---------------- */
  $$('.stack [data-used]').forEach(skill => {
    skill.setAttribute('aria-description', `Used in ${skill.dataset.used}`);
    skill.addEventListener('click', () => skill.focus({ preventScroll: true }));
  });

  /* ---------------- live GitHub numbers ---------------- */
  async function repoStats(repo) {
    const key = `gh:${repo}`;
    try {
      const hit = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (hit && Date.now() - hit.t < 30 * 60 * 1000) return hit;
    } catch (_) { /* storage unavailable */ }
    const res = await fetch(`https://api.github.com/repos/TryingtobeingNikhil/${repo}`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) throw new Error(String(res.status));
    const j = await res.json();
    const out = { stars: j.stargazers_count, forks: j.forks_count, t: Date.now() };
    try { sessionStorage.setItem(key, JSON.stringify(out)); } catch (_) {}
    return out;
  }
  new Set($$('[data-stars],[data-forks]').map(el => el.dataset.stars || el.dataset.forks)).forEach(repo => {
    repoStats(repo).then(({ stars, forks }) => {
      $$(`[data-stars="${repo}"]`).forEach(el => { el.textContent = stars.toLocaleString('en-US'); });
      $$(`[data-forks="${repo}"]`).forEach(el => { el.textContent = forks.toLocaleString('en-US'); });
    }).catch(() => { /* keep the static numbers */ });
  });

  /* ---------------- recordings start only on request ---------------- */
  $$('[data-demo-play]').forEach(button => {
    const v = document.getElementById(button.getAttribute('aria-controls'));
    if (!v) return;
    v.controls = false;
    button.hidden = false;
    button.addEventListener('click', () => {
      v.controls = true;
      button.hidden = true;
      v.focus({ preventScroll: true });
      v.play().catch(() => { /* native controls remain available */ });
    });
    new IntersectionObserver(([en]) => { if (!en.isIntersecting) v.pause(); }).observe(v);
  });
  $$('[data-demo-graph]').forEach(details => {
    const graph = $('svg', details);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let visible = false;
    const sync = () => {
      if (details.open && visible && !motion.matches && !document.hidden) graph.unpauseAnimations();
      else graph.pauseAnimations();
    };
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; sync(); }).observe(graph);
    details.addEventListener('toggle', sync);
    motion.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    sync();
  });

  /* ---------------- KV cache simulator ---------------- */
  (function kvSim() {
    const grid = $('#kv-grid');
    if (!grid) return;
    const POOL = 64, BLOCK = 16, MAX_RUN = 4;
    const cells = Array.from({ length: POOL }, () => {
      const d = document.createElement('div');
      d.className = 'kv-cell';
      grid.appendChild(d);
      return d;
    });
    const out = k => $(`[data-k="${k}"]`);
    const S = { run: out('run'), used: out('used'), swap: out('swap') };

    const owner = new Array(POOL).fill(-1);
    let seqs = [], swapped = [], nextId = 1, stepN = 0;
    const slots = [0, 1, 2, 3];
    const freeBlocks = () => owner.flatMap((o, i) => (o === -1 ? [i] : []));
    const need = s => Math.ceil(s.tokens / BLOCK);
    const flash = (i, cls) => { cells[i].classList.add(cls); setTimeout(() => cells[i].classList.remove(cls), 700); };

    function alloc(s, n) {
      const f = freeBlocks();
      if (f.length < n) return false;
      for (let k = 0; k < n; k++) {
        const i = f.splice((Math.random() * f.length) | 0, 1)[0]; // non-contiguous on purpose
        owner[i] = s.id; s.blocks.push(i);
        cells[i].dataset.s = s.slot;
        flash(i, 'is-new');
      }
      return true;
    }
    function release(s, cls) {
      s.blocks.forEach(i => { owner[i] = -1; delete cells[i].dataset.s; flash(i, cls); });
      s.blocks = [];
    }
    function retire(s) {
      seqs = seqs.filter(x => x !== s);
      slots.push(s.slot); slots.sort();
    }

    function admit() {
      if (!slots.length) return;
      if (swapped.length) {
        const s = swapped[0];
        s.slot = slots[0];
        if (alloc(s, need(s))) { swapped.shift(); slots.shift(); seqs.push(s); }
        return;
      }
      if (seqs.length >= MAX_RUN) return;
      const prompt = 16 + ((Math.random() * 64) | 0);
      const s = { id: nextId++, slot: slots[0], tokens: prompt, target: prompt + 90 + ((Math.random() * 260) | 0), blocks: [], age: stepN };
      if (alloc(s, need(s))) { slots.shift(); seqs.push(s); }
    }

    function tick() {
      stepN++;
      admit();
      for (const s of [...seqs]) {
        if (!seqs.includes(s)) continue;
        s.tokens += 6 + ((Math.random() * 6) | 0);
        if (s.tokens >= s.target) { release(s, 'is-freed'); retire(s); continue; }
        const more = need(s) - s.blocks.length;
        if (more > 0 && !alloc(s, more)) {
          // memory pressure: preempt the youngest sequence to the CPU pool
          const victim = seqs.reduce((a, b) => (b.age > a.age ? b : a));
          release(victim, 'is-swapped');
          retire(victim);
          swapped.push(victim);
          if (victim !== s) alloc(s, more);
        }
      }
      S.run.textContent = seqs.length;
      S.used.textContent = String(owner.filter(o => o !== -1).length).padStart(2, '0');
      S.swap.textContent = swapped.length;
    }

    let timer = 0, visible = false, playing = false;
    for (let i = 0; i < 18; i++) tick();
    const step = $('[data-kv-step]'), play = $('[data-kv-play]');
    step?.addEventListener('click', tick);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => {
      const run = playing && visible && !document.hidden && !motion.matches;
      if (run && !timer) timer = setInterval(tick, 420);
      if (!run && timer) { clearInterval(timer); timer = 0; }
      if (play) play.textContent = playing ? 'Pause simulation' : 'Play simulation';
    };
    play?.addEventListener('click', () => { playing = !playing; sync(); });
    const onMotion = () => {
      if (motion.matches) playing = false;
      if (play) {
        if (motion.matches && document.activeElement === play) step?.focus();
        play.hidden = motion.matches;
      }
      sync();
    };
    motion.addEventListener('change', onMotion);
    onMotion();
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; sync(); }).observe(grid);
    document.addEventListener('visibilitychange', sync);
  })();

  /* ---------------- copy email ---------------- */
  const copy = $('#copy-email');
  if (copy) copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(copy.dataset.email);
    } catch (_) {
      window.location.href = `mailto:${copy.dataset.email}`;
      return;
    }
    copy.textContent = 'Copied ✓';
    copy.classList.add('is-copied');
    setTimeout(() => { copy.textContent = 'Copy email'; copy.classList.remove('is-copied'); }, 1800);
  });

  /* ---------------- the glass nav's sheen leans toward the cursor ---------------- */
  (function sheen() {
    const cap = $('.nav__capsule');
    if (!cap || reduce || !window.matchMedia('(hover: hover)').matches) return;
    let raf = 0, x = 30, y = -40;
    addEventListener('pointermove', e => {
      const r = cap.getBoundingClientRect();
      x = Math.max(-10, Math.min(110, ((e.clientX - r.left) / r.width) * 100));
      y = Math.max(-80, Math.min(60, ((e.clientY - r.top) / r.height) * 100 - 60));
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; cap.style.setProperty('--mx', `${x.toFixed(1)}%`); cap.style.setProperty('--my', `${y.toFixed(1)}%`); });
    }, { passive: true });
  })();

  /* ---------------- IST clock ---------------- */
  const clocks = $$('[data-clock]');
  if (clocks.length) {
    const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false });
    const t = () => { const v = f.format(new Date()); clocks.forEach(c => { c.textContent = v; }); };
    t(); setInterval(t, 15000);
  }
})();
