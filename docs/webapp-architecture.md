# Web App Architecture

## Overview

The Gridfinity Database web app is a fully static, client-side single-page application built with **React 19**, **TypeScript**, and **Vite 8**. It loads the complete model catalog from a structured JSON file at runtime (`public/data/catalog.json`) and links directly to the original repository files using relative paths.

There is no backend, no authentication, no database service, no API key, and no external tracking. The production build is a static folder (`dist/`) suitable for GitHub Pages, including deployments below a repository subpath.

```text
public/data/catalog.json  ──fetch──▶  validateCatalog()  ──▶  React app
        ▲                                                       │
        │ repository-relative paths                            ├─ Dashboard
        │                                                       ├─ Model library (search + filters)
   bins/ baseplates/                                            ├─ Model detail + downloads
   accessories/ (original files)                                ├─ Favorites (LocalStorage)
        │                                                       └─ About / PWA
        └──────── copied into dist/ at build time (Vite plugin)
```

## Technology choices

| Area | Choice | Notes |
|---|---|---|
| UI | React 19 + React DOM | Only runtime dependencies; no component/UI library |
| Language | TypeScript 5.9 (strict) | `noUnusedLocals`, `noUnusedParameters`, strict null checks |
| Build tool | Vite 8 | `base: "./"` for relative asset paths |
| Routing | Small custom hash router (`src/lib/url.ts`, `src/hooks/useHashRoute.ts`) | No router dependency; deep links work on static hosting without server rewrites |
| Styling | Hand-written CSS design system (`src/styles.css`) | CSS variables, light/dark themes, mobile-first breakpoints |
| Icons | Inline SVG component (`src/components/Icon.tsx`) | No icon font or icon package |
| Testing | Vitest (unit) + Playwright-core (E2E) | Dev dependencies only |
| PWA | Hand-written `public/manifest.webmanifest`, `public/sw.js`, generated PNG icons | No PWA framework dependency |
| Preview rendering | `three` + `occt-import-js` (dev dependencies) via `scripts/generate_previews.mjs` | STL parsed directly; STEP tessellated with OpenCascade and rendered in headless Chromium |

## Source structure

```text
index.html                     Vite entry HTML (relative manifest/icon paths, theme pre-init)
src/
├── main.tsx                   React mount + production service worker registration
├── App.tsx                    Route switch, catalog loading/error states, layout wiring
├── styles.css                 Design tokens, layout, components, responsive rules, dark mode
├── lib/
│   ├── types.ts               Catalog/model TypeScript interfaces
│   ├── catalog.ts             Runtime validation, search/filter/sort, stats, path resolution
│   ├── catalogLoader.ts       Fetch JSON relative to document.baseURI
│   ├── favorites.ts           LocalStorage parse/serialize/toggle helpers
│   └── url.ts                 Hash route parse/build helpers
├── hooks/
│   ├── useCatalog.ts          Load/retry catalog data
│   ├── useHashRoute.ts        Hash navigation + query params
│   ├── useFavorites.tsx       Favorites context (LocalStorage + cross-tab sync)
│   ├── useTheme.ts            Light/dark theme with persistence
│   ├── useOnlineStatus.ts     navigator.onLine + online/offline events
│   └── useInstallPrompt.ts    beforeinstallprompt install button support
├── components/
│   ├── Layout.tsx             Desktop sidebar, mobile header, bottom nav, drawer
│   ├── ModelCard.tsx          Model card with favorite button
│   ├── ModelPreview.tsx       Lazy isometric preview image with schematic fallback
│   ├── SearchBar.tsx          Accessible search input
│   └── Icon.tsx               Inline SVG icon set
└── pages/
    ├── DashboardPage.tsx      Computed stats, quick access, categories, recently added, search
    ├── ModelsPage.tsx         Library with URL-synced filters, mobile filter sheet, empty state
    ├── ModelDetailPage.tsx    Detail view, files/downloads, source/license, project resources
    ├── FavoritesPage.tsx      Device-local favorites overview
    └── AboutPage.tsx          Data source, privacy, PWA/install info, adding models

assets/images/previews/        94 generated isometric PNG previews (<MODEL_ID>.png, 640×400)
public/
├── data/catalog.json          Canonical structured model database (schema 1.0.0)
├── manifest.webmanifest       PWA manifest
├── sw.js                      Service worker (build version injected by Vite plugin)
├── favicon.svg
└── icons/                     Generated app icons (192/512/maskable/apple-touch)
```

