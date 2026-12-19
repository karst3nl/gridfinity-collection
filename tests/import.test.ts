import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { validateCatalog } from "../src/lib/catalog";
import {
  base64ToBytes,
  buildModelFilename,
  bytesToBase64,
  categoryFolder,
  cellsFromFootprintMm,
  decodeBase64Utf8,
  encodeUtf8Base64,
  formatFromFileName,
  heightUnitsFromMm,
  nextModelId,
  parseAsciiStlGeometry,
  parseBinaryStlGeometry,
  parseFilenameHints,
  prepareCommitPlan,
  scanStepText,
  sha256Hex,
  slugify,
  suggestMetadataFromScan,
  validateDraft,
  type ImportDraft,
} from "../src/lib/modelImport";
import { GitHubApiError, githubRequest, testGitHubConnection } from "../src/lib/githubClient";
import type { Catalog } from "../src/lib/types";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const catalog = validateCatalog(
  JSON.parse(fs.readFileSync(path.join(ROOT, "public", "data", "catalog.json"), "utf8")),
).catalog;
const nextFreeBinId = () => nextModelId("bin", catalog.models.map((model) => model.id));

function makeBoxStl(width: number, depth: number, height: number): ArrayBuffer {
  const triangles: number[][] = [];
  const x0 = 0;
  const x1 = width;
  const y0 = 0;
  const y1 = depth;
  const z0 = 0;
  const z1 = height;
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    triangles.push([...a, ...b, ...c], [...a, ...c, ...d]);
  };
  quad([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]);
  quad([x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1]);
  quad([x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]);
  quad([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]);
  quad([x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0]);
  quad([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]);
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  view.setUint32(80, triangles.length, true);
  triangles.forEach((tri, index) => {
    const base = 84 + index * 50;
    for (let i = 0; i < 9; i += 1) view.setFloat32(base + 12 + i * 4, tri[i], true);
  });
  return buffer;
}

function makeDraft(overrides: Partial<ImportDraft> = {}): ImportDraft {
  const bytes = new Uint8Array(makeBoxStl(83.5, 125.5, 42));
  const file = new File([bytes], "Custom Test Box 2x3x6.stl", { type: "model/stl" });
  const measured = {
    widthMm: 83.5,
    depthMm: 125.5,
    heightMm: 42,
    method: "STL mesh bounding box (measured)",
    source: "stl_mesh" as const,
  };
  const metadata = suggestMetadataFromScan({ fileName: file.name, format: "stl", measured });
  return {
    clientId: "test-1",
    file,
    fileName: file.name,
    format: "stl",
    extension: "stl",
    sizeBytes: bytes.length,
    sha256: "a".repeat(64),
    measured,
    previewSupported: true,
    previewBytes: new Uint8Array([137, 80, 78, 71]),
    previewError: null,
    metadata,
    sourceHint: "STL mesh",
    ...overrides,
  };
}

describe("filename scanning and translation", () => {
  it("extracts grid, height, version and description hints", () => {
    const hints = parseFilenameHints("Rundschale 2x4-geschlossen.stl");
    expect(hints.width).toBe(2);
    expect(hints.depth).toBe(4);
    expect(hints.height).toBeNull();
    expect(hints.descriptionSlug).toBe("round-tray-closed");

    const labeled = parseFilenameHints("Gridfinity_2x3x6_label.stl");
    expect(labeled).toMatchObject({ width: 2, depth: 3, height: 6, descriptionSlug: "label" });

    const versioned = parseFilenameHints("Drehbank Halter v2 3u.step");
    expect(versioned.version).toBe("v2");
    expect(versioned.height).toBe(3);
    expect(versioned.descriptionSlug).toBe("lathe-holder");

    const fifty = parseFilenameHints("gf_bin_50mm_1x2_6u_label.step");
    expect(fifty).toMatchObject({ gridUnitMm: 50, width: 1, depth: 2, height: 6 });
  });

  it("ignores millimetre dimensions as grid tokens", () => {
    const hints = parseFilenameHints("box 100x200mm.stl");
    expect(hints.width).toBeNull();
    expect(hints.depth).toBeNull();
  });

  it("slugifies umlauts and normalizes German terms", () => {
    expect(slugify("Schraubenorganizer für Behälter")).toBe("schraubenorganizer-fuer-behaelter");
    expect(slugify("  ÄÖÜ ß Test!!  ")).toBe("aeoeue-ss-test");
    const meta = suggestMetadataFromScan({
      fileName: "Stiftehalter 2x2x6.stl",
      format: "stl",
      measured: { widthMm: 83.5, depthMm: 83.5, heightMm: 42, method: "STL mesh", source: "stl_mesh" },
    });
    expect(meta.description.toLowerCase()).toContain("pen holder");
    expect(meta.type).toBe("bin");
    expect(meta.category).toBe("specialized");
    expect(meta.name).toBe("Pen Holder 2×2 6U");
  });

  it("detects formats from extensions", () => {
    expect(formatFromFileName("a.stl")).toEqual({ format: "stl", extension: "stl" });
    expect(formatFromFileName("a.STP")).toEqual({ format: "step", extension: "step" });
    expect(formatFromFileName("a.fcstd")).toEqual({ format: "fcstd", extension: "fcstd" });
    expect(formatFromFileName("a.txt")).toBeNull();
  });
});

