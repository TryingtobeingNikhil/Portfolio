import './buddy-scenes.js?v=5';
/* A few quiet notebook interactions. No account, analytics or remote writes. */
const storageKey = 'portfolio:reading-pocket:v1';
function validArticle(value) {
  if (!value || typeof value.title !== 'string' || typeof value.url !== 'string') return null;
  try {
    const url = new URL(value.url);
    if (url.protocol !== 'https:') return null;
    return { title: value.title.slice(0, 200), url: url.href };
  } catch { return null; }
}
function loadReading() {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || '{}');
    const saved = Array.isArray(data?.saved) ? data.saved.map(validArticle).filter(Boolean).slice(0, 100) : [];
    return { saved: [...new Map(saved.map(item => [item.url, item])).values()], last: validArticle(data?.last) };
  } catch { return { saved: [], last: null }; }
}

function mountBookmarks() {
  const pocket = document.querySelector('[data-reading-pocket]');
  const host = document.querySelector('[data-articles]');
  if (!pocket || !host) return;
  const latest = document.querySelector('[data-latest]');
  const saved = pocket.querySelector('[data-saved-articles]');
  const empty = pocket.querySelector('[data-bookmarks-empty]');
  const resume = pocket.querySelector('[data-reading-resume]');
  const resumeLink = pocket.querySelector('[data-resume-link]');
  const next = pocket.querySelector('[data-reading-next]');
  const nextLink = next.querySelector('a');
  const count = pocket.querySelector('[data-bookmark-count]');
  const state = loadReading();
  const buttons = () => [...document.querySelectorAll('[data-article-bookmark]')];
  const isSaved = url => state.saved.some(item => item.url === url);
  function persist() {
    try { localStorage.setItem(storageKey, JSON.stringify(state)); }
    catch { pocket.querySelector('.reading-pocket__privacy').textContent = 'Browser storage is unavailable; these bookmarks last for this visit.'; }
  }
  function remember(link, article) {
    const save = () => {
      state.last = article();
      persist();
      // Let the browser follow the original anchor before updating its destination.
      setTimeout(paintReadingPath, 0);
    };
    link.addEventListener('click', save);
    link.addEventListener('auxclick', event => { if (event.button === 1) save(); });
  }
  let following = null;
  remember(nextLink, () => following);
  function paintReadingPath() {
    following = null;
    empty.hidden = state.saved.length > 0 || !!state.last;
    next.hidden = true;
    resume.hidden = !state.last;
    if (!state.last) return;
    resumeLink.href = state.last.url;
    resumeLink.textContent = 'Last opened: ' + state.last.title;
    // The filtered DOM may omit the last article. Consult the complete,
    // ordered catalogue, including published installments.
    for (const group of window.ARTICLES_MERGED || window.ARTICLES || []) {
      if (!group.numbered) continue;
      const index = group.items.findIndex(item => validArticle(item)?.url === state.last.url);
      if (index < 0) continue;
      following = validArticle(group.items[index + 1]);
      if (following) {
        nextLink.href = following.url;
        nextLink.textContent = 'Next in ' + group.series + ' · ' + following.title;
        next.hidden = false;
      }
      break;
    }
  }
  function paint() {
    for (const button of buttons()) {
      const on = isSaved(button.dataset.url);
      button.setAttribute('aria-pressed', String(on));
      button.setAttribute('aria-label', (on ? 'Remove bookmark: ' : 'Bookmark: ') + button.dataset.title);
      button.title = on ? 'Remove bookmark' : 'Save article';
    }
    count.textContent = state.saved.length ? `(${state.saved.length})` : '';
    paintReadingPath();
    saved.replaceChildren(...state.saved.map(item => {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = item.url;
      link.textContent = item.title;
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.setAttribute('aria-label', 'Remove bookmark: ' + item.title);
      remove.addEventListener('click', () => {
        state.saved = state.saved.filter(entry => entry.url !== item.url);
        persist(); paint();
        (saved.querySelector('button') || pocket.querySelector('summary')).focus();
      });
      remember(link, () => item);
      li.append(link, remove);
      return li;
    }));
  }
  function attach() {
    for (const link of document.querySelectorAll('.article-row, .latest__title')) {
      if (link.dataset.ribbonReady) continue;
      const item = validArticle({ url: link.href, title: link.querySelector('strong')?.textContent || link.textContent.replace(/↗/g, '').trim() });
      if (!item) continue;
      link.dataset.ribbonReady = 'true';
      const parent = link.closest('.article-list > li') || link.closest('.latest__copy');
      if (!parent) continue;
      parent.classList.add('article-with-ribbon');
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'article-bookmark';
      button.dataset.articleBookmark = ''; button.dataset.url = item.url; button.dataset.title = item.title;
      const ribbon = document.createElement('span'); ribbon.className = 'ribbon-mark'; ribbon.setAttribute('aria-hidden', 'true'); button.append(ribbon);
      button.addEventListener('click', () => {
        if (isSaved(item.url)) state.saved = state.saved.filter(entry => entry.url !== item.url);
        else state.saved = [item, ...state.saved].slice(0, 100);
        persist(); paint();
      });
      remember(link, () => item);
      parent.append(button);
    }
    paint();
  }
  // Reattach after both live publishing and reading-series filters replace rows.
  const observer = new MutationObserver(attach);
  observer.observe(host, { childList: true });
  if (latest) observer.observe(latest, { childList: true });
  pocket.hidden = false;
  attach();
  if (state.saved.length || state.last) pocket.open = true;
}

