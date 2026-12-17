#!/usr/bin/env node
/**
 * Generate isometric PNG preview images from the real STL/STEP model files.
 *
 * - STL files are parsed directly (binary STL).
 * - STEP files are tessellated with OpenCascade via occt-import-js.
 * - Meshes are rendered in headless Chromium with Three.js (orthographic
 *   isometric view, transparent background, soft ground shadow).
 * - Images are written to assets/images/previews/<MODEL_ID>.png and the
 *   preview field in public/data/catalog.json is updated.
 *
 * Usage:
 *   node scripts/generate_previews.mjs
 *   node scripts/generate_previews.mjs --only=GF-BIN-0001,GF-BASE-0024 --out=/tmp/previews --no-update
 */
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import occtimport from "occt-import-js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG_PATH = path.join(ROOT, "public", "data", "catalog.json");
const DEFAULT_OUT = path.join(ROOT, "assets", "images", "previews");
const THREE_DIR = path.join(ROOT, "node_modules", "three", "build");

const args = process.argv.slice(2);
function argValue(name) {
  const prefix = `--${name}=`;
  const match = args.find((arg) => arg.startsWith(prefix));
  return match ? match.slice(prefix.length) : null;
}
const only = argValue("only")?.split(",").map((s) => s.trim()).filter(Boolean) ?? null;
const outDir = argValue("out") ? path.resolve(argValue("out")) : DEFAULT_OUT;
const updateCatalog = !args.includes("--no-update");
const WIDTH = Number(argValue("width") ?? 640);
const HEIGHT = Number(argValue("height") ?? 400);

const TYPE_COLORS = {
  bin: "#25a99b",
  baseplate: "#5b8def",
  insert: "#9b7bed",
  accessory: "#df6d86",
};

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

function parseBinaryStl(filePath) {
  const buffer = fs.readFileSync(filePath);
  if (buffer.length < 84) throw new Error(`STL too small: ${filePath}`);
  const triangleCount = buffer.readUInt32LE(80);
  if (84 + triangleCount * 50 !== buffer.length) {
    throw new Error(`Not a binary STL or unexpected size: ${filePath}`);
  }
  const positions = new Float32Array(triangleCount * 9);
  let out = 0;
  for (let i = 0; i < triangleCount; i += 1) {
    const offset = 84 + i * 50;
    const base = offset + 12; // skip stored face normal; recomputed from geometry
    positions[out++] = buffer.readFloatLE(base);
    positions[out++] = buffer.readFloatLE(base + 4);
    positions[out++] = buffer.readFloatLE(base + 8);
    positions[out++] = buffer.readFloatLE(base + 12);
    positions[out++] = buffer.readFloatLE(base + 16);
    positions[out++] = buffer.readFloatLE(base + 20);
    positions[out++] = buffer.readFloatLE(base + 24);
    positions[out++] = buffer.readFloatLE(base + 28);
    positions[out++] = buffer.readFloatLE(base + 32);
  }
  return { positions, indices: null, triangles: triangleCount };
}

async function parseStepWithOcct(occt, filePath) {
  const fileBuffer = fs.readFileSync(filePath);
  const result = occt.ReadStepFile(fileBuffer, {
    linearUnit: "millimeter",
    linearDeflectionType: "bounding_box_ratio",
    linearDeflection: 0.001,
    angularDeflection: 0.35,
  });
  if (!result || !result.success || !Array.isArray(result.meshes) || result.meshes.length === 0) {
    throw new Error(`STEP import failed: ${filePath}`);
  }
  let vertexCount = 0;
  let triangleCount = 0;
  for (const mesh of result.meshes) {
    const posArray = mesh.attributes?.position?.array;
    const indexArray = mesh.index?.array;
    if (!posArray || posArray.length === 0) continue;
    vertexCount += Math.floor(posArray.length / 3);
    triangleCount += indexArray ? Math.floor(indexArray.length / 3) : Math.floor(posArray.length / 9);
  }
  const positions = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(triangleCount * 3);
  let pOffset = 0;
  let iOffset = 0;
  let vOffset = 0;
  for (const mesh of result.meshes) {
    const posArray = mesh.attributes?.position?.array;
    const indexArray = mesh.index?.array;
    if (!posArray || posArray.length === 0) continue;
    positions.set(posArray, pOffset);
    const meshVertexCount = Math.floor(posArray.length / 3);
    if (indexArray) {
      for (let i = 0; i < indexArray.length; i += 1) {
        indices[iOffset++] = indexArray[i] + vOffset;
      }
    } else {
      for (let i = 0; i < meshVertexCount; i += 1) {
        indices[iOffset++] = vOffset + i;
      }
    }
    pOffset += posArray.length;
    vOffset += meshVertexCount;
  }
  return { positions, indices, triangles: triangleCount };
}

