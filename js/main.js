// main.js — renderer, camera, time of day, asset pipeline and boot. Light = Cycles light maps mixed per circuit (light_engine.js) + live sun and moon with moving shadows (see materials.js).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { createCutaway, FLOOR_ALIAS, isOutdoor } from './cutaway.js';
import { createMaterials, composePatch, LIGHT } from './materials.js';
import { createLightEngine } from './light_engine.js';
import { createPost } from './post.js';
import { fixShell } from './shell_fixes.js';
import { createSky, groundY } from './sky.js';
import { createShadows } from './shadows.js';
import { createLighting } from './lighting.js';
import { createMirrors } from './mirrors.js';
import { createGrass } from './grass.js';
import { buildEffects } from './furnishing.js';
import { createDevices } from './devices.js';
import { createStudio } from './studio.js';
import { createUI } from './ui.js';
import { envAt, makeEnvState, T_MIN, T_MAX } from './solar.js';

// ------------------------------------------------------------------ error capture
const errors = [], pushErr = (kind, msg) => { errors.push({ kind, msg: String(msg), t: Math.round(performance.now()) }); };
window.addEventListener('error', (e) => pushErr('error', e.message || (e.target && (e.target.src || e.target.href)) || 'resource'), true);
window.addEventListener('unhandledrejection', (e) => pushErr('rejection', (e.reason && e.reason.message) || e.reason));
const _ce = console.error.bind(console); console.error = (...a) => { pushErr('console', a.map(String).join(' ')); _ce(...a); };

const $ = (s) => document.querySelector(s), canvas = $('#scene'), Q = new URLSearchParams(location.search);
const setProgress = (p, txt) => { $('#loaderBar').style.transform = `scaleX(${Math.min(1, p).toFixed(3)})`; if (txt) $('#loaderText').textContent = txt; };
const low = Q.has('low') || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820);       // phones: fewer blades, half-size mirrors

// ------------------------------------------------------------------ renderer + post
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const MAX_RATIO = Math.min(window.devicePixelRatio || 1, low ? 1.25 : 1.5); let ratio = MAX_RATIO; renderer.setPixelRatio(ratio);
renderer.outputColorSpace = THREE.SRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping;                 // tone curve + exposure live in the last pass (post.js)
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;                         // refreshed only when the sun, a door or a blind moves
renderer.localClippingEnabled = true; renderer.info.autoReset = false;
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xcfd9d8, 90, 330);
const camera = new THREE.PerspectiveCamera(38, 1, 0.12, 600); camera.position.set(24, 20, 24);
const controls = new OrbitControls(camera, canvas); Object.assign(controls, { enableDamping: true, dampingFactor: 0.075, rotateSpeed: 0.65, zoomSpeed: 0.8, panSpeed: 0.6, minDistance: 1.8, maxDistance: 70, maxPolarAngle: Math.PI * 0.49, screenSpacePanning: false });
const post = createPost({ renderer, scene, camera, low }), { composer, bloom, info: sceneInfo } = post; let exposure = 1;
const TARGET_MIN = new THREE.Vector3(-18, -2.5, -27), TARGET_MAX = new THREE.Vector3(16, 8, 20);

// ------------------------------------------------------------------ sun, sky, fill
const sun = new THREE.DirectionalLight(0xffffff, 4); sun.name = 'Sun'; sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 80 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.target.position.set(0, 0.5, -3);
const hemi = new THREE.HemisphereLight(0xcfe3ff, 0x3b4a2c, 1); scene.add(sun, sun.target, hemi);
const skyKit = createSky({ scene, renderer }), env = makeEnvState();