const loadImage = src => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = reject;
  image.src = src;
});

function wrapLines(context, text, width) {
  const lines = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && context.measureText(line + ' ' + word).width > width) { lines.push(line); line = ''; }
      if (context.measureText(word).width > width) {
        for (const char of word) {
          if (context.measureText(line + char).width > width) { lines.push(line); line = ''; }
          line += char;
        }
      } else line += (line ? ' ' : '') + word;
    }
    lines.push(line);
  }
  return lines;
}
async function postcardBlob(message) {
  const [paper, art, buddy] = await Promise.all([
    loadImage('/assets/images/paper/white-stock.webp'),
    loadImage('/assets/images/paper/pond-ink.webp'),
    loadImage('/assets/images/paper/buddy-pixel-base.png?v=5'),
  ]);
  await document.fonts?.ready;
  const canvas = document.createElement('canvas');
  canvas.width = 1200; canvas.height = 800;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#eee8db'; ctx.fillRect(0, 0, 1200, 800);
  ctx.drawImage(paper, 0, 0, 1200, 800);
  ctx.fillStyle = '#f6efe04d'; ctx.fillRect(0, 0, 1200, 800);
  ctx.fillStyle = '#4a3f35'; ctx.font = 'italic 30px "Folio Text", Georgia, serif';
  ctx.fillText('A little note for Nikhil', 65, 80);
  ctx.strokeStyle = '#a49885'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]); ctx.strokeRect(1060, 39, 96, 96); ctx.setLineDash([]);
  ctx.drawImage(buddy, 1076, 55, 64, 64);
  let size = 34, lines = [];
  // Fit even long unbroken strings without clipping.
  do { ctx.font = `italic ${size}px "Folio Text", Georgia, serif`; lines = wrapLines(ctx, message, 1050); if (lines.length * size * 1.45 <= 425) break; size -= 2; } while (size >= 16);
  // Preserve a safe bound for pathological whitespace/newline-heavy input.
  if (lines.length * size * 1.45 > 425) throw new Error('Use fewer line breaks to fit the postcard.');
  lines.forEach((line, index) => ctx.fillText(line, 65, 160 + index * size * 1.45));
  ctx.save(); ctx.globalAlpha = .58; ctx.drawImage(art, 230, 580, 930, 190); ctx.restore();
  ctx.fillStyle = '#6b5c4c'; ctx.font = '20px "Folio Text", Georgia, serif';
  ctx.fillText('tryingtobenikhil.space', 65, 755);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Cannot save postcard')), 'image/png'));
}

