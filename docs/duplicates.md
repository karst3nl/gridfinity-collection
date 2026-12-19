# Duplicate Analysis

## Method

- **Exact duplicates:** SHA-256 computed over every original file (104 files). Files with identical checksums are byte-identical.
- **STL geometry comparison:** binary STL parsed to compare triangle count, bounding box, enclosed volume and surface area; triangle coordinate sets were compared for candidate pairs.
- **STEP geometry comparison:** STEP header, `PRODUCT` names and `CARTESIAN_POINT` extents were compared. No full CAD kernel was available, so no B-rep boolean/volume comparison across formats was performed.
- No duplicate file was deleted automatically. All original files remain in place (renamed/moved only).

## Exact duplicates (identical SHA-256)

| SHA-256 | Original files | New paths | Size (bytes) | Assessment |
|---|---|---|---:|---|
| `98f293516f7b85c6813b2cbfd0522e162516238ae46dd92cef0472d60948499b` | `boxo-14xl-links/C1.step`, `boxo-14xl-links/D1.step` | `baseplates/modular/boxo-14xl-links-17.5x9.5/gf_baseplate_17.5x9.5_padded_c1.step`, `.../_d1.step` | 318931 | **Exact duplicate pair.** Both are part of the 15-piece assembly (positions C1 and D1); the print guide explicitly groups them as identical `edge-y-2` pieces and asks for both to be printed. |
| `f814d7a41fb6313ef04b16bdc9cdded8dd035bb11aefb27f2fec711e7871843a` | `boxo-14xl-links/C2.step`, `boxo-14xl-links/D2.step` | `.../gf_baseplate_17.5x9.5_padded_c2.step`, `.../_d2.step` | 318586 | **Exact duplicate pair.** Both are part of the assembly (positions C2 and D2), grouped as identical `center-2` pieces by the print guide. |
| `136a7b01f67dee3332b014438edc9e019388ac2c2ef8d4a6db9f31d6ea557322` | `boxo-14xl-links/C3.step`, `boxo-14xl-links/D3.step` | `.../gf_baseplate_17.5x9.5_padded_c3.step`, `.../_d3.step` | 420697 | **Exact duplicate pair.** Both are part of the assembly (positions C3 and D3), grouped as identical `edge-y-4` pieces by the print guide. |

Summary: **3 exact duplicate pairs (6 files, 3 redundant copies)**. All are intentional identical pieces within the `boxo-14xl-links` modular baseplate set. All other 98 files have unique SHA-256 hashes (no exact duplicates among bins, tool holders, desk parts, standard baseplates, the other two modular sets, guides/maps, or `.DS_Store` files).

## Same geometry in different file formats

**None confirmed.** No model was found in two different formats with matching dimensions and identity.

Unverified potential relationship (documented for follow-up, not counted as a duplicate):

- `bins/6h-no-label/gridfinity_2x3x6.stl` → `bins/standard/gf_bin_2x3_6u_no-label.stl` (STL, 11,460 triangles, measured 83.5 × 125.5 × 42.0 mm)
- `bins/8h-no-label/3x2x6.step` → `bins/standard/gf_bin_3x2_6u_no-label.step` (STEP, embedded product `Gridfinity bin 3x2x6`, approx. point extent 83.5 × 125.75 × 42.0 mm)

Both have a 2 × 3 cell footprint (different axis naming order) and 6U height, but one is STL and one is STEP; exact geometric identity was not verified with a CAD kernel.

## Similar but distinct models

