import { DEFAULT_GRID_UNIT_MM } from "./types";
import type {
  CatalogLoadResult,
  Dimensions,
  FilterState,
  GridSize,
  ModelRecord,
  ModelType,
  ProjectInfo,
  RelatedFile,
  SortOption,
  SourceInfo,
  SourceType,
} from "./types";

const MODEL_TYPES: ModelType[] = ["bin", "baseplate", "insert", "accessory"];
const SOURCE_TYPES: SourceType[] = ["custom", "external", "unknown"];
const CAD_FORMATS = ["step", "stp", "f3d", "fcstd", "scad"];

export const DEFAULT_FILTERS: FilterState = {
  q: "",
  type: "",
  category: "",
  gridUnit: "",
  width: "",
  depth: "",
  height: "",
  format: "",
  origin: "",
  favorites: false,
  hasPreview: false,
  hasCad: false,
  sort: "id-asc",
};

export const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "id-asc", label: "Catalog ID (ascending)" },
  { value: "id-desc", label: "Catalog ID (descending)" },
  { value: "name-asc", label: "Name A–Z" },
  { value: "name-desc", label: "Name Z–A" },
  { value: "grid-desc", label: "Largest grid first" },
  { value: "height-desc", label: "Tallest first" },
];

export const TYPE_LABELS: Record<string, string> = {
  bin: "Bins",
  baseplate: "Baseplates",
  insert: "Inserts",
  accessory: "Accessories",
};

export const CATEGORY_LABELS: Record<string, string> = {
  standard: "Standard",
  custom: "Custom",
  specialized: "Specialized",
  modular: "Modular",
  other: "Other",
  dividers: "Dividers",
  organizers: "Organizers",
  magnets: "Magnets",
  clips: "Clips",
  labels: "Labels",
};

