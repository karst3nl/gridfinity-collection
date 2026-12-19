import { useMemo } from "react";
import type { Catalog, ModelRecord } from "../lib/types";
import { computeStats, formatLabel } from "../lib/catalog";
import { useFavorites } from "../hooks/useFavorites";
import { useInstallPrompt } from "../hooks/useInstallPrompt";
import { useOnlineStatus } from "../hooks/useOnlineStatus";
import { Icon } from "../components/Icon";

interface AboutPageProps {
  models: ModelRecord[];
  catalog: Catalog;
  warnings: string[];
}

export function AboutPage({ models, catalog, warnings }: AboutPageProps) {
  const { favorites } = useFavorites();
  const stats = useMemo(() => computeStats(models, favorites), [models, favorites]);
  const online = useOnlineStatus();
  const { canInstall, installed, install } = useInstallPrompt();

  return (
    <div className="page about-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">About this application</span>
          <h1>Gridfinity Collection Database</h1>
          <p className="page-subtitle">
            A static, read-only, mobile-first catalog of the Gridfinity models stored in the GitHub repository.
            No backend, no tracking, no paid services.
          </p>
        </div>
      </header>

      <div className="about-grid">
        <section className="card about-card">
          <h2>
            <Icon name="file" size={19} /> Data source
          </h2>
          <p>
            Model entries are loaded at runtime from the structured JSON catalog{" "}
            <code>public/data/catalog.json</code> (schema version {catalog.schemaVersion}). The JSON references
            the original files in the repository via relative paths; model files are only downloaded when you
            explicitly click a download link.
          </p>
          <dl className="fact-list">
            <div>
              <dt>Models in catalog</dt>
              <dd>{stats.total}</dd>
            </div>
            <div>
              <dt>File formats</dt>
              <dd>{stats.formats.map(formatLabel).join(", ") || "None"}</dd>
            </div>
            <div>
              <dt>Grid units</dt>
              <dd>
                {(stats.gridUnits.length > 0 ? stats.gridUnits : [catalog.gridUnitMm])
                  .map((unit) => `${unit} mm`)
                  .join(", ")}
              </dd>
            </div>
            <div>
              <dt>Catalog warnings</dt>
              <dd>{warnings.length === 0 ? "None" : `${warnings.length} skipped entries`}</dd>
            </div>
          </dl>
          {warnings.length > 0 && (
            <ul className="warning-list">
              {warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          )}
        </section>

        <section className="card about-card">
          <h2>
            <Icon name="shield" size={19} /> Privacy & local storage
          </h2>
          <ul className="check-list">
            <li>
              <Icon name="check" size={15} /> Favorites are stored locally in this browser via LocalStorage.
            </li>
            <li>
              <Icon name="check" size={15} /> No account, no login, no cloud sync and no analytics or tracking.
            </li>
            <li>
              <Icon name="check" size={15} /> The catalog is read-only; visitors cannot change model data.
            </li>
            <li>
              <Icon name="check" size={15} /> LocalStorage is only used for favorites, theme preference and
              optionally a user-entered GitHub token for the maintainer import page.
            </li>
          </ul>
        </section>

        <section className="card about-card">
          <h2>
            <Icon name="cloud-off" size={19} /> Offline & PWA
          </h2>
          <p>
            In production builds a service worker caches the app shell, catalog JSON and previously loaded
            preview images. When offline, the app remains usable and download buttons for model files that are
            not stored locally are clearly marked as unavailable.
          </p>
          <div className="about-status-row">
            <span className={`status-pill ${online ? "status-pill--online" : "status-pill--offline"}`}>
              <Icon name={online ? "wifi" : "cloud-off"} size={15} />
              {online ? "Browser online" : "Browser offline"}
            </span>
            {installed ? (
              <span className="status-pill status-pill--online">
                <Icon name="check" size={15} /> App installed
              </span>
            ) : canInstall ? (
              <button type="button" className="btn btn--primary btn--sm" onClick={() => void install()}>
                <Icon name="install" size={16} /> Install app
              </button>
            ) : (
              <span className="muted small">
                Use your browser menu “Add to Home Screen” / “Install app” on mobile.
              </span>
            )}
          </div>
        </section>

        <section className="card about-card">
          <h2>
            <Icon name="heart" size={19} /> Favorites are device-specific
          </h2>
          <p>
            Favorite marks are saved in LocalStorage on this device only. They are not synchronized between
            phones, tablets, browsers or computers. Clearing browser data removes them.
          </p>
        </section>

        <section className="card about-card about-card--wide">
          <h2>
            <Icon name="info" size={19} /> Sources, licenses and data accuracy
          </h2>
          <p>
            The original archive contained no author, platform, original URL or license information. Every model
            is therefore marked <strong>Unknown</strong> for source and license fields — nothing was invented.
            See the repository files <code>sources/external-models.md</code> and{" "}
            <code>docs/inventory.md</code> for evidence and measured dimensions.
          </p>
          <p>
            Generated isometric preview images are shown for STL and STEP models; 3MF and ASCII STL
            models use a neutral schematic placeholder. Modular baseplate assembly maps and print guides are
            available as project resources on the corresponding model detail pages. All model files are
            preserved unmodified.
          </p>
        </section>

        <section className="card about-card about-card--wide">
          <h2>
            <Icon name="folder" size={19} /> Repository & adding new models
          </h2>
          <p>
            Maintainers can add models directly in the browser on the{" "}
            <a href="#/import" className="text-link">
              Add Model page <Icon name="upload" size={13} />
            </a>
            : files are scanned, renamed to the repository convention, previewed in isometric view and committed
            and pushed via the GitHub API using a personal access token (never stored in the repository).
          </p>
          <p>
            Alternatively, add the original file in the matching category folder, update{" "}
            <code>public/data/catalog.json</code>, and run:
          </p>
          <pre className="code-block">
            <code>
              python3 scripts/validate_webapp_catalog.py{"\n"}
              python3 scripts/generate_catalog.py{"\n"}
              npm run validate:catalog{"\n"}
              npm run build
            </code>
          </pre>
          <p className="small muted">
            Key model file paths must stay relative. The build copies every referenced model and project file
            into the static deployment artifact so downloads work under a GitHub Pages subpath.
          </p>
          <a
            className="text-link"
            href="https://github.com/karst3nl/gridfinity-collection"
            target="_blank"
            rel="noreferrer"
          >
            Open source repository on GitHub <Icon name="external" size={14} />
          </a>
        </section>
      </div>
    </div>
  );
}
