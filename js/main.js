// main.js — renderer, camera, scenery, asset pipeline, fly-to, debug hook.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshoptDecoder } from '../vendor/meshopt_decoder.module.js';
import { createCutaway, FLOOR_ALIAS } from './cutaway.js';
import { buildFurnishing } from './furnishing.js';
import { createDevices } from './devices.js';
import { terrainY, LIDAR_RECT } from './terrain.js';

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
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // shadows are refreshed only on floor / preset / door changes
renderer.shadowMap.needsUpdate = true;
const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();
const ANISO = Math.min(8, MAX_ANISO);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
scene.fog = new THREE.Fog(0xcfd9d8, 90, 330);

const camera = new THREE.PerspectiveCamera(38, 1, 0.35, 350);
camera.position.set(12.5, 9.5, 16.5);
const controls = new OrbitControls(camera, canvas);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.075, rotateSpeed: 0.65, zoomSpeed: 0.8, panSpeed: 0.6, minDistance: 1.8, maxDistance: 70, maxPolarAngle: Math.PI * 0.49, screenSpacePanning: false });
controls.target.set(0.5, 1.8, 1.0);
const TARGET_MIN = new THREE.Vector3(-16, -2.5, -20), TARGET_MAX = new THREE.Vector3(16, 8, 18);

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

const modelCache = new Map();
const stats = { pruned: 0 };
async function loadModel(name) {
  if (modelCache.has(name)) return modelCache.get(name);
  const p = (async () => {
    const gltf = await loadGLB(`models/optimized/${name}.glb`);
    const root = gltf.scene;
    root.traverse((o) => { if (o.isMesh) { o.material = Array.isArray(o.material) ? o.material.map(liteMaterial) : liteMaterial(o.material); o.castShadow = false; o.receiveShadow = false; } });
    stats.pruned += pruneMicroMeshes(root);
    const merged = mergeModelByMaterial(root);
    sanitizeTextures(merged);
    return merged;
  })();
  modelCache.set(name, p);
  return p;
}

// ------------------------------------------------------------------ sky, light rig, scenery
const SKY_R = 300;
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { cTop: { value: new THREE.Color() }, cMid: { value: new THREE.Color() }, cHor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() } },
  vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform vec3 cTop, cMid, cHor, sunCol, sunDir; varying vec3 vD;
  void main(){ vec3 d = normalize(vD); float h = d.y;
    vec3 c = mix(cHor, cMid, smoothstep(0.0, 0.28, h)); c = mix(c, cTop, smoothstep(0.2, 0.85, h));
    c = mix(c, cHor * 0.8, smoothstep(0.0, -0.25, h));
    float s = max(dot(d, sunDir), 0.0);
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
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 190 });
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.5;
scene.add(sun, sun.target);
sun.target.position.set(0, 0, 0);
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x3b4a2c, 0.4);
scene.add(hemi);

// 3 point lights in total — everything else is IBL + emissive + additive glow
const roomLight = new THREE.PointLight(0xffc27a, 0, 9, 2);
const fireLight = new THREE.PointLight(0xff7a2a, 0, 7, 2);
const accentLight = new THREE.PointLight(0x9bbcff, 0, 7, 2);
scene.add(roomLight, fireLight, accentLight);

