/* Site preferences, fragment navigation, and shared controls. */
(() => {
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const root = document.documentElement;
  const save = (key, value) => {
    try { localStorage.setItem(`portfolio:${key}`, value); } catch { /* storage unavailable */ }
  };
  const read = key => {
    try { return localStorage.getItem(`portfolio:${key}`); } catch { return null; }
  };

  const theme = $('[data-theme-toggle]');
  if (theme) {
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let requestedTheme = root.dataset.theme;
    let transition;
    const syncTheme = () => {
      const light = root.dataset.theme === 'light';
      theme.title = light ? 'Switch to dark theme' : 'Switch to light theme';
      theme.setAttribute('aria-label', theme.title);
      $('meta[name="theme-color"]').content = light ? '#f7f3ec' : '#171717';
    };
    syncTheme();
    theme.hidden = false;
    theme.addEventListener('click', () => {
      const nextTheme = requestedTheme === 'light' ? 'dark' : 'light';
      requestedTheme = nextTheme;
      save('theme', nextTheme);
      const applyTheme = () => {
        if (requestedTheme !== nextTheme) return;
        root.dataset.theme = nextTheme;
        syncTheme();
      };
      transition?.skipTransition();
      if (reducedMotion.matches || !document.startViewTransition) {
        applyTheme();
        return;
      }

      const { left, top, width, height } = theme.getBoundingClientRect();
      const x = left + width / 2;
      const y = top + height / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      root.style.setProperty('--theme-sweep-origin', `${x}px ${y}px`);
      root.style.setProperty('--theme-sweep-radius', `${radius}px`);
      root.dataset.themeSweep = '';

      const sweep = transition = document.startViewTransition(applyTheme);
      const clearSweep = () => {
        if (transition !== sweep) return;
        transition = undefined;
        delete root.dataset.themeSweep;
        root.style.removeProperty('--theme-sweep-origin');
        root.style.removeProperty('--theme-sweep-radius');
      };
      sweep.finished.then(clearSweep, clearSweep);
    });
  }

  const views = $$('[data-view]');
  const fullSections = $$('[data-full-profile]');
  const quickIntro = $('[data-quick-profile]');
  function setView(view) {
    fullSections.forEach(section => { section.hidden = view === 'quick'; });
    if (quickIntro) quickIntro.hidden = view !== 'quick';
    views.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.view === view)));
  }

  // A short pencil dash marks the destination, without moving the text.
  let arrival, arrivalTimer;
  function inkArrival(control) {
    if (arrival) {
      arrival.parentElement?.removeAttribute('data-ink-arrival');
      arrival.remove();
    }
    clearTimeout(arrivalTimer);
    const stroke = document.createElement('span');
    stroke.className = 'anchor-ink';
    stroke.setAttribute('aria-hidden','true');
    control.setAttribute('data-ink-arrival','');
    control.append(stroke);
    arrival = stroke;
    arrivalTimer = setTimeout(() => {
      stroke.parentElement?.removeAttribute('data-ink-arrival');
      stroke.remove();
      arrival = undefined;
    }, 1800);
  }

  function reveal(target, focus = false) {
    if (target.closest('[data-full-profile][hidden]')) setView('full');
    if (target.closest('.wx[hidden]')) window.WORK?.filter('all');
    for (let node = target; node; node = node.parentElement) {
      if (node instanceof HTMLDetailsElement) node.open = true;
    }
    if (focus) {
      const heading = target.matches('section[aria-labelledby]') && document.getElementById(target.getAttribute('aria-labelledby'));
      const control = heading || (target.matches('details') ? target.querySelector('summary') : target);
      if (!control.matches('a, button, input, summary, [tabindex]')) control.tabIndex = -1;
      if (target !== document.body && control instanceof HTMLElement &&
          !control.matches('input, textarea, select, img, video, canvas, br, hr, iframe')) inkArrival(control);
      if (document.activeElement !== control) {
        control.dataset.jumpFocus = '';
        control.addEventListener('blur', () => delete control.dataset.jumpFocus, { once: true });
        control.focus({ preventScroll: true });
      }
    }
    if (target === document.body) window.scrollTo(0, 0);
    else target.scrollIntoView({ block: 'start' });
  }

  function fragmentId(hash) {
    try {
      const id = decodeURIComponent(hash.slice(1)).split('/')[0];
      return id === 'ask' ? 'lab' : id; // Legacy Ask links now lead to the Lab.
    } catch { return ''; }
  }

  function fragmentTarget(hash) {
    const id = fragmentId(hash);
    return id === 'publish' ? null : document.getElementById(id);
  }

  const fragmentRoutes = {
    '/': ['top', 'about', 'now', 'spotify', 'contact', 'scrapbook', 'postcard', 'koi-pond'],
    '/projects/': ['projects', 'pageserve', 'rlforge', 'works'],
    '/writing/': ['writing', 'writing-list', 'publish'],
    '/lab/': ['lab', 'kv-viz', 'backward-pass', 'spec', 'toy-temp', 'toy-lr', 'toy-attn', 'toy-tok'],
    '/work/': ['experience', 'rasen-ai', 'trentorch-programs', 'hirebuddy', 'devpath', 'iit-kharagpur',
      'highlights', 'community', 'open-source', 'merged-pull-requests', 'contrib'],
  };
  function destination(hash) {
    const id = fragmentId(hash);
    if (id.startsWith('wx-')) return '/projects/';
    return Object.keys(fragmentRoutes).find(path => fragmentRoutes[path].includes(id));
  }

  if (views.length) {
    setView(read('view') === 'quick' ? 'quick' : 'full');
    $('[data-view-switch]').hidden = false;
    views.forEach(button => button.addEventListener('click', () => {
      const view = button.dataset.view;
      if (view === 'quick' && fragmentTarget(location.hash)?.closest('[data-full-profile]')) {
        history.replaceState(history.state, '', `${location.pathname}${location.search}`);
      }
      setView(view);
      save('view', view);
    }));
  }

  const pagePath = location.pathname.replace(/index\.html$/, '').replace(/\/?$/, '/');
  const route = () => {
    const target = fragmentTarget(location.hash);
    if (target) {
      reveal(target, true);
      return;
    }
    const path = destination(location.hash);
    if (path && path !== pagePath) location.replace(`${path}${location.search}${location.hash}`);
  };
  window.PORTFOLIO = {
    reveal,
    navigate(href) {
      const { pathname, hash } = new URL(href, location.href);
      const path = href.startsWith('#') ? (fragmentTarget(hash) ? pagePath : destination(hash)) : pathname;
      if (path && path !== pagePath) location.assign(path + hash);
      else if (location.hash === hash) route();
      else if (path || fragmentTarget(hash)) location.hash = hash;
    },
  };
  if (location.hash) {
    const initialHash = location.hash;
    // Native fragment scrolling can clear focus during load. Retry only
    // while the page still owns focus, never after a reader starts typing.
    const settle = () => {
      if (location.hash === initialHash && document.activeElement === document.body) route();
    };
    requestAnimationFrame(settle);
    window.addEventListener('load', () => {
      if (fragmentTarget(initialHash)) requestAnimationFrame(settle);
    }, { once: true });
  }
  window.addEventListener('hashchange', route);
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[href^="#"]');
    if (link && link.hash === location.hash && fragmentTarget(link.hash)) {
      event.preventDefault();
      route();
    }
  });

  if ('IntersectionObserver' in window) {
    const sections = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.dataset.sectionEntered = '';
        sections.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -10% 0px' });
    $$('.portfolio-section, .contact').forEach(section => sections.observe(section));
  }

  const pointerLighting = matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let lightFrame = 0;
  document.addEventListener('pointermove', event => {
    if (!pointerLighting.matches || event.pointerType !== 'mouse') return;
    const surface = event.target.closest('.project-grid .project__summary, .demo-list .disclosure-summary, .community__feature');
    if (!surface) return;
    cancelAnimationFrame(lightFrame);
    lightFrame = requestAnimationFrame(() => {
      const { left, top } = surface.getBoundingClientRect();
      surface.style.setProperty('--spot-x', `${Math.round(event.clientX - left)}px`);
      surface.style.setProperty('--spot-y', `${Math.round(event.clientY - top)}px`);
    });
  });

  const clock = $('[data-jaipur-time]');
  if (clock) {
    const dayIcon = $('[data-clock-icon]');
    const mood = $('[data-now-mood]');
    const reply = $('[data-now-reply]');
    const moods = [
      [2, 'Up late, losing an argument with a stack trace', 'Replies tomorrow, after coffee'],
      [7, 'Asleep. Probably.', 'Replies after 10am IST'],
      [10, 'Awake, but coffee first', 'Replies in a few hours'],
      [17, 'In class, or pretending to be while building', 'Replies usually within a day'],
      [21, 'Building something', 'Good time to say hi'],
      [24, 'Maintaining eye contact with a single code block', 'Replies usually within a day'],
    ];
    const format = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    const tick = () => {
      const now = new Date();
      const text = format.format(now).replace(/\s/g, '').toLowerCase();
      if (clock.textContent !== text) {
        clock.textContent = text;
        clock.dateTime = now.toISOString();
        const hour = Number.parseInt(text, 10) % 12 + (text.endsWith('pm') ? 12 : 0);
        dayIcon.setAttribute('href', `/assets/images/marks/lucide.svg#${hour >= 6 && hour < 18 ? 'sun' : 'moon'}`);
        const [, activity, availability] = moods.find(([until]) => hour < until);
        if (mood && mood.textContent !== activity) {
          mood.textContent = activity;
          reply.textContent = availability;
        }
      }
    };
    tick();
    $('[data-profile-clock]').hidden = false;
    setInterval(tick, 15000);
  }

  const topControl = $('[data-top-control]');
  if (topControl) {
    const syncScroll = () => {
      const distance = root.scrollHeight - innerHeight;
      topControl.hidden = scrollY < 480;
      topControl.style.setProperty('--scroll-percent', `${distance > 0 ? Math.min(100, 100 * scrollY / distance) : 0}%`);
    };
    syncScroll();
    window.addEventListener('scroll', syncScroll, { passive: true });
    window.addEventListener('resize', syncScroll);
  }

  /* Start the existing walkthrough only on request. */
  $$('[data-demo-play]').forEach(button => {
    const video = document.getElementById(button.getAttribute('aria-controls'));
    video.controls = false;
    button.hidden = false;
    button.addEventListener('click', () => {
      video.controls = true;
      button.hidden = true;
      video.focus({ preventScroll: true });
      video.play().catch(() => { /* native controls remain available */ });
    });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { if (!entry.isIntersecting) video.pause(); }).observe(video);
    }
  });

  const copy = $('#copy-email');
  if (copy) {
    const copyIcon = $('[data-copy-icon]');
    const status = $('[data-copy-status]');
    let reset;
    copy.hidden = false;
    copy.addEventListener('click', async () => {
      clearTimeout(reset);
      copy.removeAttribute('data-copy-confirmed');
      try {
        await navigator.clipboard.writeText(copy.dataset.email);
        copyIcon.setAttribute('href', '/assets/images/marks/lucide.svg?v=2#circle-check');
        copy.dataset.tip = 'Copied';
        copy.setAttribute('data-copy-confirmed','');
        status.textContent = 'Email address copied.';
      } catch {
        copyIcon.setAttribute('href', '/assets/images/marks/lucide.svg?v=2#copy');
        copy.dataset.tip = 'Copy email';
        status.textContent = 'Could not copy the email address. Use the email button to open it.';
      }
      reset = setTimeout(() => {
        copyIcon.setAttribute('href', '/assets/images/marks/lucide.svg?v=2#copy');
        copy.dataset.tip = 'Copy email';
        copy.removeAttribute('data-copy-confirmed');
        status.textContent = '';
      }, 2400);
    });
  }
})();
