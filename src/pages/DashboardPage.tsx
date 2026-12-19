import { useMemo, useState } from "react";
import type { ModelRecord } from "../lib/types";
import {
  categoryLabel,
  computeStats,
  formatLabel,
  getRecentModels,
  TYPE_LABELS,
} from "../lib/catalog";
import { useFavorites } from "../hooks/useFavorites";
import { Icon } from "../components/Icon";
import { ModelCard } from "../components/ModelCard";
import { SearchBar } from "../components/SearchBar";

interface DashboardPageProps {
  models: ModelRecord[];
  catalogName: string;
  onSearch: (query: string) => void;
  onNavigate: (path: string, params?: URLSearchParams) => void;
}

const STAT_DEFS: {
  key: string;
  label: string;
  icon: "grid" | "bin" | "baseplate" | "insert" | "accessory" | "file";
  href?: (value: string) => string;
}[] = [
  { key: "total", label: "Total models", icon: "grid", href: () => "#/models" },
  { key: "bin", label: "Bins", icon: "bin", href: () => "#/models?type=bin" },
  { key: "baseplate", label: "Baseplates", icon: "baseplate", href: () => "#/models?type=baseplate" },
  { key: "insert", label: "Inserts", icon: "insert", href: () => "#/models?type=insert" },
  { key: "accessory", label: "Accessories", icon: "accessory", href: () => "#/models?type=accessory" },
  { key: "formats", label: "File formats", icon: "file", href: () => "#/models" },
];

const TYPE_DESCRIPTIONS: Record<string, string> = {
  bin: "Standard, custom and specialized Gridfinity bins.",
  baseplate: "Standard single-piece and modular multi-piece baseplates.",
  insert: "Dividers and organizer inserts.",
  accessory: "Clips, labels, magnets and other accessories.",
};

