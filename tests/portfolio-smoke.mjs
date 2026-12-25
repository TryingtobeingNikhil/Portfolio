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
      const { width, height } = img.getBoundingClientRect();
      const style = getComputedStyle(img);
      return style.objectFit === 'cover' && parseFloat(style.scale) > 1 && Math.abs(width - height) < 1;
    }));
    const frame = await portrait.evaluate(img => {
      const border = img.closest('.profile__avatar');
      const { width, height } = border.getBoundingClientRect();
      return { width, height, radius: parseFloat(getComputedStyle(border).borderTopLeftRadius) };
    });
    assert.ok(Math.abs(frame.width - frame.height) < 1 && frame.radius > 0 && frame.radius < frame.width / 2);
    assert.equal(requests.includes('/assets/images/portrait.jpg'), false);
    const banner = await page.locator('.night-cover').boundingBox();
    const avatar = await page.locator('.profile__avatar').boundingBox();
    const name = await page.locator('#profile-name').boundingBox();
    const role = await page.locator('.profile__role').boundingBox();
    const overview = await page.locator('#now').boundingBox();
    const highlights = await page.locator('#highlights').boundingBox();
    const shortcuts = page.getByRole('navigation', { name: 'Desktop shortcuts' });
    const bio = await page.locator('.profile__bio').boundingBox();
    const columnWidth = Math.min(width - 40, width >= 1000 ? 720 : 640);
    assert.ok(Math.abs(banner.width - columnWidth) < 1);
    assert.ok(Math.abs(banner.x + banner.width / 2 - width / 2) < 1);
    assert.equal(highlights.x, overview.x);
    assert.ok(highlights.y >= overview.y + overview.height);
    if (width >= 1000) {
      const edge = await shortcuts.boundingBox();
      assert.ok(edge && edge.x <= 40 && edge.x + edge.width < banner.x);
      assert.ok(Math.abs(edge.y + edge.height / 2 - 460) < 1);
      assert.ok(Math.abs(banner.height - 214) < 1);
      assert.ok(avatar.y - banner.y - banner.height >= 24);
      const picks = await page.getByRole('navigation', { name: 'Featured links' }).boundingBox();
      assert.ok(overview.y - picks.y - picks.height >= 42);
    } else {
      assert.equal(await shortcuts.isVisible(), false);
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
    assert.ok(Math.abs(moodCard.height - spotifyCard.height) < 1);
    await page.getByRole('heading', { name: 'Projects', exact: true }).waitFor();
    assert.equal(await page.locator('#experience').isVisible(), true);
    assert.equal(await page.locator('#highlights li').count(), 4);
    assert.ok(await page.locator('[data-jaipur-time]').isVisible());
    assert.equal(await page.locator('#pageserve').evaluate(details => details.open), false);
    assert.equal(await page.locator('.project-grid > .project').count(), 6);
    const expectedProjectsPerRow = width > 600 ? 2 : 1;
    assert.equal(await page.locator('.project-grid').evaluate(grid => getComputedStyle(grid).gridTemplateColumns.split(' ').length), expectedProjectsPerRow);
    const dock = page.locator('.search-dock');
    assert.equal(await dock.evaluate(element => getComputedStyle(element).position), 'fixed');
    const dockBox = await dock.boundingBox();
    assert.ok(Math.abs(dockBox.x + dockBox.width / 2 - banner.x - banner.width / 2) < 1);
    await page.locator('#pageserve summary').click();
    const grid = await page.locator('.project-grid').boundingBox();
    const project = await page.locator('#pageserve').boundingBox();
    assert.ok(Math.abs(project.width - grid.width) < 1);
    const poster = page.locator('#pageserve-video');
    const box = await poster.boundingBox();
    assert.equal(await poster.getAttribute('poster'), '/assets/video/pageserve-poster.jpg?v=2');
    assert.ok(Math.abs(box.width / box.height - 900 / 510) < 0.025);
    assert.equal(requests.some(path => path.endsWith('.mp4')), false);
    assert.equal(requests.some(path => path.endsWith('/lab.js')), false);
    await noPageOverflow(page);

    await page.getByRole('button', { name: '30 seconds', pressed: false }).click();
    assert.equal(await page.locator('#experience').isVisible(), true);
    assert.equal(await page.locator('#writing').isVisible(), false);
    assert.equal(await page.locator('.profile__bio > [data-quick-profile]').isVisible(), true);
    assert.equal(await page.locator('.profile__bio > [data-full-profile]:visible').count(), 0);
    assert.equal(await page.locator('.project-grid > .project:visible').count(), 2);
    await page.reload();
    await page.getByRole('button', { name: '30 seconds', pressed: true }).waitFor();
    await page.getByRole('button', { name: 'Show everything' }).click();
    assert.equal(await page.locator('.profile__bio > [data-quick-profile]').isVisible(), false);
    assert.equal(await page.locator('.profile__bio > [data-full-profile]:visible').count(), 2);
    assert.equal(await page.locator('.project-grid > .project:visible').count(), 6);
    await page.getByRole('heading', { name: 'Work', exact: true }).waitFor();
    await page.locator('#rlforge summary').click();
    await page.getByRole('link', { name: 'Backward-pass demo' }).waitFor();
    await page.locator('#contrib').evaluate(section => section.scrollIntoView({ block: 'start' }));
    const calendarFrame = page.locator('.contrib__scroll');
    await page.locator('[data-contrib-day]').waitFor({ timeout: 9000 });
    assert.ok(await calendarFrame.evaluate(el => el.scrollWidth > el.clientWidth));
    await noPageOverflow(page);
    await page.reload();
    await page.getByRole('button', { name: 'everything', pressed: true }).waitFor();
  }));
}

