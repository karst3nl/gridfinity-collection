#!/usr/bin/env node
/**
 * Local maintainer workflow for importing new model files.
 *
 * Scans new files from inbox/ (or untracked model files in the category folders),
 * derives standardized filenames and metadata, creates catalog entries and
 * previews, updates docs/README, and commits + pushes after explicit approval.
 *
 * Usage:
 *   node scripts/import_models.mjs scan [--from <path>]... [--json]
 *   node scripts/import_models.mjs apply [--metadata <file>] [--accept-suggested]
 *   node scripts/import_models.mjs abort
 *   node scripts/import_models.mjs commit --approve [--message <msg>] [--no-push]
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import {
  CATEGORY_OPTIONS,
  SUPPORTED_IMPORT_FORMATS,
  buildCatalogEntry,
  buildModelFilename,
  categoryFolder,
  defaultTags,
  formatFromFileName,
  formatModelNumber,
  gridValuesFromInput,
  nextModelId,
  parseFilenameHints,
  parseStlGeometry,
  scanStepText,
  slugify,
  suggestMetadataFromScan,
  titleCaseFromSlug,
} from "../src/lib/modelImport.ts";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = path.resolve(SCRIPT_DIR, "..");

const CATALOG_REL = "public/data/catalog.json";
const SOURCES_REL = "sources/external-models.md";
const README_REL = "README.md";
const PLAN_REL = ".cache/import-plan.json";
const BACKUP_REL = ".cache/import-backup";

const MODEL_DIRS = ["bins", "baseplates", "inserts", "accessories", "unclassified"];
const MODEL_EXTENSIONS = new Set(Object.keys(SUPPORTED_IMPORT_FORMATS).map((ext) => `.${ext}`));
const PREVIEW_FORMATS = new Set(["stl", "step"]);
const MAX_FILE_SIZE = 95 * 1024 * 1024;
const TOOL_PHOTO_DIR = "assets/images/tool-photos";
const TOOL_PHOTO_EXTENSIONS = new Set([".jpg", ".jpeg", ".png", ".webp"]);

const METADATA_FIELDS = [
  "name",
  "type",
  "category",
  "projectFolder",
  "description",
  "gridUnitMm",
  "gridWidth",
  "gridDepth",
  "gridHeight",
  "position",
  "version",
  "tags",
  "sourceType",
  "author",
  "platform",
  "url",
  "license",
  "changes",
  "notes",
  "toolPhoto",
  "toolPhotoLabel",
];
const ALLOWED_SOURCE_TYPES = new Set(["custom", "external", "unknown"]);
const BACKUP_FILES = [CATALOG_REL, SOURCES_REL, README_REL];

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function toPosix(value) {
  return value.split(path.sep).join("/");
}

function sha256Bytes(bytes) {
  return crypto.createHash("sha256").update(bytes).digest("hex");
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readCatalog(rootDir) {
  const catalogPath = path.join(rootDir, CATALOG_REL);
  if (!fs.existsSync(catalogPath)) {
    throw new Error(`Catalog not found: ${CATALOG_REL}`);
  }
  return JSON.parse(fs.readFileSync(catalogPath, "utf8"));
}

function writeCatalog(rootDir, catalog) {
  const catalogPath = path.join(rootDir, CATALOG_REL);
  ensureDir(path.dirname(catalogPath));
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2) + "\n");
}

function planPath(rootDir) {
  return path.join(rootDir, PLAN_REL);
}

function backupDir(rootDir) {
  return path.join(rootDir, BACKUP_REL);
}

function readPlan(rootDir) {
  const filePath = planPath(rootDir);
  if (!fs.existsSync(filePath)) {
    throw new Error("No import plan found (.cache/import-plan.json). Run scan first.");
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writePlan(rootDir, plan) {
  const filePath = planPath(rootDir);
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(plan, null, 2) + "\n");
}

function relativeIfInside(rootDir, absolutePath) {
  const rel = path.relative(rootDir, absolutePath);
  if (!rel || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return toPosix(rel);
}

function resolveSourceAbs(rootDir, item) {
  return path.isAbsolute(item.sourcePath)
    ? item.sourcePath
    : path.join(rootDir, item.sourcePath);
}

function moveFile(sourceAbs, targetAbs) {
  ensureDir(path.dirname(targetAbs));
  try {
    fs.renameSync(sourceAbs, targetAbs);
  } catch (error) {
    if (error && error.code === "EXDEV") {
      fs.copyFileSync(sourceAbs, targetAbs);
      fs.unlinkSync(sourceAbs);
    } else {
      throw error;
    }
  }
}

function removeDirIfEmpty(dirPath) {
  try {
    if (fs.existsSync(dirPath) && fs.readdirSync(dirPath).length === 0) {
      fs.rmdirSync(dirPath);
    }
  } catch {
    // best effort only
  }
}

function escapeCell(value) {
  return String(value ?? "")
    .replace(/\r?\n/g, " ")
    .replace(/\|/g, "\\|");
}

function runCommand(command, args, options = {}) {
  return spawnSync(command, args, {
    cwd: options.cwd,
    encoding: "utf8",
    timeout: options.timeout ?? 300000,
    env: { ...process.env, ...(options.env ?? {}) },
  });
}

function pythonCommand() {
  return process.env.PYTHON || "python3";
}

function formatBytesHuman(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ---------------------------------------------------------------------------
// Candidate discovery
// ---------------------------------------------------------------------------

function walkSupportedFiles(dirPath, { recursive = true } = {}) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;
  const entries = fs.readdirSync(dirPath, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      if (recursive) results.push(...walkSupportedFiles(full, { recursive: true }));
      continue;
    }
    if (!entry.isFile()) continue;
    if (MODEL_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) results.push(full);
  }
  return results;
}

function catalogReferencedFilePaths(catalog) {
  const paths = new Set();
  for (const model of catalog.models ?? []) {
    for (const filePath of Object.values(model.files ?? {})) {
      if (typeof filePath === "string") paths.add(filePath);
    }
  }
  return paths;
}

function collectExistingPaths(catalog) {
  const paths = new Set();
  for (const model of catalog.models ?? []) {
    for (const filePath of Object.values(model.files ?? {})) {
      if (typeof filePath === "string") paths.add(filePath);
    }
    for (const related of model.relatedFiles ?? []) {
      if (related && typeof related.path === "string") paths.add(related.path);
    }
    if (typeof model.preview === "string") paths.add(model.preview);
  }
  return paths;
}

function findCandidateFiles(rootDir, catalog, opts = {}) {
  const candidates = [];
  const seen = new Set();
  const add = (absolutePath) => {
    const resolved = path.resolve(absolutePath);
    if (seen.has(resolved)) return;
    seen.add(resolved);
    candidates.push(resolved);
  };

  const fromList = Array.isArray(opts.from) ? opts.from : [];
  if (fromList.length > 0) {
    for (const rawPath of fromList) {
      const absolute = path.isAbsolute(rawPath) ? rawPath : path.resolve(rootDir, rawPath);
      if (!fs.existsSync(absolute)) throw new Error(`Path not found: ${rawPath}`);
      const stat = fs.statSync(absolute);
      if (stat.isDirectory()) {
        for (const file of walkSupportedFiles(absolute, { recursive: true })) add(file);
      } else if (stat.isFile()) {
        const ext = path.extname(absolute).toLowerCase();
        if (!MODEL_EXTENSIONS.has(ext)) {
          throw new Error(`Unsupported model extension: ${rawPath}`);
        }
        add(absolute);
      }
    }
  } else {
    for (const file of walkSupportedFiles(path.join(rootDir, "inbox"), { recursive: true })) add(file);
    const referenced = catalogReferencedFilePaths(catalog);
    for (const dir of MODEL_DIRS) {
      for (const file of walkSupportedFiles(path.join(rootDir, dir), { recursive: true })) {
        const rel = relativeIfInside(rootDir, file);
        if (rel && referenced.has(rel)) continue;
        add(file);
      }
    }
  }
  return candidates.sort((a, b) => {
    const ra = relativeIfInside(rootDir, a) ?? a;
    const rb = relativeIfInside(rootDir, b) ?? b;
    return ra.localeCompare(rb);
  });
}

// ---------------------------------------------------------------------------
// Scanning and metadata suggestion
// ---------------------------------------------------------------------------

function hasExplicitTypeCue(haystack) {
  const text = haystack.toLowerCase();
  return (
    /(accessor|zubeh(?:ö|oe)r|clip|magnet|strap)/.test(text) ||
    /(baseplate|base[- ]?plate|grundplatte|basisplatte|platte|plate|padded)/.test(text) ||
    /(insert|divider|teiler|einsatz|separator)/.test(text) ||
    /(bin|box|beh(?:ä|ae)lter|container|tray|schale|organizer|holder|halter|rundschale)/.test(text)
  );
}

function isBinaryStl(bytes) {
  if (bytes.length < 84) return false;
  const triangles = bytes.readUInt32LE(80);
  return triangles > 0 && 84 + triangles * 50 === bytes.length;
}

function readStlHeader(bytes) {
  if (!isBinaryStl(bytes)) return "";
  return bytes
    .subarray(0, 80)
    .toString("latin1")
    .replace(/\0/g, "")
    .trim();
}

function detectStepExporter(text) {
  const head = text.slice(0, 12000);
  const names = [];
  if (/Open CASCADE/i.test(head)) names.push("Open CASCADE");
  if (/ST-DEVELOPER/i.test(head)) names.push("ST-DEVELOPER");
  if (/Autodesk Translation Framework/i.test(head)) names.push("Autodesk Translation Framework");
  return names.join(" / ");
}

function scanStl(bytes, buffer) {
  const geometry = parseStlGeometry(buffer);
  const binary = isBinaryStl(bytes);
  return {
    measured: {
      widthMm: geometry.bbox.widthMm,
      depthMm: geometry.bbox.depthMm,
      heightMm: geometry.bbox.heightMm,
      method: "STL mesh bounding box (measured)",
      source: "stl_mesh",
    },
    productNames: [],
    scanInfo: {
      kind: "stl",
      binary,
      header: binary ? readStlHeader(bytes) : "",
      triangles: geometry.triangles,
      bbox: geometry.bbox,
    },
  };
}

function scanStep(bytes) {
  const text = new TextDecoder().decode(bytes);
  const scan = scanStepText(text);
  const measured = scan.bbox
    ? {
        widthMm: scan.bbox.widthMm,
        depthMm: scan.bbox.depthMm,
        heightMm: scan.bbox.heightMm,
        method: "Approximate STEP point extent",
        source: "step_points",
      }
    : null;
  return {
    measured,
    productNames: scan.productNames,
    scanInfo: {
      kind: "step",
      exporter: detectStepExporter(text),
      productNames: scan.productNames,
      bbox: scan.bbox,
    },
  };
}

function reviewTypeAndCategory(fileName, hints, productNames) {
  const review = [];
  const reviewReasons = {};
  const haystack = `${fileName} ${hints.descriptionSlug}`;
  if (!hasExplicitTypeCue(haystack)) {
    review.push("type", "category");
    reviewReasons.type = "No clear model-type keyword in the filename; defaulted to bin.";
    reviewReasons.category = "No clear category keyword in the filename; defaulted to standard.";
  }
  if (hints.descriptionSlug === "model") {
    review.push("description");
    reviewReasons.description =
      productNames.length > 0
        ? `Filename has no description tokens; inferred from embedded product name "${productNames[0]}".`
        : "Filename has no descriptive tokens; description fell back to 'model'.";
  }
  return { review, reviewReasons };
}

export function scanModels(rootDir, opts = {}) {
  const root = path.resolve(rootDir);
  if (fs.existsSync(planPath(root))) {
    try {
      const previous = readPlan(root);
      if (previous.status === "applied") {
        throw new Error(
          "There is an applied but uncommitted import in .cache/import-plan.json. Run commit or abort before scanning again.",
        );
      }
    } catch (error) {
      if (error instanceof Error && error.message.includes("applied but uncommitted")) throw error;
    }
  }

  const catalog = readCatalog(root);
  const candidates = findCandidateFiles(root, catalog, opts);
  const existingIds = catalog.models.map((model) => model.id);
  const catalogHashes = new Map();
  for (const model of catalog.models) {
    if (typeof model.sha256 === "string" && !catalogHashes.has(model.sha256)) catalogHashes.set(model.sha256, model);
  }
  const existingPaths = collectExistingPaths(catalog);

  const plan = {
    version: 1,
    createdAt: new Date().toISOString(),
    status: "scanned",
    items: [],
    warnings: [],
  };

  const batchHashes = new Map();
  const reservedPaths = new Map();
  const countsByType = {};

  for (const sourceAbs of candidates) {
    const rel = relativeIfInside(root, sourceAbs);
    const sourcePath = rel ?? sourceAbs;
    const sourceName = path.basename(sourceAbs);
    const sourceInsideRepo = rel !== null;
    const issues = [];

    let item = {
      sourcePath,
      sourceName,
      sourceInsideRepo,
      format: null,
      extension: null,
      sizeBytes: null,
      sha256: null,
      measured: null,
      scan: {},
      hints: null,
      metadata: null,
      proposed: null,
      review: [],
      reviewReasons: {},
      notes: [],
      issues,
    };

    try {
      const bytes = fs.readFileSync(sourceAbs);
      item.sizeBytes = bytes.length;
      if (bytes.length === 0) {
        item.fatalError = "File is empty.";
        issues.push({ severity: "error", message: item.fatalError });
        plan.items.push(item);
        continue;
      }
      const formatInfo = formatFromFileName(sourceName);
      if (!formatInfo) {
        item.fatalError = `Unsupported model format: ${sourceName}`;
        issues.push({ severity: "error", message: item.fatalError });
        plan.items.push(item);
        continue;
      }
      item.format = formatInfo.format;
      item.extension = formatInfo.extension;
      const sha256 = sha256Bytes(bytes);
      item.sha256 = sha256;
      item.sourceHint = `${formatInfo.format.toUpperCase()} · ${formatBytesHuman(bytes.length)} · sha256 ${sha256.slice(0, 12)}…`;

      const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
      let scanResult = { measured: null, productNames: [], scanInfo: {} };
      if (formatInfo.format === "stl") {
        scanResult = scanStl(bytes, buffer);
      } else if (formatInfo.format === "step") {
        scanResult = scanStep(bytes);
      }
      item.measured = scanResult.measured;
      item.scan = scanResult.scanInfo;

      const hints = parseFilenameHints(sourceName);
      item.hints = {
        width: hints.width,
        depth: hints.depth,
        height: hints.height,
        version: hints.version,
        descriptionSlug: hints.descriptionSlug,
      };

      const metadata = suggestMetadataFromScan({
        fileName: sourceName,
        format: formatInfo.format,
        measured: scanResult.measured,
        productNames: scanResult.productNames,
      });
      item.metadata = metadata;

      const { review, reviewReasons } = reviewTypeAndCategory(sourceName, hints, scanResult.productNames);
      // A guessed type/category from a filename with a keyword is fine; only flag when no cue matched.
      item.review = [...review];
      item.reviewReasons = { ...reviewReasons };
      if (metadata.type === "baseplate" && metadata.category === "modular") {
        item.review.push("projectFolder");
        item.reviewReasons.projectFolder =
          "Modular baseplate detected; provide projectFolder (existing or new slug) under baseplates/modular/.";
      }

      if (scanResult.measured) {
        const derived = [];
        if (hints.width === null && metadata.gridWidth) derived.push(`grid width ${metadata.gridWidth}`);
        if (hints.depth === null && metadata.gridDepth) derived.push(`grid depth ${metadata.gridDepth}`);
        if (hints.height === null && metadata.gridHeight) derived.push(`height ${metadata.gridHeight}U`);
        if (derived.length > 0) {
          item.notes.push(
            `Derived from measured geometry (${item.measured.widthMm} × ${item.measured.depthMm} × ${item.measured.heightMm} mm): ${derived.join(", ")}.`,
          );
        }
        if (!metadata.gridWidth || !metadata.gridDepth) {
          item.notes.push(
            `Measured footprint (${item.measured.widthMm} × ${item.measured.depthMm} mm) did not map cleanly to whole grid cells; grid omitted.`,
          );
        }
        if (!metadata.gridHeight && item.format === "stl") {
          item.notes.push(
            `Measured height (${item.measured.heightMm} mm) did not map cleanly to a height unit; height omitted.`,
          );
        }
      }
      if (!PREVIEW_FORMATS.has(formatInfo.format)) {
        item.notes.push(`Preview generation is not supported for .${item.extension}; the web app shows a placeholder.`);
      }

      const filenameResult = buildModelFilename(metadata, item.extension);
      const folder = categoryFolder(metadata.type, metadata.category, metadata.projectFolder);
      const targetPath = folder && filenameResult.errors.length === 0 ? `${folder}/${filenameResult.filename}` : null;

      if (filenameResult.errors.length > 0) {
        for (const message of filenameResult.errors) issues.push({ severity: "error", message });
      }
      if (!folder) {
        issues.push({
          severity: "error",
          message:
            metadata.type === "baseplate" && metadata.category === "modular"
              ? "Project folder is required for modular baseplates."
              : `Invalid type/category combination: ${metadata.type}/${metadata.category}.`,
        });
      }

      const existingDuplicate = catalogHashes.get(sha256);
      if (existingDuplicate) {
        issues.push({
          severity: "error",
          message: `Exact duplicate of existing model ${existingDuplicate.id} (${existingDuplicate.name}) — identical SHA-256.`,
        });
      }
      if (batchHashes.has(sha256)) {
        issues.push({
          severity: "error",
          message: `Duplicate of ${batchHashes.get(sha256)} in this batch (identical SHA-256).`,
        });
      } else {
        batchHashes.set(sha256, sourcePath);
      }
      if (bytes.length > MAX_FILE_SIZE) {
        issues.push({ severity: "error", message: "File exceeds 95 MB (GitHub single-file commit limit consideration)." });
      }

      if (targetPath) {
        if (reservedPaths.has(targetPath)) {
          issues.push({
            severity: "error",
            message: `Target path ${targetPath} is already used by ${reservedPaths.get(targetPath)} in this batch.`,
          });
        } else {
          reservedPaths.set(targetPath, sourcePath);
        }
        if (existingPaths.has(targetPath) || fs.existsSync(path.join(root, targetPath))) {
          issues.push({ severity: "error", message: `Target path already exists in the repository: ${targetPath}` });
        }
      }

      const offset = countsByType[metadata.type] ?? 0;
      const proposedId = CATEGORY_OPTIONS[metadata.type]
        ? nextModelId(metadata.type, existingIds, offset)
        : null;
      if (CATEGORY_OPTIONS[metadata.type]) countsByType[metadata.type] = offset + 1;

      item.proposed = {
        id: proposedId,
        folder,
        filename: filenameResult.filename,
        targetPath,
        previewSupported: PREVIEW_FORMATS.has(formatInfo.format),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      item.fatalError = message;
      issues.push({ severity: "error", message });
    }
    plan.items.push(item);
  }

  writePlan(root, plan);
  return { plan, planPath: PLAN_REL };
}

// ---------------------------------------------------------------------------
// Metadata overrides and validation for apply
// ---------------------------------------------------------------------------

function parseMetadataInput(rootDir, opts) {
  let data = opts.metadata ?? null;
  if (opts.metadataPath) {
    const metadataPath = path.isAbsolute(opts.metadataPath)
      ? opts.metadataPath
      : path.resolve(rootDir, opts.metadataPath);
    if (!fs.existsSync(metadataPath)) throw new Error(`Metadata file not found: ${opts.metadataPath}`);
    try {
      data = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
    } catch (error) {
      throw new Error(`Invalid metadata JSON (${opts.metadataPath}): ${error instanceof Error ? error.message : error}`);
    }
  }
  if (data === null || data === undefined) return [];
  if (typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Metadata overrides must be a JSON object keyed by source file (or { items: [...] }).");
  }

  const entries = [];
  if (Array.isArray(data.items)) {
    for (const entry of data.items) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error("Each entry in metadata.items must be an object.");
      }
      const key = entry.source ?? entry.sourcePath ?? entry.fileName ?? entry.file;
      if (!key || typeof key !== "string") throw new Error("Each metadata.items entry needs a source/fileName.");
      let overrides = entry.metadata;
      if (!overrides) {
        overrides = Object.fromEntries(
          Object.entries(entry).filter(([k]) => !["source", "sourcePath", "fileName", "file", "metadata"].includes(k)),
        );
      }
      entries.push({ key: normalizeOverrideKey(key), overrides });
    }
  } else {
    for (const [key, value] of Object.entries(data)) {
      if (key.startsWith("_")) continue;
      entries.push({ key: normalizeOverrideKey(key), overrides: value });
    }
  }

  for (const entry of entries) {
    if (!entry.overrides || typeof entry.overrides !== "object" || Array.isArray(entry.overrides)) {
      throw new Error(`Metadata overrides for ${entry.key} must be an object.`);
    }
    for (const field of Object.keys(entry.overrides)) {
      if (!METADATA_FIELDS.includes(field)) {
        throw new Error(`Unknown metadata field "${field}" for ${entry.key}. Allowed: ${METADATA_FIELDS.join(", ")}`);
      }
    }
  }
  return entries;
}

function normalizeOverrideKey(key) {
  return key.replace(/^\.\//, "").trim();
}

function normalizeOverrideValue(field, value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "number") return formatModelNumber(value);
  if (typeof value === "string") {
    return ["description", "notes"].includes(field) ? value.trim() : value.trim();
  }
  throw new Error(`Metadata field "${field}" must be a string, number or null.`);
}

function applyMetadataOverrides(baseMeta, overrides) {
  const merged = { ...baseMeta };
  const overrideKeys = new Set();
  for (const [field, value] of Object.entries(overrides ?? {})) {
    if (!METADATA_FIELDS.includes(field)) throw new Error(`Unknown metadata field "${field}".`);
    merged[field] = normalizeOverrideValue(field, value);
    overrideKeys.add(field);
  }
  for (const field of METADATA_FIELDS) {
    if (merged[field] === undefined || merged[field] === null) merged[field] = "";
    if (typeof merged[field] !== "string") merged[field] = String(merged[field]);
    if (field !== "notes" && field !== "description") merged[field] = merged[field].trim();
  }

  const deriveName =
    !overrideKeys.has("name") &&
    ["description", "type", "category", "gridWidth", "gridDepth", "gridHeight"].some((k) => overrideKeys.has(k));
  if (deriveName) {
    const baseName = titleCaseFromSlug(slugify(merged.description)) || merged.name.trim() || "Model";
    const parts = [baseName];
    const grid = gridValuesFromInput(merged);
    if (!grid.errors.length && grid.width !== null && grid.depth !== null) {
      parts.push(`${formatModelNumber(grid.width)}×${formatModelNumber(grid.depth)}`);
    }
    if (!grid.errors.length && grid.height !== null) parts.push(`${formatModelNumber(grid.height)}U`);
    merged.name = parts.join(" ");
  }

  const deriveTags =
    !overrideKeys.has("tags") &&
    ["description", "type", "category", "gridUnitMm", "gridHeight", "version"].some((k) => overrideKeys.has(k));
  if (deriveTags) {
    merged.tags = defaultTags(merged, merged.formatForTags ?? baseMeta.formatForTags ?? "stl");
  }
  return { metadata: merged, overrideKeys };
}

function unresolvedReview(item, metadata, overrideKeys, acceptSuggested) {
  if (acceptSuggested) return [];
  const remaining = [];
  for (const field of item.review ?? []) {
    if (field === "type" || field === "category") {
      if (!(overrideKeys.has("type") || overrideKeys.has("category"))) remaining.push(field);
    } else if (field === "description") {
      if (!overrideKeys.has("description")) remaining.push(field);
    } else if (field === "projectFolder") {
      const stillModular = metadata.type === "baseplate" && metadata.category === "modular";
      if (stillModular && !overrideKeys.has("projectFolder") && !overrideKeys.has("category") && !overrideKeys.has("type")) {
        remaining.push(field);
      }
    } else if (!overrideKeys.has(field)) {
      remaining.push(field);
    }
  }
  return remaining;
}

function prepareFinalItems(rootDir, plan, opts) {
  const errors = [];
  const warnings = [];
  const catalog = readCatalog(rootDir);
  const existingPaths = collectExistingPaths(catalog);
  const existingHashes = new Map();
  for (const model of catalog.models) {
    if (typeof model.sha256 === "string" && !existingHashes.has(model.sha256)) existingHashes.set(model.sha256, model);
  }
  const existingIds = catalog.models.map((model) => model.id);

  for (const requiredRel of [SOURCES_REL, README_REL]) {
    if (!fs.existsSync(path.join(rootDir, requiredRel))) {
      errors.push(`Required repository file is missing: ${requiredRel}`);
    }
  }

  let overrideEntries;
  try {
    overrideEntries = parseMetadataInput(rootDir, opts);
  } catch (error) {
    return { errors: [error instanceof Error ? error.message : String(error)], warnings, finalized: [] };
  }
  const matchedOverrideIndexes = new Set();

  const finalized = [];
  const batchHashes = new Map();
  const reservedPaths = new Map();
  const typeOffsets = {};

  if (!Array.isArray(plan.items) || plan.items.length === 0) {
    errors.push("Plan contains no model files. Copy new models into inbox/ and run scan again.");
    return { errors, warnings, finalized };
  }

  for (const item of plan.items) {
    const label = item.sourcePath;
    if (item.fatalError) {
      errors.push(`${label}: ${item.fatalError}`);
      continue;
    }
    const sourceAbs = resolveSourceAbs(rootDir, item);
    if (!fs.existsSync(sourceAbs)) {
      errors.push(`${label}: source file no longer exists.`);
      continue;
    }
    const bytes = fs.readFileSync(sourceAbs);
    const sha256 = sha256Bytes(bytes);
    if (sha256 !== item.sha256 || bytes.length !== item.sizeBytes) {
      errors.push(`${label}: file changed since scan (SHA-256 or size mismatch). Run scan again.`);
      continue;
    }
    if (bytes.length > MAX_FILE_SIZE) {
      errors.push(`${label}: file exceeds 95 MB (GitHub single-file commit limit consideration).`);
      continue;
    }

    // Match overrides by exact relative path first, then by basename.
    const overrides = {};
    overrideEntries.forEach((entry, index) => {
      if (entry.key === item.sourcePath || entry.key === item.sourceName) {
        matchedOverrideIndexes.add(index);
        Object.assign(overrides, entry.overrides);
      }
    });

    let meta;
    let overrideKeys;
    try {
      const baseMeta = { ...item.metadata, formatForTags: item.format };
      const applied = applyMetadataOverrides(baseMeta, overrides);
      meta = applied.metadata;
      delete meta.formatForTags;
      overrideKeys = applied.overrideKeys;
    } catch (error) {
      errors.push(`${label}: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }

    const remainingReview = unresolvedReview(item, meta, overrideKeys, Boolean(opts.acceptSuggested));
    if (remainingReview.length > 0) {
      const reasons = remainingReview
        .map((field) => item.reviewReasons?.[field])
        .filter(Boolean)
        .join(" ");
      errors.push(
        `${label}: metadata needs review (${remainingReview.join(", ")}). Ask the user, then pass corrected values via --metadata <file> or --accept-suggested after explicit confirmation.${reasons ? ` ${reasons}` : ""}`,
      );
      continue;
    }

    const itemErrors = [];
    if (!CATEGORY_OPTIONS[meta.type]) {
      itemErrors.push(`Invalid type "${meta.type}" (allowed: ${Object.keys(CATEGORY_OPTIONS).join(", ")}).`);
    }
    if (meta.type && CATEGORY_OPTIONS[meta.type] && !CATEGORY_OPTIONS[meta.type].includes(meta.category)) {
      itemErrors.push(
        `Invalid category "${meta.category}" for type ${meta.type} (allowed: ${CATEGORY_OPTIONS[meta.type].join(", ")}).`,
      );
    }
    const filenameResult = buildModelFilename(meta, item.extension);
    itemErrors.push(...filenameResult.errors);
    const folder = categoryFolder(meta.type, meta.category, meta.projectFolder);
    if (!folder) {
      itemErrors.push(
        meta.type === "baseplate" && meta.category === "modular"
          ? "Project folder is required for modular baseplates."
          : "Select a valid category folder for this model.",
      );
    }
    if (!meta.name.trim()) itemErrors.push("Model name is required.");
    if (!meta.description.trim()) itemErrors.push("Description is required.");
    if (meta.url.trim() && !/^https?:\/\/\S+$/i.test(meta.url.trim())) {
      itemErrors.push("Original URL must start with http:// or https:// or be empty.");
    }
    if (meta.sourceType && !ALLOWED_SOURCE_TYPES.has(meta.sourceType)) {
      itemErrors.push(`Invalid sourceType "${meta.sourceType}" (allowed: custom, external, unknown).`);
    }

    let toolPhoto = null;
    const toolPhotoInput = (meta.toolPhoto ?? "").trim();
    if (toolPhotoInput) {
      const photoAbs = path.isAbsolute(toolPhotoInput)
        ? path.resolve(toolPhotoInput)
        : path.resolve(rootDir, toolPhotoInput);
      const photoRel = relativeIfInside(rootDir, photoAbs);
      if (!photoRel) {
        itemErrors.push(`Tool photo must be inside the repository: ${toolPhotoInput}`);
      } else if (!fs.existsSync(photoAbs) || !fs.statSync(photoAbs).isFile()) {
        itemErrors.push(`Tool photo not found: ${toolPhotoInput}`);
      } else {
        const photoExt = path.extname(photoAbs).toLowerCase();
        if (!TOOL_PHOTO_EXTENSIONS.has(photoExt)) {
          itemErrors.push(
            `Unsupported tool photo extension for ${toolPhotoInput} (allowed: ${[...TOOL_PHOTO_EXTENSIONS].join(", ")}).`,
          );
        } else {
          toolPhoto = {
            sourceAbs: photoAbs,
            sourcePath: photoRel,
            extension: photoExt,
            label: (meta.toolPhotoLabel ?? "").trim() || "Matching tool",
          };
        }
      }
    } else if ((meta.toolPhotoLabel ?? "").trim()) {
      itemErrors.push("toolPhotoLabel requires toolPhoto.");
    }

    const existingDuplicate = existingHashes.get(sha256);
    if (existingDuplicate) {
      itemErrors.push(`Exact duplicate of existing model ${existingDuplicate.id} (${existingDuplicate.name}) — identical SHA-256.`);
    }
    if (batchHashes.has(sha256)) {
      itemErrors.push(`Duplicate of ${batchHashes.get(sha256)} in this batch (identical SHA-256).`);
    }

    let targetPath = null;
    if (folder && filenameResult.errors.length === 0) {
      targetPath = `${folder}/${filenameResult.filename}`;
      if (reservedPaths.has(targetPath)) {
        itemErrors.push(`Target path ${targetPath} is already used by ${reservedPaths.get(targetPath)} in this batch.`);
      } else {
        reservedPaths.set(targetPath, label);
      }
      if (existingPaths.has(targetPath) || fs.existsSync(path.join(rootDir, targetPath))) {
        itemErrors.push(`Target path already exists in the repository: ${targetPath}`);
      }
    }

    if (itemErrors.length > 0) {
      for (const message of itemErrors) errors.push(`${label}: ${message}`);
      continue;
    }

    const offset = typeOffsets[meta.type] ?? 0;
    const id = nextModelId(meta.type, existingIds, offset);
    if (toolPhoto) {
      const photoDestPath = `${TOOL_PHOTO_DIR}/${id}${toolPhoto.extension}`;
      if (existingPaths.has(photoDestPath) || fs.existsSync(path.join(rootDir, photoDestPath))) {
        errors.push(`${label}: tool photo target path already exists in the repository: ${photoDestPath}`);
        continue;
      }
      toolPhoto.destPath = photoDestPath;
    }
    typeOffsets[meta.type] = offset + 1;
    batchHashes.set(sha256, label);

    const previewSupported = PREVIEW_FORMATS.has(item.format);
    if (!previewSupported) {
      warnings.push(`${label}: preview generation is not supported for .${item.extension}; placeholder will be shown.`);
    }

    const draft = {
      clientId: sha256.slice(0, 12),
      fileName: item.sourceName,
      format: item.format,
      extension: item.extension,
      sizeBytes: item.sizeBytes,
      sha256,
      measured: item.measured,
      previewSupported,
      previewBytes: null,
      previewError: null,
      metadata: meta,
      sourceHint: item.sourceHint,
    };

    finalized.push({
      item,
      meta,
      overrideKeys,
      id,
      targetPath,
      filename: filenameResult.filename,
      sourceAbs,
      sourcePath: item.sourcePath,
      sourceInsideRepo: item.sourceInsideRepo,
      format: item.format,
      extension: item.extension,
      sizeBytes: item.sizeBytes,
      sha256,
      measured: item.measured,
      previewSupported,
      toolPhoto,
      draft,
    });
  }

  overrideEntries.forEach((entry, index) => {
    if (!matchedOverrideIndexes.has(index)) {
      errors.push(`Metadata override key did not match any scanned file: ${entry.key}`);
    }
  });

  return { errors, warnings, finalized, catalog };
}

// ---------------------------------------------------------------------------
// Docs updates
// ---------------------------------------------------------------------------

function formatCountsFromCatalog(catalog) {
  const counts = {};
  for (const model of catalog.models ?? []) {
    for (const fmt of Object.keys(model.files ?? {})) {
      const lower = fmt.toLowerCase();
      const name = lower === "stl" ? "STL" : lower === "step" ? "STEP" : lower.toUpperCase();
      counts[name] = (counts[name] ?? 0) + 1;
    }
  }
  return counts;
}

function sortedFormatCounts(catalog) {
  return Object.entries(formatCountsFromCatalog(catalog)).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  );
}

function formatCountsText(catalog) {
  return sortedFormatCounts(catalog)
    .map(([name, count]) => `${count} ${name}`)
    .join(", ");
}

function formatBadgeText(catalog) {
  return sortedFormatCounts(catalog)
    .map(([name]) => name)
    .join("%20%7C%20");
}

function typeCountsFromCatalog(catalog) {
  const counts = { bin: 0, baseplate: 0, insert: 0, accessory: 0 };
  for (const model of catalog.models ?? []) {
    if (Object.prototype.hasOwnProperty.call(counts, model.type)) counts[model.type] += 1;
  }
  return counts;
}

function updateReadmeText(text, catalog) {
  const warnings = [];
  const total = catalog.models.length;
  const formatsText = formatCountsText(catalog);
  const typeCounts = typeCountsFromCatalog(catalog);
  let updated = text;

  const replace = (pattern, replacement, label) => {
    if (!pattern.test(updated)) {
      warnings.push(`README.md pattern not found for ${label}; update it manually.`);
      return;
    }
    updated = updated.replace(pattern, replacement);
  };

  replace(/(badge\/models-)\d+(-)/, `$1${total}$2`, "models badge");
  replace(
    /(badge\/formats-)[A-Za-z0-9%]+(-0f766e)/,
    `$1${formatBadgeText(catalog)}$2`,
    "formats badge",
  );
  replace(
    /A documented collection of \*\*\d+ Gridfinity models\*\* \([^)]*\)/,
    `A documented collection of **${total} Gridfinity models** (${formatsText})`,
    "overview counts",
  );
  replace(/- \*\*Bins \(\d+\):\*\*/, `- **Bins (${typeCounts.bin}):**`, "bins bullet");
  replace(/- \*\*Baseplates \(\d+\):\*\*/, `- **Baseplates (${typeCounts.baseplate}):**`, "baseplates bullet");
  replace(/- \*\*Inserts \(\d+\):\*\*/, `- **Inserts (${typeCounts.insert}):**`, "inserts bullet");
  replace(/- \*\*Accessories \(\d+\):\*\*/, `- **Accessories (${typeCounts.accessory}):**`, "accessories bullet");
  if (/all \d+ models/.test(updated)) updated = updated.replace(/all \d+ models/g, `all ${total} models`);
  return { text: updated, warnings };
}

