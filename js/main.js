// main.js — renderer, camera, scenery, asset pipeline, fly-to, debug hook.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { createCutaway, FLOOR_ALIAS, isOutdoor } from './cutaway.js';
import { buildFurnishing } from './furnishing.js';
import { createDevices } from './devices.js';
import { terrainY, LIDAR_RECT } from './terrain.js';
import { createMaterialsV4 } from './materials_v4.js';
import { createStudio } from './studio.js';

// ------------------------------------------------------------------ error capture
const errors = [];
const pushErr = (kind, msg) => { errors.push({ kind, msg: String(msg), t: Math.round(performance.now()) }); };
window.addEventListener('error', (e) => pushErr('error', e.message || (e.target && (e.target.src || e.target.href)) || 'resource'), true);
window.addEventListener('unhandledrejection', (e) => pushErr('rejection', e.reason && e.reason.message || e.reason));
const _ce = console.error.bind(console);
console.error = (...a) => { pushErr('console', a.map(String).join(' ')); _ce(...a); };

const $ = (s) => document.querySelector(s);
const canvas = $('#scene');
const loaderBar = $('#loaderBar'), loaderText = $('#loaderText'), loaderEl = $('#loader');
const setProgress = (p, txt) => { loaderBar.style.transform = `scaleX(${Math.min(1, p).toFixed(3)})`; if (txt) loaderText.textContent = txt; };

// ------------------------------------------------------------------ renderer
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NeutralToneMapping;   // Khronos PBR Neutral: the baked irradiance x albedo reaches the screen without a second film curve
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;     // honours shadow.radius (PCFSoft ignores it)
renderer.localClippingEnabled = true;            // section cut = per-group world clip planes (cutaway.js)
renderer.shadowMap.autoUpdate = false; // shadows are refreshed only on floor / preset / door changes
renderer.shadowMap.needsUpdate = true;
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();
const ANISO = Math.min(8, MAX_ANISO);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const fallbackEnv = scene.environment; // replaced by the Poly Haven HDRIs once loaded
const envMaps = { sky: fallbackEnv, studio: fallbackEnv };
async function loadHDRIs() {
  const rl = new RGBELoader(manager);
  const load = (url) => new Promise((res, rej) => rl.load(url, (t) => { const r = pmrem.fromEquirectangular(t).texture; t.dispose(); res(r); }, undefined, (e) => rej(new Error('hdr ' + url))));
  [envMaps.studio, envMaps.sky] = await Promise.all([load('textures/env/studio_warm_1k.hdr'), load('textures/env/sun_day_1k.hdr')]);
}
scene.fog = new THREE.Fog(0xcfd9d8, 90, 330);

const camera = new THREE.PerspectiveCamera(38, 1, 0.35, 350);
camera.position.set(12.5, 9.5, 16.5);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.075, rotateSpeed: 0.65, zoomSpeed: 0.8, panSpeed: 0.6, minDistance: 1.8, maxDistance: 70, maxPolarAngle: Math.PI * 0.49, screenSpacePanning: false });
controls.target.set(0.5, 1.8, 1.0);
// post: RenderPass -> restrained bloom (only emissive lamps / embers / hot highlights) -> OutputPass (Neutral + sRGB)
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
// renderer.info is reset manually: the scene RenderPass snapshot = REAL scene draw calls / triangles (shadow maps included),
// measured BEFORE bloom / output post-processing (which would otherwise report the last fullscreen quad: 1 call / 1 tri).
renderer.info.autoReset = false;
const sceneInfo = { calls: 0, triangles: 0, points: 0, lines: 0, frame: 0 };
const scenePass = new RenderPass(scene, camera);
{ const r0 = scenePass.render.bind(scenePass); scenePass.render = (...a) => { renderer.info.reset(); r0(...a); const i = renderer.info.render; sceneInfo.calls = i.calls; sceneInfo.triangles = i.triangles; sceneInfo.points = i.points; sceneInfo.lines = i.lines; sceneInfo.frame++; }; }
composer.addPass(scenePass);
const bloom = new UnrealBloomPass(new THREE.Vector2(1280, 800), 0.18, 0.35, 1.05);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const TARGET_MIN = new THREE.Vector3(-18, -2.5, -27), TARGET_MAX = new THREE.Vector3(16, 8, 20);

// ------------------------------------------------------------------ texture utilities
const TEX_KEYS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap', 'bumpMap', 'lightMap', 'displacementMap', 'specularIntensityMap', 'specularColorMap', 'transmissionMap', 'thicknessMap', 'clearcoatMap', 'clearcoatNormalMap', 'clearcoatRoughnessMap', 'sheenColorMap', 'sheenRoughnessMap', 'anisotropyMap', 'gradientMap'];
function sanitizeTexture(t) {
  if (!t || !t.isTexture || t.isCubeTexture || t.isRenderTargetTexture || t.isCompressedTexture || t.isDataTexture) return;
  const changed = !t.generateMipmaps || t.minFilter !== THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = ANISO;
  if (changed) t.needsUpdate = true;
}
function sanitizeMaterial(m) { if (!m) return; for (const k of TEX_KEYS) if (m[k]) sanitizeTexture(m[k]); }
function sanitizeTextures(root) {
  root.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(sanitizeMaterial); });
}
function makeCanvasTexture(cv, srgb = true) {
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  sanitizeTexture(t); t.needsUpdate = true;
  return t;
}
function textureAnisoAudit() {
  const seen = new Set(); const bad = [];
  scene.traverse((o) => {
    if (!o.material) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      for (const k of TEX_KEYS) {
        const t = m[k];
        if (t && t.isTexture && !seen.has(t.uuid)) {
          seen.add(t.uuid);
          if (!(t.anisotropy >= ANISO && t.minFilter === THREE.LinearMipmapLinearFilter && t.generateMipmaps)) bad.push({ name: t.name || m.name, key: k, aniso: t.anisotropy, minFilter: t.minFilter });
        }
      }
    });
  });
  return { total: seen.size, ok: seen.size - bad.length, required: ANISO, maxAnisotropy: MAX_ANISO, bad };
}

// ------------------------------------------------------------------ GLB pipeline
const manager = new THREE.LoadingManager();
const draco = new DRACOLoader(manager).setDecoderPath('vendor/draco/');
draco.setDecoderConfig({ type: 'wasm' });
const gltfLoader = new GLTFLoader(manager).setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
const loadGLB = (url) => new Promise((res, rej) => gltfLoader.load(url, res, undefined, (e) => { pushErr('load', `${url}: ${e.message || e}`); rej(e); }));