export const ORIGIN_LABELS: Record<string, string> = {
  unknown: "Unknown",
  custom: "Custom construction",
  external: "External model",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNullableString(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function asFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function normalizePath(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.replace(/^\.\//, "");
}

function normalizeGrid(value: unknown): GridSize {
  if (!isRecord(value)) return { width: null, depth: null, height: null };
  return {
    width: asFiniteNumber(value.width),
    depth: asFiniteNumber(value.depth),
    height: asFiniteNumber(value.height),
  };
}

function normalizeDimensions(value: unknown): Dimensions | null {
  if (!isRecord(value)) return null;
  const widthMm = asFiniteNumber(value.widthMm);
  const depthMm = asFiniteNumber(value.depthMm);
  const heightMm = asFiniteNumber(value.heightMm);
  if (widthMm === null && depthMm === null && heightMm === null) return null;
  const dims: Dimensions = {
    widthMm,
    depthMm,
    heightMm,
    method: asNullableString(value.method),
  };
  if (typeof value.source === "string") dims.source = value.source;
  return dims;
}

function normalizeSource(value: unknown): SourceInfo {
  const raw = isRecord(value) ? value : {};
  const type = typeof raw.type === "string" && SOURCE_TYPES.includes(raw.type as SourceType)
    ? (raw.type as SourceType)
    : "unknown";
  return {
    type,
    author: asString(raw.author, "Unknown") || "Unknown",
    platform: asString(raw.platform, "Unknown") || "Unknown",
    url: asNullableString(raw.url),
    license: asString(raw.license, "Unknown") || "Unknown",
    changes: asString(raw.changes, "Unknown"),
    ...(typeof raw.note === "string" && raw.note ? { note: raw.note } : {}),
  };
}

function normalizeProject(value: unknown): ProjectInfo | null {
  if (!isRecord(value)) return null;
  const assembly = isRecord(value.assemblyGrid) ? value.assemblyGrid : {};
  return {
    id: asString(value.id, "unknown-project"),
    name: asString(value.name, "Unknown project"),
    assemblyGrid: {
      width: asFiniteNumber(assembly.width),
      depth: asFiniteNumber(assembly.depth),
    },
    gridUnitMm: asFiniteNumber(value.gridUnitMm),
    position: asNullableString(value.position),
    pieceType: asNullableString(value.pieceType),
    features: asNullableString(value.features),
  };
}

function normalizeRelatedFiles(value: unknown): RelatedFile[] {
  if (!Array.isArray(value)) return [];
  const result: RelatedFile[] = [];
  for (const item of value) {
    if (!isRecord(item)) continue;
    const path = normalizePath(item.path);
    if (!path) continue;
    result.push({
      label: asString(item.label, path),
      path,
      format: asString(item.format, path.split(".").pop() ?? "").toLowerCase(),
      ...(typeof item.kind === "string" ? { kind: item.kind } : {}),
    });
  }
  return result;
}

function normalizeModel(raw: unknown, warnings: string[], defaultGridUnitMm = DEFAULT_GRID_UNIT_MM): ModelRecord | null {
  if (!isRecord(raw)) {
    warnings.push("Skipped a catalog entry that is not an object.");
    return null;
  }
  const id = asString(raw.id).trim();
  const name = asString(raw.name).trim();
  if (!id || !name) {
    warnings.push("Skipped a catalog entry with a missing id or name.");
    return null;
  }
  if (typeof raw.type !== "string" || !MODEL_TYPES.includes(raw.type as ModelType)) {
    warnings.push(`Skipped ${id}: invalid model type.`);
    return null;
  }
  if (!isRecord(raw.files)) {
    warnings.push(`Skipped ${id}: missing files object.`);
    return null;
  }
  const files: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw.files)) {
    const normalized = normalizePath(value);
    if (normalized) files[key.toLowerCase()] = normalized;
  }
  if (Object.keys(files).length === 0) {
    warnings.push(`Skipped ${id}: no valid file paths.`);
    return null;
  }
  const rawFormats = Array.isArray(raw.formats)
    ? raw.formats.filter((f): f is string => typeof f === "string" && f.trim() !== "")
    : [];
  const formats = Array.from(
    new Set([...rawFormats.map((f) => f.toLowerCase()), ...Object.keys(files)]),
  );
  const tags = Array.isArray(raw.tags)
    ? Array.from(new Set(raw.tags.filter((t): t is string => typeof t === "string" && t.trim() !== "")))
    : [];
  const notes = Array.isArray(raw.notes)
    ? raw.notes.filter((n): n is string => typeof n === "string" && n.trim() !== "")
    : [];
  const preview = normalizePath(raw.preview);

  const rawGridUnit = asFiniteNumber(raw.gridUnitMm);
  const gridUnitMm = rawGridUnit !== null && rawGridUnit > 0 ? rawGridUnit : defaultGridUnitMm;
  return {
    id,
    name,
    type: raw.type as ModelType,
    category: asString(raw.category, "other").toLowerCase() || "other",
    description: asString(raw.description),
    gridUnitMm,
    grid: normalizeGrid(raw.grid),
    dimensions: normalizeDimensions(raw.dimensions),
    formats,
    files,
    sizeBytes: asFiniteNumber(raw.sizeBytes),
    sha256: asNullableString(raw.sha256),
    tags,
    version: asNullableString(raw.version),
    source: normalizeSource(raw.source),
    preview,
    project: normalizeProject(raw.project),
    relatedFiles: normalizeRelatedFiles(raw.relatedFiles),
    duplicateOf: asNullableString(raw.duplicateOf),
    duplicateGroup: asNullableString(raw.duplicateGroup),
    duplicateNote: asNullableString(raw.duplicateNote),
    notes,
    cadRole: asNullableString(raw.cadRole),
    originalPath: asNullableString(raw.originalPath),
  };
}

/**
 * Validate unknown JSON data and return a safe catalog. Invalid individual
 * records are skipped with a warning instead of crashing the application.
 */
export function validateCatalog(raw: unknown): CatalogLoadResult {
  const warnings: string[] = [];
  if (!isRecord(raw)) {
    return {
      catalog: {
        schemaVersion: "unknown",
        catalogName: "Gridfinity Collection",
        gridUnitMm: DEFAULT_GRID_UNIT_MM,
        models: [],
      },
      warnings: ["Catalog data is not a JSON object."],
      skipped: 0,
    };
  }
  const rawModels = Array.isArray(raw.models) ? raw.models : [];
  if (!Array.isArray(raw.models)) warnings.push("Catalog has no models array.");

  const rootGridUnit = asFiniteNumber(raw.gridUnitMm);
  const defaultGridUnitMm = rootGridUnit !== null && rootGridUnit > 0 ? rootGridUnit : DEFAULT_GRID_UNIT_MM;
  const models: ModelRecord[] = [];
  const seenIds = new Set<string>();
  let skipped = 0;
  for (const entry of rawModels) {
    const model = normalizeModel(entry, warnings, defaultGridUnitMm);
    if (!model) {
      skipped += 1;
      continue;
    }
    if (seenIds.has(model.id)) {
      warnings.push(`Skipped duplicate model ID ${model.id}.`);
      skipped += 1;
      continue;
    }
    seenIds.add(model.id);
    models.push(model);
  }

  return {
    catalog: {
      schemaVersion: asString(raw.schemaVersion, "1.0.0"),
      catalogName: asString(raw.catalogName, "Gridfinity Collection") || "Gridfinity Collection",
      gridUnitMm: defaultGridUnitMm,
      models,
    },
    warnings,
    skipped,
  };
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function modelSearchText(model: ModelRecord): string {
  const parts = [
    model.id,
    model.name,
    model.type,
    model.category,
    model.description,
    model.formats.join(" "),
    model.tags.join(" "),
    model.version ?? "",
    model.source.author,
    model.source.platform,
    model.source.license,
    model.source.note ?? "",
    model.notes.join(" "),
    `${model.gridUnitMm}mm ${model.gridUnitMm} mm grid`,
    model.project ? `${model.project.name} ${model.project.position ?? ""} ${model.project.pieceType ?? ""} ${model.project.features ?? ""}` : "",
    model.grid.width !== null && model.grid.depth !== null
      ? `${model.grid.width}x${model.grid.depth} ${model.grid.width}×${model.grid.depth}`
      : "",
  ];
  return normalizeSearchText(parts.join(" "));
}

export function isCadFormat(format: string): boolean {
  return CAD_FORMATS.includes(format.toLowerCase());
}

export function hasCadFile(model: ModelRecord): boolean {
  return [...model.formats, ...Object.keys(model.files)].some(isCadFormat);
}

export function filtersFromSearchParams(params: URLSearchParams): FilterState {
  const sortParam = params.get("sort");
  const sort = SORT_OPTIONS.some((opt) => opt.value === sortParam)
    ? (sortParam as SortOption)
    : DEFAULT_FILTERS.sort;
  return {
    q: params.get("q") ?? "",
    type: params.get("type") ?? "",
    category: params.get("category") ?? "",
    gridUnit: params.get("gridUnit") ?? "",
    width: params.get("width") ?? "",
    depth: params.get("depth") ?? "",
    height: params.get("height") ?? "",
    format: (params.get("format") ?? "").toLowerCase(),
    origin: params.get("origin") ?? "",
    favorites: params.get("favorites") === "1",
    hasPreview: params.get("preview") === "1",
    hasCad: params.get("cad") === "1",
    sort,
  };
}

export function filtersToSearchParams(filters: FilterState): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.type) params.set("type", filters.type);
  if (filters.category) params.set("category", filters.category);
  if (filters.gridUnit) params.set("gridUnit", filters.gridUnit);
  if (filters.width) params.set("width", filters.width);
  if (filters.depth) params.set("depth", filters.depth);
  if (filters.height) params.set("height", filters.height);
  if (filters.format) params.set("format", filters.format);
  if (filters.origin) params.set("origin", filters.origin);
  if (filters.favorites) params.set("favorites", "1");
  if (filters.hasPreview) params.set("preview", "1");
  if (filters.hasCad) params.set("cad", "1");
  if (filters.sort !== DEFAULT_FILTERS.sort) params.set("sort", filters.sort);
  return params;
}

