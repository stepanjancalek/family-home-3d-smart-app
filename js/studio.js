// studio.js — Studio Diorama mode (both floors / 1NP / 2NP / Garage): warm taupe table, crisp sun shadow + tight contact shadow, bevelled walnut plinth.
import * as THREE from 'three';
import { LIGHT } from './materials_v4.js';
import { isOutdoor } from './cutaway.js';

// --- Exact inverse of three's ACESFilmicToneMapping: display-linear target -> scene value, so backdrop and section caps land on their hex at any exposure ---
const inv3 = (m) => { const [a, b, c, d, e, f, g, h, i] = m, D = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g); return [(e * i - f * h) / D, (c * h - b * i) / D, (b * f - c * e) / D, (f * g - d * i) / D, (a * i - c * g) / D, (c * d - a * f) / D, (d * h - e * g) / D, (b * g - a * h) / D, (a * e - b * d) / D]; };
const mul3 = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const ACES_IN_INV = inv3([0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777]), ACES_OUT_INV = inv3([1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602]);
export function toneInverse(target, exposure = 1) {
  const y = mul3(ACES_OUT_INV, target).map((v) => {   // (v^2 + a v - b) / (c v^2 + d v + e) = y  ->  quadratic in v
    const t = Math.min(0.96, Math.max(0, v)), A = 1 - 0.983729 * t, B = 0.0245786 - 0.4329510 * t, C = -0.000090537 - 0.238081 * t; return (-B + Math.sqrt(Math.max(0, B * B - 4 * A * C))) / (2 * A);
  });
  return mul3(ACES_IN_INV, y).map((v) => (Math.max(0, v) * 0.6) / exposure);
}
const srgb2lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }; // THREE.Color.set(hex) is already sRGB -> linear

export const STUDIO_THEMES = {
  warm: { label: 'Teplé', center: 0xd8d0c7, mid: 0xc9c1b7, edge: 0xaaa298, shadow: 1, sun: 0.30, cap: 0xe8e5e0 },
  dusk: { label: 'Večerní', center: 0x3a3a48, mid: 0x2b2c39, edge: 0x191a23, shadow: 0.75, sun: 0.12, cap: 0x8b8580 },   // warm-indigo twilight table — evening / movie presets
  slate: { label: 'Břidlice', center: 0x565b66, mid: 0x444954, edge: 0x2b2f38, shadow: 0.8, sun: 0.30, cap: 0xe8e5e0 },
};

