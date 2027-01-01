import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { chromium } from 'playwright-core';

const base = process.env.PORTFOLIO_URL || 'http://127.0.0.1:5501';
const savedPulls = JSON.parse(readFileSync(new URL('../assets/data/pull-requests.json', import.meta.url), 'utf8'));
const calendar = Array.from({ length: 365 }, (_, index) => ({
  date: new Date(Date.UTC(2026, 11, 24) - (364 - index) * 86400000).toISOString().slice(0, 10),
  count: index % 5,
  level: index % 5,
}));
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.PORTFOLIO_CHROME || undefined });
});
after(() => browser?.close());

async function withPage(options, run) {
  const {
    viewport = { width: 1440, height: 960 },
    published = null,
    activity = true,
    repositories = true,
    mergedPull = null,
    spotifyTrack = { title: 'Fixture track', artist: 'Fixture artist', url: 'https://open.spotify.com/track/fixture' },
    ...contextOptions
  } = options;
  const context = await browser.newContext({ viewport, ...contextOptions });
  const page = await context.newPage();
  page.setDefaultTimeout(4500);
  const errors = [];
  const requests = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => requests.push(new URL(request.url()).pathname));
  await context.route('**/api/now-playing', route => spotifyTrack
    ? route.fulfill({ json: spotifyTrack })
    : route.fulfill({ status: 503, json: { error: 'Fixture API unavailable' } }));
  await context.route('https://i.scdn.co/image/portfolio-fixture', route => route.fulfill({
    contentType: 'image/png',
    body: readFileSync(new URL('../assets/images/logo.png', import.meta.url)),
  }));
  await context.route('**/api/visits', route => route.fulfill({ json: { visits: 42 } }));
  await context.route('**/api/articles*', async route => {
    const request = route.request();
    if (!published) return route.fulfill({ status: 503, json: { error: 'Fixture API unavailable' } });
    const check = new URL(request.url()).searchParams.has('check');
    if (check || request.method() !== 'GET') {
      if (request.headers().authorization !== 'Bearer portfolio-fixture') {
        return route.fulfill({ status: 401, json: { error: 'Wrong admin token' } });
      }
      if (check) return route.fulfill({ json: { ok: true } });
      const article = request.postDataJSON();
      if (request.method() === 'POST') published.push({ ...article, id: 'fixture-article', views: Number(article.views) });
      else Object.assign(published.find(item => item.id === article.id), article, { views: Number(article.views) });
    }
    return route.fulfill({ json: { items: published } });
  });
  await context.route('https://github-contributions-api.jogruber.de/**', route => activity
    ? route.fulfill({ json: { contributions: calendar } })
    : route.fulfill({ status: 429, json: { error: 'Fixture rate limit' } }));
  await context.route('https://api.github.com/users/TryingtobeingNikhil/repos?**', route => repositories
    ? route.fulfill({ json: [
      { name: 'RLForge', pushed_at: new Date(Date.now() - 7200000).toISOString(), stargazers_count: 12, language: 'C++' },
      { name: 'vLLM_Inference_Engine', pushed_at: new Date(Date.now() - 14400000).toISOString(), stargazers_count: 108, language: 'Python' },
    ] })
    : route.fulfill({ status: 429, json: { message: 'Fixture rate limit' } }));
  await context.route('https://api.github.com/search/issues?**', route => mergedPull
    ? route.fulfill({ json: { items: [mergedPull], total_count: 1 } })
    : route.fulfill({ status: 429, json: { message: 'Fixture rate limit' } }));
  await context.route('https://api.github.com/repos/TrenTorch/TrenTorch/pulls/10000', route =>
    route.fulfill({ json: { additions: 22, deletions: 3 } }));

  try {
    await run(page, requests);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function noPageOverflow(page) {
  const size = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  assert.ok(size[0] <= size[1], `document scrolls horizontally: ${size.join(' / ')}`);
}

test('the single printed index links to all portfolio pages', async () => {
  for (const width of [320, 390, 1440]) {
    await withPage({ viewport: { width, height: 844 } }, async page => {
      await page.goto(base);
      const navigation = page.getByRole('navigation', { name: 'Portfolio' });
      const home = navigation.getByRole('link', { name: 'Home', exact: true });
      assert.deepEqual(await navigation.getByRole('link').allTextContents(), ['Home', 'Work', 'Projects', 'Writing', 'Lab']);
      assert.equal(await home.getAttribute('aria-current'), 'page');
      assert.equal(await page.locator('.desktop-shortcuts, .search-dock').count(), 0);
      assert.equal(await navigation.getByRole('link', { name: 'Lab' }).count(), 1);
      const overview = page.getByRole('region', { name: 'Explore the portfolio' });
      assert.deepEqual(await overview.getByRole('heading', { level: 3 }).allTextContents(), ['Work', 'Projects', 'Writing']);
      await overview.getByRole('region', { name: 'Work', exact: true }).getByRole('link', { name: /Rasen AI.*2.5 s/ }).waitFor();
      await overview.getByRole('region', { name: 'Projects', exact: true }).getByRole('link', { name: /PageServe.*780 tokens/ }).waitFor();
      await overview.getByRole('region', { name: 'Writing', exact: true }).getByRole('link', { name: /The echo problem.*autograd/ }).waitFor();
      const positions = await overview.getByRole('heading', { level: 3 }).evaluateAll(headings =>
        headings.map(heading => [heading.offsetLeft, heading.getBoundingClientRect().top]));
      if (width === 1440) {
        assert.ok(positions.every(([x, y], i) => y === positions[0][1] && (!i || x > positions[i - 1][0])));
      } else {
        assert.ok(positions.every(([x, y], i) => x === positions[0][0] && (!i || y > positions[i - 1][1])));
      }
      for (const [label, path] of [['Work', 'work'], ['Projects', 'projects'], ['Writing', 'writing']]) {
        const link = navigation.getByRole('link', { name: label, exact: true });
        await link.waitFor();
        const bounds = await link.boundingBox();
        assert.ok(bounds.y + bounds.height < 180);
        assert.ok(bounds.height >= 40);
        await link.click();
        await page.waitForURL(`**/${path}/`);
        assert.equal(await link.getAttribute('aria-current'), 'page');
        assert.equal(await home.getAttribute('aria-current'), null);
        await page.goBack();
        await page.waitForURL(url => url.pathname === '/');
      }
      await page.goForward();
      await page.waitForURL('**/writing/');
      assert.equal(await page.locator('link[href*="/assets/css/home.css"]').count(), 0);
      await navigation.getByRole('link', { name: 'Lab' }).click();
      await page.waitForURL('**/lab/');
      assert.equal(await navigation.getByRole('link', { name: 'Lab' }).getAttribute('aria-current'), 'page');
      assert.equal(await home.getAttribute('aria-current'), null);
      const linkTops = await navigation.getByRole('link').evaluateAll(links =>
        links.map(link => link.getBoundingClientRect().top));
      assert.ok(linkTops.every(top => top === linkTops[0]));
      await noPageOverflow(page);
      await home.click();
      await page.waitForURL(url => url.pathname === '/' && !url.hash);
      assert.equal(await home.getAttribute('aria-current'), 'page');
    });
  }
});

test('the homepage gives readers a short overview and links to the full portfolio', () => withPage({
  viewport: { width: 390, height: 844 },
}, async page => {
  await page.goto(base);
  assert.equal(await page.locator('.guide-projects img[src*="/assets/video/"]').count(), 0);
  await page.locator('.profile-pick--building').click();
  await page.waitForURL('**/projects/#pageserve');
  assert.ok(await page.locator('#pageserve .benchmarks').isVisible());
  await page.goto(base);
  assert.equal(await page.locator('#experience, #writing, #lab, #contrib').count(), 0);
  assert.ok(await page.locator('#contact').evaluate(el => el.offsetTop / innerHeight) < 3.5);
}));

test('the restored homepage keeps its spacing at desktop and phone widths', async () => {
  for (const theme of ['dark', 'light']) {
    await withPage({ reducedMotion: 'reduce' }, async page => {
      await page.addInitScript(value => localStorage.setItem('portfolio:theme', value), theme);
      await page.goto(base);
      await page.evaluate(async () => { await document.fonts.ready; });
      for (const width of [320, 390, 768, 1000, 1180, 1440, 1720]) {
        await page.setViewportSize({ width, height: 960 });
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        const layout = await page.evaluate(() => {
          const rect = selector => document.querySelector(selector).getBoundingClientRect();
          const headings = [...document.querySelectorAll('.guide-head h3')];
          const bodyStyle = getComputedStyle(document.body);
          return {
            background: bodyStyle.backgroundImage,
            grain: getComputedStyle(document.body, '::before').backgroundImage,
            headings: headings.map(h => [h.getBoundingClientRect().left, h.getBoundingClientRect().top]),
            firstEntryGap: rect('.guide-row strong').top - rect('.guide-head h3').bottom,
            sectionLinks: [...document.querySelectorAll('.guide-all')].map(a => a.getBoundingClientRect().height),
            nowGap: rect('#now').top - rect('#highlights').bottom,
            contactGap: rect('#contact').top - rect('#now').bottom,
          };
        });
        await noPageOverflow(page);
        assert.ok(layout.firstEntryGap >= (width >= 1180 ? 24 : 18));
        assert.ok(layout.sectionLinks.every(height => height >= 44));
        assert.ok(layout.nowGap >= 56);
        assert.ok(layout.contactGap >= 84);
        if (width >= 1180) {
          assert.ok(layout.headings.every(([x, y], index) =>
            y === layout.headings[0][1] && (!index || x > layout.headings[index - 1][0])));
        }
        assert.equal(layout.grain, 'none');
        assert.match(layout.background, theme === 'light' ? /white-stock\.webp/ : /matte-black\.webp/);
        if (width <= 390) {
          assert.ok(layout.headings.every(([x, y], index) =>
            x === layout.headings[0][0] && (!index || y > layout.headings[index - 1][1])));
        }
      }
      await page.emulateMedia({ forcedColors: 'active' });
      assert.equal(await page.locator('body').evaluate(body => getComputedStyle(body, '::before').backgroundImage), 'none');
    });
  }
});

test('navigation and preview links show keyboard focus and respect reduced motion', () => withPage({}, async page => {
  await page.goto(base);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const work = page.getByRole('navigation', { name: 'Portfolio' }).getByRole('link', { name: 'Work' });
  assert.equal(await work.evaluate(link => link === document.activeElement && getComputedStyle(link).outlineStyle === 'solid'), true);
  await page.keyboard.press('Enter');
  await page.waitForURL('**/work/');
  await page.goBack();

  const preview = page.locator('.guide-row.profile-pick--writing');
  await preview.hover();
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.profile-pick--writing .guide-arrow')).transform === 'matrix(1, 0, 0, 1, 3, -2)');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.profile-pick--writing .guide-arrow')).transform === 'none');
}));

