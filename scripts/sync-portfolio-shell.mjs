import { readFile, writeFile } from 'node:fs/promises';

const siteUrl = 'https://tryingtobenikhil.space';
const home = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const pages = {
  projects: ['Projects', 'PageServe, RLForge, and smaller projects in ML infrastructure and applied machine learning.'],
  'projects/pageserve': ['PageServe', 'PageServe inference engine: continuous batching, paged KV caching, benchmarks and walkthrough.'],
  'projects/rlforge': ['RLForge', 'RLForge C++20 reinforcement learning library: tests, GridWorld results and walkthrough.'],
  writing: ['Writing', 'Build notes and essays by Nikhil Mourya on inference, reinforcement learning, and ML systems.'],
  lab: ['Lab', 'Interactive ML demos for paged KV caching, backpropagation, speculative decoding, and more.'],
  work: ['Work', 'Nikhil Mourya’s ML infrastructure experience, open-source contributions, and community work.'],
};

// Each closing note carries a small clipping from the following chapter.
const onward = {
  work: ['projects', '/projects/', 'Next · Projects'],
  projects: ['writing', '/writing/', 'Next · Writing'],
  writing: ['lab', '/lab/', 'Next · Lab'],
  lab: ['pond', '/#koi-pond', 'Sit by the water'],
};

function nextChapter(page) {
  if (!onward[page]) return '';
  const [mark, href, label] = onward[page];
  const print = mark === 'projects' ? 'pressed-maple' : 'notebook-marginalia';
  const clipping = mark === 'pond' ? '' :
    `<span class="next-chapter__print"><img data-src="/assets/images/paper/${print}.webp" width="46" height="46" alt=""></span>`;
  return `<a class="next-chapter next-chapter--${mark}" href="${href}">${clipping}${label} <span aria-hidden="true">→</span></a>`;
}

function block(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Missing shell boundary ${start} or ${end}`);
  return source.slice(from, to).trimEnd();
}

function replaceShared(source, marker, html) {
  const start = `<!-- Shared page ${marker} -->`;
  const end = `<!-- End Shared page ${marker} -->`;
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw new Error(`Missing shared page ${marker} markers`);
  return `${source.slice(0, from)}${start}\n${html}\n${source.slice(to)}`;
}

const forArchive = html => html.replace(/<!-- Archive only: (.+?) -->/g, '$1');
const header = forArchive(block(home, '  <header class="site-header', '  <main'));
const head = block(home, '<!DOCTYPE html>', '<body');
const dock = forArchive(block(home, '  <a class="top-control"', '  <script src="/assets/js/main.js'));
const sharedScripts = home.split('\n').filter(line => /src="\/assets\/(?:js\/(?:main|chapters|extras|journal-details|notebook)|data\/articles)\.js\?/.test(line));
const check = process.argv.includes('--check');

await Promise.all(Object.entries(pages).map(async ([page, [label, description]]) => {
  const path = `/${page}/`;
  const navPath = `/${page.split('/')[0]}/`;
  const filename = new URL(`..${path}index.html`, import.meta.url);
  const before = await readFile(filename, 'utf8');
  const pageHead = head
    .replace(/^  <link .* data-home-only>\n/gm, '')
    .replace(/<title>.*?<\/title>/, `<title>${label} | Nikhil Mourya</title>`)
    .replace(/((?:name="description"|property="og:description") content=")[^"]+/g, `$1${description}`)
    .replace(/(property="og:title" content=")[^"]+/, `$1${label} | Nikhil Mourya`)
    .replaceAll(`"${siteUrl}/"`, `"${siteUrl}${path}"`)
    .replace(/  <script type="application\/ld\+json">[\s\S]*?<\/script>\n/, '');
  const start = [
    pageHead,
    `<body class="portfolio-archive archive--${page.replaceAll('/', '-')}" id="top">`,
    '  <a class="skip-link" href="#archive-main">Skip to content</a>',
    header.replaceAll(' aria-current="page"', '').replace(`href="${path}" aria-label`, `href="${path}" aria-current="page" aria-label`)
      .replace(`href="${navPath}">`, `href="${navPath}" aria-current="page">`)
      .replace('href="#contact"', 'href="/#contact"'),
  ].join('\n');
  const end = [
    '  <footer class="archive-footer column">',
    '    <a href="/">← Back to the overview</a><span class="journal-flourish" aria-hidden="true"><i></i><b></b></span><a class="support-note" href="https://buymeacoffee.com/nikhil14">Buy me a coffee <span aria-hidden="true">↗</span></a><a href="/#contact">Contact <span aria-hidden="true">↗</span></a>',
    '  </footer>',
    page === 'work'
      ? '  <p class="closing-note column"><span class="closing-note__words">Thanks for stopping by.<span class="sleep-buddy buddy-cameo" data-buddy data-buddy-scene="sleep" aria-hidden="true"><span class="sleep-buddy__nest"><span class="sleep-buddy__body"></span><span class="sleep-buddy__quilt"></span></span><span class="sleep-buddy__dream"><i>z</i><i>z</i></span></span></span>' + nextChapter(page) + '</p>'
      : '  <p class="closing-note column">Thanks for stopping by.' + nextChapter(page) + '</p>',
    dock,
    ...sharedScripts,
  ].join('\n');
  const after = replaceShared(replaceShared(before, 'start', start), 'end', end);
  if (before === after) return;
  if (check) {
    console.error(`Shared layout for ${path} is out of date. Run npm run sync:pages.`);
    process.exitCode = 1;
  } else {
    await writeFile(filename, after);
  }
}));
