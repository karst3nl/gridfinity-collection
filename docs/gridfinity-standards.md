# Gridfinity Standards Observed in This Repository

This document summarizes only conventions and dimensions that could be verified from the files in this repository. It is not a substitute for an official Gridfinity specification, and no external standard text was included in the archive.

## Grid unit

- The three original 42 mm modular baseplate print guides state **Grid unit: 42 mm**; two later modular project guides state **Grid unit: 50 mm**. Each catalog model records its grid unit in `gridUnitMm`.

## Observed footprints (STL mesh measurements)

Measured bounding boxes of standard bins confirm a regular footprint of `n × 42 − 0.5 mm` per axis in the files where whole-unit footprints appear:

| Grid cells (single axis) | Measured outer dimension (mm) |
|---:|---:|
| 1 | 41.5 |
| 2 | 83.5 |
| 3 | 125.5 |
| 4 | 167.5 |
| 5 | 209.5 |
| 6 | 251.5 |

Examples: a `1x1` bin measures 41.5 × 41.5 mm; a `4x4` bin measures 167.5 × 167.5 mm; a `6x6` bin measures 251.5 × 251.5 mm. Half-unit pieces appear in the modular baseplate sets (e.g. `3.5 × 3` units in the layout guides).

## Observed height units

Where a filename or embedded product name uses a height token in `U`, the measured/model extent matches **7 mm per unit** in the files examined:

| Height token | Measured / documented height | Where observed |
|---|---:|---|
| 5U | 35.0 mm | STEP tool-holder bins (`gf_bin_2x1_5u_digital-angle-gauge_v1.step`, `gf_bin_3x1_5u_laser-distance-meter_v1.step`) |
| 6U | 42.0 mm | Standard labeled/unlabeled 6U bins, screw organizer |
| 8U | 56.0 mm | Standard 8U no-label bins |

Several custom or tool-holder models have heights that do not map cleanly to a whole height-unit token in the original metadata (e.g. 20.0 mm, 20.3–21.4 mm, 24.0 mm, 39.836 mm, 50.95 mm, 107.0 mm). For these, **no height unit was assigned**: `docs/inventory.md` records the measured values and the filenames remain neutral.

## Naming and orientation caveats

- The source filenames used inconsistent axis order between some series: for example, the labeled 6U series `1x2x6-label.stl` measures 83.5 (X) × 41.5 (Y) mm, while the unlabeled 6U series `gridfinity_1x2x6.stl` measures 41.5 (X) × 83.5 (Y) mm. The standardized repository names preserve the original grid tokens (`1x2`, `2x1`, etc.) and do not silently swap axes. Always check the measured bounding boxes in `docs/inventory.md` when orientation matters.
- `rundschale 3x1x1.stl` measures 125.5 × 41.5 mm (3 × 1 units footprint); its trailing `x1` token was preserved in the filename because its meaning is not documented.
- Baseplate project names use assembly grid sizes from the print guides (e.g. `11.5x6.5`, `17.5x9.5`, `17x9`), while each individual piece has its own piece grid listed in the project README.

## Repository filename convention

Preferred schema:

```text
gf_<type>[_50mm]_<width>x<depth>_<height>_<description>[_<position>][_v<version>].<extension>
```

The `50mm` token is added only for the non-default 50 mm grid family; 42 mm models omit it. Modular baseplate pieces carry their assembly position token such as `a1`.

Applied rules:

- Lowercase letters, digits, underscores and hyphens only (decimal points are used inside decimal grid sizes such as `11.5x6.5`).
- `<type>` is one of `bin`, `baseplate`, `insert`, `accessory`.
- Grid dimensions are included only when stated in the original filename, embedded metadata, or print guide; grids derived from measured footprints are explicitly documented as derived in `docs/inventory.md`.
- Height tokens (`5u`, `6u`, `8u`) are included only when verified. Height is omitted where unknown.
- Version suffix `_v<version>` is included only when a version existed in the original filename or embedded metadata (`_v0`, `_v1`). No version was invented for unversioned models. The `beta` status of the catch-all bin is kept in its description.
- Multi-piece modular baseplate files end with their position identifier (`_a1`, `_b2`, …) matching the original print guide and assembly map.
- Descriptions are short English terms; German original names are translated in the filename and retained in `docs/inventory.md`.
