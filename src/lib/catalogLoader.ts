import { validateCatalog } from "./catalog";
import type { CatalogLoadResult } from "./types";

export async function loadCatalog(
  baseUrl: string = document.baseURI,
  signal?: AbortSignal,
): Promise<CatalogLoadResult> {
  const url = new URL("data/catalog.json", baseUrl).href;
  const response = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`Catalog request failed with HTTP ${response.status}`);
  }
  const raw: unknown = await response.json();
  return validateCatalog(raw);
}
