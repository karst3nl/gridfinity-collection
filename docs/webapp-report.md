# Web App Report — Gridfinity Database

Date: 2026-12-17

## 1. Summary

A complete, static, mobile-first **Gridfinity Database** web app was implemented with React 19, TypeScript, and Vite 8. It uses the repository's real 94 model files and the verified metadata from the existing documentation as its data source. No models, properties, or preview images were invented, no geometry was changed, no existing files were removed, and no paid/external services were introduced.

The app is fully functional locally, builds successfully, passes unit and browser E2E tests (including a simulated GitHub Pages subpath, mobile viewport, dark mode, PWA manifest, service worker and offline flow), and is **live on GitHub Pages**. The maintainer **Add Model** page additionally supports scanning, renaming, browser preview rendering and atomic commit/push of new model files via the GitHub API with a user-supplied token.

## 2. Implemented features

### Dashboard
- Dynamically computed statistics from JSON: total models (94), bins (62), baseplates (31), inserts (0), accessories (1), file format count (2: STL, STEP).
- Global search with submit navigation to the filtered library.
- Quick-access cards for Bins, Baseplates, Inserts, Accessories.
- Popular categories with computed counts/bars from catalog categories (Standard, Modular, Specialized, Custom, Other).
- Recently added section showing the latest catalog entries as model cards.
- Quick links to favorites / largest grids, read-only/source/scope note.

### Model library
- Card view with real isometric preview image rendered from the actual STL/STEP geometry (lazy-loaded, transparent PNG, colour-coded by type; schematic grid placeholder only as fallback), model ID, name, type/category, grid width × depth, height, format badges, tags, file height, favorite button and identical-copy flag.
- Live search over name, model ID, description, type/category, tags, formats, version, source/license fields, notes and project metadata (diacritic-normalized, multi-token AND semantics).
- Combinable filters: model type, category, grid width, grid depth, grid height (including Unknown), file format (STL/STEP; future formats derived dynamically, unavailable formats marked), origin (Unknown/Custom/External), favorites only, with preview image, with CAD files (STEP etc.).
- URL-synced filter/search/sort state (`#/models?...`), active filter chips with individual removal, Reset all filters, result count live region, sorting options, empty state.
- Mobile filter bottom sheet with live result count and close button.
- Dedicated navigation entries for Bins/Baseplates/Inserts/Accessories via type filter.

### Model detail pages
- General info: name, ID, description, type, category, formats, version, clickable tags.
- Dimensions: grid width/depth/height, documented/measured size in mm with measurement method, unknown handling and catalog notes.
- Preview: generated isometric render of the actual model geometry; neutral schematic placeholder only if the image is missing or fails to load.
- Files & downloads: all available files with format, filename, role, size, path, and relative download link pointing to the original repository file; large files never auto-loaded.
- Modular project section for the 29 baseplate pieces: project name, assembly grid, piece position, piece type, padding features, original assembly map image, and downloadable project resources (`print-guide.txt`, `assembly-map.png`, project `README.md`).
- Source & license section: author, platform/source, original URL, license, own changes, source note — all `Unknown`/explicitly marked where no archive information existed.
- Duplicate pair indicator and link to identical twin (boxo-14xl baseplate pieces).
- Actions: favorite/unfavorite, copy model ID with feedback, share (Web Share API or clipboard fallback) with feedback, back to overview.

