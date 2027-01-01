/* The browser and static fallback share the same article ordering and markup. */
const escape = text => String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const slug = name => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const dateMarkup = date => {
  const time = Date.parse(date);
  if (!Number.isFinite(time)) return '';
  const year = new Date(time).getUTCFullYear().toString().slice(-2);
  const full = dateLabel.format(time);
  return `<time datetime="${escape(date)}" title="${escape(full)}" aria-label="${escape(full)}">${monthLabel.format(time)} '${year}</time>`;
};
// Small original marginal engravings keyed to permanent article URLs.
const engravings = new Map([
  ['https://x.com/GonnabeNikhil/status/2104464986248503616', ['echo', 400, 205]],
  ['https://x.com/i/article/2083183456272756736', ['pages', 320, 213]],
  ['https://x.com/i/article/2090741526725009408', ['reset', 320, 213]],
  ['https://x.com/i/article/2095804674058440704', ['reinforce', 320, 291]],
]);
function illustration(article, className) {
  const art = engravings.get(article.url);
  if (!art) return '';
  return `<img class="${className}" src="/assets/images/paper/writing-${art[0]}.webp" width="${art[1]}" height="${art[2]}" alt="" loading="lazy" decoding="async">`;
}
const dateKey = article => `${article.date || ''}|${article.added || ''}`;

export function flattenArticles(series) {
  return series.flatMap(({ series, items }) => items.map(article => ({ ...article, series })))
    .sort((a, b) => dateKey(b).localeCompare(dateKey(a)));
}

export function renderLatest(article) {
  if (!article) return '';
  const art = illustration(article, 'latest__illustration');
  return `<div class="latest__meta"><span class="latest__series">${escape(article.series)}</span>${dateMarkup(article.date)}</div>
<div class="latest__story"${art ? ' data-illustrated' : ''}><div class="latest__copy">
<a class="latest__title" href="${escape(article.url)}">${escape(article.title)}<span class="latest__arrow" aria-hidden="true">↗</span></a>${article.note ? `\n<p class="latest__note">${escape(article.note)}</p>` : ''}
</div>${art}</div>`;
}

export function renderFeaturedWriting(article) {
  if (!article) return '<strong>Build notes</strong><span>Explore the writing archive.</span>';
  const note = typeof article.note === 'string' ? article.note.trim() : '';
  const description = note || `Latest in ${article.series}.`;
  return `<strong>${escape(article.title)}</strong><span>${escape(description)}</span>`;
}

export function renderArchive(articles) {
  if (!articles.length) return '<p class="section-intro">No other articles in this series.</p>';
  return `<ul class="article-list">
${articles.map(article => `  <li><a class="article-row" href="${escape(article.url)}"><span><strong>${escape(article.title)}</strong><span class="row__meta">${escape(article.series)}</span></span>${dateMarkup(article.date)}</a></li>`).join('\n')}
</ul>`;
}

// A series is a reading path, not a reverse-chronological feed.
export function renderReadingPaths(groups) {
  if (!groups.some(group => group.items.length)) return '<p class="section-intro">No articles yet.</p>';
  return groups.filter(group => group.items.length).map(group => {
    const items = group.numbered ? group.items : [...group.items].sort((a, b) => dateKey(b).localeCompare(dateKey(a)));
    const list = group.numbered ? 'ol' : 'ul';
    const count = `${items.length} ${group.numbered ? (items.length === 1 ? 'part' : 'parts') : (items.length === 1 ? 'essay' : 'essays')}`;
    return `<section class="reading-series" id="series-${slug(group.series)}" aria-labelledby="series-title-${slug(group.series)}">
  <h3 id="series-title-${slug(group.series)}">${escape(group.series)}</h3>
  <p class="reading-series__count">${count}${group.numbered ? ' · in reading order' : ''}</p>
  <${list} class="article-list">
${items.map(article => `    <li><a class="article-row"${engravings.has(article.url) ? ' data-illustrated' : ''} href="${escape(article.url)}"><span><strong>${escape(article.title)}</strong>${article.note ? `<span class="article-note">${escape(article.note)}</span>` : ''}</span>${illustration(article, 'article-engraving')}${dateMarkup(article.date)}</a></li>`).join('\n')}
  </${list}>
</section>`;
  }).join('\n');
}

