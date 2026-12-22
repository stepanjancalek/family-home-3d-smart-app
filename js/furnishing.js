// furnishing.js — branded GLB placement + procedural cabinetry / beds / fixtures at real-world scale.
// Static procedural pieces are baked per room into a handful of draw calls (merged by material).
import * as THREE from 'three';

const PI = Math.PI;
const Y_2NP = 1.50;

export async function buildFurnishing(ctx, onProgress = () => {}) {
  const { util, cutaway } = ctx;
  const G = cutaway.groups;
  const fx = { lights: {}, groups: G, handles: {} };

  // ---------------------------------------------------------------- textures & materials
  const cv = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c; };
  const rng = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const woodTex = (base, dark, seed) => util.makeCanvasTexture(cv(256, 256, (g, w, h) => {
    const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) { g.strokeStyle = dark; g.globalAlpha = 0.05 + r() * 0.14; g.lineWidth = 0.6 + r() * 2.2; const x = r() * w; g.beginPath(); g.moveTo(x, 0); g.bezierCurveTo(x + r() * 14 - 7, h * 0.3, x + r() * 14 - 7, h * 0.7, x + r() * 10 - 5, h); g.stroke(); }
    g.globalAlpha = 1;
  }));
  const weaveTex = (c1, c2) => { const t = util.makeCanvasTexture(cv(128, 128, (g, w, h) => { g.fillStyle = c1; g.fillRect(0, 0, w, h); g.strokeStyle = c2; g.lineWidth = 1.2; for (let i = 0; i < w; i += 4) { g.globalAlpha = 0.35; g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke(); } })); t.repeat.set(4, 4); return t; };
  const artTex = (seed, inv) => util.makeCanvasTexture(cv(256, 340, (g, w, h) => {
    const r = rng(seed); g.fillStyle = inv ? '#161616' : '#f1eee8'; g.fillRect(0, 0, w, h); g.fillStyle = inv ? '#f1eee8' : '#161616';
    for (let i = 0; i < 6; i++) { g.globalAlpha = 0.25 + r() * 0.7; g.beginPath(); g.arc(r() * w, r() * h, 20 + r() * 80, 0, PI * 2); if (i % 2) g.fill(); else { g.lineWidth = 3 + r() * 8; g.strokeStyle = g.fillStyle; g.stroke(); } }
    g.globalAlpha = 1; g.fillRect(w * 0.1, h * (0.55 + r() * 0.3), w * 0.8, 5);
  }));
  const screenTex = util.makeCanvasTexture(cv(256, 144, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0e2a5c'); gr.addColorStop(0.5, '#6b2c8f'); gr.addColorStop(1, '#f08a3c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(w * (0.15 + i * 0.18), h * 0.7, 40, 14 + i * 3, 0, 0, PI * 2); g.fill(); }
  }));
  const glowTex = util.makeCanvasTexture(cv(128, 128, (g, w) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.45)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }), false);
  glowTex.wrapS = glowTex.wrapT = THREE.ClampToEdgeWrapping;
  const flameTex = util.makeCanvasTexture(cv(64, 128, (g) => { const gr = g.createRadialGradient(32, 90, 2, 32, 80, 56); gr.addColorStop(0, 'rgba(255,240,170,1)'); gr.addColorStop(0.35, 'rgba(255,150,40,0.85)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(60, 60, 64, 100, 32, 126); g.bezierCurveTo(0, 100, 4, 60, 32, 2); g.fill(); }), false);
  flameTex.wrapS = flameTex.wrapT = THREE.ClampToEdgeWrapping;

  const std = (o) => new THREE.MeshStandardMaterial(o);
  const P = {
    oak: std({ map: woodTex('#c79a63', '#7d5630', 11), roughness: 0.55 }),
    walnut: std({ map: woodTex('#5a3a24', '#2a170c', 21), roughness: 0.5 }),
    cherry: std({ map: woodTex('#8a3f27', '#4a1b0e', 31), roughness: 0.48 }),
    teak: std({ map: woodTex('#a8703a', '#6b4018', 41), roughness: 0.6 }),
    white: std({ color: 0xf2f1ee, roughness: 0.28 }),
    counter: std({ color: 0xf6f6f4, roughness: 0.18, metalness: 0.02 }),
    ceramic: std({ color: 0xffffff, roughness: 0.12 }),
    steel: std({ color: 0xc3c6ca, roughness: 0.28, metalness: 0.85 }),
    black: std({ color: 0x131315, roughness: 0.45, metalness: 0.3 }),
    charcoal: std({ color: 0x2a2a2d, roughness: 0.6 }),
    fabricCream: std({ color: 0xe6dccb, roughness: 0.95 }),
    fabricTaupe: std({ color: 0x9a8b7a, roughness: 0.95 }),
    linen: std({ color: 0xf1ede6, roughness: 0.95 }),
    greenFab: std({ color: 0x6f8f3a, roughness: 0.95 }),
    ochreFab: std({ color: 0xb98a2e, roughness: 0.95 }),
    redFab: std({ color: 0x8c2d27, roughness: 0.95 }),
    frosted: std({ color: 0xeaf1f1, roughness: 0.35, transparent: true, opacity: 0.55, depthWrite: false }),
    mirror: std({ color: 0xdfe6ea, roughness: 0.05, metalness: 1 }),
    brass: std({ color: 0xc9a05a, roughness: 0.3, metalness: 0.9 }),
    rug: std({ map: weaveTex('#d9cdb8', '#a89880'), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    rugGrey: std({ map: weaveTex('#bcbab3', '#8c8a84'), roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
    wicker: std({ map: weaveTex('#8a6a43', '#4e381f'), roughness: 0.9 }),
    cushion: std({ color: 0xe9e2d3, roughness: 1 }),
    pot: std({ color: 0x6b5a4a, roughness: 0.8 }),
    leaf: std({ color: 0x2f5f33, roughness: 0.8 }),
    stone: std({ color: 0x8c8479, roughness: 0.95 }),
    jarA: std({ color: 0xb8442c, roughness: 0.6 }), jarB: std({ color: 0xd9b24a, roughness: 0.6 }), jarC: std({ color: 0x5b7f3c, roughness: 0.6 }), box: std({ color: 0xcdbb9a, roughness: 0.9 }),
  };
  fx.materials = P;

  // ---------------------------------------------------------------- helpers
  class Static {
    constructor() { this.g = new THREE.Group(); }
    box(w, h, d, mat, x, y, z, ry = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y + h / 2, z); m.rotation.y = ry; this.g.add(m); return m; }
    cyl(rt, rb, h, mat, x, y, z, seg = 20) { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat); m.position.set(x, y + h / 2, z); this.g.add(m); return m; }
    cone(r, h, mat, x, y, z, seg = 10) { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat); m.position.set(x, y + h / 2, z); this.g.add(m); return m; }
    sph(r, mat, x, y, z, sy = 1, ws = 14, hs = 10) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, ws, hs), mat); m.position.set(x, y, z); m.scale.y = sy; this.g.add(m); return m; }
    plane(w, h, mat, x, y, z, rx = -PI / 2, ry = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0); this.g.add(m); return m; }
    bake(parent, name) {
      const merged = util.mergeModelByMaterial(this.g); merged.name = name;
      merged.traverse((o) => { if (o.isMesh) { o.receiveShadow = false; o.castShadow = false; if (o.material.transparent) o.renderOrder = 6; } });
      parent.add(merged);
      this.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
      return merged;
    }
  }
  const rotFace = { '-x': -PI / 2, '+x': PI / 2, '-z': PI, '+z': 0 };

  const cloneMats = (root) => {
    const map = new Map(); const r = root.clone(true);
    r.traverse((o) => { if (o.isMesh) { if (!map.has(o.material)) map.set(o.material, o.material.clone()); o.material = map.get(o.material); } });
    return r;
  };
  async function place(name, { x = 0, y = 0, z = 0, ry = 0, s = 1, parent, own = false, mats = null }) {
    const base = await util.loadModel(name);
    const src = own ? cloneMats(base) : base.clone(true);
    if (mats) src.traverse((o) => { if (o.isMesh) mats(o.material, o); });
    const box = new THREE.Box3().setFromObject(src);
    const c = box.getCenter(new THREE.Vector3());
    src.position.set(-c.x, -box.min.y, -c.z);
    const pivot = new THREE.Group(); pivot.add(src); pivot.scale.setScalar(s); pivot.rotation.y = ry; pivot.position.set(x, y, z);
    parent.add(pivot);
    return pivot;
  }

  // lights: emissive bulbs + additive glow / floor-pool records. ALL glows render through one instanced draw call (GlowField).
  const glowRecs = [];
  const mkRec = (parent, x, y, z, size, color, max, type) => { const r = { parent, x, y, z, size, color: new THREE.Color(color), max, level: 0, type }; glowRecs.push(r); return r; };
  const glow = (parent, x, y, z, size, color = 0xffc880, max = 0.9) => mkRec(parent, x, y, z, size, color, max, 0);
  const pool = (parent, x, y, z, r, color = 0xffb868, max = 0.5) => mkRec(parent, x, y, z, r * 2, color, max, 1);
  function fixture(id, { emissive = [], glows = [], peak = 3, color = 0xffc880 } = {}) {
    const f = { id, level: 0, emissive, glows, peak, color: new THREE.Color(color), setLevel(v) { this.level = v; for (const m of this.emissive) { m.emissive.copy(this.color); m.emissiveIntensity = v * this.peak; } for (const g of this.glows) g.level = v; } };
    f.setLevel(0); fx.lights[id] = f; return f;
  }
  const emissiveMat = (color = 0xfff0d0) => std({ color: 0xe2dccf, emissive: new THREE.Color(color), emissiveIntensity: 0, roughness: 0.5 });

  // ================================================================ BLUEPRINT 1:1 LAYOUT (Y_2NP = 1.50, Y_GARAGE = -1.20)
  const F1 = G.f1, F2 = G.f2, GAR = G.garage, BAL = G.balcony, EXT = G.exterior;
  const S1 = new Static(), S2 = new Static(), SG = new Static(), SB = new Static();
  const Y_GAR = -1.20;
  P.leaf2 = std({ color: 0x5e9a44, roughness: 0.8 });
  P.cane = std({ color: 0x9aa655, roughness: 0.7 });
  P.potWhite = std({ color: 0xf4f3f0, roughness: 0.35 });
  P.corten = std({ color: 0x8a4a28, roughness: 0.85, metalness: 0.25 });
  P.keys = std({ color: 0xf6f4ee, roughness: 0.4 });
  P.leather = std({ color: 0x151517, roughness: 0.42, metalness: 0.05 });
  P.pillowGreen = std({ color: 0x7ea23b, roughness: 0.95 });
  P.pillowGrey = std({ color: 0x8f918f, roughness: 0.95 });
  P.bauble = std({ color: 0xc4161c, roughness: 0.2, metalness: 0.5 });
  P.cream = std({ color: 0xefe6d2, roughness: 0.9 });
  P.beige = std({ color: 0xcdbb9a, roughness: 0.95 });
  P.blackDS = std({ color: 0x131315, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide });
  P.apple = std({ color: 0x8dc63f, roughness: 0.2 });
  P.brown = std({ color: 0x3a2314, roughness: 0.45 });
  P.glass = std({ color: 0xcfe3e6, roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false });

  const forestTex = util.makeCanvasTexture(cv(256, 340, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#c9dcc0'); gr.addColorStop(1, '#4f7a46'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const r = rng(77);
    for (let i = 0; i < 26; i++) { const x = r() * w, y = h * (0.35 + r() * 0.6), s = 30 + r() * 50; g.fillStyle = `rgba(${20 + r() * 30},${70 + r() * 60},${30 + r() * 30},0.85)`; g.beginPath(); g.moveTo(x, y - s * 1.4); g.lineTo(x - s * 0.5, y); g.lineTo(x + s * 0.5, y); g.fill(); }
  }));
  const portraitTex = util.makeCanvasTexture(cv(256, 340, (g, w, h) => {
    g.fillStyle = '#d9d9d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2a2a';
    g.beginPath(); g.ellipse(w / 2, h * 0.38, 52, 68, 0, 0, PI * 2); g.fill(); g.fillRect(w / 2 - 20, h * 0.5, 40, 40);
    g.beginPath(); g.moveTo(w * 0.12, h); g.quadraticCurveTo(w / 2, h * 0.5, w * 0.88, h); g.fill();
  }));
  const artMat = (tex) => std({ map: tex, roughness: 0.8 });
  const artGrey = artMat(artTex(3, false)), artLarge = artMat(artTex(19, true)), artForest = artMat(forestTex), artPortrait = artMat(portraitTex);

  // wall-mounted frame: (x,y,z) = wall-surface point, ry = facing yaw (0:+z, PI/2:+x, PI:-z, -PI/2:-x)
  const framed = (S, mat, w, h, x, y, z, ry) => {
    const nx = Math.sin(ry), nz = Math.cos(ry);
    S.box(w + 0.06, h + 0.06, 0.03, P.black, x + nx * 0.015, y - h / 2 - 0.03, z + nz * 0.015, ry);
    S.plane(w, h, mat, x + nx * 0.032, y, z + nz * 0.032, 0, ry);
  };
  const chair = (S, x, y, z, ry, mat) => {
    const c = new Static(); c.box(0.44, 0.04, 0.44, mat, 0, 0.41, 0);
    for (const sx of [-0.19, 0.19]) for (const sz of [-0.19, 0.19]) c.box(0.03, 0.41, 0.03, P.black, sx, 0, sz);
    c.box(0.44, 0.46, 0.04, mat, 0, 0.45, -0.2); c.g.position.set(x, y, z); c.g.rotation.y = ry; S.g.add(c.g);
  };
  const potPlant = (S, x, y, z, { r = 0.2, ph = 0.42, scale = 1, mat = P.potWhite } = {}) => {
    S.cyl(r, r * 0.8, ph, mat, x, y, z, 18);
    S.sph(0.32 * scale, P.leaf, x, y + ph + 0.35 * scale, z, 1.1, 9, 7); S.sph(0.24 * scale, P.leaf2, x + 0.14 * scale, y + ph + 0.7 * scale, z - 0.06, 1, 8, 6); S.sph(0.22 * scale, P.leaf, x - 0.12 * scale, y + ph + 0.62 * scale, z + 0.1, 1, 8, 6);
    S.cyl(0.015, 0.02, 0.4 * scale, P.walnut, x, y + ph, z, 6);
  };
  const bamboo = (S, cx, cz, y0, y1) => {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4, rr = 0.03 + (i % 5) * 0.035, x = cx + Math.cos(a) * rr * 1.1, z = cz + Math.sin(a) * rr * 1.3, h = y1 - y0 - (i % 4) * 0.18;
      const c = S.cyl(0.011, 0.014, h, P.cane, x, y0, z, 5); c.rotation.set(Math.sin(a) * 0.03, 0, -Math.cos(a) * 0.03);
      for (let k = 0; k < 3; k++) { const ly = y0 + h * (0.55 + k * 0.17); S.sph(0.17 + (i % 3) * 0.03, (i + k) % 2 ? P.leaf2 : P.leaf, x + Math.cos(a) * 0.1, ly, z + Math.sin(a) * 0.1, 0.5, 6, 5); }
    }
  };
  // black drum pendant: shell + cord merged into `grp`, glowing underside returned as its own mesh
  const drumLamps = new THREE.Group();
  const drum = (parent, em, x, yc, z, r, h, ceil) => {
    const shell = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 28, 1, true), P.blackDS); shell.position.set(x, yc, z);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.02, 28), P.black); cap.position.set(x, yc + h / 2, z);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, ceil - (yc + h / 2), 5), P.black); cord.position.set(x, (ceil + yc + h / 2) / 2, z);
    drumLamps.add(shell, cap, cord);
    const d = new THREE.Mesh(new THREE.CircleGeometry(r * 0.96, 28), em); d.rotation.x = PI / 2; d.position.set(x, yc - h / 2 + 0.02, z); parent.add(d);
    return d;
  };

  // ---------------------------------------------------------------- 1NP · CONCRETE COLUMN SPINE
  for (const y of [1.90, 2.25, 2.60]) S1.box(0.12, 0.12, 0.04, P.white, -2.32, y - 0.06, -1.46);
  for (const pz of [-0.42, 0.66]) { S1.box(0.42, 0.98, 0.56, P.potWhite, -2.32, 0, pz); S1.box(0.38, 0.02, 0.52, P.brown, -2.32, 0.96, pz); bamboo(S1, -2.32, pz, 0.55, 3.45); }
  potPlant(S1, -2.85, 0, -1.25, { r: 0.22, ph: 0.45, scale: 1.1 });

  // ---------------------------------------------------------------- 1NP · LIVING ROOM
  S1.plane(2.4, 2.6, P.rug, -2.5, 0.008, -3.4);
  // black leather L-sofa: main run on the south wall (X -2.9..-0.5), chaise along the stairs (X -0.85)
  const sofaRun = (cx, cz, lenX, lenZ) => { S1.box(lenX, 0.2, lenZ, P.leather, cx, 0.08, cz); S1.box(lenX - 0.04, 0.16, lenZ - 0.04, P.leather, cx, 0.28, cz); };
  sofaRun(-1.7, -4.75, 2.4, 0.9); S1.box(2.4, 0.5, 0.2, P.leather, -1.7, 0.28, -5.15); S1.box(0.18, 0.28, 0.9, P.leather, -2.81, 0.28, -4.75);
  sofaRun(-1.12, -3.35, 0.88, 1.95); S1.box(0.18, 0.48, 1.95, P.leather, -0.76, 0.28, -3.35);
  for (const [x, z, m, r] of [[-2.35, -4.95, P.pillowGreen, 0.2], [-1.35, -4.95, P.pillowGrey, -0.2], [-0.95, -2.75, P.pillowGreen, 0.1]]) S1.box(0.40, 0.38, 0.12, m, x, 0.46, z, r);
  // round two-tone coffee table
  S1.cyl(0.5, 0.5, 0.045, P.white, -2.55, 0.335, -3.55, 40); S1.cyl(0.38, 0.38, 0.335, P.black, -2.55, 0, -3.55, 32);
  S1.box(0.28, 0.04, 0.2, P.charcoal, -2.45, 0.38, -3.6, 0.3);
  // abstract painting on the south wall, fiddle-leaf fig under the floating oak stairs
  framed(S1, artGrey, 1.2, 0.9, -2.25, 1.48, -5.30, 0);
  S1.box(0.42, 0.42, 0.42, P.potWhite, -0.45, 0, -4.85); S1.cyl(0.02, 0.025, 1.0, P.walnut, -0.45, 0.42, -4.85, 6);
  for (const [dx, dy, dz, s] of [[0, 1.45, 0, 0.3], [0.2, 1.1, 0.08, 0.24], [-0.18, 1.2, -0.1, 0.26], [0.05, 0.85, 0.18, 0.2], [-0.12, 1.65, 0.1, 0.2]]) S1.sph(s, (dx > 0) ? P.leaf2 : P.leaf, -0.45 + dx, dy, -4.85 + dz, 0.8, 9, 7);
  // Corten monolith + OLED TV + black digital piano beneath
  S1.box(0.1, 2.6, 1.9, P.corten, -5.30, 0, -2.58);
  const tvMat = std({ color: 0x050506, roughness: 0.18, metalness: 0.2, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: 0 });
  const tv = new THREE.Group(); tv.name = 'OLED_TV';
  const tvBody = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.83, 1.46), P.black); tvBody.position.set(-5.23, 1.42, -2.58);
  const tvScr = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.77), tvMat); tvScr.rotation.y = PI / 2; tvScr.position.set(-5.208, 1.42, -2.58);
  tv.add(tvBody, tvScr); F1.add(tv);
  const tvGlow = glow(F1, -4.7, 1.42, -2.58, 3.0, 0x7aa7ff, 0.5);
  fx.tv = { group: tv, mat: tvMat, setOn(on) { tvMat.emissiveIntensity = on ? 1.35 : 0; tvMat.color.setHex(on ? 0x000000 : 0x050506); tvGlow.level = on ? 1 : 0; } };
  fx.tv.setOn(false);
  S1.box(0.34, 0.74, 1.4, P.black, -4.95, 0, -2.58); S1.box(0.2, 0.04, 1.34, P.keys, -4.74, 0.74, -2.58); S1.box(0.08, 0.12, 1.34, P.black, -4.86, 0.78, -2.58);
  S1.box(0.36, 0.46, 0.8, P.black, -4.2, 0, -2.58);
  // big black drum pendant over the lounge
  const livingEm = emissiveMat(0xffe2b0);
  drum(F1, livingEm, -2.55, 2.15, -3.4, 0.38, 0.42, 3.3);
  // entry L-shaped linear ceiling light
  const entryEm = emissiveMat(0xfff0d8);
  for (const [w, d, x, z] of [[0.08, 1.6, -1.0, 4.3], [1.2, 0.08, -1.56, 5.06]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), entryEm); m.position.set(x, 2.34, z); F1.add(m); }
  fixture('living', { emissive: [livingEm, entryEm], glows: [glow(F1, -2.55, 1.9, -3.4, 1.6, 0xffc27a, 0.9), pool(F1, -2.55, 0.03, -3.4, 2.4, 0xffb868, 0.5), glow(F1, -1.0, 2.3, 4.3, 1.2, 0xfff0d8, 0.45)], peak: 2.4 });

  // ---------------------------------------------------------------- 1NP · DINING (oak table 0.95 x 1.85 along Z, 6 chairs, 2 drum pendants)
  S1.box(0.95, 0.05, 1.85, P.oak, -4.05, 0.72, 0.35);
  for (const sx of [-0.4, 0.4]) for (const sz of [-0.85, 0.85]) S1.box(0.07, 0.72, 0.07, P.oak, -4.05 + sx, 0, 0.35 + sz);
  chair(S1, -4.78, 0, -0.05, rotFace['+x'], P.white); chair(S1, -4.78, 0, 0.75, rotFace['+x'], P.black);
  chair(S1, -3.32, 0, -0.05, rotFace['-x'], P.black); chair(S1, -3.32, 0, 0.75, rotFace['-x'], P.white);
  chair(S1, -4.05, 0, -0.85, rotFace['+z'], P.white); chair(S1, -4.05, 0, 1.55, rotFace['-z'], P.black);
  const dineEm = emissiveMat(0xffe2b0);
  drum(F1, dineEm, -4.05, 2.08, -0.08, 0.22, 0.3, 3.0); drum(F1, dineEm, -4.05, 2.08, 0.78, 0.22, 0.3, 3.0);
  fixture('dining', { emissive: [dineEm], glows: [glow(F1, -4.05, 1.9, -0.08, 0.9, 0xffc27a, 0.85), glow(F1, -4.05, 1.9, 0.78, 0.9, 0xffc27a, 0.85), pool(F1, -4.05, 0.04, 0.35, 2.4, 0xffb868, 0.5)], peak: 2.2 });

  // ---------------------------------------------------------------- 1NP · RECESSED KITCHEN (cabinetry + apple-green backsplash are in the GLB)
  S1.box(0.58, 0.02, 0.52, P.black, -4.15, 0.905, 4.30);
  for (const [dx, dz] of [[-0.14, -0.12], [0.14, -0.12], [-0.14, 0.12], [0.14, 0.12]]) S1.cyl(0.07, 0.07, 0.01, P.charcoal, -4.15 + dx, 0.925, 4.30 + dz, 20);
  S1.box(0.5, 0.012, 0.4, P.steel, -4.15, 0.905, 5.15); S1.box(0.42, 0.006, 0.32, P.charcoal, -4.15, 0.917, 5.15);
  S1.cyl(0.012, 0.012, 0.3, P.steel, -4.38, 0.905, 5.15, 8); S1.box(0.16, 0.016, 0.016, P.steel, -4.30, 1.19, 5.15);
  await place('espresso_machine', { x: -4.15, y: 0.905, z: 3.55, ry: rotFace['+x'], parent: F1 });
  potPlant(S1, -5.05, 0, 2.65, { r: 0.24, ph: 0.5, scale: 1.25 });
  const kitchenEm = emissiveMat(0xfff0d8);
  { const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.015, 2.0), kitchenEm); m.position.set(-4.1, 1.5, 4.4); F1.add(m); }
  fixture('kitchen', { emissive: [kitchenEm], glows: [glow(F1, -4.1, 1.55, 4.4, 1.6, 0xfff0d8, 0.5), pool(F1, -4.4, 0.04, 4.3, 2.0, 0xffb868, 0.4)], peak: 2.4, color: 0xffe2b0 });

  // ---------------------------------------------------------------- 1NP · FRONT ENTRY VESTIBULE
  S1.box(0.4, 0.45, 1.2, P.brown, -1.78, 0, 4.1); S1.box(0.38, 0.06, 1.18, P.fabricTaupe, -1.78, 0.45, 4.1);
  S1.box(0.04, 0.1, 1.0, P.walnut, -1.97, 1.7, 4.1); for (const z of [3.7, 4.0, 4.3, 4.6]) S1.box(0.1, 0.03, 0.03, P.brass, -1.92, 1.62, z);
  S1.plane(0.9, 0.55, P.charcoal, -1.1, 0.012, 5.15);
  framed(S1, artForest, 0.8, 1.0, -2.65, 1.45, 2.86, 0);
  S1.box(0.5, 0.06, 0.08, P.white, -2.65, 2.05, 2.9);
  framed(S1, artLarge, 1.3, 1.0, 0.90, 2.35, -0.92, 0);

  // ---------------------------------------------------------------- 2NP · MEZZANINE (X 0..2.4, Z -5.3..-1.0)
  framed(S2, artPortrait, 0.7, 0.95, 2.35, 2.82, -4.20, -PI / 2);
  S2.box(0.3, 1.9, 0.9, P.white, 2.2, Y_2NP, -4.35); for (let i = 1; i < 5; i++) { S2.box(0.28, 0.02, 0.86, P.white, 2.2, Y_2NP + i * 0.36, -4.35); }
  for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) S2.box(0.2, 0.26, 0.06, [P.redFab, P.charcoal, P.ochreFab, P.greenFab, P.beige][(i + k) % 5], 2.18, Y_2NP + 0.38 + i * 0.36, -4.7 + k * 0.08 + (i % 2) * 0.35);
  { const cx = 1.65, cz = -4.35; S2.box(0.8, 0.4, 0.8, P.redFab, cx, Y_2NP, cz); S2.box(0.15, 0.55, 0.8, P.redFab, cx + 0.33, Y_2NP + 0.2, cz); S2.box(0.8, 0.3, 0.14, P.redFab, cx, Y_2NP + 0.4, cz - 0.33); S2.box(0.8, 0.3, 0.14, P.redFab, cx, Y_2NP + 0.4, cz + 0.33); }
  // upright piano
  S2.box(0.6, 1.25, 1.5, P.brown, 2.10, Y_2NP, -2.45); S2.box(0.34, 0.04, 1.4, P.keys, 1.82, Y_2NP + 0.72, -2.45); S2.box(0.4, 0.4, 0.9, P.brown, 1.45, Y_2NP, -2.45);
  // Christmas tree
  S2.box(0.06, 0.2, 0.06, P.walnut, 1.15, Y_2NP, -1.55);
  [[0.55, 0.8, 0.2], [0.42, 0.7, 0.75], [0.3, 0.6, 1.2]].forEach(([r, h, y]) => S2.cone(r, h, P.leaf, 1.15, Y_2NP + y, -1.55, 12));
  for (let i = 0; i < 14; i++) { const a = i * 2.1, k = (i % 7) / 7; S2.sph(0.04, i % 2 ? P.bauble : P.steel, 1.15 + Math.cos(a) * (0.42 - k * 0.25), Y_2NP + 0.35 + k * 1.0, -1.55 + Math.sin(a) * (0.42 - k * 0.25), 1, 6, 5); }
  S2.sph(0.06, P.brass, 1.15, Y_2NP + 1.85, -1.55, 1, 6, 5);
  // warm floor lamp + rug
  S2.plane(1.7, 2.0, P.rugGrey, 1.1, Y_2NP + 0.012, -3.3);
  const mzLampMat = emissiveMat(0xffe0b0);
  { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.025, 20), P.brass), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 8), P.brass), sh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.34, 24, 1, true), mzLampMat);
    mzLampMat.side = THREE.DoubleSide; b.position.y = 0.013; pole.position.y = 0.76; sh.position.y = 1.62; g.add(b, pole, sh); g.position.set(0.4, Y_2NP, -4.9); F2.add(g); }
  fixture('mezz', { emissive: [mzLampMat], glows: [glow(F2, 0.4, Y_2NP + 1.62, -4.9, 1.4, 0xffc27a, 0.9), pool(F2, 0.7, Y_2NP + 0.03, -4.4, 1.9, 0xffb868, 0.45)], peak: 2.2 });

  // ---------------------------------------------------------------- 2NP · MASTER BEDROOM
  const bed = (S, cx, cz, w, len, head, o) => {
    const dir = { '+x': [1, 0], '-x': [-1, 0], '-z': [0, -1], '+z': [0, 1] }[head];
    const alongX = dir[0] !== 0; const sx = alongX ? len : w, sz = alongX ? w : len;
    S.box(sx, 0.24, sz, P.oak, cx, Y_2NP, cz);
    S.box(sx - 0.06, 0.2, sz - 0.06, P.linen, cx, Y_2NP + 0.24, cz);
    S.box(alongX ? 0.1 : w + 0.1, o.hbH, alongX ? w + 0.1 : 0.1, o.hb || P.fabricTaupe, cx + dir[0] * (len / 2 - 0.05), Y_2NP, cz + dir[1] * (len / 2 - 0.05));
    S.box(alongX ? len * 0.62 : w - 0.04, 0.07, alongX ? w - 0.04 : len * 0.62, o.duvet, cx - dir[0] * len * 0.19, Y_2NP + 0.44, cz - dir[1] * len * 0.19);
    for (const sp of o.pillows) S.box(alongX ? 0.3 : 0.6, 0.12, alongX ? 0.6 : 0.3, P.white, cx + dir[0] * (len / 2 - 0.32) + (alongX ? 0 : sp), Y_2NP + 0.44, cz + dir[1] * (len / 2 - 0.32) + (alongX ? sp : 0));
  };
  bed(S2, 5.45 - 1.075, -3.85, 2.0, 2.15, '+x', { hbH: 1.0, hb: P.beige, duvet: P.fabricCream, pillows: [-0.5, 0.5] });
  const phMats = []; const phGlows = [];
  for (const nz of [-5.0, -2.7]) {
    S2.box(0.44, 0.5, 0.5, P.oak, 5.22, Y_2NP, nz); S2.box(0.01, 0.16, 0.4, P.walnut, 4.995, Y_2NP + 0.28, nz);
    S2.cyl(0.05, 0.06, 0.02, P.brass, 5.22, Y_2NP + 0.5, nz, 10); S2.cyl(0.012, 0.012, 0.2, P.brass, 5.22, Y_2NP + 0.52, nz, 6);
    const em = emissiveMat(0xffe0b0); phMats.push(em); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.18, 16, 1, true), em); em.side = THREE.DoubleSide; sh.position.set(5.22, Y_2NP + 0.82, nz); F2.add(sh);
    phGlows.push(glow(F2, 5.22, Y_2NP + 0.82, nz, 0.85, 0xffc27a, 0.85), pool(F2, 5.0, Y_2NP + 0.03, nz, 1.2, 0xffb868, 0.4));
  }
  fixture('master', { emissive: phMats, glows: phGlows, peak: 1.6 });
  S2.plane(2.6, 2.4, P.rug, 4.1, Y_2NP + 0.015, -3.85); S2.box(0.4, 0.4, 1.4, P.oak, 3.0, Y_2NP, -3.85); S2.box(0.38, 0.07, 1.38, P.fabricCream, 3.0, Y_2NP + 0.4, -3.85);
  // sliding wardrobe on the north wall (doors face -Z)
  S2.box(1.8, 2.35, 0.58, P.oak, 4.55, Y_2NP, -2.22);
  for (let i = 0; i < 2; i++) { const x = 4.10 + i * 0.90; S2.box(0.88, 2.25, 0.02, P.frosted, x, Y_2NP + 0.05, -2.53 - (i % 2) * 0.025); S2.box(0.015, 2.25, 0.03, P.steel, x - 0.44, Y_2NP + 0.05, -2.53 - (i % 2) * 0.025); }

  // ---------------------------------------------------------------- 2NP · BATHROOM (X 3.7..5.6, Z -1.8..1.6)
  S2.box(1.5, 0.8, 0.5, P.walnut, 4.70, Y_2NP, -1.55); S2.box(1.54, 0.03, 0.54, P.counter, 4.70, Y_2NP + 0.8, -1.55);
  for (const dx of [-0.38, 0.38]) { S2.cyl(0.17, 0.14, 0.12, P.ceramic, 4.70 + dx, Y_2NP + 0.83, -1.52, 26); S2.cyl(0.012, 0.012, 0.2, P.steel, 4.70 + dx, Y_2NP + 0.83, -1.7, 8); }
  S2.box(1.4, 0.9, 0.02, P.mirror, 4.70, Y_2NP + 1.15, -1.79);
  const mirrorMat = emissiveMat(0xfff4e0); { const m = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.98, 0.012), mirrorMat); m.position.set(4.70, Y_2NP + 1.6, -1.785); F2.add(m); }
  fixture('bath', { emissive: [mirrorMat], glows: [glow(F2, 4.7, Y_2NP + 1.6, -1.6, 1.8, 0xfff0d8, 0.55), pool(F2, 4.7, Y_2NP + 0.03, -0.8, 1.6, 0xfff0d8, 0.35)], peak: 2.6, color: 0xfff4e0 });
  // tub / shower along the north wall
  S2.box(1.7, 0.55, 0.8, P.ceramic, 4.70, Y_2NP, 1.2); S2.box(1.5, 0.02, 0.6, P.charcoal, 4.70, Y_2NP + 0.55, 1.2); S2.cyl(0.012, 0.012, 1.0, P.steel, 5.4, Y_2NP + 0.55, 1.55, 8);
  S2.box(0.03, 1.8, 0.8, P.glass, 3.85, Y_2NP, 1.2);
  S2.box(0.36, 0.4, 0.4, P.ceramic, 5.25, Y_2NP, -0.3); S2.box(0.18, 0.7, 0.4, P.ceramic, 5.42, Y_2NP, -0.3);
  S2.plane(0.8, 1.1, P.rugGrey, 4.7, Y_2NP + 0.012, -0.5);

  // ---------------------------------------------------------------- 2NP · GREEN BEDROOM (X 0.1..2.7, Z 1.6..5.8) — bed on the West wall
  bed(S2, 0.15 + 1.025, 3.45, 1.6, 2.05, '-x', { hbH: 0.95, duvet: P.greenFab, pillows: [-0.4, 0.4] });
  S2.box(0.4, 0.45, 0.45, P.oak, 0.35, Y_2NP, 2.35); S2.box(0.4, 0.45, 0.45, P.oak, 0.35, Y_2NP, 4.55);
  S2.plane(1.5, 1.6, P.rug, 1.9, Y_2NP + 0.015, 3.45);
  S2.box(1.3, 0.04, 0.6, P.oak, 1.55, Y_2NP + 0.72, 5.45); S2.box(0.04, 0.72, 0.5, P.oak, 0.95, Y_2NP, 5.45); S2.box(0.04, 0.72, 0.5, P.oak, 2.15, Y_2NP, 5.45);
  await place('vitra_office', { x: 1.55, y: Y_2NP, z: 4.8, ry: 0, parent: F2 });
  S2.box(1.8, 2.3, 0.6, P.white, 1.55, Y_2NP, 1.9); for (const dx of [-0.45, 0.45]) S2.box(0.012, 1.9, 0.02, P.steel, 1.55 + dx, Y_2NP + 0.2, 1.59);
  const greenMat = emissiveMat(0xe8ffcf);
  { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.035, 28), greenMat); g.position.set(1.4, Y_2NP + 2.35, 3.65); F2.add(g); }
  fixture('green', { emissive: [greenMat], glows: [glow(F2, 1.4, Y_2NP + 2.3, 3.65, 2.2, 0xe8ffd0, 0.6), pool(F2, 1.4, Y_2NP + 0.03, 3.65, 2.0, 0xe8ffd0, 0.3)], peak: 2.2, color: 0xf0ffe0 });

  // ---------------------------------------------------------------- 2NP · STUDY / BEDROOM 2 (X 2.85..5.6, Z 1.6..5.8) — bed on the East wall
  bed(S2, 5.5 - 1.025, 3.25, 1.6, 2.05, '+x', { hbH: 0.9, hb: P.ochreFab, duvet: P.fabricCream, pillows: [-0.4, 0.4] });
  S2.box(0.4, 0.45, 0.45, P.oak, 5.25, Y_2NP, 2.1);
  S2.box(1.4, 0.04, 0.6, P.oak, 4.45, Y_2NP + 0.72, 5.45); S2.box(0.04, 0.72, 0.5, P.oak, 3.78, Y_2NP, 5.45); S2.box(0.04, 0.72, 0.5, P.oak, 5.12, Y_2NP, 5.45);
  await place('vitra_office', { x: 4.45, y: Y_2NP, z: 4.8, ry: 0, parent: F2 });
  S2.box(1.2, 2.0, 0.35, P.walnut, 3.25, Y_2NP, 1.85);
  for (let i = 1; i < 5; i++) S2.box(1.16, 0.02, 0.32, P.oak, 3.25, Y_2NP + i * 0.4, 1.9);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) S2.box(0.14, 0.28, 0.2, [P.redFab, P.charcoal, P.ochreFab, P.greenFab, P.beige][(i + k) % 5], 2.8 + k * 0.17 + 0.2, Y_2NP + 0.43 + i * 0.4, 1.88);
  S2.plane(1.7, 1.3, P.rugGrey, 4.0, Y_2NP + 0.015, 3.9);
  const deskLampMat = emissiveMat(0xffe0b0);
  { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 16), P.black), arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.38, 6), P.black), sh = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.11, 18, 1, true), deskLampMat);
    deskLampMat.side = THREE.DoubleSide; arm.position.set(0, 0.2, 0); arm.rotation.z = 0.35; sh.position.set(-0.07, 0.36, 0); sh.rotation.x = PI; g.add(b, arm, sh); g.position.set(5.0, Y_2NP + 0.74, 5.5); F2.add(g); }
  fixture('study', { emissive: [deskLampMat], glows: [glow(F2, 4.93, Y_2NP + 1.1, 5.5, 0.9, 0xffc27a, 0.9), pool(F2, 4.6, Y_2NP + 0.76, 5.45, 0.8, 0xffc880, 0.5)], peak: 2.6 });

  // ---------------------------------------------------------------- BALCONY (Z 5.85..7.85, Y 1.50)
  const lounger = (x, z, ry) => {
    const g = new Static();
    g.box(0.62, 0.05, 0.66, P.teak, 0, 0.26, 0); for (const sx of [-0.28, 0.28]) for (const sz of [-0.3, 0.3]) g.box(0.04, 0.26, 0.04, P.teak, sx, 0, sz);
    g.box(0.62, 0.42, 0.04, P.wicker, 0, 0.3, -0.31).rotation.x = -0.3; g.box(0.56, 0.08, 0.58, P.cushion, 0, 0.31, 0.02);
    g.box(0.05, 0.22, 0.6, P.teak, -0.33, 0.3, 0.0); g.box(0.05, 0.22, 0.6, P.teak, 0.33, 0.3, 0.0);
    g.g.position.set(x, Y_2NP, z); g.g.rotation.y = ry; SB.g.add(g.g);
  };
  lounger(0.95, 6.95, 0.45); lounger(2.55, 6.95, -0.45);
  SB.cyl(0.3, 0.3, 0.03, P.black, 1.75, Y_2NP + 0.6, 6.95, 24); SB.cyl(0.02, 0.02, 0.6, P.black, 1.75, Y_2NP, 6.95, 8); SB.cyl(0.18, 0.2, 0.02, P.black, 1.75, Y_2NP, 6.95, 20);
  SB.plane(2.2, 1.4, P.rugGrey, 1.75, Y_2NP + 0.012, 6.95);
  SB.cyl(0.22, 0.17, 0.36, P.pot, 0.38, Y_2NP, 6.28, 16); SB.cyl(0.26, 0.18, 0.42, P.leaf, 0.38, Y_2NP + 0.36, 6.28, 12);
  SB.box(0.04, 0.3, 0.04, P.black, 2.7, Y_2NP + 1.25, 5.92);
  const lantMat = emissiveMat(0xffd9a0);
  { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.28, 8), lantMat); l.position.set(2.7, Y_2NP + 1.1, 6.0); BAL.add(l); const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.09, 8), P.black); cap.position.set(2.7, Y_2NP + 1.29, 6.0); BAL.add(cap); }
  fixture('balcony', { emissive: [lantMat], glows: [glow(BAL, 2.7, Y_2NP + 1.1, 6.0, 1.6, 0xffc27a, 0.9), pool(BAL, 2.3, Y_2NP + 0.04, 6.7, 2.2, 0xffb868, 0.35)], peak: 3 });

  // ---------------------------------------------------------------- 0NP · GARAGE (Y -1.20) + PANTRY
  const paintRe = /^(Body_Color|Leather_red|Ferrari_Yellow|_0098_DodgerBlue)$/;
  const car = await place('ferrari', { x: 2.85, y: Y_GAR, z: 2.45, ry: 0, parent: GAR, own: true, mats: (m) => {
    if (m.transparent) return;
    m.side = THREE.FrontSide; m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1;
    if (paintRe.test(m.name) || /paint|body/i.test(m.name)) {
      m.roughness = 0.28; m.metalness = 0.25; m.envMapIntensity = 0.75; m.flatShading = true;
      m.roughnessMap = null; m.metalnessMap = null; m.normalMap = null; m.aoMap = null; m.map = null;
      if ('clearcoat' in m) m.clearcoat = 0;
      m.needsUpdate = true;
    }
  } });
  fx.handles.car = car;
  const pant = SG;
  for (const px of [0.55, 5.0]) {
    for (const sz of [-4.6, -1.6]) pant.box(0.05, 1.5, 0.05, P.white, px, Y_GAR, sz);
    for (let lv = 0; lv < 4; lv++) {
      pant.box(0.4, 0.03, 3.05, P.white, px, Y_GAR + 0.15 + lv * 0.36, -3.1);
      for (let i = 0; i < 8; i++) { const mat = [P.jarA, P.jarB, P.box, P.jarC][(i + lv) % 4]; pant.box(0.22 + (i % 2) * 0.05, 0.14 + (i % 3) * 0.05, 0.2, mat, px, Y_GAR + 0.18 + lv * 0.36, -4.45 + i * 0.37); }
    }
  }
  const garMat = emissiveMat(0xf2f6ff);
  for (const gz of [0.0, 3.2]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 1.6), garMat); p.position.set(2.85, -0.22, gz); GAR.add(p); }
  const pp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 2.4), garMat); pp.position.set(2.85, -0.22, -3.1); GAR.add(pp);
  fixture('garage', { emissive: [garMat], glows: [glow(GAR, 2.85, -0.5, 0.0, 2.6, 0xe8f0ff, 0.6), glow(GAR, 2.85, -0.5, 3.2, 2.6, 0xe8f0ff, 0.6), pool(GAR, 2.85, Y_GAR + 0.02, 1.8, 3.6, 0xe8f0ff, 0.28), pool(GAR, 2.85, Y_GAR + 0.02, -3.1, 2.4, 0xe8f0ff, 0.22)], peak: 3, color: 0xf2f6ff });

  // ---------------------------------------------------------------- EXTERIOR · west covered patio (Y -0.04): dining set, grill fire, strings, heat pump
  const SE = new Static(); const pa = SE; const PY = -0.04;
  pa.box(1.7, 0.05, 0.95, P.teak, -7.05, PY + 0.72, -0.35); for (const sx of [-0.75, 0.75]) for (const sz of [-0.4, 0.4]) pa.box(0.07, 0.72, 0.07, P.teak, -7.05 + sx, PY, -0.35 + sz);
  const pchair = (x, z, ry) => { const c = new Static(); c.box(0.5, 0.05, 0.5, P.teak, 0, 0.44, 0); for (const sx of [-0.22, 0.22]) for (const sz of [-0.22, 0.22]) c.box(0.04, 0.44, 0.04, P.black, sx, 0, sz); c.box(0.5, 0.5, 0.04, P.wicker, 0, 0.48, -0.23); c.g.position.set(x, PY, z); c.g.rotation.y = ry; pa.g.add(c.g); };
  pchair(-7.65, -1.15, 0); pchair(-6.45, -1.15, 0); pchair(-7.65, 0.45, PI); pchair(-6.45, 0.45, PI); pchair(-5.95, -0.35, -PI / 2); pchair(-8.15, -0.35, PI / 2);
  pa.box(1.0, 0.8, 0.7, P.stone, -8.0, PY, 2.0); pa.box(0.9, 0.04, 0.5, P.black, -8.0, PY + 0.8, 2.0);
  S1.bake(F1, 'Static1NP'); S2.bake(F2, 'Static2NP'); SB.bake(BAL, 'StaticBalcony'); SG.bake(GAR, 'StaticGarage'); SE.bake(EXT, 'StaticExterior');
  F1.add(util.mergeModelByMaterial(drumLamps));
  const fire = new THREE.Group(); fire.position.set(-8.0, PY + 0.84, 2.0); fire.name = 'GrillFire'; EXT.add(fire);
  const logMat = std({ color: 0x2a1a10, roughness: 1 });
  for (const [lx, lz, lr] of [[0, -0.12, 0.2], [0.02, 0.12, -0.25], [-0.05, 0, 1.4]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.55, 8), logMat); l.rotation.set(PI / 2, 0, lr); l.position.set(lx, 0.06, lz); fire.add(l); }
  const flames = [];
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.6), new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.position.set((i - 2) * 0.07, 0.3, ((i * 37) % 5 - 2) * 0.05); m.rotation.y = i * 0.9; m.renderOrder = 9; fire.add(m); flames.push(m); }
  const emberGeo = new THREE.BufferGeometry(); const EN = 28; const ePos = new Float32Array(EN * 3); const eSeed = new Float32Array(EN);
  for (let i = 0; i < EN; i++) eSeed[i] = Math.random() * 10;
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xff8a30, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
  embers.frustumCulled = false; embers.renderOrder = 9; fire.add(embers);
  const fireGlow = glow(EXT, -8.0, 1.2, 2.0, 2.6, 0xff8a3c, 0.8);
  fx.fire = { group: fire, on: false, level: 0, setOn(on) { this.on = on; fire.visible = on; fireGlow.level = on ? 1 : 0; } };
  fx.fire.setOn(false);
  // patio string light: catenary points + wire
  const strings = new THREE.Group(); EXT.add(strings);
  const sPts = []; const wire = [];
  const addString = (x0, z0, x1, z1, y, sag, n) => { for (let i = 0; i <= n; i++) { const t = i / n; wire.push(new THREE.Vector3(x0 + (x1 - x0) * t, y - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t)); } for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; sPts.push(x0 + (x1 - x0) * t, y - sag * 4 * t * (1 - t) - 0.02, z0 + (z1 - z0) * t); } };
  const lines = [];
  for (const [a, b, c, d, y] of [[-8.4, -1.5, -5.8, -1.5, 2.4], [-8.4, 0.8, -5.8, 0.8, 2.4], [-8.4, -1.5, -8.4, 0.8, 2.4], [-7.1, -1.5, -7.1, 0.8, 2.36], [-5.8, -1.5, -5.8, 0.8, 2.4]]) { wire.length = 0; const before = sPts.length; addString(a, b, c, d, y, 0.18, 10); const wg = new THREE.BufferGeometry().setFromPoints(wire.slice()); lines.push(new THREE.Line(wg, new THREE.LineBasicMaterial({ color: 0x1a1a1a, fog: false }))); }
  lines.forEach((l) => strings.add(l));
  const bulbGeo = new THREE.BufferGeometry(); bulbGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPts, 3));
  const bulbs = new THREE.Points(bulbGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffd18a, size: 0.26, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, sizeAttenuation: true, fog: false }));
  bulbs.frustumCulled = false; bulbs.renderOrder = 8; bulbs.visible = false; strings.add(bulbs);
  const stringPool = pool(EXT, -7.05, -0.03, -0.35, 3.4, 0xffb868, 0.3);
  fx.strings = { setLevel(v) { bulbs.material.opacity = v * 0.95; bulbs.visible = v > 0.01; stringPool.level = v; }, level: 0 };
  fx.strings.setLevel(0);

  // Wallachian AC / heat pump: outdoor unit east of the house
  const hp = new THREE.Group(); hp.position.set(6.3, -0.04, -3.0); EXT.add(hp);
  const hpBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.75, 0.95), P.white); hpBody.position.y = 0.4; hp.add(hpBody);
  const hpBase = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 1.05), P.stone); hpBase.position.y = 0.025; hp.add(hpBase);
  const fanGroup = new THREE.Group(); fanGroup.position.set(0.21, 0.42, 0); hp.add(fanGroup);
  const grille = new THREE.Mesh(new THREE.CircleGeometry(0.33, 28), P.black); grille.rotation.y = PI / 2; grille.position.set(0.205, 0.42, 0); hp.add(grille);
  for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.3, 0.07), P.steel); bl.position.set(0, 0.12, 0); const arm = new THREE.Group(); arm.rotation.x = i * PI / 2; arm.add(bl); fanGroup.add(arm); }
  const hpLed = emissiveMat(0x66ffaa); const led = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.025, 0.05), hpLed); led.position.set(0.205, 0.7, 0.35); hp.add(led);
  fx.heatpump = { fan: fanGroup, led: hpLed, speed: 0, setLevel(v) { this.speed = v; hpLed.emissive.setHex(v > 0 ? 0x66ffaa : 0x000000); hpLed.emissiveIntensity = v > 0 ? 2.2 : 0; } };
  fx.heatpump.setLevel(0);

  // ================================================================ ROBOT VACUUM (clean wall / furniture collision)
  const vac = new THREE.Group(); vac.name = 'RobotVacuum';
  const vBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.075, 28), std({ color: 0xe9e9ea, roughness: 0.35 })); vBody.position.y = 0.045;
  const vTop = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 28), P.black); vTop.position.y = 0.088;
  const vLid = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), P.charcoal); vLid.position.set(0.04, 0.11, 0);
  const vLedMat = emissiveMat(0x59e0ff); const vLed = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.006, 6, 28), vLedMat); vLed.rotation.x = PI / 2; vLed.position.y = 0.096;
  const vBump = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.03, 28, 1, true, -0.9, 1.8), P.charcoal); vBump.position.set(0, 0.04, 0); vBump.rotation.y = PI / 2;
  vac.add(vBody, vTop, vLid, vLed, vBump); F1.add(vac);
  const dock = { x: -3.9, z: -1.8 };
  const obstacles = [[-3.15, -1.95, -4.1, -3.0]]; // [x0,x1,z0,z1]
  const bounds = { x0: -4.3, x1: -1.5, z0: -4.1, z1: -1.5 };
  const R = 0.2;
  const V = { on: false, x: dock.x, z: dock.z, yaw: 0, heading: 0.9, speed: 0, turn: 0, docked: true, cleaned: 0 };
  vac.position.set(V.x, 0, V.z);
  const blocked = (x, z) => {
    if (x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1) return true;
    for (const o of obstacles) if (x > o[0] - R && x < o[1] + R && z > o[2] - R && z < o[3] + R) return true;
    return false;
  };
  const rugRect = { x0: -3.7, x1: -1.3, z0: -4.7, z1: -2.1 };
  fx.vacuum = {
    group: vac, state: V,
    setOn(on) { V.on = on; if (on) V.docked = false; vLedMat.emissiveIntensity = on ? 2.4 : 0.2; },
    update(dt, t) {
      let tx = null;
      if (!V.on) { tx = dock; }
      if (tx) { // head home
        const dx = tx.x - V.x, dz = tx.z - V.z, d = Math.hypot(dx, dz);
        if (d > 0.05) { const want = Math.atan2(dx, dz); V.heading = want; const step = Math.min(d, 0.32 * dt); const nx = V.x + Math.sin(want) * step, nz = V.z + Math.cos(want) * step; if (!blocked(nx, nz) || d < 0.6) { V.x = nx; V.z = nz; } else V.heading += 1.0; }
        else V.docked = true;
      } else {
        const sp = 0.28 * dt; const nx = V.x + Math.sin(V.heading) * sp, nz = V.z + Math.cos(V.heading) * sp;
        if (blocked(nx, nz)) { V.heading += (Math.random() < 0.5 ? 1 : -1) * (1.6 + Math.random() * 1.6); } else { V.x = nx; V.z = nz; }
        if (Math.random() < dt * 0.05) V.heading += (Math.random() - 0.5) * 1.2;
      }
      let dy = V.heading - V.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); V.yaw += dy * Math.min(1, dt * 6);
      const onRug = V.x > rugRect.x0 && V.x < rugRect.x1 && V.z > rugRect.z0 && V.z < rugRect.z1;
      vac.position.set(V.x, onRug ? 0.012 : 0.0, V.z); vac.rotation.y = V.yaw;
    },
  };
  fx.vacuum.setOn(false);

  // ---------------------------------------------------------------- GlowField: one instanced draw call for every glow + floor pool
  const GN = glowRecs.length;
  const quad = new THREE.PlaneGeometry(1, 1);
  const gg = new THREE.InstancedBufferGeometry(); gg.index = quad.index; gg.attributes.position = quad.attributes.position; gg.attributes.uv = quad.attributes.uv; gg.instanceCount = GN;
  const aPos = new THREE.InstancedBufferAttribute(new Float32Array(GN * 3), 3), aCol = new THREE.InstancedBufferAttribute(new Float32Array(GN * 4), 4), aType = new THREE.InstancedBufferAttribute(new Float32Array(GN), 1);
  aPos.setUsage(THREE.DynamicDrawUsage); aCol.setUsage(THREE.DynamicDrawUsage);
  gg.setAttribute('aPos', aPos); gg.setAttribute('aCol', aCol); gg.setAttribute('aType', aType);
  glowRecs.forEach((r, i) => { aType.array[i] = r.type; });
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { map: { value: glowTex } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: `attribute vec3 aPos; attribute vec4 aCol; attribute float aType; varying vec2 vUv; varying vec3 vCol;
      void main(){ vUv = uv; vCol = aCol.rgb;
        if (aType < 0.5) { vec4 mv = viewMatrix * vec4(aPos, 1.0); mv.xy += position.xy * aCol.w; gl_Position = projectionMatrix * mv; }
        else { vec3 wp = aPos + vec3(position.x, 0.0, -position.y) * aCol.w; gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); } }`,
    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying vec3 vCol; void main(){ float a = texture2D(map, vUv).a; gl_FragColor = vec4(vCol, a); }',
  });
  const glowField = new THREE.Mesh(gg, glowMat); glowField.frustumCulled = false; glowField.renderOrder = 8; glowField.name = 'GlowField';
  ctx.scene.add(glowField);
  const updateGlowField = () => {
    for (let i = 0; i < GN; i++) {
      const r = glowRecs[i]; const g = r.parent; const o = g.visible ? Math.max(0, r.level) * r.max : 0;
      aPos.array[i * 3] = r.x; aPos.array[i * 3 + 1] = r.y + g.position.y; aPos.array[i * 3 + 2] = r.z;
      aCol.array[i * 4] = r.color.r * o; aCol.array[i * 4 + 1] = r.color.g * o; aCol.array[i * 4 + 2] = r.color.b * o; aCol.array[i * 4 + 3] = r.size;
    }
    aPos.needsUpdate = true; aCol.needsUpdate = true;
    let any = false; for (let i = 0; i < GN; i++) if (aCol.array[i * 4] + aCol.array[i * 4 + 1] + aCol.array[i * 4 + 2] > 0.002) { any = true; break; }
    glowField.visible = any;
  };

  // ---------------------------------------------------------------- per-frame animation
  fx.update = (dt, t) => {
    updateGlowField();
    if (fx.vacuum) fx.vacuum.update(dt, t);
    { const fl = cutaway.floor; car.visible = fl === 'garage' || fl === '1NP' || cutaway.door.open > 0.02; }
    if (fx.fire.on) {
      for (let i = 0; i < flames.length; i++) { const f = flames[i]; const k = 0.8 + 0.35 * Math.sin(t * (9 + i * 2.3) + i) + 0.15 * Math.sin(t * 23 + i * 5); f.scale.set(0.85 + 0.2 * Math.sin(t * 7 + i), k, 1); f.position.y = 0.22 + 0.06 * k; f.material.opacity = 0.9; }
      const p = emberGeo.attributes.position;
      for (let i = 0; i < EN; i++) { const s = (t * 0.45 + eSeed[i]) % 1; p.array[i * 3] = Math.sin(eSeed[i] * 7 + t * 0.7) * 0.14 * s; p.array[i * 3 + 1] = 0.08 + s * 0.8; p.array[i * 3 + 2] = Math.cos(eSeed[i] * 5 + t * 0.6) * 0.16 * s; }
      p.needsUpdate = true;
      fireGlow.level = 0.75 + 0.25 * Math.sin(t * 11) + 0.12 * Math.sin(t * 27);
      ctx.fireLight.intensity = 5.5 + 1.8 * Math.sin(t * 13) + 1.0 * Math.sin(t * 31 + 1);
      ctx.fireLight.position.set(-8.0, 1.3, 2.0);
    } else ctx.fireLight.intensity = 0;
    if (fx.heatpump.speed > 0) fx.heatpump.fan.rotation.x += dt * 14 * fx.heatpump.speed;
  };

  onProgress(1);
  return fx;
}