function buildEvidenceText(meta, item) {
  const parts = [];
  const providedSource =
    (meta.sourceType && meta.sourceType !== "unknown") ||
    [meta.author, meta.platform, meta.license].some((value) => value && value !== "Unknown") ||
    Boolean(meta.url);
  if (providedSource) {
    const sourceBits = [];
    if (meta.author) sourceBits.push(`author ${meta.author}`);
    if (meta.platform) sourceBits.push(`platform ${meta.platform}`);
    if (meta.url) sourceBits.push(`URL ${meta.url}`);
    if (meta.license) sourceBits.push(`license ${meta.license}`);
    parts.push(`Source recorded: ${sourceBits.join(", ")}.`);
  } else {
    parts.push("No author or source recorded.");
  }

  const scan = item.scan ?? {};
  if (item.format === "stl") {
    if (scan.binary) {
      parts.push(scan.header ? `Binary STL header: "${scan.header}".` : "Binary STL header empty.");
    } else {
      parts.push("ASCII STL.");
    }
    if (scan.triangles && scan.bbox) {
      parts.push(
        `STL mesh: ${scan.triangles} triangles; bbox ${scan.bbox.widthMm} × ${scan.bbox.depthMm} × ${scan.bbox.heightMm} mm.`,
      );
    }
  } else if (item.format === "step") {
    parts.push(scan.exporter ? `STEP header: ${scan.exporter}.` : "STEP header exporter not identified.");
    if (Array.isArray(scan.productNames) && scan.productNames.length > 0) {
      parts.push(`Embedded product names: ${scan.productNames.map((name) => `"${name}"`).join(", ")}.`);
    }
    if (scan.bbox) {
      parts.push(
        `Approx. coordinate extent: ${scan.bbox.widthMm} × ${scan.bbox.depthMm} × ${scan.bbox.heightMm} mm.`,
      );
    }
  } else {
    parts.push(`${item.format.toUpperCase()} model file; no automatic geometry scan.`);
  }

  if (meta.notes && meta.notes.trim()) {
    parts.push(`Notes: ${meta.notes.trim().replace(/\r?\n/g, "; ")}`);
  }
  return parts.join(" ");
}

