// grass.js — real 3D lawn: instanced multi-blade tufts with a wind shader, planted ONLY where a 10 cm exclusion mask says "lawn".
// The mask is the union of the handoff polygons (house, garage, cellar, kulna, terraces, drive, paths) and the exact footprints of every paved / planted GLB mesh,
// grown by a safety margin. placeGrass() is pure, so tools and tests can check it without a GPU.
import * as THREE from 'three';
import { terrainY, LIDAR_RECT } from './terrain.js';
import { GRASS_EXCLUSION } from './handoff_r5.js';
import { BUILDINGS } from './layout.js';

export const CELL = 0.1, MARGIN = 0.16;                       // m; the margin is larger than a tuft (radius 0.06 + blade lean 0.05)
const R = LIDAR_RECT, NX = Math.round((R.x1 - R.x0) / CELL), NZ = Math.round((R.z1 - R.z0) / CELL);
export const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
const rect = ([x0, x1, z0, z1]) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
/** every polygon no blade may stand in */
export const NO_GRASS = { ...GRASS_EXCLUSION, basement: rect(BUILDINGS.basement), garageBlock: rect(BUILDINGS.garageBlock), kutloch: rect(BUILDINGS.kutloch), kulnaPlan: BUILDINGS.kulna };

/** footprint triangles [x, z, x, z, x, z, ...] -> 1 = blocked. pave marks cells that are fully covered by a bed / paving mesh (the lawn mesh is discarded there). */
export function buildMask(tris = new Float32Array(0), paveTris = new Float32Array(0)) {
  const raw = new Uint8Array(NX * NZ), pave = new Uint8Array(NX * NZ);
  const raster = (T, out, grow) => {
    for (let t = 0; t < T.length; t += 6) {
      const ax = T[t], az = T[t + 1], bx = T[t + 2], bz = T[t + 3], cx = T[t + 4], cz = T[t + 5], A = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - R.x0) / CELL)), i1 = Math.min(NX - 1, Math.floor((Math.max(ax, bx, cx) - R.x0) / CELL)), j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - R.z0) / CELL)), j1 = Math.min(NZ - 1, Math.floor((Math.max(az, bz, cz) - R.z0) / CELL));
      if (Math.abs(A) < 1e-7) { if (grow) for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) out[j * NX + i] = 1; continue; }
      const eps = grow ? CELL * 0.75 : 0, s = Math.sign(A), la = Math.hypot(cx - bx, cz - bz), lb = Math.hypot(ax - cx, az - cz), lc = Math.hypot(bx - ax, bz - az);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = R.x0 + (i + 0.5) * CELL, z = R.z0 + (j + 0.5) * CELL;
        if (s * ((cx - bx) * (z - bz) - (cz - bz) * (x - bx)) >= -eps * la && s * ((ax - cx) * (z - cz) - (az - cz) * (x - cx)) >= -eps * lb && s * ((bx - ax) * (z - az) - (bz - az) * (x - ax)) >= -eps * lc) out[j * NX + i] = 1;
      }
    }
  };
  raster(tris, raw, true); raster(paveTris, pave, false);
  for (const p of Object.values(NO_GRASS)) {
    const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
    for (let j = Math.max(0, Math.floor((Math.min(...zs) - R.z0) / CELL)); j <= Math.min(NZ - 1, Math.floor((Math.max(...zs) - R.z0) / CELL)); j++) for (let i = Math.max(0, Math.floor((Math.min(...xs) - R.x0) / CELL)); i <= Math.min(NX - 1, Math.floor((Math.max(...xs) - R.x0) / CELL)); i++)
      if (inPoly(p, R.x0 + (i + 0.5) * CELL, R.z0 + (j + 0.5) * CELL)) raw[j * NX + i] = 1;
  }
  const k = Math.ceil(MARGIN / CELL + 0.5), out = new Uint8Array(NX * NZ);          // grow by the margin
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (raw[j * NX + i]) for (let b = -k; b <= k; b++) for (let a = -k; a <= k; a++) { if (a * a + b * b > k * k) continue; const x = i + a, z = j + b; if (x >= 0 && z >= 0 && x < NX && z < NZ) out[z * NX + x] = 1; }
  return { grow: out, raw, pave, NX, NZ };
}
export const blockedAt = (mask, x, z) => { const i = Math.floor((x - R.x0) / CELL), j = Math.floor((z - R.z0) / CELL); return i < 0 || j < 0 || i >= NX || j >= NZ || mask.grow[j * NX + i] === 1; };