export function createStudio({ scene, renderer, camera, sky, hideInStudio = [] }) {
  let theme = 'warm', night = false;
  const cur = () => (night ? 'dusk' : theme);
  let mix = 0, mixTarget = 0, active = false;
  let exposure = 1, sunK = 1;

  const uni = {
    uCenter: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() }, uEdge: { value: new THREE.Vector3() },
    uRes: { value: new THREE.Vector2(1280, 800) }, uAlpha: { value: 0 },
  };
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: uni, depthWrite: false, depthTest: true, transparent: true, fog: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 1.0, 1.0); }',
    fragmentShader: `uniform vec3 uCenter, uMid, uEdge; uniform vec2 uRes; uniform float uAlpha;
      void main(){ vec2 p = gl_FragCoord.xy / uRes; vec2 q = (p - vec2(0.5, 0.56)) * vec2(1.0, 0.82);
        float d = length(q) / 0.62; vec3 c = mix(uCenter, uMid, smoothstep(0.0, 0.55, d)); c = mix(c, uEdge, smoothstep(0.55, 1.25, d));
        c *= 1.0 - 0.05 * (1.0 - p.y); gl_FragColor = vec4(c, uAlpha); }`,
  }));
  backdrop.frustumCulled = false; backdrop.renderOrder = -20; backdrop.name = 'StudioCyclorama'; backdrop.visible = false;
  scene.add(backdrop);

  function paintBackdrop() {
    const t = STUDIO_THEMES[cur()];
    for (const [k, h] of [['uCenter', t.center], ['uMid', t.mid], ['uEdge', t.edge]]) {
      // target = display-linear colour of the sRGB hex; solve for the pre-tonemap value at the current exposure
      uni[k].value.set(...toneInverse(srgb2lin(h), exposure));
    }
    shadowMat.opacity = t.shadow; catcher.material.opacity = t.sun * sunK;
    LIGHT.uCapColor.value.setRGB(...toneInverse(srgb2lin(t.cap), exposure), THREE.LinearSRGBColorSpace);
  }

  // ambient contact shadow: 1024² procedural rounded-rect falloff in metres from the plinth edge — 0.55 at the edge -> 0 at 0.9 m
  const SH_M = 0.9, SH_COL = 0x2a231c;
  const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const shAlpha = (d) => (d <= 0 ? 0.55 : 0.55 * Math.pow(1 - smooth(d / SH_M), 1.6));
  const shTexCache = new Map();
  function shadowTex(fw, fd) {
    const key = fw + 'x' + fd; if (shTexCache.has(key)) return shTexCache.get(key);
    const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'), img = g.createImageData(N, N), W = fw + 2 * SH_M, D = fd + 2 * SH_M, R = Math.min(0.2, fw / 2, fd / 2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * W, z = ((j + 0.5) / N - 0.5) * D;
      const qx = Math.abs(x) - (fw / 2 - R), qz = Math.abs(z) - (fd / 2 - R);
      const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - R;   // signed distance to the rounded rect (m)
      const o = (j * N + i) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(255 * shAlpha(d));
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; shTexCache.set(key, t); return t;
  }
  const shadowMat = new THREE.MeshBasicMaterial({ color: SH_COL, transparent: true, opacity: 1, depthWrite: false, fog: false });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat);
  shadowPlane.name = 'StudioContactShadow'; shadowPlane.renderOrder = -1; shadowPlane.visible = false;
  scene.add(shadowPlane);
  // sun shadow catcher: the directional PCF shadow of the house falls on the studio table (invisible except for the shadow itself)
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.42, color: 0x2a231c, depthWrite: false }));
  catcher.name = 'StudioShadowCatcher'; catcher.receiveShadow = true; catcher.renderOrder = -4; catcher.visible = false;
  scene.add(catcher);
  // ---------------------------------------------------------------- walnut maquette plinth
  // Bevelled walnut board under each diorama + a plaster massing block under the raised great room.
  // blocks: [x0, x1, y0, y1, z0, z1]; board: [x0, x1, z0, z1, top y] of the house footprint, the board overhangs it by BOARD_M.
  const BOARD_M = 0.55, BEVEL = 0.03;
  // t = board thickness; pit = plan opening for the sunken boiler pit of the 1PP (floor -1.67, below the top of the board)
  const PIT = [0.46, 1.82, 1.93, 5.27], T_BASE = 0.36, T_FLOOR = 0.22;
  const BASES = {
    '1NP': { blocks: [[-5.74, -0.125, -1.46, -0.185, -5.77, 6.02]], board: [-5.74, 6.31, -5.77, 7.68, -1.46], t: T_BASE, pit: PIT },
    both: { blocks: [[-5.74, -0.125, -1.46, -0.185, -5.77, 6.02]], board: [-5.74, 6.31, -5.77, 7.68, -1.46], t: T_BASE, pit: PIT },   // the basement storey itself carries the 2NP
    '2NP': { blocks: [[-1.945, -0.105, 1.375, 2.698, 1.36, 6.04]], board: [-1.96, 6.05, -5.75, 6.05, 1.375], t: T_FLOOR, well: [0.02, 2.53, -0.98, 1.53] },   // block = carries the raised kutloch, well = open stairwell
    garage: { blocks: [], board: [-0.14, 6.31, -5.77, 7.68, -1.46], t: T_BASE, pit: PIT },
  };
  function walnutTexture() {   // 1 tile = 2 m, planks run along X; mean colour #6f5138
    const W = 1024, cv = document.createElement('canvas'); cv.width = cv.height = W; const g = cv.getContext('2d');
    let sd = 5; const r = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    const P = 128;   // 25 cm planks
    for (let y = 0; y < W; y += P) {
      const l = 0.88 + r() * 0.24; g.fillStyle = `rgb(${111 * l | 0},${81 * l | 0},${56 * l | 0})`; g.fillRect(0, y, W, P);
      for (let i = 0; i < 46; i++) {
        const yy = y + r() * P, a = (r() - 0.5) * 9, dark = r() < 0.62;
        g.strokeStyle = dark ? '#3a2616' : '#a07a55'; g.globalAlpha = 0.05 + r() * 0.16; g.lineWidth = 0.6 + r() * 2.6;
        g.beginPath(); g.moveTo(0, yy); g.bezierCurveTo(W * 0.3, yy + a, W * 0.7, yy - a, W, yy); g.stroke();   // starts and ends at yy -> tiles in X
      }
      g.globalAlpha = 0.5; g.fillStyle = '#2b1b10'; g.fillRect(0, y, W, 1.5); g.globalAlpha = 1;
    }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.5, 0.5); t.anisotropy = 8; return t;
  }
  const baseMat = new THREE.MeshStandardMaterial({ name: 'Maquette_Plaster', color: 0xc6b7a3, roughness: 0.9, metalness: 0 });
  const walnutMat = new THREE.MeshStandardMaterial({ name: 'Maquette_Walnut', map: walnutTexture(), roughness: 0.5, metalness: 0, envMapIntensity: 0.6 });
  const wellMat = new THREE.MeshStandardMaterial({ name: 'Maquette_Well', color: 0x3f362e, roughness: 1, metalness: 0, envMapIntensity: 0.3, side: THREE.BackSide });
  function bevelledBoard(x0, x1, z0, z1, yTop, well, T) {
    const sh = new THREE.Shape(), w = x1 - x0, d = z1 - z0, r = 0.06;   // y of the shape = -z after the rotation
    sh.moveTo(r, 0); sh.lineTo(w - r, 0); sh.quadraticCurveTo(w, 0, w, r); sh.lineTo(w, d - r); sh.quadraticCurveTo(w, d, w - r, d);
    sh.lineTo(r, d); sh.quadraticCurveTo(0, d, 0, d - r); sh.lineTo(0, r); sh.quadraticCurveTo(0, 0, r, 0);
    if (well) { const [a, b, c, e] = [well[0] - x0, well[1] - x0, well[2] - z0, well[3] - z0], h = new THREE.Path(); h.moveTo(a, c); h.lineTo(a, e); h.lineTo(b, e); h.lineTo(b, c); h.closePath(); sh.holes.push(h); }
    const g = new THREE.ExtrudeGeometry(sh, { depth: T - 2 * BEVEL, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelOffset: -BEVEL, bevelSegments: 4, curveSegments: 6 });
    g.rotateX(Math.PI / 2); g.translate(x0, yTop - BEVEL, z0);          // the extrusion points down; top face at yTop
    return g;
  }
  const bases = {};
  for (const [k, B] of Object.entries(BASES)) {
    const grp = new THREE.Group(); grp.name = `Maquette_${k}`; grp.visible = false;
    for (const [x0, x1, y0, y1, z0, z1] of B.blocks) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), baseMat);
      m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); m.receiveShadow = true; m.castShadow = true; grp.add(m);
    }
    const [x0, x1, z0, z1, y] = B.board;
    const board = new THREE.Mesh(bevelledBoard(x0 - BOARD_M, x1 + BOARD_M, z0 - BOARD_M, z1 + BOARD_M, y, B.well || B.pit, B.t), walnutMat);
    board.receiveShadow = true; board.castShadow = true; board.name = `MaquetteBoard_${k}`; grp.add(board);
    if (B.well) {   // dark taupe stairwell instead of the board showing through as a floor
      const [a, b, c, d] = B.well, hgt = 1.38 - (y - B.t) - 0.004;
      const well = new THREE.Mesh(new THREE.BoxGeometry(b - a, hgt, d - c), wellMat); well.position.set((a + b) / 2, 1.38 - hgt / 2, (c + d) / 2); well.receiveShadow = true;
      well.geometry.setIndex([...well.geometry.index.array].filter((_, i) => i < 12 || i >= 18));   // open top (+Y face removed)
      well.name = 'StairWell'; grp.add(well);
    }
    scene.add(grp); bases[k] = grp;
  }
  function setMode(floor, full = false) {      // full = interior view of the uncut house: the real garden, no table
    active = !isOutdoor(floor) && !full;
    mixTarget = active ? 1 : 0;
    const key = floor === 'garage' ? 'garage' : floor;
    const b = BASES[key];
    if (b) {
      const [x0, x1, z0, z1, top] = b.board, w = x1 - x0 + 2 * BOARD_M, d = z1 - z0 + 2 * BOARD_M, y = top - b.t;
      shadowPlane.position.set((x0 + x1) / 2, y - 0.004, (z0 + z1) / 2); shadowPlane.scale.set(w + 2 * SH_M, 1, d + 2 * SH_M);
      shadowMat.map = shadowTex(+w.toFixed(2), +d.toFixed(2)); shadowMat.needsUpdate = true;
      catcher.position.set((x0 + x1) / 2, y - 0.008, (z0 + z1) / 2);
    }
    shadowPlane.visible = catcher.visible = active;
    for (const [k, g] of Object.entries(bases)) g.visible = active && k === key;
    for (const o of hideInStudio) o.visible = !active;
  }
  function setTheme(t) { if (!STUDIO_THEMES[t] || t === 'dusk') return; theme = t; paintBackdrop(); }
  function setNight(on) { if (night === !!on) return; night = !!on; paintBackdrop(); }
  function setSunShadow(k) { sunK = Math.min(1, Math.max(0, k)); catcher.material.opacity = STUDIO_THEMES[cur()].sun * sunK; }
  function setExposure(e) { if (Math.abs(e - exposure) > 0.004) { exposure = e; paintBackdrop(); } }
  function resize(w, h) { uni.uRes.value.set(w, h); }
  function update(dt) {
    if (mix !== mixTarget) { mix += Math.sign(mixTarget - mix) * Math.min(Math.abs(mixTarget - mix), dt / 0.45); }
    const e = mix * mix * (3 - 2 * mix);
    uni.uAlpha.value = e;
    backdrop.visible = mix > 0.001;
    sky.visible = mix < 0.999;
  }
  paintBackdrop();
  return { setMode, setTheme, setNight, setSunShadow, setExposure, resize, update, get theme() { return theme; }, get active() { return active; }, get mix() { return mix; }, backdrop, shadowPlane, STUDIO_THEMES };
}
