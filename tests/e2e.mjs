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
    }
    if (model.preview) {
      check(fs.existsSync(path.join(DIST, model.preview)), `dist contains preview ${model.preview}`);
      previewPaths.add(model.preview);
    }
  }
  check(checked === 94, `all 94 model files copied to dist (${checked})`);
  check(previewPaths.size === 94, `all 94 generated preview images copied to dist (${previewPaths.size})`);
  check(imagePaths.size === 3, `all 3 existing assembly maps copied to dist (${imagePaths.size})`);
}

async function main() {
  assert.ok(fs.existsSync(path.join(DIST, "index.html")), "Run npm run build before npm run test:e2e");
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "data", "catalog.json"), "utf8"));
  verifyDistAssets(catalog);

  const { server, baseUrl } = await startPagesServer();
  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: ["--no-sandbox"],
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
    await waitFor(async () => (await statValue(page, "Total models")) === "94", { message: "dashboard stats" });

    check((await page.locator(".hero h1").textContent())?.includes("Gridfinity Collection"), "dashboard shows catalog title");
    check((await statValue(page, "Total models")) === "94", "dashboard total models = 94 (computed from JSON)");
    check((await statValue(page, "Bins")) === "62", "dashboard bins = 62");
    check((await statValue(page, "Baseplates")) === "31", "dashboard baseplates = 31");
    check((await statValue(page, "Inserts")) === "0", "dashboard inserts = 0");
    check((await statValue(page, "Accessories")) === "1", "dashboard accessories = 1");
    check((await statValue(page, "File formats")) === "2", "dashboard file formats = 2");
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

    // Global dashboard search
    await page.getByLabel("Global model search").fill("screw organizer");
    await page.getByLabel("Global model search").press("Enter");
    await waitFor(async () => (await cardCount(page)) === 1, { message: "dashboard search result" });
    check(page.url().includes("#/models?q=") && page.url().includes("screw"), "global search navigates to library with query");
    check((await page.locator('[data-testid="model-card"]').first().getAttribute("data-model-id")) === "GF-BIN-0061", "search finds Screw Organizer by name");
    check((await page.locator(".result-count").textContent())?.includes("Showing 1 of 94"), "result count reflects search");

    // Reset filters via active filter / reset
    await page.getByRole("button", { name: /Reset all filters/i }).first().click();
    await waitForCardCount(page, 94);
    check(!page.url().includes("q="), "reset all clears search/filter parameters");

    // Filters combined
    await page.locator("#filter-type").selectOption("baseplate");
    await waitForCardCount(page, 31);
    check((await page.locator("h1").textContent())?.trim() === "Baseplates", "type filter updates library heading");
    await page.locator("#filter-width").selectOption("4");
    await page.locator("#filter-depth").selectOption("5");
    await page.locator("#filter-format").selectOption("stl");
    await waitForCardCount(page, 3);
    check((await page.locator(".result-count").textContent())?.includes("Showing 3 of 94"), "combined type+width+depth+format filters yield 3 models");
    check(page.url().includes("type=baseplate") && page.url().includes("width=4") && page.url().includes("depth=5"), "filters are represented in URL query");
    check((await page.locator(".active-chip").count()) === 4, "active filter chips are rendered");
    await page.locator("#filters-reset").click();
    await waitForCardCount(page, 94);

    await page.locator('label[for="filter-cad"]').click();
    await waitForCardCount(page, 43);
    check(true, "CAD files filter returns 43 STEP models");
    await page.locator('label[for="filter-cad"]').click();
    await waitForCardCount(page, 94);

    await page.locator('label[for="filter-preview"]').click();
    await waitForCardCount(page, 94);
    check((await page.locator(".model-card img.model-preview-image").count()) === 94, "all cards render a generated preview image");
    await page.locator(".model-card img.model-preview-image").first().waitFor({ state: "visible" });
    await waitFor(
      async () =>
        page.evaluate(() => {
          const image = document.querySelector(".model-card img.model-preview-image");
          return Boolean(image && image.complete && image.naturalWidth > 0);
        }),
      { message: "first preview image loaded" },
    );
    check(true, "preview filter keeps all 94 models and preview images load");
    await page.locator('label[for="filter-preview"]').click();
    await waitForCardCount(page, 94);

    await page.locator("#filter-origin").selectOption("unknown");
    await waitForCardCount(page, 94);
    await page.locator("#filter-origin").selectOption("custom");
    await page.waitForSelector('[data-testid="empty-state"]');
    await page.locator("#filter-origin").selectOption("");
    await waitForCardCount(page, 94);
    check(true, "origin filter distinguishes Unknown / Custom / External");

    await page.getByLabel("Search model library").fill("step");
    await waitForCardCount(page, 43);
    check(true, "library search finds 43 models by format/description");
    await page.getByLabel("Search model library").fill("");
    await waitForCardCount(page, 94);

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
    await waitForCardCount(page, 94);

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
    await waitFor(async () => (await statValue(mobile, "Total models")) === "94", { message: "mobile dashboard", timeout: 8000 });
    check(await mobile.locator(".bottom-nav").isVisible(), "mobile bottom navigation is visible");
    check(!(await mobile.locator(".sidebar").isVisible()), "desktop sidebar is hidden on mobile");
    check(await mobile.locator(".mobile-header").isVisible(), "mobile top header is visible");
    const overflowDashboard = await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(overflowDashboard, "dashboard has no horizontal overflow at 360px width");
    if (SCREENSHOT_DIR) {
      await mobile.screenshot({ path: path.join(SCREENSHOT_DIR, "dashboard-mobile.png"), fullPage: true });
    }

    await mobile.locator('.bottom-nav a[href="#/models"]').click();
    await mobile.waitForSelector(".models-page");
    await waitForCardCount(mobile, 94);
    const overflowLibrary = await mobile.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(overflowLibrary, "model library has no horizontal overflow at 360px width");
    await mobile.locator("#filters-toggle").tap();
    await mobile.waitForSelector(".filter-sheet");
    check(await mobile.locator(".filter-sheet").isVisible(), "mobile filter sheet opens");
    await mobile.locator(".filter-sheet #filter-type").selectOption("baseplate");
    await waitForCardCount(mobile, 31);
    await mobile.locator(".filter-sheet .filter-actions .btn--primary").tap();
    await waitFor(async () => !(await mobile.locator(".filter-sheet").isVisible()), { message: "filter sheet closes" });
    check((await mobile.locator(".result-count").textContent())?.includes("Showing 31 of 94"), "mobile filters update results live");
    if (SCREENSHOT_DIR) {
      await mobile.screenshot({ path: path.join(SCREENSHOT_DIR, "library-mobile.png"), fullPage: true });
    }

    // Mobile More drawer contains full navigation
    await mobile.locator(".bottom-nav button").last().tap();
    await mobile.waitForSelector(".drawer");
    const drawerText = await mobile.locator(".drawer__nav").textContent();
    for (const label of ["Dashboard", "All Models", "Bins", "Baseplates", "Inserts", "Accessories", "Favorites", "About"]) {
      check(drawerText?.includes(label), `mobile menu contains ${label}`);
    }
    await mobile.locator('.drawer__nav a[href="#/models?type=bin"]').tap();
    await mobile.waitForSelector(".models-page");
    await waitFor(async () => (await mobile.locator("h1").textContent())?.trim() === "Bins", { message: "mobile bins nav" });
    await waitForCardCount(mobile, 62);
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
    await waitFor(async () => (await statValue(pwa, "Total models")) === "94", { message: "PWA initial load" });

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
    check((await statValue(pwa, "Total models")) === "94", "dashboard works offline with cached catalog data");
    check((await pwa.locator(".hero .search-bar").count()) === 1, "search UI available offline");
    await pwa.evaluate(() => {
      window.location.hash = "#/models?type=bin";
    });
    await waitFor(async () => (await cardCount(pwa)) === 62, { message: "offline model library" });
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
