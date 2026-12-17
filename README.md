# Gridfinity Collection

A curated, clearly organized collection of Gridfinity models: standard and custom bins, standard and modular multi-piece baseplates, tool holders, and desk accessories. This repository brings an existing private archive into a consistent, documented and long-term maintainable structure without altering any model geometry or discarding any original file.

**Contents at a glance:** 94 model files (51 STL, 43 STEP) in 6 category groups, plus original modular-baseplate print guides and assembly maps. All original files are preserved; filenames were standardized and files moved into type-based folders. See [docs/inventory.md](docs/inventory.md) for the complete original-to-new mapping and [docs/organization-report.md](docs/organization-report.md) for the organization report.

**Web App:** a static, mobile-first React/TypeScript/Vite database with search, filters, detail pages, local favorites, dark mode, PWA/offline support and direct original-file downloads. It is deployed via GitHub Pages at **https://karst3nl.github.io/gridfinity-collection/** (see [docs/deployment.md](docs/deployment.md)).

## Table of Contents

- [Web App](#web-app)
- [Repository Structure](#repository-structure)
- [Model Categories](#model-categories)
- [Model Overview](#model-overview)
- [Model Sources](#model-sources)
- [CAD Files](#cad-files)
- [Printing](#printing)
- [Documentation](#documentation)
- [Contributions](#contributions)
- [License](#license)

## Web App

The **Gridfinity Database** web app turns `public/data/catalog.json` into a fast, responsive model library:

- **Dashboard** with dynamically computed statistics, global search, quick-access categories, category distribution and recently added models.
- **Model library** with live search (name, ID, description, category, tags, formats), combinable filters (type, category, grid width/depth/height, format, origin, favorites, preview, CAD files), sorting and URL-synced filter state.
- **Detail pages** with dimensions, documented/measured sizes, file list and relative **Download** links to the original repository files, project resources (print guides, assembly maps), source/license fields (marked `Unknown`), copy ID, share and favorite actions.
- **Favorites** persisted locally in the browser (device-specific, not synchronized).
- **Dark mode**, mobile-first navigation (sidebar on desktop, top bar + bottom navigation + menu drawer on mobile), PWA manifest and service worker with offline caching.
- **Static & free:** no backend, no tracking, no API keys. Large STL/STEP files are never loaded automatically; they are downloaded only on explicit click. No preview images were invented — cards show a neutral schematic placeholder.

Local development:

```bash
npm ci
npm run validate:catalog
npm test
npm run dev      # http://127.0.0.1:5173/
npm run build
npm run test:e2e # production build served below /gridfinity-collection/
```

The app is publicly reachable via GitHub Pages after the `Deploy to GitHub Pages` workflow succeeds.

Documentation: [architecture](docs/webapp-architecture.md) · [JSON schema](docs/json-schema.md) · [deployment](docs/deployment.md) · [user guide](docs/user-guide.md) · [web app report](docs/webapp-report.md).

## Repository Structure

```text
.
├── README.md
├── AGENT_INSTRUCTIONS.md
├── WEBAPP_INSTRUCTIONS.md
├── LICENSE
├── .gitignore
├── index.html               # Vite entry page (relative manifest/icon paths)
├── package.json
├── package-lock.json
├── vite.config.ts           # Relative base, catalog file copy + service worker versioning
├── tsconfig.json
├── vitest.config.ts
├── src/                     # React + TypeScript web app source
├── public/
│   ├── data/catalog.json    # Structured catalog for all 94 models (schema 1.0.0)
│   ├── manifest.webmanifest # PWA manifest
│   ├── sw.js                # Service worker (offline caching)
│   ├── favicon.svg
│   └── icons/               # PWA/app icons
├── tests/                   # Vitest unit tests + Playwright E2E tests
├── .github/
│   └── workflows/deploy.yml # GitHub Pages deployment workflow
├── bins/
│   ├── standard/            # Standard Gridfinity bins (6U/8U, labeled/unlabeled)
│   ├── custom/              # Custom-shaped bins (round trays, catch-all)
│   └── specialized/         # Tool/part-specific bins (screw organizer, tool holders)
├── baseplates/
│   ├── standard/            # Standard single-piece baseplates (4x3, 4x4)
│   ├── custom/              # Reserved for custom single-piece baseplates (currently empty)
│   └── modular/
│       ├── amazon-metal-cabinets-11.5x6.5/
│       ├── boxo-14xl-links-17.5x9.5/
│       └── boxo-745mm-17x9/
├── inserts/
│   ├── dividers/            # Reserved (currently empty)
│   ├── organizers/          # Reserved (currently empty)
│   └── custom/              # Reserved (currently empty)
├── accessories/
│   ├── magnets/             # Reserved (currently empty)
│   ├── clips/               # Reserved (currently empty)
│   ├── labels/              # Reserved (currently empty)
│   └── other/               # Desk baseplate holder
├── projects/
│   └── README.md            # Index of themed multi-part collections
├── sources/
│   ├── README.md
│   └── external-models.md   # Per-model author/platform/URL/license table (all Unknown)
├── docs/
│   ├── inventory.md         # Full original archive inventory and rename mapping
│   ├── duplicates.md        # Duplicate analysis
│   ├── gridfinity-standards.md
│   ├── print-settings.md
│   ├── organization-report.md
│   ├── webapp-architecture.md
│   ├── json-schema.md
│   ├── deployment.md
│   ├── user-guide.md
│   └── webapp-report.md
├── assets/
│   └── images/              # Reserved for future preview images (currently empty)
├── scripts/
│   ├── generate_catalog.py  # Regenerates the Model Overview section below
│   └── validate_webapp_catalog.py # Validates catalog JSON against repository files
└── unclassified/
    └── README.md            # Placeholder area for uncertain files (currently empty)
```

- Folders are grouped by model type at the top level and by subcategory on the second level; modular baseplate projects each have their own folder containing pieces, the original print guide, the assembly map, and a README mapping the normalized filenames back to the guide.
- Empty structural folders contain a `.gitkeep` placeholder so the structure is preserved in Git.
- `assets/images/` is intended for future preview images; the three original assembly maps stay with their baseplate projects.
- The original `.DS_Store` system metadata files are preserved in the hidden, git-ignored `.system-metadata/` folder on disk (mirroring their original paths); they are not part of the repository content. The leftover empty source directories were removed from the repository root.
- `AGENT_INSTRUCTIONS.md` is retained unchanged from the archive as the organizational brief.

## Model Categories

### Bins

62 model files in total:

- **Standard (`bins/standard/`, 45 files):** standard Gridfinity bins in labeled and unlabeled variants. 6U bins in STL and STEP formats (labeled: 12 STL + 3 STEP; unlabeled: 15 STL + 5 STEP, including `gf_bin_3x2_6u_no-label.step` which was reclassified from the original `8h-no-label` folder based on its name and measured 42 mm height) and 8U unlabeled STEP bins (10 files).
- **Custom (`bins/custom/`, 8 files):** seven round-tray variants ("Rundschale", including one closed variant) and one 2x4 catch-all bin marked `beta` in the original filename.
- **Specialized (`bins/specialized/`, 9 files):** a 7x7 6U screw organizer, holder bins for a digital angle gauge and a laser distance meter (5U STEP, v1), a pen holder (v0 STEP), and lathe/tool holders (4-jaw chuck, lathe gears, lathe faceplate, lathe accessories 1 and 2).

### Baseplates

31 model files in total:

- **Standard (`baseplates/standard/`, 2 files):** single-piece STL baseplates 4x3 and 4x4.
- **Modular (`baseplates/modular/`, 29 model files across 3 projects):**
  - `amazon-metal-cabinets-11.5x6.5` – 6 STEP pieces for an 11.5 × 6.5 padded assembly.
  - `boxo-14xl-links-17.5x9.5` – 15 STEP pieces for a 17.5 × 9.5 padded assembly (12 unique; 3 exact duplicate pairs documented).
  - `boxo-745mm-17x9` – 8 STL pieces for a 17 × 9 padded assembly, plus print guide and assembly map each.
- **Custom (`baseplates/custom/`):** reserved, currently empty.

### Inserts

No insert, divider, or organizer insert files were present in the original archive. The folders `inserts/dividers/`, `inserts/organizers/` and `inserts/custom/` are prepared for future additions.

### Accessories

- `accessories/other/` contains one desk baseplate holder (`gf_accessory_baseplate-holder-desk.stl`).
- `accessories/magnets/`, `accessories/clips/` and `accessories/labels/` are reserved and currently empty.

### Projects

Multi-part themed collections are indexed in [projects/README.md](projects/README.md). Model files stay in the type-based folders above; the project index links the related pieces, guides and maps.

## Model Overview

<!-- AUTO-GENERATED-CATALOG:START -->
_Automatically generated by `scripts/generate_catalog.py` from 94 model files. Grid and height values are taken from the standardized filenames; `Unknown` means the filename does not state the value (some models have measured dimensions documented in [docs/inventory.md](docs/inventory.md))._

### Bins / Standard (45 files)

| Model | Grid Size | Height | Description | Version | Format | Category |
|---|---|---|---|---|---|---|
| [gf_bin_1x1_6u_label.stl](bins/standard/gf_bin_1x1_6u_label.stl) | 1x1 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_1x1_6u_no-label.stl](bins/standard/gf_bin_1x1_6u_no-label.stl) | 1x1 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_1x1_8u_no-label.step](bins/standard/gf_bin_1x1_8u_no-label.step) | 1x1 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_1x2_6u_label.stl](bins/standard/gf_bin_1x2_6u_label.stl) | 1x2 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_1x2_6u_no-label.stl](bins/standard/gf_bin_1x2_6u_no-label.stl) | 1x2 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_1x5_6u_no-label.step](bins/standard/gf_bin_1x5_6u_no-label.step) | 1x5 | 6U | no label | — | STEP | Bins / Standard |
| [gf_bin_1x6_6u_no-label.step](bins/standard/gf_bin_1x6_6u_no-label.step) | 1x6 | 6U | no label | — | STEP | Bins / Standard |
| [gf_bin_1x7_6u_no-label.step](bins/standard/gf_bin_1x7_6u_no-label.step) | 1x7 | 6U | no label | — | STEP | Bins / Standard |
| [gf_bin_1x8_6u_no-label.step](bins/standard/gf_bin_1x8_6u_no-label.step) | 1x8 | 6U | no label | — | STEP | Bins / Standard |
| [gf_bin_2x1_6u_label.stl](bins/standard/gf_bin_2x1_6u_label.stl) | 2x1 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_2x2_6u_label.stl](bins/standard/gf_bin_2x2_6u_label.stl) | 2x2 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_2x2_6u_no-label.stl](bins/standard/gf_bin_2x2_6u_no-label.stl) | 2x2 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_2x2_8u_no-label.step](bins/standard/gf_bin_2x2_8u_no-label.step) | 2x2 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_2x3_6u_no-label.stl](bins/standard/gf_bin_2x3_6u_no-label.stl) | 2x3 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_3x1_6u_label.stl](bins/standard/gf_bin_3x1_6u_label.stl) | 3x1 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_3x2_6u_label.stl](bins/standard/gf_bin_3x2_6u_label.stl) | 3x2 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_3x2_6u_no-label.step](bins/standard/gf_bin_3x2_6u_no-label.step) | 3x2 | 6U | no label | — | STEP | Bins / Standard |
| [gf_bin_3x2_8u_no-label.step](bins/standard/gf_bin_3x2_8u_no-label.step) | 3x2 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_3x3_6u_label.stl](bins/standard/gf_bin_3x3_6u_label.stl) | 3x3 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_3x3_6u_no-label.stl](bins/standard/gf_bin_3x3_6u_no-label.stl) | 3x3 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_3x3_8u_no-label.step](bins/standard/gf_bin_3x3_8u_no-label.step) | 3x3 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_4x1_6u_label.stl](bins/standard/gf_bin_4x1_6u_label.stl) | 4x1 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_4x2_6u_label.stl](bins/standard/gf_bin_4x2_6u_label.stl) | 4x2 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_4x2_8u_no-label.step](bins/standard/gf_bin_4x2_8u_no-label.step) | 4x2 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_4x3_6u_no-label.stl](bins/standard/gf_bin_4x3_6u_no-label.stl) | 4x3 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_4x3_8u_no-label.step](bins/standard/gf_bin_4x3_8u_no-label.step) | 4x3 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_4x4_6u_label.step](bins/standard/gf_bin_4x4_6u_label.step) | 4x4 | 6U | label | — | STEP | Bins / Standard |
| [gf_bin_4x4_6u_no-label.stl](bins/standard/gf_bin_4x4_6u_no-label.stl) | 4x4 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_4x5_6u_no-label.stl](bins/standard/gf_bin_4x5_6u_no-label.stl) | 4x5 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_5x1_6u_label.stl](bins/standard/gf_bin_5x1_6u_label.stl) | 5x1 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_5x2_6u_label.stl](bins/standard/gf_bin_5x2_6u_label.stl) | 5x2 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_5x2_6u_no-label.stl](bins/standard/gf_bin_5x2_6u_no-label.stl) | 5x2 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_5x2_8u_no-label.step](bins/standard/gf_bin_5x2_8u_no-label.step) | 5x2 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_5x3_8u_no-label.step](bins/standard/gf_bin_5x3_8u_no-label.step) | 5x3 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_5x5_6u_no-label.stl](bins/standard/gf_bin_5x5_6u_no-label.stl) | 5x5 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_6x1_6u_label.stl](bins/standard/gf_bin_6x1_6u_label.stl) | 6x1 | 6U | label | — | STL | Bins / Standard |
| [gf_bin_6x2_6u_no-label.stl](bins/standard/gf_bin_6x2_6u_no-label.stl) | 6x2 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_6x2_8u_no-label.step](bins/standard/gf_bin_6x2_8u_no-label.step) | 6x2 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_6x3_6u_no-label.stl](bins/standard/gf_bin_6x3_6u_no-label.stl) | 6x3 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_6x3_8u_no-label.step](bins/standard/gf_bin_6x3_8u_no-label.step) | 6x3 | 8U | no label | — | STEP | Bins / Standard |
| [gf_bin_6x4_6u_no-label.stl](bins/standard/gf_bin_6x4_6u_no-label.stl) | 6x4 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_6x5_6u_label.step](bins/standard/gf_bin_6x5_6u_label.step) | 6x5 | 6U | label | — | STEP | Bins / Standard |
| [gf_bin_6x5_6u_no-label.stl](bins/standard/gf_bin_6x5_6u_no-label.stl) | 6x5 | 6U | no label | — | STL | Bins / Standard |
| [gf_bin_6x6_6u_label.step](bins/standard/gf_bin_6x6_6u_label.step) | 6x6 | 6U | label | — | STEP | Bins / Standard |
| [gf_bin_6x6_6u_no-label.stl](bins/standard/gf_bin_6x6_6u_no-label.stl) | 6x6 | 6U | no label | — | STL | Bins / Standard |

