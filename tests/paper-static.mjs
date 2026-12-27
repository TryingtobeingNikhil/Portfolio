import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { test } from 'node:test';
import { flattenArticles, renderReadingPaths } from '../assets/js/writing.js';
globalThis.window = {};
await import('../assets/data/articles.js');

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const pages = ['index.html', 'work/index.html', 'projects/index.html', 'writing/index.html',
  'lab/index.html', 'projects/pageserve/index.html', 'projects/rlforge/index.html'];

test('each page shares a single five-chapter index with a current pencil mark and Find control', () => {
  for (const path of pages) {
    const html = read(path);
    const nav = html.match(/<nav class="site-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    assert.ok(nav, path);
    assert.deepEqual([...nav.matchAll(/<a\b[^>]*>([^<]+)<\/a>/g)].map(match => match[1]),
      ['Home', 'Work', 'Projects', 'Writing', 'Lab'], path);
    assert.equal((nav.match(/aria-current="page"/g) || []).length, 1, path);
    assert.equal((html.match(/<button\b[^>]*\sdata-cmdk\s/g) || []).length, 1, path);
    assert.doesNotMatch(html, /<nav class="(?:search-dock|desktop-shortcuts)"/, path);
    assert.match(html, /href="\/assets\/css\/paper\.css\?v=10"/, path);
    for (const match of html.matchAll(/(?:src|href|poster)="(\/[^"#?]*)(?:[?#][^"]*)?"/g)) {
      const file = new URL('..' + (match[1].endsWith('/') ? match[1] + 'index.html' : match[1]), import.meta.url);
      assert.ok(existsSync(file), path + ': ' + match[1]);
    }
  }
});

test('both paper stocks and the renamed webfont are local assets', () => {
  for (const file of ['assets/images/paper/matte-black.webp', 'assets/images/paper/white-stock.webp',
    'assets/fonts/folio-text-regular.woff2', 'assets/fonts/folio-caption-regular.woff2', 'assets/fonts/folio-caption-italic.woff2', 'assets/fonts/ParaType-Free-Font-License.txt']) {
    assert.ok(existsSync(new URL('../' + file, import.meta.url)), file);
  }
  const css = read('assets/css/paper.css');
  assert.match(css, /matte-black\.webp/);
  assert.match(css, /white-stock\.webp/);
  assert.match(css, /font-family: 'Folio Text'/);
  assert.match(css, /forced-colors: active/);
});

test('flagship evidence is visible as articles without JavaScript; detail pages retain the benchmark data', () => {
  const overview = read('projects/index.html');
  for (const key of ['pageserve', 'rlforge']) {
    const article = overview.match(new RegExp('<article class="project feature[^"]*" id="' + key + '"[\\s\\S]*?</article>'))?.[0];
    assert.ok(article);
    assert.match(article, new RegExp('href="/projects/' + key + '/"'));
    assert.doesNotMatch(article, /<details\b|poster\.jpg|case-print/);
    assert.match(article, /class="folio-plate /);
    const evidence = source => source.match(/<dl class="benchmarks">[\s\S]*?<\/dl>/)?.[0];
    const detail = read('projects/' + key + '/index.html');
    assert.ok(evidence(article));
    assert.equal(evidence(detail), evidence(article));
    assert.match(detail, /<video[^>]*preload="none"/);
    assert.match(detail, /href="\/writing\/#writing\//);
    assert.match(detail, /href="\/lab\/#/);
  }
});

test('reading paths contain every article, preserve numbered series order, and escape text', () => {
  const series = window.ARTICLES;
  const markup = renderReadingPaths(series);
  assert.equal((markup.match(/class="article-row"/g) || []).length, flattenArticles(series).length);
  for (const group of series.filter(group => group.numbered)) {
    const positions = group.items.map(item => markup.indexOf(item.url));
    assert.ok(positions.every((position, index) => position >= 0 && (!index || position > positions[index - 1])));
  }
  assert.match(renderReadingPaths([{ series: '<Test>', numbered: true, items: [{ title: 'A & B', url: 'https://example.com', date: '2026-12-27' }] }]), /&lt;Test&gt;[\s\S]*A &amp; B/);
});

test('original paper illustrations and the transparent painted koi atlas are local and interactive', () => {
  const html = read('index.html');
  const js = read('assets/js/koi.js');
  const css = read('assets/css/paper.css');
  for (const file of ['night-engraving.webp', 'pond-ink.webp', 'koi-paintings.webp']) {
    assert.ok(existsSync(new URL('../assets/images/paper/' + file, import.meta.url)));
  }
  assert.match(html, /night-engraving\.webp/);
  assert.match(html, /pond-ink\.webp/);
  assert.match(html, /now__vinyl/);
  assert.match(html, /now__sleeve/);
  assert.match(js, /koi-paintings\.webp/);
  assert.match(js, /drawPaintedKoi/);
  assert.match(css, /body::after\s*\{[\s\S]*?pointer-events: none/);
});

test('the print system adds a fine pigment mask, optical caption face and ragged paper-backed portrait', () => {
  const css=read('assets/css/paper.css');
  const home=read('index.html');
  const tear=css.match(/--torn-edge:\s*polygon\(([\s\S]+?)\);/)?.[1];
  assert.ok(tear && tear.split(',').length>150, 'the torn print should have a fine irregular silhouette');
  assert.match(home, /class="profile__photo"><div class="profile__imprint"><img class="profile__portrait"/);
  assert.match(css, /font-family: 'Folio Caption'/);
  assert.match(css, /mask-composite: add/);
  assert.match(css, /mix-blend-mode: multiply/);
  assert.match(css, /--pencil:/);
  assert.match(css, /background-blend-mode: multiply/);
});

test('every chapter uses the original sorbet mascot and local journal marks',()=>{
  for(const file of ['sorbet-mascot.webp','sorbet-mascot.png','sorbet-wink.webp','pressed-maple.webp']){
    assert.ok(existsSync(new URL('../assets/images/paper/'+file,import.meta.url)));
  }
  for(const path of pages){
    const html=read(path);
    assert.match(html,/<img class="site-mark site-mascot" src="\/assets\/images\/paper\/sorbet-mascot\.webp\?v=2"[^>]+alt=""/);
    assert.match(html,/<img class="mascot-wink" src="\/assets\/images\/paper\/sorbet-wink\.webp\?v=1"[^>]+alt=""/);
    assert.match(html,/class="journal-flourish" aria-hidden="true"/);
    assert.match(html,/journal-details\.js\?v=1/);
  }
  const css=read('assets/css/paper.css');
  assert.match(css,/pressed-maple\.webp/);
  assert.match(css,/width: min\(100%, 18\.75rem\)/);
  assert.match(css,/data-ink-motion="playing"/);
  const js=read('assets/js/journal-details.js');
  assert.match(js,/IntersectionObserver/);
  assert.match(js,/prefers-reduced-motion: reduce/);
  assert.match(js,/!document\.hidden/);
});

test('mascot wink targets the mascot itself and has a motion-reduced state',()=>{
  const css=read('assets/css/paper.css');
  assert.match(css,/\.mascot-frame:hover \.mascot-wink/);
  assert.match(css,/@keyframes mascot-wink/);
  assert.match(css,/mask-image: radial-gradient\(ellipse 15% 19%/);
  assert.match(css,/@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.mascot-frame:hover \.mascot-wink/);
});

test('the support link is consistently present in the footer of every chapter', () => {
  for (const path of pages) {
    const footer = read(path).match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
    assert.match(footer, /class="support-note" href="https:\/\/buymeacoffee\.com\/nikhil14"/, path);
  }
});

test('selected writing entries use original local engravings in both static and runtime rendering', () => {
  const html = read('writing/index.html');
  assert.equal((html.match(/class="article-engraving"/g) || []).length, 4);
  assert.match(html, /class="latest__illustration"/);
  for (const name of ['echo', 'pages', 'reset', 'reinforce']) {
    assert.ok(existsSync(new URL('../assets/images/paper/writing-' + name + '.webp', import.meta.url)));
    assert.match(html, new RegExp('writing-' + name + '\\.webp'));
  }
  // Do not load two versions of the renderer: the older one would overwrite the new markup.
  const version = read('assets/js/extras.js').match(/import '\.\/writing\.js\?v=(\d+)'/)?.[1];
  assert.ok(version);
  assert.match(read('assets/js/publish.js'), new RegExp('writing\\.js\\?v=' + version + "'"));
});

test('the living night print keeps the original art and pauses independent layers when offscreen', () => {
  const html = read('index.html');
  const css = read('assets/css/paper.css');
  const js = read('assets/js/night-cover.js');
  assert.equal((html.match(/src="\/assets\/images\/paper\/night-mist\.webp"/g) || []).length, 2);
  assert.match(html, /night-engraving\.webp/);
  assert.match(css, /data-moving="true"\] \.night-cover__mist \{ animation-play-state: running/);
  assert.match(js, /IntersectionObserver/);
  assert.match(js, /!document\.hidden && !motion\.matches/);
  assert.match(js, /pointermove/);
  assert.match(js, /drawMeteor\(t\)/);
});

test('the photo-free koi share preview is a real 1200 by 630 PNG with shared social metadata', () => {
  const png = readFileSync(new URL('../assets/images/og.png', import.meta.url));
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  for (const path of pages) {
    const html = read(path);
    assert.match(html, /property="og:image" content="https:\/\/tryingtobenikhil\.space\/assets\/images\/og\.png\?v=12"/);
    assert.match(html, /property="og:image:alt" content="[^"]*painted koi[^"]*cherry blossoms/);
    assert.match(html, /name="twitter:card" content="summary_large_image"/);
    assert.match(html, /name="twitter:image" content="https:\/\/tryingtobenikhil\.space\/assets\/images\/og\.png\?v=12"/);
  }
  const source = read('scripts/og.html');
  assert.match(source, /class="pond share__pond" data-pond/);
  assert.match(source, /sorbet-mascot\.webp/);
  assert.doesNotMatch(source, /profile\.jpg|profile__portrait/);
});
