import type { Catalog, ModelRecord, ModelType, SourceType } from "./types";

const DEFAULT_GRID_UNIT_MM = 42;

export const CATEGORY_OPTIONS: Record<ModelType, string[]> = {
  bin: ["standard", "custom", "specialized"],
  baseplate: ["standard", "custom", "modular"],
  insert: ["dividers", "organizers", "custom"],
  accessory: ["magnets", "clips", "labels", "other"],
};

export const SUPPORTED_IMPORT_FORMATS: Record<string, { format: string; extension: string }> = {
  stl: { format: "stl", extension: "stl" },
  step: { format: "step", extension: "step" },
  stp: { format: "step", extension: "step" },
  "3mf": { format: "3mf", extension: "3mf" },
  obj: { format: "obj", extension: "obj" },
  scad: { format: "scad", extension: "scad" },
  f3d: { format: "f3d", extension: "f3d" },
  fcstd: { format: "fcstd", extension: "fcstd" },
  amf: { format: "amf", extension: "amf" },
};

export const IMPORT_ACCEPT = ".stl,.step,.stp,.3mf,.obj,.scad,.f3d,.fcstd,.amf";

export interface MeasuredDimensions {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  method: string;
  source: "stl_mesh" | "step_points";
}

export interface ParsedStlGeometry {
  positions: Float32Array;
  indices: null;
  triangles: number;
  bbox: { widthMm: number; depthMm: number; heightMm: number };
}

export interface DraftMetadata {
  name: string;
  type: ModelType;
  category: string;
  projectFolder: string;
  description: string;
  gridUnitMm: string;
  gridWidth: string;
  gridDepth: string;
  gridHeight: string;
  position: string;
  version: string;
  tags: string;
  sourceType: SourceType;
  author: string;
  platform: string;
  url: string;
  license: string;
  changes: string;
  notes: string;
}

export interface ImportDraft {
  clientId: string;
  file: File;
  fileName: string;
  format: string;
  extension: string;
  sizeBytes: number;
  sha256: string;
  measured: MeasuredDimensions | null;
  previewSupported: boolean;
  previewBytes: Uint8Array | null;
  previewError: string | null;
  metadata: DraftMetadata;
  sourceHint?: string;
}

export interface FilenameHints {
  width: number | null;
  depth: number | null;
  height: number | null;
  gridUnitMm: number | null;
  version: string | null;
  descriptionSlug: string;
  productNames: string[];
}

export interface CommitPlan {
  errors: string[];
  warnings: string[];
  updatedCatalog: Catalog;
  entries: ModelRecord[];
  modelUploads: { path: string; draft: ImportDraft }[];
  previewUploads: { path: string; bytes: Uint8Array }[];
  catalogJson: string;
}

export function formatFromFileName(fileName: string): { format: string; extension: string } | null {
  const ext = fileName.includes(".") ? fileName.split(".").pop()!.toLowerCase() : "";
  return SUPPORTED_IMPORT_FORMATS[ext] ?? null;
}

export function normalizeExtension(ext: string): string {
  const lower = ext.toLowerCase().replace(/^\./, "");
  return SUPPORTED_IMPORT_FORMATS[lower]?.extension ?? lower;
}

export function formatModelNumber(value: number): string {
  if (!Number.isFinite(value)) return "";
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : String(rounded).replace(/0+$/, "").replace(/\.$/, "");
}

