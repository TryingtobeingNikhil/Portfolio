import { readFile, writeFile } from 'node:fs/promises';
import { flattenArticles, renderArchive, renderFeaturedWriting, renderLatest } from '../assets/js/writing.js';

globalThis.window = {};
await import('../assets/data/articles.js');
const articles = flattenArticles(window.ARTICLES);
const indexUrl = new URL('../index.html', import.meta.url);
const before = await readFile(indexUrl, 'utf8');
const content = (marker, html) => {
  const start = `<!-- ${marker} -->`;
  const end = `<!-- End ${marker} -->`;
  const match = new RegExp(`${start}[\\s\\S]*?${end}`);
  if (!match.test(before)) throw new Error(`Missing writing fallback markers for ${marker}`);
  return [match, () => [start, ...html.split('\n'), end].join('\n        ')];
};
const after = before
  .replace(...content('Featured writing fallback', renderFeaturedWriting(articles[0])))
  .replace(...content('Latest article fallback', renderLatest(articles[0])))
  .replace(...content('Article list fallback', renderArchive(articles.slice(1))));
if (process.argv.includes('--check')) {
  if (before !== after) {
    console.error('Writing fallback is out of date. Run npm run sync:writing.');
    process.exitCode = 1;
  }
} else if (before !== after) {
  await writeFile(indexUrl, after);
}
