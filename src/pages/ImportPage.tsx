import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import type { Catalog, ModelType } from "../lib/types";
import {
  CATEGORY_OPTIONS,
  IMPORT_ACCEPT,
  buildModelFilename,
  formatFromFileName,
  nextModelId,
  parseStlGeometry,
  scanStepText,
  sha256Hex,
  suggestMetadataFromScan,
  validateDraft,
  type CommitPlan,
  type DraftMetadata,
  type ImportDraft,
  type MeasuredDimensions,
} from "../lib/modelImport";
import { renderPreviewForFile } from "../lib/previewRenderer";
import {
  commitAndPushImports,
  getDefaultRepoSettings,
  testGitHubConnection,
  type ConnectionInfo,
  type RepoSettings,
} from "../lib/githubClient";
import { formatBytes } from "../lib/catalog";
import { Icon } from "../components/Icon";

interface ImportPageProps {
  catalog: Catalog;
  online: boolean;
  defaultGridUnitMm?: number;
}

type ScanStatus = "scanning" | "ready" | "error";
type PreviewStatus = "idle" | "rendering" | "ready" | "error" | "unsupported";

interface EditableDraft extends ImportDraft {
  scanStatus: ScanStatus;
  scanError: string | null;
  previewStatus: PreviewStatus;
  previewUrl: string | null;
  sourceHint: string;
}

interface DraftValidationInfo {
  id: string;
  filename: string;
  filePath: string | null;
  previewPath: string | null;
  errors: string[];
  warnings: string[];
}

const TOKEN_SESSION_KEY = "gridfinity.github-token.session.v1";
const TOKEN_LOCAL_KEY = "gridfinity.github-token.local.v1";
const MAX_FILE_SIZE = 95 * 1024 * 1024;

function readStoredToken(): { token: string; remembered: boolean } {
  try {
    const session = sessionStorage.getItem(TOKEN_SESSION_KEY);
    if (session) return { token: session, remembered: false };
  } catch {
    // ignore
  }
  try {
    const local = localStorage.getItem(TOKEN_LOCAL_KEY);
    if (local) return { token: local, remembered: true };
  } catch {
    // ignore
  }
  return { token: "", remembered: false };
}

function persistToken(token: string, remember: boolean): void {
  try {
    if (remember) {
      localStorage.setItem(TOKEN_LOCAL_KEY, token);
      sessionStorage.removeItem(TOKEN_SESSION_KEY);
    } else {
      sessionStorage.setItem(TOKEN_SESSION_KEY, token);
      localStorage.removeItem(TOKEN_LOCAL_KEY);
    }
  } catch {
    // storage may be unavailable
  }
}

