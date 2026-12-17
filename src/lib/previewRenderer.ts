import { base64ToBytes, parseStlGeometry } from "./modelImport";
import type { ModelType } from "./types";

export interface PreviewMesh {
  positions: Float32Array;
  indices: Uint32Array | null;
}

const TYPE_COLORS: Record<ModelType, string> = {
  bin: "#25a99b",
  baseplate: "#5b8def",
  insert: "#9b7bed",
  accessory: "#df6d86",
};

interface OcctMesh {
  attributes?: { position?: { array?: ArrayLike<number> } };
  index?: { array?: ArrayLike<number> };
}

interface OcctResult {
  success?: boolean;
  meshes?: OcctMesh[];
}

interface OcctModule {
  ReadStepFile(content: Uint8Array, params: Record<string, unknown> | null): OcctResult;
}

interface OcctFactory {
  (options?: { locateFile?: (file: string) => string }): Promise<OcctModule>;
}

declare global {
  interface Window {
    occtimportjs?: OcctFactory;
  }
}

let occtPromise: Promise<OcctModule> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[data-occt="true"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.dataset.occt = "true";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Failed to load OpenCascade STEP engine."));
    document.head.appendChild(script);
  });
}

async function loadOcct(): Promise<OcctModule> {
  if (!occtPromise) {
    occtPromise = (async () => {
      const scriptUrl = new URL("vendor/occt/occt-import-js.js", document.baseURI).href;
      await loadScript(scriptUrl);
      const factory = window.occtimportjs;
      if (!factory) throw new Error("OpenCascade STEP engine is unavailable.");
      return factory({
        locateFile: (file: string) => new URL(`vendor/occt/${file}`, document.baseURI).href,
      });
    })();
  }
  return occtPromise;
}

export async function loadStepPreviewMesh(buffer: ArrayBuffer): Promise<PreviewMesh> {
  const occt = await loadOcct();
  const result = occt.ReadStepFile(new Uint8Array(buffer), {
    linearUnit: "millimeter",
    linearDeflectionType: "bounding_box_ratio",
    linearDeflection: 0.001,
    angularDeflection: 0.35,
  });
  if (!result || !result.success || !Array.isArray(result.meshes) || result.meshes.length === 0) {
    throw new Error("STEP preview tessellation failed.");
  }
  let vertexCount = 0;
  let triangleCount = 0;
  for (const mesh of result.meshes) {
    const pos = mesh.attributes?.position?.array;
    const idx = mesh.index?.array;
    if (!pos || pos.length === 0) continue;
    vertexCount += Math.floor(pos.length / 3);
    triangleCount += idx ? Math.floor(idx.length / 3) : Math.floor(pos.length / 9);
  }
  if (vertexCount === 0 || triangleCount === 0) {
    throw new Error("STEP preview contains no mesh triangles.");
  }
  const positions = new Float32Array(vertexCount * 3);
  const indices = new Uint32Array(triangleCount * 3);
  let pOffset = 0;
  let iOffset = 0;
  let vOffset = 0;
  for (const mesh of result.meshes) {
    const pos = mesh.attributes?.position?.array;
    const idx = mesh.index?.array;
    if (!pos || pos.length === 0) continue;
    positions.set(pos, pOffset);
    const meshVertices = Math.floor(pos.length / 3);
    if (idx) {
      for (let i = 0; i < idx.length; i += 1) indices[iOffset++] = Number(idx[i]) + vOffset;
    } else {
      for (let i = 0; i < meshVertices; i += 1) indices[iOffset++] = vOffset + i;
    }
    pOffset += pos.length;
    vOffset += meshVertices;
  }
  return { positions, indices };
}

export async function buildPreviewMesh(format: string, buffer: ArrayBuffer): Promise<PreviewMesh> {
  if (format === "stl") {
    const parsed = parseStlGeometry(buffer);
    return { positions: parsed.positions, indices: null };
  }
  if (format === "step") {
    return loadStepPreviewMesh(buffer);
  }
  throw new Error(`Preview rendering is not supported for .${format} files.`);
}

export async function renderIsometricPreview(
  mesh: PreviewMesh,
  type: ModelType,
  width = 640,
  height = 400,
): Promise<Uint8Array> {
  const THREE = await import("three");
  const canvas = document.createElement("canvas");
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
    powerPreference: "high-performance",
  });
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(width, height, false);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions, 3));
    if (mesh.indices) geometry.setIndex(new THREE.BufferAttribute(mesh.indices, 1));
    geometry.rotateX(-Math.PI / 2);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    const center = geometry.boundingBox!.getCenter(new THREE.Vector3());
    geometry.translate(-center.x, -center.y, -center.z);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const box = geometry.boundingBox!;
    const radius = Math.max(geometry.boundingSphere?.radius ?? 1, 1e-3);

    const scene = new THREE.Scene();
    const material = new THREE.MeshStandardMaterial({
      color: new THREE.Color(TYPE_COLORS[type] ?? "#64748b"),
      roughness: 0.46,
      metalness: 0.08,
    });
    const modelMesh = new THREE.Mesh(geometry, material);
    modelMesh.castShadow = true;
    scene.add(modelMesh);

    const groundGeometry = new THREE.PlaneGeometry(radius * 10, radius * 10);
    const groundMaterial = new THREE.ShadowMaterial({ color: 0x0f172a, opacity: 0.22 });
    const ground = new THREE.Mesh(groundGeometry, groundMaterial);
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = box.min.y - radius * 0.003;
    ground.receiveShadow = true;
    scene.add(ground);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x64748b, 1.25));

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
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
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
    const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");
    geometry.dispose();
    material.dispose();
    groundGeometry.dispose();
    groundMaterial.dispose();
    return base64ToBytes(base64);
  } finally {
    renderer.dispose();
  }
}

export async function renderPreviewForFile(
  format: string,
  buffer: ArrayBuffer,
  type: ModelType,
): Promise<Uint8Array> {
  const mesh = await buildPreviewMesh(format, buffer);
  return renderIsometricPreview(mesh, type);
}