test('the archive pages use the correct paper stock in each theme', async () => {
  for (const theme of ['dark', 'light']) {
    await withPage({ viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce' }, async page => {
      await page.addInitScript(value => localStorage.setItem('portfolio:theme', value), theme);
      for (const path of ['work/', 'projects/', 'writing/', 'lab/', 'projects/pageserve/', 'projects/rlforge/']) {
        await page.goto(`${base}/${path}`);
        const style = await page.evaluate(() => ({
          paper: getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim(),
          browserColor: document.querySelector('meta[name="theme-color"]').content,
          grain: getComputedStyle(document.body, '::after').backgroundImage,
          background: getComputedStyle(document.body).backgroundImage,
        }));
        assert.equal(style.paper, theme === 'light' ? '#f7f3ec' : '#171717');
        assert.equal(style.browserColor, style.paper);
        assert.match(style.grain, theme === 'light' ? /white-stock\.webp/ : /matte-black\.webp/);
        assert.match(style.background, theme === 'light' ? /white-stock\.webp/ : /matte-black\.webp/);
        await noPageOverflow(page);
      }
    });
  }
});

for (const width of [320, 390, 768, 1000, 1440]) {
  test(`portfolio layout and media at ${width}px`, () => withPage({
    viewport: { width, height: 920 },
    hasTouch: width < 600,
  }, async (page, requests) => {
    await page.goto(base);
    await page.getByRole('button', { name: 'everything', pressed: true }).waitFor();
    await page.getByRole('heading', { name: 'Nikhil Mourya' }).waitFor();
    const portrait = page.getByRole('img', { name: 'Portrait of Nikhil Mourya' });
    assert.equal(await portrait.getAttribute('src'), '/assets/images/profile.jpg?v=3');
    await portrait.evaluate(img => img.decode());
    assert.deepEqual(await portrait.evaluate(img => [img.naturalWidth, img.naturalHeight]), [1280, 827]);
    assert.ok(await portrait.evaluate(img => {
      const style = getComputedStyle(img);
      const print = img.closest('.profile__imprint');
      // Check the actual layout pixels. A transform can enlarge a soft
      // thumbnail to the same bounding box as a full-resolution crop.
      const faceHeight = img.clientHeight * .2;
      return style.objectFit === 'cover' && getComputedStyle(print).overflow === 'hidden' &&
        faceHeight > print.clientHeight / 3 && faceHeight < print.clientHeight / 2;
    }));
    const frame = await portrait.evaluate(img => {
      const border = img.closest('.profile__photo');
      const { width, height } = border.getBoundingClientRect();
      return { width, height, clip: getComputedStyle(border).clipPath };
    });
    assert.ok(frame.width / frame.height > .9 && frame.width / frame.height < 1.2 && frame.clip.startsWith('polygon('));
    assert.equal(requests.includes('/assets/images/portrait.jpg'), false);
    const banner = await page.locator('.night-cover').boundingBox();
    const avatar = await page.locator('.profile__avatar').boundingBox();
    const name = await page.locator('#profile-name').boundingBox();
    const role = await page.locator('.profile__role').boundingBox();
    const overview = await page.locator('#now').boundingBox();
    const highlights = await page.locator('#highlights').boundingBox();
    const bio = await page.locator('.profile__bio').boundingBox();
    const columnWidth = Math.min(width - 40, width >= 1180 ? 920 : width >= 1000 ? 720 : 640);
    assert.ok(Math.abs(banner.width - columnWidth) < 1);
    assert.ok(Math.abs(banner.x + banner.width / 2 - width / 2) < 1);
    assert.equal(highlights.x, overview.x);
    assert.ok(overview.y >= highlights.y + highlights.height);
    if (width >= 1000) {
      assert.ok(Math.abs(banner.height - banner.width/3) < 1);
      assert.ok(avatar.y - banner.y - banner.height >= 24);
      const profile = await page.locator('#about').boundingBox();
      assert.ok(highlights.y - profile.y - profile.height >= 30);
    }
    assert.ok(Math.abs(avatar.x - banner.x) < 1);
    assert.ok(avatar.y - banner.y - banner.height >= 12);
    assert.ok(Math.abs(avatar.y + avatar.height / 2 - (name.y + role.y + role.height) / 2) < 1);
    const identity = await page.locator('.profile__head').boundingBox();
    if (width > 600) {
      assert.ok(bio.x >= identity.x + identity.width);
    } else {
      assert.ok(bio.y >= identity.y + identity.height);
    }
    const [moodCard, spotifyCard] = await Promise.all(
      (await page.locator('.now__card').all()).map(card => card.boundingBox())
    );
    assert.ok(Math.abs(moodCard.width - spotifyCard.width) < 1);
    assert.ok(moodCard.height > 0 && spotifyCard.height > 0);
    assert.ok(await page.locator('.now__vinyl').isVisible());
    assert.ok(await page.locator('.now__sleeve').isVisible());
    assert.equal(await page.locator('#highlights h3').count(), 3);
    assert.ok(await page.locator('[data-jaipur-time]').isVisible());
    const search = page.getByRole('button', { name: 'Search the site' });
    assert.ok(await search.isVisible());
    assert.equal(await page.locator('.search-dock, .desktop-shortcuts').count(), 0);
    await noPageOverflow(page);

    await page.getByRole('button', { name: '30 seconds', pressed: false }).click();
    assert.equal(await page.locator('.profile__bio > [data-quick-profile]').isVisible(), true);
    assert.equal(await page.locator('.profile__bio > [data-full-profile]:visible').count(), 0);
    await page.reload();
    await page.getByRole('button', { name: '30 seconds', pressed: true }).waitFor();
    await page.getByRole('button', { name: 'everything', exact: true }).click();
    assert.equal(await page.locator('.profile__bio > [data-quick-profile]').isVisible(), false);
    assert.equal(await page.locator('.profile__bio > [data-full-profile]:visible').count(), 2);

    await page.getByRole('navigation', { name: 'Portfolio' }).getByRole('link', { name: 'Projects' }).click();
    await page.waitForURL('**/projects/');
    assert.ok(await page.locator('#pageserve .benchmarks').isVisible());
    assert.equal(await page.locator('.project-grid > .project').count(), 2);
    const expectedProjectsPerRow = width > 600 ? 2 : 1;
    assert.equal(await page.locator('.project-grid').evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length), expectedProjectsPerRow);
    const grid = await page.locator('.project-grid').boundingBox();
    const project = await page.locator('#pageserve').boundingBox();
    assert.ok(Math.abs(project.width - grid.width) < 1);
    await page.locator('#pageserve > .project__summary').click();
    await page.waitForURL('**/projects/pageserve/');
    const poster = page.locator('#pageserve-video');
    const box = await poster.boundingBox();
    assert.equal(await poster.getAttribute('poster'), '/assets/video/pageserve-poster.jpg?v=2');
    assert.ok(Math.abs(box.width / box.height - 900 / 510) < 0.025);
    assert.equal(requests.some(path => path.endsWith('.mp4')), false);
    assert.equal(requests.some(path => path.endsWith('/lab.js')), false);
    await noPageOverflow(page);

    await page.goto(`${base}/projects/rlforge/`);
    await page.getByRole('link', { name: 'Backward-pass demo' }).waitFor();
    await page.getByRole('navigation', { name: 'Portfolio' }).getByRole('link', { name: 'Work', exact: true }).click();
    await page.waitForURL('**/work/');
    await page.locator('#contrib').evaluate(section => section.scrollIntoView({ block: 'start' }));
    const calendarFrame = page.locator('.contrib__scroll');
    await page.locator('[data-contrib-day]').waitFor({ timeout: 9000 });
    assert.equal(await calendarFrame.evaluate(el => el.scrollWidth > el.clientWidth), width < 1180);
    await noPageOverflow(page);
    await page.goto(base);
    await page.getByRole('button', { name: 'everything', pressed: true }).waitFor();
  }));
}