test('desktop shortcuts highlight the current section and open it by keyboard', () => withPage({
  reducedMotion: 'reduce',
}, async page => {
  await page.goto(base);
  const shortcuts = page.getByRole('navigation', { name: 'Desktop shortcuts' });
  await shortcuts.waitFor();
  const start = await shortcuts.boundingBox();
  const current = shortcuts.locator('[aria-current="location"]');
  await current.and(shortcuts.getByRole('link', { name: 'Home', exact: true })).waitFor();
  await page.locator('#projects').evaluate(section => section.scrollIntoView());
  await current.and(shortcuts.getByRole('link', { name: 'Projects', exact: true })).waitFor();
  await page.getByRole('button', { name: '30 seconds', exact: true }).click();
  const writing = shortcuts.getByRole('link', { name: 'Writing', exact: true });
  await writing.press('Enter');
  await page.waitForURL('**/#writing');
  await page.getByRole('button', { name: 'everything', pressed: true }).waitFor();
  await page.waitForFunction(() => document.activeElement.id === 'writing-title');
  assert.equal(await page.locator('#writing').evaluate(section => getComputedStyle(section).outlineStyle), 'none');
  assert.equal(await page.locator('#writing-title').evaluate(heading => getComputedStyle(heading).outlineStyle), 'none');
  await current.and(writing).waitFor();
  await page.locator('#lab').evaluate(section => section.scrollIntoView());
  await current.and(shortcuts.getByRole('link', { name: 'Lab', exact: true })).waitFor();
  assert.equal(await current.count(), 1);
  assert.equal(new URL(page.url()).hash, '#writing');
  await writing.click();
  await current.and(writing).waitFor();
  await page.locator('#open-source').evaluate(section => section.scrollIntoView());
  await current.waitFor({ state: 'detached' });
  const contact = shortcuts.getByRole('link', { name: 'Contact', exact: true });
  await contact.click();
  await page.waitForURL('**/#contact');
  await current.and(contact).waitFor();
  await shortcuts.getByRole('link', { name: 'Home', exact: true }).press('Enter');
  await page.waitForURL('**/#top');
  await page.waitForFunction(() => scrollY === 0);
  await current.and(shortcuts.getByRole('link', { name: 'Home', exact: true })).waitFor();
  assert.deepEqual(await shortcuts.boundingBox(), start);
  await noPageOverflow(page);
}));