// ------------------------------------------------------------------ rooms
const ROOMS = {
  areal: { floor: 'ext', pos: [-23.5, 17.5, 26.5], tgt: [-1.2, 0.2, -4.0] }, exterior: { label: 'Dům z ulice', floor: 'ext', pos: [10.5, 5.2, 21.5], tgt: [0.6, 1.4, 3.0], in: [[0.4, 1.35, 16.0], [0.9, 1.6, 6.0], 52] },
  zahrada: { floor: 'ext', pos: [12.2, 9.0, -1.0], tgt: [-1.5, 0.2, -15.5], in: [[-3.0, 1.75, -8.6], [2.0, 1.6, -20], 58] }, sklepkulna: { label: 'Sklep a kůlna', floor: 'ext', pos: [-4.0, 10.5, 1.0], tgt: [-5.8, 1.4, -19.5] },
  sklep: { floor: 'sklep', pos: [7.6, 5.9, -11.6], tgt: [3.45, 2.45, -23.2], in: [[3.75, 1.92, -21.95], [2.1, 1.10, -22.05], 76] }, patio: { floor: 'ext', pos: [-14.2, 3.0, 1.2], tgt: [-6.4, 1.0, -1.6], in: [[-11.6, 1.55, 0.6], [-5.9, 1.3, -1.4], 60] },
  living: { floor: '1NP', pos: [2.6, 6.4, 3.4], tgt: [-3.2, 0.6, -3.4], in: [[-3.05, 1.60, -0.95], [-5.05, 0.92, -3.75], 70] }, dining: { floor: '1NP', pos: [-9.6, 6.6, 5.4], tgt: [-3.2, 0.6, 0.2], in: [[-5.15, 1.62, 2.45], [-2.6, 1.0, -0.3], 66] },
  kitchen: { floor: '1NP', pos: [1.2, 6.0, 9.4], tgt: [-4.4, 0.8, 4.2], in: [[-4.02, 1.66, 2.92], [-4.60, 1.10, 5.4], 68] }, hall: { floor: '1NP', pos: [4.0, 6.2, 7.8], tgt: [-1.6, 0.7, 4.0], in: [[-0.42, 1.60, 4.30], [-2.89, 1.10, 3.95], 72] }, wc: { floor: '1NP', pos: [2.2, 5.4, 9.6], tgt: [-2.2, 0.6, 5.2], in: [[-1.62, 1.60, 4.98], [-2.7, 0.85, 5.55], 80] },
  mezzanine: { floor: '2NP', pos: [-3.4, 6.6, 0.6], tgt: [1.2, 2.0, -3.1], in: [[0.28, 3.05, -2.35], [2.05, 2.35, -4.25], 74] }, master: { floor: '2NP', pos: [8.6, 6.9, 0.4], tgt: [3.5, 2.0, -3.3], in: [[2.80, 3.10, -2.15], [4.9, 2.25, -4.1], 76] },
  bath: { floor: '2NP', pos: [1.2, 6.6, -4.4], tgt: [4.7, 2.1, 0.1], in: [[4.02, 3.05, -0.72], [5.12, 2.52, 0.72], 76] }, green: { floor: '2NP', pos: [6.4, 8.4, 0.2], tgt: [1.3, 2.1, 3.8], in: [[2.18, 3.15, 1.98], [1.42, 2.35, 4.9], 78] }, study: { floor: '2NP', pos: [-0.8, 8.0, -0.6], tgt: [4.2, 1.9, 3.8], in: [[3.62, 3.15, 1.95], [4.02, 2.35, 4.9], 76] },
  kutloch: { floor: '2NP', pos: [-6.4, 7.9, 0.6], tgt: [-0.80, 3.05, 3.75], in: [[-0.25, 3.68, 1.75], [-1.0, 3.2, 5.0], 78] }, garage: { floor: 'garage', pos: [11.6, 7.6, 9.4], tgt: [3.7, -0.7, 4.2], in: [[3.30, 0.45, 6.75], [4.7, -0.5, 2.4], 76] },
  kotelna: { floor: 'garage', pos: [-4.6, 6.6, 9.6], tgt: [1.9, -0.9, 4.3], in: [[2.45, 0.40, 5.9], [1.1, -0.75, 2.9], 76] }, pradelna: { floor: 'garage', pos: [8.0, 6.4, -9.4], tgt: [2.8, -0.6, -2.9], in: [[0.75, 0.55, -4.6], [4.0, -0.35, -1.6], 74] },
  satna: { floor: 'garage', pos: [0.6, 5.0, 5.4], tgt: [4.2, -0.4, 0.4], in: [[5.1, 0.45, 1.2], [3.2, -0.3, -0.2], 78] },
};
// room focus: viewing direction [x, y, z] from the room to the camera. The two walls opposite stand at full height, so each direction is chosen for the walls that matter.
const FOCUS_DIR = {
  living: [0.80, 0.70, 0.62], dining: [0.36, 0.80, 0.88], kitchen: [0.78, 0.66, -0.66], hall: [0.62, 0.72, -0.72], wc: [-0.66, 0.74, -0.70], mezzanine: [-0.72, 0.62, 0.66], master: [-0.52, 0.72, 0.80], bath: [-0.74, 0.70, -0.66],
  green: [0.62, 0.70, -0.76], study: [-0.62, 0.70, -0.76], kutloch: [0.70, 0.72, -0.62], garage: [-0.66, 0.70, -0.74], kotelna: [0.72, 0.72, 0.62], pradelna: [0.62, 0.72, -0.76], satna: [-0.60, 0.72, 0.76],
};
const FOCUS_FOV = 24;
const FLOOR_ROOM = { ext: 'areal', sklep: 'sklep', both: null, '2NP': null, '1NP': null, garage: null };
// museum-maquette framing: long lens, the whole floor fills ~80 % of the viewport, solved numerically against the live aspect ratio
const DIORAMA = {
  both: { box: [-6.29, -1.82, -6.32, 6.86, 3.10, 8.23], dir: [0.56, 0.92, -0.62] }, '1NP': { box: [-6.29, -1.82, -6.32, 6.86, 2.42, 8.23], dir: [0.70, 0.66, -0.62] },
  '2NP': { box: [-2.51, -0.46, -6.30, 6.60, 3.77, 6.60], dir: [0.66, 0.92, -0.62] }, garage: { box: [-0.69, -1.82, -6.32, 6.86, 1.42, 8.23], dir: [0.70, 0.66, -0.62] },
};
const halfTan = (f) => Math.tan(THREE.MathUtils.degToRad(f / 2));
/** camera of a focused room: the box of everything that stays visible, solved against the live aspect ratio */
function focusView(id, aspect = camera.aspect) {
  const F = ctx.cutaway.focus, dir = FOCUS_DIR[id]; if (!dir) return null; const v = [dir[0], dir[2]], { box: b, pts } = F.bounds((q) => F.inFocus(q, F.roomsOf(id).filter((r) => r !== 'stairs'), v, false) && q.role !== 'light');
  return { ...dioramaView(null, aspect, { box: [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z], dir, pts }, FOCUS_FOV, 0.90), box: b };
}
function dioramaView(floor, aspect = camera.aspect, D = DIORAMA[floor], DIORAMA_FOV = 25, DIORAMA_FILL = 0.93) {
  if (!D) return null; const [x0, y0, z0, x1, y1, z1] = D.box, dir = new THREE.Vector3(...D.dir).normalize();
  const cam = new THREE.PerspectiveCamera(DIORAMA_FOV, aspect, 0.1, 500), tgt = new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), corners = D.pts || []; if (!D.pts) for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) corners.push(new THREE.Vector3(x, y, z));
  let dist = 40; const p = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3();
  for (let it = 0; it < 8; it++) {
    cam.position.copy(tgt).addScaledVector(dir, dist); cam.lookAt(tgt); cam.updateMatrixWorld(true); let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const q of corners) { p.copy(q).project(cam); a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y); }
    const th = halfTan(DIORAMA_FOV) * dist; right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1); tgt.addScaledVector(right, ((a + b) / 2) * th * aspect).addScaledVector(up, ((c + d) / 2) * th); dist *= Math.max((b - a) / 2, ((d - c) / 2) * (aspect > 1 ? 1.06 : 1)) / DIORAMA_FILL;
  }
  if (aspect < 0.8) dist *= 1.02; up.setFromMatrixColumn(cam.matrixWorld, 1); tgt.addScaledVector(up, (D.pts && aspect < 0.8 ? -0.25 : -0.06) * halfTan(DIORAMA_FOV) * dist);      // phones: the room stands above its card                 // the dock covers the bottom edge of the window
  return { pos: tgt.clone().addScaledVector(dir, dist).toArray(), target: tgt.toArray(), fov: DIORAMA_FOV };
}
// fly-to: target, direction, FOV and subject size are eased separately, so a lens change never reads as a zoom jump
let fly = null; const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
function setFov(f) { if (Math.abs(camera.fov - f) > 1e-4) { camera.fov = f; camera.updateProjectionMatrix(); } }
function flyTo(pos, tgt, { fov = camera.fov, dur = 1.4, instant = false } = {}) {
  if (instant) { fly = null; setFov(fov); camera.position.set(...pos); controls.target.set(...tgt); controls.update(); return; }
  const t0 = controls.target.clone(), t1 = new THREE.Vector3(...tgt), a = new THREE.Spherical().setFromVector3(camera.position.clone().sub(t0)), b = new THREE.Spherical().setFromVector3(new THREE.Vector3(...pos).sub(t1)); let dT = b.theta - a.theta; dT = Math.atan2(Math.sin(dT), Math.cos(dT));
  fly = { t: 0, dur, t0, t1, a, b, dT, f0: camera.fov, f1: fov, s0: a.radius * halfTan(camera.fov), s1: b.radius * halfTan(fov), sph: new THREE.Spherical() };
}
function stepFly(dt) {
  fly.t = Math.min(1, fly.t + dt / fly.dur); const e = ease(fly.t), { a, b, sph } = fly, fov = fly.f0 + (fly.f1 - fly.f0) * e; setFov(fov); controls.target.lerpVectors(fly.t0, fly.t1, e);
  sph.set((fly.s0 * Math.pow(fly.s1 / fly.s0, e)) / halfTan(fov), a.phi + (b.phi - a.phi) * e, a.theta + fly.dT * e); camera.position.setFromSpherical(sph).add(controls.target); if (fly.t >= 1) fly = null;
}
controls.addEventListener('start', () => { fly = null; ahead = null; });

// ------------------------------------------------------------------ app state: floor, room, inside / maquette
let studio = null, shadowDirty = true, running = false, lodKey = ''; const markShadows = () => { shadowDirty = true; };
const app = { room: null, floor: 'both', inside: false };
const ctx = { THREE, scene, camera, renderer, controls, canvas, ROOMS, groundY, sun, markShadows, app, errors };
const camLimits = () => Object.assign(controls, app.inside ? { minDistance: 0.25, maxDistance: 3.2, maxPolarAngle: Math.PI * 0.86, rotateSpeed: -0.32, enablePan: true } : { minDistance: 1.8, maxDistance: camera.aspect < 1 ? 160 : 74, maxPolarAngle: Math.PI * 0.49, rotateSpeed: 0.65, enablePan: true });
let focusBox = null, ahead = null;
function enterFloor(f, instant, room = null) { lodKey = ''; app.floor = f; ahead = null; ctx.cutaway.setInside(app.inside); ctx.cutaway.setFloor(app.inside ? 'ext' : f, instant, app.inside ? null : room); applyTime(); }
function lookInside(id) {   // eye point in the room, orbit centre 0.8 m ahead: dragging looks around
  const r = ROOMS[id], [p, t, fov] = r.in, P = new THREE.Vector3(...p), d = new THREE.Vector3(...t).sub(P).normalize().multiplyScalar(0.8); flyTo(p, P.clone().add(d).toArray(), { fov, instant: true });
}
function showRoom(id, { instant = false } = {}) {
  const r = ROOMS[id]; if (!r) return false; const was = app.inside; app.room = id; if (app.inside && !r.in) app.inside = false; camLimits(); const now = instant || app.inside || was !== app.inside;
  const v = app.inside ? null : focusView(id); focusBox = v ? v.box : null; if (v) ctx.cutaway.aim([v.pos[0] - v.target[0], v.pos[2] - v.target[2]]);
  enterFloor(r.floor, now, v ? id : null);
  if (app.inside) lookInside(id); else if (v) { flyTo(v.pos, v.target, { fov: v.fov, instant: instant || was }); ahead = fly ? [v.pos[0] - v.target[0], v.pos[2] - v.target[2]] : null; } else flyTo(r.pos, r.tgt, { fov: 38, instant: instant || was }); syncUI(); return true;
}
function showFloor(f, { instant = false, fly: doFly = true } = {}) {
  if (!ctx.cutaway) return; f = FLOOR_ALIAS[f] || f; const was = app.inside; app.inside = false; app.room = FLOOR_ROOM[f] || null; camLimits(); enterFloor(f, instant || was);
  if (doFly) { const v = dioramaView(f); if (v) flyTo(v.pos, v.target, { fov: v.fov, instant: instant || was }); else { const r = ROOMS[FLOOR_ROOM[f]]; flyTo(r.pos, r.tgt, { fov: 38, instant: instant || was }); } } syncUI();
}
function setInside(on) { if (on === app.inside) return; const def = { ext: 'patio', sklep: 'sklep', both: 'living', '1NP': 'living', '2NP': 'mezzanine', garage: 'garage' }[app.floor]; app.inside = on; if (on) showRoom(app.room && ROOMS[app.room].in ? app.room : def); else { const r = app.room; app.inside = false; if (r) showRoom(r, { instant: true }); else showFloor(app.floor, { instant: true }); } }
function syncUI() { if (!ctx.ui) return; ctx.ui.setRoom(app.room === 'areal' || app.room === 'sklepkulna' ? null : app.room); ctx.ui.syncDock(app.floor, app.room, app.inside); }
Object.assign(ctx, { showRoom, showFloor, setInside });