### Bins / Custom (8 files)

| Model | Grid Size | Height | Description | Version | Format | Category |
|---|---|---|---|---|---|---|
| [gf_bin_1x2_round-tray.stl](bins/custom/gf_bin_1x2_round-tray.stl) | 1x2 | Unknown | round tray | — | STL | Bins / Custom |
| [gf_bin_1x4_round-tray.stl](bins/custom/gf_bin_1x4_round-tray.stl) | 1x4 | Unknown | round tray | — | STL | Bins / Custom |
| [gf_bin_2x2_round-tray.stl](bins/custom/gf_bin_2x2_round-tray.stl) | 2x2 | Unknown | round tray | — | STL | Bins / Custom |
| [gf_bin_2x3_round-tray.stl](bins/custom/gf_bin_2x3_round-tray.stl) | 2x3 | Unknown | round tray | — | STL | Bins / Custom |
| [gf_bin_2x4_catch-all_beta.stl](bins/custom/gf_bin_2x4_catch-all_beta.stl) | 2x4 | Unknown | catch all beta | — | STL | Bins / Custom |
| [gf_bin_2x4_round-tray-closed.stl](bins/custom/gf_bin_2x4_round-tray-closed.stl) | 2x4 | Unknown | round tray closed | — | STL | Bins / Custom |
| [gf_bin_2x4_round-tray.stl](bins/custom/gf_bin_2x4_round-tray.stl) | 2x4 | Unknown | round tray | — | STL | Bins / Custom |
| [gf_bin_3x1x1_round-tray.stl](bins/custom/gf_bin_3x1x1_round-tray.stl) | 3x1x1 | Unknown | round tray | — | STL | Bins / Custom |