export function slugify(value: string): string {
  return value
    .replace(/ä/gi, "ae")
    .replace(/ö/gi, "oe")
    .replace(/ü/gi, "ue")
    .replace(/ß/g, "ss")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

export function titleCaseFromSlug(slug: string): string {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => (word.length <= 2 && ["4", "3", "2", "u", "v"].includes(word) ? word.toUpperCase() : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

const TRANSLATIONS: Array<[RegExp, string]> = [
  [/\brundschale\b/gi, "round tray"],
  [/\bschraubenorganizer\b/gi, "screw organizer"],
  [/\bschrauben\b/gi, "screw"],
  [/\bstiftehalter\b/gi, "pen holder"],
  [/\bstifte\b/gi, "pens"],
  [/\bdrehbank\b/gi, "lathe"],
  [/\bzubeh(?:ö|oe)r\b/gi, "accessories"],
  [/\bwinkelmesser\b/gi, "angle gauge"],
  [/\bentfernungsmesser\b/gi, "distance meter"],
  [/\bgeschlossen\b/gi, "closed"],
  [/\bgrundplatte\b/gi, "baseplate"],
  [/\bbasisplatte\b/gi, "baseplate"],
  [/\bplatte\b/gi, "baseplate"],
  [/\bhalter\b/gi, "holder"],
  [/\bschale\b/gi, "tray"],
  [/\bdeckel\b/gi, "lid"],
  [/\bkasten\b/gi, "box"],
  [/\bkaesten\b/gi, "boxes"],
  [/\bk(?:ä|ae)sten\b/gi, "boxes"],
  [/\bbeh(?:ä|ae)lter\b/gi, "container"],
  [/\beinsatz\b/gi, "insert"],
  [/\bteiler\b/gi, "divider"],
  [/\betikett\b/gi, "label"],
  [/\bunbenannt\b/gi, ""],
  [/\bgridfinity\b/gi, ""],
  [/\bgf\b/gi, ""],
];

export function translateDescription(raw: string): string {
  let text = raw;
  for (const [pattern, replacement] of TRANSLATIONS) {
    text = text.replace(pattern, replacement);
  }
  return text;
}

export function parseFilenameHints(fileName: string): FilenameHints {
  const withoutExt = fileName.includes(".") ? fileName.slice(0, fileName.lastIndexOf(".")) : fileName;
  const normalized = withoutExt
    .replace(/[_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const lower = normalized.toLowerCase();

  let width: number | null = null;
  let depth: number | null = null;
  let height: number | null = null;
  let version: string | null = null;
  const gridUnitMatch = lower.match(/(?:^|[\s_-])(42|50)mm(?=$|[\s_-])/i);
  const gridUnitMm = gridUnitMatch ? Number(gridUnitMatch[1]) : null;

  const versionMatch = lower.match(/(?:^|[\s-])(v\d+)(?=$|[\s-])/i);
  if (versionMatch) version = versionMatch[1].toLowerCase();

  // Find an explicit grid token like "2x3", "1x1x6" or "3.5x3".
  let dimSpan: [number, number] | null = null;
  const dimRegex = /(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/gi;
  let match: RegExpExecArray | null;
  while ((match = dimRegex.exec(lower)) !== null) {
    const after = lower.slice(match.index + match[0].length);
    const before = lower.slice(0, match.index);
    const hasMmAfter = /^\s*mm\b/.test(after);
    const hasMmBefore = /\d+(?:\.\d+)?mm$/.test(before);
    const nums = [match[1], match[2], match[3]].filter((v): v is string => Boolean(v)).map(Number);
    if (hasMmAfter || hasMmBefore) continue;
    if (nums.some((n) => !Number.isFinite(n) || n <= 0 || n > 30)) continue;
    width = nums[0];
    depth = nums[1];
    if (nums.length === 3) height = nums[2];
    dimSpan = [match.index, match.index + match[0].length];
    break;
  }

  if (height === null) {
    const heightMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:u|h)(?=$|[\s-])/i);
    if (heightMatch) {
      const h = Number(heightMatch[1]);
      if (Number.isFinite(h) && h > 0 && h <= 30) height = h;
    }
  }

  let descRaw = normalized;
  if (dimSpan) {
    descRaw = `${descRaw.slice(0, dimSpan[0])} ${descRaw.slice(dimSpan[1])}`;
  }
  descRaw = descRaw
    .replace(/(?:^|[\s-])v\d+(?=$|[\s-])/gi, " ")
    .replace(/(?:^|[\s-])\d+(?:\.\d+)?\s*(?:u|h)(?=$|[\s-])/gi, " ")
    .replace(/(?:^|[\s-])(?:42|50)mm(?=$|[\s-])/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  const translated = translateDescription(descRaw);
  const descriptionSlug = slugify(translated) || "model";

  return { width, depth, height, gridUnitMm, version, descriptionSlug, productNames: [] };
}

export function detectTypeAndCategory(fileName: string, descriptionSlug: string): { type: ModelType; category: string } {
  const haystack = `${fileName} ${descriptionSlug}`.toLowerCase();
  let type: ModelType = "bin";
  if (/(accessor|zubeh(?:ö|oe)r|clip|magnet|strap)/.test(haystack)) type = "accessory";
  else if (/(baseplate|base[- ]?plate|grundplatte|basisplatte|platte|plate|padded)/.test(haystack)) type = "baseplate";
  else if (/(insert|divider|teiler|einsatz|separator)/.test(haystack)) type = "insert";
  else if (/(bin|box|beh(?:ä|ae)lter|container|tray|schale|organizer|holder|halter|rundschale)/.test(haystack)) type = "bin";

  let category = CATEGORY_OPTIONS[type][0];
  if (type === "bin") {
    if (/(rundschale|round[- ]?tray|custom|catch[- ]?all|beta)/.test(haystack)) category = "custom";
    else if (/(specialized|screw|organizer|holder|halter|lathe|drehbank|pen|stift|gauge|winkelmesser|laser|chuck|faceplate|gears)/.test(haystack)) category = "specialized";
    else category = "standard";
  } else if (type === "baseplate") {
    category = /(padded|modular)/.test(haystack) ? "modular" : "standard";
  } else if (type === "insert") {
    category = /(divider|teiler)/.test(haystack) ? "dividers" : "organizers";
  } else if (type === "accessory") {
    if (/(label|etikett)/.test(haystack)) category = "labels";
    else if (/magnet/.test(haystack)) category = "magnets";
    else if (/clip/.test(haystack)) category = "clips";
    else category = "other";
  }
  return { type, category };
}

export function parseBinaryStlGeometry(buffer: ArrayBuffer): ParsedStlGeometry {
  if (buffer.byteLength < 84) throw new Error("STL file is too small.");
  const view = new DataView(buffer);
  const triangleCount = view.getUint32(80, true);
  if (triangleCount === 0 || 84 + triangleCount * 50 !== buffer.byteLength) {
    throw new Error("STL is not a valid binary STL file.");
  }
  const positions = new Float32Array(triangleCount * 9);
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  let out = 0;
  for (let i = 0; i < triangleCount; i += 1) {
    const base = 84 + i * 50 + 12;
    for (let v = 0; v < 3; v += 1) {
      const offset = base + v * 12;
      const x = view.getFloat32(offset, true);
      const y = view.getFloat32(offset + 4, true);
      const z = view.getFloat32(offset + 8, true);
      positions[out++] = x;
      positions[out++] = y;
      positions[out++] = z;
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (z < minZ) minZ = z;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
      if (z > maxZ) maxZ = z;
    }
  }
  return {
    positions,
    indices: null,
    triangles: triangleCount,
    bbox: {
      widthMm: Math.round((maxX - minX) * 1000) / 1000,
      depthMm: Math.round((maxY - minY) * 1000) / 1000,
      heightMm: Math.round((maxZ - minZ) * 1000) / 1000,
    },
  };
}

export function parseAsciiStlGeometry(text: string): ParsedStlGeometry {
  const vertices: number[] = [];
  const regex = /vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    vertices.push(Number(match[1]), Number(match[2]), Number(match[3]));
  }
  if (vertices.length < 9 || vertices.length % 9 !== 0) {
    throw new Error("Could not parse ASCII STL geometry.");
  }
  const positions = new Float32Array(vertices);
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]);
    minY = Math.min(minY, positions[i + 1]);
    minZ = Math.min(minZ, positions[i + 2]);
    maxX = Math.max(maxX, positions[i]);
    maxY = Math.max(maxY, positions[i + 1]);
    maxZ = Math.max(maxZ, positions[i + 2]);
  }
  return {
    positions,
    indices: null,
    triangles: positions.length / 9,
    bbox: {
      widthMm: Math.round((maxX - minX) * 1000) / 1000,
      depthMm: Math.round((maxY - minY) * 1000) / 1000,
      heightMm: Math.round((maxZ - minZ) * 1000) / 1000,
    },
  };
}

export function parseStlGeometry(buffer: ArrayBuffer): ParsedStlGeometry {
  if (buffer.byteLength >= 84) {
    const view = new DataView(buffer);
    const n = view.getUint32(80, true);
    if (n > 0 && 84 + n * 50 === buffer.byteLength) {
      return parseBinaryStlGeometry(buffer);
    }
  }
  const text = new TextDecoder().decode(buffer);
  if (/^\s*solid\b/i.test(text)) {
    return parseAsciiStlGeometry(text);
  }
  throw new Error("Unsupported or corrupt STL file (neither binary nor ASCII STL).");
}

export function scanStepText(text: string): { bbox: { widthMm: number; depthMm: number; heightMm: number } | null; productNames: string[] } {
  const xs: number[] = [];
  const ys: number[] = [];
  const zs: number[] = [];
  const pointRegex = /CARTESIAN_POINT\s*\(\s*'[^']*'\s*,\s*\(\s*([-+0-9.eE]+)\s*,\s*([-+0-9.eE]+)\s*,\s*([-+0-9.eE]+)\s*\)/g;
  let match: RegExpExecArray | null;
  while ((match = pointRegex.exec(text)) !== null) {
    const x = Number(match[1]);
    const y = Number(match[2]);
    const z = Number(match[3]);
    if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
      xs.push(x);
      ys.push(y);
      zs.push(z);
    }
  }
  const productNames: string[] = [];
  const productRegex = /PRODUCT\s*\(\s*'([^']*)'\s*,\s*'([^']*)'/g;
  while ((match = productRegex.exec(text)) !== null) {
    for (const value of [match[1], match[2]]) {
      if (value && !/open cascade/i.test(value) && !productNames.includes(value)) {
        productNames.push(value);
      }
    }
  }
  if (xs.length === 0) return { bbox: null, productNames };
  // STEP files are usually in millimetres, but some CAD exports store raw
  // coordinates in metres (SI_UNIT($,.METRE.) without a MILLI prefix).
  // Convert such files to millimetres so measured extents stay comparable.
  const hasMillimetreLengthUnit =
    /LENGTH_UNIT\(\)\s*NAMED_UNIT\(\*\)\s*SI_UNIT\(\s*\.MILLI\.\s*,\s*\.METRE\.\s*\)/.test(text);
  const hasMetreLengthUnit =
    /LENGTH_UNIT\(\)\s*NAMED_UNIT\(\*\)\s*SI_UNIT\(\s*\$\s*,\s*\.METRE\.\s*\)/.test(text);
  const lengthScale = !hasMillimetreLengthUnit && hasMetreLengthUnit ? 1000 : 1;
  const width = (Math.max(...xs) - Math.min(...xs)) * lengthScale;
  const depth = (Math.max(...ys) - Math.min(...ys)) * lengthScale;
  const height = (Math.max(...zs) - Math.min(...zs)) * lengthScale;
  return {
    bbox: {
      widthMm: Math.round(width * 100) / 100,
      depthMm: Math.round(depth * 100) / 100,
      heightMm: Math.round(height * 100) / 100,
    },
    productNames,
  };
}

export function cellsFromFootprintMm(mm: number, gridUnitMm = DEFAULT_GRID_UNIT_MM): number | null {
  if (!Number.isFinite(mm) || mm <= 0 || !Number.isFinite(gridUnitMm) || gridUnitMm <= 0) return null;
  const units = (mm + 0.5) / gridUnitMm;
  const rounded = Math.round(units * 2) / 2;
  if (rounded < 0.5 || rounded > 30) return null;
  return Math.abs(units - rounded) <= 0.07 ? rounded : null;
}

export function heightUnitsFromMm(mm: number): number | null {
  if (!Number.isFinite(mm) || mm <= 0) return null;
  const units = mm / 7;
  for (const candidate of [Math.round(units), Math.round(units * 2) / 2]) {
    if (candidate >= 1 && candidate <= 30 && Math.abs(units - candidate) <= 0.08) return candidate;
  }
  return null;
}

export function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  return crypto.subtle.digest("SHA-256", buffer).then((digest) =>
    Array.from(new Uint8Array(digest))
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join(""),
  );
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, "");
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function decodeBase64Utf8(base64: string): string {
  return new TextDecoder("utf-8").decode(base64ToBytes(base64));
}