// ------------------------------------------------------------------ time of day
const T = { cur: 14.5, target: 14.5, glide: false, mood: {}, shadowT: 0 };
function setTime(h, { glide = false, instant = false, ask = false } = {}) { T.target = THREE.MathUtils.clamp(h, T_MIN, T_MAX); T.ask = ask; T.glide = glide; if (instant || !glide) T.cur = T.target; applyTime(true); }
const NIGHT_TONE = new THREE.Color(0.80, 0.94, 1.32);
function applyTime(force) {
  envAt(T.cur, env, T.mood); const inStudio = !!(studio && studio.active), dir = env.lightDir;
  // the shadow map covers the plot outdoors and only the house around a room: three times sharper sun patches on the floor
  { const near = (inStudio || app.inside) && !(ROOMS[app.room] && isOutdoor(ROOMS[app.room].floor)), h = near ? 10.5 : 22, S = sun.shadow.camera; if (S.right !== h) { S.left = S.bottom = -h; S.right = S.top = h; S.updateProjectionMatrix(); } sun.target.position.set(0, 0.5, near ? 0.6 : -3); sun.target.updateMatrixWorld(); }
  sun.position.copy(sun.target.position).addScaledVector(dir, 42); sun.color.copy(env.sun); sun.intensity = env.sunInt;
  hemi.color.copy(env.sky); hemi.groundColor.copy(env.gnd); hemi.intensity = env.hemi * (inStudio ? 1.25 : 1);
  skyKit.set(env, T.mood.cloud || 0.22); const tex = skyKit.updateEnv(env, false); if (tex) ctx.skyEnv = tex;
  const room = inStudio || app.inside; scene.environment = room ? ctx.studioEnv || ctx.skyEnv : ctx.skyEnv; scene.environmentIntensity = room ? 0.55 : env.env;     // indoors metals and glass mirror a warm room, not the open sky; its brightness follows the light map
  scene.fog.color.copy(env.hor); if (!inStudio) scene.fog.color.multiplyScalar(THREE.MathUtils.lerp(1, 0.55, env.night)); scene.fog.near = inStudio ? 1e5 : THREE.MathUtils.lerp(30, 80, 1 - env.night) * (T.mood.cloud ? 0.7 : 1) * (1 - 0.72 * env.haze); scene.fog.far = inStudio ? 2e5 : 300 - 130 * env.haze; skyKit.light(env, scene.fog);
  const outdoor = ROOMS[app.room] && isOutdoor(ROOMS[app.room].floor) && app.room !== 'sklep'; ctx.outdoorView = outdoor && app.inside; exposure = app.inside && !outdoor ? env.inside : inStudio && app.room ? env.inside * THREE.MathUtils.lerp(1, 1.45, env.night) : inStudio ? THREE.MathUtils.lerp(env.inside, env.exposure, 0.3) : env.exposure * (1 + 0.24 * env.night * (app.floor === 'ext' && !app.inside ? 1 : 0));
  bloom.strength = env.bloom; bloom.enabled = env.bloom > 0.02; post.setSun(env.dir, env.sun, inStudio || (app.inside && !outdoor) ? 0 : env.shaft * 0.62);
  LIGHT.uOutTone.value = THREE.MathUtils.lerp(0.75, 0.80, env.night); LIGHT.uOutCol.value.setRGB(1.05, 1.0, 0.92).lerp(NIGHT_TONE, env.night);
  { const w = env.states; LIGHT.uFacE.value.setRGB(0.72 * w.day + 0.62 * w.golden + 0.054 * w.evening, 0.68 * w.day + 0.47 * w.golden + 0.060 * w.evening, 0.61 * w.day + 0.33 * w.golden + 0.082 * w.evening, THREE.LinearSRGBColorSpace); }
  LIGHT.uGlass.value = inStudio || (app.inside && !(ROOMS[app.room] && isOutdoor(ROOMS[app.room].floor))) ? 0.7 : 2.6 - 1.2 * env.night; post.uniforms.uNightV.value = env.night * (inStudio ? 0.25 : 1);
  post.uniforms.uLift.value.setRGB(0.0030, 0.0036, 0.0056, THREE.LinearSRGBColorSpace).multiplyScalar(env.night);
  LIGHT.uSunDirW.value.copy(dir); LIGHT.uLeafSun.value.copy(env.sun).multiplyScalar(env.sunInt / Math.PI * 0.5);
  if (studio) { studio.setExposure(exposure); studio.setNight(env.night > 0.6); studio.setSunShadow(env.moon ? 0.35 * env.moon : env.sunInt / 5.2); }
  if (ctx.lighting) ctx.lighting.setEnv(env); if (ctx.fx) ctx.fx.setNight(env.night); if (ctx.devices) { ctx.devices.setNight(env.night); if (T.ask && Math.abs(T.cur - T.target) < 0.01) { T.ask = false; ctx.devices.ensureEvening(); } }
  if (ctx.grass) ctx.grass.uniforms.uWind.value = 1; if (ctx.ui) ctx.ui.syncTime(env, T.target); markShadows();
}
// moods of the whole house: a clock time + weather + a device scene. Neutral captions only.
const PRESETS = {
  morning: ['Ráno', { t: 7.25, run: (D) => { D.setScene('auto'); D.callAction('light_kitchen_undercab', 'turn_on', 0.7); D.callAction('light_bath_mirror', 'turn_on', 0.8); } }],
  day: ['Odpoledne', { t: 14.5, run: (D) => D.setScene('auto') }],
  sunset: ['Západ slunce', { t: 18.15, run: (D) => { D.setScene('cozy'); D.setState('extra_hearth', { on: true }); } }],
  evening: ['Večer', { t: 20.75, run: (D) => { D.setScene('auto'); D.setState('extra_hearth', { on: true }); D.setState('extra_terrace_fire', { on: true }); } }],
  movie: ['Kino', { t: 20.95, mood: { key: 0.6 }, run: (D) => { D.setScene('all_off'); D.callAction('light_living_pillar_uplights', 'turn_on', 0.35); D.setState('media_tv_living', { power: true }); D.setState('media_soundbar_living', { power: true, muted: false }); D.setState('extra_hearth', { on: true }); } }],
  away: ['Pryč', { t: 11, mood: { cloud: 0.8 }, run: (D) => { D.setScene('all_off'); D.callAction('sec_keypad_entry', 'arm_away'); D.callAction('cover_garage_door', 'close'); D.callAction('heat_viessmann_ctrl', 'set_target_temp', 18); D.callAction('vacuum_roborock_qrevo2', 'start_clean'); } }],
  showcase: ['Ukázka', { t: 16.9, run: (D) => D.setScene('cozy') }],
};
let preset = 'day';
function setPreset(name, instant = false) {
  const p = PRESETS[name]; if (!p) return false; preset = name; const [, o] = p, D = ctx.devices; for (const [id, s] of [['media_tv_living', { power: false }], ['media_soundbar_living', { power: false }], ['extra_hearth', { on: false }], ['extra_terrace_fire', { on: false }]]) D.setState(id, s, true);
  if (name !== 'away') { if (D.byId.sec_keypad_entry.state.mode === 'armed_away') D.callAction('sec_keypad_entry', 'disarm'); D.setState('heat_viessmann_ctrl', { target_indoor_c: 21.5 }, true); }
  T.mood = o.mood || {}; D.holdLights(true); setTime(o.t, { glide: !instant, instant }); if (instant) D.setNight(env.night); o.run(D); T.hold = !instant; if (instant) D.holdLights(false); if (instant) ctx.lighting.update(0, camera, controls.target, true); ctx.ui && ctx.ui.invalidate(); return true;
}
Object.assign(ctx, { setTime: (h, o) => { preset = ''; if (T.mood.key || T.mood.cloud) T.mood = {}; ctx.devices.holdLights(false); T.hold = false; setTime(h, o); ctx.ui && ctx.ui.invalidate(); }, setPreset, preset: () => preset, presetList: Object.entries(PRESETS).map(([k, v]) => [k, v[0]]) });