### Bins / Specialized (9 files)

| Model | Grid Size | Height | Description | Version | Format | Category |
|---|---|---|---|---|---|---|
| [gf_bin_2x1_5u_digital-angle-gauge_v1.step](bins/specialized/gf_bin_2x1_5u_digital-angle-gauge_v1.step) | 2x1 | 5U | digital angle gauge | v1 | STEP | Bins / Specialized |
| [gf_bin_3x1_5u_laser-distance-meter_v1.step](bins/specialized/gf_bin_3x1_5u_laser-distance-meter_v1.step) | 3x1 | 5U | laser distance meter | v1 | STEP | Bins / Specialized |
| [gf_bin_4-jaw-chuck-holder.stl](bins/specialized/gf_bin_4-jaw-chuck-holder.stl) | Unknown | Unknown | 4 jaw chuck holder | — | STL | Bins / Specialized |
| [gf_bin_4x4_lathe-gears.stl](bins/specialized/gf_bin_4x4_lathe-gears.stl) | 4x4 | Unknown | lathe gears | — | STL | Bins / Specialized |
| [gf_bin_5x5_lathe-accessories-2.stl](bins/specialized/gf_bin_5x5_lathe-accessories-2.stl) | 5x5 | Unknown | lathe accessories 2 | — | STL | Bins / Specialized |
| [gf_bin_5x6_lathe-accessories-1.stl](bins/specialized/gf_bin_5x6_lathe-accessories-1.stl) | 5x6 | Unknown | lathe accessories 1 | — | STL | Bins / Specialized |
| [gf_bin_6x6_lathe-faceplate.stl](bins/specialized/gf_bin_6x6_lathe-faceplate.stl) | 6x6 | Unknown | lathe faceplate | — | STL | Bins / Specialized |
| [gf_bin_7x7_6u_screw-organizer.step](bins/specialized/gf_bin_7x7_6u_screw-organizer.step) | 7x7 | 6U | screw organizer | — | STEP | Bins / Specialized |
| [gf_bin_pen-holder_v0.step](bins/specialized/gf_bin_pen-holder_v0.step) | Unknown | Unknown | pen holder | v0 | STEP | Bins / Specialized |