const _lite = new Map();
// Cheap standard material (no transmission / clearcoat / sheen / anisotropy): keeps shaders light and avoids extra render passes.
function liteMaterial(m) {
  if (!m || !m.isMeshStandardMaterial) return m;
  if (_lite.has(m)) return _lite.get(m);
  const n = new THREE.MeshStandardMaterial({
    name: m.name, color: m.color.clone(), map: m.map, normalMap: m.normalMap, normalScale: m.normalScale ? m.normalScale.clone() : undefined,
    roughness: m.roughness, metalness: m.metalness, roughnessMap: m.roughnessMap, metalnessMap: m.metalnessMap,
    aoMap: m.aoMap, emissive: m.emissive.clone(), emissiveMap: m.emissiveMap, emissiveIntensity: m.emissiveIntensity,
    side: m.side, alphaTest: m.alphaTest, transparent: m.transparent, opacity: m.opacity, envMapIntensity: 1,
  });
  if (m.transmission > 0) { n.transparent = true; n.opacity = Math.min(n.opacity, 0.45); n.depthWrite = false; n.roughness = Math.min(0.15, n.roughness); }
  if (n.transparent && n.opacity < 1) n.depthWrite = false;
  _lite.set(m, n);
  return n;
}

function toF32(attr) {
  if (attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute) return attr;
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = [attr.getX, attr.getY, attr.getZ, attr.getW][k].call(attr, i);
  return new THREE.BufferAttribute(out, attr.itemSize);
}
function normalizeForMerge(g) {
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  for (const n of ['position', 'normal', 'uv']) if (g.attributes[n]) g.setAttribute(n, toF32(g.attributes[n]));
  g.morphAttributes = {}; g.morphTargetsRelative = false;
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.index) { const n = g.attributes.position.count; const idx = new Uint32Array(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
  return g;
}
const triCount = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

// Removes screws / rivets / tiny high-poly details (< 8 cm and > 800 tris).
function pruneMicroMeshes(root) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3(), size = new THREE.Vector3();
  const kill = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    box.setFromObject(o); box.getSize(size);
    if (Math.max(size.x, size.y, size.z) < 0.08 && triCount(o.geometry) > 800) kill.push(o);
  });
  kill.forEach((o) => { o.parent.remove(o); o.geometry.dispose(); });
  return kill.length;
}

// merge every mesh that shares a material into one draw call (world-baked inside the model root)
function mergeModelByMaterial(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const byMat = new Map();
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) meshes.push(o); });
  for (const m of meshes) {
    const g = normalizeForMerge(m.geometry.clone());
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    const mat = m.material;
    if (!byMat.has(mat)) byMat.set(mat, []);
    byMat.get(mat).push(g);
  }
  const out = new THREE.Group(); out.name = root.name;
  for (const [mat, geos] of byMat) {
    const mesh = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos, false) : geos[0], mat);
    mesh.name = mat.name; out.add(mesh);
  }
  return out;
}

const V4_MODELS = new Set(['modern_arm_chair_01', 'mid_century_lounge_chair', 'potted_plant_01', 'pachira_aquatica_01', 'calathea_orbifolia_01', 'side_table_01', 'modern_coffee_table_01', 'throw_pillows_01', 'dining_chair_02', 'ceramic_vase_02']);
const modelCache = new Map();
const stats = { pruned: 0 };
async function loadModel(name, keep = null) {
  const ck = name + '|' + (keep || '');
  if (modelCache.has(ck)) return modelCache.get(ck);
  const p = (async () => {
    const gltf = await loadGLB(`${V4_MODELS.has(name) ? 'models/v4/' : 'models/optimized/'}${name}.glb`);
    const root = gltf.scene;
    if (keep) { const re = new RegExp(keep); const drop = []; root.traverse((o) => { if (o.isMesh && !re.test(o.name)) drop.push(o); }); drop.forEach((o) => o.parent.remove(o)); }   // catalogue models: keep one variant
    root.traverse((o) => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(liteMaterial) : liteMaterial(o.material); o.castShadow = false; o.receiveShadow = false; } });
    stats.pruned += pruneMicroMeshes(root);
    const merged = mergeModelByMaterial(root);
    sanitizeTextures(merged);
    return merged;
  })();
  modelCache.set(ck, p);
  return p;
}

// ------------------------------------------------------------------ sky, light rig, scenery
let studio = null;
const SKY_R = 300;
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { cTop: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cHor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, cGlow: { value: new THREE.Color(0xff9a5a) }, glow: { value: 0 } },
  vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 cTop, cMid, cHor, sunCol, sunDir, cGlow; uniform float glow; varying vec3 vD;
  void main(){ vec3 d = normalize(vD); float h = d.y;
    vec3 c = mix(cHor, cMid, smoothstep(0.0, 0.28, h)); c = mix(c, cTop, smoothstep(0.2, 0.85, h));
    c = mix(c, cHor * 0.8, smoothstep(0.0, -0.25, h));
    float s = max(dot(d, sunDir), 0.0);
    // twilight: warm afterglow band hugging the horizon toward the (set) sun + a faint anti-twilight pink belt opposite
    vec2 dh = normalize(d.xz + 1e-5), sh = normalize(sunDir.xz + 1e-5); float az = dot(dh, sh) * 0.5 + 0.5;
    float band = exp(-max(h + 0.02, 0.0) * 7.0) * smoothstep(-0.12, 0.0, h);
    c += glow * cGlow * band * (0.25 + 0.95 * pow(az, 3.0));
    c += glow * vec3(0.55, 0.34, 0.42) * 0.18 * exp(-abs(h - 0.12) * 9.0) * pow(1.0 - az, 2.0);
    c += sunCol * (pow(s, 900.0) * 2.0 + pow(s, 14.0) * 0.22);
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(SKY_R, 24, 14), skyMat);
sky.frustumCulled = false; sky.renderOrder = -10; sky.name = 'SkyDome';
scene.add(sky);

const sun = new THREE.DirectionalLight(0xfff1dc, 2.4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 190 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.5;
scene.add(sun, sun.target);
sun.target.position.set(0, 0, 0);
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x3b4a2c, 0.4);
scene.add(hemi);

// 3 point lights in total — everything else is IBL + emissive + additive glow
const roomLight = new THREE.PointLight(0xffc27a, 0, 9, 2);
const fireLight = new THREE.PointLight(0xff7a2a, 0, 7, 2);
const accentLight = new THREE.PointLight(0x9bbcff, 0, 7, 2);
const hearthLight = new THREE.PointLight(0xff7a2a, 0, 6.5, 2);   // warm light inside the Corten firebox
hearthLight.position.set(-5.12, 0.78, -3.75);
scene.add(roomLight, fireLight, accentLight, hearthLight);