const RENDERER_HTML = `<!doctype html>
<html>
<head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}</style></head>
<body>
<canvas id="canvas"></canvas>
<script type="module">
import * as THREE from "./three.module.js";

const canvas = document.getElementById("canvas");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(1);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

window.renderFromServer = async function renderFromServer({ id, color, width, height }) {
  const posResponse = await fetch("/mesh/" + encodeURIComponent(id) + "/positions.bin", { cache: "no-store" });
  if (!posResponse.ok) throw new Error("positions fetch failed: " + posResponse.status);
  const positions = new Float32Array(await posResponse.arrayBuffer());
  const indexResponse = await fetch("/mesh/" + encodeURIComponent(id) + "/indices.bin", { cache: "no-store" });
  let indices = null;
  if (indexResponse.ok) {
    const indexBuffer = await indexResponse.arrayBuffer();
    if (indexBuffer.byteLength > 0) indices = new Uint32Array(indexBuffer);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  if (indices) geometry.setIndex(new THREE.BufferAttribute(indices, 1));

  // Source files use Z up; Three.js is Y up.
  geometry.rotateX(-Math.PI / 2);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  const center = geometry.boundingBox.getCenter(new THREE.Vector3());
  geometry.translate(-center.x, -center.y, -center.z);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  const box = geometry.boundingBox;
  const size = box.getSize(new THREE.Vector3());
  const radius = Math.max(geometry.boundingSphere.radius, 1e-3);

  renderer.setSize(width, height, false);

  const scene = new THREE.Scene();
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness: 0.46,
    metalness: 0.08,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  scene.add(mesh);

  const groundGeometry = new THREE.PlaneGeometry(radius * 10, radius * 10);
  const groundMaterial = new THREE.ShadowMaterial({ color: 0x0f172a, opacity: 0.22 });
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = box.min.y - radius * 0.003;
  ground.receiveShadow = true;
  scene.add(ground);

  const hemi = new THREE.HemisphereLight(0xffffff, 0x64748b, 1.25);
  scene.add(hemi);

  const key = new THREE.DirectionalLight(0xffffff, 2.55);
  key.position.set(-radius * 2.1, radius * 3.6, radius * 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -radius * 1.9;
  key.shadow.camera.right = radius * 1.9;
  key.shadow.camera.top = radius * 1.9;
  key.shadow.camera.bottom = -radius * 1.9;
  key.shadow.camera.near = radius * 0.05;
  key.shadow.camera.far = radius * 12;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = radius * 0.008;
  scene.add(key);
  scene.add(key.target);

  const fill = new THREE.DirectionalLight(0xdbeafe, 0.85);
  fill.position.set(radius * 2.8, radius * 1.4, radius * -2.2);
  scene.add(fill);

  const rim = new THREE.DirectionalLight(0xffffff, 0.55);
  rim.position.set(radius * 1.6, radius * 1.1, radius * 2.8);
  scene.add(rim);

  // True isometric direction (1, 1, 1), orthographic projection.
  const direction = new THREE.Vector3(1, 1, 1).normalize();
  const distance = radius * 5;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, distance * 8);
  camera.position.copy(direction.clone().multiplyScalar(distance));
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld(true);

  const corners = [
    new THREE.Vector3(box.min.x, box.min.y, box.min.z),
    new THREE.Vector3(box.min.x, box.min.y, box.max.z),
    new THREE.Vector3(box.min.x, box.max.y, box.min.z),
    new THREE.Vector3(box.min.x, box.max.y, box.max.z),
    new THREE.Vector3(box.max.x, box.min.y, box.min.z),
    new THREE.Vector3(box.max.x, box.min.y, box.max.z),
    new THREE.Vector3(box.max.x, box.max.y, box.min.z),
    new THREE.Vector3(box.max.x, box.max.y, box.max.z),
  ];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const projected = new THREE.Vector3();
  for (const corner of corners) {
    projected.copy(corner).applyMatrix4(camera.matrixWorldInverse);
    minX = Math.min(minX, projected.x);
    maxX = Math.max(maxX, projected.x);
    minY = Math.min(minY, projected.y);
    maxY = Math.max(maxY, projected.y);
  }
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  let halfW = (maxX - minX) / 2;
  let halfH = (maxY - minY) / 2;
  const aspect = width / height;
  if (halfW / halfH < aspect) halfW = halfH * aspect;
  else halfH = halfW / aspect;
  const padding = 1.16;
  halfW *= padding;
  halfH *= padding;

  camera.left = centerX - halfW;
  camera.right = centerX + halfW;
  camera.top = centerY + halfH;
  camera.bottom = centerY - halfH;
  camera.near = 0.01;
  camera.far = distance * 8;
  camera.updateProjectionMatrix();

  renderer.render(scene, camera);
  const dataUrl = renderer.domElement.toDataURL("image/png");

  geometry.dispose();
  material.dispose();
  groundGeometry.dispose();
  groundMaterial.dispose();
  renderer.dispose();

  return dataUrl;
};
window.__previewReady = true;
</script>
</body>
</html>`;