// rolling Wallachian hills (no peaks) --------------------------------------------------
const hn = (x, z) => 0.5 + 0.5 * (0.55 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) + 0.3 * Math.sin(x * 0.047 - z * 0.039 + 2.0) + 0.15 * Math.sin(z * 0.083 + x * 0.061));
const sm = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function hillH(x, z) {
  const r = Math.hypot(x, z);
  const lawn = -1.3 + 2.95 * sm(-8, -17, z);
  const rise = sm(28, 80, r) * (3.5 + 9 * hn(x, z)) + sm(90, 230, r) * (14 + 30 * hn(x + 40, z - 70));
  return lawn + rise * (r > 24 ? 1 : 0);
}
// REAL ground: exact LiDAR height inside the measured 43 x 49 m grid (same function as the GLB terrain mesh), blended into the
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
  const pos = [], col = [], idx = [];
  const lo = new THREE.Color(0x2f5a22), hi = new THREE.Color(0x6b8a34), dk = new THREE.Color(0x1d4020), c = new THREE.Color();
  for (let j = 0; j <= R; j++) {
    const r = r0 + (r1 - r0) * Math.pow(j / R, 1.6);
    for (let i = 0; i <= A; i++) {
      const a = (i / A) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const inside = x > LIDAR_RECT.x0 && x < LIDAR_RECT.x1 && z > LIDAR_RECT.z0 && z < LIDAR_RECT.z1;
      const y = groundY(x, z) - (inside ? 0.7 : 0);   // hidden 0.7 m below the real LiDAR terrain mesh (no z-fight, no void)
      pos.push(x, y, z);
      c.copy(dk).lerp(lo, hn(x * 1.7, z * 1.7)).lerp(hi, sm(2, 28, y) * 0.8);
      col.push(c.r, c.g, c.b);
    }
  }
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide }));
  m.name = 'WallachianHills'; m.receiveShadow = false; m.frustumCulled = false; m.position.y = -0.04;
  return m;
}
let rngS = 7; const rnd = () => { rngS = (rngS * 16807) % 2147483647; return (rngS - 1) / 2147483646; };
function buildFoliage() {
  const group = new THREE.Group(); group.name = 'Foliage';
  const mats = { leaf: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, flatShading: true }) };
  // layered conifer: trunk + 4 tiers of 8-sided cones (~60 tris)
  const spruce = mergeGeometries([
    new THREE.CylinderGeometry(0.1, 0.14, 0.9, 5, 1, true).translate(0, 0.2, 0),
    new THREE.ConeGeometry(1.0, 1.3, 8, 1, true).translate(0, 1.2, 0),
    new THREE.ConeGeometry(0.8, 1.2, 8, 1, true).translate(0, 1.95, 0),
    new THREE.ConeGeometry(0.58, 1.1, 8, 1, true).translate(0, 2.65, 0),
    new THREE.ConeGeometry(0.34, 0.9, 8, 1, true).translate(0, 3.25, 0),
  ].map((g) => normalizeForMerge(g.index ? g.toNonIndexed() : g)));
  const cypress = new THREE.ConeGeometry(0.42, 4.2, 6, 1, true).translate(0, 2.1, 0);
  const thuja = new THREE.IcosahedronGeometry(0.5, 0).scale(0.62, 1.7, 0.62).translate(0, 0.85, 0);
  const shrub = new THREE.IcosahedronGeometry(0.5, 1).scale(1, 0.72, 1).translate(0, 0.3, 0);
  const place = (geo, n, gen, name) => {
    const im = new THREE.InstancedMesh(geo, mats.leaf, n); im.name = name; im.frustumCulled = false;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const o = gen(i);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28);
      m4.compose(p.set(o.x, o.y, o.z), q, s.set(o.s, o.sy || o.s, o.s)); im.setMatrixAt(i, m4);
      im.setColorAt(i, col.setHSL(o.h, o.sat || 0.5, o.l));
    }
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
    group.add(im);
  };
  const ring = (rMin, rMax) => { for (;;) { const a = rnd() * 6.283, r = rMin + rnd() * (rMax - rMin), x = Math.cos(a) * r, z = Math.sin(a) * r; if (!(x > -19 && x < 19 && z > -19 && z < 26)) return [x, z]; } };
  place(spruce, 150, () => { const [x, z] = ring(22, 120); const s = 1.4 + rnd() * 2.2; return { x, y: groundY(x, z) - 0.12, z, s, h: 0.33 + rnd() * 0.05, sat: 0.55, l: 0.09 + rnd() * 0.06 }; }, 'Spruces');
  place(cypress, 26, (i) => { const side = i % 2 ? 1 : -1; const x = side * (19.5 + rnd() * 4), z = -10 + rnd() * 30; return { x, y: groundY(x, z) - 0.1, z, s: 0.9 + rnd() * 0.5, sy: 0.9 + rnd() * 0.6, h: 0.35, sat: 0.55, l: 0.1 + rnd() * 0.05 }; }, 'Cypresses');
  // thuja hedges flanking the paver driveway (X -3.2..6.6, Z 5.95..15.5)
  place(thuja, 24, (i) => { const side = i % 2 ? 1 : 0; const k = Math.floor(i / 2); const hx = side ? 7.0 : -3.65, hz = 8.0 + k * 0.58;
    return { x: hx, y: groundY(hx, hz) - 0.05, z: hz, s: 0.85 + rnd() * 0.25, sy: 0.85 + rnd() * 0.4, h: 0.34, sat: 0.6, l: 0.12 + rnd() * 0.05 }; }, 'ThujaHedge');
  place(shrub, 46, (i) => { const f = i % 3; let x, z; if (f === 0) { x = -12 + rnd() * 4; z = 7 + rnd() * 9; } else if (f === 1) { x = 9 + rnd() * 5; z = 0 + rnd() * 14; } else { x = -13 + rnd() * 26; z = -18 - rnd() * 3; } return { x, y: groundY(x, z) - 0.1, z, s: 0.8 + rnd() * 0.9, h: 0.24 + rnd() * 0.08, sat: 0.5, l: 0.13 + rnd() * 0.08 }; }, 'Shrubs');
  return group;
}
// seamless yard: sub-ground plane (no sky/void ever shows through), embankments over the lawn steps, stone curbs
function buildYardExtras() {
  const g = new THREE.Group(); g.name = 'YardExtras';
    const sub = new THREE.Mesh(new THREE.PlaneGeometry(800, 800).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x2f5a22, roughness: 1 }));
  sub.position.y = -1.32; sub.name = 'SubGround'; g.add(sub);
  // driveway retaining wall + edge curb are real GLB geometry (Driveway_RetainWall_* / Driveway_Curb_*) draped on the LiDAR slope
  return g;
}
scene.add(buildHills(), buildYardExtras(), buildFoliage());

