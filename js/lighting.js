// lighting.js — all 41 light circuits of the house (68 real fixtures, audit/r6_lights.json). One circuit = one switch, and it drives four things together:
//   1. its emissive lens / shade in the GLB (material Emissive_<id>),
//   2. its own Cycles light map channel: direct light, soft shadows and bounce, mixed live by light_engine.js (also into the light probes for plants and handles),
//   3. highlights on glossy surfaces + light on the garden, from a small pool of real lights that follows the view (clipped to the room, nothing leaks through walls),
//   4. a small lens glow. Flames and TV are not in the bake: they light the room through the same pool.
import * as THREE from 'three';
import { LIGHTS } from './handoff_r6.js';
import { LIGHT, POOL } from './materials.js';
import { kelvin } from './light_engine.js';
import { isOutdoor } from './cutaway.js';

// rooms as boxes [x0, y0, z0, x1, y1, z1]: a lamp belongs to the smallest box that contains it
export const ROOM_BOX = {
  great: [-5.56, -0.1, -5.36, 0.06, 4.4, 2.98], kitchen: [-5.56, -0.1, 2.9, -3.1, 2.55, 5.92], entry: [-2.92, -0.1, 2.9, 0.02, 2.5, 5.86], wc: [-2.92, -0.1, 4.86, -1.4, 2.5, 5.9],
  stairs: [-0.12, -1.25, -0.98, 2.56, 3.95, 1.56], gallery: [0.0, 1.4, -5.36, 2.46, 3.95, -0.98], hall2: [1.9, 1.4, -1.0, 3.72, 3.95, 1.62], master: [2.5, 1.4, -5.36, 5.62, 3.95, -1.86], bath: [3.72, 1.4, -1.82, 5.62, 3.95, 1.58],
  green: [0.08, 1.4, 1.6, 2.74, 3.95, 5.86], study: [2.8, 1.4, 1.6, 5.62, 3.95, 5.86], kutloch: [-1.95, 2.6, 1.36, 0.08, 4.45, 6.06], garage: [2.9, -1.25, 1.56, 5.86, 1.4, 7.3], pingpong: [0.16, -1.25, -5.3, 5.56, 1.4, -1.02],
  boiler: [0.5, -1.75, 1.93, 2.92, 1.4, 7.25], wardrobe: [2.88, -1.25, -0.72, 5.56, 1.4, 1.58], passage: [0.16, -1.25, -1.04, 2.9, 1.4, 1.95], cellarLow: [1.2, 0.2, -25.5, 5.72, 2.62, -21.0], cellarUp: [1.2, 2.6, -25.5, 5.72, 5.2, -21.0],
};
const FOCUS = { great: ['living', 'dining'], entry: ['hall'], gallery: ['mezzanine'], pingpong: ['pradelna'], boiler: ['kotelna'], wardrobe: ['satna'], passage: ['chodba1pp'] };      // box -> rooms of the room focus
const OUTSIDE = { front: [-6, -3, 5.62, 9, 5, 14], terrace: [-14, -1, -6.5, -5.5, 4.4, 7], garden: [-20, -3, -28, 22, 8, -5.6] };
const inside = (b, p, e = 0) => p[0] >= b[0] - e && p[0] <= b[3] + e && p[1] >= b[1] - e && p[1] <= b[4] + e && p[2] >= b[2] - e && p[2] <= b[5] + e;
const vol = (b) => (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]);
const roomOf = (p, ext) => { let best = null; for (const [k, b] of Object.entries(ext ? OUTSIDE : ROOM_BOX)) if (inside(b, p, 0.05) && (!best || vol(b) < vol(best[1]))) best = [k, b]; return best || ['any', [-60, -10, -60, 60, 30, 60]]; };

