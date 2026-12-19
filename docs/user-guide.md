# User Guide

The Gridfinity Collection Database is a mobile-first web app for browsing the Gridfinity models in this repository, checking documentation and downloading original files.

## Opening the app

- **Published URL:** `https://karst3nl.github.io/gridfinity-collection/` (deployed via GitHub Pages; see [deployment.md](deployment.md)).
- **Local:** run `npm install`, then `npm run dev` and open `http://127.0.0.1:5173/`.
- Add it to your phone's home screen via the browser menu (“Add to Home Screen” / “Install app”) in production builds. On the About page an **Install app** button appears when the browser supports the install prompt.

## Navigation

- **Desktop/tablet (≥1024 px):** persistent sidebar with Dashboard, All Models, Bins, Baseplates, Inserts, Accessories, Favorites and About.
- **Smartphone/tablet (<1024 px):** fixed top bar with the global 42 mm / 50 mm grid switch, plus header with search link, online indicator and dark-mode toggle; bottom bar with Home, Models, Bins, Favorites and More. **More** opens a drawer with the complete navigation list.
- **Global grid switch:** an iOS-style toggle fixed at the top edge of the screen switches the entire app between the 42 mm and 50 mm grid collections. The selection persists locally (`gridfinity.gridUnit.v1`).

## Dashboard

- Shows collection statistics for the currently selected grid unit, computed live from `public/data/catalog.json`: total models, counts by type (bins, baseplates, inserts, accessories) and number of file formats.
- **Global search** searches names, IDs, descriptions, categories, tags and formats; submitting jumps to the filtered model library.
- **Quick access by type** links to Bins, Baseplates, Inserts and Accessories.
- **Popular categories** shows model counts per catalog category (Standard, Modular, Specialized, Custom, Other).
- **Recently added** shows the latest catalog entries with model cards.

## Model library, search and filters

Open **All Models** (or a type page) to browse cards showing a real isometric preview rendered from the model's actual STL/STEP geometry, model ID, name, type/category, grid width × depth, height, available file formats, tags, file height/size and favorite button.

Search fields:

- model name, model ID, description, category, tags, file formats, source/license fields, notes, project information.

Filters (all combinable with AND):

- **Model type:** Bins, Baseplates, Inserts, Accessories
- **Category:** Standard, Custom, Specialized, Modular, Other (derived from catalog)
- **Grid size:** Width, Depth, Height (including Unknown where documented values are missing) within the globally selected 42 mm or 50 mm grid
- **File format:** available formats (STL, STEP); unavailable formats are marked “not in collection”
- **Origin:** Unknown, Custom construction, External model
- **More filters:** Favorites only, With preview image, With CAD files (STEP etc.)

Additional behavior:

- Results and URL update without page reload; active filters appear as removable chips and filter state is kept in the URL query.
- **Reset all filters** restores the full library.
- On smartphones/tablets the filter panel opens as a bottom sheet; use **Show N results** to close it.
- Sorting options: Catalog ID ascending/descending, Name A–Z/Z–A, Largest grid first, Tallest first.
- Filters can validly return 0 results (e.g. empty categories or origins); an explanatory empty state with reset button is shown. Models with generated previews are returned by the preview filter (all STL/STEP models normally have one).

## Model detail page

Click any card to open its detail view:

- **General information:** name, model ID, description, type, category, formats, version, tags (clickable tags search the library).
- **Dimensions:** grid width/depth, height in U (or Unknown), measured/documented size in mm with measurement method, and catalog notes.
- **Preview:** generated isometric image of the actual model geometry (transparent PNG, colour-coded by type). If an image is missing or fails to load, a neutral schematic placeholder is shown as fallback — no fabricated model images.
- **Files & downloads:** every file with format badge, filename, role, size, path and a **Download** button resolving to the original repository file via relative path. Large STL/STEP files are only downloaded when you click the button — never loaded automatically.
- **Modular project (for baseplate pieces):** project name, assembly grid, piece position, type, padding features, the original assembly map image and project resources (print guide, assembly map, README).
- **Source & license:** author, platform/source, original URL, license, own changes and source notes. All fields are explicitly marked **Unknown** because no author/license metadata exists in the archive. Verify rights with the creator before reuse.
- **Identical copies:** duplicate baseplate piece pairs (boxo-14xl set) are flagged with a note and a link to the twin.
- **Actions:** favorite/unfavorite, **Copy ID**, **Share** (Web Share API or copy link fallback), **Back to all models**.