// rolling Wallachian hills (no peaks) --------------------------------------------------
const hn = (x, z) => 0.5 + 0.5 * (0.55 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) + 0.3 * Math.sin(x * 0.047 - z * 0.039 + 2.0) + 0.15 * Math.sin(z * 0.083 + x * 0.061));
const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function hillH(x, z) {
  const r = Math.hypot(x, z);
  const lawn = -1.3 + 2.95 * sm(-8, -17, z);
  const rise = sm(28, 80, r) * (3.5 + 9 * hn(x, z)) + sm(90, 230, r) * (14 + 30 * hn(x + 40, z - 70));
  return lawn + rise * (r > 24 ? 1 : 0);
}
// REAL ground: exact LiDAR height inside the measured 42 x 52 m plot (same function as the GLB terrain mesh), blended into the
// rolling hills beyond it. Every tree / shrub / hedge is planted with groundY(x, z) — never at a flat Y.
function groundY(x, z) {
  const R = LIDAR_RECT;
  const ex = Math.min(R.x1, Math.max(R.x0, x)), ez = Math.min(R.z1, Math.max(R.z0, z));
  const d = Math.hypot(x - ex, z - ez);
  const edge = terrainY(ex, ez);
  return d <= 0 ? edge : edge + (hillH(x, z) - edge) * sm(0, 30, d);
}
function buildHills() {
  const A = 72, R = 20, r0 = 10, r1 = 240;
  const pos = [], col = [], idx = [], deep = [];      // deep = well inside the plot: the GLB terrain is the only ground there (basement, pit and cellar lie below it)
  const lo = new THREE.Color(0x2f5a22), hi = new THREE.Color(0x6b8a34), dk = new THREE.Color(0x1d4020), c = new THREE.Color();
  for (let j = 0; j <= R; j++) {
    const r = r0 + (r1 - r0) * Math.pow(j / R, 1.6);
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const inside = x > LIDAR_RECT.x0 && x < LIDAR_RECT.x1 && z > LIDAR_RECT.z0 && z < LIDAR_RECT.z1;
      const y = groundY(x, z) - (inside ? 0.7 : 0);   // hidden 0.7 m below the real LiDAR terrain mesh (no z-fight, no void)
      pos.push(x, y, z); deep.push(x > LIDAR_RECT.x0 + 1.5 && x < LIDAR_RECT.x1 - 1.5 && z > LIDAR_RECT.z0 + 1.5 && z < LIDAR_RECT.z1 - 1.5);
      c.copy(dk).lerp(lo, hn(x * 1.7, z * 1.7)).lerp(hi, sm(2, 28, y) * 0.8);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; if (deep[a] && deep[a + 1] && deep[b] && deep[b + 1]) continue; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
  m.name = 'WallachianHills'; m.receiveShadow = false; m.frustumCulled = false; m.position.y = -0.04;
  return m;
}
let rngS = 7; const rnd = () => { rngS = (rngS * 16807) % 2147483647; return (rngS - 1) / 2147483646; };
const foliageMats = {};
let foliageGroup = null;
function buildFoliage() {
  const group = new THREE.Group(); group.name = 'Foliage'; foliageGroup = group;
  const mats = foliageMats; Object.assign(mats, { leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }),
    canopy: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, vertexColors: true }), bark: new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 }) });
  // organic conifer: trunk + 5 tiers, each tier a cluster of 3-4 jittered, noise-displaced soft cones (smooth normals, per-cluster green variation) — no hard stacked-cone silhouette
  let cs = 11; const cr = () => { cs = (cs * 16807) % 2147483647; return (cs - 1) / 2147483646; };
  const crown = (r, h, x, y, z, shade) => {
    const g = new THREE.ConeGeometry(r, h, 11, 3, true); const p = g.attributes.position, col = new Float32Array(p.count * 3), ph = cr() * 6.28;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i), t = py / h + 0.5, ang = Math.atan2(pz, px);
      const k = 1 + 0.16 * Math.sin(ang * 3 + ph + py * 2.1) + 0.1 * Math.sin(ang * 7 + ph * 2) - 0.1 * (1 - t) * Math.cos(ang * 5 + ph);   // droopy, ragged bough edge
      p.setXYZ(i, px * k + x, py + y - 0.12 * (1 - t) * (1 - t) * Math.abs(Math.sin(ang * 2 + ph)), pz * k + z);
      const v = shade * (0.55 + 0.55 * t) * (0.94 + 0.12 * Math.sin(ang * 4 + ph));
      col[i * 3] = v * 0.92; col[i * 3 + 1] = v * (1.0 + 0.1 * t); col[i * 3 + 2] = v * 0.8;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const ng = g.toNonIndexed(); ng.computeVertexNormals();
    for (const n of Object.keys(ng.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv' && n !== 'color') ng.deleteAttribute(n);
    return ng;
  };
  const spruceParts = [(() => { const t = new THREE.CylinderGeometry(0.1, 0.14, 0.9, 5, 1, true).translate(0, 0.2, 0).toNonIndexed(); const n = t.attributes.position.count, c = new Float32Array(n * 3).fill(0.3); t.setAttribute('color', new THREE.BufferAttribute(c, 3)); return t; })()];
  for (const [r, h, y, nc] of [[1.0, 1.3, 1.2, 4], [0.8, 1.2, 1.95, 4], [0.58, 1.1, 2.65, 3], [0.36, 0.9, 3.25, 2], [0.2, 0.7, 3.8, 1]]) {
    for (let c = 0; c < nc; c++) { const a = cr() * 6.28, d = nc === 1 ? 0 : r * (0.18 + 0.2 * cr()); spruceParts.push(crown(r * (nc === 1 ? 1 : 0.72 + 0.2 * cr()), h * (0.9 + 0.2 * cr()), Math.cos(a) * d, y + (cr() - 0.5) * 0.18, Math.sin(a) * d, 0.7 + 0.5 * cr())); }
  }
  const spruce = mergeGeometries(spruceParts.map((g) => { for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv' && n !== 'color') g.deleteAttribute(n); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; }));
  const flat = (g) => normalizeForMerge(g.index ? g.toNonIndexed() : g);
  const lump = (r, x, y, z, sy = 0.8, det = 1) => flat(new THREE.IcosahedronGeometry(r, det).scale(1, sy, 1).translate(x, y, z));
  // sculpted slender cypress: trunk + 5 staggered, slightly offset flame-shaped tiers
  const cypress = mergeGeometries([
    flat(new THREE.CylinderGeometry(0.05, 0.08, 0.7, 5).translate(0, 0.35, 0)),
    ...[[0.46, 1.2, 0.0, 0.0], [0.4, 1.2, 0.9, 0.03], [0.34, 1.1, 1.8, -0.03], [0.27, 1.0, 2.6, 0.02], [0.18, 0.9, 3.3, 0]].map(([r, h, y, o]) => flat(new THREE.ConeGeometry(r, h, 7, 1, true).translate(o, y + h / 2 + 0.3, 0))),
  ]);
  // shrub: cluster of lumps
  const shrub = mergeGeometries([lump(0.42, 0, 0.28, 0, 0.7), lump(0.3, 0.35, 0.22, 0.12, 0.7), lump(0.28, -0.33, 0.22, -0.1, 0.7), lump(0.26, 0.08, 0.2, 0.36, 0.7), lump(0.24, -0.1, 0.45, -0.2, 0.8)]);
  // broadleaf tree: bark trunk + forked limbs (own bark material) and a smooth multi-tier organic canopy (high-detail noise-displaced lobes,
  // smooth normals, vertex colour gradient dark underside -> sunlit crown) — no faceted flat-shaded low-poly blocks
  const bark = mergeGeometries([
    new THREE.CylinderGeometry(0.1, 0.19, 2.1, 10).translate(0, 1.05, 0),
    new THREE.CylinderGeometry(0.04, 0.08, 1.2, 8).rotateZ(0.6).translate(-0.3, 2.3, 0),
    new THREE.CylinderGeometry(0.04, 0.08, 1.1, 8).rotateZ(-0.55).translate(0.3, 2.3, 0.05),
    new THREE.CylinderGeometry(0.03, 0.06, 0.9, 6).rotateX(0.7).translate(0, 2.5, 0.35),
  ].map((g) => normalizeForMerge(g)));
  const blob = (r, x, y, z, sy, seed) => {
    const g = new THREE.IcosahedronGeometry(r, 2).scale(1, sy, 1);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), py = p.getY(i), pz = p.getZ(i);
      const n = Math.sin(px * 3.1 + seed) * Math.cos(pz * 2.7 + seed * 1.7) * 0.5 + Math.sin(py * 4.3 + seed * 2.3) * 0.5;
      const k = 1 + 0.10 * n; p.setXYZ(i, px * k + x, py * k + y, pz * k + z);
      const t = Math.min(1, Math.max(0, (py / (r * sy) + 1) / 2)), v = 0.58 + 0.5 * t + 0.07 * n;
      col[i * 3] = v; col[i * 3 + 1] = v * (0.96 + 0.08 * t); col[i * 3 + 2] = v * 0.9;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals();
    const ng = g.toNonIndexed(); ng.computeVertexNormals();
    for (const n of Object.keys(ng.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv' && n !== 'color') ng.deleteAttribute(n);
    return ng;
  };
  const canopy = mergeGeometries([
    blob(1.0, 0, 3.0, 0, 0.78, 1), blob(0.8, -0.9, 2.7, 0.2, 0.78, 2), blob(0.75, 0.85, 2.8, -0.2, 0.78, 3), blob(0.7, 0.1, 2.6, 0.85, 0.74, 4),
    blob(0.66, -0.1, 2.7, -0.8, 0.74, 5), blob(0.72, -0.3, 3.65, 0.2, 0.8, 6), blob(0.56, 0.5, 3.55, -0.3, 0.8, 7), blob(0.5, 0.7, 3.2, 0.7, 0.8, 8), blob(0.45, -0.7, 3.3, -0.6, 0.8, 9),
  ]);
  const barkTrunkOnly = bark;
  const place = (geo, n, gen, name, opt = {}) => {
    const im = new THREE.InstancedMesh(geo, opt.mat || mats.leaf, n); im.name = name; im.frustumCulled = false;
    const trunk = opt.trunk ? new THREE.InstancedMesh(opt.trunk, opt.trunkMat, n) : null; if (trunk) { trunk.name = name + 'Bark'; trunk.frustumCulled = false; }
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const o = gen(i);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
      m4.compose(p.set(o.x, o.y, o.z), q, s.set(o.s, o.sy || o.s, o.s)); im.setMatrixAt(i, m4); if (trunk) trunk.setMatrixAt(i, m4);
      im.setColorAt(i, col.setHSL(o.h, o.sat || 0.5, o.l));
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    group.add(im); if (trunk) { trunk.instanceMatrix.needsUpdate = true; group.add(trunk); }
  };
  const ring = (rMin, rMax) => { for (;;) { const a = rnd() * 6.283, r = rMin + rnd() * (rMax - rMin), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!(x > -21 && x < 23 && z > -29 && z < 26)) return [x, z]; } };
  place(spruce, 64, () => { const [x, z] = ring(40, 120); const s = 1.4 + rnd() * 2.2; return { x, y: groundY(x, z) - 0.12, z, s, h: 0.33 + rnd() * 0.05, sat: 0.55, l: 0.09 + rnd() * 0.06 }; }, 'Spruces', { mat: mats.canopy });
  // (cone cypresses replaced by columnar instances of the sculpted Blender spruce: instanceSpruces)
  if (false) place(cypress, 26, (i) => { const side = i % 2 ? 1 : -1; const x = side * (19.5 + rnd() * 4), z = -10 + rnd() * 30; return { x, y: groundY(x, z) - 0.1, z, s: 0.9 + rnd() * 0.5, sy: 0.9 + rnd() * 0.6, h: 0.35, sat: 0.55, l: 0.1 + rnd() * 0.05 }; }, 'Cypresses');
  // (no thuja rows along the driveway: ref_03 / ref_15 show open lawn + the sculpted Blender beds there)
  place(shrub, 18, (i) => { const f = i % 3; let x, z; if (f === 0) { x = 13.5 + rnd() * 4; z = -8 + rnd() * 16; } else { x = (f === 1 ? -14 : 7) + rnd() * 7; z = -26.4 - rnd() * 3; } return { x, y: groundY(x, z) - 0.1, z, s: 0.8 + rnd() * 0.9, h: 0.24 + rnd() * 0.08, sat: 0.5, l: 0.13 + rnd() * 0.08 }; }, 'Shrubs');
  place(canopy, 16, (i) => { const f = i % 3; let x, z; if (f === 0) { x = -17 + rnd() * 2.5; z = 11 + rnd() * 6; } else if (f === 1) { x = 13.5 + rnd() * 4; z = -10 + rnd() * 16; } else { x = -15 + rnd() * 30; z = -28.5 - rnd() * 6; } /* orchard above the slope, trees behind the woodpile */ return { x, y: groundY(x, z) - 0.08, z, s: 0.9 + rnd() * 0.7, h: 0.24 + rnd() * 0.09, sat: 0.45, l: 0.34 + rnd() * 0.1 }; }, 'BroadleafTrees', { mat: mats.canopy, trunk: barkTrunkOnly, trunkMat: mats.bark });
  return group;
}
// sculpted Blender spruce (cards + core + trunk from family_home.glb) instanced into the 22..40 m band around the plot (critic P5:
// no stacked-cone trees in the near background); the far 40..120 m ring keeps the light-weight clustered cones under the haze.
function instanceSpruces(root) {
  const parts = ['Terrain_Spruce_NW_Boughs', 'Terrain_Spruce_NW_Core', 'Terrain_Spruce_NW_Trunk_Bark_Conifer'].map((n) => root.getObjectByName(n)).filter((o) => o && o.isMesh);
  if (!parts.length || !foliageGroup) return 0;
  root.updateMatrixWorld(true);
  const trunk = parts.find((m) => /Trunk/.test(m.name)) || parts[0];
  const bb = new THREE.Box3().setFromObject(trunk), c = bb.getCenter(new THREE.Vector3());
  const off = new THREE.Matrix4().makeTranslation(-c.x, -(bb.min.y + 0.1), -c.z);
  let sd = 91; const r = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
  const mats4 = [], Q = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
  while (mats4.length < 14) {   // broad blue spruces in the 22..40 m band
    const a = r() * 6.283, rad = 22 + r() * 18, x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (x > -20 && x < 22 && z > -28.5 && z < 26) continue;
    const sc = 0.95 + r() * 0.75;
    mats4.push(new THREE.Matrix4().compose(new THREE.Vector3(x, groundY(x, z) - 0.06, z), Q(r() * 6.283), new THREE.Vector3(sc, sc * (0.9 + r() * 0.3), sc)));
  }
  for (let i = 0; i < 14; i++) {  // slim columnar conifers along the East / West plot edges (where the cone cypresses stood)
    const side = i % 2 ? 1 : -1, x = side > 0 ? 21.5 + r() * 4 : -19.5 - r() * 4, z = side > 0 ? -22 + r() * 30 : -10 + r() * 30, sc = 0.8 + r() * 0.35;
    mats4.push(new THREE.Matrix4().compose(new THREE.Vector3(x, groundY(x, z) - 0.06, z), Q(r() * 6.283), new THREE.Vector3(sc * 0.5, sc * (1.05 + r() * 0.35), sc * 0.5)));
  }
  const N = mats4.length;
  for (const m of parts) {
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld).applyMatrix4(off);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    const im = new THREE.InstancedMesh(g, m.material, N); im.name = 'SpruceBand_' + m.name.replace(/^Terrain_Spruce_NW_/, ''); im.frustumCulled = false;
    mats4.forEach((M, i) => im.setMatrixAt(i, M)); im.instanceMatrix.needsUpdate = true; foliageGroup.add(im);
  }
  return N;
}
// leafy clump albedo + normal on the procedural JS shrubs / thuja / cypress / broadleaf canopies (no faceted flat-shaded blobs)
function upgradeFoliageMaterials(mv4) {
  const P = mv4.proc && mv4.proc(); if (!P) return;
  const al = P.clump.albedo.clone(), nm = P.clump.normal.clone(); al.repeat.set(1.6, 1.6); nm.repeat.set(1.6, 1.6); al.needsUpdate = nm.needsUpdate = true;
  Object.assign(foliageMats.leaf, { flatShading: false, map: al, normalMap: nm }); foliageMats.leaf.normalScale.set(1.3, 1.3); foliageMats.leaf.needsUpdate = true;
  Object.assign(foliageMats.canopy, { normalMap: nm }); foliageMats.canopy.normalScale.set(1.1, 1.1); foliageMats.canopy.needsUpdate = true;
}
// seamless yard: sub-ground plane (no sky/void ever shows through), embankments over the lawn steps, stone curbs
function buildYardExtras() {
  const g = new THREE.Group(); g.name = 'YardExtras';
    const sub = new THREE.Mesh(new THREE.PlaneGeometry(800, 800).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f5a22, roughness: 1 }));
  sub.position.y = -3.4;      // below the lowest measured ground (street, -2.5) and the boiler pit sub.name = 'SubGround'; g.add(sub);
  // driveway retaining wall + edge curb are real GLB geometry (Driveway_RetainWall_* / Driveway_Curb_*) draped on the LiDAR slope
  return g;
}
scene.add(buildHills(), buildYardExtras(), buildFoliage());