// ------------------------------------------------------------------ environment animation (sky / sun / exposure)
const envKeys = ['sunAz', 'sunEl', 'sunInt', 'hemiInt', 'envInt', 'exposure', 'fogNear'];
const envState = { sunAz: 0.9, sunEl: 0.9, sunInt: 2.4, hemiInt: 0.4, envInt: 0.55, exposure: 1, fogNear: 70,
  sunCol: new THREE.Color(0xfff1dc), top: new THREE.Color(0x4f86c6), mid: new THREE.Color(0x9ec4e6), hor: new THREE.Color(0xdfe8e4), hemiSky: new THREE.Color(0xcfe3ff), hemiGnd: new THREE.Color(0x3b4a2c) };
const envTarget = { ...envState };
for (const k of ['sunCol', 'top', 'mid', 'hor', 'hemiSky', 'hemiGnd']) envTarget[k] = envState[k].clone();
let envMoving = false;
function setEnvironment(e, immediate = false) {
  for (const k of envKeys) if (e[k] !== undefined) envTarget[k] = e[k];
  for (const k of ['sunCol', 'top', 'mid', 'hor', 'hemiSky', 'hemiGnd']) if (e[k] !== undefined) envTarget[k].set(e[k]);
  envMoving = true; markShadows();
  if (immediate) stepEnv(10);
}
function applyEnv() {
  const s = envState, cp = Math.cos(s.sunEl);
  sun.position.set(Math.sin(s.sunAz) * cp, Math.sin(s.sunEl), Math.cos(s.sunAz) * cp).multiplyScalar(90);
  sun.color.copy(s.sunCol); sun.intensity = s.sunInt;
  hemi.color.copy(s.hemiSky); hemi.groundColor.copy(s.hemiGnd); hemi.intensity = s.hemiInt;
  scene.environmentIntensity = s.envInt; renderer.toneMappingExposure = s.exposure;
  skyMat.uniforms.cTop.value.copy(s.top); skyMat.uniforms.cMid.value.copy(s.mid); skyMat.uniforms.cHor.value.copy(s.hor);
  skyMat.uniforms.sunDir.value.copy(sun.position).normalize(); skyMat.uniforms.sunCol.value.copy(s.sunCol).multiplyScalar(s.sunEl > 0 ? 1 : 0.2);
  scene.fog.color.copy(s.hor); scene.fog.near = s.fogNear;
  sun.visible = s.sunInt > 0.02;
}
function stepEnv(dt) {
  if (!envMoving) return;
  const k = 1 - Math.exp(-dt * 2.4);
  let d = 0;
  for (const key of envKeys) { d = Math.max(d, Math.abs(envTarget[key] - envState[key])); envState[key] += (envTarget[key] - envState[key]) * k; }
  for (const key of ['sunCol', 'top', 'mid', 'hor', 'hemiSky', 'hemiGnd']) { d = Math.max(d, Math.abs(envTarget[key].r - envState[key].r) + Math.abs(envTarget[key].g - envState[key].g) + Math.abs(envTarget[key].b - envState[key].b)); envState[key].lerp(envTarget[key], k); }
  applyEnv();
  if (d < 0.002) { envMoving = false; for (const key of envKeys) envState[key] = envTarget[key]; applyEnv(); markShadows(); }
}
applyEnv();

