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
    assert.match(html, /href="\/assets\/css\/paper\.css\?v=15"/, path);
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
  for (const file of ['night-engraving.webp', 'celestial-charcoal.webp', 'celestial-ivory.webp', 'pond-ink.webp', 'koi-paintings.webp']) {
    assert.ok(existsSync(new URL('../assets/images/paper/' + file, import.meta.url)));
  }
  assert.match(html, /celestial-charcoal\.webp/);
  assert.match(html, /pond-ink\.webp/);
  assert.match(html, /now__vinyl/);
  assert.match(html, /now__sleeve/);
  assert.match(js, /koi-paintings\.webp/);
  assert.match(js, /drawPaintedKoi/);
  assert.match(css, /body::after\s*\{[\s\S]*?pointer-events: none/);
});

test('the print system adds a fine pigment mask, optical caption face and taped paper-backed portrait', () => {
  const css=read('assets/css/paper.css');
  const home=read('index.html');
  const tear=css.match(/--torn-edge:\s*polygon\(([\s\S]+?)\);/)?.[1];
  assert.ok(tear && tear.split(',').length>150, 'the torn tape should have a fine irregular silhouette');
  assert.match(home, /class="profile__photo"><div class="profile__imprint"><img class="profile__portrait"/);
  assert.match(css, /font-family: 'Folio Caption'/);
  assert.match(css, /mask-composite: add/);
  assert.match(css, /mix-blend-mode: multiply/);
  assert.match(css, /--pencil:/);
  assert.match(css, /background-blend-mode: multiply/);
});

test('every chapter uses the original sorbet mascot and local journal marks',()=>{
  for(const file of ['buddy-pixel-base.png','buddy-pixel-wink.png','buddy-pixel-sleep.png','buddy-pixel-puzzled.png','pressed-maple.webp']){
    assert.ok(existsSync(new URL('../assets/images/paper/'+file,import.meta.url)));
  }
  for(const path of pages){
    const html=read(path);
    assert.match(html,/<img class="site-mark site-mascot" src="\/assets\/images\/paper\/buddy-pixel-base\.png\?v=5"[^>]+alt=""/);
    assert.match(html,/<img class="mascot-wink" src="\/assets\/images\/paper\/buddy-pixel-wink\.png\?v=5"[^>]+alt=""/);
    assert.match(html,/class="journal-flourish" aria-hidden="true"/);
    assert.match(html,/journal-details\.js\?v=5/);
  }
  const css=read('assets/css/paper.css');
  assert.match(css,/pressed-maple\.webp/);
  assert.match(css,/width: min\(100%, 18\.75rem\)/);
  assert.match(css,/\.folio-plate \[data-traced\]/);
  assert.doesNotMatch(css,/\.folio-plate[^{]+\{[^}]*animation:[^}]*infinite/);
  const js=read('assets/js/journal-details.js');
  assert.match(js,/IntersectionObserver/);
  assert.match(js,/prefers-reduced-motion: reduce/);
  assert.match(js,/!document\.hidden/);
});

