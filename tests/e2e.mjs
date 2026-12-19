#!/usr/bin/env node
/**
 * End-to-end tests for the Gridfinity Collection web app.
 *
 * Serves dist/ below a GitHub-Pages-like subpath (/gridfinity-collection/)
 * and exercises search, filters, detail pages, downloads, favorites
 * persistence, dark mode, mobile layout and PWA/offline caching.
 */
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const PREFIX = "/gridfinity-collection/";
const SCREENSHOT_DIR = process.env.E2E_SCREENSHOTS || null;
const RESULTS = [];

function check(condition, message) {
  assert.ok(condition, message);
  RESULTS.push(`PASS  ${message}`);
  console.log(`✓ ${message}`);
}

function findChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE && fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  }
  const cacheDir = path.join(os.homedir(), ".cache", "ms-playwright");
  if (fs.existsSync(cacheDir)) {
    const entries = fs.readdirSync(cacheDir).sort().reverse();
    for (const entry of entries) {
      if (entry.startsWith("chromium-")) {
        for (const sub of ["chrome-linux64/chrome", "chrome-linux/chrome"]) {
          const candidate = path.join(cacheDir, entry, sub);
          if (fs.existsSync(candidate)) return candidate;
        }
      }
      if (entry.startsWith("chromium_headless_shell-")) {
        for (const sub of ["chrome-headless-shell-linux64/chrome-headless-shell", "chrome-linux/headless_shell"]) {
          const candidate = path.join(cacheDir, entry, sub);
          if (fs.existsSync(candidate)) return candidate;
        }
      }
    }
  }
  for (const candidate of ["/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"]) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error("No Chromium executable found. Set PLAYWRIGHT_CHROMIUM_EXECUTABLE.");
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".stl": "model/stl",
  ".step": "model/step",
  ".stp": "model/step",
  ".wasm": "application/wasm",
};

function startPagesServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      try {
        const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
        if (!urlPath.startsWith(PREFIX)) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/plain");
          res.end("Not found (expected subpath)");
          return;
        }
        let rel = urlPath.slice(PREFIX.length);
        if (rel === "" || rel.endsWith("/")) rel += "index.html";
        const absolute = path.resolve(DIST, rel);
        if (!absolute.startsWith(DIST + path.sep) || !fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
          res.statusCode = 404;
          res.setHeader("Content-Type", "text/plain");
          res.end("Not found");
          return;
        }
        const stat = fs.statSync(absolute);
        res.statusCode = 200;
        res.setHeader("Content-Type", MIME[path.extname(absolute).toLowerCase()] || "application/octet-stream");
        res.setHeader("Content-Length", String(stat.size));
        res.setHeader("Cache-Control", "no-store");
        if (req.method === "HEAD") {
          res.end();
          return;
        }
        fs.createReadStream(absolute).pipe(res);
      } catch (error) {
        res.statusCode = 500;
        res.end(String(error));
      }
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, port: address.port, baseUrl: `http://127.0.0.1:${address.port}${PREFIX}` });
    });
  });
}