export function DashboardPage({ models, catalogName, onSearch, onNavigate }: DashboardPageProps) {
  const { favorites } = useFavorites();
  const [query, setQuery] = useState("");
  const stats = useMemo(() => computeStats(models, favorites), [models, favorites]);
  const recent = useMemo(() => getRecentModels(models, 6), [models]);
  const topCategories = useMemo(
    () =>
      Object.entries(stats.categoryCounts)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, 5),
    [stats.categoryCounts],
  );
  const maxCategoryCount = Math.max(1, ...topCategories.map(([, count]) => count));

  const statValues: Record<string, string> = {
    total: String(stats.total),
    bin: String(stats.typeCounts.bin ?? 0),
    baseplate: String(stats.typeCounts.baseplate ?? 0),
    insert: String(stats.typeCounts.insert ?? 0),
    accessory: String(stats.typeCounts.accessory ?? 0),
    formats: String(stats.formatCount),
  };

  return (
    <div className="page dashboard-page">
      <section className="hero" aria-labelledby="dashboard-title">
        <div className="hero__content">
          <span className="eyebrow">Local-first Gridfinity database</span>
          <h1 id="dashboard-title">{catalogName}</h1>
          <p className="hero__lead">
            Browse the complete model collection with search, filters, dimensions, source status and direct
            original-file downloads. Works on phone, tablet and desktop — and stays available offline once loaded.
          </p>
        </div>
        <div className="hero__search">
          <SearchBar
            value={query}
            onChange={setQuery}
            onSubmit={() => onSearch(query)}
            placeholder="Search models, IDs, tags, formats…"
            ariaLabel="Global model search"
          />
          <div className="hero__hints" aria-label="Search hints">
            <button type="button" className="hint-chip" onClick={() => onSearch("screw")}>
              screw
            </button>
            <button type="button" className="hint-chip" onClick={() => onSearch("baseplate")}>
              baseplate
            </button>
            <button type="button" className="hint-chip" onClick={() => onSearch("6u")}>
              6U
            </button>
            <button type="button" className="hint-chip" onClick={() => onSearch("step")}>
              STEP
            </button>
          </div>
        </div>
        <div className="hero__meta">
          <span>
            <Icon name="grid" size={15} /> {stats.total} model files
          </span>
          <span>
            <Icon name="grid" size={15} /> {stats.gridUnits.length > 0 ? `${stats.gridUnits.join(" / ")} mm grids` : "Grid unknown"}
          </span>
          <span>
            <Icon name="file" size={15} /> {stats.formats.map(formatLabel).join(" · ") || "No formats"}
          </span>
          <span>
            <Icon name="heart" size={15} /> {stats.favoritesCount} local favorite{stats.favoritesCount === 1 ? "" : "s"}
          </span>
        </div>
      </section>

      <section aria-labelledby="stats-title">
        <div className="section-heading">
          <h2 id="stats-title">Collection at a glance</h2>
          <p>All figures are calculated dynamically from the JSON catalog.</p>
        </div>
        <div className="stats-grid">
          {STAT_DEFS.map((def) => {
            const value = statValues[def.key] ?? "0";
            const content = (
              <>
                <span className={`stat-icon stat-icon--${def.key}`}>
                  <Icon name={def.icon} size={21} />
                </span>
                <span className="stat-value">{value}</span>
                <span className="stat-label">{def.label}</span>
              </>
            );
            return def.href ? (
              <a key={def.key} className="stat-card stat-card--link" href={def.href(value)}>
                {content}
              </a>
            ) : (
              <div key={def.key} className="stat-card">
                {content}
              </div>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="quick-access-title">
        <div className="section-heading">
          <h2 id="quick-access-title">Quick access by type</h2>
          <p>Jump straight into a model category.</p>
        </div>
        <div className="category-grid">
          {(["bin", "baseplate", "insert", "accessory"] as const).map((type) => (
            <a key={type} href={`#/models?type=${type}`} className={`category-card category-card--${type}`}>
              <span className="category-card__icon">
                <Icon name={type} size={24} />
              </span>
              <span className="category-card__body">
                <strong>{TYPE_LABELS[type]}</strong>
                <span>{TYPE_DESCRIPTIONS[type]}</span>
              </span>
              <span className="category-card__count">{stats.typeCounts[type] ?? 0}</span>
            </a>
          ))}
        </div>
      </section>

      <div className="dashboard-columns">
        <section aria-labelledby="popular-categories-title" className="panel">
          <div className="section-heading section-heading--compact">
            <h2 id="popular-categories-title">Popular categories</h2>
            <p>Distribution of models across catalog categories.</p>
          </div>
          <div className="category-bars">
            {topCategories.map(([category, count]) => (
              <a
                key={category}
                href={`#/models?category=${encodeURIComponent(category)}`}
                className="category-bar"
              >
                <span className="category-bar__head">
                  <span>{categoryLabel(category)}</span>
                  <span className="category-bar__count">{count}</span>
                </span>
                <span className="category-bar__track" aria-hidden="true">
                  <span
                    className="category-bar__fill"
                    style={{ width: `${Math.max(6, (count / maxCategoryCount) * 100)}%` }}
                  />
                </span>
              </a>
            ))}
          </div>
          <div className="dashboard-links">
            <button
              type="button"
              className="btn btn--secondary btn--sm"
              onClick={() => onNavigate("/favorites")}
            >
              <Icon name="heart" size={16} /> Open favorites ({stats.favoritesCount})
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => onNavigate("/models", new URLSearchParams({ sort: "grid-desc" }))}
            >
              <Icon name="ruler" size={16} /> Browse largest grids
            </button>
            <button
              type="button"
              className="btn btn--ghost btn--sm"
              onClick={() => onNavigate("/import")}
            >
              <Icon name="upload" size={16} /> Add new model
            </button>
          </div>
        </section>

        <section aria-labelledby="recent-title" className="panel panel--transparent">
          <div className="section-heading section-heading--compact section-heading--row">
            <div>
              <h2 id="recent-title">Recently added</h2>
              <p>Latest entries in the catalog.</p>
            </div>
            <a href="#/models?sort=id-desc" className="text-link">
              View all <span aria-hidden="true">→</span>
            </a>
          </div>
          <div className="model-grid">
            {recent.map((model) => (
              <ModelCard key={model.id} model={model} />
            ))}
          </div>
        </section>
      </div>

      <section className="info-strip" aria-label="Data source and scope">
        <Icon name="shield" size={20} />
        <p>
          Read-only static catalog: {stats.total} models, {stats.formats.map(formatLabel).join(" / ")} formats,
          no backend and no tracking. All source and license fields are documented as <strong>Unknown</strong>{" "}
          where no verified information exists.{" "}
          <span className="muted">
            Grid units: {stats.gridUnits.length > 0 ? stats.gridUnits.map((unit) => `${unit} mm`).join(" / ") : "Unknown"}.
          </span>
        </p>
      </section>
    </div>
  );
}