export function encodeUtf8Base64(text: string): string {
  return bytesToBase64(new TextEncoder().encode(text));
}

export function defaultTags(
  meta: Pick<DraftMetadata, "type" | "category" | "description" | "gridUnitMm" | "gridHeight" | "version">,
  format: string,
): string {
  const words = slugify(meta.description).split("-").filter((word) => word.length > 1);
  const height = meta.gridHeight.trim();
  const gridUnit = meta.gridUnitMm?.trim() || String(DEFAULT_GRID_UNIT_MM);
  const tags = [
    meta.type,
    meta.category,
    ...words.slice(0, 4),
    ...(gridUnit !== String(DEFAULT_GRID_UNIT_MM) ? [`${gridUnit}mm`] : []),
    ...(height ? [`${height}u`] : []),
    ...(meta.version.trim() ? [slugify(meta.version)] : []),
    format,
    ...(format === "step" ? ["cad"] : []),
  ];
  return Array.from(new Set(tags.filter(Boolean))).join(", ");
}

export function parseTags(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(",")
        .map((tag) => slugify(tag))
        .filter(Boolean),
    ),
  );
}

export function parseOptionalNumber(value: string): number | null {
  const trimmed = value.trim().replace(",", ".");
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

export function gridValuesFromInput(meta: Pick<DraftMetadata, "gridWidth" | "gridDepth" | "gridHeight">): {
  width: number | null;
  depth: number | null;
  height: number | null;
  errors: string[];
} {
  const errors: string[] = [];
  const width = parseOptionalNumber(meta.gridWidth);
  const depth = parseOptionalNumber(meta.gridDepth);
  const height = parseOptionalNumber(meta.gridHeight);
  if (meta.gridWidth.trim() && width === null) errors.push("Grid width must be a number or empty.");
  if (meta.gridDepth.trim() && depth === null) errors.push("Grid depth must be a number or empty.");
  if (meta.gridHeight.trim() && height === null) errors.push("Grid height must be a number or empty.");
  if (width !== null && width <= 0) errors.push("Grid width must be greater than 0.");
  if (depth !== null && depth <= 0) errors.push("Grid depth must be greater than 0.");
  if (height !== null && height <= 0) errors.push("Grid height must be greater than 0.");
  if ((width === null) !== (depth === null)) errors.push("Enter both grid width and depth, or leave both empty.");
  return { width, depth, height, errors };
}

export function categoryFolder(type: ModelType, category: string, projectFolder = ""): string | null {
  if (!CATEGORY_OPTIONS[type]?.includes(category)) return null;
  if (type === "baseplate" && category === "modular") {
    const projectSlug = slugify(projectFolder);
    if (!projectSlug) return null;
    return `baseplates/modular/${projectSlug}`;
  }
  const top = type === "bin" ? "bins" : type === "baseplate" ? "baseplates" : type === "insert" ? "inserts" : "accessories";
  return `${top}/${category}`;
}

export function buildModelFilename(
  meta: Pick<DraftMetadata, "type" | "description" | "gridWidth" | "gridDepth" | "gridHeight" | "version"> &
    Partial<Pick<DraftMetadata, "gridUnitMm" | "position">>,
  extension: string,
): { filename: string; errors: string[] } {
  const errors: string[] = [];
  const grid = gridValuesFromInput(meta);
  errors.push(...grid.errors);
  const gridUnitRaw = (meta.gridUnitMm ?? String(DEFAULT_GRID_UNIT_MM)).trim();
  const gridUnitMm = gridUnitRaw ? parseOptionalNumber(gridUnitRaw) : DEFAULT_GRID_UNIT_MM;
  if (gridUnitMm === null || gridUnitMm <= 0) errors.push("Grid unit must be a positive number of millimetres.");
  const descriptionSlug = slugify(meta.description);
  if (!descriptionSlug) errors.push("Description is required to build the filename.");
  const parts = ["gf", meta.type];
  if (gridUnitMm !== null && gridUnitMm > 0 && gridUnitMm !== DEFAULT_GRID_UNIT_MM) {
    parts.push(`${formatModelNumber(gridUnitMm)}mm`);
  }
  if (grid.width !== null && grid.depth !== null) {
    parts.push(`${formatModelNumber(grid.width)}x${formatModelNumber(grid.depth)}`);
  }
  if (grid.height !== null) parts.push(`${formatModelNumber(grid.height)}u`);
  if (descriptionSlug) parts.push(descriptionSlug);
  const positionRaw = (meta.position ?? "").trim();
  if (positionRaw) {
    const positionSlug = slugify(positionRaw);
    if (positionSlug) parts.push(positionSlug);
    else errors.push("Position may only contain letters, digits and hyphens.");
  }
  const versionRaw = meta.version.trim().toLowerCase();
  if (versionRaw) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(versionRaw)) errors.push("Version may only contain lowercase letters, digits and hyphens.");
    else parts.push(versionRaw);
  }
  const ext = normalizeExtension(extension).toLowerCase();
  if (!/^[a-z0-9]+$/.test(ext)) errors.push("Unsupported file extension.");
  const filename = `${parts.join("_")}.${ext}`;
  if (!/^[a-z0-9_.-]+$/.test(filename)) errors.push("Filename contains invalid characters.");
  if (filename.length > 140) errors.push("Generated filename is too long (max 140 characters).");
  return { filename, errors };
}