function mountPostcard() {
  const form = document.querySelector('[data-postcard]');
  if (!form) return;
  const status = form.querySelector('[data-postcard-status]');
  const field = form.elements.message;
  const download = form.querySelector('[data-postcard-download]');
  download.disabled = false;
  form.querySelector('[type="submit"]').disabled = false;
  function message() {
    if (!field.value.trim()) { field.setCustomValidity('Write a few lines first.'); field.reportValidity(); return ''; }
    return field.value.trim();
  }
  let stampTimer;
  function stampPrepared() {
    clearTimeout(stampTimer);
    form.removeAttribute('data-stamp-prepared');
    // Replay the restrained stamp effect on a separate render frame.
    requestAnimationFrame(() => {
      form.setAttribute('data-stamp-prepared','');
      stampTimer = setTimeout(() => form.removeAttribute('data-stamp-prepared'),1200);
    });
  }
  field.addEventListener('input', () => field.setCustomValidity(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    const body = message();
    if (!body) return;
    const recipient = document.querySelector('.contact-icon--mail')?.getAttribute('href');
    if (!recipient?.startsWith('mailto:')) return;
    status.textContent = 'Your email app will open. Review the message before sending.';
    stampPrepared();
    location.href = recipient + '?subject=' + encodeURIComponent('A postcard from your portfolio') + '&body=' + encodeURIComponent(body);
  });
  download.addEventListener('click', async () => {
    const body = message(); if (!body) return;
    download.disabled = true;
    try {
      const blob = await postcardBlob(body);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = 'a-little-postcard.png';
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 15000);
      status.textContent = 'Postcard prepared for download. Your message stays on this device.';
      stampPrepared();
    } catch { status.textContent = 'Could not fit or save the postcard. Try a shorter message.'; }
    finally { download.disabled = false; }
  });
  document.querySelectorAll('[data-open-postcard]').forEach(link => link.addEventListener('click', () => {
    document.querySelector('#postcard').open = true;
  }));
}
mountBookmarks();
mountPostcard();

// Only mirror genuine listening data; never invent personal favourites.
const scrapTrack = document.querySelector('[data-scrap-track]');
const track = document.querySelector('[data-spin-title]');
if (scrapTrack && track) {
  const sync = () => {
    const title = track.textContent.trim();
    scrapTrack.textContent = title && title !== 'Listening activity' ? title : 'The listening corner.';
  };
  new MutationObserver(sync).observe(track, { childList: true, subtree: true, characterData: true });
  sync();
}

// Pause each character individually when it cannot be seen. Native hover
// winks still work, while reduced motion prevents automatic loops in CSS.
const buddies = [...document.querySelectorAll('[data-buddy]')];
const seenBuddies = new Set();
const buddyMotion = matchMedia('(prefers-reduced-motion: reduce)');
function syncBuddies() {
  for (const buddy of buddies) {
    buddy.toggleAttribute('data-buddy-active', seenBuddies.has(buddy) && !document.hidden && !buddyMotion.matches && (!buddy.closest('[data-buddy-scene]') || buddy.closest('[data-buddy-scene]').hasAttribute('data-buddy-chosen')));
  }
}
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) seenBuddies.add(target); else seenBuddies.delete(target);
    }
    syncBuddies();
  }, { threshold: .05 });
  buddies.forEach(buddy => observer.observe(buddy));
} else {
  buddies.forEach(buddy => seenBuddies.add(buddy));
}
buddyMotion.addEventListener('change', syncBuddies);
document.addEventListener('visibilitychange', syncBuddies);
document.addEventListener('portfolio:buddy-selection', syncBuddies);
syncBuddies();