test('mascot wink targets the mascot itself and has a motion-reduced state',()=>{
  const css=read('assets/css/paper.css');
  assert.match(css,/\.mascot-frame:hover \.mascot-wink/);
  assert.match(css,/@keyframes mascot-wink/);
  assert.match(css,/mascot-wink [\d.]+s steps\(1,end\)/);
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

test('the celestial night print keeps independent sky layers and pauses offscreen', () => {
  const html = read('index.html');
  const css = read('assets/css/paper.css');
  const js = read('assets/js/night-cover.js');
  assert.equal((html.match(/src="\/assets\/images\/paper\/night-mist\.webp"/g) || []).length, 2);
  assert.match(html, /celestial-charcoal\.webp/);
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
  assert.match(source, /buddy-pixel-base\.png/);
  assert.doesNotMatch(source, /profile\.jpg|profile__portrait/);
});

test('optional notebook features preserve the original banner art and shared shell', () => {
  for (const path of pages) {
    const html = read(path);
    assert.match(html, /notebook\.css\?v=29/);
    assert.match(html, /notebook\.js\?v=23/);
    assert.match(html, /class="closing-note(?: column)?"/);
  }
  const home = read('index.html');
  assert.match(home, /<details class="scrap-pocket" id="scrapbook">/);
  assert.match(home, /<details class="postcard" id="postcard">/);
  assert.match(home, /data-postcard-download disabled/);
  assert.match(home, /id="koi-pond"/);
  assert.match(read('writing/index.html'), /data-reading-pocket hidden/);
  assert.match(read('404.html'), /A missing page/);
  assert.ok(existsSync(new URL('../assets/images/paper/notebook-marginalia.webp', import.meta.url)));
  assert.ok(existsSync(new URL('../assets/images/paper/buddy-pixel-sleep.png', import.meta.url)));
  const script = read('assets/js/notebook.js');
  assert.match(script, /localStorage\.setItem\(storageKey/);
  assert.match(script, /observer\.observe\(host, \{ childList: true \}\)/);
  assert.match(script, /canvas\.toBlob/);
  assert.doesNotMatch(script, /\bfetch\(/);
});

test('one paper index replaces Ask and every recurring pose has motion without layout changes', () => {
  for (const path of pages) {
    const html=read(path);
    assert.match(html, /class="cmdk__heading"><h2>Index<\/h2>/);
    assert.match(html, /data-cmdk-caption role="status"/);
    assert.doesNotMatch(html, /Ask this page|data-ask-form|assets\/js\/ask\.js/);
  }
  const css=read('assets/css/notebook.css');
  for(const key of ['buddy-sleep','buddy-dream','buddy-puzzled','buddy-question']) assert.ok(css.includes('@keyframes '+key),key);
  assert.match(css,/--index-paper: url/);
  assert.match(css,/--buddy-play: paused/);
  assert.match(read('assets/js/notebook.js'), /seenBuddies.has\(buddy\) && !document.hidden && !buddyMotion.matches/);
  assert.match(read('404.html'),/notebook\.js\?v=23/);
  const koi=read('assets/js/koi.js');
  assert.match(koi,/tossPosition\(age, tossFrom, tossTarget/);
  assert.match(koi,/if \(toss.kind === 'food'\) dropFood/);
  assert.match(koi,/else ripples.push/);
  assert.match(read('assets/js/night-cover.js'),/getHours\(\)/);
  assert.match(read('assets/js/night-cover.js'),/scheduleMeteor\(t\)/);
});

test('ivory celestial print, intentional mascot placement and quiet writing chapter',()=>{
  const home=read('index.html'), writing=read('writing/index.html');
  assert.match(home,/night-cover__light-print[^>]+celestial-ivory\.webp/);
  assert.doesNotMatch(home,/class="sky-buddy buddy-cameo"/);
  assert.doesNotMatch(home,/class="music-buddy buddy-cameo"/);
  assert.match(read("work/index.html"),/class="sleep-buddy__quilt"/);
  assert.doesNotMatch(home,/sleep-buddy/);
  assert.equal((home.match(/class="mascot-frame"/g)||[]).length,1);
  assert.match(home,/class="pond-buddy"/);
  assert.match(home,/class="pond-buddy__body"><img src="\/assets\/images\/paper\/buddy-pixel-keeper\.png\?v=1"/);
  const keeper = readFileSync(new URL('../assets/images/paper/buddy-pixel-keeper.png',import.meta.url));
  assert.deepEqual([keeper.readUInt32BE(16),keeper.readUInt32BE(20)],[9*26,28]);
  assert.ok(keeper.length < 1500);
  assert.doesNotMatch(read('projects/index.html'),/class="buddy-skater"/);
  assert.doesNotMatch(read('work/index.html'),/class="buddy-skater"/);
  assert.doesNotMatch(read('404.html'),/class="mascot-frame"/);
  assert.doesNotMatch(writing,/writing-buddy|data-writer-scene|data-buddy-scene=/);
  assert.doesNotMatch(read('assets/js/notebook.js'),/writer-scene\.js/);
  for(const file of ['buddy-pixel-writer.png','buddy-pixel-notebook.png','day-engraving.webp','celestial-ivory.webp']) assert.ok(existsSync(new URL('../assets/images/paper/'+file,import.meta.url)));
  const scene=read('assets/js/writer-scene.js');
  assert.match(scene,/ctx.translate\(\.\.\.p.tip\)/);
  assert.match(scene,/strokePoint\(stroke,progress\)/);
  assert.match(scene,/ready&&visible&&!document.hidden&&!motion.matches/);
});

test('chapter switches have no full-document animation, playback-only equalizer and visibility gating', () => {
  const style=read('assets/css/notebook.css');
  const homeStyle=read('assets/css/home.css');
  const details=read('assets/js/journal-details.js');
  assert.doesNotMatch(style, /@view-transition\s*\{\s*navigation:\s*auto/);
  assert.match(homeStyle, /\.now__meter:not\(\[hidden\]\) i \{ animation: playing-meter [^;]* infinite alternate; animation-play-state: paused/);
  assert.match(homeStyle, /data-ambient-motion="playing"[^\n]+animation-play-state: running/);
  assert.match(details, /!preference.matches && !document.hidden && visible.has/);
  assert.match(details, /hint.rel = 'prefetch'/);
  assert.match(details, /connection\?\.saveData/);
  for (const page of pages) {
    const html=read(page);
    assert.ok(html.indexOf("localStorage.getItem('portfolio:theme')") < html.indexOf('rel="stylesheet"'));
    assert.match(html, /rel="preload" href="\/assets\/fonts\/folio-text-bold\.woff2"/);
  }
});

test('chapter inks, tactile feedback and a once-per-page visible margin discovery', async () => {
  const css=read('assets/css/notebook.css'), main=read('assets/js/main.js');
  const details=read('assets/js/journal-details.js'), notebook=read('assets/js/notebook.js');
  const margin=read('assets/js/margin-details.js');
  for (const chapter of ['home','work','projects','writing','lab']) {
    const palette=[...css.matchAll(new RegExp('--ink-'+chapter+': #[0-9a-f]{6}','g'))];
    assert.equal(palette.length,2,chapter+' light/dark palette');
  }
  assert.match(main,/await navigator\.clipboard\.writeText[\s\S]*?setAttribute\('data-copy-confirmed'/);
  assert.match(main,/stroke\.setAttribute\('aria-hidden','true'\)/);
  assert.match(notebook,/Postcard prepared for download[^\n]*\n\s*stampPrepared\(\)/);
  assert.match(css,/\[data-stamp-prepared\][^\n]*stamp-impression/);
  assert.match(css,/\[aria-selected="true"\] \.cmdk__entry::after \{ animation:ink-sweep/);
  assert.match(details,/signatureInked/);
  assert.match(margin,/observer\.observe\(slot\)/);
  assert.match(margin,/!document\.hidden/);
  assert.match(margin,/if \(shown \|\| timer\)/);
  assert.match(css,/min-width:1100px\) and \(prefers-reduced-motion:no-preference\)/);
  const {marginDetail}=await import('../assets/js/margin-details.js');
  assert.equal(marginDetail(12,'work',()=>.1).kind,'leaf');
  assert.equal(marginDetail(12,'writing',()=>.1).kind,'petal');
  assert.equal(marginDetail(23,'lab',()=>.1).kind,'constellation');
  assert.equal(marginDetail(3,'home',()=>.1).kind,'constellation');
  for(let i=0;i<100;i++){
    const detail=marginDetail(12,'projects',()=>i/100);
    assert.notEqual(detail.kind,'constellation');
    assert.ok(detail.delay>=7000&&detail.delay<=13000);
    assert.ok(detail.duration<=8400);
  }
});

test('sorbet poses sit above the theme-dependent sheet grain without changing pond ink', () => {
  const css=read('assets/css/notebook.css'), paper=read('assets/css/paper.css');
  assert.match(paper,/body::after \{[\s\S]*?z-index: 3;/);
  assert.match(css,/\.portfolio-home \.pond__print \{ isolation:auto; \}/);
  assert.match(css,/\.pond__water \{ position:absolute; inset:0; isolation:isolate; \}/);
  assert.match(css,/:is\(\.mascot-frame,\.pond-buddy,\.sleep-buddy,\.missing-buddy\) \{\s*z-index:4; opacity:1; mix-blend-mode:normal; filter:none;/);
  assert.match(read('index.html'),/class="pond-buddy"[^\n]*\n\s*<div class="pond__water">\s*<img class="pond__art"[^>]*>\s*<canvas/);
});

test('IIT Kharagpur keeps its original crest with a visible dark-mode mount', () => {
  assert.match(read('work/index.html'),/id="iit-kharagpur"[\s\S]*?src="\/assets\/images\/marks\/iit-kharagpur\.png"/);
  assert.match(read('assets/css/notebook.css'),/:root:not\(\[data-theme="light"\]\) #iit-kharagpur \.role__badge \{\s*background:#e9e3d7; border-color:#bfb4a4;/);
});

test('celestial prints share a proportionate, softly masked panoramic stage with live uncut canvas',()=>{
  const html=read('index.html'),css=read('assets/css/notebook.css'),js=read('assets/js/night-cover.js');
  for(const asset of ['celestial-charcoal.webp','celestial-ivory.webp']){
    assert.ok(existsSync(new URL('../assets/images/paper/'+asset,import.meta.url)));
    assert.ok(html.includes(asset+'" alt="" width="1800" height="600"'));
  }
  assert.match(css,/\.portfolio-home \.night-cover \{ height:auto; aspect-ratio:3\/1; \}/);
  assert.match(css,/mask-composite:intersect/);
  assert.match(js,/new ResizeObserver\(resize\)\.observe\(cover\)/);
  assert.match(js,/moonPlacement\(state,w,h\)/);
  assert.match(js,/if \(animate\) drawAurora\(t\)/);
  assert.match(js,/scheduleMeteor\(t\)/);
  assert.doesNotMatch(js,/object-fit: cover/);
});

test('the moving moon contains a fixed lunar texture, terminator and crater shading',()=>{
  const js=read('assets/js/night-cover.js');
  assert.match(js,/const lunarCraters=/);
  assert.match(js,/const lunarGrain=Array\.from/);
  assert.match(js,/disc\.bezierCurveTo/);
  assert.match(js,/ctx\.fill\(sphere\)/);
  assert.match(js,/const crater=ctx\.createRadialGradient/);
});

test('sidereal movement masks only the sky, shares the star transform, and caches the moon texture',()=>{
  const css=read('assets/css/notebook.css'),js=read('assets/js/night-cover.js');
  assert.match(read('index.html'),/class="night-cover__turn"[\s\S]*?class="night-cover__turn-plate"/);
  assert.match(css,/mask-image:linear-gradient\(to bottom,#000 0%,#000 55%,transparent 78%\)/);
  assert.match(js,/siderealPoint\(star\.x,star\.y,w,h,drift\)/);
  assert.match(js,/if\(moonPalette!==palette\)\{paintMoonSurface/);
  assert.match(js,/Math\.hypot\(x-moon\.x,y-moon\.y\)<moon\.radius\+1/);
});

test('the resident wardrobe uses local transparent props, quiet scene slots and actual environmental events',()=>{
  const home=read('index.html'),css=read('assets/css/notebook.css');
  for(const key of ['beanie','scarf','skateboard','telescope','nightcap','spectacles','strawhat','food-pouch','magnifier','goggles','satchel','map','umbrella','headphones','mug','petal']){
    const buf=readFileSync(new URL('../assets/images/paper/buddy-'+key+'.webp',import.meta.url));
    assert.equal(buf.toString('ascii',8,12),'WEBP');
    assert.ok(buf.length<18000,key);
  }
  const expected={'index.html':['pond'],'work/index.html':['sleep'],'writing/index.html':[],'lab/index.html':[],'projects/index.html':[],'projects/pageserve/index.html':[],'projects/rlforge/index.html':[],'404.html':['missing']};
  for(const [path,roles] of Object.entries(expected)){
    assert.deepEqual([...read(path).matchAll(/data-buddy-scene="([^"]+)"/g)].map(m=>m[1]),roles,path);
  }
  assert.doesNotMatch(read('writing/index.html'),/data-buddy-scene="writing"/);
  assert.doesNotMatch(read('projects/index.html'),/data-skate-scene/);
  assert.doesNotMatch(read('assets/js/notebook.js'),/skate-scene\.js|buddy-activity-scenes\.js/);
  assert.match(read('404.html'),/data-buddy-scene="missing"/);
  assert.match(css,/\[data-buddy-coordinated\] \[data-buddy-scene\]:not\(\.pond-buddy,\[data-buddy-chosen\]\) \{ visibility:hidden/);
  assert.doesNotMatch(read('assets/js/buddy-scenes.js'),/scheduleWink/);
  assert.match(read('assets/js/writer-scene.js'),/buddy-pixel-writer\.png/);
  assert.match(read('assets/js/writer-scene.js'),/buddy-pixel-notebook\.png/);
  assert.ok(read('assets/js/skate-scene.js').includes('wheelAngle(p.distance,0,SKATE_RADIUS*boardW/67)'));
  assert.doesNotMatch(read('lab/index.html'),/buddy-pixel-lab\.png/);
  assert.doesNotMatch(home,/buddy-listener-fitted\.webp/);
  assert.doesNotMatch(home,/data-listener-scene/);
  assert.doesNotMatch(read('lab/index.html'),/data-scientist-scene/);
  assert.match(read('assets/js/buddy-activity-scenes.js'),/chalkTrace\(p.ink\)/);
  assert.match(read('assets/js/writer-scene.js'),/ctx.translate\(160,0\);ctx.scale\(-1,1\)/);
  for(const asset of ['base','wink','glance','sleep','puzzled','fisher','writer','notebook','lab','lab-back','skater']){
    const buf=readFileSync(new URL('../assets/images/paper/buddy-pixel-'+asset+'.png',import.meta.url));
    assert.deepEqual([...buf.subarray(0,8)],[137,80,78,71,13,10,26,10]);
    assert.ok(buf.length<1500,asset);
    assert.ok(buf.readUInt32BE(16)<=32 && buf.readUInt32BE(20)<=32,asset);
  }
  assert.match(read('assets/js/night-cover.js'),/dispatchEvent\(new Event\('portfolio:meteor'\)\)/);
  assert.match(read('assets/js/koi.js'),/time<rainUntil/);
  assert.match(read('assets/js/koi.js'),/data-buddy-golden/);
  assert.match(read('assets/js/koi.js'),/fishingPose\(time/);
  assert.match(read('assets/js/buddy-activity-scenes.js'),/buddy-pixel-lab-back\.png/);
  assert.match(read('assets/js/skate-scene.js'),/drawBalancedSprite\(/);
  assert.doesNotMatch(read('assets/js/skate-scene.js'),/balanceArm\(/);
  assert.match(read('projects/index.html'),/Featured builds<\/h2>\s*<a href="#works">Project archive/);
  assert.match(read('assets/js/skate-scene.js'),/windMarks\(/);
});

test('case study part numbers match the numbered reading paths', () => {
  for (const [project, series] of [['pageserve', 'Inference engine'], ['rlforge', 'RLForge']]) {
    const group = window.ARTICLES.find(group => group.series === series);
    const links = [...read('projects/' + project + '/index.html').matchAll(/<a href="([^"]+)"><span>Part (\d+)<\/span>/g)];
    assert.equal(links.length, 3);
    for (const [, url, part] of links) assert.equal(group.items[Number(part) - 1].url, url);
  }
});