// ------------------------------------------------------------------ environment animation (sky / sun / exposure)
// key / tint = exposure and grade of the baked Cycles light (uKey: day 1.0, sunset 0.8, evening 0.55, movie 0.2); sun / hemi / env only light
// what is not baked: garden, plinth, table shadow, reflections
const envKeys = ['sunAz', 'sunEl', 'sunInt', 'hemiInt', 'envInt', 'fogNear', 'key', 'dusk', 'glow'];
const envCols = ['sunCol', 'top', 'mid', 'hor', 'hemiSky', 'hemiGnd', 'glowCol', 'tint'];
const envState = { sunAz: 0.9, sunEl: 0.9, sunInt: 2.4, hemiInt: 0.4, envInt: 0.55, fogNear: 70, key: 1, dusk: 0, glow: 0, tint: new THREE.Color(1, 1, 1),
  sunCol: new THREE.Color(0xfff1dc), top: new THREE.Color(0x4f86c6), mid: new THREE.Color(0x9ec4e6), hor: new THREE.Color(0xdfe8e4), hemiSky: new THREE.Color(0xcfe3ff), hemiGnd: new THREE.Color(0x3b4a2c), glowCol: new THREE.Color(0xff9a5a) };
const envTarget = { ...envState };
for (const k of envCols) envTarget[k] = envState[k].clone();
let twilightEnv = null;   // PMREM of the blue-hour sky dome: window glass + chrome reflect a real twilight gradient at dusk
function buildTwilightEnv() {
  const sc = new THREE.Scene(); const m = skyMat.clone();
  m.uniforms.cTop.value.set(0x0e1730); m.uniforms.cMid.value.set(0x2b3a66); m.uniforms.cHor.value.set(0x8a6a78); m.uniforms.cGlow.value.set(0xff8a4a);
  m.uniforms.glow.value = 1.4; m.uniforms.sunDir.value.set(-0.8, -0.05, -0.6).normalize(); m.uniforms.sunCol.value.set(0x000000);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), m); sc.add(dome);
  const ground = new THREE.Mesh(new THREE.CircleGeometry(49, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x141a14 })); ground.position.y = -1; sc.add(ground);
  twilightEnv = pmrem.fromScene(sc, 0, 0.1, 100).texture; m.dispose(); dome.geometry.dispose();
}
let envMoving = false, envShadowT = 0, shadowDirty = true;
function setEnvironment(e, immediate = false) {
  for (const k of envKeys) if (e[k] !== undefined) envTarget[k] = e[k];
  for (const k of envCols) if (e[k] !== undefined) envTarget[k].set(e[k]);
  envMoving = true; markShadows();
  if (immediate) stepEnv(10);
}
function applyEnv() {
  const s = envState, cp = Math.cos(s.sunEl);
  sun.position.set(Math.sin(s.sunAz) * cp, Math.sin(s.sunEl), Math.cos(s.sunAz) * cp).multiplyScalar(90);
  const inStudio = !!(studio && studio.active);
  sun.color.copy(s.sunCol); sun.intensity = s.sunInt * (inStudio ? 0.75 : 1);
  // crisp plinth shadow: the 2048 px shadow map covers only +/-10 m around the maquette (2 cm texels before filtering); outdoors the whole plot (+/-30 m)
  const half = inStudio ? 10 : 30;
  if (sun.shadow.camera.right !== half) {
    Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half }); sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.radius = inStudio ? 6 : 2.5; sun.target.position.set(0, 0, 0); markShadows();
  }
  hemi.color.copy(s.hemiSky); hemi.groundColor.copy(s.hemiGnd); hemi.intensity = s.hemiInt;
  scene.environmentIntensity = s.envInt;
  skyMat.uniforms.cTop.value.copy(s.top); skyMat.uniforms.cMid.value.copy(s.mid); skyMat.uniforms.cHor.value.copy(s.hor);
  skyMat.uniforms.sunDir.value.copy(sun.position).normalize(); skyMat.uniforms.sunCol.value.copy(s.sunCol).multiplyScalar(s.sunEl > 0 ? 1 : 0.2);
  skyMat.uniforms.cGlow.value.copy(s.glowCol); skyMat.uniforms.glow.value = s.glow;
  if (ctx.materialsV4) ctx.materialsV4.setLight({ dusk: s.dusk, key: s.key * (inStudio ? 1 : 0.45 + 0.55 * s.dusk), tint: s.tint });   // the sunny garden is exposed down like a camera would: sunlit plaster must not clip
  if (studio) scene.environment = studio.active ? envMaps.studio : (s.dusk > 0.5 && twilightEnv ? twilightEnv : envMaps.sky);
  scene.fog.color.copy(s.hor); scene.fog.near = studio && studio.active ? 1e5 : s.fogNear; scene.fog.far = studio && studio.active ? 2e5 : 330;
  sun.visible = s.sunInt > 0.02;
}
function stepEnv(dt) {
  if (!envMoving) return;
  const k = 1 - Math.exp(-dt * 1.15);   // ~3 s glide: the sun visibly travels between presets
  let d = 0;
  for (const key of envKeys) { d = Math.max(d, Math.abs(envTarget[key] - envState[key])); envState[key] += (envTarget[key] - envState[key]) * k; }
  for (const key of envCols) { d = Math.max(d, Math.abs(envTarget[key].r - envState[key].r) + Math.abs(envTarget[key].g - envState[key].g) + Math.abs(envTarget[key].b - envState[key].b)); envState[key].lerp(envTarget[key], k); }
  applyEnv();
  envShadowT += dt; if (envShadowT > 0.25) { envShadowT = 0; markShadows(); }
  if (d < 0.002) { envMoving = false; for (const key of envKeys) envState[key] = envTarget[key]; applyEnv(); markShadows(); }
}
// (initial applyEnv() runs after ctx is created, below)