## Data flow and resilience

1. `useCatalog` fetches `data/catalog.json` relative to `document.baseURI` (`loadCatalog`).
2. `validateCatalog` validates the raw JSON at runtime. Invalid individual records, duplicate IDs or missing fields are skipped with warnings rather than crashing the app; missing optional fields are normalized to safe defaults.
3. Filters are represented in the URL hash query (`#/models?type=bin&width=4&format=step&q=screw`), so search/filter states are shareable and the back/forward history works. Filtering is synchronous client-side over 94 records.
4. Search runs over name, ID, type, category, description, tags, formats, version, source/license fields, notes, project metadata and grid tokens. Multiple words are combined with AND semantics after diacritic normalization.
5. Download URLs are built with `resolveAssetUrl(relativePath)`, which resolves each repository-relative path against `document.baseURI` (working at `/` and below `/gridfinity-collection/`). Model files are never fetched by the app itself — only when the user clicks a download link.
6. Favorites are persisted in `LocalStorage` (`gridfinity.favorites.v1`); theme preference uses `gridfinity.theme.v1`. Both are local-only and guarded against storage errors.

## UI / UX design system

- **Mobile first:** the base stylesheet targets small smartphones; demos/tests verify a 360 × 760 px viewport without horizontal overflow.
- **Responsive navigation:** desktop (≥1024 px) shows a persistent left sidebar; mobile/tablet uses a fixed top bar, a 5-item bottom navigation bar and a full navigation drawer. All required destinations (Dashboard, All Models, Bins, Baseplates, Inserts, Accessories, Favorites, About) are always reachable.
- **Design tokens:** light and dark palettes are defined as CSS custom properties in `:root` / `[data-theme="dark"]`; spacing, radii, shadows, type sizes and category/format color accents are consistent across pages.
- **Theme:** initialized before first paint via an inline script reading LocalStorage/system preference; toggle persists to LocalStorage and updates `theme-color`.
- **Cards:** model cards show a real isometric preview rendered from the model's actual STL/STEP geometry (lazy-loaded; transparent PNG colour-coded by type) with a neutral schematic grid placeholder as fallback if an image is missing or fails to load, plus ID, name, type/category, grid/height chips, format badges, tags and favorite button.
- **Detail view:** general info, dimensions (grid + documented/measured mm), files with verified relative download links, large isometric preview image (same fallback), project resources (including the three existing assembly maps), source & license fields (all `Unknown` where not recorded), duplicate-pair links, catalog notes, SHA-256 and original path.
- **Accessibility:** semantic landmarks, skip link, focus-visible outlines, aria labels/pressed states, dialog semantics for drawer/filter sheet, Escape handling, live regions for copy/share feedback and result counts, reduced-motion support.

## Build and asset pipeline (`vite.config.ts`)

- `base: "./"` makes all built HTML asset references relative (`./assets/...`).
- A custom Vite plugin (`gridfinity-catalog-assets`):
  - In dev mode, serves catalog-referenced model and related files from the repository root through middleware so download links work during `npm run dev`.
  - In build mode (`closeBundle`), reads `public/data/catalog.json` and copies every referenced model file, related file and preview into `dist/` at its repository-relative path. Missing files fail the build. No model files or generated previews are duplicated in Git (`assets/images/previews/` is their single committed location).
  - Injects a content-based `BUILD_VERSION` into `dist/sw.js` so each deployment uses new cache names and removes stale caches.