test('the book index identifies the active chapter, works by keyboard and has no duplicate menus', () => withPage({
  reducedMotion: 'reduce',
}, async page => {
  await page.goto(base);
  const index = page.getByRole('navigation', { name: 'Portfolio' });
  await index.getByRole('link', { name: 'Home', exact: true }).waitFor();
  assert.equal(await index.locator('[aria-current]').count(), 1);
  assert.equal(await index.locator('[aria-current]').textContent(), 'Home');
  assert.match(await index.locator('[aria-current]').evaluate(link => getComputedStyle(link, '::before').clipPath), /polygon/);
  await index.getByRole('link', { name: 'Writing' }).press('Enter');
  await page.waitForURL('**/writing/');
  assert.equal(await index.locator('[aria-current]').textContent(), 'Writing');
  await index.getByRole('link', { name: 'Lab' }).press('Enter');
  await page.waitForURL('**/lab/');
  assert.equal(await index.locator('[aria-current]').textContent(), 'Lab');
  assert.equal(await page.locator('.desktop-shortcuts, .search-dock').count(), 0);
  await page.goto(`${base}/projects/pageserve/`);
  assert.equal(await index.locator('[aria-current]').textContent(), 'Projects');
  await noPageOverflow(page);
}));

test('Lab lists compact experiments and expands an experiment to the full column', async () => {
  for (const width of [1440, 390]) {
    await withPage({ viewport: { width, height: 900 } }, async (page, requests) => {
      await page.goto(`${base}/#lab`);
      const grid = page.locator('.demo-list');
      await grid.waitFor();
      await page.evaluate(() => document.fonts.ready);
      const cards = grid.locator('.lab-demo');
      assert.equal(await cards.count(), 6);
      assert.equal(await cards.locator('.demo-preview:visible').count(), 6);
      const bounds = await cards.evaluateAll(items => items.map(item => {
        const { width, height, x, y } = item.getBoundingClientRect();
        return { width, height, x, y };
      }));
      assert.ok(bounds.every(card => Math.abs(card.width - bounds[0].width) < 1));
      assert.ok(bounds.every(card => card.x === bounds[0].x));
      assert.ok(bounds.slice(1).every((card, index) => card.y >= bounds[index].y + bounds[index].height));
      assert.equal(requests.some(path => path.endsWith('/lab.js')), false);
      await cards.first().locator('summary').click();
      assert.equal(await cards.first().locator('.demo-preview').isVisible(), false);
      assert.equal((await cards.first().boundingBox()).width, (await grid.boundingBox()).width);
      await noPageOverflow(page);
    });
  }
});

test('native disclosures, project fragments, walkthrough and lazy Lab', () => withPage({
  reducedMotion: 'reduce',
}, async (page, requests) => {
  await page.goto(`${base}/#rlforge`);
  const rlforge = page.locator('#rlforge');
  await rlforge.getByRole('link', { name: 'Backward-pass demo' }).waitFor();
  assert.ok(await rlforge.locator('.benchmarks').isVisible());
  await rlforge.locator('.project__summary').press('Enter');
  await page.waitForURL('**/projects/rlforge/');
  await page.goto(base);
  await page.locator('.profile__bio').getByRole('link', { name: 'RLForge' }).click();
  await rlforge.getByRole('link', { name: 'Backward-pass demo' }).waitFor();
  assert.equal(requests.some(path => path.endsWith('/lab.js')), false);

  await page.locator('#pageserve > .project__summary').click();
  await page.waitForURL('**/projects/pageserve/');
  const walkthrough = page.waitForRequest(request => request.url().includes('pageserve.mp4'));
  await page.getByRole('button', { name: 'Play PageServe walkthrough' }).click();
  await walkthrough;
  assert.ok(await page.locator('#pageserve-video').evaluate(video => video.controls));

  await page.getByRole('link', { name: 'KV-cache demo' }).click();
  await page.waitForURL('**/lab/#kv-viz');
  const step = page.getByRole('button', { name: 'Step', exact: true });
  await step.waitFor();
  await page.waitForFunction(() => !document.querySelector('[data-kv-step]').disabled);
  assert.equal(await page.locator('#kv-grid .kv-cell').count(), 64);
  await step.focus();
  await page.keyboard.press('Enter');
  assert.ok(requests.includes('/assets/js/lab.js'));

  await page.locator('#spec summary').click();
  await page.getByRole('button', { name: 'Run simulation' }).click();
  await page.waitForFunction(() => Number(document.querySelector('[data-s-steps]').textContent) > 0);
  await page.locator('#toy-temp summary').click();
  await page.getByRole('button', { name: 'Sample', exact: true }).click();
  assert.notEqual(await page.locator('[data-pick]').textContent(), '____');
  await page.locator('#toy-lr summary').click();
  await page.getByRole('button', { name: 'Run', exact: true }).click();
  assert.match(await page.locator('[data-readout]').textContent(), /step/);
  await page.locator('#toy-attn summary').click();
  await page.locator('#toy-attn').getByRole('button', { name: 'model' }).click();
  assert.match(await page.locator('[data-hint]').textContent(), /attends most/);
  await page.locator('#toy-tok summary').click();
  await page.getByRole('textbox', { name: 'Text to tokenize' }).fill('one two three');
  assert.equal(await page.locator('[data-tok-n]').textContent(), '3');
  await noPageOverflow(page);
}));

test('deep link, search shortcuts and focus, writing and optional APIs', () => withPage({
  viewport: { width: 390, height: 860 },
  activity: false,
  repositories: false,
}, async page => {
  await page.goto(`${base}/#writing/rlforge`);
  const filter = page.getByRole('button', { name: 'RLForge', exact: true, pressed: true });
  await filter.waitFor();
  const dates = await page.locator('.article-row time').evaluateAll(times => times.map(time => time.dateTime));
  assert.ok(dates.length > 1);
  assert.deepEqual(dates, [...dates].sort());
  assert.equal(await page.locator('.reading-series h3').allTextContents().then(x => x.join(',')), 'RLForge');
  await page.waitForURL('**/writing/#writing/rlforge');
  assert.equal(await page.locator('[data-series-companions] a:visible').count(), 2);
  await page.waitForFunction(() => document.activeElement.id === 'writing-title');
  assert.equal(await page.locator('#writing').evaluate(section => getComputedStyle(section).outlineStyle), 'none');

  const search = page.getByRole('button', { name: /^Search/ });
  const input = page.getByRole('combobox', { name: 'Search the site' });
  await search.focus();
  await page.keyboard.press('Control+k');
  await input.waitFor();
  await page.keyboard.press('ArrowDown');
  assert.equal(await input.getAttribute('aria-activedescendant'), 'cmdk-option-1');
  await page.keyboard.press('Escape');
  assert.equal(await search.evaluate(button => button === document.activeElement), true);
  await page.keyboard.press('/');
  await input.fill('github activity');
  await page.keyboard.press('Enter');
  await page.waitForURL('**/#contrib');
  const calendarTitle = page.getByRole('heading', { name: 'GitHub activity' });
  await calendarTitle.waitFor();
  await page.getByText('Calendar temporarily unavailable.', { exact: false }).waitFor();
  await page.locator('#contrib').getByRole('link', { name: 'View on GitHub' }).waitFor();

  await search.click();
  await input.fill('RLForge series');
  await page.getByRole('option', { name: /RLForge series/ }).click();
  await page.waitForURL('**/#writing/rlforge');
  await filter.waitFor();
  await page.goto(base);
  await page.locator('#now').getByText('Fixture track', { exact: true }).waitFor();
  await page.getByText('42 visitors', { exact: true }).waitFor();
  assert.equal(await page.locator('[data-last-push]').isVisible(), false);
  await page.goto(`${base}/#open-source`);
  await page.getByRole('list', { name: 'Merged pull requests' }).waitFor();
  assert.equal(await page.locator('[data-pr-count]').textContent(), `/ ${savedPulls.length} merged`);

  await page.goto(`${base}/#toy-tok`);
  const tokenizer = page.getByRole('textbox', { name: 'Text to tokenize' });
  await tokenizer.fill('slash');
  await tokenizer.press('/');
  assert.equal(await page.locator('#cmdk').isVisible(), false);
  assert.equal(await tokenizer.inputValue(), 'slash/');
}));

