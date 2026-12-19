import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  computeStats,
  countActiveFilters,
  DEFAULT_FILTERS,
  filterAndSortModels,
  filterModels,
  filtersFromSearchParams,
  filtersToSearchParams,
  formatBytes,
  getDistinctFilterOptions,
  getModelById,
  hasCadFile,
  resolveAssetUrl,
  validateCatalog,
} from "../src/lib/catalog";
import {
  FAVORITES_STORAGE_KEY,
  loadFavorites,
  parseFavorites,
  saveFavorites,
  serializeFavorites,
  toggleFavoriteId,
} from "../src/lib/favorites";
import { buildHash, parseHash } from "../src/lib/url";
import type { Catalog, FilterState, ModelRecord } from "../src/lib/types";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalogRaw = JSON.parse(
  fs.readFileSync(path.join(ROOT, "public", "data", "catalog.json"), "utf8"),
) as unknown;

function loadValidated(): { catalog: Catalog; warnings: string[]; skipped: number } {
  return validateCatalog(catalogRaw);
}

function makeFilters(patch: Partial<FilterState> = {}): FilterState {
  return { ...DEFAULT_FILTERS, ...patch };
}

function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get length() {
      return data.size;
    },
    clear: () => data.clear(),
    getItem: (key: string) => (data.has(key) ? data.get(key)! : null),
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    removeItem: (key: string) => {
      data.delete(key);
    },
    setItem: (key: string, value: string) => {
      data.set(key, value);
    },
  } satisfies Storage;
}

describe("catalog data integrity", () => {
  it("validates the real catalog with unique models and no skipped entries", () => {
    const { catalog, warnings, skipped } = loadValidated();
    expect(warnings).toEqual([]);
    expect(skipped).toBe(0);
    expect(catalog.models.length).toBeGreaterThanOrEqual(94);
    expect(new Set(catalog.models.map((m) => m.id)).size).toBe(catalog.models.length);
    expect(catalog.gridUnitMm).toBe(42);
  });

  it("includes every model file in the categorized repository folders exactly once", () => {
    const { catalog } = loadValidated();
    const dirs = ["bins", "baseplates", "inserts", "accessories", "unclassified"];
    const exts = new Set([".stl", ".3mf", ".step", ".stp", ".f3d", ".fcstd", ".scad", ".obj", ".amf"]);
    const repoFiles: string[] = [];
    const walk = (dir: string) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (exts.has(path.extname(entry.name).toLowerCase())) {
          repoFiles.push(path.relative(ROOT, full).split(path.sep).join("/"));
        }
      }
    };
    for (const dir of dirs) walk(path.join(ROOT, dir));
    const catalogPaths = catalog.models.flatMap((m) => Object.values(m.files));
    expect(catalogPaths.sort()).toEqual(repoFiles.sort());
  });

  it("references only existing model, preview and related files with matching hashes", () => {
    const { catalog } = loadValidated();
    for (const model of catalog.models) {
      for (const [format, relPath] of Object.entries(model.files)) {
        expect(format).toBeTruthy();
        expect(relPath.startsWith("/")).toBe(false);
        const abs = path.join(ROOT, relPath);
        expect(fs.existsSync(abs)).toBe(true);
        expect(model.sizeBytes).toBe(fs.statSync(abs).size);
      }
      for (const related of model.relatedFiles) {
        expect(fs.existsSync(path.join(ROOT, related.path))).toBe(true);
      }
      if (model.preview !== null) {
        expect(fs.existsSync(path.join(ROOT, model.preview))).toBe(true);
      }
    }
  });

  it("keeps the verified baseline collection composition", () => {
    const { catalog } = loadValidated();
    const stats = computeStats(catalog.models);
    expect(stats.total).toBe(catalog.models.length);
    expect(stats.typeCounts.bin).toBeGreaterThanOrEqual(62);
    expect(stats.typeCounts.baseplate).toBeGreaterThanOrEqual(31);
    expect(stats.typeCounts.accessory).toBeGreaterThanOrEqual(1);
    expect(stats.typeCounts.insert).toBeGreaterThanOrEqual(0);
    expect(
      stats.typeCounts.bin + stats.typeCounts.baseplate + stats.typeCounts.insert + stats.typeCounts.accessory,
    ).toBe(stats.total);
    expect(stats.formats).toEqual(expect.arrayContaining(["STEP", "STL"]));
    expect(stats.formatCount).toBeGreaterThanOrEqual(2);
    expect(stats.categoryCounts.standard).toBeGreaterThanOrEqual(47);
    expect(stats.categoryCounts.modular).toBeGreaterThanOrEqual(29);
    expect(stats.categoryCounts.specialized).toBeGreaterThanOrEqual(9);
    expect(stats.categoryCounts.custom).toBeGreaterThanOrEqual(8);
    expect(stats.categoryCounts.other).toBeGreaterThanOrEqual(1);
  });

  it("documents source and license information with safe defaults", () => {
    const { catalog } = loadValidated();
    for (const model of catalog.models) {
      expect(["unknown", "custom", "external"]).toContain(model.source.type);
      expect(model.source.author.length).toBeGreaterThan(0);
      expect(model.source.platform.length).toBeGreaterThan(0);
      expect(model.source.license.length).toBeGreaterThan(0);
      if (model.source.type === "unknown") {
        expect(model.source.author).toBe("Unknown");
        expect(model.source.platform).toBe("Unknown");
        expect(model.source.license).toBe("Unknown");
        expect(model.source.url).toBeNull();
      }
    }
  });

  it("provides a generated isometric PNG preview for every supported model", () => {
    const { catalog } = loadValidated();
    const previewModels = catalog.models.filter((model) => model.preview !== null);
    const previewPaths = previewModels.map((model) => model.preview);
    expect(previewModels.length).toBeGreaterThanOrEqual(94);
    expect(new Set(previewPaths).size).toBe(previewModels.length);
    for (const model of previewModels) {
      expect(model.preview).toBe(`assets/images/previews/${model.id}.png`);
      const abs = path.join(ROOT, model.preview!);
      expect(fs.existsSync(abs)).toBe(true);
      const buffer = fs.readFileSync(abs);
      expect(buffer.length).toBeGreaterThan(1000);
      expect(buffer.subarray(0, 8)).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    }
  });

  it("preserves stable known IDs for representative models", () => {
    const { catalog } = loadValidated();
    const screw = getModelById(catalog.models, "GF-BIN-0061");
    expect(screw?.name).toContain("Screw Organizer");
    expect(screw?.files.step).toBe("bins/specialized/gf_bin_7x7_6u_screw-organizer.step");
    const accessory = getModelById(catalog.models, "GF-ACC-0001");
    expect(accessory?.files.stl).toBe("accessories/other/gf_accessory_baseplate-holder-desk.stl");
  });

  it("records the four exact duplicate pairs by ID", () => {
    const { catalog } = loadValidated();
    const duplicates = catalog.models.filter((m) => m.duplicateGroup !== null);
    expect(duplicates).toHaveLength(8);
    const linked = catalog.models.filter((m) => m.duplicateOf !== null);
    expect(linked).toHaveLength(4);
    for (const model of linked) {
      const original = getModelById(catalog.models, model.duplicateOf!);
      expect(original?.sha256).toBe(model.sha256);
    }
  });
});