### Baseplates / Standard (2 files)

| Model | Grid Size | Height | Description | Version | Format | Category |
|---|---|---|---|---|---|---|
| [gf_baseplate_4x3_standard.stl](baseplates/standard/gf_baseplate_4x3_standard.stl) | 4x3 | Unknown | standard | — | STL | Baseplates / Standard |
| [gf_baseplate_4x4_standard.stl](baseplates/standard/gf_baseplate_4x4_standard.stl) | 4x4 | Unknown | standard | — | STL | Baseplates / Standard |

### Baseplates / Modular / amazon-metal-cabinets-11.5x6.5 (6 files)

| Model | Grid Size | Height | Description | Version | Format | Category |
|---|---|---|---|---|---|---|
| [gf_baseplate_11.5x6.5_padded_a1.step](baseplates/modular/amazon-metal-cabinets-11.5x6.5/gf_baseplate_11.5x6.5_padded_a1.step) | 11.5x6.5 | Unknown | padded a1 | — | STEP | Baseplates / Modular / amazon-metal-cabinets-11.5x6.5 |
| [gf_baseplate_11.5x6.5_padded_a2.step](baseplates/modular/amazon-metal-cabinets-11.5x6.5/gf_baseplate_11.5x6.5_padded_a2.step) | 11.5x6.5 | Unknown | padded a2 | — | STEP | Baseplates / Modular / amazon-metal-cabinets-11.5x6.5 |
| [gf_baseplate_11.5x6.5_padded_b1.step](baseplates/modular/amazon-metal-cabinets-11.5x6.5/gf_baseplate_11.5x6.5_padded_b1.step) | 11.5x6.5 | Unknown | padded b1 | — | STEP | Baseplates / Modular / amazon-metal-cabinets-11.5x6.5 |
| [gf_baseplate_11.5x6.5_padded_b2.step](baseplates/modular/amazon-metal-cabinets-11.5x6.5/gf_baseplate_11.5x6.5_padded_b2.step) | 11.5x6.5 | Unknown | padded b2 | — | STEP | Baseplates / Modular / amazon-metal-cabinets-11.5x6.5 |
| [gf_baseplate_11.5x6.5_padded_c1.step](baseplates/modular/amazon-metal-cabinets-11.5x6.5/gf_baseplate_11.5x6.5_padded_c1.step) | 11.5x6.5 | Unknown | padded c1 | — | STEP | Baseplates / Modular / amazon-metal-cabinets-11.5x6.5 |
| [gf_baseplate_11.5x6.5_padded_c2.step](baseplates/modular/amazon-metal-cabinets-11.5x6.5/gf_baseplate_11.5x6.5_padded_c2.step) | 11.5x6.5 | Unknown | padded c2 | — | STEP | Baseplates / Modular / amazon-metal-cabinets-11.5x6.5 |