// ------------------------------------------------------------------ shadow bookkeeping
let shadowDirty = true;
function markShadows() { shadowDirty = true; }

// ------------------------------------------------------------------ rooms & fly-to
const ROOMS = {
  exterior: { floor: 'ext', pos: [12.5, 9.5, 16.5], tgt: [0.5, 1.8, 1.0] },
  balcony: { floor: 'ext', pos: [3.2, 4.8, 13.8], tgt: [2.6, 2.2, 6.4], light: [1.8, 3.2, 6.9] },
  living: { floor: '1NP', pos: [2.6, 6.4, 3.4], tgt: [-3.2, 0.6, -3.4], light: [-2.4, 2.3, -3.4] },
  kitchen: { floor: '1NP', pos: [1.2, 6.0, 9.4], tgt: [-4.4, 0.8, 4.2], light: [-4.3, 2.2, 3.4] },
  mezzanine: { floor: '2NP', pos: [-3.4, 6.6, 0.6], tgt: [1.2, 2.0, -3.1], light: [1.2, 3.3, -3.1] },
  master: { floor: '2NP', pos: [0.6, 7.4, 3.4], tgt: [4.1, 1.9, -3.5], light: [4.1, 3.3, -3.6] },
  bath: { floor: '2NP', pos: [0.8, 7.0, 5.2], tgt: [4.7, 1.9, -0.1], light: [4.7, 3.3, -0.1] },
  green: { floor: '2NP', pos: [-1.2, 7.0, -3.4], tgt: [1.4, 1.9, 3.7], light: [1.4, 3.3, 3.7] },
  study: { floor: '2NP', pos: [1.8, 7.4, -1.8], tgt: [4.2, 1.9, 3.7], light: [4.2, 3.3, 3.7] },
  garage: { floor: 'garage', pos: [9.0, 4.8, 8.8], tgt: [2.85, -0.4, 1.8], light: [2.85, 0.8, 1.8] },
  patio: { floor: 'ext', pos: [-14.5, 4.4, -5.5], tgt: [-6.8, 0.8, 0.2], light: [-7.0, 2.2, 0.0] },
};
const FLOOR_DEFAULT = { ext: 'exterior', '2NP': 'master', '1NP': 'living', garage: 'garage' };
let fly = null;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function flyTo(pos, tgt, dur = 1.25, instant = false) {
  if (instant) { fly = null; camera.position.set(...pos); controls.target.set(...tgt); controls.update(); return; }
  fly = { t: 0, dur, p0: camera.position.clone(), t0: controls.target.clone(), p1: new THREE.Vector3(...pos), t1: new THREE.Vector3(...tgt) };
}
controls.addEventListener('start', () => { fly = null; });

