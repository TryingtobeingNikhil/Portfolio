# tryingtobenikhil.space

Nikhil Mourya’s personal portfolio. The site uses static HTML, CSS, and JavaScript, with Netlify Functions for published articles, Spotify metadata, and visits. Netlify deploys pushes to `main`.

## Run locally

```bash
python3 -m http.server 5501
```

Open [localhost:5501](http://localhost:5501). Use [Netlify Dev](https://docs.netlify.com/api-and-cli-guides/cli-guides/local-development/) to exercise the functions. For local publishing, run `netlify dev --offline --no-open` with a disposable `ADMIN_TOKEN`. Netlify Dev uses a sandboxed local Blobs store.

## Writing

### Publish from the site

1. Set `ADMIN_TOKEN` in the Netlify site environment and redeploy. Use a long random value.
2. Open [the publishing panel](https://tryingtobenikhil.space/writing/#publish) and enter the token. The server verifies it and the browser remembers it locally.
3. Use **Add article** under Writing or in search to publish an HTTPS link and headline. Choose a series and optionally add a note for the Latest panel.

Published entries live in Netlify Blobs and are merged with the local articles. The same panel can edit or delete entries added through it.

### Add a local article

Edit [assets/data/articles.js](assets/data/articles.js) with the title, URL, date, and optional note or views. Run `npm run sync:writing` to refresh the homepage feature and the writing archive. Series links use fragments such as `/writing/#writing/rlforge`.

## Spotify metadata

The Right now section shows the current or last played track when `/api/now-playing` returns one. Configure `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`, and `SPOTIFY_REFRESH_TOKEN` in Netlify.

1. Register a Spotify app and set its redirect URI to `http://127.0.0.1:8888/callback`.
2. Run the local token helper with the client ID and secret in the environment.

   ```bash
   node scripts/spotify-token.mjs
   ```

3. Save the resulting refresh token to the Netlify environment and redeploy.

## Open source

The Open Source section shows public merged pull requests. It starts with the checked-in GitHub snapshot and checks for new merges when the section comes into view. To refresh the snapshot and its addition and deletion counts, sign in to GitHub CLI and run `node scripts/sync-pull-requests.mjs`. The script includes public repositories only.

## Verify changes

With the static server running, install the test dependencies and Chromium, then run the smoke tests.

```bash
npm ci
npx playwright-core install chromium
npm test
```

Set `PORTFOLIO_CHROME` to the path of an existing Chromium executable to use it. Set `PORTFOLIO_URL` to test another local or preview URL. The tests supply fixtures for external feeds and publish only to an in-memory fixture.

## Files

| File | Purpose |
| --- | --- |
| `index.html`, `404.html` | Portfolio and missing-page fallback |
| `projects/`, `writing/`, `lab/`, `work/` | Dedicated sections linked from the homepage |
| `assets/css/main.css` | Shared layout, theme tokens, and component styles |
| `assets/css/paper.css` | Shared crumpled-paper surfaces, printed portrait, ink typography, bookmark index, and reading paths |
| `assets/css/home.css` | Homepage profile, overview, listening activity, quotes, and footer |
| `assets/js/main.js`, `extras.js` | View preferences, fragment navigation, search, and optional integrations |
| `assets/js/writing.js`, `publish.js` | Writing and the private publishing panel |
| `assets/js/chapters.js`, `lab.js` | Project filters and on-demand interactive demos |
| `assets/js/activity.js` | GitHub contribution calendar and streaks |
| `assets/js/koi.js` | Interactive footer pond, drawn while on screen |
| `assets/images/marks/` | Local project and organization marks, [SVGL](https://svgl.app/) social logos, and [Lucide](https://lucide.dev/) icons |
| `assets/fonts/` | Instrument Sans, Folio Text and Folio Caption (renamed PT Serif text/optical caption subsets), and [Paper Mono](https://paper.design/mono), with their licenses |
| `scripts/og.html` | Source for the 1200 × 630 pond-themed social share artwork |

Bump an asset’s `?v=` suffix in HTML and module imports when changing that asset. Netlify caches `/assets/*` for up to a week. Run `npm run sync:pages` after editing the shared index, Find dialog, or script links in `index.html`.


## Living Paper design

The two background stocks were generated as original photorealistic paper textures using the built-in image generation tool, then encoded as WebP for the website:
- `assets/images/paper/matte-black.webp` — matte black dyed-through, crumpled and unfolded paper with broad asymmetrical creases, fine fibers, diffuse light, and no objects, writing or vignette.
- `assets/images/paper/white-stock.webp` — clean off-white uncoated stock, crumpled and unfolded, with pale gray folds, subtle fibers, diffuse light, and no objects, writing or vignette.

Both prompts requested neutral, calm, vertically repeatable textures suitable for readable text. The original portrait file remains unchanged; its faded color print is a reversible CSS treatment. Folio Text and Folio Caption are locally subsetted and renamed conversions of the PT Serif text and optical caption styles by ParaType; the license is in `assets/fonts/ParaType-Free-Font-License.txt`. Headings use the wider book serif, while small text uses the caption face. Ink grain masks let the underlying stock show through selected text; the original portrait has a non-destructive irregular photographic-paper backing and the current chapter is marked by a muted red pencil stroke.

The shared index marks the active chapter. The two flagship builds have permanent pages at `/projects/pageserve/` and `/projects/rlforge/`; original project fragments continue to point to the overview. The Writing page uses the article file’s original numbered reading order.

The chapter links in the closing notes are generated by `scripts/sync-portfolio-shell.mjs`. The botanical prints are clipped from the existing artwork and load near the end of the page. Project diagrams keep their printed labels and expose a step-by-step trace when JavaScript is available. The case-study links use the part numbers in `assets/data/articles.js`.

The Writing filters use the same series list in the static markup and the browser. The reading pocket finds the next installment in the full numbered series, even if a different series is selected. It never treats opening a link as completing an article.

Run `npm run test:static` for source, link, asset, evidence-parity and reading-order checks without a browser.

The living illustrations are original generated artwork, encoded locally as WebP:
- `assets/images/paper/night-engraving.webp`: antique monochrome wood engraving, panoramic star-filled sky above layered mountain silhouettes, fine etched cloud strokes, worn ink margins, without typography or modern effects. A transparent canvas adds live twinkles and the existing meteor animation.
- `assets/images/paper/pond-ink.webp`: transparent ink-and-watercolor illustration of an antique Japanese garden stream, brush-drawn rocks, grasses, reeds and lotus leaves around an open center, no fish, paper, colored water or borders.
- `assets/images/paper/koi-paintings.webp`: transparent atlas of three painted koi, red/ivory kohaku, black/red/ivory sanke and showa. Overhead illustration, detailed scales and translucent fins, three separate straight horizontal rows, heads facing right, no background. Their original watercolor bodies are rendered on connected curved texture meshes, with shorter proportions, independent fin flex, a travelling tail beat and fading wakes sampled from the swimming path. The pond swims continuously while visible, pauses when offscreen or the tab is hidden, and respects reduced-motion preferences. Four sparse pink blossom clusters, drifting petals, and sage leaves are painted in the canvas alongside the existing garden illustration.

The three illustrations were created using built-in image generation. They are new interpretations of the editorial references, not copies of the reference artwork. The existing Spotify metadata integration supplies the real album artwork to the CSS record sleeve when available.

The link preview reuses the same charcoal stock, local book typefaces, apricot mascot, moon flourish and live koi illustration. Capture `scripts/og.html` at 1200 × 630 into `assets/images/og.png`, then bump the image URL version in the shared head.

### Quiet notebook details

The homepage loose-scraps pocket is in `index.html` (search for `scrap-pocket__notes`). Add genuine notes, books, listening links or photographs there as you collect them; the starter scraps are site-related, not invented personal history. Reading saves and the last-opened article stay in the visitor's browser; the external article sites own their own reading positions. The postcard creates a local PNG or opens an email draft, never sends automatically. `notebook.css` and `notebook.js` are shared across chapters.

The Find control and `/` or `Ctrl/Cmd+K` open the notebook index; it includes the chapters, projects, experiments, writing, scraps, pond and postcard. The old Lab "Ask this page" panel is retired. Local device time softly changes the engraving exposure, moon and star visibility (an artistic approximation, not astronomy or live weather). The header mascot winks on hover, the Work closing note sleeps, while Writing stays clear of scene mascots; the pond mascot occasionally releases a simulated pellet or pebble into the real pond animation. Reduced-motion and hidden-tab settings pause automatic activity. An occasional gold koi is chosen once per visit so no fish abruptly changes color.

### Ivory edition and mascot scenes

The white stock has its own graphite typography, softer paper relief, muted ink-blue links, sage/pink pond pigments and low-contrast stationery. The homepage keeps a single active mascot scene on the pond bank; the signature mascot remains at the top, and the profile and footer no longer repeat it. The postcard stamp is static. The Work chapter retains the sleeping scene and the missing page its puzzled illustration.

Two new original assets were generated with the built-in image generation tool using the existing illustrations as references, then resized and encoded to WebP (source images retained locally):

- `assets/images/paper/day-engraving.webp` — a wide warm graphite/umber mountain etching with an open, transparent sky and irregular fading edges. The live moon, clouds and stars retain their device-local time cycle and use a separate graphite palette.
- `assets/images/paper/writer-sprites.webp` — a two-cell transparent sheet of the seated muted apricot sorbet character and the isolated paw gripping a horizontal wooden graphite pencil. `writer-motion.js` samples each line, and `writer-scene.js` positions the pencil tip at the same coordinates, lifting it between strokes and resting before starting another. Archived animation reference; the writer is not mounted in the current Writing chapter. Offscreen/reduced-motion states are static.

The light-mode pond uses a subtle water wash and stronger pigment edges and wakes; the existing painted mesh, koi swimming and feeding simulation are unchanged.

The keeper uses nine hand-placed 26 × 28 pixel poses in `assets/images/paper/buddy-pixel-keeper.png`. The drawings live in `scripts/build-buddy-sprites.mjs`. Keep the cell order in sync with the object positions in `notebook.css` and the rod grip and release coordinates in `koi.js`. Feeding the koi postpones the next automatic toss. Watch for the keeper's change of expression if a gold koi passes the float.

The pond starts loading its bank and fish atlas within 480 CSS pixels of the viewport. Its moonlight follows the same local clock as the cover and keeps the last offset of the drifting print. Feeding rings bend the reflected strokes.

On the cover, the signature glances toward one meteor when both drawings are visible. Hovering or focusing the signature takes precedence. Both scenes use visible time and keep their resting poses under reduced motion.