// ------------------------------------------------------------------ resize, detail levels, loop
// section edges are cut per pixel (no MSAA there), so the light maquette scenes are drawn finer than the garden
const fine = () => (low || !studio || !studio.active ? 1 : Math.min(1.4, 2.4 / ratio)); let drawn = 0;
function resize() { const w = innerWidth, h = innerHeight, r = ratio * fine(); drawn = r; renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); post.resize(w, h, r); if (studio) studio.resize(w * r, h * r); }
window.addEventListener('resize', resize); resize();
const LOD = 3; camera.layers.enable(LOD); let lodList = null;
function detail() {   // small interior things are skipped while they cannot be seen
  const cw = ctx.cutaway; if (!cw) return; const p = camera.position, open = !isOutdoor(cw.floor) || app.inside || !cw.cutawayEnabled, out = !open && (p.x < -6.4 || p.x > 6.4 || p.z < -6.2 || p.z > 8.2 || p.y > 5), far = !open && Math.hypot(p.x, p.z) > 26, indoors = app.inside || !cw.cutawayEnabled, base = indoors && p.y < 1.38 && p.x > 0.05 && p.z > -5.5 && p.z < 7.4, cellar = indoors && p.z < -21 && p.z > -25.6 && p.x > 1 && p.x < 6, key = `${out}${far}${indoors}${base}${cellar}${cw.floor}`;
  if (key === lodKey) return; lodKey = key; const G = cw.groups; if (cw.room || cw.floor === '2NP' || cw.floor === 'garage') { camera.layers.enable(LOD); return; } G.f1small.visible = !far && !base;
  if (indoors) { G.garFurn.visible = base; G.skFurn.visible = cellar; G.kutFurn.visible = p.y > 2.5 && p.x < 0.3; G.f1.visible = G.f2.visible = G.upper1.visible = G.upper2.visible = !base && !cellar; }
  if (!lodList) { lodList = []; cw.groups.f2.traverse((o) => { if (o.isMesh && /^(F2fixed|Upper2)/.test(o.name) && !/@2np/.test(o.name)) lodList.push(o); }); cw.groups.upper2.traverse((o) => { if (o.isMesh) lodList.push(o); }); cw.groups.f1.traverse((o) => { if (o.isMesh && /^F1fixed/.test(o.name) && !/@1np/.test(o.name) && !/Leather|wood|Leaf|CC0|Planter|rug|boucle|stucco|parquet/i.test(o.name)) lodList.push(o); }); for (const o of lodList) o.layers.set(LOD); }
  if (out && far) camera.layers.disable(LOD); else camera.layers.enable(LOD);
}
const perf = { ms: 16, n: 0, last: 0, fps: 0, acc: 0, hold: 4 };
function adapt(real) {   // resolution follows the GPU: 60 FPS first, sharpness second (off with ?q=high)
  perf.ms += (real - perf.ms) * 0.06; perf.acc += real / 1000; perf.n++; if (perf.acc < 1) return; perf.fps = perf.n / perf.acc; perf.acc = 0; perf.n = 0; if (Q.get('q') === 'high' || (perf.hold -= 1) > 0 || real > 400) return;
  const next = perf.ms > 21 && ratio > 0.8 ? Math.max(0.8, ratio * 0.85) : perf.ms < 11 && ratio < MAX_RATIO ? Math.min(MAX_RATIO, ratio * 1.12) : ratio; if (Math.abs(next - ratio) > 0.02) { ratio = next; perf.hold = 3; resize(); }
}
const CAP = Number(Q.get('dtcap')) || 0.05; let last = performance.now(), sim = 0;
function frame(now) {
  requestAnimationFrame(frame); const real = now - last, dt = Math.min(real / 1000, CAP); last = now; if (!running || debugApi.paused) return; sim += dt; adapt(real);
  if (fly) stepFly(dt); controls.update(); if (!app.inside) controls.target.clamp(TARGET_MIN, TARGET_MAX);
  if (T.glide && Math.abs(T.cur - T.target) > 0.004) { T.cur += (T.target - T.cur) * (1 - Math.exp(-dt * 1.9)); if (Math.abs(T.cur - T.target) < 0.006) T.cur = T.target; applyTime(); if (T.hold && T.cur === T.target) { T.hold = false; ctx.devices.holdLights(false); } }
  if (!fly) ahead = null; ctx.cutaway.update(dt, camera, controls.target, ahead); if (ctx.cutaway.door.moving) markShadows(); detail();
  ctx.devices.update(dt); ctx.fx.update(dt, sim); ctx.lighting.update(dt, camera, controls.target); ctx.grass.update(dt, camera); ctx.mirrors.update(camera); ctx.ui.update(); studio.update(dt);
  ctx.cutaway.cullPlants(camera, innerHeight); skyKit.sky.position.copy(camera.position); if (shadowDirty && env.sunInt > 0.02) { renderer.shadowMap.needsUpdate = true; } shadowDirty = false;
  post.render(dt, exposure);
}