test('Open Source shows the saved merges and expands all PRs when GitHub is rate-limited', () => withPage({
  viewport: { width: 390, height: 900 },
}, async page => {
  await page.goto(`${base}/#open-source`);
  const lastPush = page.locator('#open-source [data-last-push]');
  await lastPush.waitFor();
  assert.equal(await lastPush.getAttribute('href'), 'https://github.com/TryingtobeingNikhil/RLForge');
  assert.match(await lastPush.textContent(), /Last push/);
  const recent = page.getByRole('list', { name: 'Merged pull requests' });
  await recent.waitFor();
  assert.equal(await recent.getByRole('link').count(), 5);
  const first = savedPulls[0];
  assert.equal(await recent.getByRole('link').first().getAttribute('href'), `https://github.com/${first.repository}/pull/${first.number}`);
  await recent.getByRole('img', { name: `${first.additions} lines added, ${first.deletions} lines deleted` }).first().waitFor();
  await recent.locator('img').first().evaluate(image => image.decode());
  const more = page.getByRole('button', { name: `Show all ${savedPulls.length}` });
  await more.click();
  assert.equal(await recent.getByRole('link').count(), savedPulls.length);
  const fewer = page.getByRole('button', { name: 'Show fewer' });
  assert.equal(await fewer.getAttribute('aria-expanded'), 'true');
  await fewer.click();
  assert.equal(await recent.getByRole('link').count(), 5);
  assert.equal(await page.locator('#open-source').getByRole('link', { name: 'Python' }).locator('img').getAttribute('src'), '/assets/images/marks/python.svg');
  const rasen = page.locator('#rasen-ai .role__badge img');
  await rasen.evaluate(image => image.decode());
  assert.equal(await rasen.getAttribute('src'), '/assets/images/marks/rasen.png');
  assert.equal(await rasen.evaluate(image => getComputedStyle(image).filter), 'none');
  await page.locator('#open-source').getByRole('link', { name: 'C++20' }).click();
  await page.waitForURL('**/projects/#rlforge');
  await page.locator('#rlforge').getByRole('link', { name: 'Live demo' }).waitFor();
  await page.locator('[data-repo-stars="vLLM_Inference_Engine"]').getByText('108').waitFor();
  await noPageOverflow(page);
}));

test('Open Source adds new public merges and their diff counts to the local snapshot', () => withPage({
  mergedPull: {
    repository_url: 'https://api.github.com/repos/TrenTorch/TrenTorch',
    number: 10000,
    title: 'Add a newly merged PR',
    pull_request: { merged_at: new Date(Date.parse(savedPulls[0].mergedAt) + 86400000).toISOString() },
  },
}, async page => {
  await page.goto(`${base}/#open-source`);
  const list = page.getByRole('list', { name: 'Merged pull requests' });
  await list.getByRole('img', { name: '22 lines added, 3 lines deleted' }).first().waitFor();
  assert.equal(await list.getByRole('link').first().getAttribute('href'), 'https://github.com/TrenTorch/TrenTorch/pull/10000');
  assert.equal(await page.locator('[data-pr-count]').textContent(), `/ ${savedPulls.length + 1} merged`);
}));

test('footer koi draw under reduced motion and respond to both keyboard and touch', () => withPage({
  viewport: { width: 390, height: 860 },
  reducedMotion: 'reduce',
  hasTouch: true,
}, async page => {
  await page.goto(base);
  const logo = page.locator('.site-name .site-mascot');
  assert.equal(await logo.getAttribute('src'), '/assets/images/paper/buddy-pixel-base.png?v=5');
  await logo.evaluate(image => image.decode());
  const canvas = page.getByRole('img', { name: 'Koi swimming in a garden stream' });
  await canvas.scrollIntoViewIfNeeded();
  const feed = page.getByRole('button', { name: 'Feed koi' });
  await page.waitForFunction(() => !document.querySelector('[data-pond-feed]').disabled &&
    document.querySelector('[data-pond]').dataset.koiArtwork === 'painted');
  const still = await canvas.evaluate(element => element.toDataURL());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await canvas.evaluate(element => element.toDataURL()), still);
  await feed.press('Enter');
  assert.notEqual(await canvas.evaluate(element => element.toDataURL()), still);
  const fed = await canvas.evaluate(element => element.toDataURL());
  await canvas.tap();
  assert.notEqual(await canvas.evaluate(element => element.toDataURL()), fed);
  assert.equal(await page.locator('[data-pond]').getByRole('button').count(), 1);
  assert.equal(await page.locator('.pond-buddy').getAttribute('data-pose'), 'rest');
  await noPageOverflow(page);
}));

test('the keeper watches a visitor feed the koi and yields the next throw', () => withPage({
  viewport: { width: 390, height: 844 }, hasTouch: true,
}, async page => {
  await page.clock.install();
  await page.goto(base);
  const keeper = page.locator('.pond-buddy');
  const water = page.locator('[data-pond] canvas');
  await water.scrollIntoViewIfNeeded();
  await page.locator('.pond-buddy[data-buddy-playing]').waitFor();
  const start = await keeper.boundingBox();
  const position = () => keeper.locator('img').evaluate(img => getComputedStyle(img).objectPosition);
  const rest = await position();
  await water.tap();
  await page.clock.runFor(300);
  assert.equal(await keeper.getAttribute('data-pose'), 'lean');
  assert.notEqual(await position(), rest);
  assert.deepEqual(await keeper.boundingBox(), start);
  await page.clock.runFor(4500);
  assert.equal(await page.locator('[data-pond]').getAttribute('data-buddy-last-toss'), null);
  await page.getByRole('button', { name: 'Feed koi' }).press('Enter');
  await page.clock.runFor(300);
  assert.equal(await keeper.getAttribute('data-pose'), 'lean');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('[data-pond-motion="reduced"]').waitFor();
  assert.equal(await position(), rest);
}));

test('the signature glances at one passing meteor and releases the pose', () => withPage({
  viewport: { width: 390, height: 844 },
}, async page => {
  await page.clock.install();
  // Shortest meteor interval and duration, leaving the actual sky clock in control.
  await page.addInitScript(() => { Math.random = () => 0; });
  await page.goto(base);
  await page.locator('[data-night-cover][data-moving="true"]').waitFor();
  const face = page.locator('.mascot-frame');
  const glance = () => face.evaluate(el => getComputedStyle(el, '::after').opacity);
  const box = await face.boundingBox();
  await page.clock.runFor(5450);
  assert.equal(await glance(), '1');
  assert.deepEqual(await face.boundingBox(), box);
  await page.clock.runFor(1100);
  assert.equal(await glance(), '0');
  await page.clock.runFor(5000);
  assert.equal(await glance(), '0');
}));

test('the koi pond keeps swimming indefinitely while visible and can still be fed', () => withPage({}, async page => {
  await page.clock.install();
  await page.goto(base);
  const water = page.locator('[data-pond] canvas');
  await water.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector('[data-pond-feed]').disabled &&
    document.querySelector('[data-pond]').dataset.koiArtwork === 'painted');
  const before = await water.evaluate(canvas => canvas.toDataURL());
  await page.clock.runFor(150);
  assert.ok(await water.evaluate((canvas, previous) => canvas.toDataURL() !== previous, before));
  await page.clock.fastForward(15000);
  const afterTimeout = await water.evaluate(canvas => canvas.toDataURL());
  await page.clock.runFor(150);
  assert.notEqual(await water.evaluate(canvas => canvas.toDataURL()), afterTimeout);
  assert.equal(await page.locator('[data-pond]').getAttribute('data-pond-motion'), 'swimming');
  const beforeFeed = await water.evaluate(canvas => canvas.toDataURL());
  await page.getByRole('button', { name: 'Feed koi' }).press('Enter');
  await page.clock.runFor(150);
  assert.notEqual(await water.evaluate(canvas => canvas.toDataURL()), beforeFeed);
  await page.locator('.site-header').scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('[data-pond]').dataset.pondMotion === 'paused');
  const paused = await water.evaluate(canvas => canvas.toDataURL());
  await page.clock.runFor(150);
  assert.equal(await water.evaluate(canvas => canvas.toDataURL()), paused);
  await water.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('[data-pond]').dataset.pondMotion === 'swimming');
  await page.clock.runFor(150);
  assert.notEqual(await water.evaluate(canvas => canvas.toDataURL()), paused);
}));