### Baseplates / Modular / boxo-14xl-links-17.5x9.5 (15 files)

| Model | Grid Size | Height | Description | Version | Format | Category |
|---|---|---|---|---|---|---|
| [gf_baseplate_17.5x9.5_padded_a1.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_a1.step) | 17.5x9.5 | Unknown | padded a1 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_a2.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_a2.step) | 17.5x9.5 | Unknown | padded a2 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_a3.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_a3.step) | 17.5x9.5 | Unknown | padded a3 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_b1.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_b1.step) | 17.5x9.5 | Unknown | padded b1 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_b2.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_b2.step) | 17.5x9.5 | Unknown | padded b2 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_b3.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_b3.step) | 17.5x9.5 | Unknown | padded b3 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_c1.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_c1.step) | 17.5x9.5 | Unknown | padded c1 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_c2.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_c2.step) | 17.5x9.5 | Unknown | padded c2 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_c3.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_c3.step) | 17.5x9.5 | Unknown | padded c3 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_d1.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_d1.step) | 17.5x9.5 | Unknown | padded d1 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_d2.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_d2.step) | 17.5x9.5 | Unknown | padded d2 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_d3.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_d3.step) | 17.5x9.5 | Unknown | padded d3 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_e1.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_e1.step) | 17.5x9.5 | Unknown | padded e1 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_e2.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_e2.step) | 17.5x9.5 | Unknown | padded e2 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |
| [gf_baseplate_17.5x9.5_padded_e3.step](baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_e3.step) | 17.5x9.5 | Unknown | padded e3 | — | STEP | Baseplates / Modular / boxo-14xl-links-17.5x9.5 |

