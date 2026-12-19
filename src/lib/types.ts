export type ModelType = "bin" | "baseplate" | "insert" | "accessory";

export type SourceType = "custom" | "external" | "unknown";

export interface GridSize {
  width: number | null;
  depth: number | null;
  height: number | null;
}

export interface Dimensions {
  widthMm: number | null;
  depthMm: number | null;
  heightMm: number | null;
  method: string | null;
  source?: string;
}

export interface ProjectInfo {
  id: string;
  name: string;
  assemblyGrid: {
    width: number | null;
    depth: number | null;
  };
  gridUnitMm: number | null;
  position: string | null;
  pieceType: string | null;
  features: string | null;
}

export interface RelatedFile {
  label: string;
  path: string;
  format: string;
  kind?: string;
}

export interface SourceInfo {
  type: SourceType;
  author: string;
  platform: string;
  url: string | null;
  license: string;
  changes: string;
  note?: string;
}

export interface ModelRecord {
  id: string;
  name: string;
  type: ModelType;
  category: string;
  description: string;
  gridUnitMm: number;
  grid: GridSize;
  dimensions: Dimensions | null;
  formats: string[];
  files: Record<string, string>;
  sizeBytes: number | null;
  sha256: string | null;
  tags: string[];
  version: string | null;
  source: SourceInfo;
  preview: string | null;
  project: ProjectInfo | null;
  relatedFiles: RelatedFile[];
  duplicateOf: string | null;
  duplicateGroup: string | null;
  duplicateNote: string | null;
  notes: string[];
  cadRole: string | null;
  originalPath: string | null;
}

export interface Catalog {
  schemaVersion: string;
  catalogName: string;
  gridUnitMm: number;
  models: ModelRecord[];
}

export interface CatalogLoadResult {
  catalog: Catalog;
  warnings: string[];
  skipped: number;
}

export type SortOption =
  | "id-asc"
  | "id-desc"
  | "name-asc"
  | "name-desc"
  | "grid-desc"
  | "height-desc";

export const DEFAULT_GRID_UNIT_MM = 42;

export interface FilterState {
  q: string;
  type: string;
  category: string;
  gridUnit: string;
  width: string;
  depth: string;
  height: string;
  format: string;
  origin: string;
  favorites: boolean;
  hasPreview: boolean;
  hasCad: boolean;
  sort: SortOption;
}