test('the settled pond repaints for light and dark themes', () => withPage({
  reducedMotion: 'reduce',
}, async page => {
  await page.goto(base);
  const pond = page.locator('[data-pond] canvas');
  await pond.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector('[data-pond-feed]').disabled &&
    document.querySelector('[data-pond]').dataset.koiArtwork === 'painted');
  const sample = canvas => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let transparent = 0, painted = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] === 0) transparent++;
      else painted++;
    }
    return { transparent, painted, image: canvas.toDataURL() };
  };
  const dark = await pond.evaluate(sample);
  assert.ok(dark.transparent > dark.painted && dark.painted > 0);
  await page.getByRole('button', { name: 'Switch to light theme' }).click();
  const light = await pond.evaluate(sample);
  assert.ok(light.transparent > light.painted && light.painted > 0);
  assert.notEqual(light.image, dark.image);
  await page.getByRole('button', { name: 'Switch to dark theme' }).click();
  assert.equal((await pond.evaluate(sample)).image, dark.image);
}));

test('a quote below Spotify can be shuffled without repeating the current quote', () => withPage({
  viewport: { width: 390, height: 844 },
}, async page => {
  await page.goto(base);
  const quote = page.getByRole('complementary', { name: 'Random quote' });
  const shuffle = quote.getByRole('button', { name: 'Shuffle quote' });
  await shuffle.waitFor();
  const { y } = await quote.boundingBox();
  const spotify = await page.locator('#spotify').boundingBox();
  assert.ok(y >= spotify.y + spotify.height);
  const previous = await quote.locator('blockquote').innerText();
  await shuffle.press('Enter');
  assert.notEqual(await quote.locator('blockquote').innerText(), previous);
  await noPageOverflow(page);
}));

test('contributions support keyboard, touch, and cached data', () => withPage({
  viewport: { width: 390, height: 860 },
  hasTouch: true,
}, async page => {
  await page.goto(`${base}/#contrib`);
  const selected = page.locator('[data-day][tabindex="0"]');
  await selected.waitFor();
  await selected.focus();
  await page.keyboard.press('Home');
  assert.match(await page.locator('[data-contrib-day]').textContent(), /Dec 25, 2025/);
  await page.keyboard.press('ArrowDown');
  assert.match(await page.locator('[data-contrib-day]').textContent(), /1 contribution$/);
  await page.keyboard.press('End');
  assert.match(await page.locator('[data-contrib-day]').textContent(), /Dec 24, 2026/);
  await page.locator('[data-day="363"]').tap();
  assert.equal(await selected.getAttribute('data-day'), '363');
  await page.reload();
  await selected.waitFor();
  await page.waitForFunction(() => document.querySelector('.contrib__scroll').scrollLeft > 0);
  await noPageOverflow(page);
}));

test('featured links open Building and Writing from the intro', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(base);
  const featured = page.getByRole('region', { name: 'Explore the portfolio' });
  const profile = await page.locator('#about').boundingBox();
  const highlights = await page.locator('#highlights').boundingBox();
  const now = await page.locator('#now').boundingBox();
  assert.ok(profile.y < highlights.y && highlights.y < now.y);
  await featured.getByRole('link', { name: /^PageServe/ }).click();
  await page.waitForURL('**/projects/#pageserve');
  await page.locator('#pageserve .benchmarks').waitFor();
  await page.goto(base);
  await page.getByRole('button', { name: '30 seconds', exact: true }).click();
  await featured.getByRole('link', { name: /^The echo problem/ }).click();
  await page.waitForURL('**/writing/#writing/rlforge');
  await page.locator('#series-rlforge .article-row').first().waitFor();
  await noPageOverflow(page);
}));

test('Writing leads with the latest note and keeps a directly browsable archive', () => withPage({}, async page => {
  await page.goto(`${base}/writing/`);
  const latest = page.locator('[data-latest]');
  await latest.getByRole('link', { name: 'The echo problem' }).waitFor();
  await latest.getByText('RLForge', { exact: true }).waitFor();
  await latest.getByText(/Part 6 of the RLForge build-along/).waitFor();
  const archive = page.locator('#writing-list .article-row:visible');
  const total = await archive.count();
  assert.ok(total >= 19);
  await page.getByRole('button', { name: 'Inference engine', exact: true }).click();
  await page.waitForURL('**/writing/#writing/inference-engine');
  assert.ok((await archive.count()) < total);
  await page.locator('#series-inference-engine').waitFor();
  assert.equal(await latest.isVisible(), false);
  assert.equal(await archive.first().locator('strong').textContent(), 'Why the naive way breaks');
  await page.goBack();
  await latest.getByRole('link', { name: 'The echo problem' }).waitFor();
  assert.equal(await archive.count(), total);
}));

test('writing merges published entries and the private flow handles invalid and valid authorization', () => withPage({
  published: [{ id: 'initial', title: 'Existing published entry', series: 'Fixture essay', date: '2026-12-15', url: 'https://example.com/existing' }],
}, async page => {
  await page.goto(base);
  const writing = page.locator('#writing');
  const featuredWriting = page.getByRole('region', { name: 'Explore the portfolio' });
  await featuredWriting.getByRole('link', { name: /^Existing published entry/ }).click();
  await page.waitForURL('**/writing/#writing/fixture-essay');
  await writing.getByRole('link', { name: 'Existing published entry' }).waitFor();
  await page.getByRole('button', { name: 'All series' }).click();
  assert.ok(await page.locator('.article-row:visible').count() > 3);
  await page.goto(`${base}/#publish`);
  const dialog = page.getByRole('dialog', { name: 'Unlock publishing' });
  const token = dialog.getByLabel('Admin token');
  await token.fill('wrong-fixture');
  await dialog.getByRole('button', { name: 'Unlock', exact: true }).click();
  await dialog.getByText(/401|wrong admin token/i).waitFor();
  await token.fill('portfolio-fixture');
  await dialog.getByRole('button', { name: 'Unlock', exact: true }).click();

  const add = page.getByRole('dialog', { name: 'Add an article' });
  await add.getByLabel('Link', { exact: true }).fill('https://example.com/test-article');
  await add.getByLabel('Headline').fill('Fixture publish headline');
  await add.getByLabel('Series', { exact: true }).selectOption('RLForge');
  await add.getByLabel('Date', { exact: true }).fill('2026-12-24');
  await add.getByRole('button', { name: 'Publish', exact: true }).click();
  await add.getByText('“Fixture publish headline” is live on the site.').waitFor();
  await add.locator('[data-id="fixture-article"]').getByRole('button', { name: 'Edit', exact: true }).click();
  const edit = page.getByRole('dialog', { name: 'Edit article' });
  await edit.getByLabel('Headline').fill('Fixture edited headline');
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await add.getByText('Saved. The site is updated.').waitFor();
  await add.getByRole('button', { name: 'Close publishing' }).click();
  await writing.getByRole('link', { name: 'Fixture edited headline', exact: true }).waitFor();
  await page.goto(base);
  await featuredWriting.getByRole('link', { name: /^Fixture edited headline/ }).waitFor();
}));

test('projects, build notes, and lab demos link back to each other', () => withPage({}, async page => {
  await page.goto(`${base}/projects/#pageserve`);
  await page.locator('#pageserve').getByRole('link', { name: 'Build notes' }).click();
  await page.waitForURL('**/writing/#writing/inference-engine');
  await page.getByRole('link', { name: 'Try the KV cache' }).click();
  await page.waitForURL('**/lab/#kv-viz');
  const demo = page.locator('#kv-viz');
  await demo.getByRole('button', { name: 'Step', exact: true }).waitFor();
  await demo.getByRole('link', { name: 'PageServe' }).click();
  await page.waitForURL('**/projects/#pageserve');
  await page.locator('#pageserve').getByRole('link', { name: 'Build notes' }).waitFor();
}));

test('paper index replaces Ask and reaches content on other pages', () => withPage({}, async page => {
  await page.goto(`${base}/writing/`);
  await page.keyboard.press('/');
  await page.getByRole('combobox', { name: 'Search the site' }).fill('CodeLens');
  await page.getByRole('option', { name: /^CodeLens,/ }).click();
  await page.waitForURL('**/projects/#wx-codelens');
  assert.equal(await page.locator('#wx-codelens').evaluate(details => details.open), true);

  await page.goto(`${base}/lab/#ask`);
  assert.equal(await page.locator('[data-ask-form]').count(), 0);
  await page.keyboard.press('/');
  const paperIndex = page.locator('#cmdk');
  await paperIndex.getByRole('heading', { name: 'Index' }).waitFor();
  await page.getByRole('combobox', { name: 'Search the site' }).fill('experience');
  await page.getByRole('option', { name: /^Work,/ }).click();
  await page.waitForURL('**/work/#experience');
  await page.keyboard.press('/');
  await page.getByRole('combobox', { name: 'Search the site' }).fill('koi pond');
  await page.getByRole('option', { name: /^Koi pond,/ }).click();
  await page.waitForURL('**/#koi-pond');
  await page.locator('[data-pond-motion="swimming"]').waitFor();

}));