function clearStoredTokens(): void {
  try {
    sessionStorage.removeItem(TOKEN_SESSION_KEY);
    localStorage.removeItem(TOKEN_LOCAL_KEY);
  } catch {
    // ignore
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function makeClientId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function emptyMetadata(fileName: string, format: string, defaultGridUnitMm = 42): DraftMetadata {
  return {
    name: fileName.replace(/\.[^.]+$/, ""),
    type: "bin",
    category: "standard",
    projectFolder: "",
    description: "",
    gridUnitMm: String(defaultGridUnitMm),
    gridWidth: "",
    gridDepth: "",
    gridHeight: "",
    position: "",
    version: "",
    tags: format,
    sourceType: "unknown",
    author: "Unknown",
    platform: "Unknown",
    url: "",
    license: "Unknown",
    changes: "None — file content unmodified; standardized filename applied on import.",
    notes: "",
  };
}

export function ImportPage({ catalog, online, defaultGridUnitMm = 42 }: ImportPageProps) {
  const defaults = useMemo(() => getDefaultRepoSettings(), []);
  const storedToken = useMemo(() => readStoredToken(), []);
  const [settings, setSettings] = useState<RepoSettings>({
    ...defaults,
    token: storedToken.token,
  });
  const [rememberToken, setRememberToken] = useState(storedToken.remembered);
  const [connection, setConnection] = useState<{
    status: "idle" | "checking" | "connected" | "error";
    info: ConnectionInfo | null;
    error: string | null;
  }>({ status: "idle", info: null, error: null });

  const [drafts, setDrafts] = useState<EditableDraft[]>([]);
  const [fileErrors, setFileErrors] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const [commitMessage, setCommitMessage] = useState("feat: add new models via web importer");
  const [commitMessageEdited, setCommitMessageEdited] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string[]>([]);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [commitResult, setCommitResult] = useState<{ commitSha: string; commitUrl: string; plan: CommitPlan } | null>(null);

  const previewUrlsRef = useRef<Set<string>>(new Set());
  const previewRevisionRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const urls = previewUrlsRef.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  const existingPaths = useMemo(() => {
    const set = new Set<string>();
    for (const model of catalog.models) {
      for (const pathValue of Object.values(model.files)) set.add(pathValue);
      for (const related of model.relatedFiles) set.add(related.path);
      if (model.preview) set.add(model.preview);
    }
    return set;
  }, [catalog.models]);

  const validationMap = useMemo(() => {
    const map = new Map<string, DraftValidationInfo>();
    const ids = catalog.models.map((model) => model.id);
    const paths = new Set(existingPaths);
    const hashes = new Set<string>();
    for (const draft of drafts) {
      if (draft.scanStatus !== "ready") continue;
      const id = nextModelId(draft.metadata.type, ids);
      ids.push(id);
      const validation = validateDraft({
        draft,
        id,
        catalog,
        existingPaths: paths,
        batchHashes: hashes,
      });
      map.set(draft.clientId, {
        id,
        filename: validation.filename,
        filePath: validation.filePath,
        previewPath: validation.previewPath,
        errors: validation.errors,
        warnings: validation.warnings,
      });
      if (validation.errors.length === 0) {
        hashes.add(draft.sha256);
        if (validation.filePath) paths.add(validation.filePath);
      }
    }
    return map;
  }, [drafts, catalog, existingPaths]);

  const readyDrafts = useMemo(
    () => drafts.filter((draft) => draft.scanStatus === "ready" && draft.sha256 !== ""),
    [drafts],
  );

  const busyOrPending = drafts.some(
    (draft) => draft.scanStatus === "scanning" || draft.previewStatus === "rendering",
  );
  const hasDraftErrors = drafts.some(
    (draft) =>
      draft.scanStatus === "error" ||
      (draft.scanStatus === "ready" && (validationMap.get(draft.clientId)?.errors.length ?? 1) > 0),
  );

  useEffect(() => {
    if (commitMessageEdited) return;
    if (readyDrafts.length === 1) {
      setCommitMessage(`feat: add ${readyDrafts[0].metadata.name || readyDrafts[0].fileName} via web importer`);
    } else if (readyDrafts.length > 1) {
      setCommitMessage(`feat: add ${readyDrafts.length} models via web importer`);
    } else {
      setCommitMessage("feat: add new models via web importer");
    }
  }, [readyDrafts, commitMessageEdited]);

  const canCommit =
    online &&
    !busy &&
    !busyOrPending &&
    !hasDraftErrors &&
    readyDrafts.length > 0 &&
    settings.token.trim() !== "" &&
    confirmed;

  const generatePreview = useCallback(
    async (clientId: string, file: File, format: string, type: ModelType) => {
      const revision = (previewRevisionRef.current.get(clientId) ?? 0) + 1;
      previewRevisionRef.current.set(clientId, revision);
      setDrafts((prev) =>
        prev.map((draft) =>
          draft.clientId === clientId
            ? { ...draft, previewStatus: "rendering", previewError: null }
            : draft,
        ),
      );
      try {
        const buffer = await file.arrayBuffer();
        const bytes = await renderPreviewForFile(format, buffer, type);
        if (previewRevisionRef.current.get(clientId) !== revision) return;
        const blob = new Blob([bytes.slice().buffer], { type: "image/png" });
        const url = URL.createObjectURL(blob);
        previewUrlsRef.current.add(url);
        setDrafts((prev) =>
          prev.map((draft) =>
            draft.clientId === clientId
              ? {
                  ...draft,
                  previewBytes: bytes,
                  previewUrl: url,
                  previewStatus: "ready",
                  previewError: null,
                }
              : draft,
          ),
        );
      } catch (error) {
        if (previewRevisionRef.current.get(clientId) !== revision) return;
        setDrafts((prev) =>
          prev.map((draft) =>
            draft.clientId === clientId
              ? {
                  ...draft,
                  previewBytes: null,
                  previewStatus: "error",
                  previewError: errorMessage(error),
                }
              : draft,
          ),
        );
      }
    },
    [],
  );

  const processFile = useCallback(
    async (file: File) => {
      const formatInfo = formatFromFileName(file.name);
      if (!formatInfo) {
        setFileErrors((prev) => [...prev, `${file.name}: unsupported file format. Supported: ${IMPORT_ACCEPT}.`]);
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        setFileErrors((prev) => [...prev, `${file.name}: file is larger than 95 MB and cannot be committed via the GitHub API.`]);
        return;
      }
      if (file.size === 0) {
        setFileErrors((prev) => [...prev, `${file.name}: file is empty.`]);
        return;
      }
      const clientId = makeClientId();
      const placeholder: EditableDraft = {
        clientId,
        file,
        fileName: file.name,
        format: formatInfo.format,
        extension: formatInfo.extension,
        sizeBytes: file.size,
        sha256: "",
        measured: null,
        previewSupported: false,
        previewBytes: null,
        previewError: null,
        previewUrl: null,
        metadata: emptyMetadata(file.name, formatInfo.format, defaultGridUnitMm),
        scanStatus: "scanning",
        scanError: null,
        previewStatus: "idle",
        sourceHint: "",
      };
      setDrafts((prev) => [...prev, placeholder]);
      setCommitResult(null);
      try {
        const buffer = await file.arrayBuffer();
        const sha256 = await sha256Hex(buffer);
        let measured: MeasuredDimensions | null = null;
        let previewSupported = false;
        let productNames: string[] = [];
        let sourceHint = "";
        if (formatInfo.format === "stl") {
          const geometry = parseStlGeometry(buffer);
          measured = {
            widthMm: geometry.bbox.widthMm,
            depthMm: geometry.bbox.depthMm,
            heightMm: geometry.bbox.heightMm,
            method: "STL mesh bounding box (measured)",
            source: "stl_mesh",
          };
          previewSupported = true;
          sourceHint = `STL mesh · ${geometry.triangles.toLocaleString("en-US")} triangles`;
        } else if (formatInfo.format === "step") {
          const text = new TextDecoder().decode(buffer);
          const scan = scanStepText(text);
          productNames = scan.productNames;
          if (scan.bbox) {
            measured = {
              widthMm: scan.bbox.widthMm,
              depthMm: scan.bbox.depthMm,
              heightMm: scan.bbox.heightMm,
              method: "Approximate STEP point extent",
              source: "step_points",
            };
          }
          previewSupported = true;
          sourceHint = `STEP · ${productNames.length > 0 ? `products: ${productNames.slice(0, 2).join(", ")}` : "no embedded product name"}`;
        } else {
          sourceHint = `No automatic geometry scan for .${formatInfo.extension}; fill metadata manually.`;
        }
        const metadata = suggestMetadataFromScan({
          fileName: file.name,
          format: formatInfo.format,
          measured,
          productNames,
          gridUnitMm: defaultGridUnitMm,
        });
        setDrafts((prev) =>
          prev.map((draft) =>
            draft.clientId === clientId
              ? {
                  ...draft,
                  sha256,
                  measured,
                  previewSupported,
                  metadata,
                  sourceHint,
                  scanStatus: "ready",
                  scanError: null,
                  previewStatus: previewSupported ? "rendering" : "unsupported",
                }
              : draft,
          ),
        );
        if (previewSupported) {
          void generatePreview(clientId, file, formatInfo.format, metadata.type);
        }
      } catch (error) {
        setDrafts((prev) =>
          prev.map((draft) =>
            draft.clientId === clientId
              ? {
                  ...draft,
                  scanStatus: "error",
                  scanError: errorMessage(error),
                  previewStatus: "error",
                  previewError: null,
                }
              : draft,
          ),
        );
      }
    },
    [generatePreview, defaultGridUnitMm],
  );

  const handleFilesSelected = (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setFileErrors([]);
    for (const file of files) {
      void processFile(file);
    }
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragActive(false);
    if (event.dataTransfer.files?.length) handleFilesSelected(event.dataTransfer.files);
  };

  const updateMetadata = (clientId: string, patch: Partial<DraftMetadata>) => {
    const current = drafts.find((draft) => draft.clientId === clientId);
    if (!current) return;
    const nextMeta: DraftMetadata = { ...current.metadata, ...patch };
    if (patch.type && !CATEGORY_OPTIONS[patch.type].includes(nextMeta.category)) {
      nextMeta.category = CATEGORY_OPTIONS[patch.type][0];
    }
    setDrafts((prev) =>
      prev.map((draft) => (draft.clientId === clientId ? { ...draft, metadata: nextMeta } : draft)),
    );
    if (patch.type && patch.type !== current.metadata.type && current.previewSupported && current.scanStatus === "ready") {
      void generatePreview(clientId, current.file, current.format, patch.type);
    }
  };

  const removeDraft = (clientId: string) => {
    const draft = drafts.find((item) => item.clientId === clientId);
    if (draft?.previewUrl) {
      URL.revokeObjectURL(draft.previewUrl);
      previewUrlsRef.current.delete(draft.previewUrl);
    }
    previewRevisionRef.current.delete(clientId);
    setDrafts((prev) => prev.filter((item) => item.clientId !== clientId));
  };

  const handleTestConnection = async () => {
    setConnection({ status: "checking", info: null, error: null });
    try {
      persistToken(settings.token.trim(), rememberToken);
      const info = await testGitHubConnection({ ...settings, token: settings.token.trim() });
      setConnection({ status: "connected", info, error: null });
    } catch (error) {
      setConnection({ status: "error", info: null, error: errorMessage(error) });
    }
  };

  const handleClearToken = () => {
    clearStoredTokens();
    setSettings((prev) => ({ ...prev, token: "" }));
    setRememberToken(false);
    setConnection({ status: "idle", info: null, error: null });
  };

  const handleCommit = async () => {
    setBusy(true);
    setCommitError(null);
    setCommitResult(null);
    setProgress([]);
    try {
      persistToken(settings.token.trim(), rememberToken);
      const result = await commitAndPushImports(
        { ...settings, token: settings.token.trim() },
        readyDrafts,
        commitMessage,
        fetch,
        (stage) => setProgress((prev) => [...prev, stage]),
      );
      setCommitResult(result);
      for (const draft of drafts) {
        if (draft.previewUrl) {
          URL.revokeObjectURL(draft.previewUrl);
          previewUrlsRef.current.delete(draft.previewUrl);
        }
      }
      previewRevisionRef.current.clear();
      setDrafts([]);
      setConfirmed(false);
      setCommitMessageEdited(false);
    } catch (error) {
      setCommitError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const commitErrors = drafts.flatMap((draft) => {
    if (draft.scanStatus === "error" && draft.scanError) return [`${draft.fileName}: ${draft.scanError}`];
    if (draft.scanStatus !== "ready") return [];
    return (validationMap.get(draft.clientId)?.errors ?? []).map((error) => `${draft.fileName}: ${error}`);
  });
  const commitWarnings = drafts.flatMap((draft) =>
    (validationMap.get(draft.clientId)?.warnings ?? []).map((warning) => `${draft.fileName}: ${warning}`),
  );
  const previewCount = readyDrafts.filter((draft) => draft.previewBytes).length;
  const totalToUpload = readyDrafts.length + previewCount + 1;

  return (
    <div className="page import-page">
      <header className="page-header">
        <div>
          <span className="eyebrow">Maintainer workflow</span>
          <h1>Add Models</h1>
          <p className="page-subtitle">
            Scan new model files, normalize names to the repository convention, render isometric previews and
            commit everything in one atomic push via the GitHub API.
          </p>
        </div>
        <div className="device-pill" title="Requires a repository write token">
          <Icon name="lock" size={16} />
          <span>GitHub token required</span>
        </div>
      </header>

      {!online && (
        <div className="alert alert--warning" role="status">
          <Icon name="cloud-off" size={18} />
          <div>
            <strong>You are offline.</strong> Scanning works locally, but connecting and pushing to GitHub
            requires an internet connection.
          </div>
        </div>
      )}

      <div className="notice-card">
        <Icon name="shield" size={18} />
        <p>
          This page talks directly to <code>api.github.com</code> from your browser using a personal access
          token that you provide. The token is <strong>never committed to the repository</strong> and never
          sent anywhere else. Use a fine-grained token scoped to this repository with{" "}
          <strong>Contents: Read and write</strong>. Normally it is kept in sessionStorage only; “Remember”
          stores it in this browser&apos;s LocalStorage until you clear it.
        </p>
      </div>

      {fileErrors.length > 0 && (
        <div className="alert alert--error" role="alert">
          <Icon name="info" size={18} />
          <div>
            <strong>Some files were rejected:</strong>
            <ul>
              {fileErrors.map((error, index) => (
                <li key={index}>{error}</li>
              ))}
            </ul>
            <button type="button" className="text-button" onClick={() => setFileErrors([])}>
              Dismiss
            </button>
          </div>
        </div>
      )}

      <section className="card import-section" aria-labelledby="connection-title">
        <h2 id="connection-title" className="card-title">
          <Icon name="lock" size={18} /> GitHub connection
        </h2>
        <p className="card-note">
          Pre-filled from the current GitHub Pages location. You can adjust owner/repository/branch for forks
          or local development. Create a token at GitHub → Settings → Developer settings → Fine-grained tokens
          with repository access and Contents read/write.
        </p>
        <div className="form-grid form-grid--3">
          <div className="field">
            <label htmlFor="repo-owner">Owner</label>
            <input
              id="repo-owner"
              data-testid="import-owner"
              value={settings.owner}
              onChange={(event) => {
                setSettings((prev) => ({ ...prev, owner: event.target.value }));
                setConnection({ status: "idle", info: null, error: null });
              }}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="field">
            <label htmlFor="repo-name">Repository</label>
            <input
              id="repo-name"
              data-testid="import-repo"
              value={settings.repo}
              onChange={(event) => {
                setSettings((prev) => ({ ...prev, repo: event.target.value }));
                setConnection({ status: "idle", info: null, error: null });
              }}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
          <div className="field">
            <label htmlFor="repo-branch">Branch</label>
            <input
              id="repo-branch"
              data-testid="import-branch"
              value={settings.branch}
              onChange={(event) => {
                setSettings((prev) => ({ ...prev, branch: event.target.value }));
                setConnection({ status: "idle", info: null, error: null });
              }}
              autoComplete="off"
              spellCheck={false}
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="github-token">GitHub personal access token</label>
          <input
            id="github-token"
            data-testid="import-token"
            type="password"
            value={settings.token}
            onChange={(event) => {
              setSettings((prev) => ({ ...prev, token: event.target.value }));
              setConnection({ status: "idle", info: null, error: null });
            }}
            placeholder="github_pat_… or ghp_…"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <label className="check-toggle" htmlFor="remember-token">
          <input
            id="remember-token"
            type="checkbox"
            checked={rememberToken}
            onChange={(event) => setRememberToken(event.target.checked)}
          />
          <span className="check-toggle__box" aria-hidden="true">
            <Icon name="check" size={13} />
          </span>
          <span>Remember token in this browser (LocalStorage) — only on trusted devices</span>
        </label>
        <div className="import-connection-actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => void handleTestConnection()}
            disabled={connection.status === "checking" || !settings.token.trim() || !online}
            data-testid="test-connection-button"
          >
            <Icon name="refresh" size={16} />
            {connection.status === "checking" ? "Testing…" : "Test connection"}
          </button>
          <button type="button" className="btn btn--ghost" onClick={handleClearToken} disabled={!settings.token}>
            <Icon name="trash" size={16} /> Clear token
          </button>
          <span className="import-connection-status" data-testid="connection-status" role="status">
            {connection.status === "checking" && "Checking GitHub access…"}
            {connection.status === "connected" && connection.info && (
              <>
                <span className="status-pill status-pill--online">
                  <Icon name="check" size={14} /> Connected
                </span>
                <span className="muted small">
                  {connection.info.login ? `as ${connection.info.login} · ` : ""}
                  {connection.info.repoFullName} · {settings.branch} @ {connection.info.branchSha.slice(0, 7)}
                </span>
              </>
            )}
            {connection.status === "error" && connection.error && (
              <span className="form-error">{connection.error}</span>
            )}
          </span>
        </div>
      </section>

      <section className="card import-section" aria-labelledby="select-title">
        <h2 id="select-title" className="card-title">
          <Icon name="upload" size={18} /> 1. Select model files
        </h2>
        <div
          className={`dropzone${dragActive ? " dropzone--active" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
        >
          <span className="dropzone__icon">
            <Icon name="upload" size={28} />
          </span>
          <strong>Drop STL, STEP or CAD files here</strong>
          <span className="muted small">or choose one or more files from your device</span>
          <label className="btn btn--primary dropzone__button">
            <Icon name="plus" size={16} /> Choose files
            <input
              type="file"
              multiple
              accept={IMPORT_ACCEPT}
              className="sr-only"
              data-testid="import-file-input"
              onChange={(event: ChangeEvent<HTMLInputElement>) => {
                if (event.target.files) handleFilesSelected(event.target.files);
                event.target.value = "";
              }}
            />
          </label>
        </div>
        <p className="card-note">
          STL files are parsed locally for exact bounding-box dimensions and triangulated for the preview.
          STEP files are scanned for approximate point extents and tessellated with OpenCascade for the
          preview. Other supported formats can be committed with manually entered metadata and use the
          placeholder. No file is uploaded until you confirm the commit.
        </p>
      </section>

      {drafts.length > 0 && (
        <section className="import-drafts" aria-label="Selected files">
          {drafts.map((draft) => {
            const validation = validationMap.get(draft.clientId);
            const id = validation?.id ?? "…";
            const meta = draft.metadata;
            const categories = CATEGORY_OPTIONS[meta.type];
            const activeErrors = validation?.errors ?? [];
            const activeWarnings = validation?.warnings ?? [];
            return (
              <article
                key={draft.clientId}
                className={`card import-draft${draft.scanStatus === "error" || activeErrors.length > 0 ? " import-draft--error" : ""}`}
                data-testid="draft-card"
                data-file-name={draft.fileName}
              >
                <div className="import-draft__header">
                  <div>
                    <span className="model-id">{id}</span>
                    <h3>{draft.fileName}</h3>
                    <p className="muted small">
                      {draft.format.toUpperCase()} · {formatBytes(draft.sizeBytes)}
                      {draft.sha256 ? ` · SHA-256 ${draft.sha256.slice(0, 12)}…` : ""}
                      {draft.sourceHint ? ` · ${draft.sourceHint}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="icon-button"
                    onClick={() => removeDraft(draft.clientId)}
                    aria-label={`Remove ${draft.fileName}`}
                    title="Remove file"
                    data-testid="draft-remove"
                  >
                    <Icon name="trash" size={19} />
                  </button>
                </div>

                {draft.scanStatus === "scanning" && (
                  <div className="import-status-row">
                    <span className="loading-spinner loading-spinner--small" aria-hidden="true" />
                    <span>Scanning file and deriving metadata…</span>
                  </div>
                )}
                {draft.scanStatus === "error" && (
                  <div className="alert alert--error" role="alert">
                    <Icon name="info" size={17} />
                    <div>
                      <strong>Scan failed:</strong> {draft.scanError}
                    </div>
                  </div>
                )}

                {draft.scanStatus === "ready" && (
                  <div className="import-draft__grid">
                    <div className="import-preview">
                      <div className="import-preview__frame" data-testid="draft-preview">
                        {draft.previewUrl ? (
                          <img
                            src={draft.previewUrl}
                            alt={`Generated isometric preview for ${draft.fileName}`}
                            data-testid="draft-preview-image"
                          />
                        ) : draft.previewStatus === "rendering" ? (
                          <div className="import-preview__state">
                            <span className="loading-spinner" aria-hidden="true" />
                            <span>Rendering isometric preview…</span>
                          </div>
                        ) : draft.previewStatus === "error" ? (
                          <div className="import-preview__state import-preview__state--error">
                            <Icon name="info" size={22} />
                            <span>Preview failed: {draft.previewError ?? "Unknown error"}</span>
                          </div>
                        ) : (
                          <div className="import-preview__state">
                            <Icon name="grid" size={24} />
                            <span>No automatic preview for .{draft.extension} files</span>
                          </div>
                        )}
                      </div>
                      <div className="import-preview__actions">
                        {draft.previewSupported && (
                          <button
                            type="button"
                            className="btn btn--secondary btn--sm"
                            onClick={() => void generatePreview(draft.clientId, draft.file, draft.format, meta.type)}
                            disabled={draft.previewStatus === "rendering"}
                            data-testid="draft-regenerate"
                          >
                            <Icon name="refresh" size={15} /> Regenerate preview
                          </button>
                        )}
                        {draft.measured && (
                          <p className="muted small" data-testid="draft-measured">
                            Measured: {draft.measured.widthMm} × {draft.measured.depthMm} ×{" "}
                            {draft.measured.heightMm} mm
                            <br />
                            {draft.measured.method}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="import-form">
                      <div className="target-preview">
                        <div>
                          <span className="field-label">Standardized filename</span>
                          <code data-testid="draft-filename">
                            {validation?.filename ??
                              buildModelFilename(meta, draft.extension).filename}
                          </code>
                        </div>
                        <div>
                          <span className="field-label">Target path in repository</span>
                          <code data-testid="draft-path">{validation?.filePath ?? "Resolve errors/category first"}</code>
                        </div>
                        <div>
                          <span className="field-label">Assigned catalog ID</span>
                          <code data-testid="draft-id">{id}</code>
                        </div>
                        {validation?.previewPath && (
                          <div>
                            <span className="field-label">Preview path</span>
                            <code>{validation.previewPath}</code>
                          </div>
                        )}
                      </div>

                      <div className="form-grid">
                        <div className="field field--wide">
                          <label htmlFor={`${draft.clientId}-name`}>Model name</label>
                          <input
                            id={`${draft.clientId}-name`}
                            data-testid="draft-name"
                            value={meta.name}
                            onChange={(event) => updateMetadata(draft.clientId, { name: event.target.value })}
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`${draft.clientId}-type`}>Model type</label>
                          <select
                            id={`${draft.clientId}-type`}
                            data-testid="draft-type"
                            value={meta.type}
                            onChange={(event) =>
                              updateMetadata(draft.clientId, { type: event.target.value as ModelType })
                            }
                          >
                            <option value="bin">Bin</option>
                            <option value="baseplate">Baseplate</option>
                            <option value="insert">Insert</option>
                            <option value="accessory">Accessory</option>
                          </select>
                        </div>
                        <div className="field">
                          <label htmlFor={`${draft.clientId}-category`}>Category</label>
                          <select
                            id={`${draft.clientId}-category`}
                            data-testid="draft-category"
                            value={meta.category}
                            onChange={(event) => updateMetadata(draft.clientId, { category: event.target.value })}
                          >
                            {categories.map((category) => (
                              <option key={category} value={category}>
                                {category}
                              </option>
                            ))}
                          </select>
                        </div>
                        {meta.type === "baseplate" && meta.category === "modular" && (
                          <div className="field field--wide">
                            <label htmlFor={`${draft.clientId}-project`}>Project folder (slug)</label>
                            <input
                              id={`${draft.clientId}-project`}
                              data-testid="draft-project-folder"
                              value={meta.projectFolder}
                              placeholder="e.g. my-drawer-system-14x8"
                              onChange={(event) =>
                                updateMetadata(draft.clientId, { projectFolder: event.target.value })
                              }
                            />
                          </div>
                        )}
                        <div className="field field--wide">
                          <label htmlFor={`${draft.clientId}-description`}>Description</label>
                          <input
                            id={`${draft.clientId}-description`}
                            data-testid="draft-description"
                            value={meta.description}
                            onChange={(event) =>
                              updateMetadata(draft.clientId, { description: event.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`${draft.clientId}-gu`}>Grid unit (mm)</label>
                          <input
                            id={`${draft.clientId}-gu`}
                            data-testid="draft-grid-unit"
                            type="number"
                            min="1"
                            step="1"
                            value={meta.gridUnitMm}
                            onChange={(event) =>
                              updateMetadata(draft.clientId, { gridUnitMm: event.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`${draft.clientId}-gw`}>Grid width</label>
                          <input
                            id={`${draft.clientId}-gw`}
                            data-testid="draft-grid-width"
                            type="number"
                            min="0"
                            step="0.5"
                            value={meta.gridWidth}
                            onChange={(event) =>
                              updateMetadata(draft.clientId, { gridWidth: event.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`${draft.clientId}-gd`}>Grid depth</label>
                          <input
                            id={`${draft.clientId}-gd`}
                            data-testid="draft-grid-depth"
                            type="number"
                            min="0"
                            step="0.5"
                            value={meta.gridDepth}
                            onChange={(event) =>
                              updateMetadata(draft.clientId, { gridDepth: event.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`${draft.clientId}-gh`}>Grid height (U)</label>
                          <input
                            id={`${draft.clientId}-gh`}
                            data-testid="draft-grid-height"
                            type="number"
                            min="0"
                            step="0.5"
                            value={meta.gridHeight}
                            onChange={(event) =>
                              updateMetadata(draft.clientId, { gridHeight: event.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`${draft.clientId}-position`}>Position (optional)</label>
                          <input
                            id={`${draft.clientId}-position`}
                            data-testid="draft-position"
                            value={meta.position}
                            placeholder="e.g. a1"
                            onChange={(event) =>
                              updateMetadata(draft.clientId, { position: event.target.value })
                            }
                          />
                        </div>
                        <div className="field">
                          <label htmlFor={`${draft.clientId}-version`}>Version (optional)</label>
                          <input
                            id={`${draft.clientId}-version`}
                            value={meta.version}
                            placeholder="e.g. v1"
                            onChange={(event) =>
                              updateMetadata(draft.clientId, { version: event.target.value })
                            }
                          />
                        </div>
                        <div className="field field--wide">
                          <label htmlFor={`${draft.clientId}-tags`}>Tags (comma separated)</label>
                          <input
                            id={`${draft.clientId}-tags`}
                            data-testid="draft-tags"
                            value={meta.tags}
                            onChange={(event) => updateMetadata(draft.clientId, { tags: event.target.value })}
                          />
                        </div>
                      </div>

                      <details className="import-details">
                        <summary>Source, license & notes</summary>
                        <div className="form-grid">
                          <div className="field">
                            <label htmlFor={`${draft.clientId}-source-type`}>Origin</label>
                            <select
                              id={`${draft.clientId}-source-type`}
                              value={meta.sourceType}
                              onChange={(event) =>
                                updateMetadata(draft.clientId, {
                                  sourceType: event.target.value as DraftMetadata["sourceType"],
                                })
                              }
                            >
                              <option value="unknown">Unknown</option>
                              <option value="custom">Custom construction</option>
                              <option value="external">External model</option>
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor={`${draft.clientId}-author`}>Author</label>
                            <input
                              id={`${draft.clientId}-author`}
                              value={meta.author}
                              onChange={(event) => updateMetadata(draft.clientId, { author: event.target.value })}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`${draft.clientId}-platform`}>Platform / source</label>
                            <input
                              id={`${draft.clientId}-platform`}
                              value={meta.platform}
                              onChange={(event) =>
                                updateMetadata(draft.clientId, { platform: event.target.value })
                              }
                            />
                          </div>
                          <div className="field">
                            <label htmlFor={`${draft.clientId}-license`}>License</label>
                            <input
                              id={`${draft.clientId}-license`}
                              value={meta.license}
                              onChange={(event) =>
                                updateMetadata(draft.clientId, { license: event.target.value })
                              }
                            />
                          </div>
                          <div className="field field--wide">
                            <label htmlFor={`${draft.clientId}-url`}>Original URL</label>
                            <input
                              id={`${draft.clientId}-url`}
                              type="url"
                              value={meta.url}
                              placeholder="https://…"
                              onChange={(event) => updateMetadata(draft.clientId, { url: event.target.value })}
                            />
                          </div>
                          <div className="field field--wide">
                            <label htmlFor={`${draft.clientId}-changes`}>Own changes</label>
                            <input
                              id={`${draft.clientId}-changes`}
                              value={meta.changes}
                              onChange={(event) =>
                                updateMetadata(draft.clientId, { changes: event.target.value })
                              }
                            />
                          </div>
                          <div className="field field--wide">
                            <label htmlFor={`${draft.clientId}-notes`}>Catalog notes (one per line)</label>
                            <textarea
                              id={`${draft.clientId}-notes`}
                              rows={2}
                              value={meta.notes}
                              onChange={(event) =>
                                updateMetadata(draft.clientId, { notes: event.target.value })
                              }
                            />
                          </div>
                        </div>
                      </details>

                      {activeErrors.length > 0 && (
                        <ul className="validation-list validation-list--error" data-testid="draft-errors">
                          {activeErrors.map((error, index) => (
                            <li key={index}>{error}</li>
                          ))}
                        </ul>
                      )}
                      {activeWarnings.length > 0 && (
                        <ul className="validation-list validation-list--warning">
                          {activeWarnings.map((warning, index) => (
                            <li key={index}>{warning}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}

      <section className="card import-section" aria-labelledby="commit-title">
        <h2 id="commit-title" className="card-title">
          <Icon name="upload" size={18} /> 2. Commit & push to GitHub
        </h2>
        <div className="field">
          <label htmlFor="commit-message">Commit message</label>
          <input
            id="commit-message"
            data-testid="commit-message"
            value={commitMessage}
            onChange={(event) => {
              setCommitMessage(event.target.value);
              setCommitMessageEdited(true);
            }}
            disabled={busy}
          />
        </div>

        <div className="import-summary" data-testid="commit-summary">
          {readyDrafts.length === 0 ? (
            <p className="muted">Select and scan at least one model file to prepare a commit.</p>
          ) : (
            <>
              <p>
                <strong>{readyDrafts.length}</strong> model file{readyDrafts.length === 1 ? "" : "s"} +{" "}
                <strong>{previewCount}</strong> preview{previewCount === 1 ? "" : "s"} + updated{" "}
                <code>public/data/catalog.json</code> = <strong>{totalToUpload} blobs</strong> in one commit on{" "}
                <code>
                  {settings.owner}/{settings.repo}@{settings.branch}
                </code>
                .
              </p>
              <ul className="import-summary-list">
                {readyDrafts.map((draft) => {
                  const v = validationMap.get(draft.clientId);
                  return (
                    <li key={draft.clientId}>
                      <span className="model-id">{v?.id ?? "…"}</span>{" "}
                      <code>{v?.filePath ?? buildModelFilename(draft.metadata, draft.extension).filename}</code>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>

        {commitErrors.length > 0 && (
          <div className="alert alert--error" role="alert">
            <Icon name="info" size={18} />
            <div>
              <strong>Fix these issues before committing:</strong>
              <ul>
                {commitErrors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {commitWarnings.length > 0 && commitErrors.length === 0 && (
          <details className="import-warnings">
            <summary>{commitWarnings.length} scan warning(s)</summary>
            <ul className="validation-list validation-list--warning">
              {commitWarnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
          </details>
        )}

        <label className="check-toggle" htmlFor="commit-confirm">
          <input
            id="commit-confirm"
            data-testid="commit-confirm"
            type="checkbox"
            checked={confirmed}
            onChange={(event) => setConfirmed(event.target.checked)}
            disabled={busy}
          />
          <span className="check-toggle__box" aria-hidden="true">
            <Icon name="check" size={13} />
          </span>
          <span>
            I understand this creates and pushes a commit directly to{" "}
            <code>
              {settings.owner}/{settings.repo}@{settings.branch}
            </code>{" "}
            and triggers the GitHub Pages deployment workflow.
          </span>
        </label>

        <div className="import-commit-actions">
          <button
            type="button"
            className="btn btn--primary import-commit-button"
            onClick={() => void handleCommit()}
            disabled={!canCommit}
            data-testid="commit-push-button"
          >
            <Icon name="upload" size={18} />
            {busy ? "Committing & pushing…" : "Commit & Push to GitHub"}
          </button>
          {!settings.token.trim() && <span className="muted small">Enter a GitHub token first.</span>}
          {!confirmed && readyDrafts.length > 0 && (
            <span className="muted small">Confirm the checkbox to enable pushing.</span>
          )}
        </div>

        {progress.length > 0 && (
          <ol className="import-progress" aria-live="polite">
            {progress.map((stage, index) => (
              <li key={index}>
                <Icon name="check" size={15} /> {stage}
              </li>
            ))}
          </ol>
        )}
        {commitError && (
          <div className="alert alert--error" role="alert" data-testid="commit-error">
            <Icon name="info" size={18} />
            <div>
              <strong>Commit failed:</strong>
              <pre className="commit-error-text">{commitError}</pre>
            </div>
          </div>
        )}
        {commitResult && (
          <div className="alert alert--success" role="status" data-testid="commit-result">
            <Icon name="check" size={18} />
            <div>
              <strong>Commit pushed successfully.</strong>
              <p>
                <a href={commitResult.commitUrl} target="_blank" rel="noreferrer" className="text-link">
                  {commitResult.commitSha.slice(0, 12)} on GitHub <Icon name="external" size={13} />
                </a>
              </p>
              <ul className="import-summary-list">
                {commitResult.plan.entries.map((entry) => (
                  <li key={entry.id}>
                    <span className="model-id">{entry.id}</span> {entry.name} —{" "}
                    <code>{Object.values(entry.files)[0]}</code>
                  </li>
                ))}
              </ul>
              <p className="small muted">
                GitHub Actions will rebuild and deploy the site automatically. Wait for the workflow to finish,
                then reload this app to see the new model(s).
              </p>
              <button type="button" className="btn btn--secondary btn--sm" onClick={() => window.location.reload()}>
                <Icon name="refresh" size={15} /> Reload app
              </button>
            </div>
          </div>
        )}
      </section>

      <details className="card import-help">
        <summary>
          <Icon name="info" size={16} /> How scanning, renaming and preview generation work
        </summary>
        <ul>
          <li>
            <strong>Scan:</strong> file size, SHA-256, file format, and (for STL) exact mesh bounding box or
            (for STEP) approximate point extents are read locally in the browser. Product names embedded in
            STEP files are used as description hints if the filename has no description.
          </li>
          <li>
            <strong>Rename:</strong> the suggested name follows{" "}
            <code>gf_&lt;type&gt;_&lt;width&gt;x&lt;depth&gt;_&lt;height&gt;u_&lt;description&gt;[_v&lt;version&gt;].&lt;ext&gt;</code>.
            German terms are translated to English where known; everything remains editable before commit.
          </li>
          <li>
            <strong>Validate:</strong> duplicates by SHA-256, existing target paths, required fields, grid
            width/depth pairing, URL syntax and filename rules are checked against the latest catalog in
            GitHub at commit time. Rejected files never overwrite existing files.
          </li>
          <li>
            <strong>Preview:</strong> STL/STEP files are rendered locally as an isometric PNG (same style as
            the existing previews) and committed to <code>assets/images/previews/&lt;ID&gt;.png</code>.
          </li>
          <li>
            <strong>Push:</strong> a single atomic Git commit is created via the GitHub Git Data API containing
            the model file(s), preview PNG(s) and the updated catalog JSON. No token is ever stored in the
            repository.
          </li>
        </ul>
      </details>
    </div>
  );
}
