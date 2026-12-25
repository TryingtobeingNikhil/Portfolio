import './writing.js?v=4';
import './pull-requests.js?v=4';

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const esc = text => String(text).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

function mountDockHint(dock) {
  const label = $('[data-search-hint]', dock);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  if (!label || motion.matches || document.hidden) return () => {};

  const restingText = label.textContent;
  const prompts = ['Find PageServe', 'Explore the lab'];
  const listeners = new AbortController();
  const listenerOptions = { signal: listeners.signal };
  let timer, promptIndex = 0, length = 0;

  function stop() {
    clearTimeout(timer);
    listeners.abort();
    delete label.dataset.typing;
    label.textContent = restingText;
  }

  function typeNext() {
    const prompt = prompts[promptIndex];
    if (!prompt) {
      stop();
      return;
    }
    label.dataset.typing = '';
    label.textContent = prompt.slice(0, ++length);
    if (length < prompt.length) {
      timer = setTimeout(typeNext, 42);
    } else {
      timer = setTimeout(() => {
        promptIndex++;
        length = 0;
        typeNext();
      }, 1000);
    }
  }

  dock.addEventListener('pointerenter', stop, listenerOptions);
  dock.addEventListener('focusin', stop, listenerOptions);
  document.addEventListener('visibilitychange', stop, listenerOptions);
  motion.addEventListener('change', stop, listenerOptions);
  timer = setTimeout(typeNext, 740);
  return stop;
}