function updateSourcesDoc(text, finalized, catalog) {
  const lines = text.split("\n");
  const rowData = [];
  const existingRowIndexes = [];
  lines.forEach((line, index) => {
    const match = line.match(/^\| \[[^\]]+\]\(\.\.\/([^)]+)\)/);
    if (match) {
      existingRowIndexes.push(index);
      rowData.push({ path: match[1], line });
    }
  });

  for (const entry of finalized) {
    const { meta, item, targetPath, filename } = entry;
    const author = meta.author.trim() || "Unknown";
    const platform = meta.platform.trim() || "Unknown";
    const url = meta.url.trim() || "Unknown";
    const license = meta.license.trim() || "Unknown";
    const evidence = buildEvidenceText(meta, item);
    const row =
      `| [${escapeCell(filename)}](../${targetPath}) | ${escapeCell(author)} | ${escapeCell(platform)} | ` +
      `${escapeCell(url)} | ${escapeCell(license)} | ${escapeCell(evidence)} |`;
    rowData.push({ path: targetPath, line: row });
  }

  rowData.sort((a, b) => a.path.localeCompare(b.path));
  const sortedLines = rowData.map((row) => row.line);
  let updatedLines;
  if (existingRowIndexes.length > 0) {
    const first = existingRowIndexes[0];
    updatedLines = [
      ...lines.slice(0, first),
      ...sortedLines,
      ...lines.slice(existingRowIndexes[existingRowIndexes.length - 1] + 1),
    ];
  } else {
    const separatorIndex = lines.findIndex((line) => /^\|\s*---/.test(line));
    if (separatorIndex >= 0) {
      updatedLines = [...lines.slice(0, separatorIndex + 1), ...sortedLines, ...lines.slice(separatorIndex + 1)];
    } else {
      updatedLines = [...lines, ...sortedLines];
    }
  }

  const total = catalog.models.length;
  const formatsText = formatCountsText(catalog);
  const countLine = `- **Model count:** ${total} model file${total === 1 ? "" : "s"} (${formatsText}) ${
    total === 1 ? "is" : "are"
  } listed above.`;
  let output = updatedLines.join("\n");
  if (/^- \*\*Model count:\*\* .*$/m.test(output)) {
    output = output.replace(/^- \*\*Model count:\*\* .*$/m, countLine);
  } else {
    output = `${output.replace(/\s*$/, "")}\n\n${countLine}\n`;
  }
  return output;
}