const ID_PREFIX: Record<ModelType, string> = {
  bin: "GF-BIN",
  baseplate: "GF-BASE",
  insert: "GF-INS",
  accessory: "GF-ACC",
};

export function nextModelId(type: ModelType, existingIds: Iterable<string>, offset = 0): string {
  const prefix = ID_PREFIX[type];
  let max = 0;
  const regex = new RegExp(`^${prefix}-(\\d+)$`);
  for (const id of existingIds) {
    const match = id.match(regex);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}-${String(max + 1 + offset).padStart(4, "0")}`;
}

export function suggestMetadataFromScan(args: {
  fileName: string;
  format: string;
  measured: MeasuredDimensions | null;
  productNames?: string[];
  gridUnitMm?: number;
}): DraftMetadata {
  const hints = parseFilenameHints(args.fileName);
  const detected = detectTypeAndCategory(args.fileName, hints.descriptionSlug);
  const measured = args.measured;
  const gridUnitMm = hints.gridUnitMm ?? args.gridUnitMm ?? DEFAULT_GRID_UNIT_MM;
  let width = hints.width;
  let depth = hints.depth;
  let height = hints.height;
  if ((width === null || depth === null) && measured) {
    width = width ?? cellsFromFootprintMm(measured.widthMm, gridUnitMm);
    depth = depth ?? cellsFromFootprintMm(measured.depthMm, gridUnitMm);
  }
  if (height === null && measured && gridUnitMm === DEFAULT_GRID_UNIT_MM) {
    height = heightUnitsFromMm(measured.heightMm);
  }
  let description = hints.descriptionSlug;
  if (description === "model" && args.productNames?.length) {
    description = slugify(translateDescription(args.productNames[0])) || "model";
  }
  const widthStr = width !== null ? formatModelNumber(width) : "";
  const depthStr = depth !== null ? formatModelNumber(depth) : "";
  const heightStr = height !== null ? formatModelNumber(height) : "";
  const baseName = titleCaseFromSlug(description);
  const nameParts = [baseName];
  if (width !== null && depth !== null) nameParts.push(`${widthStr}×${depthStr}`);
  if (height !== null) nameParts.push(`${heightStr}U`);
  const name = nameParts.join(" ");
  const version = hints.version ?? "";
  const meta: DraftMetadata = {
    name,
    type: detected.type,
    category: detected.category,
    projectFolder: "",
    description: `${baseName}.`,
    gridUnitMm: formatModelNumber(gridUnitMm),
    gridWidth: widthStr,
    gridDepth: depthStr,
    gridHeight: heightStr,
    position: "",
    version,
    tags: "",
    sourceType: "unknown",
    author: "Unknown",
    platform: "Unknown",
    url: "",
    license: "Unknown",
    changes: "None — file content unmodified; standardized filename applied on import.",
    notes: "",
  };
  meta.tags = defaultTags(meta, args.format);
  return meta;
}

export function buildCatalogEntry(args: {
  id: string;
  draft: ImportDraft;
  filePath: string;
  previewPath: string | null;
}): ModelRecord {
  const { id, draft, filePath, previewPath } = args;
  const meta = draft.metadata;
  const grid = gridValuesFromInput(meta);
  const gridUnitMm = parseOptionalNumber(meta.gridUnitMm) ?? DEFAULT_GRID_UNIT_MM;
  const sourceUrl = meta.url.trim() || null;
  const sourceType: SourceType = ["custom", "external", "unknown"].includes(meta.sourceType) ? meta.sourceType : "unknown";
  const cadRole =
    draft.format === "step"
      ? "STEP CAD exchange geometry"
      : draft.format === "stl"
        ? "STL print mesh"
        : `${draft.format.toUpperCase()} model file`;
  const notes = meta.notes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const record: ModelRecord = {
    id,
    name: meta.name.trim() || meta.description.trim() || "New model",
    type: meta.type,
    category: meta.category,
    description: meta.description.trim(),
    gridUnitMm: gridUnitMm > 0 ? gridUnitMm : DEFAULT_GRID_UNIT_MM,
    grid: { width: grid.width, depth: grid.depth, height: grid.height },
    dimensions: draft.measured
      ? {
          widthMm: draft.measured.widthMm,
          depthMm: draft.measured.depthMm,
          heightMm: draft.measured.heightMm,
          method: draft.measured.method,
          source: draft.measured.source,
        }
      : null,
    formats: [draft.format],
    files: { [draft.format]: filePath },
    sizeBytes: draft.sizeBytes,
    sha256: draft.sha256,
    tags: parseTags(meta.tags),
    version: meta.version.trim().toLowerCase() || null,
    source: {
      type: sourceType,
      author: meta.author.trim() || "Unknown",
      platform: meta.platform.trim() || "Unknown",
      url: sourceUrl,
      license: meta.license.trim() || "Unknown",
      changes: meta.changes.trim() || "Unknown",
    },
    preview: previewPath,
    project: null,
    relatedFiles: [],
    duplicateOf: null,
    duplicateGroup: null,
    duplicateNote: null,
    notes,
    cadRole,
    originalPath: draft.fileName,
  };
  return record;
}

export function validateDraft(args: {
  draft: ImportDraft;
  id: string;
  catalog: Catalog;
  existingPaths: ReadonlySet<string>;
  batchHashes?: ReadonlySet<string>;
}): { errors: string[]; warnings: string[]; filePath: string | null; previewPath: string | null; filename: string } {
  const { draft, id, catalog, existingPaths } = args;
  const errors: string[] = [];
  const warnings: string[] = [];
  const meta = draft.metadata;
  const filenameResult = buildModelFilename(meta, draft.extension);
  errors.push(...filenameResult.errors);
  if (!meta.name.trim()) errors.push("Model name is required.");
  if (!meta.description.trim()) errors.push("Description is required.");
  const gridUnitMm = parseOptionalNumber(meta.gridUnitMm);
  if (gridUnitMm === null || gridUnitMm <= 0) errors.push("Grid unit must be a positive number of millimetres.");
  if (meta.url.trim() && !/^https?:\/\/\S+$/i.test(meta.url.trim())) {
    errors.push("Original URL must start with http:// or https:// or be empty.");
  }
  const folder = categoryFolder(meta.type, meta.category, meta.projectFolder);
  if (!folder) {
    errors.push(meta.type === "baseplate" && meta.category === "modular" ? "Project folder is required for modular baseplates." : "Select a valid category for this model type.");
  }
  const filePath = folder ? `${folder}/${filenameResult.filename}` : null;
  const previewPath = draft.previewBytes ? `assets/images/previews/${id}.png` : null;

  if (id && catalog.models.some((model) => model.id === id)) {
    errors.push(`Model ID ${id} already exists in the catalog.`);
  }
  const existingSha = catalog.models.find((model) => model.sha256 === draft.sha256);
  if (existingSha) {
    errors.push(`Exact duplicate of existing model ${existingSha.id} (${existingSha.name}) — identical SHA-256.`);
  }
  if (args.batchHashes?.has(draft.sha256)) {
    errors.push("Another selected file has the same SHA-256 hash (duplicate in this batch).");
  }
  if (filePath) {
    if (existingPaths.has(filePath)) errors.push(`Target path already exists in the repository: ${filePath}`);
    const duplicateName = catalog.models.find((model) => Object.values(model.files).includes(filePath));
    if (duplicateName) errors.push(`Target path is already referenced by ${duplicateName.id}.`);
  }
  if (draft.sizeBytes > 95 * 1024 * 1024) {
    errors.push("File exceeds 95 MB (GitHub single-file commit limit consideration).");
  }
  if (!draft.previewBytes) {
    warnings.push(
      draft.previewError
        ? `Preview not available: ${draft.previewError}. The model will use the placeholder image.`
        : "No preview image generated; the UI will show a placeholder.",
    );
  }
  return { errors, warnings, filePath, previewPath, filename: filenameResult.filename };
}

export function prepareCommitPlan(items: ImportDraft[], catalog: Catalog, existingPaths: ReadonlySet<string>): CommitPlan {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (items.length === 0) errors.push("Select at least one model file.");
  const existingIds = catalog.models.map((model) => model.id);
  const seenHashes = new Set<string>();
  const seenPaths = new Set<string>();
  const countsByType: Partial<Record<ModelType, number>> = {};
  const entries: ModelRecord[] = [];
  const modelUploads: { path: string; draft: ImportDraft }[] = [];
  const previewUploads: { path: string; bytes: Uint8Array }[] = [];

  for (const draft of items) {
    const offset = countsByType[draft.metadata.type] ?? 0;
    const id = nextModelId(draft.metadata.type, existingIds, offset);
    countsByType[draft.metadata.type] = offset + 1;
    const batchHashes = new Set(seenHashes);
    const validation = validateDraft({
      draft,
      id,
      catalog,
      existingPaths,
      batchHashes,
    });
    for (const error of validation.errors) errors.push(`${draft.fileName}: ${error}`);
    for (const warning of validation.warnings) warnings.push(`${draft.fileName}: ${warning}`);
    if (validation.errors.length > 0 || !validation.filePath) continue;
    if (seenPaths.has(validation.filePath)) {
      errors.push(`${draft.fileName}: duplicate target path ${validation.filePath}`);
      continue;
    }
    seenHashes.add(draft.sha256);
    seenPaths.add(validation.filePath);
    const entry = buildCatalogEntry({ id, draft, filePath: validation.filePath, previewPath: validation.previewPath });
    entries.push(entry);
    modelUploads.push({ path: validation.filePath, draft });
    if (draft.previewBytes && validation.previewPath) {
      previewUploads.push({ path: validation.previewPath, bytes: draft.previewBytes });
    }
  }

  const updatedCatalog: Catalog = {
    ...catalog,
    models: [...catalog.models, ...entries],
  };
  return {
    errors,
    warnings,
    updatedCatalog,
    entries,
    modelUploads,
    previewUploads,
    catalogJson: JSON.stringify(updatedCatalog, null, 2) + "\n",
  };
}
