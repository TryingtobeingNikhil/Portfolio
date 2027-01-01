import { readFile, writeFile } from 'node:fs/promises';
import { flattenArticles, renderSeriesOptions, renderReadingPaths, renderFeaturedWriting, renderLatest, slug } from '../assets/js/writing.js';

globalThis.window = {};
await import('../assets/data/articles.js');
const articles = flattenArticles(window.ARTICLES);

function replaceContent(source, marker, html) {
  const start = `<!-- ${marker} -->`;
  const end = `<!-- End ${marker} -->`;
  const match = new RegExp(`${start}[\\s\\S]*?${end}`);
  if (!match.test(source)) throw new Error(`Missing writing fallback markers for ${marker}`);
  return source.replace(match, () => [start, ...html.split('\n'), end].join('\n        '));
}

const home = new URL('../index.html', import.meta.url);
const writing = new URL('../writing/index.html', import.meta.url);
const beforeHome = await readFile(home, 'utf8');
const beforeWriting = await readFile(writing, 'utf8');
const latest = articles[0];
const link = latest ? `/writing/#writing/${slug(latest.series)}` : '/writing/';
const afterHome = replaceContent(beforeHome, 'Featured writing fallback', renderFeaturedWriting(latest))
  .replace(/(class="guide-row profile-pick--writing" href=")[^"]+"/, `$1${link}"`);
const afterWriting = replaceContent(
  replaceContent(
    replaceContent(beforeWriting, 'Series filters fallback', renderSeriesOptions(window.ARTICLES)),
    'Latest article fallback', renderLatest(latest),
  ),
  'Article list fallback', renderReadingPaths(window.ARTICLES),
);

for (const [file, before, after] of [[home, beforeHome, afterHome], [writing, beforeWriting, afterWriting]]) {
  if (before === after) continue;
  if (process.argv.includes('--check')) {
    console.error(`Writing fallback for ${file.pathname} is out of date. Run npm run sync:writing.`);
    process.exitCode = 1;
  } else {
    await writeFile(file, after);
  }
}
