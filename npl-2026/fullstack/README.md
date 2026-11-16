# NPL — My Cricket Hub

A full-stack companion to the existing `portfolio/npl-2026` website. The original archive remains available, with a new responsive hub, authenticated database records and an installable PWA.

## What works

- **Frontend:** React and TypeScript, responsive layouts, English/Nepali UI, night/day appearance.
- **Backend:** same-origin Worker API with request limits, validation, parameterized SQL and per-account authorization.
- **Database:** Cloudflare D1 (SQLite), provisioned by Sites, with committed Drizzle migrations.
- **Teams and players:** public searchable NPL 2026 directory at `/squads` with eight team crests, player profile links and source-linked photos where available.
- **Account:** platform-managed ChatGPT sign-in; private favourites, preferences and manual scorebook sessions follow the same account across devices.
- **Scoring:** two innings, runs/wickets/extras, undo, early innings closure, target and result calculation on the server. Revision checks prevent concurrent devices from silently overwriting each other. A repeated create request with the same UUID is idempotent. Match JSON export is available.
- **Reports:** the backend fetches the fixed ESPNcricinfo RSS URL at most once per minute per shared cache and backs off after failures. Each report links to the provider. The stored fetch time is not advanced on failure. No match data is fabricated when the source is missing.
- **Mobile:** web manifest, 192/512 pixel icons, maskable icon, supported browser install prompt, and iPhone installation instructions.
- **Offline:** the service worker caches only explicitly named static assets and the original archive. Cloud/account APIs and authentication routes are never cached. The archive's local scorer can be used offline after download; cloud saves require a connection.

## Scope and data honesty

This is an independent fan project. ESPN RSS has no structured NPL competition identifier or reliable match-state field. The adapter accepts an explicit competition name or two full known franchise names; it displays provider reports without asserting that they are live. No matching entries does **not** mean there is no NPL match. Full official ball-by-ball data, guaranteed live coverage and automatic Playing XI updates require a suitable authorized provider and are not claimed here.

The original uploaded archive is retained at `/archive.html`, defaults to its historical 2024 view, and is clearly identified as an imported snapshot. Its embedded records were not independently verified in this upgrade. The unavailable old Netlify data hub is disabled. Original browser-side integrations may still require network access and their own configuration. Existing localStorage on the GitHub Pages domain stays on that domain; it is not silently copied into the new account database.

The cloud scorebook uses the simplified rules shown in its interface: WD/NB each add one extra and no legal ball, LB adds one extra and one legal ball, W adds a wicket and one legal ball, ten wickets per innings. Bat runs on no-balls, dismissals on illegal deliveries, per-player statistics, DLS and super overs are not implemented. These are personal scores, separate from the NPL feed.

## Development

Node.js 24 or later is recommended for the built-in SQLite tests.

```sh
npm ci
npm test
npm run typecheck
npm run build
```

Sites-managed environments use the platform's supported setup, dependency, build and preview helpers. For portable local development, configure the portable execution profile with the Sites plugin before `npm run dev`. The starter's portable localhost authentication simulator is development-only; no mock account or authentication bypass is added to production.

### Database

`db/schema.ts` declares four tables: `preferences`, `favourites`, `score_sessions`, `feed_cache`. `.openai/hosting.json` declares the `DB` binding. `npm run db:generate` creates schema-only migrations. Do not edit applied migrations; append new ones.

After building, apply the initial migration to the **local** database once:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_yellow_colonel_america.sql
```

Sites applies hosted migrations on deployment. Local and hosted data are separate. Never place passwords, tokens or API keys in source or the hosting manifest.

### API

| Route | Purpose |
|---|---|
| `GET /api/health` | Database connectivity |
| `GET /api/me` | Current platform identity |
| `GET /api/teams` | Franchise directory |
| `GET /api/feed` | Source-linked cached reports |
| `GET/PUT /api/preferences` | Account language and theme |
| `GET /api/favourites` | Account team selections |
| `PUT /api/favourites/:team` | Idempotent follow/unfollow |
| `GET/POST /api/sessions` | Paginated list / idempotent creation |
| `GET/PATCH /api/sessions/:id` | Own session / revision-checked scoring |

Writes require authenticated identity, same-origin requests and bounded JSON. Ownership is taken from the platform identity, never a client-supplied user ID. Private responses use `Cache-Control: no-store`.

## Validation

`npm test` exercises real SQLite persistence, authorization, origin checks, input limits, result calculations, duplicate creates, concurrent revisions, pagination, provider filtering, cache freshness and PWA cache boundaries. Type checking and production builds are separate checks. Tests use isolated synthetic fixtures; they are never loaded into the app's match feed.

## Deployment

Source is maintained in this GitHub subdirectory and the Sites source repository. The hosted app uses the Site ID in `.openai/hosting.json`. Publication preserves the Site's access policy. The Site is public for browsing. Cloud scorebook and saved settings still require sign-in. The original GitHub Pages entry links to the hosted full-stack app. GitHub Pages can host the original static archive but cannot execute this backend or D1 database.

## Sources

- ESPNcricinfo score RSS: https://static.cricinfo.com/rss/livescores.xml
- PWA installation reference: https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable
