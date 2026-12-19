import { useEffect, useRef, useState } from "react";
import type { ModelRecord } from "../lib/types";
import {
  categoryDisplay,
  categoryLabel,
  formatBytes,
  formatLabel,
  formatNumber,
  getModelById,
  gridUnitLabel,
  resolveAssetUrl,
  typeLabel,
} from "../lib/catalog";
import { useFavorites } from "../hooks/useFavorites";
import { Icon } from "../components/Icon";
import { ModelPreview } from "../components/ModelPreview";

interface ModelDetailPageProps {
  model: ModelRecord | undefined;
  modelId: string;
  models: ModelRecord[];
  online: boolean;
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy copy
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-1000px";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const success = document.execCommand("copy");
    textarea.remove();
    return success;
  } catch {
    return false;
  }
}

function filenameFromPath(path: string): string {
  return path.split("/").pop() ?? path;
}

function measuredLabel(model: ModelRecord): string {
  const dims = model.dimensions;
  if (!dims) return "Unknown";
  const w = dims.widthMm !== null ? String(Number(dims.widthMm.toFixed(2))) : "?";
  const d = dims.depthMm !== null ? String(Number(dims.depthMm.toFixed(2))) : "?";
  const h = dims.heightMm !== null ? String(Number(dims.heightMm.toFixed(2))) : "?";
  return `${w} × ${d} × ${h} mm`;
}

