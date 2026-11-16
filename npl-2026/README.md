# NPL 2026

Nepal Premier League fan website in the `dadalupendra/portfolio` repository.

## Full-stack companion

- [Open NPL — My Cricket Hub](https://npl-dadal-fullstack.expertwarbler.chatgpt.site) (public browsing; sign-in only for personal saves).
- [Full-stack source and setup guide](./fullstack/) — responsive PWA, scorebook API, D1 database migrations and tests.

- [Teams and player photos](https://npl-dadal-fullstack.expertwarbler.chatgpt.site/squads) — the eight franchises and their source-linked rosters.

## Project files

- `index.html` — opens the public NPL app from the original GitHub Pages URL.
- `archive.html` — the original GitHub Pages site and its local scorer. It stays on the same origin for existing browser data.
- `source/NPL-2026-Complete.zip` — the exact archive uploaded by the project owner. It contains `NPL-2026-Complete.html`.
- `.gitignore` — excludes local credentials, editor files, logs, and generated dependencies.

The uploaded HTML and the existing website share the same application. The existing website also has a canonical GitHub Pages URL, a source-availability notice, an updated description, and a guard disabling the unavailable Netlify data hub on GitHub Pages. This source import preserves those hosting adjustments.

## Run locally

From this directory:

```sh
python -m http.server 8000
```

Open http://localhost:8000. No package installation or build step is needed for the supplied HTML.

To inspect the original uploaded version, extract `source/NPL-2026-Complete.zip` and open its HTML file in a browser.

## Hosting and live data

GitHub Pages serves static files. The supplied ZIP does not include the Netlify functions, `/api/*` endpoints, deployment files, or server-side data hub referenced by the original HTML. Those endpoints require a separate backend.

External scores, news, images, videos, and optional AI integrations depend on their respective services and network access. Optional CricAPI features may require the visitor's own key. Do not commit API keys or other secrets.

The original embedded match data is a stored snapshot. This import does not verify current fixtures, scores, Playing XI, or live service operation.

## Import validation

- The ZIP is stored unchanged from the uploaded file.
- The original embedded JavaScript passes `node --check`.
- The existing website's GitHub Pages adjustments are preserved.
