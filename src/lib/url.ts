export function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  let normalized = pathname;
  if (!normalized.startsWith("/")) normalized = `/${normalized}`;
  if (normalized.length > 1) normalized = normalized.replace(/\/+$/, "");
  return normalized;
}

export function parseHash(hash: string): { path: string; params: URLSearchParams } {
  const raw = hash.replace(/^#/, "") || "/";
  const [pathPart, queryPart = ""] = raw.split("?", 2);
  return {
    path: normalizePathname(pathPart || "/"),
    params: new URLSearchParams(queryPart),
  };
}

export function buildHash(path: string, params?: URLSearchParams): string {
  const normalized = normalizePathname(path);
  const query = params ? params.toString() : "";
  return `#${normalized}${query ? `?${query}` : ""}`;
}