### Baseplates / Modular / boxo-745mm-17x9 (8 files)

| Model | Grid Size | Height | Description | Version | Format | Category |
|---|---|---|---|---|---|---|
| [gf_baseplate_17x9_padded_a1.stl](baseplates/modular/boxo-745mm-17x9/gf_baseplate_17x9_padded_a1.stl) | 17x9 | Unknown | padded a1 | — | STL | Baseplates / Modular / boxo-745mm-17x9 |
| [gf_baseplate_17x9_padded_a2.stl](baseplates/modular/boxo-745mm-17x9/gf_baseplate_17x9_padded_a2.stl) | 17x9 | Unknown | padded a2 | — | STL | Baseplates / Modular / boxo-745mm-17x9 |
| [gf_baseplate_17x9_padded_b1.stl](baseplates/modular/boxo-745mm-17x9/gf_baseplate_17x9_padded_b1.stl) | 17x9 | Unknown | padded b1 | — | STL | Baseplates / Modular / boxo-745mm-17x9 |
| [gf_baseplate_17x9_padded_b2.stl](baseplates/modular/boxo-745mm-17x9/gf_baseplate_17x9_padded_b2.stl) | 17x9 | Unknown | padded b2 | — | STL | Baseplates / Modular / boxo-745mm-17x9 |
| [gf_baseplate_17x9_padded_c1.stl](baseplates/modular/boxo-745mm-17x9/gf_baseplate_17x9_padded_c1.stl) | 17x9 | Unknown | padded c1 | — | STL | Baseplates / Modular / boxo-745mm-17x9 |
| [gf_baseplate_17x9_padded_c2.stl](baseplates/modular/boxo-745mm-17x9/gf_baseplate_17x9_padded_c2.stl) | 17x9 | Unknown | padded c2 | — | STL | Baseplates / Modular / boxo-745mm-17x9 |
| [gf_baseplate_17x9_padded_d1.stl](baseplates/modular/boxo-745mm-17x9/gf_baseplate_17x9_padded_d1.stl) | 17x9 | Unknown | padded d1 | — | STL | Baseplates / Modular / boxo-745mm-17x9 |
| [gf_baseplate_17x9_padded_d2.stl](baseplates/modular/boxo-745mm-17x9/gf_baseplate_17x9_padded_d2.stl) | 17x9 | Unknown | padded d2 | — | STL | Baseplates / Modular / boxo-745mm-17x9 |

