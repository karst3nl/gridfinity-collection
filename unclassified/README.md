# Unclassified

Folder for files that cannot be assigned confidently to a model category. By default, uncertain files stay here until their purpose is verified; they are not deleted or forced into a category.

## Current status

**0 files.** All 94 original model files could be assigned to a category based on filenames, embedded metadata, measured geometry, or project print guides. Files with partially unknown properties (dimensions, origin, license, version) were still categorized when their model type was clear, and those unknown properties are documented as `Unknown` in `docs/inventory.md` and `sources/external-models.md`.

## When to use this folder

Move a file here if its model type or category cannot be determined with reasonable confidence. Do not guess dimensions, origin, or license. Add it to `sources/external-models.md` with `Unknown` values, re-run `scripts/generate_catalog.py`, and document the reason in `docs/inventory.md` or the commit message.