test('the profile cover has a ridgeline and recurring meteors without playback controls', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(base);
  const cover = page.locator('[data-night-cover]');
  await page.locator('[data-night-cover][data-moving="true"]').waitFor();
  const engraving = cover.locator('.night-cover__engraving');
  await engraving.evaluate(image => image.decode());
  assert.ok(await engraving.evaluate(image => image.naturalWidth > 1000));
  const illustration = await engraving.boundingBox();
  const banner = await cover.boundingBox();
  assert.ok(Math.abs(illustration.height - banner.height) < 1);
  assert.ok(await cover.locator('canvas').evaluate(canvas => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    return data.some((value, i) => i % 4 === 3 && value === 0);
  }));
  assert.equal(await cover.locator('button').count(), 0);
  assert.equal(await cover.locator('.night-cover__mist').count(),2);
  assert.ok(['dawn','day','dusk','night'].includes(await cover.getAttribute('data-sky-phase')));
  assert.equal(await cover.locator('.night-cover__mist').first().evaluate(layer=>getComputedStyle(layer).animationPlayState),'running');
  await page.getByText('always maintaining the eye contact with that single block of code like we have beef', { exact: true }).waitFor();
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await page.locator('[data-night-cover][data-moving="false"]').waitFor({ state: 'attached' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.footer-top').click();
  await page.waitForURL('**/#top');
  assert.equal(await cover.getAttribute('data-moving'), 'false');
  assert.equal(await cover.locator('.night-cover__mist').first().evaluate(layer => layer.getAnimations().length), 0);
  await noPageOverflow(page);
}));

test('the four project marks load and the cache preview opens', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(`${base}/#projects`);
  for (const project of ['HiveMind', 'CodeLens', 'Vectorless RAG', 'PEGASUS + LoRA']) {
    const card = page.locator('#works').locator('summary').filter({ hasText: project });
    await card.locator('img.archive-mark').evaluate(image => image.decode());
  }
  await page.goto(`${base}/lab/`);
  const demo = page.locator('#kv-viz');
  await demo.locator('summary').getByText('Try the paged KV cache').click();
  assert.ok(await demo.evaluate(element => element.open));
}));

test('the short view leads to the work highlights, ambassador role, and maintainer feature', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(base);
  await page.getByRole('button', { name: '30 seconds' }).click();
  const highlights = page.getByRole('region', { name: 'Explore the portfolio' });
  await highlights.getByRole('link', { name: /780 tokens/ }).waitFor();
  await highlights.getByRole('link', { name: /148 cases/ }).waitFor();
  await highlights.getByRole('link', { name: 'GMI Cloud ambassador' }).click();
  await page.waitForURL('**/work/#community');
  const community = page.getByRole('region', { name: 'Community' });
  const ambassador = community.getByRole('link', { name: /GMI Cloud.*Ambassador/ });
  assert.equal(await ambassador.getAttribute('href'), 'https://x.com/gmi_cloud');
  assert.equal(await ambassador.locator('img').getAttribute('src'), '/assets/images/marks/gmi-cloud.png');
  await ambassador.locator('img').evaluate(image => image.decode());

  await page.goBack();
  await highlights.getByRole('link', { name: 'TrenTorch maintainer' }).click();
  await page.waitForURL('**/work/#open-source');
  const openSource = page.getByRole('region', { name: /^Open source/ });
  const maintainer = openSource.getByText('Maintainer', { exact: true });
  await maintainer.waitFor();
  assert.equal(await openSource.getByRole('link', { name: 'TrenTorch website' }).getAttribute('href'), 'https://trentorch.com/');
  assert.equal(await openSource.getByRole('link', { name: 'TrenTorch repository' }).getAttribute('href'), 'https://github.com/TrenTorch/TrenTorch');
  assert.ok((await maintainer.boundingBox()).y < (await openSource.getByRole('list', { name: 'Merged pull requests' }).boundingBox()).y);
  await noPageOverflow(page);
}));

test('TrenTorch program details open from Work and the Open Source card', () => withPage({
  viewport: { width: 320, height: 850 },
}, async page => {
  await page.goto(`${base}/#experience`);
  const work = page.getByRole('region', { name: 'Experience' });
  const programs = work.locator('details').filter({ hasText: 'Vercel × Sarvam AI × TrenTorch.com' });
  const summary = programs.locator('summary');
  assert.match(await summary.textContent(), /Maintainer/);
  assert.equal(await programs.evaluate(details => details.open), false);
  await summary.press('Enter');
  const vercel = programs.getByRole('link', { name: 'Vercel Open Source Program' });
  const sarvam = programs.getByRole('link', { name: 'Sarvam Startup Program' });
  await vercel.waitFor();
  assert.equal(await vercel.getAttribute('href'), 'https://vercel.com/open-source-program');
  assert.equal(await sarvam.getAttribute('href'), 'https://www.sarvam.ai/startup-program');
  assert.equal(await programs.getByRole('link', { name: 'TrenTorch.com' }).getAttribute('href'), 'https://trentorch.com/');
  await programs.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode())));
  await summary.press('Enter');
  assert.equal(await programs.evaluate(details => details.open), false);
  await page.getByRole('link', { name: 'TrenTorch programs', exact: true }).click();
  await page.waitForURL('**/#trentorch-programs');
  await vercel.waitFor();
  await noPageOverflow(page);
}));

test('Right now restores the time-based jokes and Spotify artwork in the short view', () => withPage({
  viewport: { width: 390, height: 850 },
  spotifyTrack: {
    playing: true,
    title: 'Fixture track',
    artist: 'Fixture artist',
    url: 'https://open.spotify.com/track/fixture',
    art: 'https://i.scdn.co/image/portfolio-fixture',
  },
}, async page => {
  await page.clock.install({ time: new Date('2026-12-25T16:58:50+05:30') });
  await page.goto(base);
  await page.getByRole('button', { name: '30 seconds' }).click();
  await page.getByRole('navigation', { name: 'Profile links' }).getByRole('link', { name: 'Right now' }).click();
  await page.waitForURL('**/#now');
  const now = page.getByRole('region', { name: 'Right now' });
  await now.getByRole('heading', { name: 'In class, or pretending to be while building' }).waitFor();
  assert.equal(await now.locator('[data-last-push]').count(), 0);
  const spotify = now.getByRole('link', { name: /Spotify.*Now playing.*Fixture track.*Fixture artist/ });
  assert.equal(await spotify.getAttribute('href'), 'https://open.spotify.com/track/fixture');
  assert.equal(await spotify.locator('.now__meter').isVisible(), true);
  await spotify.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('.now__spotify')?.dataset.ambientMotion === 'playing');
  const bars = await spotify.locator('.now__meter i').evaluateAll(elements => elements.map(bar => {
    const style = getComputedStyle(bar);
    return [style.animationIterationCount,style.animationPlayState,style.animationDuration];
  }));
  assert.equal(bars.length,3);
  assert.ok(bars.every(([count,state]) => count === 'infinite' && state === 'running'));
  assert.equal(new Set(bars.map(bar => bar[2])).size,3);

  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await spotify.locator('.now__meter i').first().evaluate(bar => getComputedStyle(bar).animationName), 'none');
  const art = spotify.locator('img');
  await art.waitFor();
  await art.evaluate(image => image.decode());
  await page.clock.fastForward(90000);
  await now.getByRole('heading', { name: 'Building something', exact: true }).waitFor();
  await now.getByText('Good time to say hi', { exact: true }).waitFor();
  await noPageOverflow(page);
}));

test('Right now stays visible when Spotify is unavailable', () => withPage({
  spotifyTrack: null,
}, async page => {
  const attempt = page.waitForResponse('**/api/now-playing');
  await page.goto(`${base}/#now`);
  assert.equal((await attempt).status(), 503);
  const now = page.getByRole('region', { name: 'Right now' });
  await now.locator('[data-now-mood]').waitFor();
  await now.getByRole('link', { name: /Spotify.*Track unavailable/ }).waitFor();
  assert.equal(await now.locator('.now__meter').isVisible(), false);
}));

test('section rules draw once and the project highlight follows a pointer', () => withPage({}, async page => {
  await page.goto(`${base}/projects/`);
  const projects = page.locator('#projects');
  await projects.evaluate(section => section.scrollIntoView());
  assert.ok(await projects.evaluate(async section => {
    const heading = section.querySelector('h2');
    const fonts = await document.fonts.load('700 38px "Folio Text"');
    return getComputedStyle(heading).fontFamily.includes('Folio Text') && fonts.some(font => font.status === 'loaded');
  }));
  const folios = projects.locator('.feature > .project__summary');
  assert.equal(await folios.locator('img[src*="/assets/video/"]').count(), 0);
  assert.deepEqual(await folios.locator('.feature__fact strong').allTextContents(), ['780 tokens/s', '148 tests']);
  const first = await folios.first().boundingBox();
  const second = await folios.last().boundingBox();
  assert.ok(second.y >= first.y + first.height);
  await page.locator('#projects[data-section-entered]').waitFor();
  assert.equal(await projects.evaluate(section => getComputedStyle(section, '::before').animationName), 'chapter-line');
  const card = projects.locator('#pageserve > .project__summary');
  await card.hover({ position: { x: 40, y: 36 } });
  await page.waitForFunction(() => document.querySelector('#pageserve > .project__summary').style.getPropertyValue('--spot-x') === '40px');
  await card.hover({ position: { x: 101, y: 57 } });
  await page.waitForFunction(() => document.querySelector('#pageserve > .project__summary').style.getPropertyValue('--spot-x') === '101px');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await projects.evaluate(section => getComputedStyle(section, '::before').animationName), 'none');
  assert.equal(await card.evaluate(summary => getComputedStyle(summary, '::after').content), 'none');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`${base}/lab/`);
  const cache = page.locator('#kv-viz summary');
  const token = cache.locator('.project-demo__tokens i').first();
  await cache.hover();
  assert.equal(await token.evaluate(element => getComputedStyle(element).animationName), 'cache-send');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await token.evaluate(element => getComputedStyle(element).animationName), 'none');
}));

