import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(rootDir, "dist");
const catalogPath = path.resolve(rootDir, "public", "data", "catalog.json");

const MIME_TYPES: Record<string, string> = {
  ".stl": "model/stl",
  ".step": "model/step",
  ".stp": "model/step",
  ".3mf": "model/3mf",
  ".obj": "model/obj",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".json": "application/json; charset=utf-8",
};

interface RawCatalog {
  models?: Array<{
    files?: Record<string, unknown>;
    relatedFiles?: Array<{ path?: unknown }>;
    preview?: unknown;
  }>;
}

function readCatalogAssetPaths(): string[] {
  if (!fs.existsSync(catalogPath)) return [];
  const raw = JSON.parse(fs.readFileSync(catalogPath, "utf8")) as RawCatalog;
  const paths = new Set<string>();
  for (const model of raw.models ?? []) {
    for (const filePath of Object.values(model.files ?? {})) {
      if (typeof filePath === "string" && filePath.trim()) paths.add(filePath.trim());
    }
    for (const related of model.relatedFiles ?? []) {
      if (related && typeof related.path === "string" && related.path.trim()) {
        paths.add(related.path.trim());
      }
    }
    if (typeof model.preview === "string" && model.preview.trim()) paths.add(model.preview.trim());
  }
  return Array.from(paths).sort();
}

function resolveSafePath(relativePath: string): string | null {
  const absolute = path.resolve(rootDir, relativePath);
  if (!absolute.startsWith(rootDir + path.sep)) return null;
  return absolute;
}

function catalogAssetsPlugin(): Plugin {
  return {
    name: "gridfinity-catalog-assets",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || (req.method !== "GET" && req.method !== "HEAD")) return next();
        let requestPath: string;
        try {
          requestPath = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "");
        } catch {
          return next();
        }
        if (!requestPath) return next();
        const allowed = new Set(readCatalogAssetPaths());
        if (!allowed.has(requestPath)) return next();
        const absolute = resolveSafePath(requestPath);
        if (!absolute || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) return next();
        const stat = fs.statSync(absolute);
        res.statusCode = 200;
        res.setHeader("Content-Type", MIME_TYPES[path.extname(absolute).toLowerCase()] ?? "application/octet-stream");
        res.setHeader("Content-Length", String(stat.size));
        res.setHeader("Cache-Control", "no-cache");
        if (req.method === "HEAD") {
          res.end();
          return;
        }
        fs.createReadStream(absolute).pipe(res);
      });
    },
    closeBundle() {
      if (!fs.existsSync(distDir)) return;
      const assetPaths = readCatalogAssetPaths();
      for (const relativePath of assetPaths) {
        const source = resolveSafePath(relativePath);
        if (!source || !fs.existsSync(source)) {
          throw new Error(`Catalog references a missing file: ${relativePath}`);
        }
        const destination = path.join(distDir, relativePath);
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(source, destination);
      }

      // Give the generated service worker a content-based version so every
      // deployment replaces old caches instead of serving stale model data.
      const swPath = path.join(distDir, "sw.js");
      if (fs.existsSync(swPath)) {
        const hash = crypto.createHash("sha256");
        for (const relativePath of ["index.html", "data/catalog.json", "sw.js"]) {
          const filePath = path.join(distDir, relativePath);
          if (fs.existsSync(filePath)) hash.update(fs.readFileSync(filePath));
        }
        const version = hash.digest("hex").slice(0, 12);
        const source = fs.readFileSync(swPath, "utf8");
        fs.writeFileSync(swPath, source.replace(/__BUILD_VERSION__/g, version));
      }
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), catalogAssetsPlugin()],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
});
