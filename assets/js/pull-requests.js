const owner = 'TryingtobeingNikhil';
const previewSize = 5;
const repoPattern = /^[a-z0-9_.-]+\/[a-z0-9_.-]+$/i;
const number = new Intl.NumberFormat('en-US');
const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const projectMarks = new Map([
  ['vllm_inference_engine', '/assets/images/marks/pageserve.svg'],
  ['rlforge', '/assets/images/marks/rlforge.svg'],
  ['hivemind', '/assets/images/marks/hivemind.svg'],
  ['codelens', '/assets/images/marks/codelens.svg'],
  ['vectorless-rags', '/assets/images/marks/vectorless.svg'],
  ['pegasus-lora-efficient-summarization', '/assets/images/marks/pegasus.svg'],
]);
const organizationMarks = new Map([
  ['trentorch', '/assets/images/marks/trentorch.png'],
  ['aprv10', '/assets/images/marks/aprv10.png'],
]);

const make = (tag, className, text) => {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
};

const repoUrl = repo => `https://github.com/${repo}`;
const pullUrl = pull => `${repoUrl(pull.repository)}/pull/${pull.number}`;
const hasDiff = pull => [pull.additions, pull.deletions].every(value => Number.isSafeInteger(value) && value >= 0);
const validPull = pull => pull && typeof pull.repository === 'string' && repoPattern.test(pull.repository) &&
  typeof pull.title === 'string' && pull.title.length > 0 && Number.isSafeInteger(pull.number) && pull.number > 0 &&
  Number.isFinite(Date.parse(pull.mergedAt));

function markSource(pull, knownAvatars) {
  const [account, project] = pull.repository.toLowerCase().split('/');
  if (account === owner.toLowerCase()) return projectMarks.get(project) || '/assets/images/logo.png?v=7';
  return organizationMarks.get(account) || knownAvatars.get(account);
}

function mark(pull, avatars) {
  const icon = make('span', 'brand-mark brand-mark--github');
  icon.setAttribute('aria-hidden', 'true');
  const src = markSource(pull, avatars);
  if (src) {
    const image = make('img');
    image.src = src;
    image.alt = '';
    image.width = image.height = 28;
    image.loading = 'lazy';
    image.referrerPolicy = 'no-referrer';
    image.addEventListener('error', () => image.replaceWith(icon), { once: true });
    return image;
  }
  return icon;
}

function changeSummary(pull) {
  const summary = make('span', 'pr-changes');
  summary.setAttribute('role', 'img');
  summary.setAttribute('aria-label', `${pull.additions} lines added, ${pull.deletions} lines deleted`);
  const added = make('span', 'pr-added', `+${number.format(pull.additions)}`);
  const deleted = make('span', 'pr-deleted', `−${number.format(pull.deletions)}`);
  const meter = make('span', 'pr-meter');
  const changes = pull.additions + pull.deletions;
  const ratio = Math.round(5 * pull.additions / (changes || 1));
  const addBlocks = pull.additions && pull.deletions ? Math.min(4, Math.max(1, ratio)) : ratio;
  for (let index = 0; index < 5; index++) {
    const className = changes ? index < addBlocks ? 'pr-meter__added' : 'pr-meter__deleted' : '';
    meter.append(make('i', className));
  }
  for (const element of [added, deleted, meter]) element.setAttribute('aria-hidden', 'true');
  summary.append(added, deleted, meter);
  return summary;
}

function renderRow(pull, avatars) {
  const row = make('li');
  const link = make('a', 'pr-row');
  link.href = pullUrl(pull);
  const tile = make('span', 'repo-mark');
  tile.append(mark(pull, avatars));
  const copy = make('span', 'pr-copy');
  const title = make('span', 'pr-title', pull.title);
  title.title = pull.title;
  const metadata = make('span', 'pr-meta');
  metadata.append(make('span', 'pr-repository', pull.repository));
  if (hasDiff(pull)) metadata.append(changeSummary(pull));
  const merged = make('time', 'pr-date', date.format(Date.parse(pull.mergedAt)));
  merged.dateTime = pull.mergedAt;
  copy.append(title, metadata);
  link.append(tile, copy, merged);
  row.append(link);
  return row;
}