export function ModelDetailPage({ model, modelId, models, online }: ModelDetailPageProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const [copyFeedback, setCopyFeedback] = useState<"idle" | "copied" | "error">("idle");
  const [shareFeedback, setShareFeedback] = useState<"idle" | "copied" | "shared" | "error">("idle");
  const [mapFailed, setMapFailed] = useState(false);
  const feedbackTimer = useRef<number | null>(null);

  useEffect(() => {
    setCopyFeedback("idle");
    setShareFeedback("idle");
    setMapFailed(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [modelId]);

  useEffect(() => {
    return () => {
      if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
    };
  }, []);

  if (!model) {
    return (
      <div className="page">
        <div className="empty-state" data-testid="model-not-found">
          <span className="empty-state__icon">
            <Icon name="search" size={28} />
          </span>
          <h1>Model not found</h1>
          <p>
            No catalog entry matches <code>{modelId}</code>.
          </p>
          <a href="#/models" className="btn btn--primary">
            <Icon name="arrow-left" size={16} /> Back to all models
          </a>
        </div>
      </div>
    );
  }

  const favorite = isFavorite(model.id);
  const duplicateTarget = model.duplicateOf ? getModelById(models, model.duplicateOf) : undefined;
  const copyTarget = model.duplicateOf ?? (model.duplicateGroup ? models.find((m) => m.duplicateGroup === model.duplicateGroup && m.id !== model.id)?.id : undefined);
  const duplicatePeer = copyTarget ? getModelById(models, copyTarget) : undefined;
  const primaryFileEntries = Object.entries(model.files);
  const assemblyMap = model.relatedFiles.find((file) => file.kind === "image");
  const toolPhotos = model.relatedFiles.filter((file) => file.kind === "tool-photo");

  const handleCopyId = async () => {
    if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
    const success = await copyText(model.id);
    setCopyFeedback(success ? "copied" : "error");
    feedbackTimer.current = window.setTimeout(() => setCopyFeedback("idle"), 2400);
  };

  const handleShare = async () => {
    if (feedbackTimer.current !== null) window.clearTimeout(feedbackTimer.current);
    const shareUrl = window.location.href;
    let setFeedback: "copied" | "shared" | "error" = "error";
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${model.id} — ${model.name}`,
          text: `${model.name} (${model.id}) in the Gridfinity Collection database`,
          url: shareUrl,
        });
        setFeedback = "shared";
      } catch (error) {
        if ((error as Error).name === "AbortError") {
          return;
        }
      }
    }
    if (setFeedback === "error") {
      const ok = await copyText(shareUrl);
      setFeedback = ok ? "copied" : "error";
    }
    setShareFeedback(setFeedback);
    feedbackTimer.current = window.setTimeout(() => setShareFeedback("idle"), 2400);
  };

  const downloadLink = (path: string, label: string, format: string) => {
    const href = resolveAssetUrl(path);
    if (!online) {
      return (
        <span className="btn btn--disabled btn--sm" aria-disabled="true" title="Download unavailable while offline">
          <Icon name="cloud-off" size={16} /> Unavailable offline
        </span>
      );
    }
    return (
      <a
        className="btn btn--primary btn--sm download-link"
        href={href}
        download={filenameFromPath(path)}
        data-format={format.toLowerCase()}
        data-path={path}
      >
        <Icon name="download" size={16} /> {label}
      </a>
    );
  };

  return (
    <div className="page detail-page" data-testid="model-detail" data-model-id={model.id}>
      <a href="#/models" className="back-link">
        <Icon name="arrow-left" size={16} /> Back to all models
      </a>

      <header className="detail-header">
        <div className="detail-header__top">
          <div className="detail-badges">
            <span className={`type-pill type-pill--${model.type}`}>{categoryDisplay(model)}</span>
            {model.version && <span className="version-pill">{model.version}</span>}
            {model.duplicateGroup && (
              <span className="flag-pill flag-pill--duplicate">
                <Icon name="copy" size={12} /> Identical copy
              </span>
            )}
            {!online && (
              <span className="flag-pill flag-pill--offline">
                <Icon name="cloud-off" size={12} /> Offline mode
              </span>
            )}
          </div>
          <button
            type="button"
            className={`favorite-button favorite-button--detail${favorite ? " favorite-button--active" : ""}`}
            onClick={() => toggleFavorite(model.id)}
            aria-label={favorite ? "Remove from favorites" : "Add to favorites"}
            aria-pressed={favorite}
          >
            <Icon name="heart" size={19} filled={favorite} />
          </button>
        </div>
        <h1>{model.name}</h1>
        <div className="detail-id-row">
          <span className="model-id model-id--large">{model.id}</span>
          <div className="detail-actions">
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => void handleCopyId()}>
              <Icon name={copyFeedback === "copied" ? "check" : "copy"} size={16} />
              {copyFeedback === "copied" ? "ID copied" : "Copy ID"}
            </button>
            <button type="button" className="btn btn--secondary btn--sm" onClick={() => void handleShare()}>
              <Icon name={shareFeedback === "copied" || shareFeedback === "shared" ? "check" : "share"} size={16} />
              {shareFeedback === "copied"
                ? "Link copied"
                : shareFeedback === "shared"
                  ? "Shared"
                  : "Share"}
            </button>
            <button
              type="button"
              className={`btn btn--sm ${favorite ? "btn--favorite-active" : "btn--secondary"}`}
              onClick={() => toggleFavorite(model.id)}
              aria-pressed={favorite}
            >
              <Icon name="heart" size={16} filled={favorite} />
              {favorite ? "Favorited" : "Favorite"}
            </button>
          </div>
        </div>
        <p className="detail-description">{model.description}</p>
        {model.tags.length > 0 && (
          <div className="tag-row tag-row--detail" aria-label="Tags">
            {model.tags.map((tag) => (
              <a key={tag} className="tag tag--link" href={`#/models?q=${encodeURIComponent(tag)}`}>
                #{tag}
              </a>
            ))}
          </div>
        )}
        <div className="sr-only" aria-live="polite">
          {copyFeedback === "copied" ? "Model ID copied to clipboard." : ""}
          {copyFeedback === "error" ? "Could not copy model ID." : ""}
          {shareFeedback === "copied" ? "Model link copied to clipboard." : ""}
          {shareFeedback === "shared" ? "Model shared." : ""}
          {shareFeedback === "error" ? "Sharing failed." : ""}
        </div>
      </header>

      <div className="detail-grid">
        <div className="detail-main">
          <section className="card preview-card" aria-label="Model preview">
            <ModelPreview model={model} variant="detail" />
            {!model.preview && (
              <p className="preview-note">
                Neutral schematic placeholder based on documented grid size — no model preview image exists in
                the archive.
              </p>
            )}
          </section>

          {toolPhotos.length > 0 && (
            <section className="card tool-photo-card" aria-labelledby="tool-photo-title">
              <h2 id="tool-photo-title" className="card-title">
                <Icon name="info" size={18} /> Matching tool
              </h2>
              <p className="card-note">Tool photo showing which tool this bin is designed to hold.</p>
              <div className="tool-photo-grid">
                {toolPhotos.map((photo) => (
                  <figure key={photo.path} className="tool-photo">
                    <img
                      src={resolveAssetUrl(photo.path)}
                      alt={`Matching tool for ${model.name}: ${photo.label}`}
                      loading="lazy"
                      decoding="async"
                    />
                    <figcaption>{photo.label}</figcaption>
                  </figure>
                ))}
              </div>
            </section>
          )}

          <section className="card" aria-labelledby="about-model-title">
            <h2 id="about-model-title" className="card-title">
              <Icon name="info" size={18} /> General information
            </h2>
            <dl className="detail-facts">
              <div>
                <dt>Name</dt>
                <dd>{model.name}</dd>
              </div>
              <div>
                <dt>Model ID</dt>
                <dd>
                  <code>{model.id}</code>
                </dd>
              </div>
              <div>
                <dt>Model type</dt>
                <dd>{typeLabel(model.type)}</dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{categoryLabel(model.category)}</dd>
              </div>
              <div>
                <dt>Formats</dt>
                <dd className="inline-formats">
                  {model.formats.map((format) => (
                    <span key={format} className={`format-badge format-badge--${format}`}>
                      {formatLabel(format)}
                    </span>
                  ))}
                </dd>
              </div>
              {model.version && (
                <div>
                  <dt>Version</dt>
                  <dd>{model.version}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="card" aria-labelledby="dimensions-title">
            <h2 id="dimensions-title" className="card-title">
              <Icon name="ruler" size={18} /> Dimensions
            </h2>
            <div className="dimension-grid">
              <div className="dimension-box">
                <span className="dimension-box__label">Grid unit</span>
                <strong>{formatNumber(model.gridUnitMm)}</strong>
                <span className="dimension-box__unit">mm · {gridUnitLabel(model.gridUnitMm)}</span>
              </div>
              <div className="dimension-box">
                <span className="dimension-box__label">Grid width</span>
                <strong>{formatNumber(model.grid.width)}</strong>
                <span className="dimension-box__unit">cells</span>
              </div>
              <div className="dimension-box">
                <span className="dimension-box__label">Grid depth</span>
                <strong>{formatNumber(model.grid.depth)}</strong>
                <span className="dimension-box__unit">cells</span>
              </div>
              <div className="dimension-box">
                <span className="dimension-box__label">Height</span>
                <strong>{model.grid.height !== null ? `${model.grid.height}U` : "Unknown"}</strong>
                <span className="dimension-box__unit">
                  {model.dimensions?.heightMm != null ? `${formatNumber(model.dimensions.heightMm, " mm")} measured/documented` : "unit unknown"}
                </span>
              </div>
              <div className="dimension-box dimension-box--wide">
                <span className="dimension-box__label">Documented / measured size</span>
                <strong>{measuredLabel(model)}</strong>
                <span className="dimension-box__unit">
                  {model.dimensions?.method ?? "No dimensional data documented"}
                </span>
              </div>
            </div>
            {model.grid.height === null && (
              <p className="card-note">
                Height unit is documented as Unknown; no height unit was invented. Check the measured size and
                catalog notes.
              </p>
            )}
            {model.notes.length > 0 && (
              <div className="notes-block">
                <h3>Catalog notes</h3>
                <ul>
                  {model.notes.map((note, index) => (
                    <li key={index}>{note}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="files-title">
            <h2 id="files-title" className="card-title">
              <Icon name="download" size={18} /> Files & downloads
            </h2>
            <p className="card-note">
              Original repository files. Downloads are only fetched when you click a link; large STL/STEP files
              are never loaded automatically.
            </p>
            <ul className="file-list">
              {primaryFileEntries.map(([format, path]) => (
                <li key={format} className="file-row">
                  <span className={`file-format file-format--${format}`}>{formatLabel(format)}</span>
                  <div className="file-info">
                    <strong>{filenameFromPath(path)}</strong>
                    <span className="file-meta">
                      {model.cadRole ?? (format === "step" ? "STEP CAD exchange geometry" : "STL print mesh")}
                      {model.sizeBytes !== null ? ` · ${formatBytes(model.sizeBytes)}` : ""}
                    </span>
                    <code className="file-path">{path}</code>
                  </div>
                  {downloadLink(path, `Download ${formatLabel(format)}`, format)}
                </li>
              ))}
            </ul>
            {!online && (
              <p className="offline-warning" role="status">
                <Icon name="cloud-off" size={16} />
                You are offline. Model files are not stored locally, so download links are unavailable until
                you reconnect.
              </p>
            )}
          </section>

          {model.project && (
            <section className="card" aria-labelledby="project-title">
              <h2 id="project-title" className="card-title">
                <Icon name="folder" size={18} /> Modular project
              </h2>
              <dl className="detail-facts">
                <div>
                  <dt>Project</dt>
                  <dd>{model.project.name}</dd>
                </div>
                <div>
                  <dt>Assembly grid</dt>
                  <dd>
                    {formatNumber(model.project.assemblyGrid.width)} ×{" "}
                    {formatNumber(model.project.assemblyGrid.depth)} units
                    {model.project.gridUnitMm ? ` (${model.project.gridUnitMm} mm unit)` : ""}
                  </dd>
                </div>
                <div>
                  <dt>Piece position</dt>
                  <dd>{model.project.position ?? "Unknown"}</dd>
                </div>
                <div>
                  <dt>Piece type</dt>
                  <dd>{model.project.pieceType ?? "Unknown"}</dd>
                </div>
                {model.project.features && (
                  <div>
                    <dt>Features</dt>
                    <dd>{model.project.features}</dd>
                  </div>
                )}
              </dl>

              {assemblyMap && !mapFailed && (
                <figure className="assembly-map">
                  <img
                    src={resolveAssetUrl(assemblyMap.path)}
                    alt={`Assembly map for ${model.project.name}`}
                    loading="lazy"
                    decoding="async"
                    onError={() => setMapFailed(true)}
                  />
                  <figcaption>Original assembly map (project resource)</figcaption>
                </figure>
              )}

              {model.relatedFiles.length > 0 && (
                <div className="related-files">
                  <h3>Project resources</h3>
                  <ul className="file-list">
                    {model.relatedFiles.map((file) => (
                      <li key={file.path} className="file-row file-row--related">
                        <span className={`file-format file-format--${file.format}`}>
                          {formatLabel(file.format)}
                        </span>
                        <div className="file-info">
                          <strong>{file.label}</strong>
                          <span className="file-meta">{filenameFromPath(file.path)}</span>
                        </div>
                        {downloadLink(file.path, "Download", file.format)}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="detail-aside">
          <section className="card" aria-labelledby="source-title">
            <h2 id="source-title" className="card-title">
              <Icon name="shield" size={18} /> Source & license
            </h2>
            <dl className="source-list">
              <div>
                <dt>Author</dt>
                <dd>{model.source.author}</dd>
              </div>
              <div>
                <dt>Platform / source</dt>
                <dd>{model.source.platform}</dd>
              </div>
              <div>
                <dt>Original URL</dt>
                <dd>
                  {model.source.url ? (
                    <a href={model.source.url} target="_blank" rel="noreferrer" className="text-link">
                      {model.source.url} <Icon name="external" size={13} />
                    </a>
                  ) : (
                    "Unknown"
                  )}
                </dd>
              </div>
              <div>
                <dt>License</dt>
                <dd>
                  <span className="unknown-pill">{model.source.license}</span>
                </dd>
              </div>
              <div>
                <dt>Own changes</dt>
                <dd>{model.source.changes}</dd>
              </div>
              {model.source.note && (
                <div>
                  <dt>Source note</dt>
                  <dd>{model.source.note}</dd>
                </div>
              )}
            </dl>
            <p className="card-note card-note--warning">
              <Icon name="info" size={15} /> No license information was present in the original archive. Verify
              rights with the creator before reuse.
            </p>
          </section>

          {model.duplicateGroup && (
            <section className="card" aria-labelledby="duplicate-title">
              <h2 id="duplicate-title" className="card-title">
                <Icon name="copy" size={18} /> Identical copy
              </h2>
              <p className="card-note">
                {model.duplicateNote ??
                  "This file is part of an identical-copy pair in the modular baseplate assembly."}
              </p>
              {duplicatePeer && (
                <a href={`#/model/${encodeURIComponent(duplicatePeer.id)}`} className="text-link">
                  View {duplicateTarget ? "original" : "other copy"}: {duplicatePeer.id}
                  {duplicatePeer.project?.position ? ` (piece ${duplicatePeer.project.position})` : ""}
                </a>
              )}
            </section>
          )}

          <section className="card" aria-labelledby="technical-title">
            <h2 id="technical-title" className="card-title">
              <Icon name="tag" size={18} /> Technical details
            </h2>
            <dl className="source-list">
              <div>
                <dt>File size</dt>
                <dd>{formatBytes(model.sizeBytes)}</dd>
              </div>
              <div>
                <dt>SHA-256</dt>
                <dd>
                  <code className="hash-code">{model.sha256 ?? "Unknown"}</code>
                </dd>
              </div>
              <div>
                <dt>CAD role</dt>
                <dd>{model.cadRole ?? "Unknown"}</dd>
              </div>
              <div>
                <dt>Original path</dt>
                <dd>
                  <code className="hash-code">{model.originalPath ?? "Unknown"}</code>
                </dd>
              </div>
            </dl>
          </section>
        </aside>
      </div>
    </div>
  );
}
