import { useCallback, useEffect, useState } from "react";
import { loadCatalog } from "../lib/catalogLoader";
import type { Catalog, ModelRecord } from "../lib/types";

export interface CatalogState {
  status: "loading" | "ready" | "error";
  catalog: Catalog;
  models: ModelRecord[];
  warnings: string[];
  error: string | null;
  reload: () => void;
}

const EMPTY_CATALOG: Catalog = {
  schemaVersion: "1.0.0",
  catalogName: "Gridfinity Collection",
  gridUnitMm: 42,
  models: [],
};

export function useCatalog(): CatalogState {
  const [status, setStatus] = useState<CatalogState["status"]>("loading");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setStatus("loading");
    setError(null);
    loadCatalog(document.baseURI, controller.signal)
      .then((result) => {
        setCatalog(result.catalog);
        setWarnings(result.warnings);
        setStatus("ready");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setCatalog(null);
        setError(err instanceof Error ? err.message : "Unknown error while loading catalog.");
        setStatus("error");
      });
    return () => controller.abort();
  }, [reloadToken]);

  return {
    status,
    catalog: catalog ?? EMPTY_CATALOG,
    models: catalog?.models ?? [],
    warnings,
    error,
    reload,
  };
}
