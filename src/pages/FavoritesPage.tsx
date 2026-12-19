import { useMemo } from "react";
import type { ModelRecord } from "../lib/types";
import { sortModels } from "../lib/catalog";
import { useFavorites } from "../hooks/useFavorites";
import { Icon } from "../components/Icon";
import { ModelCard } from "../components/ModelCard";

interface FavoritesPageProps {
  models: ModelRecord[];
  gridUnitMm: number;
}

export function FavoritesPage({ models, gridUnitMm }: FavoritesPageProps) {
  const { favorites } = useFavorites();
  const favoriteModels = useMemo(
    () => sortModels(models.filter((model) => favorites.has(model.id)), "id-asc"),
    [models, favorites],
  );

  return (
    <div className="page favorites-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Personal collection · {gridUnitMm} mm Grid</span>
          <h1>Favorites</h1>
          <p className="page-subtitle">
            Your saved models in the {gridUnitMm} mm grid for quick access. Favorites are stored locally in this
            browser and are not synced between devices.
          </p>
        </div>
        <div className="device-pill" title="Favorites are device-specific">
          <Icon name="shield" size={16} />
          <span>
            Device-local · {favoriteModels.length} in {gridUnitMm} mm Grid
          </span>
        </div>
      </header>

      <div className="notice-card">
        <Icon name="info" size={18} />
        <p>
          Favorites use browser LocalStorage only. They survive page reloads on this device, but clearing site
          data or switching devices/browsers removes them.
        </p>
      </div>

      {favoriteModels.length > 0 ? (
        <div className="model-grid model-grid--library" data-testid="favorites-grid">
          {favoriteModels.map((model) => (
            <ModelCard key={model.id} model={model} />
          ))}
        </div>
      ) : (
        <div className="empty-state" data-testid="favorites-empty">
          <span className="empty-state__icon">
            <Icon name="heart" size={28} />
          </span>
          <h2>No favorites yet</h2>
          <p>
            Tap the heart on any model card or detail page to save it here. Saved models stay available on this
            device.
          </p>
          <a href="#/models" className="btn btn--primary">
            <Icon name="grid" size={16} /> Browse models
          </a>
        </div>
      )}
    </div>
  );
}
