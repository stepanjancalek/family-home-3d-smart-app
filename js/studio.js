// studio.js — Studio Diorama Cutaway mode (1NP / 2NP / Garage): seamless cyclorama backdrop, soft contact shadow, slab-edge frame.
import * as THREE from 'three';

// --- Inverse of three's ACESFilmicToneMapping so the backdrop lands on the exact #ece7df / #2b303a after OutputPass ----------------
const IN = [[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]];
const OUT = [[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]];
const mul = (M, v) => [M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2], M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2], M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2]];
function acesFwd(c, exposure) {
  let v = mul(IN, c.map((x) => (x * exposure) / 0.6));
  v = v.map((x) => { const a = x * (x + 0.0245786) - 0.000090537, b = x * (0.983729 * x + 0.432951) + 0.238081; return a / b; });
  return mul(OUT, v).map((x) => Math.min(1, Math.max(0, x)));
}
function acesInverse(target, exposure) {
  let x = target.map((t) => t * 1.4);
  for (let it = 0; it < 24; it++) {
    const f = acesFwd(x, exposure), e = f.map((v, i) => v - target[i]);
    if (Math.max(...e.map(Math.abs)) < 1e-5) break;
    const J = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], h = 1e-4;
    for (let j = 0; j < 3; j++) { const xp = x.slice(); xp[j] += h; const fp = acesFwd(xp, exposure); for (let i = 0; i < 3; i++) J[i][j] = (fp[i] - f[i]) / h; }
    // solve J d = e (3x3 Cramer)
    const det = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(J); if (Math.abs(D) < 1e-9) break;
    const d = [0, 1, 2].map((k) => { const m = J.map((row, i) => row.map((v, j) => (j === k ? e[i] : v))); return det(m) / D; });
    x = x.map((v, i) => Math.max(0.001, v - d[i]));
  }
  return x;
}
const srgb2lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }; // THREE.Color.set(hex) is already sRGB -> linear

export const STUDIO_THEMES = {
  warm: { label: 'Warm Studio', center: 0xf3eee6, mid: 0xece7df, edge: 0xd6cdbf, shadow: 0.62 },
  dusk: { label: 'Dusk Studio', center: 0x1d2740, mid: 0x161e2e, edge: 0x0c111b, shadow: 0.5 },   // deep twilight indigo (#161e2e) — evening / dinner presets
  slate: { label: 'Slate Studio', center: 0x3b4150, mid: 0x2b303a, edge: 0x1b1e25, shadow: 0.55 },
};

