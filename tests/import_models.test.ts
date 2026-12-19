import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
// @ts-ignore -- plain ESM CLI script without type declarations
import { abortPlan, applyPlan, commitPlan, scanModels } from "../scripts/import_models.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tempDirs: string[] = [];

afterEach(() => {
  for (const dir of tempDirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true });
});

function git(dir: string, args: string[]): string {
  const result = spawnSync("git", args, { cwd: dir, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr || result.stdout}`);
  }
  return result.stdout;
}

function makeBoxStl(width: number, depth: number, height: number, header = "test header"): Buffer {
  const triangles: number[][] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) => {
    triangles.push([...a, ...b, ...c], [...a, ...c, ...d]);
  };
  quad([0, 0, 0], [width, 0, 0], [width, depth, 0], [0, depth, 0]);
  quad([0, 0, height], [0, depth, height], [width, depth, height], [width, 0, height]);
  quad([0, 0, 0], [0, depth, 0], [0, depth, height], [0, 0, height]);
  quad([width, 0, 0], [width, 0, height], [width, depth, height], [width, depth, 0]);
  quad([0, 0, 0], [0, 0, height], [width, 0, height], [width, 0, 0]);
  quad([0, depth, 0], [width, depth, 0], [width, depth, height], [0, depth, height]);
  const buffer = Buffer.alloc(84 + triangles.length * 50);
  buffer.write(header.slice(0, 80), 0, "latin1");
  buffer.writeUInt32LE(triangles.length, 80);
  triangles.forEach((tri, index) => {
    const base = 84 + index * 50 + 12;
    for (let i = 0; i < 9; i += 1) buffer.writeFloatLE(tri[i], base + i * 4);
  });
  return buffer;
}

function makeAsciiObj(): Buffer {
  return Buffer.from("# test model\nv 0 0 0\nv 1 0 0\nv 0 1 0\nf 1 2 3\n", "utf8");
}

function createFixture(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gf-import-"));
  tempDirs.push(dir);
  fs.mkdirSync(path.join(dir, "public", "data"), { recursive: true });
  fs.mkdirSync(path.join(dir, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(dir, "sources"), { recursive: true });
  fs.mkdirSync(path.join(dir, "inbox"), { recursive: true });

  fs.writeFileSync(
    path.join(dir, "public", "data", "catalog.json"),
    JSON.stringify(
      {
        schemaVersion: "1.0.0",
        catalogName: "Gridfinity Collection",
        gridUnitMm: 42,
        models: [],
      },
      null,
      2,
    ) + "\n",
  );
  fs.writeFileSync(
    path.join(dir, "README.md"),
    [
      "# Fixture",
      "",
      "![Models](https://img.shields.io/badge/models-0-0f766e?style=flat-square)",
      "![Formats](https://img.shields.io/badge/formats-STL%20%7C%20STEP-0f766e?style=flat-square)",
      "",
      "A documented collection of **0 Gridfinity models** (0 STL, 0 STEP) for testing.",
      "",
      "- **Bins (0):** bins.",
      "- **Baseplates (0):** baseplates.",
      "- **Inserts (0):** inserts.",
      "- **Accessories (0):** accessories.",
      "",
      "## Models",
      "",
      "<!-- AUTO-GENERATED-CATALOG:START -->",
      "<!-- AUTO-GENERATED-CATALOG:END -->",
      "",
    ].join("\n"),
  );
  fs.writeFileSync(
    path.join(dir, "sources", "external-models.md"),
    [
      "# External Models and Sources",
      "",
      "| Model | Author | Platform | Original URL | License | Evidence / Notes |",
      "|---|---|---|---|---|---|",
      "",
      "## Notes",
      "",
      "- **Model count:** 0 model files (0 STL, 0 STEP) are listed above.",
      "",
    ].join("\n"),
  );
  fs.copyFileSync(path.join(ROOT, "scripts", "generate_catalog.py"), path.join(dir, "scripts", "generate_catalog.py"));
  fs.copyFileSync(
    path.join(ROOT, "scripts", "validate_webapp_catalog.py"),
    path.join(dir, "scripts", "validate_webapp_catalog.py"),
  );
  fs.writeFileSync(
    path.join(dir, "scripts", "generate_previews.mjs"),
    [
      'import fs from "node:fs";',
      'import path from "node:path";',
      'import { fileURLToPath } from "node:url";',
      'const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");',
      'const arg = process.argv.find((value) => value.startsWith("--only="));',
      "if (!arg) process.exit(1);",
      'fs.mkdirSync(path.join(root, "assets", "images", "previews"), { recursive: true });',
      'for (const id of arg.slice("--only=".length).split(",")) {',
      '  fs.writeFileSync(path.join(root, "assets", "images", "previews", `${id}.png`), `FAKEPNG-${id}`);',
      "}",
      "",
    ].join("\n"),
  );
  fs.writeFileSync(
    path.join(dir, "package.json"),
    JSON.stringify(
      { name: "fixture", private: true, version: "0.0.0", scripts: { test: "true", build: "true" } },
      null,
      2,
    ) + "\n",
  );
  fs.writeFileSync(path.join(dir, ".gitignore"), ".cache/\ninbox/\n");

  git(dir, ["init", "-b", "main"]);
  git(dir, ["config", "user.email", "test@example.com"]);
  git(dir, ["config", "user.name", "Test"]);
  git(dir, ["add", "-A"]);
  git(dir, ["commit", "-m", "init", "--quiet"]);
  return dir;
}

describe("local model import workflow", () => {
  it("scans, asks for review, applies overrides, updates docs/preview and aborts cleanly", () => {
    const root = createFixture();
    const originalReadme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    const originalSources = fs.readFileSync(path.join(root, "sources", "external-models.md"), "utf8");
    const originalCatalog = fs.readFileSync(path.join(root, "public", "data", "catalog.json"), "utf8");

    fs.writeFileSync(path.join(root, "inbox", "bauteil.stl"), makeBoxStl(83.5, 41.5, 42, "Fixture STL header"));

    const { plan } = scanModels(root);
    expect(plan.items).toHaveLength(1);
    const item = plan.items[0];
    expect(item.format).toBe("stl");
    expect(item.measured).toMatchObject({ widthMm: 83.5, depthMm: 41.5, heightMm: 42 });
    expect(item.metadata).toMatchObject({ type: "bin", category: "standard", gridWidth: "2", gridDepth: "1", gridHeight: "6" });
    expect(item.proposed.targetPath).toBe("bins/standard/gf_bin_2x1_6u_bauteil.stl");
    expect(item.proposed.id).toBe("GF-BIN-0001");
    expect(item.review).toEqual(expect.arrayContaining(["type", "category"]));
    expect(item.notes.join(" ")).toMatch(/Derived from measured geometry/);

    // Applying without answering the review fields must fail and leave the repo untouched.
    const blocked = applyPlan(root);
    expect(blocked.ok).toBe(false);
    expect(blocked.errors.join("\n")).toMatch(/needs review/);
    expect(fs.existsSync(path.join(root, "inbox", "bauteil.stl"))).toBe(true);
    expect(fs.existsSync(path.join(root, "bins", "standard", "gf_bin_2x1_6u_bauteil.stl"))).toBe(false);

    // Apply with explicit metadata overrides.
    fs.mkdirSync(path.join(root, ".cache"), { recursive: true });
    const metadataPath = path.join(root, ".cache", "import-metadata.json");
    fs.writeFileSync(
      metadataPath,
      JSON.stringify(
        {
          "inbox/bauteil.stl": {
            type: "bin",
            category: "custom",
            description: "Desk tray",
          },
        },
        null,
        2,
      ),
    );
    const applied = applyPlan(root, { metadataPath });
    expect(applied.errors).toEqual([]);
    expect(applied.ok).toBe(true);

    const targetRel = "bins/custom/gf_bin_2x1_6u_desk-tray.stl";
    const targetAbs = path.join(root, targetRel);
    expect(fs.existsSync(targetAbs)).toBe(true);
    expect(fs.existsSync(path.join(root, "inbox", "bauteil.stl"))).toBe(false);

    const catalog = JSON.parse(fs.readFileSync(path.join(root, "public", "data", "catalog.json"), "utf8"));
    expect(catalog.models).toHaveLength(1);
    expect(catalog.models[0]).toMatchObject({
      id: "GF-BIN-0001",
      name: "Desk Tray 2×1 6U",
      type: "bin",
      category: "custom",
      description: "Desk tray",
      grid: { width: 2, depth: 1, height: 6 },
      formats: ["stl"],
      files: { stl: targetRel },
      preview: "assets/images/previews/GF-BIN-0001.png",
      version: null,
    });
    expect(catalog.models[0].source).toMatchObject({
      type: "unknown",
      author: "Unknown",
      platform: "Unknown",
      url: null,
      license: "Unknown",
    });
    expect(fs.existsSync(path.join(root, "assets", "images", "previews", "GF-BIN-0001.png"))).toBe(true);

    const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
    expect(readme).toContain("badge/models-1-0f766e");
    expect(readme).toContain("badge/formats-STL-0f766e");
    expect(readme).toContain("A documented collection of **1 Gridfinity models** (1 STL)");
    expect(readme).toContain("- **Bins (1):**");
    expect(readme).toContain("gf_bin_2x1_6u_desk-tray.stl");

    const sources = fs.readFileSync(path.join(root, "sources", "external-models.md"), "utf8");
    expect(sources).toContain("[gf_bin_2x1_6u_desk-tray.stl](../bins/custom/gf_bin_2x1_6u_desk-tray.stl)");
    expect(sources).toContain("No author or source recorded.");
    expect(sources).toContain('Binary STL header: "Fixture STL header".');
    expect(sources).toContain("- **Model count:** 1 model file (1 STL) is listed above.");

    // Abort restores source file, preview, catalog/README/sources.
    const aborted = abortPlan(root);
    expect(aborted.ok).toBe(true);
    expect(fs.existsSync(path.join(root, "inbox", "bauteil.stl"))).toBe(true);
    expect(fs.existsSync(targetAbs)).toBe(false);
    expect(fs.existsSync(path.join(root, "assets", "images", "previews", "GF-BIN-0001.png"))).toBe(false);
    expect(fs.readFileSync(path.join(root, "README.md"), "utf8")).toBe(originalReadme);
    expect(fs.readFileSync(path.join(root, "sources", "external-models.md"), "utf8")).toBe(originalSources);
    expect(fs.readFileSync(path.join(root, "public", "data", "catalog.json"), "utf8")).toBe(originalCatalog);
    expect(git(root, ["diff", "--name-only"]).trim()).toBe("");
  });

  it("supports --accept-suggested and handles new files dropped directly in a category folder", () => {
    const root = createFixture();
    fs.mkdirSync(path.join(root, "bins", "standard"), { recursive: true });
    fs.writeFileSync(path.join(root, "bins", "standard", "neu.obj"), makeAsciiObj());

    const { plan } = scanModels(root);
    expect(plan.items).toHaveLength(1);
    expect(plan.items[0].sourcePath).toBe("bins/standard/neu.obj");
    expect(plan.items[0].format).toBe("obj");
    expect(plan.items[0].proposed.previewSupported).toBe(false);

    const applied = applyPlan(root, {
      acceptSuggested: true,
      metadata: {
        "bins/standard/neu.obj": { type: "bin", category: "standard", description: "neu" },
      },
    });
    expect(applied.errors).toEqual([]);
    expect(applied.ok).toBe(true);
    expect(applied.warnings.join(" ")).toMatch(/unsupported format|not supported/i);

    const targetRel = "bins/standard/gf_bin_neu.obj";
    expect(fs.existsSync(path.join(root, targetRel))).toBe(true);
    expect(fs.existsSync(path.join(root, "bins", "standard", "neu.obj"))).toBe(false);
    const catalog = JSON.parse(fs.readFileSync(path.join(root, "public", "data", "catalog.json"), "utf8"));
    expect(catalog.models[0]).toMatchObject({
      id: "GF-BIN-0001",
      files: { obj: targetRel },
      formats: ["obj"],
      preview: null,
    });
    expect(fs.existsSync(path.join(root, "assets", "images", "previews", "GF-BIN-0001.png"))).toBe(false);

    const aborted = abortPlan(root);
    expect(aborted.ok).toBe(true);
    expect(fs.existsSync(path.join(root, "bins", "standard", "neu.obj"))).toBe(true);
    expect(fs.existsSync(path.join(root, targetRel))).toBe(false);
  });

  it("blocks exact duplicates inside a batch and against the existing catalog", () => {
    const root = createFixture();
    const stl = makeBoxStl(83.5, 41.5, 42);
    fs.writeFileSync(path.join(root, "inbox", "2x3-bin-first.stl"), stl);
    fs.writeFileSync(path.join(root, "inbox", "2x3-bin-copy.stl"), stl);

    const { plan } = scanModels(root);
    expect(plan.items).toHaveLength(2);
    const errors = plan.items.flatMap((item: { issues: Array<{ severity: string; message: string }> }) =>
      item.issues.filter((issue) => issue.severity === "error").map((issue) => issue.message),
    );
    expect(errors.join("\n")).toMatch(/in this batch/);

    const blocked = applyPlan(root, { acceptSuggested: true });
    expect(blocked.ok).toBe(false);
    expect(blocked.errors.join("\n")).toMatch(/Duplicate|duplicate/);
    expect(fs.existsSync(path.join(root, "bins", "standard", "gf_bin_2x3_bin-first.stl"))).toBe(false);
    expect(fs.existsSync(path.join(root, "inbox", "2x3-bin-first.stl"))).toBe(true);

    // Clean batch: apply + commit one model, then re-drop a copy to test catalog duplicate detection.
    fs.rmSync(path.join(root, "inbox", "2x3-bin-copy.stl"));
    const scanSingle = scanModels(root);
    expect(scanSingle.plan.items).toHaveLength(1);
    const applied = applyPlan(root, { acceptSuggested: true });
    expect(applied.ok).toBe(true);
    const committed = commitPlan(root, { approve: true, noPush: true });
    expect(committed.ok).toBe(true);

    fs.writeFileSync(path.join(root, "inbox", "2x3-bin-duplicate.stl"), stl);
    const rescan = scanModels(root);
    expect(rescan.plan.items).toHaveLength(1);
    const duplicateErrors = rescan.plan.items[0].issues.map((issue: { message: string }) => issue.message).join("\n");
    expect(duplicateErrors).toMatch(/Exact duplicate of existing model GF-BIN-0001/);
  });

  it("requires explicit approval and commits only the imported files", () => {
    const root = createFixture();
    fs.writeFileSync(path.join(root, "inbox", "2x3-bin.stl"), makeBoxStl(83.5, 125.5, 42, "Second fixture"));

    const { plan } = scanModels(root);
    expect(plan.items[0].metadata).toMatchObject({ type: "bin", category: "standard", gridWidth: "2", gridDepth: "3", gridHeight: "6" });
    expect(plan.items[0].review).toEqual([]);

    const applied = applyPlan(root);
    expect(applied.ok).toBe(true);

    const unapproved = commitPlan(root, {});
    expect(unapproved.ok).toBe(false);
    expect(unapproved.errors.join("\n")).toMatch(/approval/i);
    expect(git(root, ["log", "--oneline", "-1"]).trim()).toMatch(/init$/);

    const committed = commitPlan(root, { approve: true, noPush: true });
    expect(committed.errors).toEqual([]);
    expect(committed.ok).toBe(true);
    expect(committed.pushed).toBe(false);
    expect(committed.summary.join("\n")).toMatch(/Committed/);
    expect(git(root, ["log", "--oneline", "-1"])).toContain("feat: add 1 model (GF-BIN-0001)");
    const committedFiles = git(root, ["show", "--name-only", "--pretty=format:", "HEAD"]).trim().split("\n").filter(Boolean);
    expect(committedFiles).toEqual(
      expect.arrayContaining([
        "public/data/catalog.json",
        "README.md",
        "sources/external-models.md",
        "bins/standard/gf_bin_2x3_6u_bin.stl",
        "assets/images/previews/GF-BIN-0001.png",
      ]),
    );
    expect(git(root, ["status", "--porcelain"]).trim()).toBe("");
    expect(fs.existsSync(path.join(root, ".cache", "import-backup"))).toBe(false);
  });

  it("attaches a matching tool photo from inbox and rolls it back on abort", () => {
    const root = createFixture();
    fs.writeFileSync(path.join(root, "inbox", "2x3-bin.stl"), makeBoxStl(83.5, 125.5, 42));
    const photoBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0xff, 0xd9]);
    fs.writeFileSync(path.join(root, "inbox", "tool-photo.jpg"), photoBytes);

    const { plan } = scanModels(root);
    expect(plan.items).toHaveLength(1);
    const applied = applyPlan(root, {
      metadata: {
        "inbox/2x3-bin.stl": {
          type: "bin",
          category: "specialized",
          description: "Fixture tool holder",
          toolPhoto: "inbox/tool-photo.jpg",
          toolPhotoLabel: "Fixture tool",
        },
      },
    });
    expect(applied.errors).toEqual([]);
    expect(applied.ok).toBe(true);

    const photoRel = "assets/images/tool-photos/GF-BIN-0001.jpg";
    expect(fs.existsSync(path.join(root, photoRel))).toBe(true);
    expect(fs.readFileSync(path.join(root, photoRel))).toEqual(photoBytes);
    expect(fs.existsSync(path.join(root, "inbox", "tool-photo.jpg"))).toBe(false);

    const catalog = JSON.parse(fs.readFileSync(path.join(root, "public", "data", "catalog.json"), "utf8"));
    expect(catalog.models[0].relatedFiles).toEqual([
      {
        label: "Fixture tool",
        path: photoRel,
        format: "jpg",
        kind: "tool-photo",
      },
    ]);

    const aborted = abortPlan(root);
    expect(aborted.ok).toBe(true);
    expect(fs.existsSync(path.join(root, photoRel))).toBe(false);
    expect(fs.existsSync(path.join(root, "inbox", "tool-photo.jpg"))).toBe(true);
    expect(fs.readFileSync(path.join(root, "inbox", "tool-photo.jpg"))).toEqual(photoBytes);
  });
});