// ------------------------------------------------------------------ debug / verification hook
const debugApi = {
  paused: false,                                   // tests stop the loop and render single frames with renderNow()
  get scene() { return scene; }, get camera() { return camera; }, get ready() { return running; }, get floor() { return ctx.cutaway && ctx.cutaway.floor; }, get render() { return { calls: sceneInfo.calls, triangles: sceneInfo.triangles }; }, get drawCalls() { return sceneInfo.calls; }, get triangles() { return sceneInfo.triangles; }, get fps() { return +perf.fps.toFixed(1); }, get pixelRatio() { return ratio; },
  get sun() { return { time: T.cur, elevation: env.el, azimuth: env.az, dir: env.dir.toArray(), position: sun.position.toArray(), intensity: sun.intensity, shadow: { map: sun.shadow.mapSize.toArray(), type: renderer.shadowMap.type, half: sun.shadow.camera.right, near: sun.shadow.camera.near, far: sun.shadow.camera.far, bias: sun.shadow.bias, normalBias: sun.shadow.normalBias, refreshes: ctx.shadows && ctx.shadows.refreshes } }; },
  detail: () => { lodKey = ""; detail(); }, setFloor: (f, instant = false) => showFloor(f, { instant }), showRoom: (r, inside = false, instant = true) => { app.inside = inside; return showRoom(r, { instant }); }, jumpToRoom: (r, instant = false) => { app.inside = false; return showRoom(r, { instant }); }, dioramaView: (f, a) => dioramaView(FLOOR_ALIAS[f] || f, a), frameDiorama: (f) => { showFloor(f, { instant: true }); return dioramaView(FLOOR_ALIAS[f] || f); },
  setView({ pos, target, fov = 38 }) { fly = null; controls.minDistance = 0.1; controls.maxPolarAngle = Math.PI; setFov(fov); camera.position.set(...pos); controls.target.set(...target); controls.update(); markShadows(); },
  setCutawayEnabled: (on) => { ctx.cutaway.setCutawayEnabled(on); markShadows(); }, setInteriorFullView: (on) => { ctx.cutaway.setInteriorFullView(on); markShadows(); }, setPreset, setTime: (h, instant = true) => { T.mood = {}; setTime(h, { instant, glide: !instant }); if (instant) ctx.lighting.update(0, camera, controls.target, true); }, setStudioTheme: (t) => studio && studio.setTheme(t),
  renderNow: () => { if (shadowDirty && env.sunInt > 0.02) renderer.shadowMap.needsUpdate = true; shadowDirty = false; const t = performance.now(); ctx.cutaway.cullPlants(camera, innerHeight); skyKit.sky.position.copy(camera.position); post.render(0, exposure); return performance.now() - t; }, async settle() { ctx.cutaway.state.instantFocus = true; for (let i = 0; i < 3; i++) ctx.cutaway.update(2, camera, controls.target); ctx.lighting.remix(); ctx.lighting.update(0, camera, controls.target, true); await ctx.lighting.mixed; ctx.mirrors.update(camera); }, lighting: () => ctx.lighting.state(), mirrors: () => ({ renders: ctx.mirrors.renders, items: ctx.mirrors.state() }), grass: () => ctx.grass.audit(), grassPositions: () => ctx.grass.positions(), devices: () => window.__HOME__.list(), toggleGarage: (o) => ctx.cutaway.setDoor(o === undefined ? (ctx.cutaway.door.target > 0.5 ? 0 : 1) : o ? 1 : 0),
  getStats() { let lights = 0; scene.traverse((o) => { if ((o.isPointLight || o.isSpotLight) && o.intensity > 0) lights++; }); let casters = 0; ctx.shadows.scene.traverse((o) => { if (o.isMesh && o.castShadow) casters++; }); return { calls: sceneInfo.calls, triangles: sceneInfo.triangles, points: sceneInfo.points, framesMeasured: sceneInfo.frame, activePointLights: lights, shadowCasters: casters, fps: +perf.fps.toFixed(1), pixelRatio: ratio, geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures }; },
  get lightmaps() { return ctx.engine && { passes: ctx.engine.passes, atlases: Object.keys(ctx.engine.targets) }; }, get exposure() { return exposure; }, get env() { return env; }, post, ready2: () => ctx.lighting.mixed, focus: () => ({ room: ctx.cutaway.room, set: ctx.cutaway.focusSet }), getErrors: () => errors.slice(), ctx,
};
window.__APP_DEBUG__ = window.__APP__ = debugApi;

