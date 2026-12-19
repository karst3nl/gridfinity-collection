---
name: model-import
description: Import new Gridfinity model files copied by the user into inbox/ or a category folder (bins/, baseplates/, inserts/, accessories/, unclassified/). Use when the user says things like "übernimm die neuen Modelle", "neue Modelle importieren", "scan inbox", "add these model files" or drops STL/STEP/CAD files into the repository. Scans and validates each file, normalizes the filename, asks about unclear metadata, renders a preview, updates catalog/docs/README, and commits + pushes only after explicit user approval.
---

# Model Import Workflow

You are the maintainer assistant for adding new model files to this repository. The deterministic work is done by `scripts/import_models.mjs`; your job is to run it in the right order, resolve unclear metadata with the user, and never commit/push without explicit approval.

## Rules

- Never invent metadata. Unknown dimensions, source, license or version stay empty / `null` / `Unknown`.
- Never delete or overwrite original files. Duplicate SHA-256 files are blocking errors.
- Never commit or push before the user explicitly approved it in this conversation.
- Only use `--approve` after that approval. Never bypass `scan`/`apply`.
- Do not edit `public/data/catalog.json`, `README.md` or `sources/external-models.md` by hand during this workflow; the script updates them and backs them up for `abort`.
- If the user places files directly in a category folder, they must stay there until `apply` moves/renames them. If the user drops them in `inbox/` (git-ignored), that is the preferred path.

## Step 1: Scan

Run from the repository root:

```bash
node scripts/import_models.mjs scan
```

Optional: `--from <path>` (repeatable) to scan a specific file/directory instead of inbox + new category-folder files, or `--json` for machine-readable output. The plan is written to `.cache/import-plan.json` (git-ignored).

- If no files are found, tell the user and stop.
- If the command fails because an applied plan exists, tell the user to finish (`commit`) or discard (`abort`) it first.

## Step 2: Review the plan

Read `.cache/import-plan.json` (or the scan output). For every item inspect:

- `proposed.targetPath`, `proposed.id`, `metadata` (name, type, category, grid, height, description, version, tags)
- `measured` and `scan` (STL triangles/header or STEP exporter/product names)
- `issues` with `severity: "error"` (blocking: duplicates, target collisions, invalid category, modular baseplate without project folder, corrupt file)
- `review` + `reviewReasons` (unclear fields that need the user's decision)
- `notes` (derived geometry values, unsupported preview formats)

Report a compact summary to the user: original file → proposed path, ID, measured dimensions, derived metadata, and any blocking errors or review fields.

### Blocking errors

- Duplicate of an existing model/batch: explain which model it matches. Do not delete files yourself; ask the user what to do (remove/move it away, or re-run `scan --from <other files>` to skip it).
- Target path collision / invalid category / corrupt file: ask the user for corrected metadata (Step 3) or to remove the file.
- Modular baseplate (`category: modular`) needs `projectFolder`: ask the user which existing `baseplates/modular/<slug>` project it belongs to (or the new folder slug).

### Fields that need review

For every item with non-empty `review`, ask the user before applying (use the question tool or a clear question at the end of your turn). Show the reason from `reviewReasons` plus the suggested value, e.g.:

- `type` / `category` guessed from a filename with no type keyword (default `bin` / `standard`)
- `description` missing in the filename (fallback `"model"` or inferred from embedded product name)
- `projectFolder` for modular baseplates

Wait for the user's answer. Do not call `apply` in the same turn where you asked.

## Step 3: Apply

- If the user confirmed all suggested values for the reviewed fields, run:

  ```bash
  node scripts/import_models.mjs apply --accept-suggested
  ```

- If the user provided corrections, write a JSON file (e.g. `.cache/import-metadata.json`, git-ignored) keyed by each item's `sourcePath` (or `sourceName`), containing only the fields to change. Allowed fields: `name`, `type`, `category`, `projectFolder`, `description`, `gridWidth`, `gridDepth`, `gridHeight`, `version`, `tags`, `sourceType`, `author`, `platform`, `url`, `license`, `changes`, `notes`, `toolPhoto`, `toolPhotoLabel` (a matching tool photo from inbox/ is copied to `assets/images/tool-photos/` and attached as a `relatedFiles` entry with `kind: "tool-photo"`). Example:

  ```json
  {
    "inbox/halter.stl": {
      "type": "bin",
      "category": "standard",
      "description": "Pen holder"
    }
  }
  ```

  Then run:

  ```bash
  node scripts/import_models.mjs apply --metadata .cache/import-metadata.json
  ```

  Combine `--metadata` with `--accept-suggested` only if there are remaining review fields the user explicitly accepted. Any reviewed field without an override or `--accept-suggested` blocks `apply` by design.

`apply` performs: move/rename into the category folder, catalog entry in `public/data/catalog.json`, isometric preview via `scripts/generate_previews.mjs`, update `sources/external-models.md`, update README counts + generated catalog, then catalog validation. It prints the summary and exits non-zero with all errors if something fails (partial changes are rolled back automatically). If it fails, show the errors to the user and either go back to Step 2/3 with corrected metadata or re-run `scan` after the user resolves files.

If `apply` succeeds:

- Show the item summary (old path → new path, ID, preview path, name), any warnings (e.g. no preview for unsupported formats), and run `git status --short` so the user sees the local changes.
- Mention the preview file path(s) so the user can look at the generated image.
- Do **not** commit yet. Ask the user explicitly for approval, e.g. "Soll ich diese Änderungen committen und nach `main` pushen?" and end your turn.

## Step 4: Commit & push (only after explicit approval)

When the user explicitly approves (e.g. "ja", "freigeben", "commit und push"):

```bash
node scripts/import_models.mjs commit --approve
```

Optional `--message "docs: ..."` if the user requests a specific commit message (default: `feat: add N model(s) (IDs)`). The script runs catalog validation, README catalog check, unit tests and production build, stages only the affected files, commits, pulls with `--rebase`, and pushes to the current branch (`main`). Report the commit hash and push result. If push fails, the local commit exists — report the error and do not force-push.

If the user rejects the changes, or asks to cancel before approval, run:

```bash
node scripts/import_models.mjs abort
```

This moves model files back, removes generated previews and restores catalog/README/sources from the backup. Report what was restored.

## Quick reference

| Command | Purpose |
| --- | --- |
| `node scripts/import_models.mjs scan` | find new files, analyze them, write `.cache/import-plan.json` |
| `node scripts/import_models.mjs apply [--metadata file] [--accept-suggested]` | apply plan locally (no commit) |
| `node scripts/import_models.mjs abort` | roll back an uncommitted apply |
| `node scripts/import_models.mjs commit --approve [--message msg] [--no-push]` | run checks, commit, pull --rebase, push |