async function waitFor(fn, { timeout = 6000, interval = 50, message = "condition" } = {}) {
  const start = Date.now();
  let lastError;
  while (Date.now() - start < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
  throw new Error(`Timed out waiting for ${message}${lastError ? `: ${lastError.message}` : ""}`);
}

async function cardCount(page) {
  return page.locator('[data-testid="model-card"]').count();
}

async function waitForCardCount(page, expected, timeout = 6000) {
  await waitFor(
    async () => (await cardCount(page)) === expected,
    { timeout, message: `${expected} model cards (found ${await cardCount(page)})` },
  );
}

async function statValue(page, label) {
  const card = page.locator(".stat-card", { hasText: label }).first();
  return (await card.locator(".stat-value").textContent())?.trim();
}

function verifyDistAssets(catalog) {
  let checked = 0;
  const previewPaths = new Set();
  const imagePaths = new Set();
  const toolPhotoPaths = new Set();
  for (const model of catalog.models) {
    for (const relPath of Object.values(model.files)) {
      const target = path.join(DIST, relPath);
      check(fs.existsSync(target), `dist contains model file ${relPath}`);
      checked += 1;
      const expectedSha = crypto.createHash("sha256").update(fs.readFileSync(target)).digest("hex");
      assert.equal(expectedSha, model.sha256, `SHA-256 mismatch in dist for ${relPath}`);
    }
    for (const related of model.relatedFiles ?? []) {
      check(fs.existsSync(path.join(DIST, related.path)), `dist contains related file ${related.path}`);
      if (related.kind === "image") imagePaths.add(related.path);
      if (related.kind === "tool-photo") toolPhotoPaths.add(related.path);
    }
    if (model.preview) {
      check(fs.existsSync(path.join(DIST, model.preview)), `dist contains preview ${model.preview}`);
      previewPaths.add(model.preview);
    }
  }
  const modelFileCount = catalog.models.reduce((sum, model) => sum + Object.keys(model.files).length, 0);
  const previewModelCount = catalog.models.filter((model) => model.preview).length;
  const expectedImagePaths = new Set(
    catalog.models.flatMap((model) => (model.relatedFiles ?? []).filter((item) => item.kind === "image").map((item) => item.path)),
  );
  const expectedToolPhotoPaths = new Set(
    catalog.models.flatMap((model) => (model.relatedFiles ?? []).filter((item) => item.kind === "tool-photo").map((item) => item.path)),
  );
  check(checked === modelFileCount, `all ${modelFileCount} model files copied to dist (${checked})`);
  check(previewPaths.size === previewModelCount, `all ${previewModelCount} generated preview images copied to dist (${previewPaths.size})`);
  check(imagePaths.size === expectedImagePaths.size, `all ${expectedImagePaths.size} assembly maps copied to dist (${imagePaths.size})`);
  check(toolPhotoPaths.size === expectedToolPhotoPaths.size, `all ${expectedToolPhotoPaths.size} matching tool photos copied to dist (${toolPhotoPaths.size})`);
}

async function main() {
  assert.ok(fs.existsSync(path.join(DIST, "index.html")), "Run npm run build before npm run test:e2e");
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "data", "catalog.json"), "utf8"));
  verifyDistAssets(catalog);
  const allModels = catalog.models;
  const gridUnitOf = (model) => Number(model.gridUnitMm ?? catalog.gridUnitMm ?? 42);
  const modelsForGridUnit = (unit) => allModels.filter((model) => gridUnitOf(model) === unit);
  const summarizeGridUnit = (unit) => {
    const models = modelsForGridUnit(unit);
    return {
      total: models.length,
      bin: models.filter((model) => model.type === "bin").length,
      baseplate: models.filter((model) => model.type === "baseplate").length,
      insert: models.filter((model) => model.type === "insert").length,
      accessory: models.filter((model) => model.type === "accessory").length,
      formatCount: new Set(models.flatMap((model) => model.formats.map((format) => format.toLowerCase()))).size,
    };
  };
  const activeGridUnit = 42;
  const activeModels = modelsForGridUnit(activeGridUnit);
  const gridUnitSummary = {
    42: summarizeGridUnit(42),
    50: summarizeGridUnit(50),
  };
  const totalModels = activeModels.length;
  const typeCount = (type) => activeModels.filter((model) => model.type === type).length;
  const formatCount = new Set(activeModels.flatMap((model) => model.formats.map((format) => format.toLowerCase()))).size;
  const stepModelCount = activeModels.filter((model) => model.formats.includes("step")).length;
  const previewModelCount = activeModels.filter((model) => model.preview).length;
  const toolPhotoCount = new Set(
    activeModels.flatMap((model) => (model.relatedFiles ?? []).filter((item) => item.kind === "tool-photo").map((item) => item.path)),
  ).size;
  const maxBinNumber = Math.max(
    0,
    ...allModels
      .filter((model) => model.id.startsWith("GF-BIN-"))
      .map((model) => Number(model.id.slice("GF-BIN-".length))),
  );
  const nextBinId = `GF-BIN-${String(maxBinNumber + 1).padStart(4, "0")}`;
  const nextBinId2 = `GF-BIN-${String(maxBinNumber + 2).padStart(4, "0")}`;

  const { server, baseUrl } = await startPagesServer();
  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      "--no-sandbox",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });
  const pageErrors = [];
  const consoleErrors = [];
  const attachErrorListeners = (page, label) => {
    page.on("pageerror", (error) => pageErrors.push(`${label}: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") {
        const text = message.text();
        if (!/ERR_INTERNET_DISCONNECTED|Failed to load resource.*net::ERR/.test(text)) {
          consoleErrors.push(`${label}: ${text}`);
        }
      }
    });
  };

  try {
    // ------------------------------------------------------------
    // Desktop: dashboard, search, filters, favorites, details
    // ------------------------------------------------------------
    const desktopContext = await browser.newContext({
      viewport: { width: 1360, height: 900 },
      colorScheme: "light",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await desktopContext.newPage();
    attachErrorListeners(page, "desktop");

    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".hero h1", { timeout: 8000 });
    await waitFor(async () => (await statValue(page, "Total models")) === String(totalModels), { message: "dashboard stats" });

    check((await page.locator(".hero h1").textContent())?.includes("Gridfinity Collection"), "dashboard shows catalog title");
    check((await statValue(page, "Total models")) === String(totalModels), `dashboard total models = ${totalModels} (computed from JSON)`);
    check((await statValue(page, "Bins")) === String(typeCount("bin")), `dashboard bins = ${typeCount("bin")}`);
    check((await statValue(page, "Baseplates")) === String(typeCount("baseplate")), `dashboard baseplates = ${typeCount("baseplate")}`);
    check((await statValue(page, "Inserts")) === String(typeCount("insert")), `dashboard inserts = ${typeCount("insert")}`);
    check((await statValue(page, "Accessories")) === String(typeCount("accessory")), `dashboard accessories = ${typeCount("accessory")}`);
    check((await statValue(page, "File formats")) === String(formatCount), `dashboard file formats = ${formatCount}`);
    check((await page.locator(".stat-card").count()) === 6, "dashboard renders six statistic cards");
    check((await page.locator(".category-card").count()) === 4, "dashboard renders quick access categories");
    check((await page.locator("#recent-title").count()) === 1, "dashboard has recently added section");
    check((await page.locator("#popular-categories-title").count()) === 1, "dashboard has popular categories section");
    check(
      (await page.locator("#recent-title").locator("xpath=ancestor::section").locator('[data-testid="model-card"]').count()) === 6,
      "recently added shows 6 models from catalog",
    );
    if (SCREENSHOT_DIR) {
      fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "dashboard-desktop.png"), fullPage: true });
    }

    // Global iOS-style grid switch affects the whole page and persists
    const gridSwitch = page.locator(".grid-switch-bar");
    const gridToggle = page.locator(".ios-toggle");
    const switchBox = await gridSwitch.boundingBox();
    check(Boolean(switchBox && switchBox.y === 0), "grid switch bar is pinned to the top edge of the screen");
    check(await gridToggle.isVisible(), "iOS-style grid toggle is visible");
    check(!(await page.locator('[data-testid="grid-unit-toggle"]').isChecked()), "default grid switch is set to 42 mm");
    check((await gridSwitch.getAttribute("data-grid-unit")) === "42", "grid switch exposes the active 42 mm grid");
    await gridToggle.click();
    await waitFor(async () => (await statValue(page, "Total models")) === String(gridUnitSummary[50].total), { message: "50 mm dashboard stats" });
    check((await statValue(page, "Bins")) === String(gridUnitSummary[50].bin), "50 mm switch updates dashboard bins");
    check((await statValue(page, "Baseplates")) === String(gridUnitSummary[50].baseplate), "50 mm switch updates dashboard baseplates");
    check((await statValue(page, "Inserts")) === String(gridUnitSummary[50].insert), "50 mm switch updates dashboard inserts");
    check((await statValue(page, "Accessories")) === String(gridUnitSummary[50].accessory), "50 mm switch updates dashboard accessories");
    check((await page.locator('[data-testid="grid-unit-toggle"]').isChecked()), "switch is on for 50 mm grid");
    check((await page.evaluate(() => localStorage.getItem("gridfinity.gridUnit.v1"))) === "50", "grid selection is stored locally");
    await page.getByRole("link", { name: /All Models/ }).first().click();
    await waitForCardCount(page, gridUnitSummary[50].total);
    check(
      (await page.locator(".result-count").textContent())?.includes(`of ${gridUnitSummary[50].total}`),
      "50 mm switch filters the model library",
    );
    check((await page.locator('[data-testid="model-card"]').first().textContent())?.includes("50 mm Grid"), "cards show the active 50 mm grid unit");
    check((await page.locator("#filter-grid-unit").count()) === 0, "grid unit selector is no longer a library filter");
    await page.locator(".ios-toggle").click();
    await waitForCardCount(page, totalModels);
    check((await page.locator('[data-testid="model-card"]').first().textContent())?.includes("42 mm Grid"), "switching back shows 42 mm models");
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".hero h1");
    await waitFor(async () => (await statValue(page, "Total models")) === String(totalModels), { message: "back to 42 mm dashboard" });

    // Global dashboard search
    await page.getByLabel("Global model search").fill("screw organizer");
    await page.getByLabel("Global model search").press("Enter");
    await waitFor(async () => (await cardCount(page)) === 1, { message: "dashboard search result" });
    check(page.url().includes("#/models?q=") && page.url().includes("screw"), "global search navigates to library with query");
    check((await page.locator('[data-testid="model-card"]').first().getAttribute("data-model-id")) === "GF-BIN-0061", "search finds Screw Organizer by name");
    check((await page.locator(".result-count").textContent())?.includes(`Showing 1 of ${totalModels}`), "result count reflects search");

    // Reset filters via active filter / reset
    await page.getByRole("button", { name: /Reset all filters/i }).first().click();
    await waitForCardCount(page, totalModels);
    check(!page.url().includes("q="), "reset all clears search/filter parameters");

    // Filters combined
    await page.locator("#filter-type").selectOption("baseplate");
    await waitForCardCount(page, typeCount("baseplate"));
    check((await page.locator("h1").textContent())?.trim() === "Baseplates", "type filter updates library heading");
    await page.locator("#filter-width").selectOption("4");
    await page.locator("#filter-depth").selectOption("5");
    await page.locator("#filter-format").selectOption("stl");
    await waitForCardCount(page, 3);
    check((await page.locator(".result-count").textContent())?.includes(`Showing 3 of ${totalModels}`), "combined type+width+depth+format filters yield 3 models");
    check(page.url().includes("type=baseplate") && page.url().includes("width=4") && page.url().includes("depth=5"), "filters are represented in URL query");
    check((await page.locator(".active-chip").count()) === 4, "active filter chips are rendered");
    await page.locator("#filters-reset").click();
    await waitForCardCount(page, totalModels);

    await page.locator('label[for="filter-cad"]').click();
    await waitForCardCount(page, stepModelCount);
    check(true, `CAD files filter returns ${stepModelCount} STEP models`);
    await page.locator('label[for="filter-cad"]').click();
    await waitForCardCount(page, totalModels);

    await page.locator('label[for="filter-preview"]').click();
    await waitForCardCount(page, previewModelCount);
    check((await page.locator(".model-card img.model-preview-image").count()) === previewModelCount, "all previewed cards render a generated preview image");
    check((await page.locator(".model-card__tool-photo").count()) === toolPhotoCount, `all ${toolPhotoCount} tool-holder cards show a matching tool photo thumbnail`);
    await page.locator(".model-card img.model-preview-image").first().waitFor({ state: "visible" });
    await waitFor(
      async () =>
        page.evaluate(() => {
          const image = document.querySelector(".model-card img.model-preview-image");
          return Boolean(image && image.complete && image.naturalWidth > 0);
        }),
      { message: "first preview image loaded" },
    );
    check(true, `preview filter keeps ${previewModelCount} previewed models and preview images load`);
    await page.locator('label[for="filter-preview"]').click();
    await waitForCardCount(page, totalModels);

    await page.locator("#filter-origin").selectOption("unknown");
    await waitForCardCount(page, totalModels);
    await page.locator("#filter-origin").selectOption("custom");
    await page.waitForSelector('[data-testid="empty-state"]');
    await page.locator("#filter-origin").selectOption("");
    await waitForCardCount(page, totalModels);
    check(true, "origin filter distinguishes Unknown / Custom / External");

    await page.getByLabel("Search model library").fill("step");
    await waitForCardCount(page, stepModelCount);
    check(true, `library search finds ${stepModelCount} models by format/description`);
    await page.getByLabel("Search model library").fill("");
    await waitForCardCount(page, totalModels);

    // Favorites persistence
    const firstCard = page.locator('[data-testid="model-card"]').first();
    const firstId = await firstCard.getAttribute("data-model-id");
    await firstCard.locator(".favorite-button").click();
    const stored = await page.evaluate(() => localStorage.getItem("gridfinity.favorites.v1"));
    check(stored?.includes(firstId), "favorite is written to LocalStorage");
    await page.locator('label[for="filter-favorites"]').click();
    await waitForCardCount(page, 1);
    check((await page.locator('[data-testid="model-card"]').getAttribute("data-model-id")) === firstId, "favorites-only filter returns marked model");
    await page.locator('label[for="filter-favorites"]').click();
    await waitForCardCount(page, totalModels);

    await page.getByRole("link", { name: /^Favorites/ }).click();
    await page.waitForSelector('[data-testid="favorites-grid"]');
    await waitForCardCount(page, 1);
    check((await page.locator("h1").textContent())?.trim() === "Favorites", "favorites page lists saved model");
    check((await page.locator(".device-pill").textContent())?.includes("Device-local"), "favorites page marks feature as device-local");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-testid="favorites-grid"]');
    await waitForCardCount(page, 1);
    check((await page.locator('[data-testid="model-card"]').getAttribute("data-model-id")) === firstId, "favorites survive page reload");
    await page.locator('[data-testid="model-card"] .favorite-button').click();
    await page.waitForSelector('[data-testid="favorites-empty"]');
    check(true, "removing a favorite updates favorites view");
    await page.evaluate(() => localStorage.removeItem("gridfinity.favorites.v1"));

    // Detail page
    await page.goto(`${baseUrl}#/model/GF-BIN-0061`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-testid="model-detail"]');
    check((await page.locator(".detail-header h1").textContent())?.includes("Screw Organizer"), "detail page shows model name");
    check((await page.locator(".detail-id-row .model-id").textContent())?.trim() === "GF-BIN-0061", "detail page shows model ID");
    const dimensionText = await page.locator(".dimension-grid").textContent();
    check(dimensionText.includes("7") && dimensionText.includes("6U"), "detail page shows grid dimensions and height");
    const downloadHref = await page.locator('a.download-link[data-format="step"]').first().getAttribute("href");
    check(
      downloadHref === `${baseUrl}bins/specialized/gf_bin_7x7_6u_screw-organizer.step`,
      "download link resolves relative path below deployment subpath",
    );
    const headResponse = await fetch(downloadHref, { method: "HEAD" });
    check(headResponse.status === 200, "download link points to existing file (HTTP 200)");
    check(
      Number(headResponse.headers.get("content-length")) === 15943662,
      "download file size matches original STEP file",
    );
    check((await page.locator(".detail-description").textContent())?.toLowerCase().includes("screw organizer"), "detail page shows description");
    check((await page.locator(".source-list").first().textContent())?.includes("Unknown"), "detail page marks Unknown source/license");
    await page.waitForFunction(() => {
      const image = document.querySelector(".model-card__preview img.model-preview-image, .preview-card img.model-preview-image");
      return Boolean(image && image.complete && image.naturalWidth > 0);
    }, { timeout: 6000 });
    const detailPreviewHref = await page.locator(".preview-card img.model-preview-image").getAttribute("src");
    check(detailPreviewHref === `${baseUrl}assets/images/previews/GF-BIN-0061.png`, "detail page shows generated isometric preview image below subpath");
    const previewResponse = await fetch(detailPreviewHref);
    check(previewResponse.status === 200 && (await previewResponse.arrayBuffer()).byteLength > 1000, "generated preview file exists and is served");

    await page.getByRole("button", { name: "Copy ID" }).click();
    await waitFor(async () => (await page.getByRole("button", { name: "ID copied" }).count()) === 1, { message: "copy ID feedback" });
    check(true, "copy model ID gives feedback");
    await page.getByRole("button", { name: "Share" }).click();
    await waitFor(
      async () => (await page.locator(".detail-actions").textContent())?.includes("Link copied") ||
        (await page.locator(".detail-actions").textContent())?.includes("Shared"),
      { message: "share feedback" },
    );
    check(true, "share provides feedback");
    await page.locator(".back-link").click();
    await waitFor(async () => page.url().includes("#/models"), { message: "back to models navigation" });
    check(true, "back link returns to model overview");

    // Tool-holder detail with matching tool photo
    await page.goto(`${baseUrl}#/model/GF-BIN-0065`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-testid="model-detail"][data-model-id="GF-BIN-0065"]');
    check((await page.locator(".detail-header h1").textContent())?.includes("Jokari"), "tool-holder detail shows model name");
    check((await page.locator(".tool-photo-card").count()) === 1, "tool-holder detail shows matching tool section");
    await page.waitForFunction(() => {
      const image = document.querySelector(".tool-photo-card img");
      return Boolean(image && image.complete && image.naturalWidth > 0);
    }, { timeout: 6000 });
    const toolPhotoSrc = await page.locator(".tool-photo-card img").getAttribute("src");
    check(
      toolPhotoSrc === `${baseUrl}assets/images/tool-photos/GF-BIN-0065.jpeg`,
      "matching tool photo resolves below deployment subpath",
    );

    // Modular baseplate detail with project resources & assembly map
    await page.goto(`${baseUrl}#/model/GF-BASE-0024`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-testid="model-detail"][data-model-id="GF-BASE-0024"]');
    check((await page.locator(".detail-header h1").textContent())?.includes("Boxo 745 mm"), "modular baseplate detail shows project name");
    const projectText = await page.locator(".detail-main").textContent();
    check(projectText.includes("17 × 9 units") && projectText.includes("A1"), "modular detail shows assembly grid and position");
    await page.waitForFunction(() => {
      const image = document.querySelector(".assembly-map img");
      return image && image.complete && image.naturalWidth > 0;
    }, { timeout: 6000 });
    check(true, "existing assembly map image loads without broken path");
    const mapSrc = await page.locator(".assembly-map img").getAttribute("src");
    check(
      mapSrc === `${baseUrl}baseplates/modular/boxo-745mm-17x9/assembly-map.png`,
      "assembly map image path is relative to deployment subpath",
    );
    const guideHref = await page.locator('.file-row--related a[download]').first().getAttribute("href");
    check(
      guideHref === `${baseUrl}baseplates/modular/boxo-745mm-17x9/print-guide.txt`,
      "related print guide link uses relative subpath",
    );
    const guideResponse = await fetch(guideHref);
    check(guideResponse.status === 200 && (await guideResponse.text()).includes("Gridfinity Baseplate Print Guide"), "original print guide is downloadable and intact");
    const baseplateHref = await page.locator('a.download-link[data-format="stl"]').first().getAttribute("href");
    check(baseplateHref === `${baseUrl}baseplates/modular/boxo-745mm-17x9/gf_baseplate_17x9_padded_a1.stl`, "modular piece download link works below subpath");
    const baseplateHead = await fetch(baseplateHref, { method: "HEAD" });
    check(baseplateHead.status === 200 && Number(baseplateHead.headers.get("content-length")) === 545084, "modular STL file exists with correct size");
    if (SCREENSHOT_DIR) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, "detail-desktop.png"), fullPage: true });
    }

    // Duplicate pair relation
    await page.goto(`${baseUrl}#/model/GF-BASE-0018`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-testid="model-detail"][data-model-id="GF-BASE-0018"]');
    check((await page.locator('[data-testid="model-detail"]').textContent())?.includes("Identical copy"), "exact duplicate pair is marked in detail view");
    check((await page.locator('.detail-aside a[href="#/model/GF-BASE-0015"]').count()) === 1, "duplicate detail links to its identical twin");

    // Dark mode toggle + persistence
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".hero h1");
    await page.evaluate(() => {
      localStorage.removeItem("gridfinity.theme.v1");
    });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".hero h1");
    const themeBefore = await page.locator("html").getAttribute("data-theme");
    const bgBefore = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await page.locator(".sidebar .theme-toggle").click();
    await waitFor(async () => (await page.locator("html").getAttribute("data-theme")) !== themeBefore, { message: "theme toggle" });
    const themeAfter = await page.locator("html").getAttribute("data-theme");
    const bgAfter = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    check(themeAfter === "dark" && bgAfter !== bgBefore, "dark mode toggle changes theme and styles");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector(".hero h1");
    check((await page.locator("html").getAttribute("data-theme")) === "dark", "dark mode preference persists after reload");
    await page.locator(".sidebar .theme-toggle").click();
    await waitFor(async () => (await page.locator("html").getAttribute("data-theme")) === "light", { message: "theme back to light" });

    // About page
    await page.locator('.sidebar a[href="#/about"]').click();
    await page.waitForSelector(".about-page");
    check((await page.locator(".about-page").textContent())?.includes("LocalStorage"), "about page documents local storage and privacy");
    check((await page.locator(".about-page").textContent())?.includes("public/data/catalog.json"), "about page documents JSON data source");

    await desktopContext.close();

    // ------------------------------------------------------------
    // Mobile layout test
    // ------------------------------------------------------------
    const mobileContext = await browser.newContext({
      viewport: { width: 360, height: 760 },
      isMobile: true,
      hasTouch: true,
      colorScheme: "light",
    });
    const mobile = await mobileContext.newPage();
    attachErrorListeners(mobile, "mobile");
    await mobile.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await mobile.waitForSelector(".hero h1");
    await waitFor(async () => (await statValue(mobile, "Total models")) === String(totalModels), { message: "mobile dashboard", timeout: 8000 });
    check(await mobile.locator(".bottom-nav").isVisible(), "mobile bottom navigation is visible");
    check(!(await mobile.locator(".sidebar").isVisible()), "desktop sidebar is hidden on mobile");
    check(await mobile.locator(".mobile-header").isVisible(), "mobile top header is visible");
    check(await mobile.locator(".grid-switch-bar").isVisible(), "grid switch bar is visible on mobile");
    const mobileSwitchBox = await mobile.locator(".grid-switch-bar").boundingBox();
    check(Boolean(mobileSwitchBox && mobileSwitchBox.y === 0), "mobile grid switch is pinned to the top edge");
    const overflowDashboard = await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(overflowDashboard, "dashboard has no horizontal overflow at 360px width");
    if (SCREENSHOT_DIR) {
      await mobile.screenshot({ path: path.join(SCREENSHOT_DIR, "dashboard-mobile.png"), fullPage: true });
    }

    await mobile.locator('.bottom-nav a[href="#/models"]').click();
    await mobile.waitForSelector(".models-page");
    await waitForCardCount(mobile, totalModels);
    const overflowLibrary = await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(overflowLibrary, "model library has no horizontal overflow at 360px width");
    await mobile.locator("#filters-toggle").tap();
    await mobile.waitForSelector(".filter-sheet");
    check(await mobile.locator(".filter-sheet").isVisible(), "mobile filter sheet opens");
    await mobile.locator(".filter-sheet #filter-type").selectOption("baseplate");
    await waitForCardCount(mobile, typeCount("baseplate"));
    await mobile.locator(".filter-sheet .filter-actions .btn--primary").tap();
    await waitFor(async () => !(await mobile.locator(".filter-sheet").isVisible()), { message: "filter sheet closes" });
    check((await mobile.locator(".result-count").textContent())?.includes(`Showing ${typeCount("baseplate")} of ${totalModels}`), "mobile filters update results live");
    if (SCREENSHOT_DIR) {
      await mobile.screenshot({ path: path.join(SCREENSHOT_DIR, "library-mobile.png"), fullPage: true });
    }

    // Mobile More drawer contains full navigation
    await mobile.locator(".bottom-nav button").last().tap();
    await mobile.waitForSelector(".drawer");
    const drawerText = await mobile.locator(".drawer__nav").textContent();
    for (const label of ["Dashboard", "All Models", "Bins", "Baseplates", "Inserts", "Accessories", "Favorites", "Add Model", "About"]) {
      check(drawerText?.includes(label), `mobile menu contains ${label}`);
    }
    await mobile.locator('.drawer__nav a[href="#/models?type=bin"]').tap();
    await mobile.waitForSelector(".models-page");
    await waitFor(async () => (await mobile.locator("h1").textContent())?.trim() === "Bins", { message: "mobile bins nav" });
    await waitForCardCount(mobile, typeCount("bin"));
    check(true, "mobile navigation to Bins works");

    await mobile.locator('[data-testid="model-card"]').first().locator(".model-card__link").tap();
    await mobile.waitForSelector('[data-testid="model-detail"]');
    const overflowDetail = await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(overflowDetail, "detail page has no horizontal overflow at 360px width");
    check(await mobile.locator(".detail-header h1").isVisible(), "detail view works on mobile");
    if (SCREENSHOT_DIR) {
      await mobile.screenshot({ path: path.join(SCREENSHOT_DIR, "detail-mobile.png"), fullPage: true });
    }
    await mobileContext.close();

    // ------------------------------------------------------------
    // Add Model / Import page (GitHub API mocked, no real commits)
    // ------------------------------------------------------------
    const importContext = await browser.newContext({
      viewport: { width: 1360, height: 950 },
      colorScheme: "light",
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const importPage = await importContext.newPage();
    attachErrorListeners(importPage, "import");

    // Build two new test files with unique content/hashes (no collision with repo files).
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gf-import-e2e-"));
    const makeBoxStl = (width, depth, height) => {
      const x1 = width;
      const y1 = depth;
      const z1 = height;
      const quads = [
        [[0, 0, 0], [x1, 0, 0], [x1, y1, 0], [0, y1, 0]],
        [[0, 0, z1], [0, y1, z1], [x1, y1, z1], [x1, 0, z1]],
        [[0, 0, 0], [0, y1, 0], [0, y1, z1], [0, 0, z1]],
        [[x1, 0, 0], [x1, 0, z1], [x1, y1, z1], [x1, y1, 0]],
        [[0, 0, 0], [0, 0, z1], [x1, 0, z1], [x1, 0, 0]],
        [[0, y1, 0], [x1, y1, 0], [x1, y1, z1], [0, y1, z1]],
      ];
      const triangles = [];
      for (const [a, b, c, d] of quads) {
        triangles.push([...a, ...b, ...c], [...a, ...c, ...d]);
      }
      const buffer = Buffer.alloc(84 + triangles.length * 50);
      buffer.writeUInt32LE(triangles.length, 80);
      triangles.forEach((tri, index) => {
        const base = 84 + index * 50 + 12;
        for (let i = 0; i < 9; i += 1) buffer.writeFloatLE(tri[i], base + i * 4);
      });
      return buffer;
    };
    const syntheticStlPath = path.join(tempDir, "Custom Test Box 2x3x6.stl");
    fs.writeFileSync(syntheticStlPath, makeBoxStl(83.5, 125.5, 42));
    const originalStepText = fs.readFileSync(
      path.join(ROOT, "bins", "specialized", "gf_bin_2x1_5u_digital-angle-gauge_v1.step"),
      "utf8",
    );
    const modifiedStepText = originalStepText.replace(
      "/* description */ (''),",
      "/* description */ ('E2E import test copy'),",
    );
    assert.notEqual(modifiedStepText, originalStepText, "STEP test copy must differ from repository file");
    const syntheticStepPath = path.join(tempDir, "New Gauge Holder 2x1x5.step");
    fs.writeFileSync(syntheticStepPath, modifiedStepText);

    // Mock GitHub Git Data API
    const baseCatalogText = fs.readFileSync(path.join(ROOT, "public", "data", "catalog.json"), "utf8");
    const baseCatalog = JSON.parse(baseCatalogText);
    let blobCounter = 0;
    const mockBlobs = new Map();
    const mockRequests = { blobs: [], tree: null, commit: null, refPatch: null, authHeaders: [] };
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Authorization, Content-Type, Accept, X-GitHub-Api-Version",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
      "Content-Type": "application/json",
    };
    const baseTreeEntries = [
      { path: "public/data/catalog.json", mode: "100644", type: "blob", sha: "catalog-blob-base" },
    ];
    const seenTreePaths = new Set(["public/data/catalog.json"]);
    for (const model of baseCatalog.models) {
      for (const p of Object.values(model.files)) {
        if (!seenTreePaths.has(p)) {
          seenTreePaths.add(p);
          baseTreeEntries.push({ path: p, mode: "100644", type: "blob", sha: `existing-${seenTreePaths.size}` });
        }
      }
      for (const related of model.relatedFiles ?? []) {
        if (!seenTreePaths.has(related.path)) {
          seenTreePaths.add(related.path);
          baseTreeEntries.push({ path: related.path, mode: "100644", type: "blob", sha: `existing-${seenTreePaths.size}` });
        }
      }
      if (model.preview && !seenTreePaths.has(model.preview)) {
        seenTreePaths.add(model.preview);
        baseTreeEntries.push({ path: model.preview, mode: "100644", type: "blob", sha: `existing-${seenTreePaths.size}` });
      }
    }
    await importContext.route(/^https:\/\/api\.github\.com\//, async (route) => {
      const request = route.request();
      const method = request.method();
      if (method === "OPTIONS") {
        await route.fulfill({ status: 204, headers: corsHeaders, body: "" });
        return;
      }
      const url = new URL(request.url());
      const apiPath = url.pathname;
      const auth = request.headers()["authorization"];
      if (auth) mockRequests.authHeaders.push(auth);
      const json = (status, body) =>
        route.fulfill({ status, headers: corsHeaders, body: JSON.stringify(body) });
      if (method === "GET" && apiPath === "/user") {
        await json(200, { login: "tester" });
        return;
      }
      if (method === "GET" && apiPath === "/repos/karst3nl/gridfinity-collection") {
        await json(200, { full_name: "karst3nl/gridfinity-collection", default_branch: "main" });
        return;
      }
      if (method === "GET" && apiPath === "/repos/karst3nl/gridfinity-collection/git/ref/heads/main") {
        await json(200, { ref: "refs/heads/main", object: { sha: "head-base-sha" } });
        return;
      }
      if (method === "GET" && apiPath === "/repos/karst3nl/gridfinity-collection/git/commits/head-base-sha") {
        await json(200, { sha: "head-base-sha", tree: { sha: "tree-base-sha" } });
        return;
      }
      if (method === "GET" && apiPath === "/repos/karst3nl/gridfinity-collection/git/trees/tree-base-sha") {
        await json(200, { sha: "tree-base-sha", tree: baseTreeEntries, truncated: false });
        return;
      }
      if (method === "GET" && apiPath === "/repos/karst3nl/gridfinity-collection/git/blobs/catalog-blob-base") {
        await json(200, {
          sha: "catalog-blob-base",
          encoding: "base64",
          content: Buffer.from(baseCatalogText, "utf8").toString("base64"),
        });
        return;
      }
      if (method === "POST" && apiPath === "/repos/karst3nl/gridfinity-collection/git/blobs") {
        const body = JSON.parse(request.postData() ?? "{}");
        blobCounter += 1;
        const sha = `new-blob-${blobCounter}`;
        mockBlobs.set(sha, Buffer.from(body.content ?? "", "base64"));
        mockRequests.blobs.push({ sha, encoding: body.encoding, bytes: mockBlobs.get(sha).length });
        await json(201, { sha });
        return;
      }
      if (method === "POST" && apiPath === "/repos/karst3nl/gridfinity-collection/git/trees") {
        mockRequests.tree = JSON.parse(request.postData() ?? "{}");
        await json(201, { sha: "tree-new-sha" });
        return;
      }
      if (method === "POST" && apiPath === "/repos/karst3nl/gridfinity-collection/git/commits") {
        mockRequests.commit = JSON.parse(request.postData() ?? "{}");
        await json(201, { sha: "commit-new-sha" });
        return;
      }
      if (method === "PATCH" && apiPath === "/repos/karst3nl/gridfinity-collection/git/refs/heads/main") {
        mockRequests.refPatch = JSON.parse(request.postData() ?? "{}");
        await json(200, { ref: "refs/heads/main", object: { sha: mockRequests.refPatch.sha } });
        return;
      }
      await json(404, { message: `Unhandled mock route ${method} ${apiPath}` });
    });

    await importPage.goto(`${baseUrl}#/import`, { waitUntil: "domcontentloaded" });
    await importPage.waitForSelector(".import-page");
    check((await importPage.locator(".import-page h1").textContent())?.includes("Add Models"), "Add Model import page is available");
    check((await importPage.locator('[data-testid="import-token"]').getAttribute("type")) === "password", "GitHub token input is a password field");
    check((await importPage.locator('[data-testid="import-owner"]').inputValue()) === "karst3nl", "import page pre-fills repository owner from GitHub Pages origin");
    check((await importPage.locator('[data-testid="import-repo"]').inputValue()) === "gridfinity-collection", "import page pre-fills repository name");
    check((await importPage.locator('[data-testid="commit-push-button"]').isDisabled()), "commit button is disabled without files/token/confirmation");

    await importPage
      .locator('[data-testid="import-file-input"]')
      .setInputFiles([
        syntheticStlPath,
        syntheticStepPath,
        path.join(ROOT, "accessories", "other", "gf_accessory_baseplate-holder-desk.stl"),
      ]);
    await waitFor(async () => (await importPage.locator('[data-testid="draft-card"]').count()) === 3, {
      timeout: 8000,
      message: "three scanned draft cards",
    });
    const stlCard = importPage.locator('[data-testid="draft-card"][data-file-name="Custom Test Box 2x3x6.stl"]');
    const stepCard = importPage.locator('[data-testid="draft-card"][data-file-name="New Gauge Holder 2x1x5.step"]');
    const duplicateCard = importPage.locator('[data-testid="draft-card"][data-file-name="gf_accessory_baseplate-holder-desk.stl"]');

    await waitFor(async () => (await stlCard.locator('[data-testid="draft-path"]').textContent())?.includes("bins/custom/gf_bin_2x3_6u_custom-test-box.stl"), {
      message: "STL standardized path suggestion",
    });
    check((await stlCard.locator('[data-testid="draft-id"]').textContent())?.trim() === nextBinId, `new STL draft gets next stable catalog ID ${nextBinId}`);
    check((await stlCard.locator('[data-testid="draft-measured"]').textContent())?.includes("83.5 × 125.5 × 42 mm"), "STL scan measures exact bounding box");
    check((await stlCard.locator('[data-testid="draft-filename"]').textContent())?.trim() === "gf_bin_2x3_6u_custom-test-box.stl", "STL file name is normalized to repository convention");

    await waitFor(async () => (await stepCard.locator('[data-testid="draft-path"]').textContent())?.includes("bins/specialized/gf_bin_2x1_5u_new-gauge-holder.step"), {
      timeout: 12000,
      message: "STEP standardized path suggestion",
    });
    check((await stepCard.locator('[data-testid="draft-id"]').textContent())?.trim() === nextBinId2, `new STEP draft gets next stable catalog ID ${nextBinId2}`);
    check((await stepCard.locator('[data-testid="draft-measured"]').textContent())?.includes("Approximate STEP point extent"), "STEP scan reports approximate point extent");
    check((await duplicateCard.locator('[data-testid="draft-errors"]').textContent())?.includes("Exact duplicate of existing model GF-ACC-0001"), "duplicate SHA-256 is detected and blocked");

    await waitFor(async () => (await stlCard.locator('[data-testid="draft-preview-image"]').count()) === 1, {
      timeout: 10000,
      message: "STL isometric preview rendered in browser",
    });
    await waitFor(async () => (await stepCard.locator('[data-testid="draft-preview-image"]').count()) === 1, {
      timeout: 25000,
      message: "STEP isometric preview rendered in browser via OpenCascade",
    });
    await importPage.waitForFunction(() => {
      const images = Array.from(document.querySelectorAll('[data-testid="draft-preview-image"]'));
      return images.length === 3 && images.every((img) => img.complete && img.naturalWidth > 0);
    }, { timeout: 10000 });
    check(true, "browser generates real isometric previews for both STL and STEP uploads");
    if (SCREENSHOT_DIR) {
      fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
      await importPage.screenshot({ path: path.join(SCREENSHOT_DIR, "import-desktop.png"), fullPage: true });
    }

    await duplicateCard.locator('[data-testid="draft-remove"]').click();
    await waitFor(async () => (await importPage.locator('[data-testid="draft-card"]').count()) === 2, {
      message: "duplicate draft removed",
    });
    check((await importPage.locator('[data-testid="draft-card"]').count()) === 2, "removing duplicate leaves two valid drafts");

    await importPage.locator('[data-testid="import-token"]').fill("fake-test-token");
    await importPage.locator('[data-testid="test-connection-button"]').click();
    await waitFor(async () => (await importPage.locator('[data-testid="connection-status"]').textContent())?.includes("Connected"), {
      message: "connection test succeeds against mocked API",
    });
    check(
      (await importPage.locator('[data-testid="connection-status"]').textContent())?.includes("tester"),
      "connection test shows authenticated user and repository",
    );
    check(mockRequests.authHeaders.some((value) => value === "Bearer fake-test-token"), "API requests use Bearer token authentication");
    const sessionToken = await importPage.evaluate(() => sessionStorage.getItem("gridfinity.github-token.session.v1"));
    const localToken = await importPage.evaluate(() => localStorage.getItem("gridfinity.github-token.local.v1"));
    check(sessionToken === "fake-test-token" && localToken === null, "token is kept in sessionStorage only unless remember is checked");

    const summaryText = await importPage.locator('[data-testid="commit-summary"]').textContent();
    check(summaryText?.includes("bins/custom/gf_bin_2x3_6u_custom-test-box.stl") && summaryText?.includes("bins/specialized/gf_bin_2x1_5u_new-gauge-holder.step"), "commit summary lists standardized target paths");
    check(summaryText?.includes("2 model files") && summaryText?.includes("2 previews") && summaryText?.includes("5 blobs"), "commit summary counts files, previews and catalog update");

    await importPage.locator('[data-testid="commit-message"]').fill("feat: add E2E test models");
    await importPage.locator('label[for="commit-confirm"]').click();
    await waitFor(async () => !(await importPage.locator('[data-testid="commit-push-button"]').isDisabled()), {
      message: "commit button enabled after confirmation",
    });
    await importPage.locator('[data-testid="commit-push-button"]').click();
    await importPage.waitForSelector('[data-testid="commit-result"]', { timeout: 15000 });
    check((await importPage.locator('[data-testid="commit-result"]').textContent())?.includes("Commit pushed successfully"), "commit and push success message is shown");
    check(mockRequests.blobs.length === 5, "five blobs uploaded (2 models, 2 previews, 1 catalog)");
    check(mockRequests.tree?.base_tree === "tree-base-sha" && mockRequests.tree?.tree?.length === 5, "new git tree uses base_tree and contains exactly 5 new paths");
    const treePaths = mockRequests.tree.tree.map((entry) => entry.path).sort();
    const expectedPaths = [
      `assets/images/previews/${nextBinId}.png`,
      `assets/images/previews/${nextBinId2}.png`,
      "bins/custom/gf_bin_2x3_6u_custom-test-box.stl",
      "bins/specialized/gf_bin_2x1_5u_new-gauge-holder.step",
      "public/data/catalog.json",
    ].sort();
    check(JSON.stringify(treePaths) === JSON.stringify(expectedPaths), "git tree contains model files, previews and catalog JSON at expected paths");
    const catalogEntry = mockRequests.tree.tree.find((entry) => entry.path === "public/data/catalog.json");
    const updatedCatalog = JSON.parse(mockBlobs.get(catalogEntry.sha).toString("utf8"));
    check(updatedCatalog.models.length === allModels.length + 2, `committed catalog contains ${allModels.length + 2} models`);
    const newStlEntry = updatedCatalog.models.find((model) => model.id === nextBinId);
    const newStepEntry = updatedCatalog.models.find((model) => model.id === nextBinId2);
    check(newStlEntry?.files.stl === "bins/custom/gf_bin_2x3_6u_custom-test-box.stl" && newStlEntry?.preview === `assets/images/previews/${nextBinId}.png`, "new STL catalog entry has correct file and preview path");
    check(newStlEntry?.grid.width === 2 && newStlEntry?.grid.depth === 3 && newStlEntry?.grid.height === 6 && newStlEntry?.sourceAuthor === undefined && newStlEntry?.source.author === "Unknown", "new STL entry stores scanned grid and unknown source defaults");
    const stlBlob = mockBlobs.get(mockRequests.tree.tree.find((entry) => entry.path === "bins/custom/gf_bin_2x3_6u_custom-test-box.stl").sha);
    check(stlBlob.equals(fs.readFileSync(syntheticStlPath)), "uploaded STL blob is byte-identical to selected file");
    const previewBlob = mockBlobs.get(mockRequests.tree.tree.find((entry) => entry.path === `assets/images/previews/${nextBinId}.png`).sha);
    check(previewBlob.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) && previewBlob.length > 1000, "uploaded preview blob is a valid PNG");
    check(newStepEntry?.formats?.includes("step") && newStepEntry?.files.step === "bins/specialized/gf_bin_2x1_5u_new-gauge-holder.step", "new STEP catalog entry has correct format and path");
    check(mockRequests.commit?.message === "feat: add E2E test models" && mockRequests.commit?.tree === "tree-new-sha" && mockRequests.commit?.parents?.[0] === "head-base-sha", "commit payload has message, tree and parent");
    check(mockRequests.refPatch?.sha === "commit-new-sha" && mockRequests.refPatch?.force === false, "branch ref is updated without force push");
    check((await importPage.locator('[data-testid="commit-result"] a').getAttribute("href")) === "https://github.com/karst3nl/gridfinity-collection/commit/commit-new-sha", "success panel links to the new GitHub commit");
    check((await importPage.locator('[data-testid="draft-card"]').count()) === 0, "draft list clears after successful commit");
    await importContext.close();
    fs.rmSync(tempDir, { recursive: true, force: true });

    // ------------------------------------------------------------
    // PWA manifest, service worker and offline tests
    // ------------------------------------------------------------
    const pwaContext = await browser.newContext({
      viewport: { width: 1280, height: 900 },
      colorScheme: "light",
    });
    const pwa = await pwaContext.newPage();
    attachErrorListeners(pwa, "pwa");
    await pwa.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await pwa.waitForSelector(".hero h1");
    await waitFor(async () => (await statValue(pwa, "Total models")) === String(totalModels), { message: "PWA initial load" });

    const manifestInfo = await pwa.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      if (!link) return null;
      const response = await fetch(link.href);
      return { href: link.href, status: response.status, json: await response.json() };
    });
    check(manifestInfo?.status === 200 && manifestInfo.json.name === "Gridfinity Collection", "web app manifest is linked and valid");
    check(manifestInfo.json.display === "standalone", "manifest uses standalone display mode");
    check(manifestInfo.json.start_url === "./" && manifestInfo.json.scope === "./", "manifest start_url/scope are relative");
    check(Array.isArray(manifestInfo.json.icons) && manifestInfo.json.icons.length >= 2, "manifest declares app icons");
    for (const icon of manifestInfo.json.icons) {
      const iconUrl = new URL(icon.src, manifestInfo.href).href;
      const response = await fetch(iconUrl);
      check(response.status === 200, `manifest icon exists: ${icon.src}`);
    }

    await pwa.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 4000);
          navigator.serviceWorker.addEventListener(
            "controllerchange",
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true },
          );
        });
      }
      return registration.scope;
    });
    check(await pwa.evaluate(() => navigator.serviceWorker.controller !== null), "service worker is registered and controls the page");
    check(await pwa.evaluate(() => !!navigator.serviceWorker.controller?.scriptURL.endsWith("/gridfinity-collection/sw.js")), "service worker script resolves below subpath");
    const swBuildVersion = await pwa.evaluate(async () => {
      const response = await fetch(new URL("./sw.js", document.baseURI));
      const text = await response.text();
      return text;
    });
    check(!swBuildVersion.includes("__BUILD_VERSION__"), "service worker build version is injected at build time");

    await waitFor(
      async () =>
        pwa.evaluate(async () => {
          const keys = await caches.keys();
          const dataKey = keys.find((key) => key.includes("-data-"));
          const staticKey = keys.find((key) => key.includes("-static-"));
          if (!dataKey || !staticKey) return false;
          const dataCache = await caches.open(dataKey);
          const staticCache = await caches.open(staticKey);
          const catalogCached = await dataCache.match(new URL("./data/catalog.json", document.baseURI).href);
          const htmlCached = await staticCache.match(new URL("./index.html", document.baseURI).href);
          const scriptUrl = document.querySelector('script[type="module"]')?.src;
          const scriptCached = scriptUrl ? await staticCache.match(scriptUrl) : null;
          return Boolean(catalogCached && htmlCached && scriptCached);
        }),
      { timeout: 8000, message: "service worker caches app shell, JS and catalog JSON" },
    );
    check(true, "service worker precaches app shell, JS/CSS and catalog JSON");

    const cachedModelFiles = await pwa.evaluate(async () => {
      const keys = await caches.keys();
      let found = [];
      for (const key of keys) {
        const cache = await caches.open(key);
        const requests = await cache.keys();
        found.push(...requests.map((request) => request.url).filter((url) => /\.(stl|step|stp|3mf|obj)$/i.test(url)));
      }
      return found;
    });
    check(cachedModelFiles.length === 0, "large STL/STEP model files are not cached/preloaded automatically");

    // Load modular detail online so the assembly map image is cached
    await pwa.goto(`${baseUrl}#/model/GF-BASE-0024`, { waitUntil: "domcontentloaded" });
    await pwa.waitForSelector('[data-testid="model-detail"][data-model-id="GF-BASE-0024"]');
    await pwa.waitForFunction(() => {
      const image = document.querySelector(".assembly-map img");
      return image && image.complete && image.naturalWidth > 0;
    });
    const mapUrl = `${baseUrl}baseplates/modular/boxo-745mm-17x9/assembly-map.png`;
    await waitFor(
      async () =>
        pwa.evaluate(async (url) => {
          const keys = await caches.keys();
          for (const key of keys) {
            const match = await (await caches.open(key)).match(url);
            if (match) return true;
          }
          return false;
        }, mapUrl),
      { timeout: 6000, message: "assembly map image cached after load" },
    );
    check(true, "loaded project assembly map image is cached by the service worker");
    const detailPreviewUrl = `${baseUrl}assets/images/previews/GF-BASE-0024.png`;
    await waitFor(
      async () =>
        pwa.evaluate(async (url) => {
          const keys = await caches.keys();
          for (const key of keys) {
            const match = await (await caches.open(key)).match(url);
            if (match) return true;
          }
          return false;
        }, detailPreviewUrl),
      { timeout: 6000, message: "loaded model preview image cached after load" },
    );
    check(true, "loaded model preview image is cached by the service worker");

    // Go offline and reload
    await pwaContext.setOffline(true);
    await waitFor(async () => (await pwa.locator(".status-pill--offline").count()) > 0 || (await pwa.locator(".flag-pill--offline").count()) > 0, { message: "offline UI indicator" });
    const offlineDownloadsDisabled = await pwa.evaluate(() => {
      const disabled = document.querySelectorAll(".file-row .btn--disabled");
      const activeLinks = document.querySelectorAll("a.download-link");
      return { disabled: disabled.length, activeLinks: activeLinks.length };
    });
    check(offlineDownloadsDisabled.disabled >= 1 && offlineDownloadsDisabled.activeLinks === 0, "offline detail page marks model downloads as unavailable");

    await pwa.reload({ waitUntil: "domcontentloaded" });
    await pwa.waitForSelector('[data-testid="model-detail"][data-model-id="GF-BASE-0024"]', { timeout: 8000 });
    check((await pwa.locator(".detail-header h1").textContent())?.includes("Boxo 745 mm"), "offline reload still renders cached app and catalog data");
    check((await pwa.locator(".offline-warning").count()) === 1, "offline warning is shown on detail page after offline reload");

    // Navigate to dashboard offline and verify cached JSON + app shell
    await pwa.evaluate(() => {
      window.location.hash = "#/";
    });
    await pwa.waitForSelector(".hero h1", { timeout: 6000 });
    check((await statValue(pwa, "Total models")) === String(totalModels), "dashboard works offline with cached catalog data");
    check((await pwa.locator(".hero .search-bar").count()) === 1, "search UI available offline");
    await pwa.evaluate(() => {
      window.location.hash = "#/models?type=bin";
    });
    await waitFor(async () => (await cardCount(pwa)) === typeCount("bin"), { message: "offline model library" });
    check(true, "filtered model library works offline");

    await pwa.evaluate(() => {
      window.location.hash = "#/model/GF-BASE-0024";
    });
    await pwa.waitForSelector('[data-testid="model-detail"][data-model-id="GF-BASE-0024"]');
    await pwa.waitForFunction(() => {
      const image = document.querySelector(".assembly-map img");
      return image && image.complete && image.naturalWidth > 0;
    }, { timeout: 6000 });
    check(true, "cached assembly map image is available offline");
    await pwa.waitForFunction(() => {
      const image = document.querySelector(".preview-card img.model-preview-image");
      return Boolean(image && image.complete && image.naturalWidth > 0);
    }, { timeout: 6000 });
    check(true, "cached generated model preview image is available offline");
    if (SCREENSHOT_DIR) {
      await pwa.screenshot({ path: path.join(SCREENSHOT_DIR, "offline-detail-desktop.png"), fullPage: true });
    }

    await pwaContext.setOffline(false);
    await waitFor(async () => (await pwa.locator(".status-pill--online").count()) > 0, { message: "online status restored" });
    check(true, "online state is restored after reconnect");
    await pwaContext.close();

    // ------------------------------------------------------------
    // Final error checks
    // ------------------------------------------------------------
    check(pageErrors.length === 0, `no uncaught page errors (${pageErrors.join("; ")})`);
    check(consoleErrors.length === 0, `no unexpected console errors (${consoleErrors.join("; ")})`);

    if (SCREENSHOT_DIR) {
      fs.writeFileSync(path.join(SCREENSHOT_DIR, "e2e-results.txt"), RESULTS.join("\n") + "\n");
    }
    console.log(`\nAll ${RESULTS.length} end-to-end checks passed.`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error("\nE2E TEST FAILED:");
  console.error(error);
  process.exit(1);
});