## Favorites (device-local)

- Tap the heart on any model card or detail page to add/remove a favorite.
- Favorites are stored in the browser's LocalStorage (`gridfinity.favorites.v1`), survive page reloads on the same device/browser, and can be viewed in **Favorites** or filtered in the library. The Favorites page shows favorites for the currently selected grid unit.
- **Favorites are device-specific and are not synchronized** between phones, tablets, browsers or computers. Clearing site data removes them.

## Dark mode

- Use the sun/moon toggle in the sidebar (desktop) or top bar (mobile).
- Defaults to the system color scheme if no preference is stored; the selected theme is saved locally (`gridfinity.theme.v1`).

## Offline and PWA

- In production builds a service worker caches the app shell, JSON catalog and previously loaded images.
- After loading the app online, you can reload and browse the dashboard, search/filter library, favorites and detail pages offline using cached data.
- Model download buttons for STL/STEP files are **not** stored locally; when offline they change to **Unavailable offline** with an explanatory warning. Related `.txt`/`.md` resources also require a connection.
- Previously loaded assembly map images remain available offline.
- Online navigation, catalog JSON and static asset requests use network-first or cache refresh strategies so updated deployments replace stale data; the cache name is versioned per build.

## Data notes / limitations

- Model files are cataloged by type: bins, baseplates, inserts and accessories; current counts are computed live on the dashboard and listed in the root `README.md`.
- The original archive contained no preview images; the web preview images are isometric renders generated from the real STL/STEP geometry. Assembly maps exist only for the three modular baseplate projects and are shown separately as project resources.
- All source/author/license fields are `Unknown`; do not assume reuse rights.
- Some dimensions/height units are documented as `Unknown` (e.g. pen holder, 4-jaw chuck holder, round trays); measured values are provided where available.
- Public browsing is read-only. Maintainers can add new models via the **Add Model** page (`#/import`) with a GitHub personal access token; existing models cannot be edited or deleted in the app.
- The catalog contains both 42 mm-grid and 50 mm-grid models; the global top toggle selects which grid the page displays.

## Adding new models (maintainers)

Open **Add Model** in the sidebar/drawer (or dashboard quick link):

1. **GitHub connection:** enter a fine-grained personal access token for this repository with **Contents: Read and write** and click **Test connection**. Owner/repo/branch are pre-filled from the GitHub Pages URL. The token is sent only to `api.github.com`; it is kept in sessionStorage by default and only saved in LocalStorage if you tick “Remember token” (clear it with **Clear token**).
2. **Select files:** drop or choose one or more STL/STEP/CAD files (max 95 MB each).
   - STL files are parsed locally for exact bounding-box dimensions; STEP files are scanned for approximate point extents and product names. Other supported formats get manual metadata. The draft grid unit defaults to the currently selected global grid (42 mm or 50 mm).
3. **Review drafts:** each file gets a suggested standardized filename (`gf_<type>_<width>x<depth>_<height>u_<description>[_v<version>].<ext>`), target folder, next stable catalog ID, tags and a browser-rendered isometric preview. Edit name, type, category, project folder (modular baseplates), description, grid, version, tags, source/license and notes as needed.
   - Duplicate SHA-256 hashes, existing target paths, invalid grid input, invalid URLs or missing fields are shown in red and block the commit. Remove unwanted drafts with the trash button.
4. **Commit & push:** review the commit message, confirm the checkbox, and click **Commit & Push to GitHub**. The app fetches the latest branch state, validates again, uploads model file(s), preview PNG(s) and updated `public/data/catalog.json` as one atomic commit and updates the branch without force-push. The UI shows progress and the new commit link; the GitHub Pages workflow then rebuilds the site (wait for it, then reload the app).
