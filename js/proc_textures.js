// proc_textures.js — small procedural canvas textures (generated at load, zero network cost):
// tartan throw, black-and-white duvet print, alpha foliage cards (spruce / pine / larch / thuja / grass), leaf blades,
// and a leafy "clump" albedo + normal pair for sculpted shrub / hedge / niwaki mounds.
import * as THREE from 'three';

let seed = 1234567;
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function tex(c, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- woven tartan (sage / forest / cream) — ref_31 throw
export function plaidTexture() {
  const N = 512, [c, g] = cv(N, N);
  g.fillStyle = '#6f8a5a'; g.fillRect(0, 0, N, N);
  const bands = [[0, 70, '#3f5a35', 0.95], [96, 18, '#e9e1cf', 0.85], [150, 46, '#2f4429', 0.9], [230, 10, '#c9a25a', 0.8], [300, 70, '#3f5a35', 0.95], [400, 18, '#e9e1cf', 0.85], [450, 30, '#2f4429', 0.9]];
  g.globalCompositeOperation = 'multiply';
  for (const [o, w, col, a] of bands) { g.globalAlpha = a * 0.65; g.fillStyle = col; g.fillRect(o, 0, w, N); g.fillRect(0, o, N, w); }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  for (const [o, w, col] of bands) if (col === '#e9e1cf' || col === '#c9a25a') { g.globalAlpha = 0.55; g.fillStyle = col; g.fillRect(o, 0, w, N); g.fillRect(0, o, N, w); }
  g.globalAlpha = 0.18; // twill diagonal
  for (let i = -N; i < N; i += 4) { g.strokeStyle = i % 8 ? '#000' : '#fff'; g.beginPath(); g.moveTo(i, 0); g.lineTo(i + N, N); g.stroke(); }
  g.globalAlpha = 1;
  return tex(c);
}

// ---------------------------------------------------------------- graphic black / white duvet print (study bed)
export function bwPatternTexture() {
  const N = 512, [c, g] = cv(N, N);
  g.fillStyle = '#efede8'; g.fillRect(0, 0, N, N);
  g.strokeStyle = '#26262a'; g.lineCap = 'round';
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
    const x = i * 64 + 32, y = j * 64 + 32, k = (i + j) % 3;
    g.lineWidth = 5;
    if (k === 0) { g.beginPath(); g.arc(x, y, 18, 0, Math.PI * 2); g.stroke(); }
    else if (k === 1) { g.beginPath(); g.moveTo(x - 20, y + 14); g.lineTo(x, y - 18); g.lineTo(x + 20, y + 14); g.stroke(); }
    else { g.fillStyle = '#26262a'; g.fillRect(x - 6, y - 6, 12, 12); }
  }
  return tex(c);
}

// ---------------------------------------------------------------- alpha foliage cards. Card UV: u 0..1 across, v 0..1 base -> tip.
// Canvas Y is flipped by CanvasTexture (flipY) -> canvas bottom = v 0 = card base.
export function foliageCardTexture(kind) {
  const W = 256, H = 512, [c, g] = cv(W, H);
  g.clearRect(0, 0, W, H);
  const P = {
    spruce: { n: 120, len: [20, 34], ang: 0.95, w: 3.2, col: [168, 196, 196], spread: 0.48, stem: '#5d5145' },
    pine: { n: 80, len: [40, 70], ang: 0.55, w: 2.6, col: [222, 214, 150], spread: 0.5, stem: '#6b5a43' },
    larch: { n: 150, len: [18, 30], ang: 1.25, w: 2.0, col: [170, 196, 140], spread: 0.5, stem: '#5a4b3b', droop: true },
    thuja: { n: 70, len: [26, 46], ang: 0.75, w: 7.5, col: [150, 186, 120], spread: 0.5, stem: '#58502f', scale: true },
    grass: null,
  }[kind];
  if (!P) { // ornamental grass: 28 thin arching blades from the base
    for (let i = 0; i < 28; i++) {
      const x0 = W * (0.35 + 0.3 * rnd()), bend = (rnd() - 0.5) * W * 0.9, h = H * (0.6 + 0.4 * rnd());
      const l = 175 + 50 * rnd(); g.strokeStyle = `rgb(${l},${l - 12},${l - 60})`; g.lineWidth = 3 + 3 * rnd();
      g.beginPath(); g.moveTo(x0, H); g.quadraticCurveTo(x0 + bend * 0.2, H - h * 0.6, x0 + bend, H - h); g.stroke();
    }
    for (let i = 0; i < 9; i++) { // airy plumes
      const x = W * (0.2 + 0.6 * rnd()), y = H * (0.05 + 0.2 * rnd()); g.fillStyle = 'rgba(236,224,188,0.9)';
      for (let k = 0; k < 40; k++) { g.beginPath(); g.arc(x + (rnd() - 0.5) * 30, y + rnd() * 70, 1.6, 0, 6.28); g.fill(); }
    }
    return tex(c, { repeat: false });
  }
  const cx = W / 2;
  g.lineCap = 'round';
  // main stem
  g.strokeStyle = P.stem; g.lineWidth = 6;
  g.beginPath(); g.moveTo(cx, H); g.lineTo(cx, H * 0.03); g.stroke();
  for (let i = 0; i < P.n; i++) {
    const t = rnd(), y = H * (1 - t * 0.97);
    const side = rnd() < 0.5 ? -1 : 1;
    const taper = 1 - 0.75 * t;                                // shorter needles toward the tip
    const L = (P.len[0] + (P.len[1] - P.len[0]) * rnd()) * (0.5 + taper) * (W / 256);
    const reach = Math.min(1, P.spread * W * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.15 + t))) / L);
    const a = side * (P.ang + (rnd() - 0.5) * 0.35);
    const x0 = cx + side * rnd() * 8, l = 0.72 + 0.4 * rnd();
    const [r, gg, b] = P.col.map((v) => Math.min(255, Math.round(v * l)));
    g.strokeStyle = `rgb(${r},${gg},${b})`; g.lineWidth = P.w * (0.8 + 0.5 * rnd());
    const dx = Math.sin(a) * L * reach * 1.4, dy = -Math.cos(a) * L * (P.droop ? -0.25 : 1);
    if (P.scale) { // thuja: flat scale-leaf sprays — fan of short lobes
      g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + dx, y + dy); g.stroke();
      for (let k = 0; k < 4; k++) { const f = 0.3 + k * 0.18; g.lineWidth = P.w * 0.6; g.beginPath(); g.moveTo(x0 + dx * f, y + dy * f); g.lineTo(x0 + dx * f + side * 10, y + dy * f - 14); g.stroke(); }
    } else { g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + dx, y + dy); g.stroke(); }
  }
  return tex(c, { repeat: false });
}