const app = { currentRoom: 'exterior' };
const ctx = {
  THREE, scene, camera, renderer, controls, canvas, ROOMS, groundY, sun, roomLight, fireLight, accentLight, MAX_ANISO, ANISO, stats,
  util: { loadModel, makeCanvasTexture, sanitizeTextures, sanitizeTexture, pruneMicroMeshes, mergeModelByMaterial, liteMaterial, normalizeForMerge, mergeGeometries },
  markShadows, setEnvironment, flyTo, app, $, pushErr,
};

function setFloor(f, { fly: doFly = true, room, instant = false } = {}) {
  if (!ctx.cutaway) return;
  f = FLOOR_ALIAS[f] || f;
  ctx.cutaway.setFloor(f, instant);
  document.querySelectorAll('#floorSwitch button').forEach((b) => b.classList.toggle('is-active', b.dataset.floor === f));
  const key = room || (ROOMS[app.currentRoom] && ROOMS[app.currentRoom].floor === f ? app.currentRoom : FLOOR_DEFAULT[f]);
  if (doFly) jumpToRoom(key, true, instant);
  ctx.onFloorChange && ctx.onFloorChange(f);
}
function jumpToRoom(name, fromFloor = false, instant = false) {
  const r = ROOMS[name]; if (!r) return false;
  app.currentRoom = name;
  if (!fromFloor && ctx.cutaway.floor !== r.floor) { ctx.cutaway.setFloor(r.floor, instant); document.querySelectorAll('#floorSwitch button').forEach((b) => b.classList.toggle('is-active', b.dataset.floor === r.floor)); ctx.onFloorChange && ctx.onFloorChange(r.floor); }
  document.querySelectorAll('#roomBar button').forEach((b) => b.classList.toggle('is-active', b.dataset.room === name));
  if (camera.fov !== 38) { camera.fov = 38; camera.updateProjectionMatrix(); }
  flyTo(r.pos, r.tgt, 1.25, instant);
  ctx.onRoomChange && ctx.onRoomChange(name);
  const btn = document.querySelector(`#roomBar [data-room="${name}"]`);
  if (btn && btn.scrollIntoView) { const bar = $('#roomBar'); const x = btn.offsetLeft - bar.clientWidth / 2 + btn.clientWidth / 2; bar.scrollTo ? bar.scrollTo({ left: x }) : (bar.scrollLeft = x); }
  return true;
}
ctx.setFloor = setFloor; ctx.jumpToRoom = jumpToRoom;

// ------------------------------------------------------------------ resize / loop
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const DT_CAP = Number(new URLSearchParams(location.search).get('dtcap')) || 0.05;
let last = performance.now(), simTime = 0, running = false;
const _tmp = new THREE.Vector3();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, DT_CAP); last = now; simTime += dt;
  if (fly) {
    fly.t += dt / fly.dur;
    const e = ease(Math.min(fly.t, 1));
    camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e);
    if (fly.t >= 1) fly = null;
  }
  controls.update();
  controls.target.clamp(TARGET_MIN, TARGET_MAX);
  stepEnv(dt);
  if (ctx.cutaway) ctx.cutaway.update(dt, camera, controls.target);
  sky.position.copy(camera.position);
  if (ctx.fx) ctx.fx.update(dt, simTime);
  if (ctx.devices) ctx.devices.update(dt, simTime);
  if (ctx.cutaway && ctx.cutaway.door.moving) markShadows();
  if (shadowDirty && running) { renderer.shadowMap.needsUpdate = true; shadowDirty = false; }
  renderer.render(scene, camera);
}