describe("geometry scanning", () => {
  it("parses binary STL bounds and triangles", () => {
    const geometry = parseBinaryStlGeometry(makeBoxStl(83.5, 125.5, 42));
    expect(geometry.triangles).toBe(12);
    expect(geometry.bbox).toEqual({ widthMm: 83.5, depthMm: 125.5, heightMm: 42 });
    expect(geometry.positions.length).toBe(12 * 9);
  });

  it("parses ASCII STL vertex bounds", () => {
    const ascii = `solid test
facet normal 0 0 1
outer loop
vertex 0 0 0
vertex 41.5 0 0
vertex 0 41.5 42
endloop
endfacet
endsolid test`;
    const geometry = parseAsciiStlGeometry(ascii);
    expect(geometry.bbox).toEqual({ widthMm: 41.5, depthMm: 41.5, heightMm: 42 });
  });

  it("scans STEP point extents and product names", () => {
    const text = `ISO-10303-21;
DATA;
PRODUCT('Gridfinity bin 2x1x5','Gridfinity bin 2x1x5',$,(#1));
#1=CARTESIAN_POINT('',(0.,0.,0.));
#2=CARTESIAN_POINT('',(41.5,83.75,35.0));
ENDSEC;`;
    const scan = scanStepText(text);
    expect(scan.bbox).toEqual({ widthMm: 41.5, depthMm: 83.75, heightMm: 35 });
    expect(scan.productNames).toContain("Gridfinity bin 2x1x5");
  });

  it("converts STEP point extents from metres to millimetres", () => {
    const text = `ISO-10303-21;
DATA;
#353=(
LENGTH_UNIT()
NAMED_UNIT(*)
SI_UNIT($,.METRE.)
);
#1=CARTESIAN_POINT('',(0.,0.,0.));
#2=CARTESIAN_POINT('',(0.0333,0.021475,0.01215));
ENDSEC;`;
    const scan = scanStepText(text);
    expect(scan.bbox).toEqual({ widthMm: 33.3, depthMm: 21.48, heightMm: 12.15 });
  });

  it("derives grid cells and height units from measured millimetres", () => {
    expect(cellsFromFootprintMm(41.5)).toBe(1);
    expect(cellsFromFootprintMm(83.5)).toBe(2);
    expect(cellsFromFootprintMm(146.5)).toBe(3.5);
    expect(cellsFromFootprintMm(100)).toBeNull();
    expect(cellsFromFootprintMm(49.5, 50)).toBe(1);
    expect(cellsFromFootprintMm(99.5, 50)).toBe(2);
    expect(cellsFromFootprintMm(149.5, 50)).toBe(3);
    expect(heightUnitsFromMm(42)).toBe(6);
    expect(heightUnitsFromMm(56)).toBe(8);
    expect(heightUnitsFromMm(35)).toBe(5);
    expect(heightUnitsFromMm(39.836)).toBeNull();
  });

  it("suggests metadata from geometry when filename has no dimensions", () => {
    const measured = {
      widthMm: 83.5,
      depthMm: 125.5,
      heightMm: 42,
      method: "STL mesh bounding box (measured)",
      source: "stl_mesh" as const,
    };
    const meta = suggestMetadataFromScan({ fileName: "Custom Test Box.stl", format: "stl", measured });
    expect(meta.gridWidth).toBe("2");
    expect(meta.gridDepth).toBe("3");
    expect(meta.gridHeight).toBe("6");
    expect(meta.type).toBe("bin");
    expect(meta.category).toBe("custom");
    expect(meta.tags).toContain("stl");
    expect(meta.sourceType).toBe("unknown");
    expect(meta.author).toBe("Unknown");
    expect(meta.license).toBe("Unknown");
  });
});