// ---------------------------------------------------------------------------
// Backups and rollback
// ---------------------------------------------------------------------------

function snapshotBackups(rootDir, plan) {
  const dir = backupDir(rootDir);
  fs.rmSync(dir, { recursive: true, force: true });
  ensureDir(dir);
  const backups = {};
  for (const rel of BACKUP_FILES) {
    const source = path.join(rootDir, rel);
    if (!fs.existsSync(source)) continue;
    const targetRel = `${BACKUP_REL}/${rel.replace(/\//g, "__")}`;
    fs.copyFileSync(source, path.join(rootDir, targetRel));
    backups[rel] = targetRel;
  }
  plan.backups = backups;
}

function restoreBackups(rootDir, plan) {
  for (const [rel, backupRel] of Object.entries(plan.backups ?? {})) {
    const backupAbs = path.join(rootDir, backupRel);
    if (!fs.existsSync(backupAbs)) continue;
    const targetAbs = path.join(rootDir, rel);
    ensureDir(path.dirname(targetAbs));
    fs.copyFileSync(backupAbs, targetAbs);
  }
}

function rollbackApplied(rootDir, plan) {
  const errors = [];
  for (const item of [...(plan.items ?? [])].reverse()) {
    const applied = item.applied;
    if (!applied) continue;
    try {
      const targetAbs = path.join(rootDir, applied.targetPath);
      const sourceAbs = resolveSourceAbs(rootDir, item);
      if (fs.existsSync(targetAbs)) {
        if (applied.moved) {
          ensureDir(path.dirname(sourceAbs));
          moveFile(targetAbs, sourceAbs);
          removeDirIfEmpty(path.dirname(targetAbs));
        } else {
          fs.rmSync(targetAbs, { force: true });
        }
      }
      const previewAbs = path.join(rootDir, "assets", "images", "previews", `${applied.id}.png`);
      if (fs.existsSync(previewAbs)) fs.rmSync(previewAbs, { force: true });
      if (applied.toolPhotoPath) {
        const photoAbs = path.join(rootDir, applied.toolPhotoPath);
        if (fs.existsSync(photoAbs)) {
          if (applied.toolPhotoMoved && applied.toolPhotoSourcePath) {
            const photoSourceAbs = path.join(rootDir, applied.toolPhotoSourcePath);
            ensureDir(path.dirname(photoSourceAbs));
            moveFile(photoAbs, photoSourceAbs);
          } else {
            fs.rmSync(photoAbs, { force: true });
          }
          removeDirIfEmpty(path.dirname(photoAbs));
        }
      }
      delete item.applied;
    } catch (error) {
      errors.push(`rollback ${applied.targetPath}: ${error instanceof Error ? error.message : error}`);
    }
  }
  try {
    restoreBackups(rootDir, plan);
  } catch (error) {
    errors.push(`restore backups: ${error instanceof Error ? error.message : error}`);
  }
  fs.rmSync(backupDir(rootDir), { recursive: true, force: true });
  return errors;
}