test('Lab has a consistent card grid and expands an experiment to the full column', async () => {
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
      assert.ok(bounds.every(card => Math.abs(card.height - bounds[0].height) < 1));
      if (width === 1440) {
        assert.equal(bounds[0].y, bounds[1].y);
        assert.ok(bounds[1].x > bounds[0].x && bounds[2].y > bounds[0].y);
      } else {
        assert.equal(bounds[0].x, bounds[1].x);
        assert.ok(bounds[1].y > bounds[0].y);
      }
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
  await rlforge.locator('summary').focus();
  await page.keyboard.press('Space');
  assert.equal(await rlforge.evaluate(details => details.open), false);
  await page.locator('.profile__bio').getByRole('link', { name: 'RLForge' }).click();
  assert.equal(await rlforge.evaluate(details => details.open), true);
  assert.equal(requests.some(path => path.endsWith('/lab.js')), false);

  await page.locator('#pageserve summary').click();
  const walkthrough = page.waitForRequest(request => request.url().includes('pageserve.mp4'));
  await page.getByRole('button', { name: 'Play PageServe walkthrough' }).click();
  await walkthrough;
  assert.ok(await page.locator('#pageserve-video').evaluate(video => video.controls));

  await page.getByRole('link', { name: 'KV-cache demo' }).click();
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
  assert.deepEqual(dates, [...dates].sort().reverse());
  const series = await page.locator('.article-row .row__meta').allTextContents();
  assert.ok(series.every(label => label === 'RLForge'));
  await page.getByRole('button', { name: '30 seconds' }).click();
  assert.equal(await page.getByRole('heading', { name: 'Writing' }).isVisible(), false);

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
  await page.getByText('Fixture track', { exact: true }).waitFor();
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
  await page.locator('[data-repo-stars="vLLM_Inference_Engine"]').getByText('108').waitFor();
  await page.locator('#open-source').getByRole('link', { name: 'C++20' }).click();
  await page.locator('#rlforge').getByRole('link', { name: 'Live demo' }).waitFor();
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
  const logo = page.locator('.site-name img');
  assert.equal(await logo.getAttribute('src'), '/assets/images/logo.svg?v=8');
  await logo.evaluate(image => image.decode());
  const canvas = page.getByRole('img', { name: 'Koi swimming in a garden stream' });
  await canvas.scrollIntoViewIfNeeded();
  const feed = page.getByRole('button', { name: 'Feed koi' });
  await page.waitForFunction(() => !document.querySelector('[data-pond-feed]').disabled);
  const still = await canvas.evaluate(element => element.toDataURL());
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await canvas.evaluate(element => element.toDataURL()), still);
  await feed.press('Enter');
  assert.notEqual(await canvas.evaluate(element => element.toDataURL()), still);
  const fed = await canvas.evaluate(element => element.toDataURL());
  await canvas.tap();
  assert.notEqual(await canvas.evaluate(element => element.toDataURL()), fed);
  assert.equal(await page.locator('[data-pond]').getByRole('button').count(), 1);
  await noPageOverflow(page);
}));

test('the koi pond settles after a brief swim and feeding wakes it up', () => withPage({}, async page => {
  await page.clock.install();
  await page.goto(base);
  const water = page.locator('[data-pond] canvas');
  await water.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => !document.querySelector('[data-pond-feed]').disabled);
  const before = await water.evaluate(canvas => canvas.toDataURL());
  await page.clock.runFor(150);
  assert.ok(await water.evaluate((canvas, previous) => canvas.toDataURL() !== previous, before));
  await page.clock.fastForward(5000);
  const settled = await water.evaluate(canvas => canvas.toDataURL());
  await page.clock.runFor(150);
  assert.ok(await water.evaluate((canvas, previous) => canvas.toDataURL() === previous, settled));
  await page.getByRole('button', { name: 'Feed koi' }).press('Enter');
  await page.clock.runFor(150);
  assert.ok(await water.evaluate((canvas, previous) => canvas.toDataURL() !== previous, settled));
}));