export function countActiveFilters(filters: FilterState): number {
  let count = 0;
  if (filters.q.trim()) count += 1;
  if (filters.type) count += 1;
  if (filters.category) count += 1;
  if (filters.gridUnit) count += 1;
  if (filters.width) count += 1;
  if (filters.depth) count += 1;
  if (filters.height) count += 1;
  if (filters.format) count += 1;
  if (filters.origin) count += 1;
  if (filters.favorites) count += 1;
  if (filters.hasPreview) count += 1;
  if (filters.hasCad) count += 1;
  return count;
}

export function filterModels(
  models: ModelRecord[],
  filters: FilterState,
  favoriteIds: ReadonlySet<string> = new Set(),
): ModelRecord[] {
  const tokens = normalizeSearchText(filters.q).split(" ").filter(Boolean);
  const gridUnitFilter = asFiniteNumber(filters.gridUnit);
  const widthFilter = filters.width === "unknown" ? null : asFiniteNumber(filters.width);
  const depthFilter = filters.depth === "unknown" ? null : asFiniteNumber(filters.depth);
  const heightFilter = filters.height === "unknown" ? null : asFiniteNumber(filters.height);

  return models.filter((model) => {
    if (filters.type && model.type !== filters.type) return false;
    if (filters.category && model.category !== filters.category) return false;
    if (filters.gridUnit && (gridUnitFilter === null || model.gridUnitMm !== gridUnitFilter)) return false;
    if (filters.width) {
      if (filters.width === "unknown") {
        if (model.grid.width !== null) return false;
      } else if (widthFilter === null || model.grid.width !== widthFilter) return false;
    }
    if (filters.depth) {
      if (filters.depth === "unknown") {
        if (model.grid.depth !== null) return false;
      } else if (depthFilter === null || model.grid.depth !== depthFilter) return false;
    }
    if (filters.height) {
      if (filters.height === "unknown") {
        if (model.grid.height !== null) return false;
      } else if (heightFilter === null || model.grid.height !== heightFilter) return false;
    }
    if (filters.format && !model.formats.includes(filters.format.toLowerCase())) return false;
    if (filters.origin && model.source.type !== filters.origin) return false;
    if (filters.favorites && !favoriteIds.has(model.id)) return false;
    if (filters.hasPreview && !model.preview) return false;
    if (filters.hasCad && !hasCadFile(model)) return false;
    if (tokens.length > 0) {
      const haystack = modelSearchText(model);
      if (!tokens.every((token) => haystack.includes(token))) return false;
    }
    return true;
  });
}

