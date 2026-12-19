#!/usr/bin/env python3
"""Generate the model catalog block in README.md.

Scans the categorized model folders for supported CAD/print formats, extracts
model information from the standardized filenames and replaces the block
between the AUTO-GENERATED-CATALOG markers in README.md. All README content
outside the markers is preserved untouched.

Usage:
    python3 scripts/generate_catalog.py          # update README.md
    python3 scripts/generate_catalog.py --check  # exit 1 if README is stale
"""

from __future__ import annotations

import argparse
import re
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
README_PATH = BASE_DIR / "README.md"
START_MARKER = "<!-- AUTO-GENERATED-CATALOG:START -->"
END_MARKER = "<!-- AUTO-GENERATED-CATALOG:END -->"

SCAN_DIRS = ["bins", "baseplates", "inserts", "accessories", "unclassified"]

SUPPORTED_EXTENSIONS = {
    ".stl": "STL",
    ".3mf": "3MF",
    ".step": "STEP",
    ".stp": "STEP",
    ".f3d": "F3D",
    ".fcstd": "FCStd",
    ".scad": "SCAD",
    ".obj": "OBJ",
    ".amf": "AMF",
}

DIR_LABELS = {
    "bins": "Bins",
    "baseplates": "Baseplates",
    "inserts": "Inserts",
    "accessories": "Accessories",
    "unclassified": "Unclassified",
    "standard": "Standard",
    "custom": "Custom",
    "specialized": "Specialized",
    "modular": "Modular",
    "dividers": "Dividers",
    "organizers": "Organizers",
    "magnets": "Magnets",
    "clips": "Clips",
    "labels": "Labels",
    "other": "Other",
}

DIM_RE = re.compile(r"^\d+(?:\.\d+)?x\d+(?:\.\d+)?(?:x\d+)?$")
HEIGHT_RE = re.compile(r"^\d+u$", re.IGNORECASE)
VERSION_RE = re.compile(r"^v\d+$")


def parse_filename(stem: str) -> dict[str, str]:
    """Extract type, grid, height, description and version from a filename."""
    info = {
        "type": "Unknown",
        "grid": "Unknown",
        "gridUnit": "42mm",
        "height": "Unknown",
        "description": "Unknown",
        "version": "—",
    }
    if not stem.startswith("gf_"):
        info["description"] = stem.replace("-", " ").replace("_", " ")
        return info

    tokens = stem.split("_")
    if len(tokens) < 3:
        info["description"] = " ".join(tokens[1:])
        return info

    info["type"] = tokens[1]
    rest = tokens[2:]
    if rest and re.fullmatch(r"\d+mm", rest[0]):
        info["gridUnit"] = rest.pop(0)

    if rest and DIM_RE.match(rest[0]):
        info["grid"] = rest.pop(0)
    if rest and HEIGHT_RE.match(rest[0]):
        info["height"] = rest.pop(0).upper()
    if rest and VERSION_RE.match(rest[-1]):
        info["version"] = rest.pop(-1)

    if rest:
        info["description"] = " ".join(rest).replace("-", " ")
    return info


def category_label(parent_parts: tuple[str, ...]) -> str:
    """Return a readable category label for a relative folder path."""
    labels = []
    for index, part in enumerate(parent_parts):
        if part in DIR_LABELS:
            labels.append(DIR_LABELS[part])
        elif index == 2 and parent_parts[:2] == ("baseplates", "modular"):
            # Keep project folder names verbatim so they match the paths.
            labels.append(part)
        else:
            labels.append(part)
    return " / ".join(labels) if labels else "Root"


def collect_models() -> list[dict[str, str]]:
    entries: list[dict[str, str]] = []
    for top in SCAN_DIRS:
        top_dir = BASE_DIR / top
        if not top_dir.is_dir():
            continue
        for path in sorted(top_dir.rglob("*")):
            if not path.is_file() or path.name.startswith("."):
                continue
            suffix = path.suffix.lower()
            if suffix not in SUPPORTED_EXTENSIONS:
                continue
            rel = path.relative_to(BASE_DIR)
            parent_parts = rel.parts[:-1]
            info = parse_filename(path.stem)
            entries.append(
                {
                    "path": rel.as_posix(),
                    "name": path.name,
                    "format": SUPPORTED_EXTENSIONS[suffix],
                    "category": category_label(parent_parts),
                    "group": "/".join(parent_parts),
                    **info,
                }
            )
    top_order = {name: i for i, name in enumerate(SCAN_DIRS)}
    second_order = {
        "standard": 0,
        "custom": 1,
        "specialized": 2,
        "modular": 3,
        "dividers": 0,
        "organizers": 1,
        "magnets": 0,
        "clips": 1,
        "labels": 2,
        "other": 3,
    }

    def sort_key(entry: dict[str, str]) -> tuple:
        parts = entry["group"].split("/")
        return (
            top_order.get(parts[0], 99),
            second_order.get(parts[1] if len(parts) > 1 else "", 9),
            parts,
            entry["name"],
            entry["path"],
        )

    entries.sort(key=sort_key)
    return entries