async function readJson(url, options) {
  try {
    const response = await fetch(url, options);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

async function mountPullRequests(section) {
  const list = section.querySelector('[data-pr-list]');
  const count = section.querySelector('[data-pr-count]');
  const toggle = section.querySelector('[data-pr-toggle]');
  const repositories = section.querySelector('[data-pr-repositories]');
  const summary = section.querySelector('[data-pr-summary]');
  const byUrl = new Map();
  let expanded = false;
  let total = 0;

  function sorted() {
    return [...byUrl.values()].sort((a, b) => Date.parse(b.mergedAt) - Date.parse(a.mergedAt));
  }

  function render() {
    const pulls = sorted();
    if (!pulls.length) return;
    const active = document.activeElement;
    const activeList = list.contains(active) ? list : repositories.contains(active) ? repositories : null;
    const avatars = new Map();
    const sourceRepositories = new Map();
    for (const pull of pulls) {
      const account = pull.repository.split('/')[0].toLowerCase();
      if (typeof pull.avatar === 'string' && /^https:\/\/avatars\.githubusercontent\.com\//.test(pull.avatar)) avatars.set(account, pull.avatar);
      if (!sourceRepositories.has(pull.repository)) sourceRepositories.set(pull.repository, pull);
    }
    count.textContent = `/ ${number.format(total || pulls.length)} merged`;
    const seenMarks = new Set();
    const featured = [...sourceRepositories.values()].filter(pull => {
      const markKey = markSource(pull, avatars) || pull.repository.split('/')[0];
      if (seenMarks.has(markKey)) return false;
      seenMarks.add(markKey);
      return true;
    }).slice(0, 8);
    repositories.replaceChildren(...featured.map(pull => {
      const item = make('li');
      const link = make('a', 'repo-mark');
      link.href = repoUrl(pull.repository);
      link.setAttribute('aria-label', pull.repository);
      link.title = pull.repository;
      link.append(mark(pull, avatars));
      item.append(link);
      return item;
    }));
    const outside = [...sourceRepositories.keys()].filter(repo => !repo.toLowerCase().startsWith(`${owner.toLowerCase()}/`));
    const repositoryCount = sourceRepositories.size;
    const scope = `${repositoryCount} public ${repositoryCount === 1 ? 'repository' : 'repositories'}`;
    summary.textContent = outside.length ? `Contributions across ${scope}, including ${outside[0]}.` : `Contributions across ${scope}.`;
    list.replaceChildren(...(expanded ? pulls : pulls.slice(0, previewSize)).map(pull => renderRow(pull, avatars)));
    list.hidden = false;
    toggle.hidden = pulls.length <= previewSize;
    toggle.textContent = expanded ? 'Show fewer' : `Show all ${number.format(pulls.length)}`;
    toggle.setAttribute('aria-expanded', String(expanded));
    if (activeList) [...activeList.querySelectorAll('a')].find(link => link.href === active.href)?.focus({ preventScroll: true });
  }

  toggle.addEventListener('click', () => {
    expanded = !expanded;
    render();
    if (!expanded) toggle.scrollIntoView({ block: 'nearest' });
  });

  const saved = await readJson('/assets/data/pull-requests.json?v=1', { cache: 'no-cache' });
  if (Array.isArray(saved)) {
    for (const pull of saved.filter(validPull)) byUrl.set(pullUrl(pull), pull);
    render();
  }

  async function refresh() {
    const latest = sorted()[0]?.mergedAt;
    const since = latest ? ` merged:>=${latest.slice(0, 10)}` : '';
    const query = encodeURIComponent(`is:pr is:merged is:public author:${owner}${since}`);
    const data = await readJson(`https://api.github.com/search/issues?q=${query}&sort=updated&per_page=100`);
    if (!Array.isArray(data?.items)) return;
    for (const item of data.items) {
      if (typeof item?.repository_url !== 'string') continue;
      const pull = {
        repository: item.repository_url.replace(/^https:\/\/api\.github\.com\/repos\//, ''),
        number: item.number,
        title: item.title,
        mergedAt: item.pull_request?.merged_at,
      };
      if (validPull(pull) && !byUrl.has(pullUrl(pull))) byUrl.set(pullUrl(pull), pull);
    }
    total = latest ? byUrl.size : Math.max(byUrl.size, Number.isSafeInteger(data.total_count) ? data.total_count : 0);
    render();

    const pending = sorted().slice(0, previewSize).filter(pull => !hasDiff(pull));
    if (!pending.length) return;
    await Promise.all(pending.map(async pull => {
      const detail = await readJson(`https://api.github.com/repos/${pull.repository}/pulls/${pull.number}`);
      if (!detail || !hasDiff(detail)) return;
      pull.additions = detail.additions;
      pull.deletions = detail.deletions;
    }));
    render();
  }

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      refresh();
    }, { rootMargin: '240px' });
    observer.observe(section);
  } else {
    refresh();
  }
}

const section = document.querySelector('#open-source');
if (section) mountPullRequests(section);
