// furnishing.js — branded GLB placement + procedural cabinetry / beds / fixtures at real-world scale.
// Static procedural pieces are baked per room into a handful of draw calls (merged by material).
import * as THREE from 'three';

const PI = Math.PI;
const mid = (r) => [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2, r[1] - r[0], r[3] - r[2]]; // rect -> [cx, cz, w(x), d(z)]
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
  async function place(name, { x = 0, y = 0, z = 0, ry = 0, s = 1, h = 0, keep = null, parent, own = false, mats = null }) {
    const base = await util.loadModel(name, keep);
    const src = own ? cloneMats(base) : base.clone(true);
    if (mats) src.traverse((o) => { if (o.isMesh) mats(o.material, o); });
    const box = new THREE.Box3().setFromObject(src);
    const c = box.getCenter(new THREE.Vector3());
    src.position.set(-c.x, -box.min.y, -c.z);
    const pivot = new THREE.Group(); pivot.name = 'GLB_' + name; pivot.add(src); pivot.scale.setScalar(h ? h / Math.max(1e-3, box.max.y - box.min.y) : s); pivot.rotation.y = ry; pivot.position.set(x, y, z);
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

  const bakedMats = (name) => { const out = new Set(); ctx.scene.traverse((o) => { if (o.isMesh && o.material && o.material.name === name) out.add(o.material); }); return [...out]; };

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
  P.honey = std({ map: woodTex('#c8914f', '#8a5a22', 51), roughness: 0.42 });               // honey oiled oak / teak
  P.slate = std({ color: 0x2b2d30, roughness: 0.55 });                                        // dark charcoal slate tile
  P.slateGrey = std({ color: 0x3b3d40, roughness: 0.6 });                                     // dark-grey coffee-table drum
  P.placematA = std({ map: weaveTex('#4a4743', '#8a847a'), roughness: 1 });                   // round woven charcoal placemats
  P.placematB = std({ map: weaveTex('#cdbd9f', '#8a7a5c'), roughness: 1 });                   // round woven beige placemats
  P.redLounge = std({ color: 0xb3141b, roughness: 0.34 });                                    // glossy red upholstery of the VÁŽKA chaise
  P.tubInner = std({ color: 0xe2e2df, roughness: 0.2 });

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
  // lush feathery arching palm (areca / kentia style): alpha-tested pinnate frond texture on curved, tapered ribbons — replaces the stacked-disc bamboo
  const frondTex = util.makeCanvasTexture(cv(128, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const n = 30;
    for (let i = 0; i < n; i++) {
      const t = i / n, y = h * (0.97 - t * 0.93), len = (w * 0.47) * Math.sin(Math.PI * (0.12 + 0.88 * (1 - t))) * (0.45 + 0.55 * (1 - t * 0.55));
      for (const sd of [-1, 1]) {
        const gr = g.createLinearGradient(w / 2, y, w / 2 + sd * len, y - 20);
        gr.addColorStop(0, '#3f7a35'); gr.addColorStop(1, t % 0.2 < 0.1 ? '#79b34a' : '#5f9a3d');
        g.strokeStyle = gr; g.lineWidth = 7.5 - t * 2.5; g.lineCap = 'round';
        g.beginPath(); g.moveTo(w / 2, y); g.quadraticCurveTo(w / 2 + sd * len * 0.6, y - 4 - len * 0.08, w / 2 + sd * len, y - 22 - len * 0.18); g.stroke();
      }
    }
    g.strokeStyle = '#2f5f2a'; g.lineWidth = 3; g.beginPath(); g.moveTo(w / 2, h); g.lineTo(w / 2, h * 0.03); g.stroke();
  }), true);
  frondTex.wrapS = frondTex.wrapT = THREE.ClampToEdgeWrapping;
  P.frond = std({ map: frondTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.65, color: 0xffffff });
  const frondGeo = (L, W, arch, droop) => {
    const N = 14, pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, f = t * L, y = arch * t - droop * t * t, wd = W * 0.5 * Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.95)) ** 0.7;
      pos.push(f, y, -wd, f, y, wd); uv.push(1, t, 0, t);   // u across (0..1), v along the blade
      if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  };
  const palm = (S, cx, cz, y0, seed = 1) => {
    const r = rng(seed * 977 + 13);
    const canes = [[0, 0, 1.25], [0.17, 0.1, 1.0], [-0.15, -0.14, 1.12], [0.08, -0.26, 0.85], [-0.05, 0.27, 0.95]];
    for (const [dx, dz, ch] of canes) {
      const hh = ch * (0.92 + r() * 0.16);
      S.cyl(0.012, 0.018, hh, P.cane, cx + dx * 0.5, y0, cz + dz, 6);
      const nF = 11;
      for (let k = 0; k < nF; k++) {
        const az = (k / nF) * PI * 2 + r() * 0.5, L = 0.5 + r() * 0.28, tilt = 0.55 + r() * 0.55;
        const m = new THREE.Mesh(frondGeo(L, 0.3, tilt * L * 0.55, 0.42 * L * (0.7 + r() * 0.6)), P.frond);
        m.rotation.y = -az; m.position.set(cx + dx * 0.5, y0 + hh - 0.02 + k * 0.012, cz + dz); S.g.add(m);
      }
    }
    for (let k = 0; k < 7; k++) {   // low ground-level fronds
      const az = (k / 7) * PI * 2 + r(), L = 0.42 + r() * 0.25;
      const m = new THREE.Mesh(frondGeo(L, 0.3, 0.28 * L, 0.3 * L), P.frond); m.rotation.y = -az; m.position.set(cx, y0 + 0.06, cz); S.g.add(m);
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
  // 3 crisp white vertical cube sconces on the SOUTH face of the south column (Y 1.45 / 1.85 / 2.25) with a subtle warm up/down glow
  const sconceGlows = [];
  for (const y of [1.45, 1.85, 2.25]) { S1.box(0.12, 0.12, 0.04, P.white, -2.32, y - 0.06, -1.46); sconceGlows.push(glow(F1, -2.32, y, -1.52, 0.5, 0xffc27a, 0.45)); }
  // two white rectangular planters between the columns with lush feathery multi-frond areca palms
  for (const pz of [-0.48, 0.86]) { S1.box(0.47, 0.62, 0.90, P.potWhite, -2.32, 0, pz); S1.box(0.43, 0.02, 0.86, P.brown, -2.32, 0.60, pz); palm(S1, -2.32, pz, 0.62, pz > 0 ? 2 : 1); }
  // tall potted ficus in a white round pot in front of the South concrete column
  await place('potted_plant_01', { x: -2.32, y: 0, z: -1.78, h: 1.75, parent: F1 });

  // ---------------------------------------------------------------- 1NP · LIVING ROOM
  S1.plane(2.4, 2.6, P.rug, -2.5, 0.008, -3.4);
  // black leather L-sectional: main run on the south wall (X -2.9..-0.5), chaise extending North along the floating stairs (X -0.85)
  const sofaRun = (cx, cz, lenX, lenZ) => { S1.box(lenX, 0.2, lenZ, P.leather, cx, 0.08, cz); S1.box(lenX - 0.04, 0.16, lenZ - 0.04, P.leather, cx, 0.28, cz); };
  sofaRun(-1.7, -4.75, 2.4, 0.9); S1.box(2.4, 0.5, 0.2, P.leather, -1.7, 0.28, -5.15); S1.box(0.18, 0.28, 0.9, P.leather, -2.81, 0.28, -4.75);
  sofaRun(-1.12, -3.35, 0.88, 1.95); S1.box(0.18, 0.48, 1.95, P.leather, -0.76, 0.28, -3.35);
  for (const hx of [-2.3, -1.7, -1.1]) S1.box(0.38, 0.16, 0.10, P.leather, hx, 0.78, -5.12);          // adjustable headrests
  for (const [x, z, m, r] of [[-2.35, -4.95, P.pillowGreen, 0.2], [-1.35, -4.95, P.pillowGrey, -0.2], [-0.95, -2.75, P.pillowGreen, 0.1]]) S1.box(0.40, 0.38, 0.12, m, x, 0.46, z, r);
  // exact round 2-tone coffee table: white top (r 0.48) on a dark-grey drum base, total height 0.36 m
  S1.cyl(0.48, 0.48, 0.05, P.white, -2.40, 0.31, -3.40, 44); S1.cyl(0.34, 0.34, 0.31, P.slateGrey, -2.40, 0, -3.40, 36);
  S1.box(0.28, 0.04, 0.2, P.charcoal, -2.30, 0.36, -3.45, 0.3);
  // horizontal grey abstract painting on the South wall above the sofa (wall face Z = -5.22), fiddle-leaf fig in the SE corner by the stairs
  framed(S1, artGrey, 1.2, 0.9, -1.90, 1.65, -5.22, 0);
  // (stray calathea + pot removed: its 1.1 m leaf spread poked through the South window in the Living view)
  // Corten chimney breast (GLB: X -5.50..-5.12, Z -4.35..-3.15, tiled, flush glass-front insert) — NO TV on it.
  // TV / floating console / soundbar / fireplace / snake plants / robot dock are BAKED into family_home.glb (v4_heroes.py)
  const tvMats = bakedMats('TV_Screen_OLED');
  for (const m of tvMats) { m.color.setHex(0x0b0c10); m.roughness = 0.12; m.metalness = 0.08; m.envMapIntensity = 0.35; m.lightMapIntensity = 0; }   // deep glossy charcoal OLED glass (stays black under warm light)
  const tvGlow = glow(F1, -4.7, 1.32, -2.35, 3.0, 0x7aa7ff, 0.5);
  fx.tv = { mats: tvMats, setOn(on) { for (const m of tvMats) { m.emissive.setHex(0xffffff); m.emissiveMap = screenTex; m.emissiveIntensity = on ? 1.35 : 0; m.needsUpdate = true; } tvGlow.level = on ? 1 : 0; } };
  fx.tv.setOn(false);
  // warm ember glow inside the Corten firebox (flush insert X -5.12, Z -3.75, Y 0.75)
  const emberGlow = glow(F1, -5.08, 0.75, -3.75, 1.2, 0xff6a20, 0.7); emberGlow.level = 0.6;
  // big black drum pendant over the lounge (r 0.38, Y 2.05)
  const livingEm = emissiveMat(0xffe2b0);
  drum(F1, livingEm, -2.40, 2.05, -3.40, 0.38, 0.42, 3.3);
  // entry L-shaped linear ceiling light, aligned to the vestibule centre (Y 2.37)
  const entryEm = emissiveMat(0xfff0d8);
  for (const [w, d, x, z] of [[0.08, 1.5, -0.93, 4.20], [0.70, 0.08, -1.28, 4.99]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), entryEm); m.position.set(x, 2.355, z); F1.add(m); }
  // horizontal linear sconce above the forest painting on the cream hall wall
  const sconceEm = emissiveMat(0xffe2b0); { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.07), sconceEm); m.position.set(-2.30, 2.03, 2.845); F1.add(m); }
  fixture('living', { emissive: [livingEm, entryEm, sconceEm], glows: [glow(F1, -2.40, 1.9, -3.40, 1.6, 0xffc27a, 0.9), pool(F1, -2.40, 0.03, -3.40, 2.4, 0xffb868, 0.5), glow(F1, -0.93, 2.3, 4.2, 1.2, 0xfff0d8, 0.45), glow(F1, -2.30, 2.0, 2.78, 0.9, 0xffd9a0, 0.4)], peak: 2.4 });

  // ---------------------------------------------------------------- 1NP · DINING (honey oiled oak table, 5 modern chairs, 2 black drum pendants)
  S1.box(0.95, 0.05, 1.90, P.honey, -4.02, 0.72, 0.20);
  for (const sx of [-0.4, 0.4]) for (const sz of [-0.85, 0.85]) S1.box(0.07, 0.72, 0.07, P.honey, -4.02 + sx, 0, 0.20 + sz);
  for (const sx of [-0.43, 0.43]) S1.box(0.012, 0.003, 1.78, P.walnut, -4.02 + sx, 0.771, 0.20);          // perimeter expansion groove
  for (const sz of [-0.91, 0.91]) S1.box(0.86, 0.003, 0.012, P.walnut, -4.02, 0.771, 0.20 + sz);
  [[-4.30, -0.25, 0], [-4.30, 0.65, 1], [-3.74, -0.25, 1], [-3.74, 0.65, 0], [-4.02, -0.55, 0]].forEach(([x, z, k]) => S1.cyl(0.17, 0.17, 0.006, k ? P.placematB : P.placematA, x, 0.771, z, 28));
  for (const [cx, cz, f] of [[-4.335, -0.25, '+x'], [-4.335, 0.65, '+x'], [-3.705, -0.25, '-x'], [-3.705, 0.65, '-x'], [-4.02, -0.63, '+z']]) await place('dining_chair_02', { x: cx, y: 0, z: cz, ry: rotFace[f], h: 0.85, parent: F1 });
  await place('ceramic_vase_02', { x: -4.02, y: 0.77, z: 0.20, h: 0.32, parent: F1 });
  const dineEm = emissiveMat(0xffe2b0);
  drum(F1, dineEm, -4.02, 2.08, -0.25, 0.22, 0.3, 3.0); drum(F1, dineEm, -4.02, 2.08, 0.65, 0.22, 0.3, 3.0);
  fixture('dining', { emissive: [dineEm], glows: [glow(F1, -4.02, 1.9, -0.25, 0.9, 0xffc27a, 0.85), glow(F1, -4.02, 1.9, 0.65, 0.9, 0xffc27a, 0.85), pool(F1, -4.02, 0.04, 0.20, 2.4, 0xffb868, 0.5), ...sconceGlows], peak: 2.2 });

  // ---------------------------------------------------------------- 1NP · KITCHEN — ref_28: everything on the WEST counter, ZERO items in the 1.30 m walking aisle
  // induction cooktop + sink + faucet are baked into the GLB; only the espresso machine sits on the counter
  await place('espresso_machine', { x: -5.20, y: 0.905, z: 3.95, ry: rotFace['-x'], parent: F1 });
  // (stray kitchen calathea removed: leaves clipped through the West wall onto the terrace)
  const kitchenEm = emissiveMat(0xfff0d8);
  { const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.015, 2.0), kitchenEm); m.position.set(-5.32, 1.49, 4.70); F1.add(m); }   // LED strip under the West upper cabinets
  fixture('kitchen', { emissive: [kitchenEm], glows: [glow(F1, -5.30, 1.46, 4.70, 1.6, 0xfff0d8, 0.5), pool(F1, -4.30, 0.04, 4.30, 2.0, 0xffb868, 0.4)], peak: 2.4, color: 0xffe2b0 });

  // ---------------------------------------------------------------- 1NP · FRONT ENTRY VESTIBULE (X -1.85..0, Z 2.95..5.45)
  S1.box(0.36, 0.45, 1.0, P.brown, -1.60, 0, 3.62); S1.box(0.34, 0.06, 0.98, P.fabricTaupe, -1.60, 0.45, 3.62);   // shoe bench under the coat niche
  for (const z of [3.3, 3.6, 3.9]) S1.box(0.10, 0.03, 0.03, P.brass, -1.775, 1.62, z);
  S1.plane(0.9, 0.55, P.charcoal, -0.90, 0.012, 5.10);                                                          // dark doormat inside the front door
  framed(S1, artForest, 0.8, 1.0, -2.30, 1.45, 2.88, PI);                                                       // green forest painting on the cream hall wall (faces the Great Room)
  framed(S1, artLarge, 1.3, 1.0, 0.90, 2.35, -0.93, 0);

  // ---------------------------------------------------------------- 2NP · MEZZANINE (X 0..2.4, Z -5.2..-1.0)
  framed(S2, artPortrait, 0.7, 0.95, 1.15, 2.95, -5.205, 0);                                                    // B&W portrait on the deep-red SOUTH accent wall
  S2.box(0.3, 1.9, 0.9, P.white, 2.2, Y_2NP, -4.75); for (let i = 1; i < 5; i++) { S2.box(0.28, 0.02, 0.86, P.white, 2.2, Y_2NP + i * 0.36, -4.75); }
  for (let i = 0; i < 4; i++) for (let k = 0; k < 5; k++) S2.box(0.2, 0.26, 0.06, [P.redFab, P.charcoal, P.ochreFab, P.greenFab, P.beige][(i + k) % 5], 2.18, Y_2NP + 0.38 + i * 0.36, -5.10 + k * 0.08 + (i % 2) * 0.35);
  // VÁŽKA chaise + upright piano + stool are baked into the GLB
  // braided-trunk Pachira in a white pot in the NE mezzanine corner (replaces the primitive Christmas-tree cone) (X 1.15, Z -1.55)
  S2.cyl(0.19, 0.12, 0.55, P.potWhite, 1.15, Y_2NP, -1.55, 20);
  await place('pachira_aquatica_01', { x: 1.15, y: Y_2NP + 0.55, z: -1.55, h: 1.45, keep: '_d$', parent: F2 });
  S2.plane(1.7, 2.0, P.rugGrey, 1.1, Y_2NP + 0.012, -3.5);
  const mzLampMat = emissiveMat(0xffe0b0);
  { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.025, 20), P.brass), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 8), P.brass), sh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.34, 24, 1, true), mzLampMat);
    mzLampMat.side = THREE.DoubleSide; b.position.y = 0.013; pole.position.y = 0.76; sh.position.y = 1.62; g.add(b, pole, sh); g.position.set(0.4, Y_2NP, -4.9); F2.add(g); }
  fixture('mezz', { emissive: [mzLampMat], glows: [glow(F2, 0.4, Y_2NP + 1.62, -4.9, 1.4, 0xffc27a, 0.9), pool(F2, 0.7, Y_2NP + 0.03, -4.4, 1.9, 0xffb868, 0.45)], peak: 2.2 });

  // ---------------------------------------------------------------- 2NP · MASTER BEDROOM (X 2.52..5.51, Z -5.21..-1.91)
  const bed = (S, cx, cz, w, len, head, o) => {
    const dir = { '+x': [1, 0], '-x': [-1, 0], '-z': [0, -1], '+z': [0, 1] }[head];
    const alongX = dir[0] !== 0; const sx = alongX ? len : w, sz = alongX ? w : len;
    S.box(sx, 0.24, sz, o.frame || P.oak, cx, Y_2NP, cz);
    S.box(sx - 0.06, 0.2, sz - 0.06, P.linen, cx, Y_2NP + 0.24, cz);
    S.box(alongX ? 0.1 : w + 0.1, o.hbH, alongX ? w + 0.1 : 0.1, o.hb || P.fabricTaupe, cx + dir[0] * (len / 2 - 0.05), Y_2NP, cz + dir[1] * (len / 2 - 0.05));
    S.box(alongX ? len * 0.62 : w - 0.04, 0.07, alongX ? w - 0.04 : len * 0.62, o.duvet, cx - dir[0] * len * 0.19, Y_2NP + 0.44, cz - dir[1] * len * 0.19);
    for (const sp of o.pillows) S.box(alongX ? 0.3 : 0.6, 0.12, alongX ? 0.6 : 0.3, P.white, cx + dir[0] * (len / 2 - 0.32) + (alongX ? 0 : sp), Y_2NP + 0.44, cz + dir[1] * (len / 2 - 0.32) + (alongX ? sp : 0));
  };
  // double OAK bed with oak headboard against the EAST wall (head '+x'), centre X 4.45, Z -3.45 — matches ref_20.jpg (RIGHT when looking South)
  // (master bed frame + linen are baked into the GLB)
  const phMats = []; const phGlows = [];
  for (const nz of [-4.55, -2.35]) {                                                                              // 2 oak nightstands + lamps flanking the bed on East wall
    S2.box(0.44, 0.5, 0.5, P.oak, 5.22, Y_2NP, nz); S2.box(0.01, 0.16, 0.4, P.walnut, 4.995, Y_2NP + 0.28, nz);
    S2.cyl(0.05, 0.06, 0.02, P.brass, 5.22, Y_2NP + 0.5, nz, 10); S2.cyl(0.012, 0.012, 0.2, P.brass, 5.22, Y_2NP + 0.52, nz, 6);
    const em = emissiveMat(0xffe0b0); phMats.push(em); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.18, 16, 1, true), em); em.side = THREE.DoubleSide; sh.position.set(5.22, Y_2NP + 0.82, nz); F2.add(sh);
    phGlows.push(glow(F2, 5.22, Y_2NP + 0.82, nz, 0.85, 0xffc27a, 0.85), pool(F2, 5.0, Y_2NP + 0.03, nz, 1.2, 0xffb868, 0.4));
  }
  fixture('master', { emissive: phMats, glows: phGlows, peak: 1.6 });
  S2.plane(2.4, 2.2, P.rug, 4.15, Y_2NP + 0.015, -3.45);
  // panoramic landscape painting above the headboard on the East wall
  framed(S2, artLarge, 1.7, 0.62, 5.47, Y_2NP + 1.95, -3.45, -PI / 2);
  // frosted-glass sliding wardrobe is baked into the GLB
  // potted ficus near the SW corner (left of balcony door in ref_20.jpg)
  await place('potted_plant_01', { x: 3.30, y: Y_2NP, z: -4.72, h: 1.5, parent: F2 });
  // 2NP stair landing (ref_37): braided-trunk Ficus benjamina in a tall white tapered pot beside the glass stair railing
  S2.cyl(0.19, 0.12, 0.62, P.potWhite, 2.85, Y_2NP, 0.55, 20);
  await place('pachira_aquatica_01', { x: 2.85, y: Y_2NP + 0.62, z: 0.55, h: 1.35, keep: '_d$', parent: F2 });

  // ---------------------------------------------------------------- 2NP · BATHROOM (X 3.76..5.51, Z -1.79..1.54) — ref_21 / ref_35 / ref_36 / ref_05 / ref_06
  // looking EAST from the doorway: LEFT = -Z (South: shower + toilet), CENTRE = full-height window, RIGHT = +Z (North: vanity, then built-in tub)
  const bb = (x0, x1, y0, y1, z0, z1, mat) => S2.box(x1 - x0, y1 - y0, z1 - z0, mat, (x0 + x1) / 2, y0, (z0 + z1) / 2);
  // CENTRE-LEFT · (Z -0.40..+0.30) open beige-tiled reveal to the full-height wood-framed window — nothing in front of it
  // vanity, basin, tap, mirror + backlight and oak shelves are baked into the GLB
  const mirrorMat = bakedMats('Mirror_Backlight_Glow'), vanGlow = bakedMats('Vanity_Underglow');
  // ceiling LED strip + 2 recessed spots in the vanity soffit
  const bathLed = emissiveMat(0xfff0d8); bb(5.10, 5.20, 3.54, 3.57, 0.34, 0.90, bathLed);
  const bathSpots = [0.45, 0.80].map((sz) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.015, 16), emissiveMat(0xfff0d8)); m.position.set(5.15, 3.565, sz); F2.add(m); return m.material; });
  fixture('bath', { emissive: [...mirrorMat, ...vanGlow, bathLed, ...bathSpots], glows: [glow(F2, 5.15, 3.45, 0.62, 1.8, 0xfff0d8, 0.55), pool(F2, 4.4, Y_2NP + 0.03, -0.1, 1.6, 0xfff0d8, 0.35)], peak: 2.6, color: 0xfff4e0 });
  // tub, fittings, towel rail and towels are baked into the GLB
  S2.plane(0.8, 1.1, P.rugGrey, 4.3, Y_2NP + 0.012, -0.05);

  // ---------------------------------------------------------------- 2NP · GREEN BEDROOM (X 0.13..2.72, Z 1.62..5.72)
  // bed tucked into the SW corner (X 0.90, Z 2.78, 1.40 x 2.05, head '-z' against the South wall)
  bed(S2, 0.90, 2.70, 1.40, 2.05, '-z', { hbH: 0.95, duvet: P.greenFab, pillows: [-0.3, 0.3] });
  await place('side_table_01', { x: 1.85, y: Y_2NP, z: 1.95, h: 0.5, parent: F2 });
  S2.plane(1.3, 1.6, P.rug, 1.65, Y_2NP + 0.015, 3.30);
  // wardrobe on the East wall SOUTH segment (X 2.10..2.70, Z 1.70..3.00); desk + chair on the East wall NORTH segment (Z 4.45..5.55) — the doorway (Z 3.10..3.95) between them and the North balcony door stay clear
  S2.box(0.6, 2.3, 1.3, P.white, 2.40, Y_2NP, 2.35); for (const dz of [-0.325, 0.325]) S2.box(0.012, 1.9, 0.02, P.steel, 2.093, Y_2NP + 0.2, 2.35 + dz);
  S2.box(0.6, 0.04, 1.0, P.oak, 2.40, Y_2NP + 0.72, 5.05); S2.box(0.5, 0.72, 0.04, P.oak, 2.40, Y_2NP, 4.58); S2.box(0.5, 0.72, 0.04, P.oak, 2.40, Y_2NP, 5.52);
  await place('vitra_office', { x: 2.35, y: Y_2NP, z: 5.05, ry: rotFace['+x'], parent: F2 });
  const greenMat = emissiveMat(0xe8ffcf);
  { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.035, 28), greenMat); g.position.set(1.4, Y_2NP + 2.35, 3.65); F2.add(g); }
  fixture('green', { emissive: [greenMat], glows: [glow(F2, 1.4, Y_2NP + 2.3, 3.65, 2.2, 0xe8ffd0, 0.6), pool(F2, 1.4, Y_2NP + 0.03, 3.65, 2.0, 0xe8ffd0, 0.3)], peak: 2.2, color: 0xf0ffe0 });

  // ---------------------------------------------------------------- 2NP · STUDY / BEDROOM 2 (X 2.84..5.51, Z 1.66..5.79)
  // sleek wooden daybed 1.00 x 2.05 m with throw pillows along the EAST wall (X 4.51..5.51, Z 2.15..4.20)
  bed(S2, 5.01, 3.175, 1.0, 2.05, '+z', { hbH: 0.75, hb: P.oak, frame: P.oak, duvet: P.fabricCream, pillows: [0] });
  for (const [dz, m] of [[-0.35, P.ochreFab], [0.0, P.greenFab], [0.35, P.fabricTaupe]]) S2.box(0.34, 0.28, 0.12, m, 5.30, Y_2NP + 0.44, 2.85 + dz * 0.4 + 0.1, 0);
  S2.box(0.4, 0.45, 0.45, P.oak, 5.25, Y_2NP, 4.55);
  await place('olive_plant', { x: 4.82, y: Y_2NP, z: 5.12, h: 1.05, parent: F2 });
  // white study desk + chair in the West-North corner (West wall, Z 4.0..5.3) — clear of the North balcony window/door (X 3.55..4.45)
  S2.box(0.6, 0.04, 1.3, P.white, 3.14, Y_2NP + 0.72, 4.65); S2.box(0.04, 0.72, 0.5, P.white, 3.14, Y_2NP, 4.05); S2.box(0.04, 0.72, 0.5, P.white, 3.14, Y_2NP, 5.25);
  await place('vitra_office', { x: 3.30, y: Y_2NP, z: 4.65, ry: rotFace['-x'], parent: F2 });
  // bookshelf on the South wall (X 3.80..5.10, Z 1.66..1.98) clear of the doorway (X 2.84..3.69)
  S2.box(1.3, 2.0, 0.32, P.walnut, 4.45, Y_2NP, 1.82);
  for (let i = 1; i < 5; i++) S2.box(1.26, 0.02, 0.30, P.oak, 4.45, Y_2NP + i * 0.4, 1.83);
  for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) S2.box(0.14, 0.28, 0.2, [P.redFab, P.charcoal, P.ochreFab, P.greenFab, P.beige][(i + k) % 5], 3.95 + k * 0.17, Y_2NP + 0.43 + i * 0.4, 1.84);
  S2.plane(1.7, 1.3, P.rugGrey, 3.9, Y_2NP + 0.015, 3.4);
  const deskLampMat = emissiveMat(0xffe0b0);
  { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 16), P.black), arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.38, 6), P.black), sh = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.11, 18, 1, true), deskLampMat);
    deskLampMat.side = THREE.DoubleSide; arm.position.set(0, 0.2, 0); arm.rotation.z = 0.35; sh.position.set(-0.07, 0.36, 0); sh.rotation.x = PI; g.add(b, arm, sh); g.position.set(3.05, Y_2NP + 0.74, 4.95); F2.add(g); }
  fixture('study', { emissive: [deskLampMat], glows: [glow(F2, 2.98, Y_2NP + 1.1, 4.95, 0.9, 0xffc27a, 0.9), pool(F2, 3.3, Y_2NP + 0.76, 4.65, 0.8, 0xffc880, 0.5)], peak: 2.6 });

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
  fixture('garage', { emissive: [garMat], glows: [glow(GAR, 3.40, -0.5, 0.0, 2.6, 0xe8f0ff, 0.6), glow(GAR, 3.40, -0.5, 3.2, 2.6, 0xe8f0ff, 0.6), pool(GAR, 3.40, Y_GAR + 0.02, 1.8, 3.6, 0xe8f0ff, 0.28), pool(GAR, 3.40, Y_GAR + 0.02, -3.1, 2.4, 0xe8f0ff, 0.22)], peak: 3, color: 0xf2f6ff });

  // ---------------------------------------------------------------- EXTERIOR · west covered patio (Y -0.04): dining set, grill fire, strings, heat pump
  const SE = new Static(); const pa = SE; const PY = -0.04;
  // clean tiled deck (ref_12 / ref_13): no dining set — only a compact smart grill at the South end
  { const gx = -7.60, gz = -4.80;
    pa.box(0.74, 0.07, 0.49, P.black, gx, PY, gz);                                   // recessed toe-kick plinth
    pa.box(0.80, 0.70, 0.55, P.stone, gx, PY + 0.07, gz);                            // stone-clad body
    pa.box(0.82, 0.02, 0.57, P.steel, gx, PY + 0.77, gz);                            // brushed-steel trim band
    pa.box(0.78, 0.03, 0.53, P.steel, gx, PY + 0.79, gz); pa.box(0.72, 0.02, 0.47, P.black, gx, PY + 0.82, gz);   // chamfered lid (stepped bevel) over dark fire-bowl insert
    for (const dz of [-0.17, 0.17]) { pa.box(0.03, 0.03, 0.02, P.steel, gx - 0.41, PY + 0.60, gz + dz); }          // handle standoffs
    const hd = pa.cyl(0.012, 0.012, 0.42, P.steel, gx - 0.43, PY + 0.60, gz, 12); hd.rotation.x = PI / 2; hd.position.set(gx - 0.43, PY + 0.615, gz);   // brushed-steel handle bar
    for (const dz of [-0.22, 0.22]) pa.box(0.015, 0.28, 0.015, P.steel, gx - 0.405, PY + 0.28, gz + dz);          // vertical door-pull inlay trim
  }
  S1.bake(F1, 'Static1NP'); S2.bake(F2, 'Static2NP'); SB.bake(BAL, 'StaticBalcony'); SG.bake(GAR, 'StaticGarage'); SE.bake(EXT, 'StaticExterior');
  F1.add(util.mergeModelByMaterial(drumLamps));
  const fire = new THREE.Group(); fire.position.set(-7.60, PY + 0.84, -4.80); fire.name = 'GrillFire'; EXT.add(fire);
  const logMat = std({ color: 0x2a1a10, roughness: 1 });
  for (const [lx, lz, lr] of [[0, -0.12, 0.2], [0.02, 0.12, -0.25], [-0.05, 0, 1.4]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.55, 8), logMat); l.rotation.set(PI / 2, 0, lr); l.position.set(lx, 0.06, lz); fire.add(l); }
  const flames = [];
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.6), new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.position.set((i - 2) * 0.07, 0.3, ((i * 37) % 5 - 2) * 0.05); m.rotation.y = i * 0.9; m.renderOrder = 9; fire.add(m); flames.push(m); }
  const emberGeo = new THREE.BufferGeometry(); const EN = 28; const ePos = new Float32Array(EN * 3); const eSeed = new Float32Array(EN);
  for (let i = 0; i < EN; i++) eSeed[i] = Math.random() * 10;
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xff8a30, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
  embers.frustumCulled = false; embers.renderOrder = 9; fire.add(embers);
  const fireGlow = glow(EXT, -7.60, 1.2, -4.80, 2.6, 0xff8a3c, 0.8);
  fx.fire = { group: fire, on: false, level: 0, setOn(on) { this.on = on; fire.visible = on; fireGlow.level = on ? 1 : 0; } };
  fx.fire.setOn(false);
  // patio string light: NO wire arcs — a straight row of warm bulbs tucked under the white awning cassette lip (X -6.0, Y 2.04)
  const strings = new THREE.Group(); EXT.add(strings);
  const sPts = [];
  for (let i = 0; i < 9; i++) sPts.push(-6.03, 2.03, -1.55 + i * 0.4);
  const bulbGeo = new THREE.BufferGeometry(); bulbGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPts, 3));
  const bulbs = new THREE.Points(bulbGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffd18a, size: 0.26, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, sizeAttenuation: true, fog: false }));
  bulbs.frustumCulled = false; bulbs.renderOrder = 8; bulbs.visible = false; strings.add(bulbs);
  const stringPool = pool(EXT, -7.05, -0.03, -0.35, 3.4, 0xffb868, 0.3);
  fx.strings = { setLevel(v) { bulbs.material.opacity = v * 0.95; bulbs.visible = v > 0.01; stringPool.level = v; }, level: 0 };
  fx.strings.setLevel(0);

  // Wallachian AC / heat pump: outdoor unit east of the house
  const hp = new THREE.Group(); hp.position.set(6.3, ctx.groundY(6.3, -3.0) + 0.03, -3.0); EXT.add(hp);
  const hpBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.75, 0.95), P.white); hpBody.position.y = 0.4; hp.add(hpBody);
  const hpBase = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 1.05), P.stone); hpBase.position.y = 0.025; hp.add(hpBase);
  const fanGroup = new THREE.Group(); fanGroup.position.set(0.21, 0.42, 0); hp.add(fanGroup);
  const grille = new THREE.Mesh(new THREE.CircleGeometry(0.33, 28), P.black); grille.rotation.y = PI / 2; grille.position.set(0.205, 0.42, 0); hp.add(grille);
  for (let i = 0; i < 4; i++) { const bl = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.3, 0.07), P.steel); bl.position.set(0, 0.12, 0); const arm = new THREE.Group(); arm.rotation.x = i * PI / 2; arm.add(bl); fanGroup.add(arm); }
  const hpLed = emissiveMat(0x66ffaa); const led = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.025, 0.05), hpLed); led.position.set(0.205, 0.7, 0.35); hp.add(led);
  fx.heatpump = { fan: fanGroup, led: hpLed, speed: 0, setLevel(v) { this.speed = v; hpLed.emissive.setHex(v > 0 ? 0x66ffaa : 0x000000); hpLed.emissiveIntensity = v > 0 ? 2.2 : 0; } };
  fx.heatpump.setLevel(0);

  // ================================================================ ROBOT VACUUM (clean wall / furniture collision)
  const bakedVac = cutaway.vacuum;
  const vac = bakedVac ? bakedVac.group : new THREE.Group(); if (!bakedVac) vac.name = 'RobotVacuum';
  const vBody = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.075, 28), std({ color: 0xe9e9ea, roughness: 0.35 })); vBody.position.y = 0.045;
  const vTop = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.012, 28), P.black); vTop.position.y = 0.088;
  const vLid = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 12), P.charcoal); vLid.position.set(0.04, 0.11, 0);
  const vLedMat = emissiveMat(0x59e0ff); const vLed = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.006, 6, 28), vLedMat); vLed.rotation.x = PI / 2; vLed.position.y = 0.096;
  const vBump = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.03, 28, 1, true, -0.9, 1.8), P.charcoal); vBump.position.set(0, 0.04, 0); vBump.rotation.y = PI / 2;
  if (!bakedVac) { vac.add(vBody, vTop, vLid, vLed, vBump); F1.add(vac); }
  const dock = { x: -4.85, z: -5.00 };
  const obstacles = [[-3.0, -1.8, -3.9, -2.9], [-5.5, -4.85, -5.3, -1.5]]; // [x0,x1,z0,z1]: coffee table, chimney breast + planters + TV console
  const bounds = { x0: -5.15, x1: -1.5, z0: -4.7, z1: -1.5 };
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

  // ---------------------------------------------------------------- dusk interior lighting (evening / dinner): warm golden point lights
  const duskLights = [];
  const dl = (parent, color, x, y, z, I, dist = 6.5) => { const L = new THREE.PointLight(color, 0, dist, 2); L.position.set(x, y, z); L.visible = false; parent.add(L); duskLights.push({ L, I }); return L; };
  dl(F1, 0xff7a2a, -4.55, 0.7, -3.75, 7, 5);     // fireplace firebox amber glow -> floor + corten tiles
  dl(F1, 0xffc27a, -2.40, 1.75, -3.40, 4, 6);     // living pendant
  dl(F1, 0xffc27a, -2.30, 1.9, -1.2, 3.5, 4.5);     // concrete-column sconces
  dl(F1, 0xffb866, -4.02, 1.8, 0.20, 11, 6.5);      // dining pendants
  dl(F1, 0xffd9a0, -4.6, 1.4, 4.4, 5, 5);           // kitchen LED strip
  dl(F2, 0xffd9a8, 5.0, Y_2NP + 1.8, 0.0, 8, 4.8);  // bathroom cove LEDs + mirror glow
  dl(F2, 0xffc27a, 1.2, Y_2NP + 1.9, -3.2, 7, 6);   // mezzanine lamp
  dl(F2, 0xffc27a, 4.0, Y_2NP + 1.1, -3.45, 6, 5.5);// master nightstand lamps
  fx.setDusk = (v) => { for (const d of duskLights) { d.L.intensity = d.I * v; d.L.visible = v > 0.01; } emberGlow.level = 0.6 + 0.15 * v; };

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