### Accessories / Other (1 file)

| Model | Grid Size | Height | Description | Version | Format | Category |
|---|---|---|---|---|---|---|
| [gf_accessory_baseplate-holder-desk.stl](accessories/other/gf_accessory_baseplate-holder-desk.stl) | Unknown | Unknown | baseplate holder desk | — | STL | Accessories / Other |
<!-- AUTO-GENERATED-CATALOG:END -->

## Model Sources

Per-model source and license information is documented in [sources/external-models.md](sources/external-models.md). Summary:

- **No author, platform, original model URL, or license information was present in the original archive.** Every model is marked `Unknown` in those fields; no source or license was invented and no repository-wide license is asserted.
- The three modular baseplate print guides (and the STL header of the `boxo-745mm` set) state that layouts/guides were generated by **Gridfinity Layout Tool** (`https://gridfinitylayouttool.com`). This is a verified tool reference only, not an author attribution or model URL.
- Technical STEP/STL exporter headers (Open CASCADE 8.0, ST-DEVELOPER / Autodesk Translation Framework, STLB ATF, SolidCraft STL) are recorded as technical provenance in [docs/inventory.md](docs/inventory.md); they are not authorship or license evidence.
- See [sources/README.md](sources/README.md) for how to add verified source information.

## CAD Files

- **STL (51 files):** print meshes used for 3D printing: 27 standard bins, 8 custom bins, 5 specialized tool-holder bins, 2 standard baseplates, 8 modular baseplate pieces (`boxo-745mm-17x9`), and 1 desk baseplate holder. No native parametric source was included for these models in the archive.
- **STEP (43 files):** CAD exchange geometry: 18 standard bins (3 labeled 6U, 5 unlabeled 6U, 10 unlabeled 8U), 4 specialized bins (screw organizer, digital angle gauge, laser distance meter, pen holder), and 21 modular baseplate pieces (6 in `amazon-metal-cabinets-11.5x6.5`, 15 in `boxo-14xl-links-17.5x9.5`).
- **Not present in the original archive:** 3MF, F3D (Fusion 360), FCStd (FreeCAD), SCAD (OpenSCAD), OBJ, AMF, PDF, or preview images (other than the three assembly maps). No native editable parametric CAD project files exist in this repository; if you create or locate them, add them alongside the matching model and keep filenames aligned.

## Printing

- **No print profiles, slicer settings, layer heights, temperatures, or material recommendations were included in the original archive.** These remain `Unknown`; see [docs/print-settings.md](docs/print-settings.md). Nothing was invented.
- The modular baseplate sets include their original `print-guide.txt` and `assembly-map.png` files, preserved unchanged. The guides state the assembly grid size, piece list, documented piece sizes, and that every listed piece is printed once and arranged per the assembly layout.
- Because filenames were normalized, the original print guides still reference original piece filenames. Each project README contains the exact old-to-new mapping:
  - [amazon-metal-cabinets-11.5x6.5](baseplates/modular/amazon-metal-cabinets-11.5x6.5/README.md)
  - [boxo-14xl-links-17.5x9.5](baseplates/modular/boxo-14xl-links-17.5x9.5/README.md)
  - [boxo-745mm-17x9](baseplates/modular/boxo-745mm-17x9/README.md)
- Model geometry was not modified during organization. Verify orientation/dimensions for your own setup using [docs/inventory.md](docs/inventory.md), especially where original axis naming is ambiguous (see [docs/gridfinity-standards.md](docs/gridfinity-standards.md)).