// per-circuit tuning: gain = strength of the baked channel (1 = 18 W of light per point, as baked), cd = candela of the live highlight, prio = pool priority.
// Outdoor lamps are baked in the same scale as the rooms, but at night they work against moonlight and a longer viewing distance.
const TUNE = {
  light_living_pillar_uplights: { gain: 0.6, prio: 9 }, light_dining_linear: { gain: 2.1, prio: 7 }, light_living_ceiling: { gain: 0.95, prio: 4 }, light_living_cove: { gain: 0.8, prio: 1 }, light_kitchen_undercab: { gain: 0.8, prio: 4 }, light_kitchen_ceiling: { gain: 0.8, prio: 2.5 },
  light_entry_ceiling: { gain: 1, prio: 2.5 }, light_stair_sconces: { gain: 1.2, prio: 2 }, light_stair_steps: { gain: 2.2, prio: 1 }, light_stair_down_steps: { gain: 3.6, prio: 1 }, light_mezz_cubes: { gain: 1.6 }, light_mezz_niche_frames: { gain: 1.6 }, light_kutloch: { gain: 2.4 }, light_kutloch_reading: { gain: 7 }, light_kitchen_hood: { gain: 2 },
  light_master_bedside: { gain: 1.7, prio: 2.2 }, light_bath_mirror: { gain: 1.6 }, light_bath_ceiling: { gain: 0.8 }, light_1pp_garage_motor: { gain: 2.5 }, light_1pp_closet: { gain: 1.6 }, light_1pp_boiler: { gain: 1.3 }, light_cellar_table: { gain: 2.4 },
  light_ext_terrace_garden: { gain: 3.4, prio: 3 }, light_ext_entry_driveway: { gain: 3, prio: 3 }, light_ext_balcony_garden: { gain: 4, prio: 2 }, light_ext_basement_door: { gain: 6, prio: 1.4 }, light_ext_garden_globes: { gain: 4, prio: 1.8 },
};
const DAYLIGHT = new THREE.Color().setRGB(1.03, 1.0, 0.95, THREE.LinearSRGBColorSpace);      // neutral daylight in the rooms (the bounce of oak and brick alone reads pink)
const SPILL = 14;                                  // window light on terrace and drive: baked as one channel for all rooms together