/** pure placement: chunks of [x, y, z, yaw, scale] rows, jittered grid, every candidate tested against the mask AND the exact polygons */
export function placeGrass(mask, { spacing = 0.155, chunk = 7, edge = 0.35 } = {}) {
  let s = 1234567; const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const polys = Object.values(NO_GRASS), chunks = new Map();
  for (let z = R.z0 + edge; z < R.z1 - edge; z += spacing) for (let x = R.x0 + edge; x < R.x1 - edge; x += spacing) {
    const px = x + (rnd() - 0.5) * spacing, pz = z + (rnd() - 0.5) * spacing, yaw = rnd() * 6.2832, sc = 0.72 + rnd() * 0.62;
    if (blockedAt(mask, px, pz) || polys.some((p) => inPoly(p, px, pz))) continue;
    const key = `${Math.floor((px - R.x0) / chunk)}|${Math.floor((pz - R.z0) / chunk)}`; if (!chunks.has(key)) chunks.set(key, []);
    chunks.get(key).push([px, terrainY(px, pz), pz, yaw, sc]);
  }
  for (const c of chunks.values()) for (let i = c.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [c[i], c[j]] = [c[j], c[i]]; }   // shuffled: any prefix is an even, thinner lawn (LOD)
  return [...chunks.values()];
}

function tuftGeometry() {   // 6 curved, tapering blades of 3 triangles
  const pos = [], nor = [], tip = [], idx = []; let s = 77; const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let b = 0; b < 6; b++) {
    const a = (b / 6) * 6.283 + r(), d = 0.012 + r() * 0.045, h = 0.034 + r() * 0.032, w = 0.0036 + r() * 0.0022, lean = 0.012 + r() * 0.03, ca = Math.cos(a), sa = Math.sin(a), x = ca * d, z = sa * d, px = -sa * w, pz = ca * w, o = pos.length / 3;
    pos.push(x - px, -0.01, z - pz, x + px, -0.01, z + pz, x - px * 0.8 + ca * lean * 0.35, h * 0.55, z - pz * 0.8 + sa * lean * 0.35, x + px * 0.8 + ca * lean * 0.35, h * 0.55, z + pz * 0.8 + sa * lean * 0.35, x + ca * lean, h, z + sa * lean);
    for (let i = 0; i < 5; i++) nor.push(ca * 0.25, 0.94, sa * 0.25);
    tip.push(0, 0, 0.55, 0.55, 1); idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1)); g.setIndex(idx); return g;
}

/** world-space XZ triangles of a list of meshes */
export function footprintTris(meshes, maxUp = Infinity) {
  const out = [], v = new THREE.Vector3();
  for (const m of meshes) { m.updateWorldMatrix(true, false); const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count; for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld); out.push(v.x, v.z); } }
  return new Float32Array(out);
}