describe("standardized names, paths and validation", () => {
  it("builds standardized filenames and validates grid input", () => {
    const meta = makeDraft().metadata;
    expect(buildModelFilename(meta, "stl").filename).toBe("gf_bin_2x3_6u_custom-test-box.stl");
    expect(buildModelFilename({ ...meta, gridWidth: "", gridDepth: "" }, "stl").filename).toBe("gf_bin_6u_custom-test-box.stl");
    expect(buildModelFilename({ ...meta, gridDepth: "", gridHeight: "" }, "stl").errors).toContain(
      "Enter both grid width and depth, or leave both empty.",
    );
    expect(buildModelFilename({ ...meta, description: "" }, "stl").errors).toContain(
      "Description is required to build the filename.",
    );
    expect(buildModelFilename({ ...meta, version: "V1" }, "stl").filename).toContain("_v1.stl");
    expect(
      buildModelFilename({ ...meta, gridUnitMm: "50", gridWidth: "1", gridDepth: "2", gridHeight: "6", description: "label" }, "step").filename,
    ).toBe("gf_bin_50mm_1x2_6u_label.step");
    expect(
      buildModelFilename(
        { ...meta, type: "baseplate", gridUnitMm: "50", gridWidth: "15", gridDepth: "8", gridHeight: "", description: "standard", position: "A1" },
        "step",
      ).filename,
    ).toBe("gf_baseplate_50mm_15x8_standard_a1.step");
  });

  it("maps types/categories to repository folders", () => {
    expect(categoryFolder("bin", "standard")).toBe("bins/standard");
    expect(categoryFolder("bin", "custom")).toBe("bins/custom");
    expect(categoryFolder("baseplate", "standard")).toBe("baseplates/standard");
    expect(categoryFolder("baseplate", "modular", "My Drawer System")).toBe("baseplates/modular/my-drawer-system");
    expect(categoryFolder("baseplate", "modular", "")).toBeNull();
    expect(categoryFolder("accessory", "other")).toBe("accessories/other");
    expect(categoryFolder("insert", "dividers")).toBe("inserts/dividers");
    expect(categoryFolder("bin", "modular")).toBeNull();
  });

  it("assigns the next stable ID per type", () => {
    const ids = catalog.models.map((model) => model.id);
    const nextIdForPrefix = (prefix: string) => {
      const numbers = ids
        .filter((id) => id.startsWith(`${prefix}-`))
        .map((id) => Number(id.slice(prefix.length + 1)));
      const next = numbers.length > 0 ? Math.max(...numbers) + 1 : 1;
      return `${prefix}-${String(next).padStart(4, "0")}`;
    };
    expect(nextModelId("bin", ids)).toBe(nextIdForPrefix("GF-BIN"));
    expect(nextModelId("baseplate", ids)).toBe(nextIdForPrefix("GF-BASE"));
    expect(nextModelId("accessory", ids)).toBe(nextIdForPrefix("GF-ACC"));
    expect(nextModelId("insert", ids)).toBe(nextIdForPrefix("GF-INS"));
  });

  it("validates duplicate hashes, existing paths and metadata", () => {
    const draft = makeDraft();
    const id = nextFreeBinId();
    const validation = validateDraft({
      draft,
      id,
      catalog,
      existingPaths: new Set(["bins/custom/gf_bin_2x3_6u_custom-test-box.stl"]),
    });
    expect(validation.errors).toContain("Target path already exists in the repository: bins/custom/gf_bin_2x3_6u_custom-test-box.stl");

    const duplicate = makeDraft({ sha256: catalog.models[0].sha256! });
    const dupValidation = validateDraft({ draft: duplicate, id, catalog, existingPaths: new Set() });
    expect(dupValidation.errors.join(" ")).toContain("Exact duplicate of existing model GF-BIN-0001");

    const badUrl = makeDraft({ metadata: { ...draft.metadata, url: "ftp://example.com/file" } });
    const urlValidation = validateDraft({ draft: badUrl, id, catalog, existingPaths: new Set() });
    expect(urlValidation.errors.join(" ")).toContain("Original URL must start with http:// or https://");
  });

  it("builds an atomic commit plan with previews and updated catalog", async () => {
    const draft = makeDraft();
    const buffer = await draft.file.arrayBuffer();
    draft.sizeBytes = buffer.byteLength;
    draft.sha256 = await sha256Hex(buffer);
    const expectedId = nextFreeBinId();
    const expectedPreview = `assets/images/previews/${expectedId}.png`;
    const plan = prepareCommitPlan([draft], catalog, new Set());
    expect(plan.errors).toEqual([]);
    expect(plan.entries).toHaveLength(1);
    expect(plan.entries[0].id).toBe(expectedId);
    expect(plan.entries[0].files.stl).toBe("bins/custom/gf_bin_2x3_6u_custom-test-box.stl");
    expect(plan.entries[0].preview).toBe(expectedPreview);
    expect(plan.entries[0].sizeBytes).toBe(buffer.byteLength);
    expect(plan.entries[0].sha256).toBe(draft.sha256);
    expect(plan.entries[0].tags).toContain("custom");
    expect(plan.modelUploads).toHaveLength(1);
    expect(plan.previewUploads).toEqual([{ path: expectedPreview, bytes: draft.previewBytes }]);
    const parsed: Catalog = JSON.parse(plan.catalogJson);
    expect(parsed.models).toHaveLength(catalog.models.length + 1);
    expect(parsed.models[parsed.models.length - 1].id).toBe(expectedId);

    const duplicatePlan = prepareCommitPlan([draft, { ...draft, clientId: "test-2" }], catalog, new Set());
    expect(duplicatePlan.errors.join(" ")).toContain("same SHA-256");
  });

  it("round-trips base64 helpers and rejects oversized files", () => {
    const text = "Gridfinity – Test";
    expect(decodeBase64Utf8(encodeUtf8Base64(text))).toBe(text);
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes));
    const huge = makeDraft({ sizeBytes: 96 * 1024 * 1024 });
    const validation = validateDraft({ draft: huge, id: nextFreeBinId(), catalog, existingPaths: new Set() });
    expect(validation.errors.join(" ")).toContain("File exceeds 95 MB");
  });
});