// ---------------------------------------------------------------------------
// Apply
// ---------------------------------------------------------------------------

function isGitTracked(rootDir, relPath) {
  const result = runCommand("git", ["ls-files", "--error-unmatch", "--", relPath], { cwd: rootDir, timeout: 15000 });
  return result.status === 0;
}

export function applyPlan(rootDir, opts = {}) {
  const root = path.resolve(rootDir);
  let plan;
  try {
    plan = readPlan(root);
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)], warnings: [], summary: [] };
  }
  if (plan.status === "applied") {
    return {
      ok: false,
      errors: ["This plan is already applied. Run commit or abort instead of applying again."],
      warnings: [],
      summary: [],
    };
  }
  if (plan.status !== "scanned") {
    return {
      ok: false,
      errors: [`Plan status is "${plan.status}". Run scan before applying.`],
      warnings: [],
      summary: [],
    };
  }

  const prepared = prepareFinalItems(root, plan, opts);
  if (prepared.errors.length > 0) {
    return { ok: false, errors: prepared.errors, warnings: prepared.warnings, summary: [] };
  }
  const { finalized, catalog: catalogBefore } = prepared;
  const warnings = [...prepared.warnings];
  const summary = [];

  snapshotBackups(root, plan);
  plan.status = "applying";
  plan.warnings = warnings;
  writePlan(root, plan);

  try {
    // 1. Move/copy model files into place.
    for (const entry of finalized) {
      const targetAbs = path.join(root, entry.targetPath);
      if (fs.existsSync(targetAbs)) throw new Error(`Target path already exists: ${entry.targetPath}`);
      if (entry.item.sourceInsideRepo) {
        moveFile(entry.sourceAbs, targetAbs);
      } else {
        ensureDir(path.dirname(targetAbs));
        fs.copyFileSync(entry.sourceAbs, targetAbs);
      }
      entry.item.applied = {
        id: entry.id,
        targetPath: entry.targetPath,
        previewPath: null,
        moved: entry.item.sourceInsideRepo,
      };
      if (entry.toolPhoto) {
        const photoTargetAbs = path.join(root, entry.toolPhoto.destPath);
        if (fs.existsSync(photoTargetAbs)) {
          throw new Error(`Tool photo target path already exists: ${entry.toolPhoto.destPath}`);
        }
        const movePhoto = entry.toolPhoto.sourcePath.startsWith("inbox/");
        if (movePhoto) {
          moveFile(entry.toolPhoto.sourceAbs, photoTargetAbs);
        } else {
          ensureDir(path.dirname(photoTargetAbs));
          fs.copyFileSync(entry.toolPhoto.sourceAbs, photoTargetAbs);
        }
        entry.item.applied.toolPhotoPath = entry.toolPhoto.destPath;
        entry.item.applied.toolPhotoSourcePath = entry.toolPhoto.sourcePath;
        entry.item.applied.toolPhotoMoved = movePhoto;
      }
      entry.item.final = {
        id: entry.id,
        targetPath: entry.targetPath,
        metadata: entry.meta,
        reviewResolvedBy: [...entry.overrideKeys],
      };
    }

    // 2. Append catalog entries.
    const catalog = readCatalog(root);
    const newEntries = finalized.map((entry) => {
      const record = buildCatalogEntry({
        id: entry.id,
        draft: entry.draft,
        filePath: entry.targetPath,
        previewPath: null,
      });
      if (entry.toolPhoto) {
        record.relatedFiles = [
          {
            label: entry.toolPhoto.label,
            path: entry.toolPhoto.destPath,
            format: entry.toolPhoto.extension.replace(/^\./, ""),
            kind: "tool-photo",
          },
        ];
      }
      return record;
    });
    catalog.models = [...catalog.models, ...newEntries];
    writeCatalog(root, catalog);

    // 3. Generate previews for supported formats.
    const previewIds = finalized.filter((entry) => entry.previewSupported).map((entry) => entry.id);
    if (previewIds.length > 0) {
      const previewScript = path.join(root, "scripts", "generate_previews.mjs");
      if (!fs.existsSync(previewScript)) {
        warnings.push("scripts/generate_previews.mjs not found; previews were not generated.");
      } else {
        const previewResult = runCommand(process.execPath, [previewScript, `--only=${previewIds.join(",")}`], {
          cwd: root,
          timeout: 300000,
        });
        if (previewResult.error) {
          warnings.push(`Preview generation could not start: ${previewResult.error.message}`);
        } else if (previewResult.status !== 0) {
          const detail = `${previewResult.stderr ?? ""}\n${previewResult.stdout ?? ""}`.trim().split("\n").slice(-4).join(" | ");
          warnings.push(`Preview generation reported an error: ${detail || `exit code ${previewResult.status}`}`);
        }
      }
    }

    // 4. Sync preview paths in catalog based on files that actually exist.
    const catalogForPreview = readCatalog(root);
    for (const entry of finalized) {
      const previewRel = `assets/images/previews/${entry.id}.png`;
      const previewAbs = path.join(root, previewRel);
      const exists = fs.existsSync(previewAbs) && fs.statSync(previewAbs).size > 0;
      const catalogEntry = catalogForPreview.models.find((model) => model.id === entry.id);
      if (catalogEntry) catalogEntry.preview = exists ? previewRel : null;
      entry.item.applied.previewPath = exists ? previewRel : null;
      if (!exists) {
        warnings.push(`${entry.sourceName}: no preview image was created${entry.previewSupported ? "" : " (unsupported format)"}; the web app uses a placeholder.`);
      }
    }
    writeCatalog(root, catalogForPreview);

    // 5. Update sources table + README counts, then regenerate README catalog block.
    const sourcesPath = path.join(root, SOURCES_REL);
    const sourcesText = fs.readFileSync(sourcesPath, "utf8");
    fs.writeFileSync(sourcesPath, updateSourcesDoc(sourcesText, finalized, catalogForPreview));

    const readmePath = path.join(root, README_REL);
    const readmeResult = updateReadmeText(fs.readFileSync(readmePath, "utf8"), catalogForPreview);
    warnings.push(...readmeResult.warnings);
    fs.writeFileSync(readmePath, readmeResult.text);

    const generatorScript = path.join(root, "scripts", "generate_catalog.py");
    const generatorResult = runCommand(pythonCommand(), [generatorScript], { cwd: root, timeout: 60000 });
    if (generatorResult.status !== 0) {
      throw new Error(
        `scripts/generate_catalog.py failed: ${`${generatorResult.stderr ?? ""}${generatorResult.stdout ?? ""}`.trim()}`,
      );
    }

    // 6. Validate catalog + generated README catalog.
    const validateResult = runCommand(
      pythonCommand(),
      [path.join(root, "scripts", "validate_webapp_catalog.py")],
      { cwd: root, timeout: 120000 },
    );
    if (validateResult.status !== 0) {
      throw new Error(
        `Catalog validation failed: ${`${validateResult.stderr ?? ""}${validateResult.stdout ?? ""}`.trim()}`,
      );
    }
    const checkResult = runCommand(pythonCommand(), [generatorScript, "--check"], { cwd: root, timeout: 60000 });
    if (checkResult.status !== 0) {
      throw new Error(`README catalog check failed: ${`${checkResult.stderr ?? ""}${checkResult.stdout ?? ""}`.trim()}`);
    }

    // 7. Record changed files for commit and write final plan state.
    const changed = new Set([CATALOG_REL, SOURCES_REL, README_REL]);
    for (const entry of finalized) {
      changed.add(entry.targetPath);
      if (entry.item.applied.previewPath) changed.add(entry.item.applied.previewPath);
      if (entry.item.applied.toolPhotoPath) changed.add(entry.item.applied.toolPhotoPath);
      if (entry.item.sourceInsideRepo && isGitTracked(root, entry.item.sourcePath)) changed.add(entry.item.sourcePath);
    }
    plan.changedFiles = [...changed].sort();
    plan.status = "applied";
    plan.appliedAt = new Date().toISOString();
    plan.warnings = warnings;
    writePlan(root, plan);

    for (const entry of finalized) {
      const preview = entry.item.applied.previewPath ? ` · preview ${entry.item.applied.previewPath}` : " · no preview";
      const toolPhoto = entry.item.applied.toolPhotoPath ? ` · tool photo ${entry.item.applied.toolPhotoPath}` : "";
      summary.push(
        `${entry.sourcePath} → ${entry.targetPath} (${entry.id})${preview}${toolPhoto} · "${entry.meta.name}"`,
      );
    }
    summary.push(`Updated: ${plan.changedFiles.join(", ")}`);
    void catalogBefore;
    return { ok: true, errors: [], warnings, plan, summary };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const rollbackErrors = rollbackApplied(root, plan);
    delete plan.backups;
    delete plan.changedFiles;
    plan.status = "scanned";
    plan.warnings = warnings;
    writePlan(root, plan);
    return {
      ok: false,
      errors: [message, ...rollbackErrors.map((err) => `rollback error: ${err}`)],
      warnings,
      summary: [],
      rolledBack: true,
    };
  }
}