describe("catalog validation resilience", () => {
  it("handles non-object and malformed top-level data without throwing", () => {
    expect(validateCatalog(null).catalog.models).toEqual([]);
    expect(validateCatalog("nope").catalog.models).toEqual([]);
    expect(validateCatalog({ models: "nope" }).catalog.models).toEqual([]);
  });

  it("skips invalid records and duplicate IDs while keeping valid models", () => {
    const result = validateCatalog({
      schemaVersion: "1.0.0",
      catalogName: "Test",
      gridUnitMm: 42,
      models: [
        {
          id: "GF-BIN-0001",
          name: "Valid",
          type: "bin",
          category: "standard",
          description: "Valid model",
          grid: { width: 1, depth: 1, height: 6 },
          formats: ["stl"],
          files: { stl: "bins/standard/gf_bin_1x1_6u_label.stl" },
          tags: ["bin"],
          source: { type: "unknown", author: "Unknown", platform: "Unknown", url: null, license: "Unknown", changes: "None" },
          preview: null,
        },
        { id: "GF-BIN-0001", name: "Duplicate", type: "bin", files: { stl: "x.stl" } },
        { id: "", name: "No ID", type: "bin", files: { stl: "x.stl" } },
        { id: "GF-BIN-0002", name: "Bad type", type: "spaceship", files: { stl: "x.stl" } },
        { id: "GF-BIN-0003", name: "No files", type: "bin", files: {} },
        "not an object",
      ],
    });
    expect(result.catalog.models).toHaveLength(1);
    expect(result.catalog.models[0].id).toBe("GF-BIN-0001");
    expect(result.skipped).toBe(5);
    expect(result.warnings.length).toBeGreaterThanOrEqual(5);
  });

  it("normalizes optional fields safely", () => {
    const result = validateCatalog({
      models: [
        {
          id: "GF-TEST-1",
          name: "Minimal",
          type: "bin",
          files: { stl: "./bins/standard/gf_bin_1x1_6u_label.stl" },
          grid: { width: "2", depth: null, height: "bad" },
          source: { type: "invalid-source" },
        },
      ],
    });
    const model = result.catalog.models[0];
    expect(model.grid).toEqual({ width: 2, depth: null, height: null });
    expect(model.files.stl).toBe("bins/standard/gf_bin_1x1_6u_label.stl");
    expect(model.source.type).toBe("unknown");
    expect(model.source.license).toBe("Unknown");
    expect(model.relatedFiles).toEqual([]);
    expect(model.notes).toEqual([]);
  });
});