test('the profile switch moves its indicator with keyboard selection and respects reduced motion', () => withPage({}, async page => {
  await page.goto(base);
  const group = page.getByRole('group', { name: 'Portfolio view' });
  const full = group.getByRole('button', { name: 'everything' });
  const quick = group.getByRole('button', { name: '30 seconds' });
  await full.waitFor();
  const indicator = () => group.evaluate(element => getComputedStyle(element, '::before').transform);
  const fullPosition = await indicator();
  await quick.press('Enter');
  await group.evaluate(async element => {
    await Promise.all(element.getAnimations({ subtree: true }).map(animation => animation.finished));
  });
  assert.notEqual(await indicator(), fullPosition);
  assert.equal(await quick.getAttribute('aria-pressed'), 'true');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await full.press('Enter');
  assert.equal(await full.getAttribute('aria-pressed'), 'true');
  assert.ok(await group.evaluate(element => parseFloat(getComputedStyle(element, '::before').transitionDuration) < .01));
}));

test('the printed Find control supports mouse, keyboard shortcuts and escape focus return', () => withPage({
  viewport: { width: 768, height: 850 },
}, async page => {
  await page.goto(base);
  const search = page.getByRole('button', { name: 'Search the site' });
  await search.waitFor();
  assert.equal(await page.locator('header [data-cmdk]').count(), 1);
  await search.click();
  const input = page.getByRole('combobox', { name: 'Search the site' });
  await input.fill('PageServe');
  await page.getByRole('option', { name: /^PageServe,/ }).waitFor();
  await page.keyboard.press('Escape');
  assert.ok(await search.evaluate(button => button === document.activeElement));
  await page.keyboard.press('/');
  await input.fill('PageServe');
  await page.getByRole('option', { name: /^PageServe,/ }).click();
  await page.waitForURL('**/projects/pageserve/');
  await noPageOverflow(page);
}));

test('the mobile search button opens search without the animated hint', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(base);
  const button = page.getByRole('button', { name: 'Search the site' });
  await button.waitFor();
  assert.equal(await page.locator('[data-search-hint]').isVisible(), false);
  await button.click();
  await page.getByRole('combobox', { name: 'Search the site' }).waitFor();
}));

test('the share preview has descriptive metadata and a matching local image', () => withPage({
  javaScriptEnabled: false,
}, async page => {
  await page.goto(base);
  const image = new URL(await page.locator('meta[property="og:image"]').getAttribute('content'));
  assert.equal(image.protocol, 'https:');
  assert.equal(image.pathname, '/assets/images/og.png');
  assert.match(await page.locator('meta[property="og:image:alt"]').getAttribute('content'), /Nikhil Mourya.*painted koi.*cherry blossoms/);
  assert.equal(await page.locator('meta[name="twitter:card"]').getAttribute('content'), 'summary_large_image');
  await page.goto(new URL(image.pathname + image.search, base).href);
  assert.deepEqual(await page.locator('img').evaluate(img => [img.naturalWidth, img.naturalHeight]), [1200, 630]);
}));

test('the theme sweep grows from the toggle in both directions and respects reduced motion', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(base);
  const theme = page.locator('[data-theme-toggle]');
  await theme.press('Enter');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light' &&
    getComputedStyle(document.documentElement, '::view-transition-new(root)').animationName === 'theme-sweep');
  const originMatches = await theme.evaluate(button => {
    const bounds = button.getBoundingClientRect();
    const mask = getComputedStyle(document.documentElement, '::view-transition-new(root)').maskImage;
    return mask.includes(`at ${bounds.left + bounds.width / 2}px ${bounds.top + bounds.height / 2}px`);
  });
  assert.ok(originMatches);
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-theme-sweep'));
  await theme.click();
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark' &&
    getComputedStyle(document.documentElement, '::view-transition-new(root)').animationName === 'theme-sweep');
  await page.waitForFunction(() => !document.documentElement.hasAttribute('data-theme-sweep'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await theme.press('Enter');
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
  assert.equal(await page.locator('html').getAttribute('data-theme-sweep'), null);
}));

test('theme persists, icon links work, copy confirms, and 404 links route home', () => withPage({
  permissions: ['clipboard-read', 'clipboard-write'],
}, async page => {
  await page.goto(base);
  const theme = page.getByRole('button', { name: 'Switch to light theme' });
  await theme.focus();
  assert.equal(await theme.evaluate(button => getComputedStyle(button).outlineStyle), 'solid');
  await page.keyboard.press('Enter');
  await page.reload();
  await page.getByRole('button', { name: 'Switch to dark theme' }).waitFor();
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
  const contact = page.getByRole('navigation', { name: 'Contact and social links' });
  assert.equal(await contact.getByRole('link', { name: 'DevPath' }).count(), 0);
  const email = contact.getByRole('link', { name: 'Email Nikhil' });
  assert.match(await email.getAttribute('href'), /^mailto:/);
  assert.equal(await contact.getByRole('link', { name: 'Instagram' }).textContent(), '');
  await contact.getByRole('button', { name: 'Copy email' }).click();
  await page.getByText('Email address copied.', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'tsmftxnikhil14@gmail.com');
  await page.goto(`${base}/404.html`);
  await page.getByRole('heading', { name: 'A missing page' }).waitFor();
  await page.getByRole('link', { name: 'Writing', exact: true }).click();
  await page.getByRole('heading', { name: 'Writing', exact: true }).waitFor();
}));

test('archive pages, article links, and native disclosures work with JavaScript disabled', () => withPage({
  javaScriptEnabled: false,
}, async page => {
  await page.goto(base);
  const featured = page.getByRole('region', { name: 'Explore the portfolio' });
  await featured.getByRole('link', { name: /The echo problem.*RLForge/ }).click();
  await page.waitForURL('**/writing/#writing/rlforge');
  await page.locator('#writing .latest__title').waitFor();
  assert.ok(await page.locator('.article-row, .latest__title').count() >= 20);
  await page.getByRole('navigation', { name: 'Portfolio' }).getByRole('link', { name: 'Projects' }).click();
  await page.locator('#rlforge > .project__summary').click();
  await page.getByRole('link', { name: 'Backward-pass demo' }).click();
  await page.waitForURL('**/lab/#backward-pass');
  await page.locator('#backward-pass summary').waitFor();
  await page.getByRole('navigation', { name: 'Portfolio' }).getByRole('link', { name: 'Work' }).click();
  await page.getByRole('heading', { name: 'Work', exact: true }).waitFor();
}));

test('loose scraps and postcard work on a narrow touchscreen; postcard downloads a PNG', () => withPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
  reducedMotion: 'reduce',
}, async page => {
  await page.goto(base);
  const pocket = page.locator('#scrapbook');
  await pocket.locator('summary').click();
  assert.equal(await pocket.getAttribute('open'), '');
  await pocket.getByRole('link', { name: 'Leave a note' }).click();
  const card = page.locator('#postcard');
  assert.equal(await card.getAttribute('open'), '');
  await card.getByLabel('Your message').fill('A little hello from the pond.');
  const download = page.waitForEvent('download');
  await card.getByRole('button', { name: /Save postcard/ }).click();
  const file = await download;
  assert.equal(file.suggestedFilename(), 'a-little-postcard.png');
  const png = readFileSync(await file.path());
  assert.deepEqual([...png.subarray(0,8)], [137,80,78,71,13,10,26,10]);
  await noPageOverflow(page);
}));

test('reading bookmarks remain local and survive filters and reloads', () => withPage({}, async page => {
  await page.goto(base + '/writing/');
  const row = page.locator('#series-inference-engine li').first();
  const button = row.getByRole('button', { name: /Bookmark:/ });
  await button.click();
  assert.equal(await row.locator('[data-article-bookmark]').getAttribute('aria-pressed'), 'true');
  const pocket = page.locator('[data-reading-pocket]');
  await pocket.locator('summary').click();
  const saved = pocket.locator('[data-saved-articles] li');
  assert.equal(await saved.count(), 1);
  await page.getByRole('button', { name: 'RLForge', exact: true }).click();
  assert.equal(await saved.count(), 1);
  await page.reload();
  assert.equal(await saved.count(), 1);
  await saved.getByRole('button', { name: /Remove bookmark/ }).click();
  assert.equal(await saved.count(), 0);
  await noPageOverflow(page);
}));