// ---------------------------------------------------------------------------
// Abort
// ---------------------------------------------------------------------------

export function abortPlan(rootDir) {
  const root = path.resolve(rootDir);
  let plan;
  try {
    plan = readPlan(root);
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)], summary: [] };
  }
  if (plan.status === "committed") {
    return { ok: false, errors: ["This import is already committed; abort is no longer possible."], summary: [] };
  }
  if (plan.status === "scanned" || plan.status === "aborted") {
    fs.rmSync(backupDir(root), { recursive: true, force: true });
    plan.status = "aborted";
    writePlan(root, plan);
    return { ok: true, errors: [], plan, summary: ["No applied changes to undo."] };
  }
  if (plan.status !== "applied" && plan.status !== "applying") {
    return { ok: false, errors: [`Unknown plan status: ${plan.status}`], summary: [] };
  }

  const summary = [];
  const restored = (plan.items ?? [])
    .filter((item) => item.applied)
    .map((item) => ({ from: item.applied.targetPath, to: item.sourcePath }));
  const rollbackErrors = rollbackApplied(root, plan);
  plan.status = rollbackErrors.length > 0 ? "applying" : "aborted";
  delete plan.backups;
  delete plan.changedFiles;
  for (const entry of restored) summary.push(`Restored ${entry.from} → ${entry.to}`);
  writePlan(root, plan);
  if (rollbackErrors.length > 0) {
    return { ok: false, errors: rollbackErrors, plan, summary };
  }
  summary.push("Restored catalog, README and sources documentation.");
  return { ok: true, errors: [], plan, summary };
}