// ------------------------------------------------------------------ shadow bookkeeping
function markShadows() { shadowDirty = true; }

// ------------------------------------------------------------------ rooms & fly-to
const ROOMS = {
  areal: { floor: 'ext', pos: [24.5, 21.5, 23.5], tgt: [-1.5, 0.0, -7.0] },                             // whole estate: house, garden, cellar, kulna
  exterior: { floor: 'ext', pos: [12.5, 8.5, 19.5], tgt: [1.0, 1.6, 2.5] },
  zahrada: { floor: 'ext', pos: [12.2, 9.0, -1.0], tgt: [-1.5, 0.2, -15.5] },
  sklepkulna: { floor: 'ext', pos: [-4.0, 10.5, 1.0], tgt: [-5.8, 1.4, -19.5] },                        // over the roof edge into the garden: kulna left, cellar right
  sklep: { floor: 'sklep', pos: [7.6, 5.9, -11.6], tgt: [3.45, 2.45, -23.2], light: [3.4, 2.2, -22.1] },
  balcony: { floor: 'ext', pos: [3.2, 4.8, 13.8], tgt: [2.6, 2.2, 6.4], light: [1.8, 3.2, 6.9] },
  living: { floor: '1NP', pos: [2.6, 6.4, 3.4], tgt: [-3.2, 0.6, -3.4], light: [-2.4, 2.3, -3.4] },
  kitchen: { floor: '1NP', pos: [1.2, 6.0, 9.4], tgt: [-4.4, 0.8, 4.2], light: [-4.3, 2.2, 3.4] },
  mezzanine: { floor: '2NP', pos: [-3.4, 6.6, 0.6], tgt: [1.2, 2.0, -3.1], light: [1.2, 3.3, -3.1] },
  master: { floor: '2NP', pos: [8.6, 6.9, 0.4], tgt: [3.5, 2.0, -3.3], light: [3.8, 3.3, -3.45] },      // from the North-East: wardrobe wall + bed
  bath: { floor: '2NP', pos: [1.2, 6.6, -4.4], tgt: [4.7, 2.1, 0.1], light: [4.7, 3.3, 0.0] },          // from the West: window, vanity, slate tub
  green: { floor: '2NP', pos: [6.4, 8.4, 0.2], tgt: [1.3, 2.1, 3.8], light: [1.55, 3.3, 3.7] },         // from the East: lime niche wall
  study: { floor: '2NP', pos: [-0.8, 8.0, -0.6], tgt: [4.2, 1.9, 3.8], light: [4.1, 3.3, 3.7] },
  kutloch: { floor: '2NP', pos: [-6.4, 7.9, 0.6], tgt: [-0.80, 3.05, 3.75], light: [-0.8, 3.7, 3.7] },         // over the cut west wall into the under-roof room
  garage: { floor: 'garage', pos: [11.6, 7.6, 9.4], tgt: [3.7, -0.7, 4.2], light: [4.4, 0.9, 4.4] },
  kotelna: { floor: 'garage', pos: [-4.6, 6.6, 9.6], tgt: [1.9, -0.9, 4.3], light: [1.9, 0.9, 4.5] },
  pradelna: { floor: 'garage', pos: [8.0, 6.4, -9.4], tgt: [2.8, -0.6, -2.9], light: [2.7, 0.9, -3.2] },
  patio: { floor: 'ext', pos: [-14.2, 3.0, 1.2], tgt: [-6.4, 1.0, -1.6], light: [-7.0, 2.2, 0.0] },
};
const FLOOR_DEFAULT = { ext: 'areal', sklep: 'sklep', both: 'living', '2NP': 'master', '1NP': 'living', garage: 'garage' };
// ---- Studio Diorama framing (critic P4): museum-maquette SE three-quarter view, long lens (25 deg), the whole floor fills ~82 %
// of the viewport. Boxes = maquette board + walls (glTF metres). The fit is solved numerically against the live aspect ratio.
// Elevation 33 deg (dir.y 0.61) for the single floors; 'both' looks down at 48 deg, so the raised East half never covers the great room behind it.
const DIORAMA = {
  both: { box: [-6.29, -1.82, -6.32, 6.86, 3.10, 8.23], dir: [0.56, 0.92, -0.62] },
  '1NP': { box: [-6.29, -1.82, -6.32, 6.86, 2.42, 8.23], dir: [0.70, 0.61, -0.62] },
  '2NP': { box: [-2.51, 1.155, -6.30, 6.60, 3.77, 6.60], dir: [0.70, 0.61, -0.62] },
  garage: { box: [-0.69, -1.82, -6.32, 6.86, 1.42, 8.23], dir: [0.70, 0.61, -0.62] },
};
const DIORAMA_FOV = 25, DIORAMA_FILL = 0.82;
function dioramaView(floor, aspect = camera.aspect) {
  const D = DIORAMA[floor]; if (!D) return null;
  const [x0, y0, z0, x1, y1, z1] = D.box, dir = new THREE.Vector3(...D.dir).normalize();
  const cam = new THREE.PerspectiveCamera(DIORAMA_FOV, aspect, 0.1, 500), tgt = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const corners = []; for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) corners.push(new THREE.Vector3(x, y, z));
  let dist = 40; const p = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  for (let it = 0; it < 8; it++) {
    cam.position.copy(tgt).addScaledVector(dir, dist); cam.lookAt(tgt); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (const q of corners) { p.copy(q).project(cam); a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y); }
    const th = Math.tan(THREE.MathUtils.degToRad(DIORAMA_FOV / 2)) * dist;
    right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
    tgt.addScaledVector(right, ((a + b) / 2) * th * aspect).addScaledVector(up, ((c + d) / 2) * th);
    dist *= Math.max((b - a) / 2, (d - c) / 2) / DIORAMA_FILL;
  }
  cam.updateMatrixWorld(true); up.setFromMatrixColumn(cam.matrixWorld, 1);
  tgt.addScaledVector(up, -0.08 * halfTan(DIORAMA_FOV) * dist);   // sit slightly high: the dock covers the bottom edge of the window
  const pos = tgt.clone().addScaledVector(dir, dist);
  return { pos: pos.toArray(), target: tgt.toArray(), fov: DIORAMA_FOV };
}
function flyDiorama(floor, instant = false) {
  const v = dioramaView(floor); if (!v) return false;
  flyTo(v.pos, v.target, { fov: v.fov, instant }); return true;
}
// Fly-to: target, view direction, FOV and subject size are eased separately. Distance is derived from size / tan(fov / 2), so a lens change
// never reads as a zoom jump.
let fly = null;
const FLY_S = 1.4;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const halfTan = (fov) => Math.tan(THREE.MathUtils.degToRad(fov / 2));
function setFov(f) { if (Math.abs(camera.fov - f) > 1e-4) { camera.fov = f; camera.updateProjectionMatrix(); } }
function flyTo(pos, tgt, { fov = camera.fov, dur = FLY_S, instant = false } = {}) {
  if (instant) { fly = null; setFov(fov); camera.position.set(...pos); controls.target.set(...tgt); controls.update(); return; }
  const t0 = controls.target.clone(), t1 = new THREE.Vector3(...tgt), o0 = camera.position.clone().sub(t0), o1 = new THREE.Vector3(...pos).sub(t1);
  const a = new THREE.Spherical().setFromVector3(o0), b = new THREE.Spherical().setFromVector3(o1);
  let dTheta = b.theta - a.theta; dTheta = Math.atan2(Math.sin(dTheta), Math.cos(dTheta));   // shortest way round
  fly = { t: 0, dur, t0, t1, a, b, dTheta, f0: camera.fov, f1: fov, s0: a.radius * halfTan(camera.fov), s1: b.radius * halfTan(fov), sph: new THREE.Spherical() };
}
function stepFly(dt) {
  fly.t = Math.min(1, fly.t + dt / fly.dur);
  const e = ease(fly.t), { a, b, sph } = fly, fov = fly.f0 + (fly.f1 - fly.f0) * e;
  setFov(fov); controls.target.lerpVectors(fly.t0, fly.t1, e);
  sph.set((fly.s0 * Math.pow(fly.s1 / fly.s0, e)) / halfTan(fov), a.phi + (b.phi - a.phi) * e, a.theta + fly.dTheta * e);
  camera.position.setFromSpherical(sph).add(controls.target);
  if (fly.t >= 1) fly = null;
}
// any user input takes the camera back immediately
controls.addEventListener('start', () => { fly = null; });