// phones: the dense meadow, edge and bed tufts stay out of the garden (they are most of its triangles)
function thinGarden(root) { const off = []; root.traverse((o) => { if (o.isMesh && /^Terrain_R6_(Meadow|Edge|Lawn|Bed)/.test(o.name)) off.push(o); }); for (const o of off) o.removeFromParent(); }

// ------------------------------------------------------------------ boot
async function boot() {
  try {
    const manager = new THREE.LoadingManager(), draco = new DRACOLoader(manager).setDecoderPath('vendor/draco/'); draco.setDecoderConfig({ type: 'wasm' }); manager.onProgress = (_u, n, m) => setProgress(0.05 + 0.6 * (n / Math.max(m, 60)));
    setProgress(0.05, 'Načítání domu…'); const gltf = new GLTFLoader(manager).setDRACOLoader(draco), mv4 = createMaterials({ anisotropy: ANISO, manager });
    const [shell, engine] = await Promise.all([gltf.loadAsync('family_home_r6.glb'), createLightEngine({ renderer, manager, low }), mv4.load()]); ctx.engine = engine; mv4.setEngine(engine); ctx.low = low; await engine.loadStates(['day', 'golden', 'evening']);
    ctx.studioEnv = skyKit.roomEnv(); ctx.materialsV4 = mv4; draco.dispose();
    setProgress(0.7, 'Skládání pater…'); await new Promise((r) => setTimeout(r));
    const root = shell.scene; root.updateMatrixWorld(true); mv4.upgradeScene(root); root.traverse((o) => { if (o.isMesh) for (const k of ['map', 'normalMap']) { const t = o.material[k]; if (t) t.anisotropy = ANISO; } });
    if (low) thinGarden(root); fixShell(root, mv4.manifest); const part = (n) => root.getObjectByName(n), tree = (...names) => { const p = names.map(part).filter((o) => o && o.isMesh); p.leafy = /Tree_?0/.test(names[0]); return p; };
    const protos = [tree('Terrain_Tree08_Boughs', 'Terrain_Tree08_Trunk'), tree('Terrain_Tree09_Boughs', 'Terrain_Tree09_Trunk'), tree('Terrain_Tree12_Boughs', 'Terrain_Tree12_Trunk'), tree('Terrain_Tree00_Leaves', 'Terrain_Tree00_Trunk'), tree('Terrain_Tree02_Leaves', 'Terrain_Tree02_Trunk')];
    const sources = []; root.traverse((o) => { if (o.isMesh) sources.push(o); });
    ctx.shadows = createShadows({ renderer, sun, sources });
    const hills = skyKit.buildHills(mv4.sets.leafy_grass && (() => { const t = mv4.sets.leafy_grass.albedo.clone(); t.needsUpdate = true; return t; })()), forest = skyKit.buildForest(protos); scene.add(hills); if (forest) scene.add(forest);
    ctx.cutaway = createCutaway(ctx, root);
    for (const g of ['f1', 'f2', 'garage', 'kut', 'spine', 'stairGlass', 'upper1', 'upper2', 'garRoof']) mv4.probeTree(ctx.cutaway.groups[g]); for (const g of ['exterior', 'balcony', 'roof', 'sk', 'skRoof', 'skStair']) mv4.gardenTree(ctx.cutaway.groups[g]);
    setProgress(0.8, 'Zahrada a osvětlení…'); await new Promise((r) => setTimeout(r));
    ctx.grass = createGrass({ cutaway: ctx.cutaway, low }); composePatch(ctx.cutaway.lawn.material, { lawn: ctx.grass.lawnPatch });
    ctx.lighting = createLighting(ctx); ctx.mirrors = createMirrors({ cutaway: ctx.cutaway, low }); ctx.fx = buildEffects(ctx);
    for (const o of [ctx.grass.group, ctx.lighting.halo, ctx.fx.irrigation.spray]) ctx.mirrors.hideInReflection(o); if (forest) ctx.mirrors.hideInReflection(forest);
    studio = ctx.studio = createStudio({ scene, renderer, camera, sky: skyKit.sky, hideInStudio: [hills, forest].filter(Boolean) }); resize();
    ctx.cutaway.on((ev) => { lodKey = ''; if (ev === 'start') return; if (ev === 'end') { { const b = ctx.cutaway.room && focusBox; studio.setMode(ctx.cutaway.floor, !ctx.cutaway.cutawayEnabled, b ? [b.min.x, b.max.x, b.min.z, b.max.z, b.min.y] : null); } ctx.shadows.setYard(!studio.active); applyTime(); if (Math.abs(ratio * fine() - drawn) > 0.01) resize(); } markShadows(); });
    ctx.devices = createDevices(ctx); ctx.ui = createUI(ctx);
    setProgress(0.92, 'Poslední úpravy…'); setPreset('day', true); showFloor(Q.get('floor') || 'both', { instant: true }); applyTime(true);
    ctx.cutaway.update(0.016, camera, controls.target); ctx.lighting.update(0, camera, controls.target, true); await ctx.lighting.mixed; renderer.compile(scene, camera);
    running = true; markShadows(); setProgress(1, 'Vítejte v chytrém domě.'); setTimeout(() => $('#loader').classList.add('is-done'), 250); setTimeout(() => { $('#loader').hidden = true; }, 1200); setTimeout(() => engine.preload(), 2500);
  } catch (e) { console.error(e); $('#loaderText').textContent = 'Chyba načítání: ' + ((e && e.message) || e); }
}
requestAnimationFrame(frame); boot();