// ---------------------------------------------------------------------------
// Commit and push
// ---------------------------------------------------------------------------

function runRepositoryChecks(rootDir) {
  const checks = [
    ["catalog validation", pythonCommand(), [path.join(rootDir, "scripts", "validate_webapp_catalog.py")]],
    ["README catalog check", pythonCommand(), [path.join(rootDir, "scripts", "generate_catalog.py"), "--check"]],
    ["unit tests", "npm", ["test", "--silent"]],
    ["production build", "npm", ["run", "build", "--silent"]],
  ];
  const errors = [];
  for (const [label, command, args] of checks) {
    const result = runCommand(command, args, { cwd: rootDir, timeout: 300000 });
    if (result.error || result.status !== 0) {
      const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.trim();
      errors.push(`${label} failed${result.error ? `: ${result.error.message}` : ""}${output ? `:\n${output}` : ""}`);
    }
  }
  return errors;
}

export function commitPlan(rootDir, opts = {}) {
  const root = path.resolve(rootDir);
  let plan;
  try {
    plan = readPlan(root);
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)] };
  }
  if (plan.status !== "applied") {
    return {
      ok: false,
      errors: [`No applied import to commit (plan status: "${plan.status}"). Run scan and apply first.`],
    };
  }
  if (!opts.approve) {
    return {
      ok: false,
      errors: ["Explicit approval required: pass --approve only after the user has confirmed commit and push."],
    };
  }

  const changedFiles = (plan.changedFiles ?? []).filter((rel) => rel && fs.existsSync(path.join(root, rel)));
  if (changedFiles.length === 0) {
    return { ok: false, errors: ["No changed files recorded for this import."] };
  }

  const checkErrors = runRepositoryChecks(root);
  if (checkErrors.length > 0) {
    return { ok: false, errors: checkErrors };
  }

  const insideRepo = runCommand("git", ["rev-parse", "--is-inside-work-tree"], { cwd: root, timeout: 15000 });
  if (insideRepo.status !== 0 || insideRepo.stdout.trim() !== "true") {
    return { ok: false, errors: ["Not a Git work tree; cannot commit."] };
  }
  const branchResult = runCommand("git", ["symbolic-ref", "--short", "HEAD"], { cwd: root, timeout: 15000 });
  if (branchResult.status !== 0) {
    return { ok: false, errors: ["Could not determine current Git branch (detached HEAD?)."] };
  }
  const branch = branchResult.stdout.trim();

  const statusBefore = runCommand("git", ["status", "--porcelain", "--", ...changedFiles], { cwd: root, timeout: 30000 });
  if (statusBefore.status !== 0) {
    return { ok: false, errors: [`git status failed: ${(statusBefore.stderr ?? "").trim()}`] };
  }
  if (statusBefore.stdout.trim() === "") {
    return { ok: false, errors: ["Nothing to commit for the imported files."] };
  }

  const addResult = runCommand("git", ["add", "--", ...changedFiles], { cwd: root, timeout: 60000 });
  if (addResult.status !== 0) {
    return { ok: false, errors: [`git add failed: ${(addResult.stderr ?? "").trim()}`] };
  }

  const ids = (plan.items ?? []).map((item) => item.applied?.id).filter(Boolean);
  const count = ids.length;
  const message =
    (opts.message && String(opts.message).trim()) ||
    `feat: add ${count} model${count === 1 ? "" : "s"} (${ids.join(", ")})`;

  const commitResult = runCommand("git", ["commit", "-m", message, "--", ...changedFiles], {
    cwd: root,
    timeout: 60000,
  });
  if (commitResult.status !== 0) {
    const output = `${commitResult.stdout ?? ""}\n${commitResult.stderr ?? ""}`.trim();
    return { ok: false, errors: [`git commit failed: ${output}`] };
  }
  let commitSha = runCommand("git", ["rev-parse", "HEAD"], { cwd: root, timeout: 15000 }).stdout.trim();

  plan.status = "committed";
  plan.commitSha = commitSha;
  plan.commitMessage = message;
  plan.pushed = false;
  writePlan(root, plan);
  fs.rmSync(backupDir(root), { recursive: true, force: true });

  const summary = [`Committed ${commitSha.slice(0, 12)} on ${branch}: ${message}`];
  if (opts.noPush) {
    summary.push("Push skipped (--no-push).");
    return { ok: true, errors: [], commitSha, pushed: false, summary, plan };
  }

  const pullResult = runCommand("git", ["pull", "--rebase", "origin", branch], { cwd: root, timeout: 120000 });
  if (pullResult.status !== 0) {
    const output = `${pullResult.stdout ?? ""}\n${pullResult.stderr ?? ""}`.trim();
    return {
      ok: false,
      errors: [`Local commit ${commitSha.slice(0, 12)} was created, but pull --rebase failed:\n${output}`],
      commitSha,
      pushed: false,
      plan,
    };
  }
  commitSha = runCommand("git", ["rev-parse", "HEAD"], { cwd: root, timeout: 15000 }).stdout.trim();
  const pushResult = runCommand("git", ["push", "origin", `HEAD:${branch}`], { cwd: root, timeout: 120000 });
  if (pushResult.status !== 0) {
    const output = `${pushResult.stdout ?? ""}\n${pushResult.stderr ?? ""}`.trim();
    return {
      ok: false,
      errors: [`Local commit ${commitSha.slice(0, 12)} was created, but push failed:\n${output}`],
      commitSha,
      pushed: false,
      plan,
    };
  }
  plan.commitSha = commitSha;
  plan.pushed = true;
  writePlan(root, plan);
  summary.push(`Pushed ${commitSha.slice(0, 12)} to origin/${branch}.`);
  return { ok: true, errors: [], commitSha, pushed: true, summary, plan };
}

