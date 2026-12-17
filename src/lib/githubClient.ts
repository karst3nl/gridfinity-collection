import { validateCatalog } from "./catalog";
import {
  bytesToBase64,
  decodeBase64Utf8,
  prepareCommitPlan,
  type CommitPlan,
  type ImportDraft,
} from "./modelImport";
import type { Catalog } from "./types";

export interface RepoSettings {
  owner: string;
  repo: string;
  branch: string;
  token: string;
}

export interface ConnectionInfo {
  repoFullName: string;
  defaultBranch: string;
  branchSha: string;
  login: string | null;
}

export interface RepoState {
  headSha: string;
  treeSha: string;
  treePaths: Set<string>;
  catalog: Catalog;
  catalogJson: string;
  catalogBlobSha: string;
}

export interface CommitResult {
  commitSha: string;
  commitUrl: string;
  plan: CommitPlan;
}

export class GitHubApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "GitHubApiError";
    this.status = status;
  }
}

type FetchLike = typeof fetch;

export function getDefaultRepoSettings(): Omit<RepoSettings, "token"> {
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    const segments = window.location.pathname.split("/").filter(Boolean);
    if (host.endsWith(".github.io")) {
      const owner = host.split(".")[0];
      const repo = segments[0] ?? "gridfinity-collection";
      return { owner, repo, branch: "main" };
    }
  }
  return { owner: "karst3nl", repo: "gridfinity-collection", branch: "main" };
}

function repoBase(settings: Pick<RepoSettings, "owner" | "repo">): string {
  return `/repos/${encodeURIComponent(settings.owner)}/${encodeURIComponent(settings.repo)}`;
}

function branchRefPath(branch: string): string {
  const encoded = branch
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `/git/ref/heads/${encoded}`;
}

function branchRefsPath(branch: string): string {
  const encoded = branch
    .split("/")
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `/git/refs/heads/${encoded}`;
}

