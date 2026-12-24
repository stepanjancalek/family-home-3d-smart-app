// light_engine.js — baked Cycles light, mixed live on the GPU. One pass per atlas adds up
//   E = day * w + golden * w + evening * w + sum over circuits( level * colour(kelvin) * range * channel )
// into ONE half-float light map per atlas, so 41 circuits dim with their own shadows and bounce light at no cost per frame. It runs only when the time of day or a
// lamp changes, and only for the atlases that see the change. The same sum fills a small 3D texture (light probes) for everything that has no light map:
// chrome, leaves, handles, the robot. Input: textures/lightmaps_r6/ (tools/r6_metal_bake_and_export.py + tools/r6_probe_volume.py).
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const FRAG = 'uniform sampler2D map; uniform mat3 uMix; varying vec2 vUv; void main(){ vec2 d = 0.8 / vec2(textureSize(map, 0)); vec3 c = 0.36 * texture2D(map, vUv).rgb + 0.16 * (texture2D(map, vUv + d).rgb + texture2D(map, vUv - d).rgb + texture2D(map, vUv + vec2(d.x, -d.y)).rgb + texture2D(map, vUv + vec2(-d.x, d.y)).rgb); gl_FragColor = vec4(uMix * c, 1.0); }';      // the file is sRGB: the GPU has linearised it
export const STATES = ['day', 'golden', 'evening'];
/** warm white of a lamp as an evening-adapted eye sees it (partial white balance) */
export function kelvin(k) { const t = (k - 2400) / 1600; return new THREE.Color().setRGB(1, 0.50 + 0.36 * t, 0.17 + 0.62 * t, THREE.LinearSRGBColorSpace); }
const OUT = new Set(['ext', 'est']);