export function createLighting(ctx) {
  const { scene, cutaway, engine, low } = ctx;
  // ------------------------------------------------------------------ pool
  const spots = [], points = [];
  for (let i = 0; i < POOL.points; i++) { const l = new THREE.PointLight(0xffffff, 0, 6, 2); l.name = `PoolPoint${i}`; scene.add(l); points.push({ l, i, src: null, k: 0 }); }
  for (let i = 0; i < POOL.spots; i++) { const l = new THREE.SpotLight(0xffffff, 0, 7, 0.8, 0.8, 2); l.name = `PoolSpot${i}`; scene.add(l, l.target); spots.push({ l, i, src: null, k: 0 }); }

  // ------------------------------------------------------------------ circuits
  const circuits = {}, sources = [], halos = [];
  const matsOf = (name) => { const s = new Set(); cutaway.eachMaterial((_o, m) => { if (m.name === name) s.add(m); }); return [...s]; };
  for (const [id, L] of Object.entries(LIGHTS)) {
    const t = { gain: 1.2, prio: 1.6, ...TUNE[id] }, ext = L.floor === 'Exterior', color = kelvin(ext ? Math.min(2450, L.kelvin) : L.kelvin);        // outdoors the eye stays adapted to moonlight: lamps look warmer
    const c = circuits[id] = { id, floor: L.floor, kelvin: L.kelvin, dimmable: L.dimmable, defaultOn: L.default_on, color, gain: t.gain, on: false, level: 1, cur: 0, mats: matsOf(L.material), pts: L.points, boxes: new Map() };
    for (const m of c.mats) { m.emissive.copy(color).lerp(new THREE.Color(1, 1, 1), 0.18); m.emissiveIntensity = 0; }
    for (const p of L.points) {
      const [room, box] = roomOf(p.p, ext), wide = p.kind !== 'spot', omni = !p.dir, glow = p.role === 'glow_fill', rooms = FOCUS[room] || [room]; if (!c.boxes.has(room)) c.boxes.set(room, { room, box, pts: [], w: 0 }); const z = c.boxes.get(room); z.pts.push(p); z.w += p.w;
      if (!glow) sources.push({ c, p: new THREE.Vector3(...p.p), dir: p.dir ? new THREE.Vector3(...p.dir).normalize() : null, box, rooms, omni, w: p.w, cd: 1.5 * t.gain * p.w * (p.dir ? (wide ? 2 : 4) : 1) * (p.role === 'foliage' ? 0.5 : 1), prio: t.prio * Math.min(1.2, Math.sqrt(p.w)), angle: p.angle ?? (wide ? 1.15 : ext ? 0.95 : 0.66), pen: p.penumbra ?? (wide ? 1 : 0.85), dist: p.distance ?? (ext ? 9 : 7), role: p.role, color, floor: L.floor, fx: 0 });
      const size = glow ? 0.30 : p.role ? 0 : p.kind === 'strip' ? Math.min(0.9, p.size[0] * 0.7) : p.kind === 'area' ? 0.55 : p.dir ? 0.34 : Math.min(0.7, 0.3 + 3 * p.r);
      if (size) halos.push({ c, rooms, x: p.p[0], y: p.p[1] + (glow ? 0.02 : 0), z: p.p[2], size: ext ? size * 1.5 : size, max: glow ? 0.35 : p.kind === 'strip' ? 0.04 : p.kind === 'area' ? 0.07 : ext ? 0.16 : 0.10 });
    }
  }
  // light that is not one of the 41 circuits: hearth, terrace fireplace, TV, boiler fire
  const extra = (id, pos, room, color, cd, floor, prio = 12, dist = 6) => {
    const box = ROOM_BOX[room] || OUTSIDE[room], c = circuits[id] = { id, floor, extra: true, color: new THREE.Color(color), gain: 0, on: false, level: 1, cur: 0, flicker: 1, mats: [], pts: [{ p: pos }], boxes: new Map() };
    sources.push({ c, p: new THREE.Vector3(...pos), dir: null, box, rooms: FOCUS[room] || [room], omni: true, w: 1, cd, prio, dist, color: c.color, floor, fx: 1 }); return c;
  };
  extra('fx_hearth', [-4.86, 0.72, -3.75], 'great', 0xff7428, 1.5, '1NP'); extra('fx_tv', [-4.85, 1.30, -2.35], 'great', 0x86aaff, 0.55, '1NP', 5);
  extra('fx_fire', [-6.62, 0.95, -3.75], 'terrace', 0xff7428, 1.9, 'Exterior', 12, 8); extra('fx_boiler', [1.02, -1.22, 3.35], 'boiler', 0xff6a24, 0.8, '1PP', 6);

  // lamp light falling out of the windows onto terrace, path and shrubs: it follows the lamps of the storey behind the glass
  const spill = (id, pos, dir, room, floor, cd, w = 1) => { const c = circuits[id] = { id, floor: 'Exterior', from: floor, extra: true, spill: true, color: kelvin(2700), gain: 0, on: false, level: 1, cur: 0, flicker: 1, mats: [], pts: [{ p: pos }], boxes: new Map() };
    sources.push({ c, p: new THREE.Vector3(...pos), dir: new THREE.Vector3(...dir).normalize(), box: OUTSIDE[room], rooms: [], omni: false, w: 1, cd, prio: 4 * w, angle: 1.12, pen: 1, dist: 9, color: c.color, floor: 'Exterior', fx: 1 }); };
  spill('fx_win_terrace', [-5.72, 1.85, 0.0], [-1, -0.62, 0], 'terrace', '1NP', 13, 1.8); spill('fx_win_garden', [-4.2, 1.8, -5.78], [0, -0.6, -1], 'garden', '1NP', 7.0); spill('fx_win_kitchen', [-4.3, 1.9, 6.08], [0, -0.7, 1], 'front', '1NP', 5.0, 0.8);
  spill('fx_win_entry', [-0.9, 1.8, 6.05], [0, -0.7, 1], 'front', '1NP', 6.0, 1.2); spill('fx_win_balcony', [2.9, 3.2, 6.02], [0, -0.8, 1], 'front', '2NP', 5.0, 0.8); spill('fx_win_south', [3.0, 3.2, -5.78], [0, -0.75, -1], 'garden', '2NP', 6.0, 0.8);

  // ------------------------------------------------------------------ uplight cones (grazing beam on the pillar, wide beam in the bamboo)
  // a cone passes through its pillar: it fades out within 30 cm of the concrete, or the depth test cuts a hard diagonal line across the shaft
  const coneU = { uL: { value: 0 }, uC: { value: kelvin(2900) }, uPil: { value: [cutaway.nodeBox(/^Concrete_Column_1$/), cutaway.nodeBox(/^Concrete_Column_2$/)].map((b) => (b ? new THREE.Vector4(b.min.x, b.min.z, b.max.x, b.max.z) : new THREE.Vector4(1e3, 1e3, 1e3, 1e3))) } }, cones = new THREE.Group(); cones.name = 'UplightCones';
  for (const s of sources.filter((q) => q.role === 'pillar_graze' || q.role === 'foliage')) {
    const graze = s.role === 'pillar_graze', h = graze ? 3.1 : 1.9, r = Math.tan(s.angle * (graze ? 0.85 : 0.62)) * h;
    const g = new THREE.CylinderGeometry(r + 0.036, 0.036, h, 28, 1, true).translate(0, h / 2, 0), m = new THREE.ShaderMaterial({ uniforms: { ...coneU, uK: { value: graze ? 0.055 : 0.03 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying float vH; varying vec2 vP; varying vec3 vN, vV; void main(){ vH = uv.y; vP = (modelMatrix * vec4(position, 1.0)).xz; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
      // vH is clamped: at multisampled edges the hardware extrapolates it past 1, and pow() of a negative number is NaN (black screen through the bloom, see post.js)
      fragmentShader: 'uniform float uL, uK; uniform vec3 uC; uniform vec4 uPil[2]; varying float vH; varying vec2 vP; varying vec3 vN, vV; float gap(vec4 b){ return length(max(max(b.xy - vP, vP - b.zw), 0.0)); } void main(){ float f = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.2), a = pow(clamp(1.0 - vH, 0.0, 1.0), 1.7) * f * smoothstep(0.0, 0.30, min(gap(uPil[0]), gap(uPil[1]))); gl_FragColor = vec4(uC * a * uK * uL, 1.0); }' });
    const c = new THREE.Mesh(g, m); c.position.copy(s.p); c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.dir); c.renderOrder = 7; c.name = 'UplightCone'; cones.add(c);
  }
  cutaway.roomGroup(cutaway.groups.f1, 'living').add(cones);

  // ------------------------------------------------------------------ halos: one instanced draw call
  const N = halos.length, cv = document.createElement('canvas'); cv.width = cv.height = 128; { const g = cv.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.12, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }
  const tex = new THREE.CanvasTexture(cv), quad = new THREE.PlaneGeometry(1, 1), hg = new THREE.InstancedBufferGeometry(); hg.index = quad.index; hg.attributes.position = quad.attributes.position; hg.attributes.uv = quad.attributes.uv; hg.instanceCount = N;
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), aCol = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3); aCol.setUsage(THREE.DynamicDrawUsage); hg.setAttribute('aPos', aPos); hg.setAttribute('aCol', aCol);
  halos.forEach((h, i) => aPos.array.set([h.x, h.y, h.z, h.size], i * 4));
  const halo = new THREE.Mesh(hg, new THREE.ShaderMaterial({ uniforms: { map: { value: tex } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: 'attribute vec4 aPos; attribute vec3 aCol; varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv; vC = aCol; vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0); mv.xyz += normalize(-mv.xyz) * 0.05; mv.xy += position.xy * aPos.w; gl_Position = projectionMatrix * mv; if (aCol.r + aCol.g + aCol.b < 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }',
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying vec3 vC; void main(){ gl_FragColor = vec4(vC * texture2D(map, vUv).a, 1.0); }' }));
  halo.name = 'LampHalos'; halo.frustumCulled = false; halo.renderOrder = 8; scene.add(halo);

  // ------------------------------------------------------------------ windows seen from the garden at night: a trace of glow on the panes of a lit storey (the lit rooms behind them do the rest)
  const panes = [], seen = new Set(); cutaway.eachMaterial((o, m) => { const k = !seen.has(m) && /^(W1|PatioDoors|W2|WK|WG)(_\w+)?:Glass_(Clear|Frosted)/.exec(o.name); if (k) seen.add(m) && panes.push({ m, floor: { W1: '1NP', PatioDoors: '1NP', W2: '2NP', WK: '2NP', WG: '1PP' }[k[1]], id: k[1] === 'WK' ? 'light_kutloch' : null, k: (k[3] === 'Frosted' ? 0.12 : k[1] === 'PatioDoors' ? 0.0012 : 0.085) / Math.max(0.1, m.opacity) }); });
  for (const p of panes) p.m.emissive.setRGB(1, 0.58, 0.25, THREE.LinearSRGBColorSpace);

  // ------------------------------------------------------------------ update
  let env = { states: { day: 1, golden: 0, evening: 0 }, night: 0, fill: 0 }, settle = true, acc = 9, mixAcc = 9, lastMix = '', done = Promise.resolve(true);
  const G = cutaway.groups, NP = Object.values(circuits).filter((c) => !c.extra && /NP$/.test(c.floor));
  const shownFloor = (f) => { const fl = cutaway.floor, full = !cutaway.cutawayEnabled || cutaway.state.inside; if (full) return true; if (f === '1NP') return fl !== '2NP' && fl !== 'garage' && G.f1.visible; if (f === '2NP') return G.f2.visible; if (f === '1PP') return fl === '1NP' || fl === 'garage'; if (f === 'Cellar') return fl === 'sklep'; return G.exterior.visible; };
  const inRoom = (rooms) => !cutaway.room || rooms.some((r) => cutaway.focusSet.includes(r));
  const haloShown = (h) => { const c = h.c; if (!shownFloor(c.floor) || !inRoom(h.rooms)) return false; if (cutaway.room) return !/ceiling|hall|wall_spots|cove|pingpong|garage|boiler/.test(c.id) || (c.id === 'light_living_ceiling' && h.y < 2.4); if (!cutaway.cutawayEnabled || cutaway.state.inside || c.floor === 'Exterior') return true; if (cutaway.floor === 'ext') return false; return /pillar|dining_linear|bedside|undercab|sconces|cellar_lower|bath_mirror|steps|cubes/.test(c.id) || (c.id === 'light_living_ceiling' && h.y < 2.4); };
  function set(id, on, level = 1) { const c = circuits[id]; if (!c) return false; c.on = !!on; c.level = level; settle = true; return true; }
  function setEnv(e) { env = e; settle = true; }
  /** weights of all light maps for the present lamps and time -> light engine */
  function mix() {
    const lamps = {}; let lit = 0; for (const c of Object.values(circuits)) if (!c.extra) lamps[c.id] = c.cur * c.gain; for (const c of NP) lit += c.cur * (c.defaultOn ? 1 : 0.6); const spill = SPILL * Math.min(1, lit / 9);
    const outside = isOutdoor(cutaway.floor) && !cutaway.state.inside || ctx.outdoorView, S = { states: env.states, lamps, gain: { in: outside ? 1 - 0.12 * env.night : 1, out: 1, dusk: 1 - 0.40 * env.night }, spill, spillColour: kelvin(2500), tone: { k: LIGHT.uOutTone.value, colour: LIGHT.uOutCol.value }, toneIn: { k: 0.42 * (1 - env.night), colour: DAYLIGHT } }, key = JSON.stringify([S.states, lamps, spill, S.gain].map((o) => (typeof o === 'number' ? o.toFixed(3) : Object.values(o).map((v) => v.toFixed(3))))); if (key === lastMix) return; lastMix = key;
    LIGHT.uFill.value.setRGB(0.80, 0.92, 1.25, THREE.LinearSRGBColorSpace).lerp(new THREE.Color(1, 1, 1), 1 - env.night).multiplyScalar(env.fill); LIGHT.uNight.value = env.night;
    const cel = LIGHT.uCellar.value.setRGB(0.34, 0.32, 0.29, THREE.LinearSRGBColorSpace).multiplyScalar(env.states.day + 0.4 * env.states.golden + 0.02); for (const k of ['light_cellar_lower', 'light_cellar_upper', 'light_cellar_table']) { const c = circuits[k]; cel.r += c.color.r * c.cur * 0.28; cel.g += c.color.g * c.cur * 0.28; cel.b += c.color.b * c.cur * 0.28; }
    done = engine.update(S);
  }
  function rank(camera, target) {
    const near = (s) => Math.min(camera.position.distanceTo(s.p) * 0.75, target.distanceTo(s.p));
    const score = (s) => { const lv = Math.max(s.c.cur, s.c.on ? 0.02 : 0); if (lv < 0.01 || !shownFloor(s.floor) || !inRoom(s.rooms)) return 0; const d = near(s); return (s.prio * (0.4 + 0.6 * lv)) / (1 + (d * d) / 20); };
    for (const [pool, omni] of [[spots, false], [points, true]]) {
      const want = sources.filter((s) => s.omni === omni).map((s) => ({ s, q: score(s) * (pool.some((p) => p.src === s) ? 1.35 : 1) })).filter((o) => o.q > 0).sort((a, b) => b.q - a.q).slice(0, low ? 3 : pool.length).map((o) => o.s);
      for (const p of pool) if (p.src) p.leaving = !want.includes(p.src);
      const free = pool.filter((p) => !p.src); for (const s of want) if (!pool.some((p) => p.src === s) && free.length) assign(free.pop(), s, omni);
    }
  }
  function assign(p, s, omni) {
    p.src = s; p.k = 0; p.leaving = false; const l = p.l; l.color.copy(s.color); l.position.copy(s.p); l.distance = s.dist; l.decay = 2;
    if (!omni) { l.angle = Math.min(1.45, s.angle); l.penumbra = s.pen; l.target.position.copy(s.p).add(s.dir); l.target.updateMatrixWorld(); }
    const [mn, mx, fx] = omni ? [LIGHT.uPtMin, LIGHT.uPtMax, LIGHT.uPtFx] : [LIGHT.uSpotMin, LIGHT.uSpotMax, LIGHT.uSpotFx]; mn.value[p.i].set(s.box[0], s.box[1], s.box[2]); mx.value[p.i].set(s.box[3], s.box[4], s.box[5]); fx.value[p.i] = s.fx;
  }
  // a focused room: floor under things that are taken away and wall tops above the ceiling were never lit in the bake, they take the average light of the room
  const CEIL = { living: [4.37, 0.247], dining: [4.37, 0.247], kitchen: [2.38, 0], hall: [2.38, 0], wc: [2.38, 0], kutloch: [4.25, 0], garage: [1.37, 0], kotelna: [1.37, 0], pradelna: [1.37, 0], satna: [1.37, 0] };
  function focusLight() {
    const r = cutaway.room; if (!r) { LIGHT.uCeil.value.set(1e3, 0, 1e3); return; } const b = cutaway.focus.interior([r]), c = [(b.min.x + b.max.x) / 2, b.min.y + 0.35, (b.min.z + b.max.z) / 2]; engine.sample(c, 0, LIGHT.uFocMin.value).multiplyScalar(0.66); c[1] = b.min.y + 1.5; engine.sample(c, 1, LIGHT.uFocSide.value).multiplyScalar(0.95); const [y, k] = CEIL[r] || [3.80, 0]; LIGHT.uCeil.value.set(y, k, b.min.y + 1.9);
  }
  function update(dt, camera, target, instant = false) {
    acc += dt; mixAcc += dt; let moving = instant || settle;
    const e = instant ? 1 : 1 - Math.exp(-dt * 11);                       // ~250 ms fade
    { const n = {}, q = {}; for (const c of NP) { q[c.floor] = (q[c.floor] || 0) + c.cur * c.gain; } for (const f in q) n[f] = Math.min(1, q[f] / 3.2); for (const c of Object.values(circuits)) if (c.spill) { c.level = (n[c.from] || 0) * env.night; c.on = c.level > 0.01; } }
    for (const c of Object.values(circuits)) { const t = c.on ? c.level : 0; if (Math.abs(c.cur - t) > 0.004) { c.cur += (t - c.cur) * e; moving = true; } else if (c.cur !== t) { c.cur = t; moving = true; } }
    if (acc > 0.2 || instant) { acc = 0; rank(camera, target); if (instant) { for (const p of [...spots, ...points]) if (p.leaving) { p.src = null; p.k = 0; p.leaving = false; } rank(camera, target); for (const p of [...spots, ...points]) if (p.src) p.k = 1; } }
    for (const pool of [spots, points]) for (const p of pool) {
      const l = p.l; if (!p.src) { l.intensity = 0; continue; }
      const f = p.leaving ? 0 : 1; if (p.k !== f) { p.k += Math.sign(f - p.k) * Math.min(Math.abs(f - p.k), dt / 0.22); if (p.leaving && p.k <= 0) { p.src = null; p.leaving = false; l.intensity = 0; acc = 9; continue; } }
      l.intensity = p.src.cd * p.src.c.cur * (p.src.c.flicker || 1) * p.k;
    }
    if (moving && (instant || mixAcc > (low ? 0.09 : 0.03))) { mix(); mixAcc = 0; settle = Object.values(circuits).some((c) => c.cur !== (c.on ? c.level : 0)); }
    focusLight(); const night = env.night, glare = 0.55 + 0.45 * night;
    for (const c of Object.values(circuits)) for (const m of c.mats) m.emissiveIntensity = c.cur > 0.004 ? (0.30 + 0.70 * c.cur) * (2.6 - 1.2 * night) : 0;
    const out = isOutdoor(cutaway.floor) && !cutaway.state.inside, lv = {}; if (out) for (const c of NP) lv[c.floor] = Math.max(lv[c.floor] || 0, c.cur); if (out) for (const c of Object.values(circuits)) if (c.floor === '1PP' && !c.extra) lv['1PP'] = Math.max(lv['1PP'] || 0, c.cur * 0.7);
    for (const p of panes) p.m.emissiveIntensity = out ? p.k * night * night * (p.id ? circuits[p.id].cur : lv[p.floor] || 0) : 0;
    const up = circuits.light_living_pillar_uplights; coneU.uL.value = up.cur * (0.3 + 0.7 * night); cones.visible = coneU.uL.value > 0.01;
    for (let i = 0; i < N; i++) { const h = halos[i], o = haloShown(h) ? h.c.cur * h.max * glare * (0.35 + 0.65 * night) : 0; aCol.array[i * 3] = h.c.color.r * o; aCol.array[i * 3 + 1] = h.c.color.g * o; aCol.array[i * 3 + 2] = h.c.color.b * o; }
    aCol.needsUpdate = true;
  }
  return { circuits, set, setEnv, update, spots, points, sources, cones, halo, get mixed() { return done; }, remix() { lastMix = ''; settle = true; }, interiorLit: () => NP.filter((c) => c.on).length,
    state: () => ({ lit: Object.values(circuits).filter((c) => c.on && !c.spill).map((c) => c.id), passes: engine.passes, spots: spots.filter((p) => p.src && p.l.intensity > 0).map((p) => ({ id: p.src.c.id, role: p.src.role, intensity: +p.l.intensity.toFixed(2), pos: p.src.p.toArray() })), points: points.filter((p) => p.src && p.l.intensity > 0).map((p) => ({ id: p.src.c.id, intensity: +p.l.intensity.toFixed(2) })) }) };
}
