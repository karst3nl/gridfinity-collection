#!/usr/bin/env python3
"""Validate the web app JSON catalog against the repository files.

Checks:
- JSON structure and required fields
- unique, stable model IDs and file paths
- every model/related/preview file exists and stays inside the repository
- size and SHA-256 match the catalog entry
- all model files in the categorized folders are present in the catalog
- preview paths (if any) exist
"""

from __future__ import annotations

import hashlib
import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CATALOG_PATH = ROOT / "public" / "data" / "catalog.json"
MODEL_DIRS = ["bins", "baseplates", "inserts", "accessories", "unclassified"]
MODEL_EXTENSIONS = {".stl", ".3mf", ".step", ".stp", ".f3d", ".fcstd", ".scad", ".obj", ".amf"}
ALLOWED_TYPES = {"bin", "baseplate", "insert", "accessory"}
ALLOWED_SOURCES = {"custom", "external", "unknown"}

errors: list[str] = []
warnings: list[str] = []


def fail(message: str) -> None:
    errors.append(message)


def is_number_or_none(value: object) -> bool:
    return value is None or (isinstance(value, (int, float)) and not isinstance(value, bool))


def check_relative_path(path_value: object, context: str) -> str | None:
    if not isinstance(path_value, str) or not path_value.strip():
        fail(f"{context}: path is empty or not a string")
        return None
    if path_value.startswith(("/", "http://", "https://", "data:")) or ".." in Path(path_value).parts:
        fail(f"{context}: path must be relative and inside repository: {path_value}")
        return None
    absolute = (ROOT / path_value).resolve()
    try:
        absolute.relative_to(ROOT)
    except ValueError:
        fail(f"{context}: path escapes repository root: {path_value}")
        return None
    if not absolute.is_file():
        fail(f"{context}: file does not exist: {path_value}")
        return None
    return path_value


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main() -> int:
    if not CATALOG_PATH.is_file():
        print(f"error: catalog not found: {CATALOG_PATH}", file=sys.stderr)
        return 1
    try:
        catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"error: invalid JSON: {exc}", file=sys.stderr)
        return 1

    if not isinstance(catalog, dict):
        fail("catalog root must be an object")
        catalog = {}
    if catalog.get("schemaVersion") != "1.0.0":
        warnings.append(f"unexpected schemaVersion: {catalog.get('schemaVersion')!r}")
    if catalog.get("gridUnitMm") != 42:
        warnings.append(f"unexpected gridUnitMm: {catalog.get('gridUnitMm')!r}")

    models = catalog.get("models")
    if not isinstance(models, list):
        fail("catalog.models must be an array")
        models = []

    seen_ids: set[str] = set()
    seen_paths: set[str] = set()
    catalog_model_paths: set[str] = set()
    type_counter: Counter[str] = Counter()
    format_counter: Counter[str] = Counter()
    grid_unit_counter: Counter[float] = Counter()

    for index, model in enumerate(models):
        label = f"models[{index}]"
        if not isinstance(model, dict):
            fail(f"{label}: must be an object")
            continue
        model_id = model.get("id")
        if not isinstance(model_id, str) or not model_id.strip():
            fail(f"{label}: missing id")
        elif model_id in seen_ids:
            fail(f"{label}: duplicate id {model_id}")
        else:
            seen_ids.add(model_id)
            label = model_id

        for field in ["name", "category", "description"]:
            if not isinstance(model.get(field), str) or not model.get(field, "").strip():
                fail(f"{label}: missing/non-string {field}")
        model_type = model.get("type")
        if model_type not in ALLOWED_TYPES:
            fail(f"{label}: invalid type {model_type!r}")
        else:
            type_counter[model_type] += 1

        grid = model.get("grid")
        if not isinstance(grid, dict):
            fail(f"{label}: missing grid object")
        else:
            for axis in ["width", "depth", "height"]:
                if axis not in grid or not is_number_or_none(grid[axis]):
                    fail(f"{label}: grid.{axis} must be number or null")

        grid_unit = model.get("gridUnitMm", catalog.get("gridUnitMm"))
        if not isinstance(grid_unit, (int, float)) or isinstance(grid_unit, bool) or grid_unit <= 0:
            fail(f"{label}: gridUnitMm must be a positive number")
        else:
            grid_unit_counter[grid_unit] += 1

        formats = model.get("formats")
        files = model.get("files")
        if not isinstance(formats, list) or not formats or not all(isinstance(f, str) and f for f in formats):
            fail(f"{label}: formats must be a non-empty string array")
            formats = []
        if not isinstance(files, dict) or not files:
            fail(f"{label}: files must be a non-empty object")
            files = {}
        for fmt in formats:
            format_counter[fmt.lower()] += 1
        if set(f.lower() for f in formats) != set(str(k).lower() for k in files):
            fail(f"{label}: formats {formats} do not match files keys {list(files)}")
        for fmt, file_path in files.items():
            context = f"{label} files.{fmt}"
            checked = check_relative_path(file_path, context)
            if not checked:
                continue
            if checked in seen_paths:
                fail(f"{label}: file path referenced multiple times: {checked}")
            seen_paths.add(checked)
            absolute = ROOT / checked
            catalog_model_paths.add(checked)
            if model.get("sizeBytes") != absolute.stat().st_size:
                fail(f"{label}: sizeBytes mismatch for {checked}")
            sha = model.get("sha256")
            if not isinstance(sha, str) or len(sha) != 64:
                fail(f"{label}: missing/invalid sha256 for {checked}")
            elif sha256_file(absolute) != sha:
                fail(f"{label}: sha256 mismatch for {checked}")

        tags = model.get("tags")
        if not isinstance(tags, list) or not all(isinstance(tag, str) for tag in tags):
            fail(f"{label}: tags must be a string array")

        source = model.get("source")
        if not isinstance(source, dict):
            fail(f"{label}: missing source object")
        else:
            if source.get("type") not in ALLOWED_SOURCES:
                fail(f"{label}: invalid source.type {source.get('type')!r}")
            for field in ["author", "platform", "license"]:
                if not isinstance(source.get(field), str) or not source.get(field, "").strip():
                    fail(f"{label}: missing source.{field}")
            if source.get("url") is not None and not isinstance(source.get("url"), str):
                fail(f"{label}: source.url must be string or null")
            if not isinstance(source.get("changes"), str) or not source.get("changes", "").strip():
                fail(f"{label}: missing source.changes")

        preview = model.get("preview")
        if preview is not None:
            check_relative_path(preview, f"{label} preview")

        related = model.get("relatedFiles", [])
        if not isinstance(related, list):
            fail(f"{label}: relatedFiles must be an array")
        else:
            for r_index, item in enumerate(related):
                if not isinstance(item, dict):
                    fail(f"{label}: relatedFiles[{r_index}] must be an object")
                    continue
                check_relative_path(item.get("path"), f"{label} relatedFiles[{r_index}]")
                if not isinstance(item.get("label"), str) or not item.get("label", "").strip():
                    fail(f"{label}: relatedFiles[{r_index}] missing label")

        for field in ["duplicateOf", "duplicateGroup", "duplicateNote", "version", "cadRole"]:
            if field in model and model[field] is not None and not isinstance(model[field], str):
                fail(f"{label}: {field} must be string or null")

        if model.get("duplicateOf") and model["duplicateOf"] not in seen_ids:
            # could reference a later model; checked below after all IDs collected
            pass

    # Check duplicate references after all IDs are known
    for model in models:
        if isinstance(model, dict):
            dup = model.get("duplicateOf")
            if isinstance(dup, str) and dup not in seen_ids:
                fail(f"{model.get('id')}: duplicateOf references unknown id {dup}")

    # Check repository coverage
    repository_files: set[str] = set()
    for folder in MODEL_DIRS:
        base = ROOT / folder
        if not base.is_dir():
            continue
        for path in base.rglob("*"):
            if path.is_file() and path.suffix.lower() in MODEL_EXTENSIONS:
                repository_files.add(path.relative_to(ROOT).as_posix())

    missing_from_catalog = sorted(repository_files - catalog_model_paths)
    extra_in_catalog = sorted(catalog_model_paths - repository_files)
    for path in missing_from_catalog:
        fail(f"model file exists in repository but is missing from catalog: {path}")
    for path in extra_in_catalog:
        fail(f"catalog references a file outside model folders: {path}")

    if not errors:
        print(
            f"Catalog OK: {len(models)} models "
            f"({', '.join(f'{k}: {v}' for k, v in sorted(type_counter.items()))}); "
            f"formats: {', '.join(f'{k}: {v}' for k, v in sorted(format_counter.items()))}; "
            f"grid units: {', '.join(f'{k:g}mm: {v}' for k, v in sorted(grid_unit_counter.items()))}; "
            f"{len(seen_paths)} unique model files verified with sizes and SHA-256."
        )
    else:
        print(f"Catalog validation failed with {len(errors)} error(s):", file=sys.stderr)
        for error in errors:
            print(f"  - {error}", file=sys.stderr)
    for warning in warnings:
        print(f"warning: {warning}", file=sys.stderr)
    return 0 if not errors else 1


if __name__ == "__main__":
    raise SystemExit(main())