export function createStudio({ scene, renderer, camera, sky, hideInStudio = [], skyEnv, studioEnv, cutaway }) {
  let theme = 'warm', night = false;
  const cur = () => (night ? 'dusk' : theme);
  let mix = 0, mixTarget = 0, active = false;
  let exposure = 1;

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
      uni[k].value.set(...acesInverse(srgb2lin(h), exposure));
    }
    shadowMat.color.setHex(cur() === 'warm' ? SH_COL : 0x000000); shadowMat.opacity = cur() === 'warm' ? 1 : t.shadow; if (typeof catcher !== 'undefined') catcher.material.opacity = night ? 0.1 : 0.18;
  }

  // soft ambient contact shadow: high-res (1024²) procedural rounded-rect multi-stop Gaussian falloff in metres from the footprint edge —
  // alpha 0.46 under the footprint -> 0.18 at 1.0 m outside -> 0.0 at 2.2 m outside (warm charcoal-taupe), one texture per footprint
  const SH_M = 2.2, SH_COL = 0x3b342c;
  const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const shAlpha = (d) => (d <= 0 ? 0.46 : d <= 1 ? 0.46 + (0.18 - 0.46) * smooth(d) : 0.18 * (1 - smooth((d - 1) / (SH_M - 1))));
  const shTexCache = new Map();
  function shadowTex(fw, fd) {
    const key = fw + 'x' + fd; if (shTexCache.has(key)) return shTexCache.get(key);
    const N = 1024, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const g = cv.getContext('2d'), img = g.createImageData(N, N), W = fw + 2 * SH_M, D = fd + 2 * SH_M, R = Math.min(0.9, fw / 2, fd / 2);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = ((i + 0.5) / N - 0.5) * W, z = ((j + 0.5) / N - 0.5) * D;
      const qx = Math.abs(x) - (fw / 2 - R), qz = Math.abs(z) - (fd / 2 - R);
      const d = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - R;   // signed distance to the rounded rect (m)
      const o = (j * N + i) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(255 * shAlpha(d));
    }
    g.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; shTexCache.set(key, t); return t;
  }
  const shadowMat = new THREE.MeshBasicMaterial({ color: SH_COL, transparent: true, opacity: 1, depthWrite: false, fog: false, toneMapped: false });
  const shadowPlane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), shadowMat);
  shadowPlane.name = 'StudioContactShadow'; shadowPlane.renderOrder = -1; shadowPlane.visible = false;
  scene.add(shadowPlane);
  // sun shadow catcher: the directional PCF shadow of the house falls on the studio table (invisible except for the shadow itself)
  const catcher = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.18, color: 0x3b3127, depthWrite: false }));
  catcher.name = 'StudioShadowCatcher'; catcher.receiveShadow = true; catcher.renderOrder = -4; catcher.visible = false;
  scene.add(catcher);
  // [center x, center z, house FOOTPRINT size x, size z, y] — the shadow plane extends 2.2 m beyond the footprint on every side
  const SHADOW = {
    '1NP': [0.1, 0.25, 14.1, 15.1, -1.37],   // under the lowest slab (garage, Y -1.2) so the whole block sits on the table; -0.02 would be buried inside the house
    '2NP': [2.85, 1.2, 5.6, 13.1, 1.36],
    garage: [2.9, 0.25, 7.1, 13.1, -1.37],
  };

  // crisp framed floor-slab edge (dark charcoal outline of each slab)
  const edgeMat = new THREE.LineBasicMaterial({ color: 0x22242a });
  function addSlabEdges(shell) {
    const jobs = [['Floor_1NP_Trim', cutaway.groups.f1], ['Floor_2NP_Trim', cutaway.groups.f2], ['Garage_Floor', cutaway.groups.garage]];
    shell.updateMatrixWorld(true);
    for (const [name, parent] of jobs) {
      const m = shell.getObjectByName(name); if (!m) continue;
      const eg = new THREE.EdgesGeometry(m.geometry, 25); eg.applyMatrix4(m.matrixWorld);
      const ls = new THREE.LineSegments(eg, edgeMat); ls.name = `SlabEdge_${name}`; ls.userData.studioOnly = true; ls.visible = false;
      parent.add(ls); edges.push(ls);
    }
  }
  const edges = [];

  function setMode(floor) {
    active = floor !== 'ext';
    mixTarget = active ? 1 : 0;
    const key = floor === 'garage' ? 'garage' : floor;
    const s = SHADOW[key];
    if (s) { shadowPlane.position.set(s[0], s[4], s[1]); shadowPlane.scale.set(s[2] + 2 * SH_M, 1, s[3] + 2 * SH_M); shadowMat.map = shadowTex(s[2], s[3]); shadowMat.needsUpdate = true; }
    shadowPlane.visible = active; catcher.visible = active; if (s) catcher.position.set(s[0], s[4] - 0.005, s[1]);
    edges.forEach((e) => { e.visible = active; });
    for (const o of hideInStudio) o.visible = !active;
    scene.environment = active ? studioEnv : skyEnv;
  }
  function setTheme(t) { if (!STUDIO_THEMES[t] || t === 'dusk') return; theme = t; paintBackdrop(); }
  function setNight(on) { if (night === !!on) return; night = !!on; paintBackdrop(); }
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
  return { setMode, setTheme, setNight, setExposure, resize, update, addSlabEdges, get theme() { return theme; }, get active() { return active; }, get mix() { return mix; }, backdrop, shadowPlane, STUDIO_THEMES };
}