// ------------------------------------------------------------------ debug hook
const debugApi = {
  get render() { return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }; },
  get drawCalls() { return renderer.info.render.calls; },
  get triangles() { return renderer.info.render.triangles; },
  get activePointLights() { let n = 0; scene.traverse((o) => { if (o.isPointLight && o.visible) n++; }); return n; },
  get shadowCasters() { let n = 0; scene.traverse((o) => { if (o.isMesh && o.castShadow && o.visible) n++; }); return n; },
  get shadowAutoUpdate() { return renderer.shadowMap.autoUpdate; },
  get floor() { return ctx.cutaway && ctx.cutaway.floor; },
  get pixelRatio() { return renderer.getPixelRatio(); },
  get stats() { return { pruned: stats.pruned, info: { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures } }; },
  textureAnisoAudit,
  setFloor: (f, instant = false) => setFloor(f, { instant }),
  // exact camera placement for photo-match / plan verification (does not fly, does not change the floor)
  setView({ pos, target, fov = 38 }) {
    fly = null; camera.fov = fov; camera.updateProjectionMatrix();
    camera.position.set(...pos); controls.target.set(...target); controls.update(); controls.target.clamp(TARGET_MIN, TARGET_MAX);
    markShadows();
  },
  setCutawayEnabled: (on) => { ctx.cutaway.setCutawayEnabled(on); markShadows(); },
  setInteriorFullView: (on) => { ctx.cutaway.setInteriorFullView(on); markShadows(); },
  jumpToRoom: (r, instant = false) => jumpToRoom(r, false, instant),
  setPreset: (p, instant = false) => ctx.devices && ctx.devices.setPreset(p, instant),
  getStats() {
    let lights = 0, casters = 0;
    scene.traverse((o) => { if (o.isPointLight && o.visible && o.intensity > 0) lights++; if (o.isMesh && o.castShadow) { let v = true; for (let p = o; p; p = p.parent) if (!p.visible) { v = false; break; } if (v) casters++; } });
    const a = textureAnisoAudit();
    return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, activePointLights: lights, shadowCasters: casters, textureAnisoAudit: { total: a.total, lowAniso: a.bad.length } };
  },
  toggleGarage: (o) => ctx.devices && ctx.devices.toggleGarage(o),
  getErrors: () => errors.slice(),
  get ready() { return running; },
  ctx,
};
window.__APP_DEBUG__ = debugApi;
window.__APP__ = debugApi; // alias used by the LiDAR-match verification (setInteriorFullView / setCutawayEnabled / setView)

// ------------------------------------------------------------------ boot
async function boot() {
  try {
    setProgress(0.05, 'Načítání domu · Loading house…');
    const shell = await loadGLB('family_home.glb');
    setProgress(0.3, 'Skládání pater · Building floors…');
    sanitizeTextures(shell.scene);
    ctx.cutaway = createCutaway(ctx, shell.scene);
    ctx.cutaway.on((ev) => { if (ev === 'start' || ev === 'end' || ev === 'door' || ev === 'doorStart') markShadows(); });
    sanitizeTextures(scene);
    setProgress(0.4, 'Zařizování · Furnishing…');
    ctx.fx = await buildFurnishing(ctx, (p) => setProgress(0.4 + 0.5 * p));
    ctx.devices = createDevices(ctx);
    sanitizeTextures(scene);
    setProgress(0.95, 'Příprava · Finalising…');
    ctx.cutaway.setFloor('ext', true);
    ctx.devices.setPreset('day', true);
    ctx.devices.bindUI();
    renderer.compile(scene, camera);
    running = true; markShadows();
    setProgress(1, 'Hotovo · Ready');
    requestAnimationFrame(() => loaderEl.classList.add('is-done'));
    setTimeout(() => { loaderEl.hidden = true; }, 800);
  } catch (e) {
    console.error(e);
    loaderText.textContent = 'Chyba načítání · Load error: ' + (e && e.message || e);
  }
}
requestAnimationFrame(frame);
boot();
