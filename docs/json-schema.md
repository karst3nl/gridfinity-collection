# JSON Catalog Schema

The web app loads its data from [`public/data/catalog.json`](../public/data/catalog.json). The file is versioned together with the repository and validated by [`scripts/validate_webapp_catalog.py`](../scripts/validate_webapp_catalog.py) and runtime validation in `src/lib/catalog.ts`.

Schema version: **1.0.0**

## Top-level structure

```json
{
  "schemaVersion": "1.0.0",
  "catalogName": "Gridfinity Collection",
  "gridUnitMm": 42,
  "models": [ /* ModelRecord[] */ ]
}
```

| Field | Type | Required | Description |
|---|---|---|---|
| `schemaVersion` | string | yes | Schema version, currently `"1.0.0"` |
| `catalogName` | string | yes | Display name on the dashboard |
| `gridUnitMm` | number | yes | Default grid unit in millimetres (`42`); individual records may override it (for example `50`) |
| `models` | array | yes | Array of model records (180 entries currently) |

## Model record

```json
{
  "id": "GF-BIN-0061",
  "name": "Screw Organizer 7×7 · 6U",
  "type": "bin",
  "category": "specialized",
  "description": "Screw organizer bin (Schraubenorganizer).",
  "gridUnitMm": 42,
  "grid": { "width": 7, "depth": 7, "height": 6 },
  "dimensions": {
    "widthMm": 293.5,
    "depthMm": 293.5,
    "heightMm": 42.0,
    "method": "Approximate STEP point extent",
    "source": "step_points"
  },
  "formats": ["step"],
  "files": { "step": "bins/specialized/gf_bin_7x7_6u_screw-organizer.step" },
  "sizeBytes": 15943662,
  "sha256": "06ec0de192ab566ef57628078bad5459a1deec89d6df8645bb194afd9da43a5b",
  "tags": ["bin", "specialized", "screw-organizer", "workshop", "6u", "step", "cad"],
  "version": null,
  "source": {
    "type": "unknown",
    "author": "Unknown",
    "platform": "Unknown",
    "url": null,
    "license": "Unknown",
    "changes": "None — original file preserved byte-identical; moved and renamed during repository organization."
  },
  "preview": "assets/images/previews/GF-BIN-0061.png",
  "project": null,
  "relatedFiles": [],
  "duplicateOf": null,
  "duplicateGroup": null,
  "duplicateNote": null,
  "notes": ["Filename explicitly states 7x7x6 screw organizer."],
  "cadRole": "STEP CAD exchange geometry",
  "originalPath": "bins/6h-no-label/gf_7x7x6-schraubenorganizer.step"
}
```

### Field reference

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | yes | Stable unique ID. Prefix by type: `GF-BIN-####`, `GF-BASE-####`, `GF-INS-####`, `GF-ACC-####`. IDs are persisted in the committed JSON and must not be reassigned. |
| `name` | string | yes | Human-readable display name |
| `type` | `"bin" \| "baseplate" \| "insert" \| "accessory"` | yes | Main model type; drives type navigation/filter |
| `category` | string | yes | Subcategory (`standard`, `custom`, `specialized`, `modular`, `other`, or future categories) |
| `description` | string | yes | Short factual description |
| `gridUnitMm` | number | optional (defaults to catalog `gridUnitMm`) | Grid unit in millimetres for this model (`42` or `50` in the current collection) |
| `grid` | object | yes | `{ width: number \| null, depth: number \| null, height: number \| null }`; `height` is in height units (U, 7 mm per unit where verified). `null` means Unknown — never guessed. |
| `dimensions` | object \| null | optional | `widthMm`, `depthMm`, `heightMm` (numbers or null), `method` (measurement source string), optional `source` code (`stl_mesh`, `step_points`, `print_guide`) |
| `formats` | string[] | yes | Lowercase format identifiers; must match keys of `files` (`stl`, `step`, future `3mf`, `scad`, `obj`, …) |
| `files` | object | yes | Map of format → repository-relative path to the original model file. Paths must be relative, inside the repository, exist on disk, and match `sizeBytes`/`sha256`. |
| `sizeBytes` | number \| null | optional | File size in bytes |
| `sha256` | string \| null | optional | SHA-256 hash of the original file |
| `tags` | string[] | yes | Searchable tags (lowercase) |
| `version` | string \| null | optional | Only when documented (e.g. `v0`, `v1`, `beta`) |
| `source` | object | yes | `type` (`custom` \| `external` \| `unknown`), `author`, `platform`, `url` (string or null), `license`, `changes`, optional `note`. Unknown values are explicit strings `"Unknown"` or `null`. |
| `preview` | string \| null | optional | Repository-relative path to a model preview image, normally `assets/images/previews/<ID>.png`; `null` allowed if no preview exists (UI fallback placeholder). |
| `project` | object \| null | optional | For modular baseplate pieces: `id`, `name`, `assemblyGrid {width, depth}`, `gridUnitMm`, `position`, `pieceType`, `features` |
| `relatedFiles` | array | optional | Project resources and matching tool photos: `{ label, path, format, kind? }`; paths must exist (e.g. `print-guide.txt`, `assembly-map.png`, project README, or a `kind: "tool-photo"` image under `assets/images/tool-photos/` showing the tool a specialized bin is made for) |
| `duplicateOf` | string \| null | optional | ID of the canonical model when this entry is a byte-identical duplicate |
| `duplicateGroup` | string \| null | optional | Group identifier shared by identical copies |
| `duplicateNote` | string \| null | optional | Explanation of why both copies are retained |
| `notes` | string[] | optional | Catalog notes (reclassification, metadata conflicts, measurement caveats) |
| `cadRole` | string \| null | optional | Technical role, e.g. `STL print mesh`, `STEP CAD exchange geometry` |
| `originalPath` | string \| null | optional | Original archive path for traceability |