describe("GitHub client helpers", () => {
  it("fetches repo and branch info via mocked API", async () => {
    const responses: Record<string, unknown> = {
      "/repos/test/repo": { full_name: "test/repo", default_branch: "main" },
      "/repos/test/repo/git/ref/heads/main": { object: { sha: "abc123" } },
      "/user": { login: "tester" },
    };
    const fakeFetch = (async (url: string) => {
      const apiPath = new URL(url).pathname;
      return new Response(JSON.stringify(responses[apiPath]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as unknown as typeof fetch;
    const info = await testGitHubConnection(
      { owner: "test", repo: "repo", branch: "main", token: "fake-token" },
      fakeFetch,
    );
    expect(info).toMatchObject({ repoFullName: "test/repo", branchSha: "abc123", login: "tester" });
  });

  it("surfaces GitHub API errors without exposing the token", async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ message: "Bad credentials" }), { status: 401 })) as unknown as typeof fetch;
    await expect(
      githubRequest({ token: "secret-token" }, "GET", "/user", undefined, fakeFetch),
    ).rejects.toBeInstanceOf(GitHubApiError);
    try {
      await githubRequest({ token: "secret-token" }, "GET", "/user", undefined, fakeFetch);
    } catch (error) {
      expect(String(error)).toContain("401");
      expect(String(error)).not.toContain("secret-token");
    }
  });
});