### Maintainer Add Model importer
- New route `#/import` ("Add Model" in sidebar/drawer and dashboard quick link) for adding new files without a local toolchain.
- **GitHub connection card:** owner/repo/branch pre-filled from GitHub Pages origin (editable), password-masked personal access token, optional “Remember token” (sessionStorage by default, LocalStorage opt-in, clear button), **Test connection** via GitHub API with status/login/short SHA display. Token never committed or logged; sent only to `api.github.com` as Bearer header.
- **File drop/picker:** multiple STL/STEP/CAD files; max 95 MB; local scanning: SHA-256, size, normalized format; exact STL mesh bounding box (binary + ASCII support), approximate STEP point extent + embedded product-name hints, or manual metadata for other formats.
- **Automatic scan/normalize suggestions:** grid width/depth/height from filename tokens and/or measured mm, version token, German→English description translation, type/category detection, standardized filename `gf_<type>_<w>x<d>_<height>u_<description>[_v<version>].<ext>`, target folder (`bins|baseplates|inserts|accessories/<category>/`, modular project folder support), next stable ID, tags and default Unknown source/license fields.
- **Validation:** duplicate SHA-256 against current catalog and within batch, existing target paths, required fields, width/depth pairing, URL validation, filename characters/length, 95 MB limit; errors block commit and are shown per draft and in summary.
- **Browser preview:** actual isometric PNG generated locally for STL/STEP uploads using the same Three.js scene/lighting/orthographic camera as the repo script (lazy Three.js chunk; lazy OpenCascade WASM from `public/vendor/occt/` for STEP); automatic regeneration on type change; fallback placeholder with warning if preview fails or format unsupported.
- **Editable metadata form:** name, type, category, project folder, description, grid, version, tags, origin/source fields, changes, notes; live standardized filename/path/ID/preview path display.
- **Atomic commit & push:** fetches latest ref/commit/tree/catalog blob from GitHub (re-validates IDs/paths/duplicates against latest remote state), creates blobs for model file(s), preview PNG(s), updated catalog JSON, creates tree with `base_tree`, creates commit with current head as parent, updates branch ref with `force:false`; progress stages, success commit link, draft clearing and reload button. Commit triggers existing GitHub Pages workflow.

### Favorites
- Add/remove on cards and detail page, favorites-only library filter, favorites page with grid, local device notice.
- Persisted in LocalStorage (`gridfinity.favorites.v1`), survives reloads, syncs across tabs via `storage` event, safe with malformed/missing storage. Explicitly marked as device-local, not synchronized.

### Design, navigation, dark mode
- Hand-written design system with CSS variables, calm technical teal/blue palette, rounded cards, tabular numbers, monospace IDs, consistent spacing, accessible focus states and reduced-motion support.
- Mobile-first responsive layout: <1024 px top bar + 5-item bottom navigation + full navigation drawer; ≥1024 px persistent left sidebar. All 8 required navigation destinations present in both.
- Light/dark theme toggle (sidebar on desktop, top bar on mobile), system-default fallback, pre-paint initialization to avoid flash, persistence via LocalStorage (`gridfinity.theme.v1`), dynamic `theme-color`.
- 360 px mobile viewport tested without horizontal overflow on dashboard, library and detail pages.

### PWA and offline
- `public/manifest.webmanifest`: app name/short name, description, standalone display, relative `start_url`/`scope`, theme/background colors, 192/512/maskable PNG icons (+ apple touch icon, favicon SVG).
- `public/sw.js`: precaches app shell/index/JS/CSS/manifest/icons/catalog JSON on install; network-first navigation and JSON with cache fallback; stale-while-revalidate static assets/images; does not intercept/cache STL/STEP model files or TXT/MD resources; cache version injected per build; old caches deleted on activate; skipWaiting + clients.claim.
- Online/offline indicator in navigation/drawer; offline detail pages mark downloads as **Unavailable offline** and show warning; cached catalog, dashboard, filters and previously loaded assembly maps work offline; stale data is avoided via network-first JSON and navigation + content-hash cache versioning.