function mountSearch(dialog) {
  const input = $('[data-cmdk-input]', dialog);
  const list = $('[data-cmdk-list]', dialog);
  const empty = $('[data-cmdk-empty]', dialog);
  const triggers = $$('[data-cmdk]');
  const dock = $('[data-search-dock]');
  const stopDockHint = mountDockHint(dock);
  const text = (scope, selector) => $(selector, scope)?.textContent.trim() || '';
  const go = hash => () => window.PORTFOLIO.navigate(hash);
  const openLink = href => () => window.open(href, '_blank', 'noopener');
  let items = [], shown = [], selected = -1, returnFocus, priorOverflow;

  function collect() {
    items = [];
    const add = (group, label, hint, run, keywords = '') => {
      items.push({ group, label, hint, run, haystack: `${label} ${hint} ${keywords}`.toLowerCase() });
    };

    $$('.feature').forEach(project => {
      add('Projects', text(project, '.feature__name'), text(project, '.feature__kicker'), go(`#${project.id}`));
    });
    $$('.wx .row').forEach(project => {
      add('Projects', text(project, '.wx__name'), text(project, '.row__meta'), go(`#${project.id}`), project.closest('.wx').dataset.cat);
    });
    [
      ['about', 'About', 'profile'], ['projects', 'Projects', 'work'], ['works', 'More projects', 'work'],
      ['experience', 'Experience', 'jobs'], ['writing', 'Writing', 'articles'], ['contrib', 'GitHub activity', 'contributions calendar'],
      ['highlights', 'Highlights', 'results metrics'],
      ['community', 'Community', 'gmi cloud ambassador hackathons codeforces'],
      ['now', 'Right now', 'might be doing spotify music listening'],
      ['open-source', 'Open source', 'github trentorch maintainer latest push repositories skills tools stack'],
      ['lab', 'Lab', 'demos experiments'], ['contact', 'Contact', 'email socials'],
    ].forEach(([id, label, keywords]) => add('Sections', label, 'Go to section', go(`#${id}`), keywords));
    $$('[data-lab-demo]').forEach(demo => add('Lab', text(demo, 'summary strong'), 'Open demo', go(`#${demo.id}`)));
    (window.ARTICLES_MERGED || []).forEach(({ series, items }) => {
      add('Writing', `${series} series`, `${items.length} articles`, go(`#writing/${window.WRITING.slug(series)}`));
      items.forEach(article => add('Writing', article.title, series, openLink(article.url), 'article'));
    });
    $$('.social').forEach(link => add('Links', link.getAttribute('aria-label') || link.textContent.trim(), 'External', openLink(link.href)));
    if (window.PUBLISH?.isAdmin()) add('Actions', 'Add article', 'Publish', () => window.PUBLISH.open());
  }

  function select(index, scroll = true) {
    list.children[selected]?.setAttribute('aria-selected', 'false');
    selected = index;
    const option = list.children[selected];
    if (option) {
      option.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', option.id);
      if (scroll) option.scrollIntoView({ block: 'nearest' });
    } else {
      input.removeAttribute('aria-activedescendant');
    }
  }

  function render() {
    const terms = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    shown = items.filter(item => terms.every(term => item.haystack.includes(term)));
    input.setAttribute('aria-expanded', String(!!shown.length));
    list.hidden = !shown.length;
    empty.hidden = !!shown.length;
    empty.textContent = shown.length ? '' : `No matches for “${input.value}”.`;
    list.innerHTML = shown.map(({ group, label, hint }, index) =>
      `<li class="cmdk__item" role="option" aria-selected="false" id="cmdk-option-${index}" data-index="${index}" aria-label="${esc(label)}, ${esc(hint)}, ${esc(group)}"><span>${esc(label)}</span><small>${esc(hint)}</small></li>`
    ).join('');
    list.scrollTop = 0;
    select(shown.length ? 0 : -1, false);
  }

  function show(trigger = document.activeElement) {
    if (dialog.open || $('dialog[open]')) return;
    stopDockHint();
    returnFocus = trigger;
    priorOverflow = document.body.style.overflow;
    collect();
    input.value = '';
    render();
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    input.focus({ preventScroll: true });
  }

  function close() {
    dialog.close();
    document.body.style.overflow = priorOverflow;
    returnFocus?.focus({ preventScroll: true });
  }

  function choose(index) {
    const item = shown[index];
    if (!item) return;
    close();
    item.run();
  }

  input.addEventListener('input', render);
  input.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      choose(selected);
    } else if (shown.length && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      select((selected + direction + shown.length) % shown.length);
    }
  });
  list.addEventListener('pointermove', event => {
    const option = event.target.closest('[data-index]');
    if (event.pointerType === 'mouse' && option && Number(option.dataset.index) !== selected) {
      select(Number(option.dataset.index), false);
    }
  });
  list.addEventListener('click', event => {
    const option = event.target.closest('[data-index]');
    if (option) choose(Number(option.dataset.index));
  });
  dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
  window.addEventListener('hashchange', () => { if (dialog.open) close(); });
  dialog.addEventListener('click', event => {
    if (event.target === dialog || event.target.closest('[data-cmdk-close]')) close();
  });
  triggers.forEach(button => {
    button.hidden = false;
    button.addEventListener('click', () => show(button));
  });
  dock.hidden = false;
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || $('dialog[open]:not(#cmdk)')) return;
    const editing = event.target.closest?.('input, textarea, select, [role="textbox"]') || event.target.isContentEditable;
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (dialog.open) close(); else show();
    } else if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !dialog.open && !editing) {
      event.preventDefault();
      show();
    }
  });
}

const dialog = $('#cmdk');
if (dialog && typeof dialog.showModal === 'function') mountSearch(dialog);

/* Optional Spotify metadata and visits. */
const spotify = $('#spotify');
if (spotify) {
  const heading = $('[data-spin-heading]', spotify);
  const meter = $('[data-spin-meter]', spotify);
  const art = $('[data-spin-art]', spotify);
  art.addEventListener('load', () => { art.hidden = false; });
  art.addEventListener('error', () => { art.hidden = true; });
  let timer, loading = false;
  async function loadSpotify() {
    if (loading || document.hidden) return;
    clearTimeout(timer);
    loading = true;
    let refresh = 120000;
    try {
      const response = await fetch('/api/now-playing', { cache: 'no-store' });
      if (!response.ok) return;
      const track = await response.json();
      if (!track?.title) return;
      heading.textContent = track.playing ? 'Now playing' : 'Last played';
      heading.hidden = false;
      meter.hidden = !track.playing;
      $('[data-spin-title]', spotify).textContent = track.title;
      const artist = $('[data-spin-artist]', spotify);
      artist.textContent = track.artist || '';
      artist.hidden = !track.artist;
      spotify.href = typeof track.url === 'string' && track.url.startsWith('https://open.spotify.com/') ? track.url : 'https://open.spotify.com/';
      const artwork = typeof track.art === 'string' && track.art.startsWith('https://i.scdn.co/') ? track.art : null;
      if (artwork !== art.getAttribute('src')) {
        art.hidden = true;
        if (artwork) art.src = artwork;
        else art.removeAttribute('src');
      }
      if (track.playing) refresh = 30000;
    } catch { /* keep the latest successful metadata */ }
    finally {
      loading = false;
      timer = setTimeout(loadSpotify, refresh);
    }
  }
  loadSpotify();
  document.addEventListener('visibilitychange', loadSpotify);
}