const app = { currentRoom: 'areal' };
const ctx = {
  THREE, scene, camera, renderer, controls, canvas, ROOMS, groundY, sun, roomLight, fireLight, accentLight, hearthLight, MAX_ANISO, ANISO, stats,
  util: { loadModel, makeCanvasTexture, sanitizeTextures, sanitizeTexture, pruneMicroMeshes, mergeModelByMaterial, liteMaterial, normalizeForMerge, mergeGeometries },
  markShadows, setEnvironment, flyTo, app, $, pushErr,
};

applyEnv();

const floorButton = (f) => (f === 'sklep' ? 'ext' : f);      // the opened cellar is part of the estate view
function setFloor(f, { fly: doFly = true, room, instant = false } = {}) {
  if (!ctx.cutaway) return;
  f = FLOOR_ALIAS[f] || f;
  ctx.cutaway.setFloor(f, instant);
  document.querySelectorAll('#floorSwitch button').forEach((b) => b.classList.toggle('is-active', b.dataset.floor === floorButton(f)));
  const key = room || FLOOR_DEFAULT[f];            // a floor button always shows the overview of that floor
  // floor buttons fly to the museum-diorama overview of that floor; room buttons still fly into the rooms
  if (doFly && !room && DIORAMA[f]) { app.currentRoom = FLOOR_DEFAULT[f]; document.querySelectorAll('#roomBar button').forEach((b) => b.classList.remove('is-active')); flyDiorama(f, instant); ctx.onRoomChange && ctx.onRoomChange(app.currentRoom); }
  else if (doFly) jumpToRoom(key, true, instant);
  ctx.onFloorChange && ctx.onFloorChange(f);
}
function jumpToRoom(name, fromFloor = false, instant = false) {
  const r = ROOMS[name]; if (!r) return false;
  app.currentRoom = name;
  if (!fromFloor && ctx.cutaway.floor !== r.floor) { ctx.cutaway.setFloor(r.floor, instant); document.querySelectorAll('#floorSwitch button').forEach((b) => b.classList.toggle('is-active', b.dataset.floor === floorButton(r.floor))); ctx.onFloorChange && ctx.onFloorChange(r.floor); }
  document.querySelectorAll('#roomBar button').forEach((b) => b.classList.toggle('is-active', b.dataset.room === name));
  flyTo(r.pos, r.tgt, { fov: 38, instant });
  ctx.onRoomChange && ctx.onRoomChange(name);
  const btn = document.querySelector(`#roomBar [data-room="${name}"]`), bar = $('#roomBar');
  if (btn && !btn.hidden) bar.scrollTo({ left: btn.offsetLeft - bar.clientWidth / 2 + btn.clientWidth / 2, behavior: 'smooth' });
  return true;
}
ctx.setFloor = setFloor; ctx.jumpToRoom = jumpToRoom; ctx.flyDiorama = flyDiorama; ctx.dioramaView = dioramaView;

