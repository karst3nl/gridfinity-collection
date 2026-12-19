# Inbox

Drop new model files (`.stl`, `.step`, `.stp`, `.3mf`, `.obj`, `.scad`, `.f3d`, `.fcstd`, `.amf`) here. Matching tool photos (`.jpg`, `.jpeg`, `.png`, `.webp`) can be placed here too; the import workflow attaches them to a model via the `toolPhoto` / `toolPhotoLabel` metadata fields and moves them to `assets/images/tool-photos/`. Everything in this folder except this README is git-ignored.

Then ask your agent to import the new models (skill: [`.opencode/skills/model-import/SKILL.md`](../.opencode/skills/model-import/SKILL.md)) or run the CLI manually:

```bash
node scripts/import_models.mjs scan     # analyze files and write .cache/import-plan.json
node scripts/import_models.mjs apply    # rename, preview, catalog + docs (no commit yet)
# review the result, then approve with your agent or run:
node scripts/import_models.mjs commit --approve
node scripts/import_models.mjs abort    # discard an uncommitted apply
```

Nothing is committed or pushed without explicit approval. Unclear metadata is never guessed.