test('the pond buddy lands a real toss and the remaining chapters stay uncluttered', () => withPage({}, async page => {
  await page.goto(base);
  const headerBuddy=page.locator('header .mascot-frame');
  await headerBuddy.waitFor();
  assert.equal(await page.locator('.footer-identity .mascot-frame').count(),0);
  assert.equal(await page.locator('[data-buddy-scene]').count(),1);
  assert.equal(await page.locator('.music-buddy,.sky-buddy').count(),0);
  await page.locator('#koi-pond').scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>document.querySelector('[data-pond]').dataset.fishingRod==='ready');
  await page.waitForFunction(()=>document.querySelector('[data-pond]').dataset.buddyLastToss,{},{timeout:16000});
  assert.ok(['food','pebble'].includes(await page.locator('[data-pond]').getAttribute('data-buddy-last-toss')));
  await page.goto(`${base}/projects/`);
  assert.equal(await page.locator('[data-buddy-scene],.buddy-skater,[data-skate-scene]').count(),0);
  await page.getByRole('heading',{name:'Featured builds'}).waitFor();
  await noPageOverflow(page);
  await page.goto(`${base}/writing/`);
  assert.equal(await page.locator('.writing-buddy,[data-writer-scene],[data-buddy-scene]').count(),0);
  await page.getByRole('heading',{name:'Build notes'}).waitFor();
  await page.goto(`${base}/lab/`);
  assert.equal(await page.locator('[data-buddy-scene],.buddy-vignette--lab,[data-scientist-scene]').count(),0);
  await page.getByRole('heading',{name:'Experiments'}).waitFor();
  await noPageOverflow(page);
}));

test('the ivory edition has its own celestial illustration and keeps the charcoal artwork',()=>withPage({reducedMotion:'reduce'},async page=>{
  await page.goto(base);
  const dark=page.locator('.night-cover__engraving'), light=page.locator('.night-cover__light-print');
  assert.equal(await dark.isVisible(),true);
  assert.equal(await light.isVisible(),false);
  await page.getByRole('button',{name:'Switch to light theme'}).click();
  await light.waitFor();
  await light.evaluate(image=>image.decode());
  assert.ok(await light.evaluate(image=>image.naturalWidth>1000));
  assert.equal(await dark.isVisible(),false);
  await noPageOverflow(page);
}));

test('pond paintings wait for the bank and load on approach', () => withPage({}, async (page, requests) => {
  await page.goto(base);
  const artwork = () => requests.filter(path => /\/(pond-ink|koi-paintings)\.webp$/.test(path));
  await page.waitForTimeout(250);
  assert.deepEqual(artwork(), []);
  await page.locator('[data-pond]').scrollIntoViewIfNeeded();
  await page.locator('[data-koi-artwork="painted"]').waitFor();
  assert.equal(new Set(artwork()).size, 2);
}));

test('project traces follow the printed examples without motion', () => withPage({
  viewport: { width: 360, height: 800 }, reducedMotion: 'reduce',
}, async page => {
  await page.goto(base + '/projects/');
  const cache = page.locator('.folio-plate--cache');
  const trace = cache.getByRole('button');
  for (const slot of [5, 2, 7]) {
    await trace.press('Enter');
    assert.equal(await cache.locator('.cache-slots [data-traced]').textContent(), String(slot));
    assert.match(await cache.getByRole('status').textContent(), new RegExp('slot ' + slot));
  }
  await trace.click();
  assert.equal(await cache.locator('[data-traced]').count(), 0);
  const gradient = page.locator('.folio-plate--grad');
  for (const term of ['1', '∂L / ∂z', '∂L / ∂w']) {
    await gradient.getByRole('button').click();
    assert.equal(await gradient.locator('.grad-back [data-traced]').textContent(), term);
  }
  await noPageOverflow(page);
}));

test('the reading pocket continues numbered series only', () => withPage({}, async page => {
  await page.goto(base + '/writing/');
  const series = page.locator('#series-inference-engine .article-row');
  const next = page.locator('[data-reading-next] a');
  for (const row of [series.first(), series.last(), page.locator('ul.article-list .article-row').first()]) {
    const item = await row.evaluate(a => ({ title: a.querySelector('strong').textContent, url: a.href }));
    await page.evaluate(last => localStorage.setItem('portfolio:reading-pocket:v1', JSON.stringify({ last })), item);
    await page.reload();
    await page.locator('[data-reading-resume]').waitFor();
    if (item.url === await series.first().getAttribute('href')) {
      assert.equal(await next.getAttribute('href'), await series.nth(1).getAttribute('href'));
      await page.getByRole('button', { name: 'RLForge', exact: true }).click();
      assert.ok(await next.isVisible());
      await page.getByRole('button', { name: 'All series' }).click();
    } else assert.equal(await next.isVisible(), false);
  }
}));

test('the closing notes lead from Work to the live pond', () => withPage({
  viewport: { width: 320, height: 680 }, reducedMotion: 'reduce',
}, async page => {
  await page.goto(base + '/work/');
  for (const destination of ['/projects/', '/writing/', '/lab/', '/#koi-pond']) {
    const next = page.locator('.next-chapter');
    assert.equal(await next.getAttribute('href'), destination);
    await next.scrollIntoViewIfNeeded();
    if (destination !== '/#koi-pond') {
      await page.waitForFunction(() => document.querySelector('.next-chapter img')?.naturalWidth > 0);
    }
    await next.press('Enter');
    await page.waitForURL(base + destination);
    await noPageOverflow(page);
  }
  await page.locator('[data-koi-artwork="painted"]').waitFor();
  assert.ok(await page.locator('[data-pond-feed]').isEnabled());
  assert.ok(await page.locator('.pond__art').evaluate(image => image.getBoundingClientRect().top < innerHeight));
}));

test('Lab pauses long runs offscreen and resumes without resetting', () => withPage({
  viewport: { width: 390, height: 640 },
}, async page => {
  await page.goto(base + '/lab/');
  for (const [id, control, output] of [
    ['toy-lr', '[data-run]', '[data-readout]'],
    ['spec', '[data-spec-run]', '[data-spec-out]'],
  ]) {
    const demo = page.locator('#' + id);
    await demo.locator('summary').click();
    await demo.locator(control).click();
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(220);
    const paused = await demo.locator(output).textContent();
    await page.waitForTimeout(540);
    assert.equal(await demo.locator(output).textContent(), paused);
    await demo.locator(output).scrollIntoViewIfNeeded();
    await page.waitForFunction(([selector, value]) => document.querySelector(selector).textContent !== value, [output, paused]);
    await demo.locator('summary').click();
  }
}));

test('profile links stay together on narrow touchscreens', () => withPage({
  hasTouch: true, viewport: { width: 320, height: 740 },
}, async page => {
  await page.goto(base);
  await page.evaluate(() => document.fonts.ready);
  for (const width of [320, 360, 601, 768, 1024]) {
    await page.setViewportSize({ width, height: 740 });
    const links = page.locator('.profile__links');
    assert.ok((await links.boundingBox()).height <= 48, 'wrapped at ' + width);
    assert.ok((await links.locator('.profile__social').first().boundingBox()).width >= 44);
    await noPageOverflow(page);
  }
}));

test('the printed mobile Writing page reserves its controls before modules arrive', () => withPage({
  viewport: { width: 390, height: 844 },
}, async page => {
  let release;
  const pending = new Promise(resolve => { release = resolve; });
  await page.route('**/assets/js/*.js*', async route => {
    await pending;
    await route.continue();
  });
  await page.goto(base + '/writing/', { waitUntil: 'commit' });
  const latest = page.locator('.latest__title');
  await latest.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const start = await latest.boundingBox();
  release();
  await page.locator('[data-reading-pocket]').waitFor();
  await page.getByRole('button', { name: 'All series' }).waitFor();
  await page.evaluate(() => document.fonts.ready);
  const ready = await latest.boundingBox();
  assert.ok(Math.abs(ready.y - start.y) < 2, 'the essay moved by ' + (ready.y - start.y) + 'px');
  assert.equal(ready.height, start.height);
}));

test('initial fragment navigation yields to a reader who has already focused a link', () => withPage({}, async page => {
  await page.addInitScript(() => {
    window.addEventListener('load', () => {
      requestAnimationFrame(() => document.querySelector('.site-name').focus());
    }, { once: true });
  });
  await page.goto(base + '/lab/#toy-tok');
  await page.locator('#toy-tok[open]').waitFor();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  assert.ok(await page.locator('.site-name').evaluate(link => link === document.activeElement));
}));