### Data, safety and security
- Canonical JSON catalog `public/data/catalog.json` (schema 1.0.0) with 94 models, stable unique IDs (`GF-BIN-#####`, `GF-BASE-#####`, `GF-ACC-#####`), formats/files, dimensions, tags, source/license, project resources, duplicate references, notes, SHA-256 and original path.
- Runtime validation in `src/lib/catalog.ts` skips malformed records with warnings instead of crashing; validator script `scripts/validate_webapp_catalog.py` verifies schema, file existence, relative paths, sizes, hashes, unique IDs and complete repository coverage.
- No backend, registration, login, upload, tracking, API keys, cookies or paid services. LocalStorage only for favorites and theme. Read-only public catalog.
- Relative paths everywhere: Vite `base: "./"`, hash routing, relative manifest/icons/JSON, `resolveAssetUrl()` against `document.baseURI`; build plugin copies referenced repository files into `dist/` preserving paths. Tested under `/gridfinity-collection/` subpath.

## 3. Technologies used

| Component | Technology |
|---|---|
| Runtime | React 19.3.1, React DOM 19.3.1 |
| Language | TypeScript 5.9.3 (strict) |
| Build/dev server | Vite 8.4.4, `@vitejs/plugin-react` 5.2.0 |
| Styling | Hand-written CSS (design tokens, light/dark themes, mobile-first) |
| Routing | Custom hash router (no dependency) |
| PWA | Hand-written manifest + service worker + generated PNG icons |
| Data validation | Python 3 standard library script + TypeScript runtime validator |
| Unit tests | Vitest 4.1.12 |
| E2E tests | Playwright-core 1.66.0 with local Chromium + local subpath static server |
| Preview rendering | Three.js (lazy chunk in app, dev script in headless Chromium) + occt-import-js (Node script + lazy browser WASM in `public/vendor/occt/`) |
| GitHub writes (Add Model page) | GitHub REST Git Data API called directly from browser `fetch` with user-supplied fine-grained PAT |
| CI | GitHub Actions (Node 22, `npm ci`, validation, unit tests, build, official Pages actions) |

Production dependencies: only `react` and `react-dom`.

## 4. Repository structure (web app additions)

```text
index.html, package.json, package-lock.json, vite.config.ts, tsconfig.json, vitest.config.ts
src/
  main.tsx, App.tsx, styles.css, vite-env.d.ts
  lib/        types.ts, catalog.ts, catalogLoader.ts, favorites.ts, url.ts,
              modelImport.ts, previewRenderer.ts, githubClient.ts
  hooks/      useCatalog.ts, useHashRoute.ts, useFavorites.tsx, useTheme.ts,
              useOnlineStatus.ts, useInstallPrompt.ts
  components/ Layout.tsx, ModelCard.tsx, ModelPreview.tsx, SearchBar.tsx, Icon.tsx
  pages/      DashboardPage.tsx, ModelsPage.tsx, ModelDetailPage.tsx,
              FavoritesPage.tsx, ImportPage.tsx, AboutPage.tsx
assets/images/previews/<ID>.png (94 generated isometric previews, 640×400)
public/
  data/catalog.json, manifest.webmanifest, sw.js, favicon.svg, icons/*.png,
  vendor/occt/ (occt-import-js JS/WASM + license texts)
tests/
  catalog.test.ts (Vitest), e2e.mjs (Playwright E2E)
scripts/
  validate_webapp_catalog.py (new), generate_previews.mjs (new), generate_catalog.py (existing, still passing)
.github/workflows/deploy.yml
docs/
  webapp-architecture.md, json-schema.md, deployment.md, user-guide.md, webapp-report.md
```

Existing model folders (`bins/`, `baseplates/`, `accessories/`, etc.), original files, `docs/agent-instructions.md` (formerly `AGENT_INSTRUCTIONS.md`), `docs/webapp-instructions.md` (formerly `WEBAPP_INSTRUCTIONS.md`) and all prior Git history are preserved. `node_modules/`, `dist/`, test artifacts and existing ignored system metadata are excluded via `.gitignore`.

## 5. Integrated models

**94 model files integrated** (exactly all files in the categorized model folders; **91 unique geometries by SHA-256**):

