export const FAVORITES_STORAGE_KEY = "gridfinity.favorites.v1";

export function parseFavorites(raw: string | null | undefined): Set<string> {
  if (!raw) return new Set();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((item): item is string => typeof item === "string" && item.length > 0));
  } catch {
    return new Set();
  }
}

export function serializeFavorites(ids: Iterable<string>): string {
  return JSON.stringify(Array.from(new Set(ids)).sort());
}

export function loadFavorites(storage: Storage | null | undefined = getLocalStorage()): Set<string> {
  if (!storage) return new Set();
  try {
    return parseFavorites(storage.getItem(FAVORITES_STORAGE_KEY));
  } catch {
    return new Set();
  }
}

export function saveFavorites(
  ids: Iterable<string>,
  storage: Storage | null | undefined = getLocalStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(FAVORITES_STORAGE_KEY, serializeFavorites(ids));
    return true;
  } catch {
    return false;
  }
}

export function toggleFavoriteId(current: ReadonlySet<string>, id: string): Set<string> {
  const next = new Set(current);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

export function getLocalStorage(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}