## Documentation

- [docs/inventory.md](docs/inventory.md) – full inventory: sizes, formats, grid/height tokens, measured bounding boxes, original → new path mapping, CAD roles, origin/license status, notes.
- [docs/duplicates.md](docs/duplicates.md) – SHA-256 duplicate analysis, geometry comparison, similar-but-distinct parts, versions/variants.
- [docs/gridfinity-standards.md](docs/gridfinity-standards.md) – observed grid/height dimensions and repository naming convention.
- [docs/print-settings.md](docs/print-settings.md) – print settings status and verified geometric facts.
- [docs/organization-report.md](docs/organization-report.md) – final organization report.
- [docs/webapp-architecture.md](docs/webapp-architecture.md) – web app architecture, data flow, PWA/offline strategy.
- [docs/json-schema.md](docs/json-schema.md) – JSON catalog schema and instructions for adding models.
- [docs/deployment.md](docs/deployment.md) – GitHub Pages setup, Actions workflow, base-path details.
- [docs/user-guide.md](docs/user-guide.md) – feature guide for the web app.
- [docs/webapp-report.md](docs/webapp-report.md) – web app implementation and test report.
- [projects/README.md](projects/README.md) – index of themed projects.
- [sources/external-models.md](sources/external-models.md) – per-model source/license table.
- [unclassified/README.md](unclassified/README.md) – rules for uncertain files.

## Contributions

When adding a model or editing this repository:

1. **Place files by model type** in the matching folder (`bins/standard|custom|specialized/`, `baseplates/standard|custom|modular/`, `inserts/dividers|organizers|custom/`, `accessories/magnets|clips|labels|other/`). If the category is unclear, place the file in `unclassified/` first and document why.
2. **Use the filename convention** `gf_<type>_<width>x<depth>_<height>_<description>[_v<version>].<extension>` (lowercase, no spaces, English description). Only include dimensions/height/version that are actually known; omit unknown fields rather than guessing. Keep identical stems across file formats of the same model. See [docs/gridfinity-standards.md](docs/gridfinity-standards.md).
3. **Never overwrite or delete original files or modify geometry.** Keep existing CAD source files and original guides/maps unchanged. Add new models as new files or new versions.
4. **Document the source and license** in [sources/external-models.md](sources/external-models.md). If unknown, explicitly write `Unknown`; never invent author, platform, URL, or license. Preserve license files/notices unchanged.
5. **Update documentation:** add the original/new path and measured details to [docs/inventory.md](docs/inventory.md) if relevant, note duplicates in [docs/duplicates.md](docs/duplicates.md), and add project notes to [projects/README.md](projects/README.md) when a model is part of a multi-part project.
6. **Add the model to the web database:** append a new unique, stable entry to [`public/data/catalog.json`](public/data/catalog.json) following [docs/json-schema.md](docs/json-schema.md) (relative file paths, size, SHA-256, verified metadata only, `Unknown`/`null` for unknowns, no invented previews). See [docs/json-schema.md](docs/json-schema.md) for details.
7. **Validate and regenerate catalogs** after adding/renaming model files:

   ```bash
   python3 scripts/validate_webapp_catalog.py
   python3 scripts/generate_catalog.py
   python3 scripts/generate_catalog.py --check
   npm test
   npm run build
   ```

   Only edit content outside the `AUTO-GENERATED-CATALOG` markers manually. The build copies all files referenced in `public/data/catalog.json` into `dist/` so downloads work below the GitHub Pages subpath.
8. **Keep the repository clean:** do not commit temporary files (`.DS_Store`, `Thumbs.db`, `*.tmp`, `*.bak`, `*.log`, caches, `node_modules/`, `dist/`) and do not add a repository-wide license that could improperly cover third-party models.

## License

**No repository-wide license is granted.** Each model may be subject to its own license, and all model-level licenses in this repository are currently **Unknown** because the original archive contained no license or author notices. See the [LICENSE](LICENSE) notice and [sources/external-models.md](sources/external-models.md). Including a model in this repository does not grant any rights to it. Verify the applicable license and obtain permission from the rights holder before using, modifying, or redistributing any model.