export function createGrass({ cutaway, low = false }) {
  const mask = buildMask(footprintTris(cutaway.footprint), footprintTris(cutaway.paved)), rows = placeGrass(mask, low ? { spacing: 0.24 } : {});
  const px = new Uint8Array(NX * NZ * 4); for (let i = 0; i < NX * NZ; i++) { px[i * 4] = mask.grow[i] * 255; px[i * 4 + 1] = mask.pave[i] * 255; px[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(px, NX, NZ); tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const lawnPatch = { mask: { value: tex }, rect: { value: new THREE.Vector4(R.x0, R.z0, R.x1 - R.x0, R.z1 - R.z0) } };

  const U = { uTime: { value: 0 }, uWind: { value: 1 }, uWet: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ name: 'Lawn_Blades', color: 0xffffff, roughness: 0.78, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
      attribute float aTip; uniform float uTime, uWind; varying float vTip, vHue, vFar;`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 iw = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vTip = aTip;
      vHue = fract(sin(dot(floor(iw.xz * 9.0), vec2(12.9898, 78.233))) * 43758.5453); float patchy = sin(iw.x * 0.9 + sin(iw.z * 0.7) * 1.4) * sin(iw.z * 1.1 + 1.3) * 0.5 + 0.5; vHue = mix(vHue, patchy, 0.55);
      vFar = smoothstep(9.0, 34.0, distance(iw, cameraPosition)); transformed.xz *= 1.0 + 1.9 * vFar;     // fewer, broader tufts far away
      float wv = sin(uTime * 1.4 + iw.x * 0.35 + iw.z * 0.25) + 0.45 * sin(uTime * 2.7 + iw.x * 1.1 - iw.z * 0.8) + 0.25 * sin(uTime * 5.1 + vHue * 6.28);
      vec2 wd = vec2(0.86, 0.5) * wv * 0.013 * aTip * aTip * uWind; mat2 yawM = mat2(normalize(instanceMatrix[0].xz), normalize(instanceMatrix[2].xz)); transformed.xz += wd * yawM; transformed.y -= dot(wd, wd) * 4.0;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTip, vHue, vFar; uniform float uWet;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
      .replace('#include <map_fragment>', `vec3 base = mix(vec3(0.055, 0.100, 0.022), vec3(0.085, 0.120, 0.028), vHue), tipC = mix(vec3(0.150, 0.240, 0.050), vec3(0.250, 0.275, 0.080), vHue * vHue);
        diffuseColor.rgb = mix(base, tipC, clamp(vTip * 0.85 + 0.30 * vFar, 0.0, 1.0));`);
  };
  mat.customProgramCacheKey = () => 'lawn-blades-5';
  const geo = tuftGeometry(), group = new THREE.Group(); group.name = 'Grass'; const chunks = [];
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3();
  let total = 0;
  for (const c of rows) {
    const im = new THREE.InstancedMesh(geo, mat, c.length); im.name = 'GrassChunk'; im.receiveShadow = true; im.castShadow = false;
    c.forEach(([x, y, z, yaw, k], i) => im.setMatrixAt(i, M.compose(p.set(x, y, z), q.setFromAxisAngle(up, yaw), sc.set(k, k, k))));
    im.computeBoundingSphere(); im.instanceMatrix.needsUpdate = true; group.add(im); chunks.push({ im, n: c.length, c: im.boundingSphere.center.clone() }); total += c.length;
  }
  cutaway.groups.exterior.add(group);
  function update(dt, camera) {
    if (!cutaway.groups.exterior.visible) return;
    U.uTime.value += dt;
    for (const k of chunks) { const d = Math.max(0, camera.position.distanceTo(k.c) - 4.5), f = d < 7 ? 1 : d < 60 ? 0.10 + 0.90 * Math.pow(1 - (d - 7) / 53, 2.6) : 0; k.im.visible = f > 0; k.im.count = Math.max(1, Math.round(k.n * f)); }
  }
  /** exact double check of every planted tuft */
  function audit() {
    const hit = {}, m = new THREE.Matrix4(); let n = 0, bad = 0, cells = 0;
    for (const k of chunks) for (let i = 0; i < k.n; i++) { k.im.getMatrixAt(i, m); const x = m.elements[12], z = m.elements[14]; n++; if (blockedAt(mask, x, z)) cells++; for (const [name, poly] of Object.entries(NO_GRASS)) if (inPoly(poly, x, z)) { bad++; hit[name] = (hit[name] || 0) + 1; } }
    return { instances: n, insidePolygons: bad, insideFootprints: cells, polygons: Object.keys(NO_GRASS).length, byPolygon: hit };
  }
  return { group, update, audit, mask, lawnPatch, total, uniforms: U, positions: () => { const o = [], m = new THREE.Matrix4(); for (const k of chunks) for (let i = 0; i < k.n; i++) { k.im.getMatrixAt(i, m); o.push(m.elements[12], m.elements[14]); } return o; } };
}
