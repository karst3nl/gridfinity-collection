import { useEffect, useMemo, useState } from "react";
import type { RouteState } from "../hooks/useHashRoute";
import { useFavorites } from "../hooks/useFavorites";
import type { FilterState, ModelRecord } from "../lib/types";
import {
  categoryLabel,
  countActiveFilters,
  DEFAULT_FILTERS,
  filterAndSortModels,
  filtersFromSearchParams,
  filtersToSearchParams,
  formatLabel,
  getDistinctFilterOptions,
  gridUnitLabel,
  ORIGIN_LABELS,
  SORT_OPTIONS,
  typeLabel,
} from "../lib/catalog";
import { Icon } from "../components/Icon";
import { ModelCard } from "../components/ModelCard";
import { SearchBar } from "../components/SearchBar";

interface ModelsPageProps {
  models: ModelRecord[];
  route: RouteState;
  navigate: (path: string, options?: { replace?: boolean; params?: URLSearchParams }) => void;
}

interface FilterControlsProps {
  filters: FilterState;
  update: (patch: Partial<FilterState>) => void;
  options: ReturnType<typeof getDistinctFilterOptions>;
  typeCounts: Record<string, number>;
  onReset: () => void;
  resultCount: number;
  compactFooter?: boolean;
  onClose?: () => void;
}

function FilterControls({
  filters,
  update,
  options,
  typeCounts,
  onReset,
  resultCount,
  compactFooter = false,
  onClose,
}: FilterControlsProps) {
  const activeCount = countActiveFilters(filters);
  return (
    <div className="filter-controls" data-testid="filter-panel">
      <div className="filter-group">
        <label className="field-label" htmlFor="filter-type">
          Model type
        </label>
        <select
          id="filter-type"
          className="select"
          value={filters.type}
          onChange={(event) => update({ type: event.target.value })}
        >
          <option value="">All types</option>
          {(["bin", "baseplate", "insert", "accessory"] as const).map((type) => (
            <option key={type} value={type}>
              {typeLabel(type)} ({typeCounts[type] ?? 0})
            </option>
          ))}
        </select>
      </div>

      <div className="filter-group">
        <label className="field-label" htmlFor="filter-category">
          Category
        </label>
        <select
          id="filter-category"
          className="select"
          value={filters.category}
          onChange={(event) => update({ category: event.target.value })}
        >
          <option value="">All categories</option>
          {options.categories.map((category) => (
            <option key={category} value={category}>
              {categoryLabel(category)}
            </option>
          ))}
        </select>
      </div>

      <div className="filter-group">
        <label className="field-label" htmlFor="filter-grid-unit">
          Grid unit
        </label>
        <select
          id="filter-grid-unit"
          className="select"
          value={filters.gridUnit}
          onChange={(event) => update({ gridUnit: event.target.value })}
        >
          <option value="">All grid units</option>
          {options.gridUnits.map((unit) => (
            <option key={unit} value={String(unit)}>
              {gridUnitLabel(unit)}
            </option>
          ))}
        </select>
      </div>

      <fieldset className="filter-fieldset">
        <legend className="field-label">Grid size</legend>
        <div className="filter-grid-3">
          <div>
            <label className="sub-label" htmlFor="filter-width">
              Width
            </label>
            <select
              id="filter-width"
              className="select"
              value={filters.width}
              onChange={(event) => update({ width: event.target.value })}
            >
              <option value="">Any</option>
              {options.widths.map((width) => (
                <option key={width} value={String(width)}>
                  {width}
                </option>
              ))}
              {options.hasUnknownWidth && <option value="unknown">Unknown</option>}
            </select>
          </div>
          <div>
            <label className="sub-label" htmlFor="filter-depth">
              Depth
            </label>
            <select
              id="filter-depth"
              className="select"
              value={filters.depth}
              onChange={(event) => update({ depth: event.target.value })}
            >
              <option value="">Any</option>
              {options.depths.map((depth) => (
                <option key={depth} value={String(depth)}>
                  {depth}
                </option>
              ))}
              {options.hasUnknownDepth && <option value="unknown">Unknown</option>}
            </select>
          </div>
          <div>
            <label className="sub-label" htmlFor="filter-height">
              Height
            </label>
            <select
              id="filter-height"
              className="select"
              value={filters.height}
              onChange={(event) => update({ height: event.target.value })}
            >
              <option value="">Any</option>
              {options.heights.map((height) => (
                <option key={height} value={String(height)}>
                  {height}U
                </option>
              ))}
              {options.hasUnknownHeight && <option value="unknown">Unknown</option>}
            </select>
          </div>
        </div>
      </fieldset>

      <div className="filter-group">
        <label className="field-label" htmlFor="filter-format">
          File format
        </label>
        <select
          id="filter-format"
          className="select"
          value={filters.format}
          onChange={(event) => update({ format: event.target.value })}
        >
          <option value="">All formats</option>
          {options.formats.map((format) => (
            <option key={format} value={format}>
              {formatLabel(format)}
            </option>
          ))}
          <option value="3mf" disabled>
            3MF (not in collection)
          </option>
          <option value="scad" disabled>
            SCAD (not in collection)
          </option>
          <option value="obj" disabled>
            OBJ (not in collection)
          </option>
        </select>
      </div>

      <div className="filter-group">
        <label className="field-label" htmlFor="filter-origin">
          Origin
        </label>
        <select
          id="filter-origin"
          className="select"
          value={filters.origin}
          onChange={(event) => update({ origin: event.target.value })}
        >
          <option value="">All origins</option>
          <option value="unknown">{ORIGIN_LABELS.unknown}</option>
          <option value="custom">{ORIGIN_LABELS.custom}</option>
          <option value="external">{ORIGIN_LABELS.external}</option>
        </select>
      </div>

      <fieldset className="filter-fieldset">
        <legend className="field-label">More filters</legend>
        <label className="check-toggle" htmlFor="filter-favorites">
          <input
            id="filter-favorites"
            type="checkbox"
            checked={filters.favorites}
            onChange={(event) => update({ favorites: event.target.checked })}
          />
          <span className="check-toggle__box" aria-hidden="true">
            <Icon name="check" size={13} />
          </span>
          <span>Favorites only</span>
        </label>
        <label className="check-toggle" htmlFor="filter-preview">
          <input
            id="filter-preview"
            type="checkbox"
            checked={filters.hasPreview}
            onChange={(event) => update({ hasPreview: event.target.checked })}
          />
          <span className="check-toggle__box" aria-hidden="true">
            <Icon name="check" size={13} />
          </span>
          <span>With preview image</span>
        </label>
        <label className="check-toggle" htmlFor="filter-cad">
          <input
            id="filter-cad"
            type="checkbox"
            checked={filters.hasCad}
            onChange={(event) => update({ hasCad: event.target.checked })}
          />
          <span className="check-toggle__box" aria-hidden="true">
            <Icon name="check" size={13} />
          </span>
          <span>With CAD files (STEP, etc.)</span>
        </label>
      </fieldset>

      <div className="filter-actions">
        <button
          type="button"
          className="btn btn--ghost"
          onClick={onReset}
          disabled={activeCount === 0 && filters.sort === DEFAULT_FILTERS.sort}
          id="filters-reset"
        >
          <Icon name="reset" size={16} /> Reset all filters
        </button>
        {compactFooter && onClose && (
          <button type="button" className="btn btn--primary" onClick={onClose}>
            Show {resultCount} result{resultCount === 1 ? "" : "s"}
          </button>
        )}
      </div>
    </div>
  );
}