function modelArea(model: ModelRecord): number {
  if (model.grid.width === null || model.grid.depth === null) return -1;
  return model.grid.width * model.grid.depth;
}

export function sortModels(models: ModelRecord[], sort: SortOption): ModelRecord[] {
  const sorted = [...models];
  sorted.sort((a, b) => {
    switch (sort) {
      case "id-desc":
        return b.id.localeCompare(a.id);
      case "name-asc":
        return a.name.localeCompare(b.name, "en");
      case "name-desc":
        return b.name.localeCompare(a.name, "en");
      case "grid-desc":
        return modelArea(b) - modelArea(a) || a.name.localeCompare(b.name, "en");
      case "height-desc":
        return (b.grid.height ?? -1) - (a.grid.height ?? -1) || a.id.localeCompare(b.id);
      case "id-asc":
      default:
        return a.id.localeCompare(b.id);
    }
  });
  return sorted;
}

export function filterAndSortModels(
  models: ModelRecord[],
  filters: FilterState,
  favoriteIds: ReadonlySet<string> = new Set(),
): ModelRecord[] {
  return sortModels(filterModels(models, filters, favoriteIds), filters.sort);
}

export interface CatalogStats {
  total: number;
  typeCounts: Record<string, number>;
  categoryCounts: Record<string, number>;
  gridUnits: number[];
  gridUnitCounts: Record<string, number>;
  formats: string[];
  formatCount: number;
  favoritesCount: number;
}