def escape_cell(value: str) -> str:
    return value.replace("|", "\\|")


def generate_block(entries: list[dict[str, str]]) -> str:
    format_counts: dict[str, int] = {}
    for entry in entries:
        format_counts[entry["format"]] = format_counts.get(entry["format"], 0) + 1
    formats = " · ".join(
        f"{count} {fmt}"
        for fmt, count in sorted(format_counts.items(), key=lambda item: (-item[1], item[0]))
    )
    model_word = "model" if len(entries) == 1 else "models"
    summary = f"{len(entries)} {model_word}"
    if formats:
        summary += f" ({formats})"

    lines = [
        f"_Auto-generated from the repository files by "
        f"`scripts/generate_catalog.py` — {summary}. "
        f"`—` marks values not stated in the filename; measured dimensions are "
        f"documented in [docs/inventory.md](docs/inventory.md)._",
        "",
    ]

    groups: dict[str, list[dict[str, str]]] = {}
    for entry in entries:
        groups.setdefault(entry["group"], []).append(entry)

    if not groups:
        lines.append("_No model files found._")
        return "\n".join(lines)

    ordered_groups = sorted(
        groups,
        key=lambda group_key: next(
            (
                i
                for i, entry in enumerate(entries)
                if entry["group"] == group_key
            ),
            0,
        ),
    )
    for group_key in ordered_groups:
        group_entries = groups[group_key]
        category = group_entries[0]["category"]
        file_word = "file" if len(group_entries) == 1 else "files"
        lines.append("<details>")
        lines.append(
            f"<summary><strong>{category}</strong> · {len(group_entries)} {file_word}</summary>"
        )
        lines.append("")
        lines.append("| Model | Grid | Grid unit | Height | Format |")
        lines.append("| --- | --- | --- | --- | --- |")
        for entry in group_entries:
            model_link = f"[{escape_cell(entry['name'])}]({entry['path']})"
            grid = "—" if entry["grid"] == "Unknown" else entry["grid"]
            grid_unit = entry["gridUnit"].replace("mm", " mm")
            height = "—" if entry["height"] == "Unknown" else entry["height"]
            lines.append(
                f"| {model_link} | {escape_cell(grid)} | {escape_cell(grid_unit)} | {escape_cell(height)} | {entry['format']} |"
            )
        lines.append("")
        lines.append("</details>")
        lines.append("")

    return "\n".join(lines).rstrip("\n")


def update_readme(body: str, check_only: bool) -> int:
    if not README_PATH.is_file():
        print(f"error: README not found: {README_PATH}", file=sys.stderr)
        return 1

    text = README_PATH.read_text(encoding="utf-8")
    if START_MARKER not in text or END_MARKER not in text:
        print(
            "error: README.md is missing the catalog markers "
            f"{START_MARKER} / {END_MARKER}",
            file=sys.stderr,
        )
        return 1

    before, remainder = text.split(START_MARKER, 1)
    if END_MARKER not in remainder:
        print("error: END marker is missing after START marker", file=sys.stderr)
        return 1
    old_body, after = remainder.split(END_MARKER, 1)
    new_body = "\n" + body + "\n"
    if old_body == new_body:
        print("README.md catalog is already up to date.")
        return 0
    if check_only:
        print("README.md catalog is out of date; run scripts/generate_catalog.py.", file=sys.stderr)
        return 1
    README_PATH.write_text(before + START_MARKER + new_body + END_MARKER + after, encoding="utf-8")
    print(f"Updated README.md catalog ({len(body.splitlines())} lines).")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--check",
        action="store_true",
        help="check whether the README catalog is up to date without writing",
    )
    args = parser.parse_args()
    entries = collect_models()
    body = generate_block(entries)
    return update_readme(body, args.check)


if __name__ == "__main__":
    raise SystemExit(main())