async function loadRepositoryStats() {
  const owner = 'TryingtobeingNikhil';
  const cacheKey = 'portfolio:github-repositories:v2';
  const lastPush = $('[data-last-push]');
  const number = new Intl.NumberFormat('en-US');
  const relative = new Intl.RelativeTimeFormat('en', { style: 'short' });
  const expiration = 15 * 60 * 1000;

  const repositoryUrl = name => `https://github.com/${owner}/${encodeURIComponent(name)}`;
  function render(repositories) {
    $$('[data-repo-stars]').forEach(label => {
      const repo = repositories.find(({ name }) => name.toLowerCase() === label.dataset.repoStars.toLowerCase());
      if (!Number.isSafeInteger(repo?.stargazers_count) || repo.stargazers_count < 1) return;
      label.textContent = number.format(repo.stargazers_count);
      label.setAttribute('aria-label', `${label.textContent} GitHub stars`);
      label.hidden = false;
    });

    const pushed = repositories.filter(repo => !repo.fork && Number.isFinite(Date.parse(repo.pushed_at)))
      .sort((a, b) => Date.parse(b.pushed_at) - Date.parse(a.pushed_at));
    if (!pushed.length) return;

    const [latest] = pushed;
    const timestamp = Date.parse(latest.pushed_at);
    const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
    const time = $('time', lastPush);
    time.dateTime = latest.pushed_at;
    time.textContent = minutes >= 1440 ? relative.format(-Math.floor(minutes / 1440), 'day')
      : minutes >= 60 ? relative.format(-Math.floor(minutes / 60), 'hour') : relative.format(-minutes, 'minute');
    lastPush.href = repositoryUrl(latest.name);
    lastPush.title = latest.name;
    lastPush.hidden = false;

  }

  try {
    const hit = JSON.parse(sessionStorage.getItem(cacheKey) || 'null');
    if (hit && Date.now() - hit.savedAt < expiration && Array.isArray(hit.repositories)) {
      render(hit.repositories);
      return;
    }
  } catch { /* use the public feed when storage is unavailable */ }

  try {
    const response = await fetch(`https://api.github.com/users/${owner}/repos?sort=pushed&per_page=100`);
    if (!response.ok) return;
    const body = await response.json();
    if (!Array.isArray(body)) return;
    const repositories = body.filter(repo => typeof repo?.name === 'string' && /^[a-z0-9._-]+$/i.test(repo.name))
      .map(({ name, pushed_at, stargazers_count, fork }) => ({ name, pushed_at, stargazers_count, fork }));
    render(repositories);
    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ savedAt: Date.now(), repositories }));
    } catch { /* rendering also works without storage */ }
  } catch { /* static repository links are already available */ }
}
if ($('[data-last-push]')) loadRepositoryStats();

const visits = $('[data-visits]');
if (visits) {
  const key = 'visit:last';
  let count = false;
  try {
    count = !navigator.webdriver && Date.now() - Number(localStorage.getItem(key)) > 12 * 3600000;
    if (count) localStorage.setItem(key, Date.now());
  } catch { /* use a read-only request when storage is unavailable */ }
  fetch('/api/visits', { method: count ? 'POST' : 'GET', cache: 'no-store' })
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (!(data?.visits > 0)) return;
      $('[data-visits-n]', visits).textContent = data.visits.toLocaleString('en-US');
      $('[data-visits-word]', visits).textContent = data.visits === 1 ? 'visitor' : 'visitors';
      visits.hidden = false;
    })
    .catch(() => { /* visits are optional */ });
}