export function computeStats(
  models: ModelRecord[],
  favoriteIds: ReadonlySet<string> = new Set(),
): CatalogStats {
  const typeCounts: Record<string, number> = { bin: 0, baseplate: 0, insert: 0, accessory: 0 };
  const categoryCounts: Record<string, number> = {};
  const gridUnitCounts: Record<string, number> = {};
  const formatSet = new Set<string>();
  for (const model of models) {
    typeCounts[model.type] = (typeCounts[model.type] ?? 0) + 1;
    categoryCounts[model.category] = (categoryCounts[model.category] ?? 0) + 1;
    gridUnitCounts[String(model.gridUnitMm)] = (gridUnitCounts[String(model.gridUnitMm)] ?? 0) + 1;
    for (const format of model.formats) formatSet.add(format.toUpperCase());
  }
  const gridUnits = Object.keys(gridUnitCounts)
    .map(Number)
    .filter((unit) => Number.isFinite(unit))
    .sort((a, b) => a - b);
  const formats = Array.from(formatSet).sort();
  const favoritesCount = models.filter((m) => favoriteIds.has(m.id)).length;
  return {
    total: models.length,
    typeCounts,
    categoryCounts,
    gridUnits,
    gridUnitCounts,
    formats,
    formatCount: formats.length,
    favoritesCount,
  };
}

export function getDistinctFilterOptions(models: ModelRecord[]) {
  const gridUnits = new Set<number>();
  const widths = new Set<number>();
  const depths = new Set<number>();
  const heights = new Set<number>();
  const formats = new Set<string>();
  const categories = new Set<string>();
  let hasUnknownWidth = false;
  let hasUnknownDepth = false;
  let hasUnknownHeight = false;
  for (const model of models) {
    if (Number.isFinite(model.gridUnitMm)) gridUnits.add(model.gridUnitMm);
    if (model.grid.width === null) hasUnknownWidth = true;
    else widths.add(model.grid.width);
    if (model.grid.depth === null) hasUnknownDepth = true;
    else depths.add(model.grid.depth);
    if (model.grid.height === null) hasUnknownHeight = true;
    else heights.add(model.grid.height);
    for (const f of model.formats) formats.add(f.toLowerCase());
    categories.add(model.category);
  }
  const numericSort = (a: number, b: number) => a - b;
  return {
    gridUnits: Array.from(gridUnits).sort(numericSort),
    widths: Array.from(widths).sort(numericSort),
    depths: Array.from(depths).sort(numericSort),
    heights: Array.from(heights).sort(numericSort),
    formats: Array.from(formats).sort(),
    categories: Array.from(categories).sort(),
    hasUnknownWidth,
    hasUnknownDepth,
    hasUnknownHeight,
  };
}

export function getRecentModels(models: ModelRecord[], count = 6): ModelRecord[] {
  return models.slice(-count).reverse();
}

export function getModelById(models: ModelRecord[], id: string): ModelRecord | undefined {
  return models.find((model) => model.id === id);
}

export function formatNumber(value: number | null | undefined, suffix = ""): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "Unknown";
  const formatted = Number.isInteger(value) ? String(value) : String(Number(value.toFixed(2)));
  return `${formatted}${suffix}`;
}

export function gridDimensionsLabel(model: ModelRecord): string {
  if (model.grid.width === null || model.grid.depth === null) return "Unknown grid";
  return `${model.grid.width} × ${model.grid.depth} Grid`;
}

export function gridUnitLabel(gridUnitMm: number): string {
  return `${formatNumber(gridUnitMm)} mm Grid`;
}

export function heightLabel(model: ModelRecord): string {
  return model.grid.height !== null ? `${model.grid.height}U Height` : "Height unknown";
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return "Unknown size";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatLabel(format: string): string {
  const upper = format.toUpperCase();
  if (upper === "STP") return "STEP";
  if (upper === "FCSTD") return "FCStd";
  return upper;
}

export function typeLabel(type: string): string {
  return TYPE_LABELS[type] ?? type;
}

export function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category;
}

export function categoryDisplay(model: ModelRecord): string {
  return `${typeLabel(model.type)} / ${categoryLabel(model.category)}`;
}

export function encodeRelativePath(relativePath: string): string {
  return relativePath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

/**
 * Resolve a repository-relative file path against the deployed base URL.
 * Works at "/" as well as below a GitHub Pages repository subpath.
 */
export function resolveAssetUrl(relativePath: string, baseUrl?: string): string {
  const base = baseUrl ?? (typeof document !== "undefined" ? document.baseURI : "http://localhost/");
  return new URL(encodeRelativePath(relativePath), base).href;
}
