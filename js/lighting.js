// lighting.js — the 26 photo-verified circuits. Every circuit drives three things together:
//   1. its emissive lens / shade in the GLB (material Emissive_<id>),
//   2. real THREE.SpotLight / PointLight illumination from a pool of 12 lights that follows the view (clipped to the room, so nothing leaks through walls),
//   3. an analytic bounce zone per room in the baked-light shader, so a lamp that is not in the pool still lights its room.
// Signature feature: the flush floor uplights beside the concrete pillars get their own permanent pool slots, light cones and lens halos.
import * as THREE from 'three';
import { LIGHTS } from './handoff_r5.js';
import { LIGHT, POOL } from './materials_v4.js';

// rooms as boxes [x0, y0, z0, x1, y1, z1]: a lamp belongs to the smallest box that contains it
export const ROOM_BOX = {
  great: [-5.56, -0.1, -5.36, 0.06, 4.4, 2.98], kitchen: [-5.56, -0.1, 2.2, -3.1, 2.55, 5.92], entry: [-2.92, -0.1, 2.9, 0.02, 2.5, 5.86], wc: [-2.92, -0.1, 4.86, -1.4, 2.5, 5.9],
  stairs: [-0.12, -1.25, -0.98, 2.56, 3.95, 1.56], gallery: [0.0, 1.4, -5.36, 2.46, 3.95, -0.98], hall2: [1.9, 1.4, -1.0, 3.72, 3.95, 1.62], master: [2.5, 1.4, -5.36, 5.62, 3.95, -1.86], bath: [3.72, 1.4, -1.82, 5.62, 3.95, 1.58],
  green: [0.08, 1.4, 1.6, 2.74, 3.95, 5.86], study: [2.8, 1.4, 1.6, 5.62, 3.95, 5.86], kutloch: [-1.95, 2.6, 1.36, 0.08, 4.45, 6.06], garage: [2.9, -1.25, 1.56, 5.86, 1.4, 7.3], pingpong: [0.16, -1.25, -5.3, 5.56, 1.4, -1.02],
  boiler: [0.5, -1.75, 1.93, 2.92, 1.4, 7.25], wardrobe: [2.88, -1.25, -0.72, 5.56, 1.4, 1.58], passage: [0.16, -1.25, -1.04, 2.9, 1.4, 1.95], cellarLow: [1.2, 0.2, -25.5, 5.72, 2.62, -21.0], cellarUp: [1.2, 2.6, -25.5, 5.72, 5.2, -21.0],
};
const OUTSIDE = { front: [-6, -3, 5.62, 9, 5, 14], terrace: [-14, -1, -6.5, -5.5, 4.4, 7], garden: [-20, -3, -28, 22, 8, -6] };
const inside = (b, p, e = 0) => p[0] >= b[0] - e && p[0] <= b[3] + e && p[1] >= b[1] - e && p[1] <= b[4] + e && p[2] >= b[2] - e && p[2] <= b[5] + e;
const vol = (b) => (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
const roomOf = (p, ext) => { let best = null; for (const [k, b] of Object.entries(ext ? OUTSIDE : ROOM_BOX)) if (inside(b, p, 0.05) && (!best || vol(b) < vol(best[1]))) best = [k, b]; return best || ['any', [-60, -10, -60, 60, 30, 60]]; };

// warm-white of a lamp as an evening-adapted eye / camera sees it (the dusk bake uses the same partial white balance)
export function kelvin(k) { const t = (k - 2400) / 1600, c = new THREE.Color(); return c.setRGB(1, 0.50 + 0.36 * t, 0.17 + 0.62 * t, THREE.LinearSRGBColorSpace); }

// per-circuit tuning: cd = candela per relative weight, bounce = zone strength, prio = pool priority
const TUNE = {
  light_living_pillar_uplights: { cd: 15, bounce: 0.80, prio: 30 }, light_dining_linear: { cd: 9.5, bounce: 0.30, prio: 9 }, light_living_ceiling: { cd: 9, bounce: 0.34, prio: 3 }, light_kitchen_undercab: { cd: 4.6, bounce: 0.34, prio: 4 },
  light_kitchen_ceiling: { cd: 7.5, bounce: 0.34, prio: 2.5 }, light_entry_ceiling: { cd: 8, bounce: 0.42, prio: 2.5 }, light_stair_sconces: { cd: 1.9, bounce: 0.22, prio: 2 }, light_stair_steps: { cd: 5, bounce: 0.14, prio: 1.2 }, light_stair_art: { cd: 9, bounce: 0.16, prio: 2 },
  light_mezz_ceiling: { cd: 8, bounce: 0.34 }, light_2np_hall: { cd: 7, bounce: 0.36 }, light_master_ceiling: { cd: 9, bounce: 0.5 }, light_master_bedside: { cd: 2.6, bounce: 0.34, prio: 2.2 }, light_bath_ceiling: { cd: 7.5, bounce: 0.42 }, light_bath_mirror: { cd: 3.4, bounce: 0.26 },
  light_1pp_garage: { cd: 12, bounce: 0.6 }, light_1pp_pingpong: { cd: 12, bounce: 0.6 }, light_1pp_boiler: { cd: 9, bounce: 0.55 }, light_cellar_lower: { cd: 7, bounce: 0.5 }, light_cellar_upper: { cd: 8, bounce: 0.5 },
  light_ext_entry_driveway: { cd: 11, bounce: 0.20, prio: 2.2 }, light_ext_terrace_garden: { cd: 11, bounce: 0.16, prio: 2.2 },
};

export function createLighting(ctx) {
  const { scene, cutaway, materialsV4: mv4 } = ctx;
  // ------------------------------------------------------------------ pool
  const spots = [], points = [];
  for (let i = 0; i < POOL.points; i++) { const l = new THREE.PointLight(0xffffff, 0, 6, 2); l.name = `PoolPoint${i}`; scene.add(l); points.push({ l, i, src: null, k: 0 }); }
  for (let i = 0; i < POOL.spots; i++) { const l = new THREE.SpotLight(0xffffff, 0, 7, 0.8, 0.8, 2); l.name = `PoolSpot${i}`; scene.add(l, l.target); spots.push({ l, i, src: null, k: 0 }); }

  // ------------------------------------------------------------------ circuits
  const circuits = {}, sources = [], zones = [], halos = [];
  const matsOf = (name) => { const s = new Set(); scene.traverse((o) => { if (o.isMesh && o.material && o.material.name === name) s.add(o.material); }); return [...s]; };
  for (const [id, L] of Object.entries(LIGHTS)) {
    const t = { cd: 7, bounce: 0.4, prio: 1.6, ...TUNE[id] }, color = kelvin(L.kelvin), ext = L.floor === 'Exterior';
    const c = circuits[id] = { id, floor: L.floor, kelvin: L.kelvin, dimmable: L.dimmable, defaultOn: L.default_on, color, on: false, level: 1, cur: 0, mats: matsOf(L.material), pts: L.points, boxes: new Map() };
    for (const m of c.mats) { m.emissive.copy(color).lerp(new THREE.Color(1, 1, 1), 0.28); m.emissiveIntensity = 0; }
    for (const p of L.points) {
      const [room, box] = roomOf(p.p, ext), wide = p.kind === 'area' || p.kind === 'point';
      const omni = !p.dir, glowOnly = p.role === 'glow_fill';
      if (!glowOnly) sources.push({ c, p: new THREE.Vector3(...p.p), dir: p.dir ? new THREE.Vector3(...p.dir).normalize() : null, box, omni, w: p.w, cd: t.cd * p.w * (p.role === 'foliage' ? 0.5 : 1) * (p.kind === 'area' ? 1.05 : 1), prio: t.prio * (p.role ? 1 : Math.sqrt(p.w)) * (p.dir && p.dir[1] > 0.5 && !p.role ? 0.35 : 1),
        angle: p.angle ?? (wide ? 1.12 : ext ? 0.85 : 0.62), pen: p.penumbra ?? (wide ? 1 : 0.85), dist: p.distance ?? (ext ? 9 : 7), role: p.role, color, floor: L.floor });
      if (!c.boxes.has(room)) c.boxes.set(room, { room, box, pts: [], w: 0 }); const z = c.boxes.get(room); z.pts.push(p); z.w += p.w;
      const size = glowOnly ? 0.34 : p.role ? 0 : p.kind === 'area' ? 0.8 : p.dir ? Math.min(0.9, 0.3 + 2 * p.r) : Math.min(0.8, 0.22 + 5 * p.r);
      if (size) halos.push({ c, x: p.p[0], y: p.p[1] + (glowOnly ? 0.02 : 0), z: p.p[2], size, max: glowOnly ? 0.6 : p.kind === 'area' ? 0.10 : 0.22 });
    }
    // bounce zones: one per room; path lights and wall lamps outside get their own small pools
    for (const z of c.boxes.values()) {
      const groups = ext || id === 'light_living_pillar_uplights' ? z.pts.filter((p) => !p.role || p.role === 'glow_fill').map((p) => [p]) : [z.pts];
      for (const g of groups) {
        const w = g.reduce((s, p) => s + p.w, 0), pos = [0, 1, 2].map((a) => g.reduce((s, p) => s + p.p[a] * p.w, 0) / w), up = id === 'light_living_pillar_uplights';
        const b = ext ? extBox(pos) : up ? [-3.1, 0, pos[2] < 0 ? -1.75 : 0.18, -1.6, 4.3, pos[2] < 0 ? 0.22 : 2.15] : z.box;
        const diag = Math.hypot(b[3] - b[0], b[5] - b[2]);
        zones.push({ c, box: b, pos: up ? [pos[0], 0.05, pos[2]] : pos, r: ext ? 1.1 + p0(g) : up ? 0.78 : Math.min(3.6, Math.max(1.3, diag * 0.42)), sy: up ? 0.30 : 1, base: ext ? t.bounce * Math.min(1, 0.5 + w) : t.bounce, rgb: [0, 0, 0], off: 0 });
      }
    }
  }
  // the glow of an outdoor lamp fades out on its own long before this box ends (no cut-off line on the wall); it never passes the facade into the rooms
  function extBox(q) { const h = 4.2, b = [q[0] - h, q[1] - 3.6, q[2] - h, q[0] + h, q[1] + 3.6, q[2] + h]; if (q[2] > -8) { if (q[0] < -5.6) b[3] = Math.min(b[3], -5.5); else if (q[2] > 5.7) b[2] = Math.max(b[2], 5.6); } return b; }
  function p0(g) { return Math.min(0.8, g[0].w * 0.7); }
  // light that is not one of the 26 circuits: hearth, terrace fireplace, TV, boiler fire
  const extra = (id, pos, room, color, cd, bounce, r, floor, prio = 5) => {
    const box = ROOM_BOX[room] || OUTSIDE[room], c = circuits[id] = { id, floor, extra: true, color: new THREE.Color(color), on: false, level: 1, cur: 0, flicker: 1, mats: [], pts: [{ p: pos }], boxes: new Map() };
    sources.push({ c, p: new THREE.Vector3(...pos), dir: null, box, omni: true, w: 1, cd, prio, dist: 6, color: c.color, floor });
    zones.push({ c, box, pos, r, sy: 1, base: bounce, rgb: [0, 0, 0], off: 0 }); return c;
  };
  extra('fx_hearth', [-4.92, 0.72, -3.75], 'great', 0xff7a30, 3.2, 0.42, 1.5, '1NP'); extra('fx_tv', [-4.85, 1.30, -2.35], 'great', 0x86aaff, 1.6, 0.20, 2.2, '1NP', 2.5);
  extra('fx_fire', [-6.75, 0.95, -3.75], 'terrace', 0xff7a30, 6, 0.4, 1.7, 'Exterior'); extra('fx_boiler', [1.02, -1.22, 3.35], 'boiler', 0xff6a24, 1.8, 0.4, 1.2, '1PP', 2);

  // ------------------------------------------------------------------ uplight cones (grazing beam on the pillar, wide beam in the bamboo)
  // a cone passes through its pillar: it fades out within 30 cm of the concrete, or the depth test cuts a hard diagonal line across the shaft
  const coneU = { uL: { value: 0 }, uC: { value: kelvin(2900) }, uPil: { value: [cutaway.nodeBox(/^Concrete_Column_1$/), cutaway.nodeBox(/^Concrete_Column_2$/)].map((b) => (b ? new THREE.Vector4(b.min.x, b.min.z, b.max.x, b.max.z) : new THREE.Vector4(1e3, 1e3, 1e3, 1e3))) } }, cones = new THREE.Group(); cones.name = 'UplightCones';
  for (const s of sources.filter((q) => q.role === 'pillar_graze' || q.role === 'foliage')) {
    const graze = s.role === 'pillar_graze', h = graze ? 3.1 : 1.9, r = Math.tan(s.angle * (graze ? 0.85 : 0.62)) * h;
    const g = new THREE.CylinderGeometry(r + 0.036, 0.036, h, 28, 1, true).translate(0, h / 2, 0), m = new THREE.ShaderMaterial({ uniforms: { ...coneU, uK: { value: graze ? 0.17 : 0.09 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying float vH; varying vec2 vP; varying vec3 vN, vV; void main(){ vH = uv.y; vP = (modelMatrix * vec4(position, 1.0)).xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uL, uK; uniform vec3 uC; uniform vec4 uPil[2]; varying float vH; varying vec2 vP; varying vec3 vN, vV; float gap(vec4 b){ return length(max(max(b.xy - vP, vP - b.zw), 0.0)); } void main(){ float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2), a = pow(1.0 - vH, 1.7) * f * smoothstep(0.0, 0.30, min(gap(uPil[0]), gap(uPil[1]))); gl_FragColor = vec4(uC * a * uK * uL, 1.0); }' });
    const c = new THREE.Mesh(g, m); c.position.copy(s.p); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.dir); c.renderOrder = 7; c.name = 'UplightCone'; cones.add(c);
  }
  cutaway.groups.f1.add(cones);

  // ------------------------------------------------------------------ halos: one instanced draw call
  const N = halos.length, cv = document.createElement('canvas'); cv.width = cv.height = 128; { const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.62)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.14)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const tex = new THREE.CanvasTexture(cv), quad = new THREE.PlaneGeometry(1, 1), hg = new THREE.InstancedBufferGeometry(); hg.index = quad.index; hg.attributes.position = quad.attributes.position; hg.attributes.uv = quad.attributes.uv; hg.instanceCount = N;
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), aCol = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); aCol.setUsage(THREE.DynamicDrawUsage); hg.setAttribute('aPos', aPos); hg.setAttribute('aCol', aCol);
  halos.forEach((h, i) => aPos.array.set([h.x, h.y, h.z, h.size], i * 4));
  const halo = new THREE.Mesh(hg, new THREE.ShaderMaterial({ uniforms: { map: { value: tex } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'attribute vec4 aPos; attribute vec3 aCol; varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv; vC = aCol; vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0); mv.xyz += normalize(-mv.xyz) * 0.05; mv.xy += position.xy * aPos.w; gl_Position = projectionMatrix * mv; if (aCol.r + aCol.g + aCol.b < 0.003) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(map, vUv).a, 1.0); }' }));
  halo.name = 'LampHalos'; halo.frustumCulled = false; halo.renderOrder = 8; scene.add(halo);

  // ------------------------------------------------------------------ lit windows, seen from the garden at night: the panes of a storey glow while one of its circuits is on
  const panes = []; scene.traverse((o) => { const k = o.isMesh && /^(W1|PatioDoors|W2|WK|WG)(_\w+)?:Glass_(Clear|Frosted)/.exec(o.name); if (k) panes.push({ m: o.material, floor: { W1: '1NP', PatioDoors: '1NP', W2: '2NP', WK: '2NP', WG: '1PP' }[k[1]], id: k[1] === 'WK' ? 'light_kutloch' : null, k: 0.40 / Math.max(0.1, o.material.opacity) }); });
  for (const p of panes) p.m.emissive.setRGB(1, 0.60, 0.27, THREE.LinearSRGBColorSpace);
  function glowPanes() {
    const out = cutaway.floor === 'ext' && !cutaway.state.inside, lv = {}; if (out) for (const c of Object.values(circuits)) if (!c.extra) lv[c.floor] = Math.max(lv[c.floor] || 0, c.cur);
    for (const p of panes) p.m.emissiveIntensity = out ? p.k * night * night * (p.id ? circuits[p.id].cur : lv[p.floor] || 0) : 0;
  }

  // ------------------------------------------------------------------ update
  let night = 0, settle = 1, acc = 9;
  const G = cutaway.groups;
  const shownFloor = (f) => { const fl = cutaway.floor, full = !cutaway.cutawayEnabled || cutaway.state.inside; if (full) return true; if (f === '1NP') return G.f1.visible; if (f === '2NP') return G.f2.visible; if (f === '1PP') return fl === '1NP' || fl === 'garage'; if (f === 'Cellar') return fl === 'sklep'; return G.exterior.visible; };
  const haloShown = (h) => { const c = h.c; if (!shownFloor(c.floor)) return false; if (!cutaway.cutawayEnabled || cutaway.state.inside || c.floor === 'Exterior') return true; if (cutaway.floor === 'ext') return true; return /pillar|dining|bedside|undercab|sconces|cellar_lower|bath_mirror|stair_steps/.test(c.id) || (c.id === 'light_living_ceiling' && h.y < 2.4); };
  function set(id, on, level = 1) { const c = circuits[id]; if (!c) return false; c.on = !!on; c.level = level; settle = 1; return true; }
  function setNight(v) { night = v; settle = 1; }
  const v = new THREE.Vector3();
  function rank(camera, target) {
    const near = (s) => Math.min(camera.position.distanceTo(s.p) * 0.75, target.distanceTo(s.p));
    const score = (s) => { const lv = Math.max(s.c.cur, s.c.on ? 0.02 : 0); if (lv < 0.01 || !shownFloor(s.floor)) return 0; const d = near(s); return (s.prio * (0.4 + 0.6 * lv)) / (1 + (d * d) / 20); };
    for (const [pool, omni] of [[spots, false], [points, true]]) {
      const want = sources.filter((s) => s.omni === omni).map((s) => ({ s, q: score(s) * (pool.some((p) => p.src === s) ? 1.35 : 1) })).filter((o) => o.q > 0).sort((a, b) => b.q - a.q).slice(0, pool.length).map((o) => o.s);
      for (const p of pool) if (p.src && !want.includes(p.src)) p.leaving = true; else if (p.src) p.leaving = false;
      const free = pool.filter((p) => !p.src); for (const s of want) if (!pool.some((p) => p.src === s) && free.length) { const p = free.pop(); assign(p, s, omni); }
    }
  }
  function assign(p, s, omni) {
    p.src = s; p.k = 0; p.leaving = false; const l = p.l; l.color.copy(s.color); l.position.copy(s.p); l.distance = s.dist; l.decay = 2;
    if (!omni) { l.angle = Math.min(1.45, s.angle); l.penumbra = s.pen; l.target.position.copy(s.p).add(s.dir); l.target.updateMatrixWorld(); }
    const [mn, mx] = omni ? [LIGHT.uPtMin, LIGHT.uPtMax] : [LIGHT.uSpotMin, LIGHT.uSpotMax]; mn.value[p.i].set(s.box[0], s.box[1], s.box[2]); mx.value[p.i].set(s.box[3], s.box[4], s.box[5]);
  }
  function update(dt, camera, target, instant = false) {
    acc += dt; let moving = instant;
    const e = instant ? 1 : 1 - Math.exp(-dt * 12);                       // ~250 ms fade
    for (const c of Object.values(circuits)) { const t = c.on ? c.level : 0; if (Math.abs(c.cur - t) > 0.002) { c.cur += (t - c.cur) * e; moving = true; } else c.cur = t; }
    if (acc > 0.2 || instant) { acc = 0; rank(camera, target); if (instant) { for (const p of [...spots, ...points]) { if (p.leaving) { p.src = null; p.k = 0; } } rank(camera, target); for (const p of [...spots, ...points]) if (p.src) p.k = 1; } }
    const gain = 0.42 + 0.58 * night;                                    // lamps read weaker against daylight
    for (const [pool, omni] of [[spots, false], [points, true]]) for (const p of pool) {
      const l = p.l; if (!p.src) { l.intensity = 0; continue; }
      const f = p.leaving ? 0 : 1; if (p.k !== f) { p.k += Math.sign(f - p.k) * Math.min(Math.abs(f - p.k), dt / 0.22); if (p.leaving && p.k <= 0) { p.src = null; p.leaving = false; l.intensity = 0; acc = 9; continue; } }
      l.intensity = p.src.cd * p.src.c.cur * (p.src.c.flicker || 1) * gain * p.k;
    }
    // emissive lenses, bounce zones, cones, halos
    for (const c of Object.values(circuits)) for (const m of c.mats) m.emissiveIntensity = c.cur > 0.004 ? (0.35 + 0.65 * c.cur) * (1.0 + 2.2 * night) : 0;
    for (const z of zones) {
      const c = z.c, vis = shownFloor(c.floor), lv = vis ? c.cur * (c.flicker || 1) * z.base * (0.30 + 0.70 * night) : 0;
      z.rgb[0] = c.color.r * lv; z.rgb[1] = c.color.g * lv; z.rgb[2] = c.color.b * lv; z.off = night > 0.01 && c.defaultOn && vis && !c.extra ? 0.62 * (1 - Math.min(1, c.cur * 1.6)) : 0;
    }
    mv4.setZones(zones); glowPanes();
    const up = circuits.light_living_pillar_uplights; coneU.uL.value = up.cur * (0.25 + 0.75 * night); cones.visible = coneU.uL.value > 0.01;
    for (let i = 0; i < N; i++) { const h = halos[i], o = haloShown(h) ? h.c.cur * h.max * (0.18 + 0.82 * night) : 0; aCol.array[i * 3] = h.c.color.r * o; aCol.array[i * 3 + 1] = h.c.color.g * o; aCol.array[i * 3 + 2] = h.c.color.b * o; }
    aCol.needsUpdate = true; settle = moving ? 1 : 0;
  }
  return { circuits, set, setNight, update, spots, points, zones, sources, cones, halo,
    state: () => ({ lit: Object.values(circuits).filter((c) => c.on).map((c) => c.id), spots: spots.filter((p) => p.src && p.l.intensity > 0).map((p) => ({ id: p.src.c.id, role: p.src.role, intensity: +p.l.intensity.toFixed(2), pos: p.src.p.toArray() })), points: points.filter((p) => p.src && p.l.intensity > 0).map((p) => ({ id: p.src.c.id, intensity: +p.l.intensity.toFixed(2) })) }) };
}