// ------------------------------------------------------------------ resize / loop
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h);
  if (studio) studio.resize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio());
}
window.addEventListener('resize', resize);
resize();

const DT_CAP = Number(new URLSearchParams(location.search).get('dtcap')) || 0.05;
// Interior LOD: from OUTSIDE the house in the Exterior view the 2NP furniture / decor is only glimpsed through small upper
// windows -> moved to camera layer 3 and skipped (~70 draw calls). Walls, floors, partitions and caps stay on layer 0.
const LOD_LAYER = 3; camera.layers.enable(LOD_LAYER);
let lodList = null, lodOut = null;
function interiorLod() {
  const cw = ctx.cutaway; if (!cw || !cw.groups) return;
  const p = camera.position;
  const out = isOutdoor(cw.floor) && (p.x < -6.4 || p.x > 6.0 || p.z < -6.0 || p.z > 8.0 || p.y > 9.0);
  if (out === lodOut) return; lodOut = out;
  if (!lodList && out) {   // built lazily the first time we go outside (after furnishing.js has populated F2)
    lodList = [];
    cw.groups.f2.traverse((o) => { if ((o.isMesh || o.isSprite || o.isPoints) && !o.userData.structural && !/^(F2part|W2_)/.test(o.name) && !(/^F2fixed:/.test(o.name) && !/@furn/.test(o.name))) lodList.push(o); });
    for (const o of lodList) o.layers.set(LOD_LAYER);
  }
  if (out) camera.layers.disable(LOD_LAYER); else camera.layers.enable(LOD_LAYER);
}
let last = performance.now(), simTime = 0, running = false;
const _tmp = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, DT_CAP); last = now; simTime += dt;
  if (fly) stepFly(dt);
  controls.update();
  controls.target.clamp(TARGET_MIN, TARGET_MAX);
  stepEnv(dt);
  if (ctx.cutaway) ctx.cutaway.update(dt, camera, controls.target);
  interiorLod();
  sky.position.copy(camera.position);
  if (ctx.fx) ctx.fx.update(dt, simTime);
  if (ctx.devices) ctx.devices.update(dt, simTime);
  if (ctx.cutaway && ctx.cutaway.door.moving) markShadows();
  if (shadowDirty && running) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
  if (studio) studio.update(dt);
  if (ctx.emberMats) { const k = 0.8 + 0.2 * Math.sin(simTime * 5.3) + 0.08 * Math.sin(simTime * 13.1); for (const m of ctx.emberMats) m.emissiveIntensity = ctx.fx && ctx.fx.hearth && ctx.fx.hearth.on ? 2.4 * k : 0.35; }   // 6 x 0.4
  composer.render(dt);
}