export async function githubRequest<T>(
  settings: Pick<RepoSettings, "token">,
  method: "GET" | "POST" | "PATCH",
  apiPath: string,
  body?: unknown,
  fetchImpl: FetchLike = fetch,
): Promise<T> {
  const response = await fetchImpl(`https://api.github.com${apiPath}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${settings.token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    let detail = "";
    try {
      const data = (await response.json()) as { message?: string; documentation_url?: string };
      detail = data.message ? `: ${data.message}` : "";
    } catch {
      detail = "";
    }
    throw new GitHubApiError(response.status, `GitHub API request failed (${response.status})${detail}`);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function testGitHubConnection(
  settings: RepoSettings,
  fetchImpl: FetchLike = fetch,
): Promise<ConnectionInfo> {
  if (!settings.token.trim()) throw new Error("A GitHub personal access token is required.");
  if (!settings.owner.trim() || !settings.repo.trim() || !settings.branch.trim()) {
    throw new Error("Owner, repository and branch are required.");
  }
  const repo = await githubRequest<{ full_name: string; default_branch: string }>(
    settings,
    "GET",
    repoBase(settings),
    undefined,
    fetchImpl,
  );
  const ref = await githubRequest<{ object: { sha: string } }>(
    settings,
    "GET",
    `${repoBase(settings)}${branchRefPath(settings.branch)}`,
    undefined,
    fetchImpl,
  );
  let login: string | null = null;
  try {
    const user = await githubRequest<{ login: string }>(settings, "GET", "/user", undefined, fetchImpl);
    login = user.login ?? null;
  } catch {
    // Fine-grained tokens may not expose /user; connection still works if repo/ref succeeded.
  }
  return {
    repoFullName: repo.full_name,
    defaultBranch: repo.default_branch,
    branchSha: ref.object.sha,
    login,
  };
}

interface GitTreeEntry {
  path: string;
  type: string;
  sha: string;
}

export async function fetchRepoState(
  settings: RepoSettings,
  fetchImpl: FetchLike = fetch,
): Promise<RepoState> {
  const ref = await githubRequest<{ object: { sha: string } }>(
    settings,
    "GET",
    `${repoBase(settings)}${branchRefPath(settings.branch)}`,
    undefined,
    fetchImpl,
  );
  const headSha = ref.object.sha;
  const commit = await githubRequest<{ tree: { sha: string } }>(
    settings,
    "GET",
    `${repoBase(settings)}/git/commits/${headSha}`,
    undefined,
    fetchImpl,
  );
  const treeSha = commit.tree.sha;
  const tree = await githubRequest<{ tree: GitTreeEntry[]; truncated?: boolean }>(
    settings,
    "GET",
    `${repoBase(settings)}/git/trees/${treeSha}?recursive=1`,
    undefined,
    fetchImpl,
  );
  const catalogEntry = tree.tree.find((entry) => entry.path === "public/data/catalog.json" && entry.type === "blob");
  if (!catalogEntry) throw new Error("public/data/catalog.json was not found in the repository tree.");
  const blob = await githubRequest<{ content: string; encoding: string }>(
    settings,
    "GET",
    `${repoBase(settings)}/git/blobs/${catalogEntry.sha}`,
    undefined,
    fetchImpl,
  );
  if (blob.encoding !== "base64") throw new Error("Unexpected catalog blob encoding from GitHub.");
  const catalogJson = decodeBase64Utf8(blob.content);
  const parsed = JSON.parse(catalogJson) as unknown;
  const validation = validateCatalog(parsed);
  if (validation.catalog.models.length === 0) {
    throw new Error("The catalog from GitHub is empty or invalid.");
  }
  return {
    headSha,
    treeSha,
    treePaths: new Set(tree.tree.map((entry) => entry.path)),
    catalog: validation.catalog,
    catalogJson,
    catalogBlobSha: catalogEntry.sha,
  };
}

export async function commitAndPushImports(
  settings: RepoSettings,
  drafts: ImportDraft[],
  message: string,
  fetchImpl: FetchLike = fetch,
  onProgress?: (stage: string) => void,
): Promise<CommitResult> {
  if (!settings.token.trim()) throw new Error("A GitHub personal access token is required.");
  const commitMessage = message.trim();
  if (!commitMessage) throw new Error("A commit message is required.");
  if (drafts.length === 0) throw new Error("No files selected for import.");

  onProgress?.("Fetching latest branch state and catalog from GitHub…");
  const state = await fetchRepoState(settings, fetchImpl);
  const plan = prepareCommitPlan(drafts, state.catalog, state.treePaths);
  if (plan.errors.length > 0) {
    throw new Error(plan.errors.join("\n"));
  }

  onProgress?.("Uploading model files, previews and updated catalog JSON…");
  const blobEntries: { path: string; sha: string }[] = [];
  const createBlob = async (path: string, bytes: Uint8Array) => {
    const result = await githubRequest<{ sha: string }>(
      settings,
      "POST",
      `${repoBase(settings)}/git/blobs`,
      { content: bytesToBase64(bytes), encoding: "base64" },
      fetchImpl,
    );
    blobEntries.push({ path, sha: result.sha });
    return result.sha;
  };

  for (const upload of plan.modelUploads) {
    const buffer = await upload.draft.file.arrayBuffer();
    if (buffer.byteLength !== upload.draft.sizeBytes) {
      throw new Error(`${upload.draft.fileName} changed while preparing the commit.`);
    }
    await createBlob(upload.path, new Uint8Array(buffer));
  }
  for (const preview of plan.previewUploads) {
    await createBlob(preview.path, preview.bytes);
  }
  await createBlob("public/data/catalog.json", new TextEncoder().encode(plan.catalogJson));

  onProgress?.("Creating git tree, commit and updating branch…");
  const tree = await githubRequest<{ sha: string }>(
    settings,
    "POST",
    `${repoBase(settings)}/git/trees`,
    {
      base_tree: state.treeSha,
      tree: blobEntries.map((entry) => ({
        path: entry.path,
        mode: "100644",
        type: "blob",
        sha: entry.sha,
      })),
    },
    fetchImpl,
  );
  const commit = await githubRequest<{ sha: string }>(
    settings,
    "POST",
    `${repoBase(settings)}/git/commits`,
    {
      message: commitMessage,
      tree: tree.sha,
      parents: [state.headSha],
    },
    fetchImpl,
  );
  await githubRequest(
    settings,
    "PATCH",
    `${repoBase(settings)}${branchRefsPath(settings.branch)}`,
    { sha: commit.sha, force: false },
    fetchImpl,
  );
  onProgress?.("Push completed.");
  return {
    commitSha: commit.sha,
    commitUrl: `https://github.com/${settings.owner}/${settings.repo}/commit/${commit.sha}`,
    plan,
  };
}