// ---------------------------------------------------------------- solid leaf blades (planter canes, snake plants): midrib + veins
export function leafTexture(base = [92, 140, 60]) {
  const W = 128, H = 256, [c, g] = cv(W, H);
  const grd = g.createLinearGradient(0, 0, W, 0);
  const s = (k) => `rgb(${base.map((v) => Math.round(Math.min(255, v * k))).join(',')})`;
  grd.addColorStop(0, s(0.78)); grd.addColorStop(0.45, s(1.05)); grd.addColorStop(0.5, s(1.35)); grd.addColorStop(0.55, s(1.05)); grd.addColorStop(1, s(0.78));
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.strokeStyle = s(1.18); g.globalAlpha = 0.35; g.lineWidth = 1.4;
  for (let y = 10; y < H; y += 12) { g.beginPath(); g.moveTo(W / 2, y); g.lineTo(4, y - 18); g.moveTo(W / 2, y); g.lineTo(W - 4, y - 18); g.stroke(); }
  g.globalAlpha = 1;
  return tex(c, { repeat: false });
}

// ---------------------------------------------------------------- leafy clump (albedo luminance + tangent normal) for mounds / hedges
export function clumpTextures() {
  const N = 512, [c, g] = cv(N, N), h = new Float32Array(N * N);
  g.fillStyle = '#5b5b5b'; g.fillRect(0, 0, N, N);
  const img = g.getImageData(0, 0, N, N), d = img.data;
  // splat ~2600 small leaf discs (wrapping) into a height field; albedo darkens into the gaps
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * N, y = rnd() * N, r = 4 + rnd() * 7, hh = 0.5 + 0.5 * rnd();
    for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) {
      const q = 1 - (xx * xx + yy * yy) / (r * r); if (q <= 0) continue;
      const px = ((Math.floor(x + xx) % N) + N) % N, py = ((Math.floor(y + yy) % N) + N) % N, k = py * N + px;
      h[k] = Math.max(h[k], hh * Math.sqrt(q));
    }
  }
  for (let k = 0; k < N * N; k++) { const v = Math.round(255 * (0.32 + 0.78 * h[k])); d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = Math.min(255, v); d[k * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  const [cn, gn] = cv(N, N), ni = gn.createImageData(N, N), nd = ni.data;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const hx = h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)], hy = h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x];
    const nx = -hx * 2.2, ny = hy * 2.2, nz = 1, l = Math.hypot(nx, ny, nz), o = (y * N + x) * 4;
    nd[o] = Math.round(127.5 + 127.5 * nx / l); nd[o + 1] = Math.round(127.5 + 127.5 * ny / l); nd[o + 2] = Math.round(127.5 + 127.5 * nz / l); nd[o + 3] = 255;
  }
  gn.putImageData(ni, 0, 0);
  return { albedo: tex(c), normal: tex(cn, { srgb: false }) };
}