### Rules and conventions

- **Unique IDs:** enforced by validation; existing IDs are stable and sorted by type/category/path when first assigned.
- **Unique file paths:** each model file appears exactly once in the catalog; all model files in `bins/`, `baseplates/`, `inserts/`, `accessories/`, `unclassified/` must be covered.
- **Relative paths only:** no leading `/`, no `http(s)://`, no `..`. This ensures downloads work under a GitHub Pages subpath.
- **Optional/missing data:** missing optional fields are treated safely at runtime; malformed records are skipped with warnings rather than crashing the app.
- **Unknown means Unknown:** do not invent dimensions, origin, license, preview images, or version data. Use `null` / `"Unknown"`.
- **Preview images:** only reference files that actually exist. Previews are isometric renders derived from the real STL/STEP geometry, generated with `npm run generate:previews` (`scripts/generate_previews.mjs`), stored in `assets/images/previews/<ID>.png` (640×400 transparent PNG). Do not add external or fabricated preview images; if no preview exists, use `null` and the UI shows a neutral schematic placeholder based on grid dimensions.
- **Tool photos:** photos of the matching physical tool are stored as `relatedFiles` entries with `kind: "tool-photo"` and `format` set to the image extension, under `assets/images/tool-photos/<ID>.<ext>`. They are shown as a small thumbnail on model cards and as a "Matching tool" section on the detail page; they never replace the generated isometric model preview.
- **Related files:** used for real project assets (modular baseplate print guides, assembly maps and READMEs). They are copied to `dist/` and exposed on detail pages.
- **Grid units:** the collection contains 42 mm-grid models and a 50 mm-grid family. Names for non-default grid units include a token such as `50mm` (for example `gf_bin_50mm_1x1_6u_no-label.step`). The web app switches globally between 42 mm and 50 mm via an iOS-style toggle at the top of the screen and stores the selection in LocalStorage (`gridfinity.gridUnit.v1`); the selected grid scopes the whole page (stats, navigation counts, library, favorites and detail views).

## Adding a model to the catalog

**Recommended: use the agent-assisted local workflow** — copy new files into `inbox/` (or a category folder) and ask your agent to import them using the repository skill [`.opencode/skills/model-import/SKILL.md`](../.opencode/skills/model-import/SKILL.md), which drives `scripts/import_models.mjs scan|apply|commit|abort` (scan, normalize filename, verify metadata with you, render preview, update catalog/docs/README, then commit/push after explicit approval). Alternatively the web app's **Add Model** page (`#/import`) scans the file, suggests filename/folder/ID, validates duplicates, renders the preview in the browser and commits/pushes via the GitHub API with a maintainer token. The manual workflow below remains available for local/offline changes or other formats:

1. Add the model file(s) following the repository naming/structure rules (see root `README.md` and `docs/gridfinity-standards.md`).
2. Add a new model entry to `public/data/catalog.json`:
   - Assign the next free stable ID for its type (e.g. next `GF-BIN-0063` or `GF-BASE-0032`).
   - Set `files` paths relative to the repository root; compute `sizeBytes` and `sha256`.
   - Fill only verified metadata; keep unknown values `null`/`"Unknown"`.
   - Add factual tags and source information (or `Unknown`).
3. Update `sources/external-models.md` (and `docs/inventory.md` if appropriate).
4. Render/update the preview, validate and build:

```bash
npm run generate:previews
python3 scripts/validate_webapp_catalog.py
python3 scripts/generate_catalog.py
python3 scripts/generate_catalog.py --check
npm test
npm run build
```

## Runtime validation behavior

`validateCatalog(raw)` in `src/lib/catalog.ts`:

- returns an empty catalog with a warning if the root is not an object or `models` is not an array;
- skips entries missing required `id`/`name`/valid `type`/valid `files`;
- skips duplicate IDs and reports warnings (shown on the About page);
- normalizes numeric grid/dimension strings or invalid values to `null`, source fields to `Unknown` defaults, and filters paths/tags/notes to valid values;
- never throws for malformed JSON data, keeping the application usable.