export function ModelsPage({ models, route, navigate }: ModelsPageProps) {
  const { favorites } = useFavorites();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filters = useMemo(() => filtersFromSearchParams(route.params), [route.params]);
  const options = useMemo(() => getDistinctFilterOptions(models), [models]);
  const filtered = useMemo(
    () => filterAndSortModels(models, filters, favorites),
    [models, filters, favorites],
  );
  const typeCounts = useMemo(() => {
    const counts: Record<string, number> = { bin: 0, baseplate: 0, insert: 0, accessory: 0 };
    for (const model of models) counts[model.type] = (counts[model.type] ?? 0) + 1;
    return counts;
  }, [models]);

  useEffect(() => {
    if (!filtersOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFiltersOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [filtersOpen]);

  const update = (patch: Partial<FilterState>) => {
    const next = { ...filters, ...patch };
    navigate("/models", { replace: true, params: filtersToSearchParams(next) });
  };

  const reset = () => {
    navigate("/models", { replace: true });
  };

  const activeCount = countActiveFilters(filters);
  const pageTitle = filters.type ? typeLabel(filters.type) : "Model Library";
  const pageSubtitle = filters.type
    ? `Browse the ${typeLabel(filters.type).toLowerCase()} in the collection. Combine search and filters freely.`
    : "Search, filter and download original model files. No 3D files are loaded automatically.";

  const chips: { key: string; label: string; clear: () => void }[] = [];
  if (filters.q.trim()) chips.push({ key: "q", label: `Search: “${filters.q.trim()}”`, clear: () => update({ q: "" }) });
  if (filters.type) chips.push({ key: "type", label: `Type: ${typeLabel(filters.type)}`, clear: () => update({ type: "" }) });
  if (filters.category) chips.push({ key: "category", label: `Category: ${categoryLabel(filters.category)}`, clear: () => update({ category: "" }) });
  if (filters.gridUnit) chips.push({ key: "gridUnit", label: `Grid unit: ${filters.gridUnit} mm`, clear: () => update({ gridUnit: "" }) });
  if (filters.width) chips.push({ key: "width", label: `Width: ${filters.width === "unknown" ? "Unknown" : filters.width}`, clear: () => update({ width: "" }) });
  if (filters.depth) chips.push({ key: "depth", label: `Depth: ${filters.depth === "unknown" ? "Unknown" : filters.depth}`, clear: () => update({ depth: "" }) });
  if (filters.height) chips.push({ key: "height", label: `Height: ${filters.height === "unknown" ? "Unknown" : `${filters.height}U`}`, clear: () => update({ height: "" }) });
  if (filters.format) chips.push({ key: "format", label: `Format: ${formatLabel(filters.format)}`, clear: () => update({ format: "" }) });
  if (filters.origin) chips.push({ key: "origin", label: `Origin: ${ORIGIN_LABELS[filters.origin] ?? filters.origin}`, clear: () => update({ origin: "" }) });
  if (filters.favorites) chips.push({ key: "favorites", label: "Favorites only", clear: () => update({ favorites: false }) });
  if (filters.hasPreview) chips.push({ key: "preview", label: "With preview image", clear: () => update({ hasPreview: false }) });
  if (filters.hasCad) chips.push({ key: "cad", label: "With CAD files", clear: () => update({ hasCad: false }) });

  return (
    <div className="page models-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Model library</span>
          <h1>{pageTitle}</h1>
          <p className="page-subtitle">{pageSubtitle}</p>
        </div>
        <div className="page-header__stat" aria-hidden="true">
          <Icon name="grid" size={18} />
          <span>{models.length} models indexed</span>
        </div>
      </header>

      <div className="library-toolbar">
        <SearchBar
          value={filters.q}
          onChange={(value) => update({ q: value })}
          placeholder="Search name, ID, description, tag, format…"
          ariaLabel="Search model library"
          compact
        />
        <div className="library-toolbar__actions">
          <button
            type="button"
            className="btn btn--secondary filters-toggle"
            onClick={() => setFiltersOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            id="filters-toggle"
          >
            <Icon name="filter" size={17} />
            Filters
            {activeCount > 0 && <span className="filter-badge">{activeCount}</span>}
          </button>
          <label className="sort-control" htmlFor="filter-sort">
            <span className="sr-only">Sort models</span>
            <select
              id="filter-sort"
              className="select select--compact"
              value={filters.sort}
              onChange={(event) => update({ sort: event.target.value as FilterState["sort"] })}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {chips.length > 0 && (
        <div className="active-filters" aria-label="Active filters">
          {chips.map((chip) => (
            <button key={chip.key} type="button" className="active-chip" onClick={chip.clear}>
              <span>{chip.label}</span>
              <Icon name="close" size={13} />
              <span className="sr-only">Remove filter</span>
            </button>
          ))}
          <button type="button" className="text-button" onClick={reset}>
            Reset all
          </button>
        </div>
      )}

      <div className="library-layout">
        <aside className="filters-desktop" aria-label="Model filters">
          <div className="filter-panel-header">
            <h2>Filters</h2>
            <span className="muted small">{filtered.length} of {models.length}</span>
          </div>
          <FilterControls
            filters={filters}
            update={update}
            options={options}
            typeCounts={typeCounts}
            onReset={reset}
            resultCount={filtered.length}
          />
        </aside>

        <section className="library-results" aria-label="Model results">
          <div className="results-head">
            <p className="result-count" role="status" aria-live="polite">
              Showing <strong>{filtered.length}</strong> of {models.length} models
            </p>
            {activeCount > 0 && (
              <button type="button" className="text-button" onClick={reset}>
                <Icon name="reset" size={14} /> Reset all filters
              </button>
            )}
          </div>

          {filtered.length > 0 ? (
            <div className="model-grid model-grid--library" data-testid="model-grid">
              {filtered.map((model) => (
                <ModelCard key={model.id} model={model} />
              ))}
            </div>
          ) : (
            <div className="empty-state" data-testid="empty-state">
              <span className="empty-state__icon">
                <Icon name="search" size={28} />
              </span>
              <h2>No models match these filters</h2>
              <p>Try a different search term or reset the active filters to see all {models.length} models.</p>
              <button type="button" className="btn btn--primary" onClick={reset}>
                <Icon name="reset" size={16} /> Reset all filters
              </button>
            </div>
          )}
        </section>
      </div>

      {filtersOpen && (
        <div className="sheet-overlay" role="presentation" onClick={() => setFiltersOpen(false)}>
          <div
            className="filter-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Filter models"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="filter-sheet__header">
              <div>
                <span className="eyebrow">Refine results</span>
                <h2>Filters</h2>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setFiltersOpen(false)}
                aria-label="Close filters"
              >
                <Icon name="close" size={20} />
              </button>
            </div>
            <div className="filter-sheet__body">
              <FilterControls
                filters={filters}
                update={update}
                options={options}
                typeCounts={typeCounts}
                onReset={reset}
                resultCount={filtered.length}
                compactFooter
                onClose={() => setFiltersOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