- `dist/` contains the app shell, `data/catalog.json`, icons/manifest/service worker and original files (54 MB+). Large STL/STEP files are static download targets only.

## PWA and offline strategy

- `manifest.webmanifest`: standalone display, relative `start_url`/`scope` (`./`), name/short name, theme/background colors, 192/512/maskable icons.
- `sw.js`:
  - **Install:** precaches app shell (`./`, `index.html`, manifest, icons), parses built `index.html` to precache hashed JS/CSS assets, and precaches `data/catalog.json` in a separate data cache.
  - **Activate:** deletes caches with older build versions; claims clients.
  - **Fetch:**
    - Navigation → network-first with cache fallback to cached `index.html`.
    - `data/catalog.json` → network-first with cache fallback (fresh data online, cached offline).
    - Static assets/images → stale-while-revalidate, so previously loaded preview/assembly-map images work offline.
    - STL/STEP/3MF/OBJ/SCAD/F3D/FCStd downloads and TXT/MD resources are not intercepted or cached automatically.
  - Service worker registration happens only in production builds (`import.meta.env.PROD`) and uses paths relative to `document.baseURI`.

## Preview image generation

`npm run generate:previews` (`scripts/generate_previews.mjs`) creates one transparent 640×400 PNG per model in `assets/images/previews/<MODEL_ID>.png` and writes the relative path into each catalog entry's `preview` field:

- **STL (51 files):** binary STL parsed directly into triangles; vertex normals recomputed by Three.js.
- **STEP (43 files):** tessellated with OpenCascade via `occt-import-js` (millimetres, bounding-box ratio deflection 0.001, angular deflection 0.35) to preserve real B-rep geometry.
- **Rendering:** headless Chromium + Three.js WebGL; orthographic true-isometric view direction `(1, 1, 1)`, model rotated Z-up→Y-up, automatically centred and framed with 16% padding; hemisphere + key/fill/rim directional lights; soft ground shadow on transparent background; type-based material colour (bins teal, baseplates blue, inserts violet, accessories rose).
- **No invented imagery:** previews contain only geometry from the original files. For missing/failed images the UI falls back to the labelled schematic grid placeholder. Existing assembly maps remain separate project resources.
- Regeneration is deterministic for the same geometry, renderer version and script. Requires the dev dependencies and a local Chromium executable (same discovery as E2E tests).

## Security and privacy

- No API keys, tokens, credentials, cookies, analytics or external runtime services.
- No form uploads or write endpoints; visitors cannot change repository data.
- LocalStorage stores only favorites and the theme choice.
- External links open with `rel="noreferrer"`; only the repository link on the About page and source URLs (currently none) are external.
- Runtime data validation prevents malformed catalog records from crashing the UI.

## Extensibility roadmap

The current version is intentionally read-only. The architecture keeps data/UI separated so future features can be added without a rewrite:

- Model creation/editing from mobile would require a backend or GitHub-based workflow; the catalog JSON schema and validation layer can be reused.
- Favorites syncing/collections could replace the `FavoritesProvider` storage adapter.
- QR scanning / drawer/baseplate assignment could map scanned IDs to `ModelRecord` IDs and project/assembly grid metadata.
- Additional formats/types are supported by adding files to `public/data/catalog.json`; filter options are derived dynamically from the catalog.

## Known limitations

- Preview images are generated isometric renders of the actual model geometry (orthographic, uniform lighting/scale per card, STEP tessellation is a display approximation). They are not photographs or external assets; existing assembly maps are shown separately as project resources on modular baseplate detail pages.
- Favorites are device-local and not synchronized.
- Offline model downloads are unavailable unless files happen to be in the browser cache; the UI marks them unavailable offline. The app does not proactively download 3D files.
- Source, author, platform, URL and license data are `Unknown` for all models because the original archive contained none.
- Insert models are not present in the collection; the Inserts filter/page exists and correctly shows 0 results.
- Service worker/PWA features are active in production builds (not in `npm run dev`).