test('contributions support keyboard, touch, and cached short view', () => withPage({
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
  await page.getByRole('button', { name: '30 seconds' }).click();
  await page.reload();
  await page.getByRole('button', { name: '30 seconds', pressed: true }).waitFor();
  await page.getByRole('button', { name: 'everything', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.contrib__scroll').scrollLeft > 0);
  await noPageOverflow(page);
}));

test('featured links open Building, Writing, and Lab from the intro', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(base);
  const featured = page.getByRole('navigation', { name: 'Featured links' });
  await featured.getByRole('link', { name: /Building.*PageServe/ }).click();
  await page.waitForURL('**/#pageserve');
  await page.locator('#pageserve[open]').waitFor();
  await featured.getByRole('link', { name: /Lab.*Paged KV cache/ }).click();
  await page.waitForURL('**/#kv-viz');
  await page.locator('#kv-viz[open]').waitFor();
  await page.getByRole('button', { name: '30 seconds', exact: true }).click();
  await featured.getByRole('link', { name: /Writing.*The echo problem/ }).click();
  await page.waitForURL('**/#writing');
  await page.locator('#writing .latest__title').waitFor();
  const picks = await featured.boundingBox();
  const now = await page.locator('#now').boundingBox();
  const highlights = await page.locator('#highlights').boundingBox();
  assert.ok(picks.y < now.y && now.y < highlights.y);
  await noPageOverflow(page);
}));

test('Writing leads with the latest series note and keeps the compact archive', () => withPage({}, async page => {
  await page.goto(`${base}/#writing`);
  const latest = page.locator('[data-latest]');
  await latest.getByRole('link', { name: 'The echo problem' }).waitFor();
  await latest.getByText('RLForge', { exact: true }).waitFor();
  await latest.getByText(/Part 6 of the RLForge build-along/).waitFor();
  assert.equal(await page.locator('#writing-list .article-row:visible').count(), 3);
  await page.getByRole('button', { name: /All writing/ }).click();
  assert.ok(await page.locator('#writing-list .article-row:visible').count() > 3);
}));

test('writing merges published entries and the private flow handles invalid and valid authorization', () => withPage({
  published: [{ id: 'initial', title: 'Existing published entry', series: 'Fixture essay', date: '2026-12-15', url: 'https://example.com/existing' }],
}, async page => {
  await page.goto(`${base}/#writing`);
  const writing = page.locator('#writing');
  const featuredWriting = page.getByRole('navigation', { name: 'Featured links' });
  await writing.getByRole('link', { name: 'Existing published entry' }).waitFor();
  await featuredWriting.getByRole('link', { name: /Writing.*Existing published entry/ }).waitFor();
  assert.equal(await page.locator('.article-row:visible').count(), 3);
  await page.getByRole('button', { name: /All writing/ }).click();
  assert.ok(await page.locator('.article-row:visible').count() > 3);
  await page.getByRole('button', { name: /Show less/ }).click();
  assert.equal(await page.locator('.article-row:visible').count(), 3);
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
  await page.locator('.profile__bio').getByRole('link', { name: 'build notes' }).click();
  await writing.getByRole('link', { name: 'Fixture edited headline' }).waitFor();
  await writing.getByRole('link', { name: 'Existing published entry' }).waitFor();
  await featuredWriting.getByRole('link', { name: /Writing.*Fixture edited headline/ }).waitFor();
}));