| Type | Count | Details |
|---|---:|---|
| Bins | 62 | 45 standard (27 STL + 18 STEP), 8 custom (round trays + catch-all), 9 specialized (screw organizer, measuring tool holders, pen holder, lathe holders) |
| Baseplates | 31 | 2 standard STL + 29 modular pieces (21 STEP + 8 STL across 3 projects) |
| Inserts | 0 | No insert models exist in the repository; filter/navigation accurately show 0 |
| Accessories | 1 | Desk baseplate holder STL |
| **Total** | **94** | 51 STL, 43 STEP; 2 distinct formats |

- All 3 exact duplicate pairs in `boxo-14xl-links` are integrated with duplicate relations and notes; no file was deleted.
- All 3 existing assembly maps and print guides + 3 project READMEs are linked as project resources and copied to the deployment artifact.
- All 94 models have `source.author`, `source.platform`, `source.license` = `Unknown`, `source.url` = `null`, matching the archive documentation; no source/license/author information was invented.
- Every model has a **real isometric preview image** generated directly from its original STL/STEP geometry (`assets/images/previews/<ID>.png`, 640×400 transparent PNG, ~4.1 MB total): 51 STL files parsed directly, 43 STEP files tessellated with OpenCascade (`occt-import-js`) and rendered with Three.js in headless Chromium (orthographic view direction (1,1,1), soft shadow, type colours). No external or fabricated images were used; a neutral schematic placeholder remains as fallback. All 94 preview paths exist and load; existing assembly maps remain separate project resources.

## 6. Build and test results

All commands were run locally in `/home/karsten/coding/gridfinity-collection` on 2026-12-17.

| Check | Command | Result |
|---|---|---|
| JSON catalog validation | `npm run validate:catalog` (`python3 scripts/validate_webapp_catalog.py`) | **PASS** — 94 models (accessory 1, baseplate 31, bin 62); formats step 43, stl 51; 94 unique files verified with sizes and SHA-256; all repository model files covered |
| Unit tests | `npm test` | **PASS** — 2 test files, **39/39 tests passed** (catalog integrity/previews/search/filters/favorites + import scanning, German translation, STL binary/ASCII parsing, STEP scanning, filename/path/ID building, duplicate/path/URL/size validation, commit plan construction, base64 helpers, GitHub client mocked connection/error handling) |
| TypeScript check | included in `npm run build` (`tsc --noEmit`) | **PASS** — no errors |
| Production build | `npm run build` | **PASS** — Vite 8.4.4 build completed; `dist/` ~106 MB including copied original files, 94 preview PNGs and lazy OpenCascade vendor files; all 94 model files + 94 previews + 3 guides + 3 maps + 3 READMEs copied; Three.js emitted as separate lazy chunk (~741 KB, only loaded for preview rendering); service worker build version injected |
| Local dev server | `npm run dev` on local port + HTTP checks | **PASS** — index HTTP 200, `/data/catalog.json` HTTP 200, model download endpoint HTTP 200 (`model/stl`, correct content length) |
| Preview generation | `npm run generate:previews` (`scripts/generate_previews.mjs`) | **PASS** — **94/94** isometric previews generated (51 STL, 43 STEP; 0 failures) into `assets/images/previews/`, 4.1 MB total; catalog preview paths updated; visual contact-sheet inspection of all 94 previews passed |
| E2E browser tests | `npm run test:e2e` (Chromium headless, `dist/` served under `http://127.0.0.1:<port>/gridfinity-collection/`) | **PASS** — **412/412 checks passed**, including all 94 dist model files with matching SHA-256, all 94 preview files, and Add Model workflow with mocked GitHub API |
| README catalog check | `npm run check:catalog` | **PASS** |
| Visual inspection | Desktop + 360 px mobile screenshots of dashboard, library and detail pages + contact sheet of all 94 previews | **PASS** — layout, dark/light styles, real isometric model previews, navigation, assembly maps rendered correctly; no horizontal overflow |
| GitHub Actions deployment | Push to `main`, run `50156017976` | **PASS** — build job (validation, unit tests, build, artifact upload) and deploy job succeeded; live URL verified |
| Live deployment check | HTTP HEAD/GET + headless browser test on `https://karst3nl.github.io/gridfinity-collection/` | **PASS** — index/JSON/manifest/sw HTTP 200; live mobile dashboard shows 94/62/31/0/1/2; detail download link resolves to live STEP file (HTTP 200, 15,943,662 bytes); service worker scope correct; no console errors |

