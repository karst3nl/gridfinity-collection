import { useEffect, useMemo, type ReactNode } from "react";
import { Layout } from "./components/Layout";
import { FavoritesProvider, useFavorites } from "./hooks/useFavorites";
import { useCatalog } from "./hooks/useCatalog";
import { useGridUnit } from "./hooks/useGridUnit";
import { useHashRoute } from "./hooks/useHashRoute";
import { useOnlineStatus } from "./hooks/useOnlineStatus";
import { useTheme } from "./hooks/useTheme";
import { computeStats, filterModelsByGridUnit, getModelById } from "./lib/catalog";
import { AboutPage } from "./pages/AboutPage";
import { DashboardPage } from "./pages/DashboardPage";
import { FavoritesPage } from "./pages/FavoritesPage";
import { ImportPage } from "./pages/ImportPage";
import { ModelDetailPage } from "./pages/ModelDetailPage";
import { ModelsPage } from "./pages/ModelsPage";
import { Icon } from "./components/Icon";

function LoadingScreen() {
  return (
    <div className="page state-page" data-testid="catalog-loading">
      <div className="loading-card">
        <span className="loading-spinner" aria-hidden="true" />
        <h1>Loading model catalog…</h1>
        <p>Reading the structured JSON model database.</p>
      </div>
    </div>
  );
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="page state-page" data-testid="catalog-error">
      <div className="empty-state">
        <span className="empty-state__icon">
          <Icon name="cloud-off" size={28} />
        </span>
        <h1>Catalog could not be loaded</h1>
        <p>{message}</p>
        <p className="muted">
          Check your connection or try again. If the app was cached before, it may still be available offline.
        </p>
        <button type="button" className="btn btn--primary" onClick={onRetry}>
          <Icon name="reset" size={16} /> Retry
        </button>
      </div>
    </div>
  );
}

function AppShell() {
  const { route, navigate } = useHashRoute();
  const { theme, toggleTheme } = useTheme();
  const online = useOnlineStatus();
  const catalogState = useCatalog();
  const { favorites } = useFavorites();
  const availableGridUnits = useMemo(
    () => Array.from(new Set(catalogState.models.map((model) => model.gridUnitMm))),
    [catalogState.models],
  );
  const { gridUnitMm, gridUnits, setGridUnit, toggleGridUnit } = useGridUnit(availableGridUnits);
  const visibleModels = useMemo(
    () => filterModelsByGridUnit(catalogState.models, gridUnitMm),
    [catalogState.models, gridUnitMm],
  );

  const stats = useMemo(
    () => computeStats(visibleModels, favorites),
    [visibleModels, favorites],
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    const titles: Record<string, string> = {
      "/": "Dashboard",
      "/models": "Model Library",
      "/favorites": "Favorites",
      "/import": "Add Models",
      "/about": "About",
    };
    let pageTitle = titles[route.path];
    if (route.path.startsWith("/model/")) pageTitle = "Model Details";
    document.title = pageTitle ? `${pageTitle} · Gridfinity Collection` : "Gridfinity Collection";
  }, [route.path]);

  let content: ReactNode;
  if (catalogState.status === "loading") {
    content = <LoadingScreen />;
  } else if (catalogState.status === "error") {
    content = <ErrorScreen message={catalogState.error ?? "Unknown error"} onRetry={catalogState.reload} />;
  } else if (route.path === "/") {
    content = (
      <DashboardPage
        models={visibleModels}
        gridUnitMm={gridUnitMm}
        catalogName={catalogState.catalog.catalogName}
        onSearch={(query) => {
          const params = new URLSearchParams();
          if (query.trim()) params.set("q", query.trim());
          navigate("/models", { params });
        }}
        onNavigate={(path, params) => navigate(path, { params })}
      />
    );
  } else if (route.path === "/models") {
    content = <ModelsPage models={visibleModels} route={route} navigate={navigate} />;
  } else if (route.path === "/favorites") {
    content = <FavoritesPage models={visibleModels} gridUnitMm={gridUnitMm} />;
  } else if (route.path === "/import") {
    content = (
      <ImportPage
        catalog={catalogState.catalog}
        online={online}
        defaultGridUnitMm={gridUnitMm}
      />
    );
  } else if (route.path === "/about") {
    content = (
      <AboutPage
        models={visibleModels}
        catalog={catalogState.catalog}
        warnings={catalogState.warnings}
        gridUnitMm={gridUnitMm}
      />
    );
  } else if (route.path.startsWith("/model/")) {
    const rawId = route.path.slice("/model/".length);
    let modelId = rawId;
    try {
      modelId = decodeURIComponent(rawId);
    } catch {
      modelId = rawId;
    }
    const model = getModelById(visibleModels, modelId);
    content = (
      <ModelDetailPage
        model={model}
        modelId={modelId}
        models={visibleModels}
        online={online}
      />
    );
  } else {
    content = (
      <div className="page state-page">
        <div className="empty-state">
          <span className="empty-state__icon">
            <Icon name="search" size={28} />
          </span>
          <h1>Page not found</h1>
          <p>The requested page does not exist.</p>
          <a href="#/" className="btn btn--primary">
            <Icon name="arrow-left" size={16} /> Back to dashboard
          </a>
        </div>
      </div>
    );
  }

  return (
    <Layout
      route={route}
      stats={stats}
      theme={theme}
      onToggleTheme={toggleTheme}
      gridUnitMm={gridUnitMm}
      gridUnits={gridUnits}
      onSelectGridUnit={setGridUnit}
      onToggleGridUnit={toggleGridUnit}
      online={online}
    >
      {content}
    </Layout>
  );
}

export default function App() {
  return (
    <FavoritesProvider>
      <AppShell />
    </FavoritesProvider>
  );
}
