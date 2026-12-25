/* The browser and static fallback share the same article ordering and markup. */
const escape = text => String(text ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const slug = name => name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const dateLabel = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
const dateMarkup = date => {
  const time = Date.parse(date);
  if (!Number.isFinite(time)) return '';
  const year = new Date(time).getUTCFullYear().toString().slice(-2);
  const full = dateLabel.format(time);
  return `<time datetime="${escape(date)}" title="${escape(full)}" aria-label="${escape(full)}">${monthLabel.format(time)} '${year}</time>`;
};
const dateKey = article => `${article.date || ''}|${article.added || ''}`;

export function flattenArticles(series) {
  return series.flatMap(({ series, items }) => items.map(article => ({ ...article, series })))
    .sort((a, b) => dateKey(b).localeCompare(dateKey(a)));
}

export function renderLatest(article) {
  if (!article) return '';
  return `<div class="latest__meta"><span class="latest__series">${escape(article.series)}</span>${dateMarkup(article.date)}</div>
<a class="latest__title" href="${escape(article.url)}">${escape(article.title)}<span class="latest__arrow" aria-hidden="true">↗</span></a>${article.note ? `\n<p class="latest__note">${escape(article.note)}</p>` : ''}`;
}

export function renderFeaturedWriting(article) {
  if (!article) return '<strong>Build notes</strong><span>Explore the writing archive.</span>';
  const description = `Latest in ${article.series}.`;
  return `<strong>${escape(article.title)}</strong><span>${escape(description)}</span>`;
}

export function renderArchive(articles) {
  if (!articles.length) return '<p class="section-intro">No other articles in this series.</p>';
  return `<ul class="article-list">
${articles.map(article => `  <li><a class="article-row" href="${escape(article.url)}"><span><strong>${escape(article.title)}</strong><span class="row__meta">${escape(article.series)}</span></span>${dateMarkup(article.date)}</a></li>`).join('\n')}
</ul>`;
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

function mountWriting(host) {
  const filters = document.querySelector('[data-lib-chips]');
  const latest = document.querySelector('[data-latest]');
  const featured = document.querySelector('[data-featured-writing]');
  const count = document.querySelector('[data-writing-count]');
  const expand = document.querySelector('[data-writing-expand]');
  const base = window.ARTICLES;
  const readFilter = () => location.hash.match(/^#writing\/([a-z0-9-]+)$/)?.[1] || 'all';
  let selected = readFilter();
  let expanded = selected !== 'all';
  let published = [];
  let groups = mergeArticles(base, published);
  let revision = 0;

  function draw() {
    const all = flattenArticles(groups);
    const options = [['all', 'All series'], ...groups.map(group => [slug(group.series), group.series])];
    const active = options.some(([key]) => key === selected) ? selected : 'all';
    if (!filters.children.length || filters.children.length !== options.length ||
        options.some(([key], i) => filters.children[i].dataset.series !== key)) {
      const focused = filters.contains(document.activeElement) ? document.activeElement.dataset.series : null;
      filters.replaceChildren(...options.map(([key, name]) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.series = key;
        button.textContent = name;
        return button;
      }));
      if (focused) ([...filters.children].find(button => button.dataset.series === focused) || filters.firstElementChild).focus();
    }
    for (const button of filters.children) button.setAttribute('aria-pressed', String(button.dataset.series === active));
    filters.hidden = !expanded;
    host.toggleAttribute('data-writing-preview', !expanded);
    count.textContent = `/ ${all.length}`;
    expand.hidden = !all.length;
    expand.setAttribute('aria-expanded', String(expanded));
    expand.textContent = expanded ? 'Show less ↑' : 'All writing →';
    latest.innerHTML = renderLatest(all[0]);
    latest.hidden = !all.length;
    if (featured) featured.innerHTML = renderFeaturedWriting(all[0]);
    const archive = active === 'all' ? all : all.filter(article => slug(article.series) === active);
    host.innerHTML = renderArchive(archive.filter(article => article !== all[0]));
  }

  filters.addEventListener('click', event => {
    const button = event.target.closest('[data-series]');
    if (!button) return;
    selected = button.dataset.series;
    history.replaceState(history.state, '', selected === 'all' ? '#writing' : `#writing/${selected}`);
    draw();
  });
  window.addEventListener('hashchange', () => {
    if (!/^#writing(?:\/|$)/.test(location.hash)) return;
    selected = readFilter();
    expanded = selected !== 'all';
    draw();
  });
  expand.addEventListener('click', () => {
    expanded = !expanded;
    if (!expanded && selected !== 'all') {
      selected = 'all';
      history.replaceState(history.state, '', '#writing');
    }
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
  if (host && Array.isArray(window.ARTICLES)) mountWriting(host);
}