E2E coverage highlights (280 checks):

- Dashboard loads and shows computed values 94 / 62 / 31 / 0 / 1 / 2; six stat cards; categories; recent models.
- Global search navigates to filtered library; search by name/ID/tags/description/format works.
- Combined filters type+width+depth+format return expected 3 models; CAD filter returns 43; preview filter keeps 94 models with loaded preview images; origin filters work; empty state via Custom/External origin; active chips, reset, URL query sync, sorting.
- Favorites: write to LocalStorage, favorites-only filter, favorites page device-local label, survives reload, removal updates view.
- Detail pages: Screw Organizer (GF-BIN-0061) name/ID/dimensions/description/source; generated isometric preview image loaded from `/gridfinity-collection/assets/images/previews/GF-BIN-0061.png` (HTTP 200); copy ID and share feedback; back link; download link resolves to `http://…/gridfinity-collection/bins/specialized/gf_bin_7x7_6u_screw-organizer.step`, HTTP 200 and correct 15,943,662 byte size.
- Modular piece (GF-BASE-0024): project name, 17 × 9 assembly grid, piece A1, assembly map image is loaded (`naturalWidth > 0`) from the relative subpath, print guide downloadable with intact original text, baseplate STL download exists (545,084 bytes).
- Duplicate pair GF-BASE-0018 links to identical twin GF-BASE-0015.
- Dark mode toggle changes theme/styles and persists after reload; About page documents data source/privacy/LocalStorage.
- Mobile 360 × 760 viewport: bottom nav visible, sidebar hidden, top header visible, no horizontal overflow on dashboard/library/detail; filter sheet opens/updates/closes; full drawer contains all 8 required navigation destinations; mobile Bins navigation returns 62 models.
- PWA: manifest valid with relative start_url/scope and existing icons; service worker registered below `/gridfinity-collection/` and controls page; build version injected; app shell + JS + `data/catalog.json` cached; no `.stl`/`.step` files cached/preloaded; loaded model preview images and assembly map images cached after load.
- Offline: offline indicator appears; detail downloads disabled/marked unavailable; offline reload renders cached app/catalog; dashboard and filtered library work offline with cached JSON; cached assembly map and cached generated preview image work offline; reconnect restores online state.
- Add Model import page: navigation/labels/security; token field is password; default repo prefill; scan of synthetic STL (exact 83.5 × 125.5 × 42 mm, subtractive filename normalization, ID GF-BIN-0063, target bins/custom path) and modified STEP copy (approx point extent, new-gauge-holder filename, specialized path, ID GF-BIN-0064); duplicate SHA-256 of existing GF-ACC-0001 blocked and removable; browser-built isometric previews generated for both STL and STEP; token stored in sessionStorage only; connection test mocked as tester; commit summary counts 5 blobs; mocked GitHub API commit creates blobs for 2 model files + 2 previews + catalog JSON, tree with base_tree and exact paths, commit with parent/message, non-force ref update; committed catalog contains 96 models with correct new entries; uploaded STL byte-identical; preview PNG valid; success commit link shown; drafts clear after success.
- No uncaught page errors and no unexpected console errors.

## 7. GitHub Actions configuration

Workflow file: `.github/workflows/deploy.yml`

- Trigger: push to `main`, manual `workflow_dispatch`.
- Permissions: `contents: read`, `pages: write`, `id-token: write`.
- Concurrency group `pages`, `cancel-in-progress: false`.
- Build job: checkout, Node 22 setup with npm cache, `npm ci`, `npm run validate:catalog`, `npm test`, `npm run build`, `actions/configure-pages@v5`, `actions/upload-pages-artifact@v3` (`path: dist`).
- Deploy job: `needs: build`, environment `github-pages`, `actions/deploy-pages@v4`.

