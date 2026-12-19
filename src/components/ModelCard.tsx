import {
  categoryDisplay,
  formatLabel,
  formatNumber,
  gridDimensionsLabel,
  gridUnitLabel,
  heightLabel,
  resolveAssetUrl,
} from "../lib/catalog";
import type { ModelRecord } from "../lib/types";
import { useFavorites } from "../hooks/useFavorites";
import { Icon } from "./Icon";
import { ModelPreview } from "./ModelPreview";

interface ModelCardProps {
  model: ModelRecord;
}

export function ModelCard({ model }: ModelCardProps) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const favorite = isFavorite(model.id);
  const visibleTags = model.tags.slice(0, 3);
  const toolPhoto = model.relatedFiles.find((file) => file.kind === "tool-photo");

  return (
    <article className="model-card" data-testid="model-card" data-model-id={model.id}>
      <a
        className="model-card__link"
        href={`#/model/${encodeURIComponent(model.id)}`}
        aria-label={`Open details for ${model.name} (${model.id})`}
      >
        <div className="model-card__preview">
          <ModelPreview model={model} variant="card" />
          {toolPhoto && (
            <img
              className="model-card__tool-photo"
              src={resolveAssetUrl(toolPhoto.path)}
              alt={`Matching tool for ${model.name}: ${toolPhoto.label}`}
              title={toolPhoto.label}
              loading="lazy"
              decoding="async"
            />
          )}
          <span className={`type-pill type-pill--${model.type}`}>{categoryDisplay(model)}</span>
          {model.duplicateGroup && (
            <span className="flag-pill flag-pill--duplicate" title={model.duplicateNote ?? "Identical copy in assembly set"}>
              Identical copy
            </span>
          )}
        </div>
        <div className="model-card__body">
          <div className="model-card__meta">
            <span className="model-id">{model.id}</span>
            {model.version && <span className="version-pill">{model.version}</span>}
          </div>
          <h3 className="model-card__title">{model.name}</h3>
          <div className="spec-row">
            <span className="spec-chip">
              <Icon name="grid" size={14} />
              {gridDimensionsLabel(model)}
            </span>
            <span className="spec-chip">
              <Icon name="grid" size={14} />
              {gridUnitLabel(model.gridUnitMm)}
            </span>
            <span className="spec-chip">
              <Icon name="ruler" size={14} />
              {heightLabel(model)}
            </span>
          </div>
          <div className="model-card__footer">
            <div className="format-row" aria-label="Available formats">
              {model.formats.map((format) => (
                <span key={format} className={`format-badge format-badge--${format.toLowerCase()}`}>
                  {formatLabel(format)}
                </span>
              ))}
            </div>
            <span className="card-size">{formatNumber(model.dimensions?.heightMm, " mm")}</span>
          </div>
          {visibleTags.length > 0 && (
            <div className="tag-row" aria-label="Tags">
              {visibleTags.map((tag) => (
                <span key={tag} className="tag">
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </a>
      <button
        type="button"
        className={`favorite-button${favorite ? " favorite-button--active" : ""}`}
        onClick={() => toggleFavorite(model.id)}
        aria-label={favorite ? `Remove ${model.name} from favorites` : `Add ${model.name} to favorites`}
        aria-pressed={favorite}
        title={favorite ? "Remove from favorites" : "Add to favorites"}
      >
        <Icon name="heart" size={18} filled={favorite} />
      </button>
    </article>
  );
}