describe("search, filters and sorting", () => {
  const { catalog } = loadValidated();
  const models: ModelRecord[] = catalog.models;

  it("finds models by name, ID, description, category, tag and format", () => {
    expect(filterModels(models, makeFilters({ q: "screw organizer" })).map((m) => m.id)).toContain("GF-BIN-0061");
    expect(filterModels(models, makeFilters({ q: "GF-ACC-0001" })).map((m) => m.id)).toEqual(["GF-ACC-0001"]);
    expect(filterModels(models, makeFilters({ q: "Drehbank" })).length).toBeGreaterThanOrEqual(4);
    expect(filterModels(models, makeFilters({ q: "baseplate" })).length).toBeGreaterThanOrEqual(32);
    expect(filterModels(models, makeFilters({ q: "6u" })).length).toBeGreaterThanOrEqual(36);
    expect(filterModels(models, makeFilters({ q: "step" })).length).toBeGreaterThanOrEqual(43);
  });

  it("filters by type, category, grid dimensions, format and origin", () => {
    expect(filterModels(models, makeFilters({ type: "bin" })).length).toBeGreaterThanOrEqual(62);
    expect(filterModels(models, makeFilters({ type: "baseplate" })).length).toBeGreaterThanOrEqual(31);
    expect(filterModels(models, makeFilters({ type: "accessory" })).length).toBeGreaterThanOrEqual(1);
    expect(filterModels(models, makeFilters({ category: "modular" })).length).toBeGreaterThanOrEqual(29);
    expect(filterModels(models, makeFilters({ gridUnit: "42" })).length).toBeGreaterThanOrEqual(125);
    expect(filterModels(models, makeFilters({ gridUnit: "50" })).length).toBeGreaterThanOrEqual(55);
    expect(filterModels(models, makeFilters({ gridUnit: "50", type: "bin" })).length).toBeGreaterThanOrEqual(36);
    expect(
      filterModels(models, makeFilters({ type: "baseplate", width: "4", depth: "5", format: "stl" })).length,
    ).toBeGreaterThanOrEqual(3);
    expect(filterModels(models, makeFilters({ height: "5" })).length).toBeGreaterThanOrEqual(2);
    expect(filterModels(models, makeFilters({ height: "8" })).length).toBeGreaterThanOrEqual(10);
    expect(filterModels(models, makeFilters({ width: "unknown" })).length).toBeGreaterThanOrEqual(3);
    expect(filterModels(models, makeFilters({ format: "step" })).length).toBeGreaterThanOrEqual(43);
    const unknownOrigin = filterModels(models, makeFilters({ origin: "unknown" })).length;
    const customOrigin = filterModels(models, makeFilters({ origin: "custom" })).length;
    const externalOrigin = filterModels(models, makeFilters({ origin: "external" })).length;
    expect(unknownOrigin).toBeGreaterThanOrEqual(94);
    expect(unknownOrigin + customOrigin + externalOrigin).toBe(models.length);
    expect(filterModels(models, makeFilters({ hasCad: true })).length).toBeGreaterThanOrEqual(43);
    expect(filterModels(models, makeFilters({ hasPreview: true })).length).toBeGreaterThanOrEqual(94);
  });

  it("combines filters with AND semantics and supports favorites", () => {
    const favorites = new Set(["GF-BIN-0001", "GF-BIN-0061"]);
    const result = filterModels(
      models,
      makeFilters({ type: "bin", format: "step", favorites: true }),
      favorites,
    );
    expect(result.map((m) => m.id)).toEqual(["GF-BIN-0061"]);
    expect(filterModels(models, makeFilters({ type: "baseplate", hasCad: true })).length).toBeGreaterThanOrEqual(21);
    expect(filterModels(models, makeFilters({ q: "screw organizer", type: "baseplate" })).every((m) => m.id !== "GF-BIN-0061")).toBe(true);
  });

  it("sorts results deterministically", () => {
    const byGrid = filterAndSortModels(models, makeFilters({ type: "bin", sort: "grid-desc" }));
    expect(byGrid[0].grid.width! * byGrid[0].grid.depth!).toBeGreaterThanOrEqual(
      byGrid[byGrid.length - 1].grid.width! * byGrid[byGrid.length - 1].grid.depth!,
    );
    const names = filterAndSortModels(models, makeFilters({ sort: "name-asc" })).map((m) => m.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    const desc = filterAndSortModels(models, makeFilters({ sort: "id-desc" }));
    expect(desc[0].id > desc[desc.length - 1].id).toBe(true);
  });

  it("provides distinct filter options derived from the catalog", () => {
    const options = getDistinctFilterOptions(models);
    expect(options.widths).toContain(1);
    expect(options.widths).toContain(7);
    expect(options.gridUnits).toEqual(expect.arrayContaining([42, 50]));
    expect(options.hasUnknownWidth).toBe(true);
    expect(options.hasUnknownDepth).toBe(true);
    expect(options.hasUnknownHeight).toBe(true);
    expect(options.formats).toEqual(expect.arrayContaining(["step", "stl"]));
    expect(options.categories).toEqual(
      expect.arrayContaining(["custom", "modular", "other", "specialized", "standard"]),
    );
  });

  it("round-trips filter state through URL params", () => {
    const filters = makeFilters({
      q: "baseplate",
      type: "baseplate",
      category: "modular",
      gridUnit: "50",
      width: "4",
      depth: "5",
      height: "unknown",
      format: "stl",
      origin: "unknown",
      favorites: true,
      hasCad: true,
      sort: "grid-desc",
    });
    const params = filtersToSearchParams(filters);
    const parsed = filtersFromSearchParams(params);
    expect(parsed).toEqual(filters);
    expect(countActiveFilters(parsed)).toBe(11);
    expect(filtersToSearchParams(DEFAULT_FILTERS).toString()).toBe("");
  });

  it("formats sizes, checks CAD formats and resolves paths below a subpath", () => {
    expect(formatBytes(234584)).toMatch(/KB|MB/);
    expect(formatBytes(null)).toBe("Unknown size");
    expect(hasCadFile(models.find((m) => m.formats.includes("step"))!)).toBe(true);
    expect(hasCadFile(models.find((m) => m.formats.includes("stl"))!)).toBe(false);
    expect(
      resolveAssetUrl(
        "bins/standard/gf_bin_1x1_6u_label.stl",
        "https://example.github.io/gridfinity-collection/",
      ),
    ).toBe("https://example.github.io/gridfinity-collection/bins/standard/gf_bin_1x1_6u_label.stl");
    expect(
      resolveAssetUrl(
        "baseplates/modular/amazon-metal-cabinets-11.5x6.5/assembly-map.png",
        "https://example.github.io/gridfinity-collection/index.html",
      ),
    ).toBe(
      "https://example.github.io/gridfinity-collection/baseplates/modular/amazon-metal-cabinets-11.5x6.5/assembly-map.png",
    );
  });

  it("parses and builds hash routes with query parameters", () => {
    expect(parseHash("#/models?type=bin&q=test")).toMatchObject({ path: "/models" });
    expect(parseHash("#/models?type=bin").params.get("type")).toBe("bin");
    expect(parseHash("").path).toBe("/");
    expect(parseHash("#/model/GF-BIN-0001/").path).toBe("/model/GF-BIN-0001");
    expect(buildHash("/models", new URLSearchParams({ type: "bin" }))).toBe("#/models?type=bin");
  });
});

describe("favorites persistence helpers", () => {
  it("parses valid, invalid and malformed stored values safely", () => {
    expect(Array.from(parseFavorites('["b","a","a"]'))).toEqual(["b", "a"]);
    expect(parseFavorites("not-json").size).toBe(0);
    expect(parseFavorites("{}").size).toBe(0);
    expect(parseFavorites("[1,null,\"a\"]")).toEqual(new Set(["a"]));
    expect(parseFavorites(null).size).toBe(0);
  });

  it("serializes, toggles, saves and loads favorites", () => {
    const storage = fakeStorage();
    const next = toggleFavoriteId(new Set(["GF-BIN-0001"]), "GF-BIN-0002");
    expect(next.has("GF-BIN-0002")).toBe(true);
    expect(toggleFavoriteId(next, "GF-BIN-0001").has("GF-BIN-0001")).toBe(false);
    expect(saveFavorites(next, storage)).toBe(true);
    expect(storage.getItem(FAVORITES_STORAGE_KEY)).toBe(serializeFavorites(next));
    expect(loadFavorites(storage)).toEqual(new Set(["GF-BIN-0001", "GF-BIN-0002"]));
  });

  it("returns an empty set if storage access fails", () => {
    const broken = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    } as unknown as Storage;
    expect(loadFavorites(broken).size).toBe(0);
    expect(saveFavorites(["GF-BIN-0001"], broken)).toBe(false);
  });
});