export async function createLightEngine({ renderer, dir = 'textures/lightmaps_r6/', manager, low = false }) {
  const j = async (n) => { const r = await fetch(dir + n); if (!r.ok) throw new Error(`${n}: HTTP ${r.status}`); return r; };
  const [meta, manifest, probe, gz] = await Promise.all([j('lightmap_meta.json').then((r) => r.json()), j('lightmap_manifest.json').then((r) => r.json()), j('probes.json').then((r) => r.json()), j('probes.bin.gz').then((r) => r.arrayBuffer())]);
  for (const [k, a] of Object.entries(manifest)) { const c = THREE.PropertyBinding.sanitizeNodeName(k); if (c !== k) manifest[c] = a; }      // GLTFLoader strips '.' from node names
  // a server may already have undone the gzip layer (Content-Encoding): look at the magic bytes
  const head = new Uint8Array(gz, 0, 2), raw = head[0] === 0x1f && head[1] === 0x8b ? await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : gz;

  const loader = new THREE.TextureLoader(manager), cache = new Map(), atlases = {}, colour = Object.fromEntries(Object.entries(meta.circuits).map(([id, c]) => [id, kelvin(c.floor === 'Exterior' ? Math.min(2450, c.kelvin) : c.kelvin)]));
  const load = (name) => { if (!cache.has(name)) cache.set(name, new Promise((ok, no) => loader.load(`${dir}${name}.webp`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; cache.get(name).tex = t; ok(t); }, undefined, () => no(new Error(`light map ${name}`))))); return cache.get(name); };
  for (const [a, info] of Object.entries(meta.atlases)) {
    const res = Math.min(low ? 1024 : 4096, Math.max(...info.states.map((s) => meta.maps[`${s}_${a}`].res)));
    const rt = new THREE.WebGLRenderTarget(res, res, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    rt.texture.channel = 1; rt.texture.flipY = false; rt.texture.anisotropy = 4; rt.texture.name = `Light_${a}`; atlases[a] = { rt, info, key: '' };
  }
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { map: { value: null }, uMix: { value: new THREE.Matrix3() } }, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, depthWrite: false, toneMapped: false });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); quad.frustumCulled = false; scene.add(quad);

  // ------------------------------------------------------------------ light probes: [channel][up, side, down][z][y][x], uint8 with a square-root curve
  const [X, Y, Z] = probe.dim, N = X * Y * Z, vox = new Uint8Array(raw), sq = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2), acc = new Float32Array(N * 3 * 3);
  const mk3d = () => { const t = new THREE.Data3DTexture(new Uint16Array(N * 3 * 4), X, Y, Z * 3); t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
  const probeTex = mk3d(), half = THREE.DataUtils.toHalfFloat, probeBox = { min: new THREE.Vector3(...probe.min), size: new THREE.Vector3(X, Y, Z).multiplyScalar(probe.step), dim: new THREE.Vector3(X, Y, Z) };
  let probeKey = '';
  function mixProbes(states, lamps, g) {
    const jobs = []; for (const s of STATES) if (states[s] > 1e-3) for (let c = 0; c < 3; c++) jobs.push([probe.channels.indexOf(`${s}_${'rgb'[c]}`), [0, 1, 2].map((q) => (q === c ? states[s] * g : 0))]);
    for (const [id, v] of Object.entries(lamps)) { const i = probe.channels.indexOf(id); if (i >= 0 && v > 1e-3) { const c = colour[id]; jobs.push([i, [c.r * v * g, c.g * v * g, c.b * v * g]]); } }
    const key = jobs.map((q) => q[0] + ':' + q[1].map((v) => v.toFixed(3))).join('|'); if (key === probeKey) return; probeKey = key; acc.fill(0);
    for (const [i, [r, q, b]] of jobs) { const o = i * N * 3, k = probe.range[i], R = r * k, G = q * k, B = b * k; for (let p = 0; p < N * 3; p++) { const v = vox[o + p]; if (!v) continue; const e = sq[v]; acc[p * 3] += e * R; acc[p * 3 + 1] += e * G; acc[p * 3 + 2] += e * B; } }
    const d = probeTex.image.data; for (let p = 0; p < N * 3; p++) { d[p * 4] = half(Math.min(60, acc[p * 3])); d[p * 4 + 1] = half(Math.min(60, acc[p * 3 + 1])); d[p * 4 + 2] = half(Math.min(60, acc[p * 3 + 2])); d[p * 4 + 3] = 15360; } probeTex.needsUpdate = true;
  }

  // ------------------------------------------------------------------ mix
  const M = new THREE.Matrix3(), rgb = [0, 1, 2]; let passes = 0, pending = null, version = 0;
  /** passes of one atlas: [map name, 3 x 3 matrix elements, row major] */
  function plan(a, S) {
    const { info } = atlases[a], out = OUT.has(a), g = out ? S.gain.out : S.gain.in, jobs = [];
    for (const s of info.states) { const w = (S.states[s] || 0) * (out ? 1 : g) * (out && s === 'evening' ? S.gain.dusk ?? 1 : 1) * meta.maps[`${s}_${a}`].range; if (w < 1e-4) continue; const t = out ? S.tone : S.toneIn, k = t ? t.k * w : 0, i = w - k, c = t ? t.colour : null;       // open shade is white-balanced like a camera would: only the sky part, never the lamps
      jobs.push([`${s}_${a}`, c ? [i + k * c.r * 0.2126, k * c.r * 0.7152, k * c.r * 0.0722, k * c.g * 0.2126, i + k * c.g * 0.7152, k * c.g * 0.0722, k * c.b * 0.2126, k * c.b * 0.7152, i + k * c.b * 0.0722] : [w, 0, 0, 0, w, 0, 0, 0, w]]); }
    for (const n of info.lamps) {
      const m = meta.maps[n], c = rgb.map((i) => { const id = m.circuits[i]; if (!id) return [0, 0, 0]; const spill = id === '_interior_spill', v = (spill ? S.spill : S.lamps[id] || 0) * g * m.range[i], k = spill ? S.spillColour : colour[id]; return [k.r * v, k.g * v, k.b * v]; });
      if (Math.max(...c.flat()) > 1e-4) jobs.push([n, [c[0][0], c[1][0], c[2][0], c[0][1], c[1][1], c[2][1], c[0][2], c[1][2], c[2][2]]]);
    }
    return jobs;
  }
  function draw(a, jobs) {
    const { rt } = atlases[a]; rt.texture.generateMipmaps = jobs.length === 0; renderer.setRenderTarget(rt); renderer.clear(true, false, false);
    jobs.forEach(([n, m], i) => { mat.uniforms.map.value = cache.get(n).tex; M.set(...m); mat.uniforms.uMix.value.copy(M); rt.texture.generateMipmaps = i === jobs.length - 1; renderer.render(scene, cam); passes++; });
    rt.texture.generateMipmaps = true;
  }
  /**
   * S = { states: { day, golden, evening } weights, lamps: { circuit: level }, gain: { in, out }, spill, spillColour }.
   * Draws at once when every map is in memory; missing lamp maps are fetched and the mix is repeated when they arrive. Returns a promise of the complete picture.
   */
  function update(S) {
    const plans = Object.keys(atlases).map((a) => [a, plan(a, S)]), need = plans.flatMap(([, p]) => p.map((q) => q[0])).filter((n) => !cache.get(n)?.tex), mine = ++version;
    const go = () => {
      const old = renderer.getRenderTarget(), auto = renderer.autoClear, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); let dirty = false;
      for (const [a, p] of plans) { const ready = p.filter((q) => cache.get(q[0])?.tex), key = ready.map((q) => q[0] + q[1].map((v) => v.toFixed(3)).join()).join('|'); if (key === atlases[a].key) continue; atlases[a].key = key; if (!dirty) { renderer.autoClear = false; renderer.setClearColor(0x000000, 1); dirty = true; } draw(a, ready); }
      if (dirty) { renderer.setRenderTarget(old); renderer.autoClear = auto; renderer.setClearColor(cc, ca); }
      mixProbes(S.states, S.lamps, S.gain.in, S.gain.in);
    };
    go(); if (!need.length) return Promise.resolve(true);
    pending = Promise.all(need.map(load)).then(() => { if (mine === version) go(); else if (last) update(last); return true; }); last = S; return pending;
  }
  let last = null;
  /** light at one place, straight from the mixed probes: dir 0 = up, 1 = side, 2 = down */
  function sample(p, dir, out) { const q = [0, 1, 2].map((i) => Math.min(probe.dim[i] - 1, Math.max(0, Math.round((p[i] - probe.min[i]) / probe.step)))), o = (dir * N + q[2] * X * Y + q[1] * X + q[0]) * 3; return out.setRGB(acc[o], acc[o + 1], acc[o + 2], THREE.LinearSRGBColorSpace); }
  /** fetch every lamp map in the background, so the first tap on a switch answers at once */
  const preload = async () => { for (const n of Object.keys(meta.maps)) if (!n.startsWith('ao_')) await load(n).catch(() => {}); };
  return { meta, manifest, colour, probe, probeTex, probeBox, update: (S) => { last = S; return update(S); }, preload, sample, loadStates: (names) => Promise.all(Object.keys(atlases).flatMap((a) => names.map((s) => load(`${s}_${a}`)))), texture: (a) => atlases[a]?.rt.texture || null, targets: atlases, get passes() { return passes; }, get settled() { return pending; } };
}
