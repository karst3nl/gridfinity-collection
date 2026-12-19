# Print Settings

## Status

**No print settings were included in the original archive.** The archive contained no slicer profiles, G-code, 3MF print projects, layer-height recommendations, temperatures, speeds, infill settings, support settings, or material recommendations. These values are **Unknown** and are not invented here.

## What the original files do contain

- **Print guides** (`print-guide.txt`) for the three modular baseplate sets in `baseplates/modular/`. They list the grid size, piece names/positions, documented piece dimensions, and which pieces to print. They explicitly state that every listed piece must be printed once and that the included assembly map/layout be used for placement. They do not contain slicer settings or material advice.
- **STL print meshes** (51 files) and **STEP CAD exchange files** (43 files). The files are unmodified geometry exports; STL/STEP files do not carry print settings.
- **No 3MF files** exist in the archive.

## Using the original print guides

The print guides were normalized into the modular project folders and their content was preserved unchanged. Because the model filenames were standardized, the guides still reference the original piece filenames. The mapping tables are in:

- `baseplates/modular/amazon-metal-cabinets-11.5x6.5/README.md`
- `baseplates/modular/boxo-14xl-links-17.5x9.5/README.md`
- `baseplates/modular/boxo-745mm-17x9/README.md`

## Verified geometric information (not a print profile)

- Grid units stated in the modular baseplate print guides: **42 mm** (three original projects) and **50 mm** (two Boxo 42XL projects).
- Measured STL piece heights: modular STL baseplate set `boxo-745mm-17x9` = **4.65 mm** (guide states 4.7 mm); standard baseplates `4x3` and `4x4` = **4.5 mm**.
- See `docs/inventory.md` for measured bounding boxes of every model file.

Material choice, nozzle size, layer height, temperatures, orientation, supports and tolerances remain **Unknown** until verified print settings are added by a maintainer. Do not treat example values from other Gridfinity collections as verified for these models.