| Models | Observation | Status |
|---|---|---|
| `boxo-745mm-breite/.../gridfinity-baseplate-17x9-padded_A1.stl` vs `..._D1.stl` → `gf_baseplate_17x9_padded_a1.stl` vs `..._d1.stl` | Same file size (545,084 bytes), same bounding box (183.5 × 218.5 × 4.65 mm), same volume (48,209.7 mm³) and surface area (40,158.5 mm²), but different SHA-256 and non-identical triangle coordinate sets (10,131 of 10,900 triangles match exactly). | **Distinct parts** for different assembly positions (`corner-1` padding left vs `corner-2` padding right). Similar geometry, not duplicates. |
| `boxo-745mm-breite/.../gridfinity-baseplate-17x9-padded_A2.stl` vs `..._D2.stl` → `gf_baseplate_17x9_padded_a2.stl` vs `..._d2.stl` | Same file size (436,884 bytes), same bounding box (183.5 × 176.5 × 4.65 mm), same volume (40,015.1 mm³) and surface area (33,104.8 mm²), but different SHA-256 and non-identical triangle coordinate sets (8,044 of 8,736 triangles match exactly). | **Distinct parts** for different assembly positions (`corner-3` padding left vs `corner-4` padding right). Similar geometry, not duplicates. |
| `bins/6h-label/1x2x6-label.stl` vs `2x1x6-label.stl` → `bins/standard/gf_bin_1x2_6u_label.stl` vs `gf_bin_2x1_6u_label.stl` | Different bounding boxes (83.5 × 41.5 vs 41.5 × 83.5 mm), different triangle counts (4,404 vs 4,386) and volumes. | Separate oriented models. |
| 6U vs 8U no-label bins with the same footprint (e.g. `gf_bin_3x2_6u_no-label.step` vs `gf_bin_3x2_8u_no-label.step`) | Measured height 42.0 mm vs 56.0 mm; embedded product names differ (`3x2x6` vs `3x2x8`); different point counts. | Different versions/variants, not duplicates. |
| Standard labeled vs unlabeled bins with the same grid size (e.g. `gridfinity_1x1x6.stl` vs `1x1x6-label.stl`) | Different triangle counts (2,204 vs 4,690), volumes and feature sets (label lip present vs absent). | Different models/variants. |

## Versions and variants identified

- **Height variants:** 5U (35 mm, tool-holder STEP bins), 6U (42 mm), 8U (56 mm).
- **Feature variants:** labeled vs unlabeled standard bins; `rundschale` open vs `2x4-geschlossen` closed tray.
- **Explicit versions in metadata/names:**
  - `desk/4x4 - stiftehalter v0.step` → `bins/specialized/gf_bin_pen-holder_v0.step` (v0)
  - `tool-holders/digitaler-winkelmesser.step` → `bins/specialized/gf_bin_2x1_5u_digital-angle-gauge_v1.step` (v1, from embedded product name)
  - `tool-holders/laser-entfernungsmesser.step` → `bins/specialized/gf_bin_3x1_5u_laser-distance-meter_v1.step` (v1, from embedded product name)
  - `desk/BETA_2x4_Catch_All.stl` → `bins/custom/gf_bin_2x4_catch-all_beta.stl` (`beta` status preserved)
- No two files were identified as two versions of the same model that overwrite or supersede each other.

## Policy applied

- Kept all copies, including the three exact duplicate pairs, to preserve the complete modular assembly set exactly as exported.
- Documented duplicates here and in `docs/inventory.md`.
- No automatic deletion.

## Additional duplicate pair in the 50 mm-grid import

The later `/mnt/3d-files/03-50mm-gridfinty` import adds one more exact duplicate pair in the `für-boxo-42xl/gridfinity-baseplate-15x8` modular project:

| SHA-256 | Original files | New paths | Size (bytes) | Assessment |
|---|---|---|---:|---|
| `ca27eb1b269f3d9af8f5e96c65e42b8a6ba173167a0825fb05322fb5690cf863` | `für-boxo-42xl/gridfinity-baseplate-15x8/gridfinity-baseplate-15x8_B1.step`, `..._B2.step` | `baseplates/modular/boxo-42xl-15x8-50mm/gf_baseplate_50mm_15x8_standard_b1.step`, `..._b2.step` | 696627 | **Exact duplicate pair.** The 50 mm-grid print guide groups B1 and B2 under one `edge-y` piece and asks for both to be printed. Both catalog positions are retained and linked via `duplicateGroup`. |

Total exact duplicates in the catalog: **4 pairs (8 files, 4 redundant copies)**, all retained without deletion.
