# tryingtobenikhil.space

Nikhil Mourya’s engineering portfolio. The site uses static HTML, CSS, and JavaScript, with Netlify Functions for published articles, Spotify metadata, and visits. Netlify deploys pushes to `main`.

## Run locally

```bash
python3 -m http.server 5501
```

Open [localhost:5501](http://localhost:5501). Use [Netlify Dev](https://docs.netlify.com/api-and-cli-guides/cli-guides/local-development/) to exercise the functions. For local publishing, run `netlify dev --offline --no-open` with a disposable `ADMIN_TOKEN`. Netlify Dev uses a sandboxed local Blobs store.

## Writing

### Publish from the site

1. Set `ADMIN_TOKEN` in the Netlify site environment and redeploy. Use a long random value.
2. Open [the publishing panel](https://tryingtobenikhil.space/#publish) and enter the token. The server verifies it and the browser remembers it locally.
3. Use **Add article** under Writing or in search to publish an HTTPS link and headline. Choose a series and optionally add a note for the Latest panel.

Published entries live in Netlify Blobs and are merged with the local articles. The same panel can edit or delete entries added through it.

### Add a local article

Edit [assets/data/articles.js](assets/data/articles.js) with the title, URL, date, and optional note or views. Run `npm run sync:writing` to refresh the static HTML fallback, then commit both files. The writing list is newest first. Series links use fragments such as `/#writing/rlforge`.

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
| `assets/css/main.css` | Layout, theme tokens, and component styles |
| `assets/js/main.js`, `extras.js` | View preferences, fragment navigation, search, and optional integrations |
| `assets/js/writing.js`, `publish.js` | Writing and the private publishing panel |
| `assets/js/chapters.js`, `lab.js` | Project filters and on-demand interactive demos |
| `assets/js/activity.js` | GitHub contribution calendar and streaks |
| `assets/js/koi.js` | Interactive footer pond, drawn while on screen |
| `assets/images/marks/` | Local project and organization marks, [SVGL](https://svgl.app/) social logos, and [Lucide](https://lucide.dev/) icons |
| `assets/fonts/` | [Geist](https://vercel.com/font) and [Paper Mono](https://paper.design/mono), with their licenses |
| `scripts/og.html` | Share artwork and favicon source |

Bump an asset’s `?v=` suffix in HTML and module imports when changing that asset. Netlify caches `/assets/*` for up to a week.