function startRenderServer() {
  const meshes = new Map();
  let readyResolve;
  const ready = new Promise((resolve) => {
    readyResolve = resolve;
  });
  const server = http.createServer((req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://127.0.0.1");
      if (url.pathname === "/") {
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/html; charset=utf-8");
        res.end(RENDERER_HTML);
        return;
      }
      if (url.pathname === "/three.module.js" || url.pathname === "/three.core.js") {
        const filePath = path.join(THREE_DIR, url.pathname.slice(1));
        res.statusCode = 200;
        res.setHeader("Content-Type", "text/javascript; charset=utf-8");
        res.end(fs.readFileSync(filePath));
        return;
      }
      const meshMatch = url.pathname.match(/^\/mesh\/([^/]+)\/(positions|indices)\.bin$/);
      if (meshMatch) {
        const id = decodeURIComponent(meshMatch[1]);
        const part = meshMatch[2];
        const mesh = meshes.get(id);
        if (!mesh) {
          res.statusCode = 404;
          res.end("mesh not found");
          return;
        }
        const data = part === "positions" ? mesh.positions : mesh.indices;
        res.statusCode = 200;
        res.setHeader("Content-Type", "application/octet-stream");
        res.setHeader("Cache-Control", "no-store");
        if (!data || data.byteLength === 0) {
          res.end();
          return;
        }
        res.setHeader("Content-Length", String(data.byteLength));
        res.end(Buffer.from(data.buffer, data.byteOffset, data.byteLength));
        return;
      }
      res.statusCode = 404;
      res.end("not found");
    } catch (error) {
      res.statusCode = 500;
      res.end(String(error));
    }
  });
  server.listen(0, "127.0.0.1", () => {
    const address = server.address();
    readyResolve({ server, baseUrl: `http://127.0.0.1:${address.port}/` });
  });
  return { ready, meshes };
}

async function main() {
  const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
  const models = catalog.models.filter((model) => !only || only.includes(model.id));
  if (models.length === 0) {
    console.error("No matching models found.");
    process.exit(1);
  }
  fs.mkdirSync(outDir, { recursive: true });

  console.log(`Initializing OpenCascade and headless Chromium for ${models.length} model(s)…`);
  const occt = await occtimport();
  const { ready, meshes } = startRenderServer();
  const { server, baseUrl } = await ready;

  const browser = await chromium.launch({
    executablePath: findChromiumExecutable(),
    headless: true,
    args: [
      "--no-sandbox",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });

  try {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
    page.on("pageerror", (error) => console.error("renderer pageerror:", error.message));
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__previewReady === true, { timeout: 15000 });

    let rendered = 0;
    const failures = [];
    const updatedPreviews = new Map();

    for (const model of models) {
      const started = Date.now();
      const [format, relativePath] = Object.entries(model.files)[0] ?? [];
      try {
        if (!format || !relativePath) throw new Error("No file path in catalog entry");
        const absolutePath = path.join(ROOT, relativePath);
        let mesh;
        if (format === "stl") {
          mesh = parseBinaryStl(absolutePath);
        } else if (format === "step" || format === "stp") {
          mesh = await parseStepWithOcct(occt, absolutePath);
        } else {
          throw new Error(`Unsupported preview source format: ${format}`);
        }
        meshes.set(model.id, mesh);
        const color = TYPE_COLORS[model.type] ?? "#64748b";
        const dataUrl = await page.evaluate(
          (payload) => window.renderFromServer(payload),
          { id: model.id, color, width: WIDTH, height: HEIGHT },
        );
        meshes.delete(model.id);
        const base64 = String(dataUrl).replace(/^data:image\/png;base64,/, "");
        const png = Buffer.from(base64, "base64");
        if (png.length < 1000) throw new Error(`Rendered PNG too small (${png.length} bytes)`);
        const target = path.join(outDir, `${model.id}.png`);
        fs.writeFileSync(target, png);
        const relativeOut = path.relative(ROOT, target).split(path.sep).join("/");
        if (relativeOut.startsWith("assets/")) updatedPreviews.set(model.id, relativeOut);
        rendered += 1;
        console.log(
          `✓ ${model.id} ${model.name} (${format.toUpperCase()}, ${mesh.triangles} tris, ${(png.length / 1024).toFixed(0)} KB, ${Date.now() - started} ms)`,
        );
      } catch (error) {
        meshes.delete(model.id);
        failures.push({ id: model.id, message: error instanceof Error ? error.message : String(error) });
        console.error(`✗ ${model.id} ${model.name}: ${error instanceof Error ? error.message : error}`);
      }
    }

    if (updateCatalog && rendered > 0) {
      for (const model of catalog.models) {
        if (updatedPreviews.has(model.id)) {
          model.preview = updatedPreviews.get(model.id);
        } else {
          const expectedPath = `assets/images/previews/${model.id}.png`;
          if (fs.existsSync(path.join(ROOT, expectedPath))) model.preview = expectedPath;
        }
      }
      fs.writeFileSync(CATALOG_PATH, JSON.stringify(catalog, null, 2) + "\n");
      console.log(`Updated preview paths in ${path.relative(ROOT, CATALOG_PATH)} for ${updatedPreviews.size} model(s).`);
    }

    console.log(`Rendered ${rendered}/${models.length} preview(s) into ${path.relative(ROOT, outDir) || outDir}.`);
    if (failures.length > 0) {
      console.error(`${failures.length} preview(s) failed.`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