// ------------------------------------------------------------------ debug hook
const debugApi = {
  get scene() { return scene; }, get camera() { return camera; },
  get render() { return { calls: sceneInfo.calls, triangles: sceneInfo.triangles }; },
  get drawCalls() { return sceneInfo.calls; },
  get triangles() { return sceneInfo.triangles; },
  get activePointLights() { let n = 0; scene.traverse((o) => { if (o.isPointLight && o.visible) n++; }); return n; },
  get shadowCasters() { let n = 0; scene.traverse((o) => { if (o.isMesh && o.castShadow && o.visible) n++; }); return n; },
  get shadowAutoUpdate() { return renderer.shadowMap.autoUpdate; },
  get floor() { return ctx.cutaway && ctx.cutaway.floor; },
  get pixelRatio() { return renderer.getPixelRatio(); },
  get stats() { return { pruned: stats.pruned, info: { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures } }; },
  textureAnisoAudit,
  setFloor: (f, instant = false) => setFloor(f, { instant }),
  dioramaView: (f, aspect) => dioramaView(FLOOR_ALIAS[f] || f, aspect),
  frameDiorama: (f) => { setFloor(f, { fly: false, instant: true }); flyDiorama(FLOOR_ALIAS[f] || f, true); markShadows(); return dioramaView(FLOOR_ALIAS[f] || f); },
  // exact camera placement for photo-match / plan verification (does not fly, does not change the floor)
  setView({ pos, target, fov = 38 }) {
    fly = null; setFov(fov);
    camera.position.set(...pos); controls.target.set(...target); controls.update(); controls.target.clamp(TARGET_MIN, TARGET_MAX);
    markShadows();
  },
  setCutawayEnabled: (on) => { ctx.cutaway.setCutawayEnabled(on); markShadows(); },
  setInteriorFullView: (on) => { ctx.cutaway.setInteriorFullView(on); markShadows(); },
  jumpToRoom: (r, instant = false) => jumpToRoom(r, false, instant),
  setStudioTheme: (t) => studio && studio.setTheme(t),
  setPreset: (p, instant = false) => ctx.devices && ctx.devices.setPreset(p, instant),
  getStats() {
    let lights = 0, casters = 0;
    scene.traverse((o) => { if (o.isPointLight && o.visible && o.intensity > 0) lights++; if (o.isMesh && o.castShadow) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) { v = false; break; } if (v) casters++; } });
    const a = textureAnisoAudit();
    return { calls: sceneInfo.calls, triangles: sceneInfo.triangles, points: sceneInfo.points, framesMeasured: sceneInfo.frame, activePointLights: lights, shadowCasters: casters, textureAnisoAudit: { total: a.total, lowAniso: a.bad.length } };
  },
  toggleGarage: (o) => ctx.devices && ctx.devices.toggleGarage(o),
  getErrors: () => errors.slice(),
  get ready() { return running; },
  ctx,
};
window.__APP_DEBUG__ = debugApi;
window.__APP__ = debugApi; // alias used by the LiDAR-match verification (setInteriorFullView / setCutawayEnabled / setView)

// ------------------------------------------------------------------ Studio backdrop switch (drawer)
function studioUI() {
  const apply = (t) => {
    studio.setTheme(t);
    document.querySelectorAll('#studioSwitch button').forEach((b) => b.classList.toggle('is-active', b.dataset.studio === t));
  };
  document.querySelectorAll('#studioSwitch button').forEach((b) => b.addEventListener('click', () => apply(b.dataset.studio)));
  apply('warm');
}

// ------------------------------------------------------------------ boot
async function boot() {
  try {
    setProgress(0.05, 'Načítání domu…');
    const mv4 = createMaterialsV4({ renderer, anisotropy: ANISO, manager });
    const [shell] = await Promise.all([loadGLB('family_home.glb'), mv4.load(), loadHDRIs()]);
    ctx.materialsV4 = mv4;
    buildTwilightEnv();
    mv4.upgradeScene(shell.scene);
    instanceSpruces(shell.scene); upgradeFoliageMaterials(mv4);
    setProgress(0.3, 'Skládání pater…');
    sanitizeTextures(shell.scene);
    ctx.cutaway = createCutaway(ctx, shell.scene);
    studio = createStudio({ scene, renderer, camera, sky, hideInStudio: scene.children.filter((o) => ['WallachianHills', 'YardExtras', 'Foliage'].includes(o.name)), skyEnv: envMaps.sky, studioEnv: envMaps.studio, cutaway: ctx.cutaway });
    ctx.studio = studio; studio.resize(window.innerWidth * renderer.getPixelRatio(), window.innerHeight * renderer.getPixelRatio());
    scene.environment = envMaps.sky;
    ctx.cutaway.on((ev, fl) => { if (ev === 'start' || ev === 'end' || ev === 'door' || ev === 'doorStart' || ev === 'settled') markShadows(); if (ev === 'end' && typeof fl === 'string') { studio.setMode(fl); applyEnv(); } });
    studioUI();
    sanitizeTextures(scene);
    setProgress(0.4, 'Zařizování pokojů…');
    ctx.fx = await buildFurnishing(ctx, (p) => setProgress(0.4 + 0.5 * p));
    ctx.emberMats = []; scene.traverse((o) => { if (o.isMesh && o.material && o.material.name === 'Fireplace_Ember_Glow' && !ctx.emberMats.includes(o.material)) ctx.emberMats.push(o.material); });
    for (const g of ['f1', 'f2', 'garage', 'kut', 'spine', 'stairGlass', 'upper1', 'upper2']) mv4.probeTree(ctx.cutaway.groups[g]);   // JS props share the baked rooms' light level
    ctx.devices = createDevices(ctx);
    sanitizeTextures(scene);
    setProgress(0.95, 'Poslední úpravy…');
    ctx.devices.setPreset('day', true);
    ctx.devices.bindUI();
    setFloor('both', { instant: true });          // landing view: the whole split-level house as one maquette
    renderer.compile(scene, camera);
    running = true; markShadows();
    setProgress(1, 'Vítejte v chytrém domě.');
    requestAnimationFrame(() => loaderEl.classList.add('is-done'));
    setTimeout(() => { loaderEl.hidden = true; }, 900);
  } catch (e) {
    console.error(e);
    loaderText.textContent = 'Chyba načítání: ' + (e && e.message || e);
  }
}
requestAnimationFrame(frame);
boot();
