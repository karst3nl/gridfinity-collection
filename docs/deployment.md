# Deployment Guide (GitHub Pages)

The web app is a static Vite build that deploys to **GitHub Pages** using the official GitHub Pages actions. No server, database, secrets or paid services are required.

## Deployment URL

Repository: `https://github.com/karst3nl/gridfinity-collection`

Live GitHub Pages URL:

**https://karst3nl.github.io/gridfinity-collection/**

> Status: Pages is configured with source **GitHub Actions**; workflow run `50156017976` completed successfully (build + deploy) on 2026-12-17, and the live app, JSON catalog, manifest, service worker and model downloads (HTTP 200) were verified at the URL above.

## GitHub Actions workflow

File: `.github/workflows/deploy.yml`

Trigger:

- `push` to `main`
- manual `workflow_dispatch`

Permissions:

- `contents: read`
- `pages: write`
- `id-token: write`

Jobs/steps:

1. **build** (ubuntu-latest):
   - `actions/checkout@v4`
   - `actions/setup-node@v4` with Node.js 22 and npm cache
   - `npm ci`
   - `npm run validate:catalog` (Python catalog validation against repository files/hashes)
   - `npm test` (Vitest unit tests)
   - `npm run build` (TypeScript check + Vite build + copy catalog-referenced files into `dist/` + inject service worker version)
   - `actions/configure-pages@v5`
   - `actions/upload-pages-artifact@v3` with `path: dist`
2. **deploy** (ubuntu-latest, needs build, environment `github-pages`):
   - `actions/deploy-pages@v4`

Concurrency is grouped by `pages` with `cancel-in-progress: false`.

## GitHub repository settings (configured)

1. **Settings → Pages → Build and deployment → Source: GitHub Actions** – configured.
2. `github-pages` environment exists and allows deployment from `main`.
3. Push to `main` triggers the workflow; run `50156017976` (`docs: add GitHub Pages workflow...`) completed successfully with build and deploy jobs.
4. The deployment URL is shown in the workflow summary / `github-pages` environment.

No manual local build artifacts are committed: `dist/` is git-ignored and generated in CI.

## Base path and relative paths

- Vite config uses `base: "./"`, so generated script/CSS/font URLs in `dist/index.html` are relative (`./assets/...`).
- Routing uses hash URLs (`#/models`, `#/model/GF-BIN-0001`), which require no server-side rewrite and work under any subpath.
- The app loads JSON via `new URL("data/catalog.json", document.baseURI)` and creates download/related-file URLs via `resolveAssetUrl()` relative to the current document base. Under `/gridfinity-collection/` every path resolves to `/gridfinity-collection/...`.
- `vite.config.ts` copies every file referenced in `public/data/catalog.json` (`files`, `relatedFiles`, `preview`) from the repository into `dist/` preserving relative paths. This includes the 175 generated isometric previews from `assets/images/previews/`, matching tool photos from `assets/images/tool-photos/`, and the `public/vendor/occt/` OpenCascade WASM/JS files (~7.5 MB, loaded lazily only for STEP previews in the Add Model page). Missing files cause the build to fail.
- The Add Model page creates new commits directly through the GitHub Git Data API from the browser (CORS). The maintainer needs a fine-grained personal access token scoped to this repository with **Contents: Read and write**; the token is never part of the build or repository. Every push to `main` (including commits made from the Add Model page) triggers the deployment workflow.
- Manifest links in `index.html` (`./manifest.webmanifest`, `./favicon.svg`, `./icons/...`) and manifest `start_url`/`scope` (`./`) are relative as well.
- Service worker registration uses `new URL("./sw.js", document.baseURI)` with scope `new URL("./", document.baseURI)`.

## Local development and verification

```bash
# Install dependencies
npm ci

# Regenerate isometric previews from real STL/STEP geometry (optional; committed previews already exist)
npm run generate:previews

# Validate data and run unit tests
npm run validate:catalog
npm test

# Development server (http://127.0.0.1:5173/)
npm run dev

# Production build (TypeScript + Vite + asset copy)
npm run build

# Preview production build locally
npm run preview

# Full browser E2E suite against dist/ served under /gridfinity-collection/
npm run test:e2e
```

`npm run test:e2e` starts a local HTTP server that serves `dist/` only below `/gridfinity-collection/` (mimicking GitHub Pages), verifies all model files were copied with correct SHA-256, and tests dashboard, search/filters, detail pages, downloads, favorites persistence, dark mode, mobile layout, PWA manifest/service worker and offline behavior with Playwright. It requires a Chromium executable (`PLAYWRIGHT_CHROMIUM_EXECUTABLE` or a cached Playwright Chromium).

## Troubleshooting

- **404 on assets/JSON/files:** ensure the build was run with `base: "./"` (configured) and that `dist/` contains `data/catalog.json`, `sw.js`, `manifest.webmanifest`, icons and the model folders. `npm run build` logs the copied file set size.
- **Pages deployment rejected:** verify Pages source is set to **GitHub Actions** and the `github-pages` environment + permissions match the workflow.
- **Stale data offline:** the service worker cache name includes a content hash injected at build; a new deployment activates a new worker and deletes old caches. Online requests for `data/catalog.json` and navigation are network-first, so stale model data is not permanently shown.
- **Workflow file:** `.github/workflows/deploy.yml` lives on `main`; if it is only on a feature branch, merge/push it first.
- **Large deployment artifact:** `dist/` includes the 180 original model files plus 175 preview PNGs, the matching tool photos and the lazy OpenCascade vendor files (~110 MB total) so downloads and in-browser STEP previews work from Pages. GitHub Pages site limits apply (currently well below the 1 GB recommended limit); individual model files are below 16 MB.