test('the profile cover has a ridgeline and recurring meteors without playback controls', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(base);
  const cover = page.locator('[data-night-cover]');
  await page.locator('[data-night-cover][data-moving="true"]').waitFor();
  assert.equal(await cover.locator('canvas').evaluate(canvas => canvas.getContext('2d').getImageData(200, 80, 1, 1).data[3]), 255);
  const terrain = await cover.locator('.night-cover__terrain').boundingBox();
  const banner = await cover.boundingBox();
  assert.ok(terrain.height > 20 && terrain.height < banner.height / 2);
  assert.ok(Math.abs(terrain.y + terrain.height - banner.y - banner.height) < 1);
  assert.equal(await cover.locator('button').count(), 0);
  const cycles = await cover.locator('.night-cover__meteor').evaluateAll(async meteors => {
    return Promise.all(meteors.map(async meteor => {
      const [animation] = meteor.getAnimations();
      const { duration, delay, iterations } = animation.effect.getTiming();
      if (iterations !== Infinity) return null;
      animation.pause();
      await animation.ready;
      const opacityAt = fraction => {
        animation.currentTime = delay + duration * fraction;
        return Number(getComputedStyle(meteor).opacity);
      };
      const firstPass = opacityAt(.025);
      const betweenPasses = opacityAt(.4);
      const fourthPass = opacityAt(3.025);
      animation.currentTime = 0;
      animation.play();
      return { firstPass, betweenPasses, fourthPass };
    }));
  });
  assert.ok(cycles.length >= 3);
  for (const cycle of cycles) {
    assert.ok(cycle && cycle.firstPass > .55 && cycle.fourthPass > .55);
    assert.equal(cycle.betweenPasses, 0);
  }
  await page.getByText('always maintaining the eye contact with that single block of code like we have beef', { exact: true }).waitFor();
  await page.locator('#contact').scrollIntoViewIfNeeded();
  await page.locator('[data-night-cover][data-moving="false"]').waitFor({ state: 'attached' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('.footer-top').click();
  await page.waitForURL('**/#top');
  assert.equal(await cover.getAttribute('data-moving'), 'false');
  assert.equal(await cover.locator('.night-cover__meteor').first().evaluate(meteor => meteor.getAnimations().length), 0);
  await noPageOverflow(page);
}));

test('the four project marks load and the cache preview opens', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(`${base}/#projects`);
  for (const project of ['HiveMind', 'CodeLens', 'Vectorless RAG', 'PEGASUS + LoRA']) {
    const card = page.locator('.project-grid').getByRole('link', { name: new RegExp(project.replace('+', '\\+')) });
    await card.locator('img.project__icon').evaluate(image => image.decode());
  }
  const demo = page.locator('#kv-viz');
  await demo.locator('summary').getByText('Try the paged KV cache').click();
  assert.ok(await demo.evaluate(element => element.open));
}));