// ---------------------------------------------------------------------------
// CLI output and argument parsing
// ---------------------------------------------------------------------------

function printScanReport(plan, planFile) {
  const total = plan.items.length;
  const errorItems = plan.items.filter((item) => (item.issues ?? []).some((issue) => issue.severity === "error"));
  const reviewItems = plan.items.filter((item) => (item.review ?? []).length > 0);
  if (total === 0) {
    console.log("No new model files found in inbox/ or the category folders.");
    console.log(`Plan written to ${planFile}`);
    return;
  }
  console.log(
    `Scanned ${total} new model file${total === 1 ? "" : "s"}: ${errorItems.length} with blocking errors, ${reviewItems.length} needing review.`,
  );
  console.log(`Plan: ${planFile}\n`);
  plan.items.forEach((item, index) => {
    console.log(`${index + 1}. ${item.sourcePath}`);
    if (item.sourceHint) console.log(`   ${item.sourceHint}`);
    if (item.measured) {
      console.log(
        `   measured: ${item.measured.widthMm} × ${item.measured.depthMm} × ${item.measured.heightMm} mm — ${item.measured.method}`,
      );
    }
    if (item.scan?.kind === "step") {
      const extra = [];
      if (item.scan.exporter) extra.push(`exporter: ${item.scan.exporter}`);
      if (item.scan.productNames?.length) extra.push(`products: ${item.scan.productNames.join(", ")}`);
      if (extra.length) console.log(`   scan: ${extra.join(" · ")}`);
    }
    if (item.scan?.kind === "stl") {
      const extra = [`${item.scan.triangles} triangles`, item.scan.binary ? "binary" : "ASCII"];
      if (item.scan.header) extra.push(`header: "${item.scan.header}"`);
      console.log(`   scan: ${extra.join(" · ")}`);
    }
    if (item.proposed) {
      const target = item.proposed.targetPath ?? "(target unresolved)";
      console.log(`   → ${target}${item.proposed.id ? ` (${item.proposed.id})` : ""}`);
      const m = item.metadata;
      if (m) {
        const grid = m.gridWidth && m.gridDepth ? `${m.gridWidth}x${m.gridDepth}` : "—";
        console.log(`   name: ${m.name}`);
        console.log(
          `   metadata: type=${m.type} · category=${m.category}${m.projectFolder ? ` · projectFolder=${m.projectFolder}` : ""} · grid=${grid} · gridUnit=${m.gridUnitMm || "42"}mm · height=${m.gridHeight ? `${m.gridHeight}U` : "—"} · description="${m.description}" · version=${m.version || "—"}`,
        );
        console.log(`   tags: ${m.tags || "—"}`);
      }
    }
    for (const note of item.notes ?? []) console.log(`   note: ${note}`);
    if ((item.review ?? []).length > 0) {
      console.log(`   needs review: ${item.review.join(", ")}`);
      for (const field of item.review) {
        if (item.reviewReasons?.[field]) console.log(`     - ${field}: ${item.reviewReasons[field]}`);
      }
    }
    const errors = (item.issues ?? []).filter((issue) => issue.severity === "error");
    if (errors.length > 0) {
      console.log("   blocking errors:");
      for (const issue of errors) console.log(`     - ${issue.message}`);
    }
    console.log("");
  });
  if (reviewItems.length > 0) {
    console.log(
      "Ask the user about items that need review. Then run apply with --metadata <file> for corrected values and/or --accept-suggested after explicit confirmation.",
    );
  } else if (errorItems.length === 0) {
    console.log("Next: node scripts/import_models.mjs apply");
  }
}

const USAGE = `Usage:
  node scripts/import_models.mjs scan [--from <path>]... [--json]
  node scripts/import_models.mjs apply [--metadata <file>] [--accept-suggested]
  node scripts/import_models.mjs abort
  node scripts/import_models.mjs commit --approve [--message <msg>] [--no-push]
`;

function parseCli(argv) {
  const command = argv[0] ?? "help";
  const opts = { from: [] };
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${arg}`);
      i += 1;
      return argv[i];
    };
    if (arg === "--from" || arg.startsWith("--from=")) {
      const value = arg.includes("=") ? arg.slice("--from=".length) : next();
      for (const part of value.split(",").map((v) => v.trim()).filter(Boolean)) opts.from.push(part);
    } else if (arg === "--json") opts.json = true;
    else if (arg === "--metadata" || arg.startsWith("--metadata=")) {
      opts.metadataPath = arg.includes("=") ? arg.slice("--metadata=".length) : next();
    } else if (arg === "--accept-suggested") opts.acceptSuggested = true;
    else if (arg === "--approve") opts.approve = true;
    else if (arg === "--no-push") opts.noPush = true;
    else if (arg === "--message" || arg.startsWith("--message=")) {
      opts.message = arg.includes("=") ? arg.slice("--message=".length) : next();
    } else if (arg === "--help" || arg === "-h") opts.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return { command, opts };
}

async function main() {
  let parsed;
  try {
    parsed = parseCli(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    console.error(USAGE);
    return 1;
  }
  const { command, opts } = parsed;
  if (command === "help" || opts.help) {
    console.log(USAGE);
    return 0;
  }
  try {
    if (command === "scan") {
      const { plan, planPath: relPlanPath } = scanModels(DEFAULT_ROOT, { from: opts.from });
      if (opts.json) {
        console.log(JSON.stringify(plan, null, 2));
      } else {
        printScanReport(plan, relPlanPath);
      }
      return 0;
    }
    if (command === "apply") {
      const result = applyPlan(DEFAULT_ROOT, {
        metadataPath: opts.metadataPath,
        acceptSuggested: opts.acceptSuggested,
      });
      for (const warning of result.warnings ?? []) console.warn(`warning: ${warning}`);
      if (!result.ok) {
        for (const error of result.errors ?? []) console.error(`error: ${error}`);
        if (result.rolledBack) console.error("All partial changes were rolled back.");
        return 1;
      }
      if (result.summary.length > 0) console.log(result.summary.join("\n"));
      console.log("Local changes are ready for review. Nothing was committed or pushed yet.");
      console.log("After explicit user approval: node scripts/import_models.mjs commit --approve");
      console.log("To discard: node scripts/import_models.mjs abort");
      return 0;
    }
    if (command === "abort") {
      const result = abortPlan(DEFAULT_ROOT);
      if (!result.ok) {
        for (const error of result.errors ?? []) console.error(`error: ${error}`);
        return 1;
      }
      if (result.summary?.length) console.log(result.summary.join("\n"));
      return 0;
    }
    if (command === "commit") {
      const result = commitPlan(DEFAULT_ROOT, {
        approve: opts.approve,
        noPush: opts.noPush,
        message: opts.message,
      });
      if (!result.ok) {
        for (const error of result.errors ?? []) console.error(`error: ${error}`);
        return 1;
      }
      console.log(result.summary.join("\n"));
      return 0;
    }
    console.error(`Unknown command: ${command}`);
    console.error(USAGE);
    return 1;
  } catch (error) {
    console.error(`error: ${error instanceof Error ? error.message : error}`);
    return 1;
  }
}

const isMain =
  typeof process.argv[1] === "string" &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().then((code) => {
    process.exitCode = code;
  });
}