function mergeArticles(local, published) {
  const series = local.map(group => ({ ...group, items: [...group.items] }));
  const seen = new Set(series.flatMap(group => group.items.map(article => article.url)));
  for (const article of published) {
    if (typeof article?.title !== 'string' || typeof article.series !== 'string' ||
        typeof article.url !== 'string' || !article.url.startsWith('https://') || seen.has(article.url)) continue;
    seen.add(article.url);
    let group = series.find(group => group.series.toLowerCase() === article.series.toLowerCase());
    if (!group) {
      group = { series: article.series, numbered: !article.tag, items: [] };
      series.push(group);
    }
    group.items.push(article);
  }
  return series;
}

const seriesOptions = groups => [['all', 'All series'], ...groups.map(group => [slug(group.series), group.series])];

export function renderSeriesOptions(groups) {
  return seriesOptions(groups).map(([key, name]) =>
    `<button type="button" data-series="${key}" aria-pressed="${key === 'all'}">${escape(name)}</button>`
  ).join('\n');
}

function mountWriting(host) {
  const filters = document.querySelector('[data-lib-chips]');
  const latest = document.querySelector('[data-latest]');
  const featured = document.querySelector('[data-featured-writing]');
  const count = document.querySelector('[data-writing-count]');
  const companions = document.querySelector('[data-series-companions]');
  const base = window.ARTICLES;
  const readFilter = () => location.hash.match(/^#writing\/([a-z0-9-]+)$/)?.[1] || 'all';
  let selected = readFilter();
  let published = [];
  let groups = mergeArticles(base, published);
  let revision = 0;

  function draw() {
    const all = flattenArticles(groups);
    if (featured) {
      featured.innerHTML = renderFeaturedWriting(all[0]);
      featured.closest('a').href = all.length ? `/writing/#writing/${slug(all[0].series)}` : '/writing/';
    }
    if (!host) return;
    const options = seriesOptions(groups);
    const active = options.some(([key]) => key === selected) ? selected : 'all';
    if (!filters.children.length || filters.children.length !== options.length ||
        options.some(([key], i) => filters.children[i].dataset.series !== key)) {
      const focused = filters.contains(document.activeElement) ? document.activeElement.dataset.series : null;
      filters.innerHTML = renderSeriesOptions(groups);
      if (focused) ([...filters.children].find(button => button.dataset.series === focused) || filters.firstElementChild).focus();
    }
    for (const button of filters.children) button.setAttribute('aria-pressed', String(button.dataset.series === active));
    filters.hidden = false;
    count.textContent = `/ ${all.length}`;
    const archive = active === 'all' ? all : all.filter(article => slug(article.series) === active);
    latest.innerHTML = renderLatest(archive[0]);
    latest.hidden = !archive.length || active !== 'all';
    host.innerHTML = renderReadingPaths(active === 'all' ? groups : groups.filter(group => slug(group.series) === active));
    for (const link of companions.children) link.hidden = link.dataset.series !== active;
    companions.hidden = !companions.querySelector('a:not([hidden])');
  }

  filters?.addEventListener('click', event => {
    const button = event.target.closest('[data-series]');
    if (!button) return;
    selected = button.dataset.series;
    const hash = selected === 'all' ? '#writing' : `#writing/${selected}`;
    if (location.hash !== hash) history.pushState(history.state, '', hash);
    draw();
  });
  window.addEventListener('hashchange', () => {
    if (!host) return;
    selected = readFilter();
    draw();
  });

  const set = items => {
    revision++;
    published = Array.isArray(items) ? items : [];
    groups = mergeArticles(base, published);
    window.ARTICLES_MERGED = groups;
    draw();
    document.dispatchEvent(new CustomEvent('writing:render'));
  };
  window.WRITING = {
    set,
    extra: () => published,
    series: () => groups.map(group => ({ name: group.series, numbered: !!group.numbered })),
    slug,
  };
  window.ARTICLES_MERGED = groups;
  draw();

  const initialRevision = revision;
  fetch('/api/articles', { cache: 'no-store' })
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (revision === initialRevision && Array.isArray(data?.items) && data.items.length) set(data.items);
    })
    .catch(() => { /* the local articles are already visible */ });
}

if (typeof document !== 'undefined') {
  const host = document.querySelector('[data-articles]');
  if (Array.isArray(window.ARTICLES)) mountWriting(host);
}