**Status:** workflow executed successfully on GitHub for commit `1ae1937` — run `50156017976` (`Deploy to GitHub Pages`, 2026-12-17): build job 21 s success, deploy job 9 s success, including catalog validation, unit tests, build, artifact upload and Pages deploy.

## 8. GitHub Pages configuration

- Vite `base: "./"`, hash routing and relative data/download/manifest paths were verified locally under a simulated `/gridfinity-collection/` subpath and on the live GitHub Pages deployment. All built asset/JSON/download/related-file URLs resolved correctly.
- GitHub Pages source is **GitHub Actions** and the workflow was triggered by pushing `main` (commit `1ae1937`).
- **Deployment status:** live and verified at **https://karst3nl.github.io/gridfinity-collection/**.

## 9. Known limitations

- Preview images are generated isometric renders of the actual STL/STEP geometry (orthographic view, uniform lighting, type colours; STEP tessellation is a display approximation). A neutral schematic grid placeholder is kept as fallback; three existing modular assembly maps are shown as separate project resources.
- All model authors, platforms, URLs and licenses are `Unknown` (no archive evidence); no license was invented.
- Favorites are LocalStorage-only, device-specific and not synchronized.
- Offline downloads of model files are unavailable; only app shell/JSON/previously loaded images are cached. STL/STEP files are intentionally never preloaded/cached automatically.
- Service worker/PWA installation behavior is production-build only; browser support and install prompts vary by browser/OS.
- 0 insert models exist; filters/categories display 0 honestly.
- No backend; public browsing is read-only. The Add Model page provides direct commit/push for new files only (no editing/deleting existing models, no PR creation, no QR/drawer assignment yet).
- The Add Model page requires a fine-grained GitHub PAT (Contents read/write) and internet; tokens are stored in sessionStorage by default or LocalStorage only with explicit opt-in. Actual remote write calls were verified with a mocked GitHub API in E2E tests; no real commit was pushed by the test suite. GitHub API write calls require the token to have Contents read/write on this repository.
- Add Model scanning: STL exact; STEP extents approximate point extents plus OpenCascade tessellation for preview; other formats require manual metadata and show placeholder preview. Files >95 MB are rejected (GitHub API limits). Direct pushes to the configured branch trigger the Pages workflow; concurrent remote changes fail safely on ref update (no force-push).
- E2E test script relies on a local Chromium executable (uses cached Playwright Chromium or `PLAYWRIGHT_CHROMIUM_EXECUTABLE`); it is not part of the GitHub Actions workflow (workflow runs validation, unit tests and build).

## 10. Necessary manual steps

1. ~~Push changes to GitHub and enable GitHub Pages (GitHub Actions)~~ — done; workflow run `50156017976` succeeded.
2. Optionally verify the PWA install prompt and offline behavior on a real smartphone over HTTPS (local and automated browser offline tests passed; physical-device install prompt depends on browser/OS).
3. Optionally update the GitHub Actions to newer major versions to remove Node 20 deprecation notices.
4. Add verified author/source/license metadata if known. Preview images are now rendered from the real model geometry; replace them only with verified user-provided photos if desired.
5. To use the Add Model page, create a fine-grained GitHub personal access token for `karst3nl/gridfinity-collection` with **Contents: Read and write** (and Metadata: Read). Real GitHub write calls were not executed by the automated tests; the first live import should be reviewed on GitHub before relying on it.

## 11. Application URL

- **Live URL (verified):** https://karst3nl.github.io/gridfinity-collection/ (redeployed after the Add Model feature; see final workflow run)
- **Local dev URL:** http://127.0.0.1:5173/ (`npm run dev`)
- **Local preview:** `npm run preview` (default http://127.0.0.1:4173/)