test('the short view surfaces Highlights and Community and links straight to the maintainer feature', () => withPage({
  viewport: { width: 390, height: 850 },
}, async page => {
  await page.goto(base);
  await page.getByRole('button', { name: '30 seconds' }).click();
  const highlights = page.getByRole('region', { name: 'Highlights' });
  await highlights.getByRole('link', { name: /PageServe.*780/ }).waitFor();
  await highlights.getByRole('link', { name: /HireBuddy.*10,000\+/ }).waitFor();
  const community = page.getByRole('region', { name: 'Community' });
  const ambassador = community.getByRole('link', { name: /GMI Cloud.*Ambassador/ });
  assert.equal(await ambassador.getAttribute('href'), 'https://x.com/gmi_cloud');
  assert.equal(await ambassador.locator('img').getAttribute('src'), '/assets/images/marks/gmi-cloud.png');
  await ambassador.locator('img').evaluate(image => image.decode());
  const work = await page.locator('#experience').boundingBox();
  assert.ok((await highlights.boundingBox()).y < work.y);
  assert.ok((await community.boundingBox()).y < work.y);

  await page.getByRole('navigation', { name: 'Profile links' }).getByRole('link', { name: 'Open source' }).click();
  await page.waitForURL('**/#open-source');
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
  const work = page.getByRole('region', { name: 'Work' });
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
  await page.goto(base);
  const projects = page.locator('#projects');
  await projects.evaluate(section => section.scrollIntoView());
  await page.locator('#projects[data-section-entered]').waitFor();
  assert.equal(await projects.evaluate(section => getComputedStyle(section, '::before').animationName), 'chapter-line');
  const card = projects.locator('#pageserve summary');
  await card.hover({ position: { x: 40, y: 36 } });
  await page.waitForFunction(() => document.querySelector('#pageserve summary').style.getPropertyValue('--spot-x') === '40px');
  await card.hover({ position: { x: 101, y: 57 } });
  await page.waitForFunction(() => document.querySelector('#pageserve summary').style.getPropertyValue('--spot-x') === '101px');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await projects.evaluate(section => getComputedStyle(section, '::before').animationName), 'none');
  assert.equal(await card.evaluate(summary => getComputedStyle(summary, '::after').content), 'none');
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

test('dock hints type once, stop on interaction, and stay static in reduced motion', () => withPage({
  viewport: { width: 320, height: 850 },
}, async page => {
  await page.clock.install();
  await page.goto(base);
  const hint = page.locator('[data-search-hint]');
  await hint.waitFor();
  await page.clock.runFor(1600);
  assert.equal(await hint.textContent(), 'Find PageServe');
  await page.clock.runFor(1800);
  assert.equal(await hint.textContent(), 'Explore the lab');
  await page.clock.runFor(1300);
  assert.equal(await hint.textContent(), 'Search, or say hi…');
  await page.reload();
  await hint.waitFor();
  await page.clock.runFor(1100);
  assert.notEqual(await hint.textContent(), 'Search, or say hi…');
  await page.keyboard.press('/');
  const input = page.getByRole('combobox', { name: 'Search the site' });
  await input.fill('PageServe');
  await page.getByRole('option', { name: /PageServe/ }).first().waitFor();
  assert.equal(await hint.textContent(), 'Search, or say hi…');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.reload();
  await page.clock.runFor(4700);
  assert.equal(await hint.textContent(), 'Search, or say hi…');
  await noPageOverflow(page);
}));

test('the share preview has descriptive metadata and a matching local image', () => withPage({
  javaScriptEnabled: false,
}, async page => {
  await page.goto(base);
  const image = new URL(await page.locator('meta[property="og:image"]').getAttribute('content'));
  assert.equal(image.protocol, 'https:');
  assert.equal(image.pathname, '/assets/images/og.png');
  assert.match(await page.locator('meta[property="og:image:alt"]').getAttribute('content'), /Nikhil Mourya.*illuminated arches/);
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
  await page.getByRole('heading', { name: 'Page not found' }).waitFor();
  await page.getByRole('link', { name: 'Writing', exact: true }).click();
  await page.getByRole('heading', { name: 'Writing', exact: true }).waitFor();
}));

test('full document, direct article links, and native disclosures work with JavaScript disabled', () => withPage({
  javaScriptEnabled: false,
}, async page => {
  await page.goto(base);
  await page.getByRole('heading', { name: 'Work', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Lab', exact: true }).waitFor();
  const featured = page.getByRole('navigation', { name: 'Featured links' });
  await featured.getByRole('link', { name: /Writing.*The echo problem.*RLForge/ }).click();
  await page.waitForURL('**/#writing');
  await page.locator('#writing .latest__title').waitFor();
  assert.ok(await page.locator('.article-row, .latest__title').count() >= 20);
  await page.locator('#rlforge summary').click();
  await page.getByRole('link', { name: 'Backward-pass demo' }).waitFor();
}));
