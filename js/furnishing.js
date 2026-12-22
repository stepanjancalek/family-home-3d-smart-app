// furnishing.js — branded GLB placement + procedural cabinetry / beds / fixtures at real-world scale.
// Static procedural pieces are baked per room into a handful of draw calls (merged by material).
import * as THREE from 'three';

const PI = Math.PI;
const Y_2NP = 1.45;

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
    sph(r, mat, x, y, z, sy = 1) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), mat); m.position.set(x, y, z); m.scale.y = sy; this.g.add(m); return m; }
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

  // ================================================================ 1NP · LIVING ROOM
  const F1 = G.f1, F2 = G.f2, GAR = G.garage, BAL = G.balcony, EXT = G.exterior;
  const S1 = new Static(), S2 = new Static(), SG = new Static(), SB = new Static();
  const living = S1;
  living.plane(3.0, 2.8, P.rug, -4.05, 0.02, 1.1); // low-pile rug, +2 cm clearance
  // TV console (oak) + TV on the SOLID kitchen-divider wall (Z=-1.15 face), facing +Z into the living room
  living.box(1.9, 0.42, 0.4, P.oak, -4.05, 0.0, -0.93); living.box(1.86, 0.01, 0.02, P.black, -4.05, 0.36, -0.72);
  // coffee table: round white top on oak base
  living.cyl(0.46, 0.46, 0.035, P.white, -4.05, 0.38, 1.3, 40); living.cyl(0.07, 0.07, 0.38, P.oak, -4.05, 0, 1.3, 14); living.cyl(0.3, 0.3, 0.025, P.oak, -4.05, 0.0, 1.3, 28);
  // side table by the sofa
  living.cyl(0.24, 0.24, 0.03, P.oak, -2.55, 0.5, 2.75, 24); living.cyl(0.02, 0.02, 0.5, P.black, -2.55, 0, 2.75, 8);
  // books on coffee table
  living.box(0.28, 0.04, 0.2, P.charcoal, -3.95, 0.415, 1.25, 0.3); living.box(0.22, 0.03, 0.16, P.cherry, -3.95, 0.455, 1.25, -0.2);

  // TV (glowing screen toggle)
  const tvMat = std({ color: 0x050506, roughness: 0.18, metalness: 0.2, map: null, emissive: 0xffffff, emissiveMap: screenTex, emissiveIntensity: 0 });
  const tv = new THREE.Group(); tv.name = 'OLED_TV';
  const tvBody = new THREE.Mesh(new THREE.BoxGeometry(1.46, 0.83, 0.04), P.black); tvBody.position.set(-4.05, 1.3, -1.10);
  const tvScr = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.77), tvMat); tvScr.position.set(-4.05, 1.3, -1.077);
  tv.add(tvBody, tvScr); F1.add(tv);
  fx.tv = { group: tv, mat: tvMat, setOn(on) { tvMat.emissiveIntensity = on ? 1.35 : 0; tvMat.color.setHex(on ? 0x000000 : 0x050506); tvGlow.level = on ? 1 : 0; } };
  const tvGlow = glow(F1, -4.05, 1.3, -0.6, 3.2, 0x7aa7ff, 0.55);
  fx.tv.setOn(false);

  // sofa (charcoal leather), facing -Z toward the TV on the divider wall
  const sofa = await place('modern_sofa', { x: -4.05, z: 2.75, ry: rotFace['-z'], parent: F1, own: true, mats: (m) => {
    if (/velvet/i.test(m.name)) { m.map = null; m.color.setHex(0x232326); m.roughness = 0.55; m.metalness = 0.0; }
    if (/leather/i.test(m.name)) { m.color.setHex(0x1b1b1e); m.roughness = 0.5; }
  } });
  fx.handles.sofa = sofa;

  // designer floor lamp (Living Lights) + olive plant
  const floorLampMats = [];
  const lamp = await place('designer_floor_lamp', { x: -2.2, z: 4.55, ry: PI / 2, parent: F1, own: true, mats: (m) => { if (/^Material(\.001)?$/.test(m.name)) floorLampMats.push(m); } });
  const livingGlows = [glow(F1, -2.2, 1.55, 4.55, 1.5, 0xffc27a, 0.95), pool(F1, -2.2, 0.03, 4.55, 1.9, 0xffb868, 0.55), pool(F1, -4.05, 0.03, 1.3, 2.6, 0xffb868, 0.28)];
  // LED cove strip behind the TV console
  const coveMat = emissiveMat(0xffd9a0); const cove = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.02, 0.02), coveMat); cove.position.set(-4.05, 0.46, -0.72); F1.add(cove);
  fixture('living', { emissive: [coveMat, ...floorLampMats], glows: livingGlows, peak: 2.4 });
  await place('olive_plant', { x: -5.05, z: 4.85, ry: 0.6, parent: F1 });
  fx.handles.lamp = lamp;

  // ================================================================ 1NP · KITCHEN & DINING
  const kit = S1;
  const baseH = 0.86, ctH = 0.04, depth = 0.6;
  // west run (X=-5.45 side): Z from -4.95 .. -1.5; back run (Z=-5.45 side): X from -5.55 .. -2.3
  const run = (axis, from, to, fixedPos) => {
    const n = Math.round(Math.abs(to - from) / 0.6); const step = (to - from) / n;
    for (let i = 0; i < n; i++) {
      const c = from + step * (i + 0.5);
      if (axis === 'z') { kit.box(depth - 0.02, baseH, Math.abs(step) - 0.01, P.cherry, fixedPos, 0, c); kit.box(0.015, 0.012, Math.abs(step) - 0.2, P.brass, fixedPos + depth / 2 + 0.005, 0.74, c); }
      else { kit.box(Math.abs(step) - 0.01, baseH, depth - 0.02, P.cherry, c, 0, fixedPos); kit.box(Math.abs(step) - 0.2, 0.012, 0.015, P.brass, c, 0.74, fixedPos + depth / 2 + 0.005); }
    }
  };
  const wallX = -5.55 + depth / 2; // cabinet centre line along the west wall
  const wallZ = -5.55 + depth / 2;
  run('z', -4.95, -1.5, wallX);
  run('x', -5.25, -4.25, wallZ); run('x', -3.55, -2.95, wallZ);
  // counters (white)
  kit.box(depth + 0.02, ctH, 3.46, P.counter, wallX + 0.005, baseH, -3.22);
  kit.box(1.02 + 0.02, ctH, depth + 0.02, P.counter, -4.76, baseH, wallZ);
  kit.box(0.62, ctH, depth + 0.02, P.counter, -3.27, baseH, wallZ);
  // sink
  kit.box(0.46, 0.02, 0.5, P.steel, wallX + 0.02, baseH + ctH, -3.35); kit.cyl(0.012, 0.012, 0.3, P.steel, wallX - 0.2, baseH + ctH, -3.35, 8);
  // upper cabinets (avoid windows)
  kit.box(0.35, 0.7, 1.45, P.cherry, -5.55 + 0.175, 1.5, -4.2); kit.box(0.7, 0.7, 0.35, P.cherry, -5.55 + 0.4 + 0.0, 1.5, -5.55 + 0.175 + 0.7);
  kit.box(0.7, 0.7, 0.35, P.cherry, -2.62, 1.5, -5.55 + 0.175);
  // tall fridge (steel)
  kit.box(0.7, 1.85, 0.68, P.steel, -2.55, 0, -5.55 + 0.34); kit.box(0.012, 0.6, 0.02, P.black, -2.9, 0.95, -5.55 + 0.7);
  // under-cabinet strip
  const underMat = emissiveMat(0xfff0d8);
  const underL = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.015, 1.4), underMat); underL.position.set(-5.2, 1.48, -4.2); kit.g.add(underL);
  kit.g.remove(underL); F1.add(underL);

  // Miele range between the counters, espresso machine on the counter
  const stove = await place('miele_oven', { x: -3.9, z: -5.55 + 0.45, ry: 0, s: 0.95, parent: F1 });
  await place('espresso_machine', { x: -3.27, y: baseH + ctH, z: -5.3, ry: 0, parent: F1 });

  // dining set + three Flos pendants
  await place('minotti_dining', { x: -2.8, z: -2.9, parent: F1 });
  const pendMats = [];
  const pendantRoot = await util.loadModel('flos_pendant');
  const pendantOwn = cloneMats(pendantRoot);
  pendantOwn.traverse((o) => { if (o.isMesh && /Pl/.test(o.material.name)) { o.material.transparent = false; o.material.opacity = 1; o.material.depthWrite = true; pendMats.push(o.material); } });
  const cordMat = P.black;
  const hang = (name, parent, x, z, bottomY, mats, ceilY = 2.62) => {
    const box = new THREE.Box3().setFromObject(pendantOwn); const h = box.max.y - box.min.y;
    const p = pendantOwn.clone(true); const c = box.getCenter(new THREE.Vector3()); p.position.set(-c.x, -box.min.y, -c.z);
    const grp = new THREE.Group(); grp.add(p); grp.position.set(x, bottomY, z);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, ceilY - (bottomY + h), 5), cordMat); cord.position.set(0, h + (ceilY - bottomY - h) / 2, 0);
    const canopy = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 14), cordMat); canopy.position.set(0, ceilY - bottomY, 0);
    grp.add(cord, canopy); parent.add(grp); return { grp, h };
  };
  const dg = []; const dGroup = new THREE.Group();
  for (const dx of [-3.5, -2.8, -2.1]) { hang('d', dGroup, dx, -2.9, 1.5, pendMats); dg.push(glow(F1, dx, 1.5 + 0.2, -2.9, 0.75, 0xffc27a, 0.8)); }
  F1.add(util.mergeModelByMaterial(dGroup));
  dg.push(pool(F1, -2.8, 0.04, -2.9, 2.2, 0xffb868, 0.5));
  fixture('dining', { emissive: pendMats, glows: dg, peak: 2.2 });
  // kitchen pendant (second Flos) + under-cabinet strip + pool
  const kpRoot = cloneMats(pendantRoot); const kMats = [];
  kpRoot.traverse((o) => { if (o.isMesh && /Pl/.test(o.material.name)) { o.material.transparent = false; o.material.opacity = 1; o.material.depthWrite = true; kMats.push(o.material); } });
  { const box = new THREE.Box3().setFromObject(kpRoot); const h = box.max.y - box.min.y; const c = box.getCenter(new THREE.Vector3()); kpRoot.position.set(-c.x, -box.min.y, -c.z);
    const grp = new THREE.Group(); grp.add(kpRoot); grp.position.set(-4.35, 1.75, -3.9);
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 2.62 - (1.75 + h), 5), cordMat); cord.position.set(0, h + (2.62 - 1.75 - h) / 2, 0); grp.add(cord); const kg = new THREE.Group(); kg.add(grp); F1.add(util.mergeModelByMaterial(kg)); }
  fixture('kitchen', { emissive: [...kMats, underMat], glows: [glow(F1, -4.35, 1.95, -3.9, 0.8, 0xffc27a, 0.8), glow(F1, -5.2, 1.46, -4.2, 1.1, 0xfff0d8, 0.45), pool(F1, -4.4, 0.04, -3.9, 2.3, 0xffb868, 0.5)], peak: 2.2, color: 0xffe2b0 });

  // ================================================================ 2NP · MEZZANINE / GALLERY
  const mz = S2;
  mz.box(0.5, 0.42, 0.5, P.oak, 0.95, Y_2NP, 5.0); // side table
  mz.plane(1.9, 2.6, P.rugGrey, 1.25, Y_2NP + 0.015, 3.5);
  // framed monochrome art on the red wall (face -X)
  const frame = (w, h, z, y, tex) => { mz.box(0.03, h + 0.06, w + 0.06, P.black, 2.295, y - h / 2 - 0.03, z); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8 })); m.rotation.y = -PI / 2; m.position.set(2.278, y, z); mz.g.add(m); };
  frame(0.9, 1.2, 3.0, 2.75, artTex(5, false)); frame(0.5, 0.7, 1.75, 2.7, artTex(9, true)); frame(0.5, 0.7, 4.25, 2.7, artTex(14, false));
  // low bench
  mz.box(0.4, 0.4, 1.4, P.oak, 2.05, Y_2NP, 1.0 + 0.0);
  mz.box(0.38, 0.08, 1.38, P.fabricTaupe, 2.05, Y_2NP + 0.4, 1.0);
  await place('vitra_eames', { x: 1.4, y: Y_2NP, z: 4.2, ry: rotFace['-x'] + 0.5, s: 1.25, parent: F2 });
  // warm floor lamp (procedural)
  const mzLampMat = emissiveMat(0xffe0b0);
  { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.025, 20), P.brass), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 8), P.brass), sh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.34, 24, 1, true), mzLampMat);
    sh.material.side = THREE.DoubleSide; b.position.y = 0.013; pole.position.y = 0.76; sh.position.y = 1.62; g.add(b, pole, sh); g.position.set(0.75, Y_2NP, 5.15); F2.add(g); }
  fixture('mezz', { emissive: [mzLampMat], glows: [glow(F2, 0.75, Y_2NP + 1.62, 5.15, 1.4, 0xffc27a, 0.9), pool(F2, 0.9, Y_2NP + 0.03, 4.8, 1.9, 0xffb868, 0.45)], peak: 2.2 });
  await place('olive_plant', { x: 1.85, y: Y_2NP, z: 0.95, ry: 2.0, s: 0.95, parent: F2 });

  // ================================================================ 2NP · MASTER BEDROOM
  const mb = S2;
  const bed = (S, cx, cz, w, len, head, o) => {
    // head = side of the room the headboard sits on: '+x' | '-x' | '+z' | '-z'
    const dir = { '+x': [1, 0], '-x': [-1, 0], '-z': [0, -1], '+z': [0, 1] }[head];
    const alongX = dir[0] !== 0;
    const sx = alongX ? len : w, sz = alongX ? w : len;
    S.box(sx, 0.24, sz, P.oak, cx, Y_2NP, cz); // oak frame
    S.box(sx - 0.06, 0.2, sz - 0.06, P.linen, cx, Y_2NP + 0.24, cz); // mattress
    S.box(alongX ? 0.1 : w + 0.1, o.hbH, alongX ? w + 0.1 : 0.1, P.fabricTaupe, cx + dir[0] * (len / 2 - 0.05), Y_2NP, cz + dir[1] * (len / 2 - 0.05)); // plush headboard
    S.box(alongX ? len * 0.62 : w - 0.04, 0.07, alongX ? w - 0.04 : len * 0.62, o.duvet, cx - dir[0] * len * 0.19, Y_2NP + 0.44, cz - dir[1] * len * 0.19);
    for (const sp of o.pillows) S.box(alongX ? 0.3 : 0.6, 0.12, alongX ? 0.6 : 0.3, P.white, cx + dir[0] * (len / 2 - 0.32) + (alongX ? 0 : sp), Y_2NP + 0.44, cz + dir[1] * (len / 2 - 0.32) + (alongX ? sp : 0));
  };
  // King 2.0 x 2.15, headboard flush on East wall (X=5.48, Z=2.8) facing -X
  bed(mb, 5.48 - 1.075, 2.8, 2.0, 2.15, '+x', { hbH: 0.95, duvet: P.fabricCream, pillows: [-0.5, 0.5] });
  // nightstands
  for (const nz of [1.45, 4.15]) { mb.box(0.44, 0.5, 0.5, P.oak, 5.48 - 0.22, Y_2NP, nz); mb.box(0.01, 0.16, 0.4, P.walnut, 5.48 - 0.445, Y_2NP + 0.28, nz); }
  mb.box(0.4, 0.42, 1.7, P.oak, 3.02, Y_2NP, 2.8); mb.box(0.38, 0.07, 1.66, P.fabricCream, 3.02, Y_2NP + 0.42, 2.8); // bench at foot (X ~3.0)
  mb.plane(2.8, 2.9, P.rug, 4.2, Y_2NP + 0.015, 2.8);
  // wardrobe flush on Z=0.55 : oak carcass + frosted-glass sliding doors
  mb.box(3.0, 2.42, 0.6, P.oak, 4.0, Y_2NP, 0.5 + 0.3);
  mb.box(0.02, 2.2, 0.02, P.black, 4.0, Y_2NP + 0.1, 1.12);
  for (let i = 0; i < 3; i++) { const x = 2.55 + 0.5 + i * 1.0; mb.box(0.98, 2.3, 0.02, P.frosted, x, Y_2NP + 0.06, 1.12 + (i % 2) * 0.025); mb.box(0.015, 2.3, 0.03, P.steel, x - 0.49, Y_2NP + 0.06, 1.12 + (i % 2) * 0.025); }
  const phMats = [];
  const phGlows = [];
  for (const nz of [1.45, 4.15]) {
    await place('louispoulsen_ph', { x: 5.48 - 0.22, y: Y_2NP + 0.5, z: nz, parent: F2, own: true, mats: (m) => { if (m.name === 'Gold') { m.userData.ph = 1; } } }).then((p) => { p.traverse((o) => { if (o.isMesh && o.material.userData.ph) phMats.push(o.material); }); });
    phGlows.push(glow(F2, 5.26, Y_2NP + 0.78, nz, 0.85, 0xffc27a, 0.85), pool(F2, 5.1, Y_2NP + 0.03, nz, 1.2, 0xffb868, 0.4));
  }
  fixture('master', { emissive: phMats, glows: phGlows, peak: 1.6 });

  // ================================================================ 2NP · BATHROOM (beige tiles, floor 1.47)
  const bth = S2; const BY = 1.47;
  bth.box(0.45, 0.8, 0.8, P.walnut, 3.2 + 0.225, BY, -1.45); bth.box(0.47, 0.03, 0.82, P.counter, 3.2 + 0.235, BY + 0.8, -1.45);
  bth.cyl(0.19, 0.15, 0.13, P.ceramic, 3.5, BY + 0.83, -1.45, 28); bth.cyl(0.012, 0.012, 0.2, P.steel, 3.33, BY + 0.83, -1.45, 8);
  bth.box(0.02, 0.9, 0.7, P.mirror, 3.2 + 0.0, BY + 1.15, -1.45); // mirror panel (frame is the backlight)
  bth.plane(0.7, 1.2, P.rugGrey, 4.4, BY + 0.01, -0.9);
  // WC
  bth.box(0.36, 0.4, 0.4, P.ceramic, 5.28, BY, -0.55); bth.box(0.2, 0.7, 0.4, P.ceramic, 5.4, BY, -0.55);
  // towel radiator
  bth.box(0.03, 1.2, 0.5, P.white, 5.45, BY + 0.3, -2.0);
  const mirrorMat = emissiveMat(0xfff4e0); const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.98, 0.78), mirrorMat); mirrorFrame.position.set(3.2 + 0.018, BY + 1.6, -1.45); F2.add(mirrorFrame);
  fixture('bath', { emissive: [mirrorMat], glows: [glow(F2, 3.4, BY + 1.6, -1.45, 1.8, 0xfff0d8, 0.55), pool(F2, 3.8, BY + 0.03, -1.45, 1.5, 0xfff0d8, 0.35)], peak: 2.6, color: 0xfff4e0 });
  await place('freestanding_tub', { x: 4.55, y: BY, z: -2.1, ry: 0, parent: F2 });

  // ================================================================ 2NP · GREEN BEDROOM
  const gr = S2;
  // full bed 1.6 x 2.05 flush on East wall (X=5.48), centred Z=-4.1, headboard on the north end
  bed(gr, 5.48 - 0.8, -4.1, 1.6, 2.05, '-z', { hbH: 0.9, duvet: P.greenFab, pillows: [-0.4, 0.4] });
  gr.box(0.4, 0.45, 0.45, P.oak, 5.48 - 0.2, Y_2NP, -2.95);
  // desk against West wall + shelf
  gr.box(0.5, 0.04, 1.3, P.oak, 3.2 + 0.25, Y_2NP + 0.72, -4.55); gr.box(0.04, 0.72, 0.5, P.oak, 3.2 + 0.05, Y_2NP, -4.95); gr.box(0.04, 0.72, 0.5, P.oak, 3.2 + 0.45, Y_2NP, -4.95); gr.box(0.04, 0.72, 0.5, P.oak, 3.2 + 0.45, Y_2NP, -4.15);
  gr.box(0.25, 0.03, 1.2, P.oak, 3.2 + 0.125, Y_2NP + 1.45, -4.55);
  gr.plane(1.6, 1.5, P.rug, 4.3, Y_2NP + 0.015, -4.1);
  await place('vitra_office', { x: 3.78, y: Y_2NP, z: -4.5, ry: rotFace['-x'] - 0.3, parent: F2 });
  const greenMat = emissiveMat(0xe8ffcf);
  { const g = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.035, 28), greenMat); g.position.set(4.3, Y_2NP + 2.35, -4.0); F2.add(g);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 1.5, 5), P.black); c.position.set(4.3, Y_2NP + 3.1, -4.0); F2.add(c); }
  fixture('green', { emissive: [greenMat], glows: [glow(F2, 4.3, Y_2NP + 2.3, -4.0, 2.2, 0xe8ffd0, 0.6), pool(F2, 4.3, Y_2NP + 0.03, -4.0, 2.0, 0xe8ffd0, 0.3)], peak: 2.2, color: 0xf0ffe0 });

  // ================================================================ 2NP · STUDY / OCHRE BEDROOM
  const st = S2;
  // full bed headboard flush on the West ochre wall (X=0.22), centred Z=-3.9, long axis along X
  {
    const cx = 0.22 + 1.025, cz = -3.9;
    st.box(2.05, 0.24, 1.6, P.oak, cx, Y_2NP, cz); st.box(1.99, 0.2, 1.54, P.linen, cx, Y_2NP + 0.24, cz);
    st.box(0.1, 0.9, 1.7, P.ochreFab, 0.22 + 0.05, Y_2NP, cz); st.box(1.3, 0.07, 1.5, P.fabricCream, cx + 0.25, Y_2NP + 0.43, cz);
    for (const s of [-0.4, 0.4]) st.box(0.3, 0.12, 0.6, P.white, 0.22 + 0.4, Y_2NP + 0.43, cz + s);
  }
  st.box(0.4, 0.45, 0.45, P.oak, 0.22 + 0.2, Y_2NP, -5.0);
  // study desk (back wall) + shelf
  st.box(1.1, 0.04, 0.5, P.oak, 2.45, Y_2NP + 0.72, -5.2); st.box(0.04, 0.72, 0.5, P.oak, 2.95, Y_2NP, -5.2); st.box(0.04, 0.72, 0.5, P.oak, 1.95, Y_2NP, -5.2);
  st.box(1.0, 0.03, 0.25, P.oak, 2.45, Y_2NP + 1.5, -5.37); st.box(0.08, 0.26, 0.2, P.redFab, 2.1, Y_2NP + 1.53, -5.37); st.box(0.1, 0.22, 0.2, P.greenFab, 2.2, Y_2NP + 1.53, -5.37);
  st.plane(1.7, 1.3, P.rugGrey, 1.6, Y_2NP + 0.015, -3.9);
  const deskLampMat = emissiveMat(0xffe0b0);
  { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.02, 16), P.black), arm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.38, 6), P.black), sh = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.11, 18, 1, true), deskLampMat);
    deskLampMat.side = THREE.DoubleSide; arm.position.set(0, 0.2, 0); arm.rotation.z = 0.35; sh.position.set(-0.07, 0.36, 0); sh.rotation.x = PI; g.add(b, arm, sh); g.position.set(2.75, Y_2NP + 0.74, -5.2); F2.add(g); }
  fixture('study', { emissive: [deskLampMat], glows: [glow(F2, 2.68, Y_2NP + 1.1, -5.2, 0.9, 0xffc27a, 0.9), pool(F2, 2.45, Y_2NP + 0.76, -5.15, 0.7, 0xffc880, 0.5)], peak: 2.6 });
  await place('vitra_office', { x: 2.62, y: Y_2NP, z: -4.7, ry: PI + 0.2, parent: F2 });

  // ================================================================ BALCONY (Group_Balcony @ Y=1.45)
  const bc = SB;
  const lounger = (x, z, ry) => {
    const g = new Static();
    g.box(0.62, 0.05, 0.66, P.teak, 0, 0.26, 0); for (const sx of [-0.28, 0.28]) for (const sz of [-0.3, 0.3]) g.box(0.04, 0.26, 0.04, P.teak, sx, 0, sz);
    g.box(0.62, 0.42, 0.04, P.wicker, 0, 0.3, -0.31).rotation.x = -0.3; g.box(0.56, 0.08, 0.58, P.cushion, 0, 0.31, 0.02);
    g.box(0.05, 0.22, 0.6, P.teak, -0.33, 0.3, 0.0); g.box(0.05, 0.22, 0.6, P.teak, 0.33, 0.3, 0.0);
    g.g.position.set(x, Y_2NP, z); g.g.rotation.y = ry; bc.g.add(g.g);
  };
  lounger(0.9, 6.6, 0.45); lounger(2.1, 6.6, -0.45);
  bc.cyl(0.3, 0.3, 0.03, P.black, 1.5, Y_2NP + 0.6, 6.95, 24); bc.cyl(0.02, 0.02, 0.6, P.black, 1.5, Y_2NP, 6.95, 8); bc.cyl(0.18, 0.2, 0.02, P.black, 1.5, Y_2NP, 6.95, 20);
  // potted conifer
  bc.cyl(0.24, 0.18, 0.4, P.pot, 5.1, Y_2NP, 6.7, 16); bc.cone(0.42, 0.9, P.leaf, 5.1, Y_2NP + 0.4, 6.7, 9); bc.cone(0.32, 0.8, P.leaf, 5.1, Y_2NP + 1.05, 6.7, 9); bc.cone(0.2, 0.7, P.leaf, 5.1, Y_2NP + 1.6, 6.7, 9);
  bc.plane(1.9, 1.4, P.rugGrey, 1.5, Y_2NP + 0.012, 6.8);
  // lantern bracket + body
  bc.box(0.04, 0.3, 0.04, P.black, 2.7, Y_2NP + 1.25, 5.92);
  const lantMat = emissiveMat(0xffd9a0);
  { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.28, 8), lantMat); l.position.set(2.7, Y_2NP + 1.1, 6.0); BAL.add(l); const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.09, 8), P.black); cap.position.set(2.7, Y_2NP + 1.29, 6.0); BAL.add(cap); }
  fixture('balcony', { emissive: [lantMat], glows: [glow(BAL, 2.7, Y_2NP + 1.1, 6.0, 1.6, 0xffc27a, 0.9), pool(BAL, 2.5, Y_2NP + 0.04, 6.6, 2.2, 0xffb868, 0.35)], peak: 3 });

  // ================================================================ GARAGE · Ferrari + pantry stock + LED panels
  // clean paint: no clearcoat / roughness / normal noise, front faces only, tiny depth offset against coplanar duplicates
  const paintRe = /^(Body_Color|Leather_red|Ferrari_Yellow|_0098_DodgerBlue)$/;
  const car = await place('ferrari', { x: 2.9, y: -0.9, z: 1.8, ry: 0, parent: GAR, own: true, mats: (m) => {
    if (m.transparent) return;
    m.side = THREE.FrontSide;
    m.polygonOffset = true; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1;
    if (paintRe.test(m.name) || /paint|body/i.test(m.name)) {
      m.roughness = 0.28; m.metalness = 0.25; m.envMapIntensity = 0.75;
      m.flatShading = true; // smoothed normals on this mesh reflect the IBL as speckles; faceted normals render clean
      m.roughnessMap = null; m.metalnessMap = null; m.normalMap = null; m.aoMap = null; m.map = null;
      if ('clearcoat' in m) m.clearcoat = 0;
      m.needsUpdate = true;
    }
  } });
  fx.handles.car = car;
  const pant = SG;
  for (const [sz, mats] of [[-3.4, [P.jarA, P.jarB, P.box]], [-4.6, [P.jarC, P.box, P.jarA]], [-5.55, [P.box, P.jarB, P.jarC]]]) for (const sy of [-0.9 + 0.0, -0.41, 0.09, 0.59, 1.09]) {
    if (sy > 1.0) continue;
    for (let i = 0; i < 6; i++) { const mat = mats[i % 3]; const h = 0.14 + (i % 3) * 0.05; pant.box(0.22 + (i % 2) * 0.05, h, 0.2, mat, 0.6 + i * 0.36, sy + (sy < -0.8 ? 0.0 : 0.02) + (sy === -0.41 ? 0.0 : 0), sz); }
  }
  const garMat = emissiveMat(0xf2f6ff);
  for (const gz of [-0.8, 2.8]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.025, 1.6), garMat); p.position.set(2.9, 1.31, gz); GAR.add(p); }
  const pp = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.02, 0.2), garMat); pp.position.set(1.4, 1.3, -4.4); GAR.add(pp);
  fixture('garage', { emissive: [garMat], glows: [glow(GAR, 2.9, 1.0, -0.8, 2.6, 0xe8f0ff, 0.6), glow(GAR, 2.9, 1.0, 2.8, 2.6, 0xe8f0ff, 0.6), pool(GAR, 2.9, -0.88, 1.0, 3.6, 0xe8f0ff, 0.28), pool(GAR, 1.5, -0.88, -4.4, 2.2, 0xe8f0ff, 0.22)], peak: 3, color: 0xf2f6ff });

  // ================================================================ EXTERIOR · patio set, grill fire, strings, heat pump
  const SE = new Static(); const pa = SE; const PY = -0.01;
  pa.box(1.7, 0.05, 0.95, P.teak, -2.6, PY + 0.72, -7.6); for (const sx of [-0.75, 0.75]) for (const sz of [-0.4, 0.4]) pa.box(0.07, 0.72, 0.07, P.teak, -2.6 + sx, PY, -7.6 + sz);
  const pchair = (x, z, ry) => { const c = new Static(); c.box(0.5, 0.05, 0.5, P.teak, 0, 0.44, 0); for (const sx of [-0.22, 0.22]) for (const sz of [-0.22, 0.22]) c.box(0.04, 0.44, 0.04, P.black, sx, 0, sz); c.box(0.5, 0.5, 0.04, P.wicker, 0, 0.48, -0.23); c.g.position.set(x, PY, z); c.g.rotation.y = ry; pa.g.add(c.g); };
  pchair(-3.2, -6.75, 0); pchair(-2.0, -6.75, 0); pchair(-3.2, -8.45, PI); pchair(-2.0, -8.45, PI); pchair(-1.55, -7.6, -PI / 2); pchair(-3.65, -7.6, PI / 2);
  pa.box(0.3, 0.2, 0.3, P.stone, -4.7, PY, -9.2); // log stack hint
  pa.box(0.9, 0.04, 0.5, P.black, -5.05, 0.85, -7.85); // grill grate base inside firebox
  S1.bake(F1, 'Static1NP'); S2.bake(F2, 'Static2NP'); SB.bake(BAL, 'StaticBalcony'); SG.bake(GAR, 'StaticGarage'); SE.bake(EXT, 'StaticExterior');
  // lamps on table
  // animated fire inside stone grill @ (-5.1, 0.95, -7.85)
  const fire = new THREE.Group(); fire.position.set(-5.1, 0.9, -7.85); fire.name = 'GrillFire'; EXT.add(fire);
  const logMat = std({ color: 0x2a1a10, roughness: 1 });
  for (const [lx, lz, lr] of [[0, -0.12, 0.2], [0.02, 0.12, -0.25], [-0.05, 0, 1.4]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.55, 8), logMat); l.rotation.set(PI / 2, 0, lr); l.position.set(lx, 0.06, lz); fire.add(l); }
  const flames = [];
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.6), new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.position.set((i - 2) * 0.07, 0.3, ((i * 37) % 5 - 2) * 0.05); m.rotation.y = i * 0.9; m.renderOrder = 9; fire.add(m); flames.push(m); }
  const emberGeo = new THREE.BufferGeometry(); const EN = 28; const ePos = new Float32Array(EN * 3); const eSeed = new Float32Array(EN);
  for (let i = 0; i < EN; i++) eSeed[i] = Math.random() * 10;
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xff8a30, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
  embers.frustumCulled = false; embers.renderOrder = 9; fire.add(embers);
  const fireGlow = glow(EXT, -5.1, 1.15, -7.85, 2.6, 0xff8a3c, 0.8);
  fx.fire = { group: fire, on: false, level: 0, setOn(on) { this.on = on; fire.visible = on; fireGlow.level = on ? 1 : 0; } };
  fx.fire.setOn(false);
  // patio string light: catenary points + wire
  const strings = new THREE.Group(); EXT.add(strings);
  const sPts = []; const wire = [];
  const addString = (x0, z0, x1, z1, y, sag, n) => { for (let i = 0; i <= n; i++) { const t = i / n; wire.push(new THREE.Vector3(x0 + (x1 - x0) * t, y - sag * 4 * t * (1 - t), z0 + (z1 - z0) * t)); } for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; sPts.push(x0 + (x1 - x0) * t, y - sag * 4 * t * (1 - t) - 0.02, z0 + (z1 - z0) * t); } };
  const lines = [];
  for (const [a, b, c, d, y] of [[-5.7, -9.4, -3.2, -9.4, 2.34], [-3.2, -9.4, -0.8, -9.4, 2.34], [-5.7, -9.4, -5.7, -6.0, 2.34], [-3.2, -9.4, -3.2, -6.0, 2.3], [-0.8, -9.4, -0.8, -6.0, 2.34]]) { wire.length = 0; const before = sPts.length; addString(a, b, c, d, y, 0.18, 10); const wg = new THREE.BufferGeometry().setFromPoints(wire.slice()); lines.push(new THREE.Line(wg, new THREE.LineBasicMaterial({ color: 0x1a1a1a, fog: false }))); }
  lines.forEach((l) => strings.add(l));
  const bulbGeo = new THREE.BufferGeometry(); bulbGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPts, 3));
  const bulbs = new THREE.Points(bulbGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xffd18a, size: 0.26, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, sizeAttenuation: true, fog: false }));
  bulbs.frustumCulled = false; bulbs.renderOrder = 8; bulbs.visible = false; strings.add(bulbs);
  const stringPool = pool(EXT, -3.2, 0.0, -7.6, 3.4, 0xffb868, 0.3);
  fx.strings = { setLevel(v) { bulbs.material.opacity = v * 0.95; bulbs.visible = v > 0.01; stringPool.level = v; }, level: 0 };
  fx.strings.setLevel(0);

  // Wallachian AC / heat pump: outdoor unit east of the house
  const hp = new THREE.Group(); hp.position.set(6.3, -0.92, -3.0); EXT.add(hp);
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
  const dock = { x: -5.25, z: -0.55 };
  const obstacles = [[-3.35, -1.2, 0.7, 3.7], [-4.7, -3.5, 1.65, 2.75], [-5.55, -5.0, 1.35, 3.05], [-2.95, -1.45, 4.2, 4.9], [-5.55, -4.2, 4.15, 5.55], [-1.2, 0.0, 0.8, 3.5], [-1.85, -1.25, 3.75, 4.3]]; // [x0,x1,z0,z1]
  const bounds = { x0: -5.28, x1: -0.35, z0: -0.95, z1: 5.25 };
  const R = 0.2;
  const V = { on: false, x: dock.x, z: dock.z, yaw: 0, heading: 0.9, speed: 0, turn: 0, docked: true, cleaned: 0 };
  vac.position.set(V.x, 0, V.z);
  const blocked = (x, z) => {
    if (x < bounds.x0 || x > bounds.x1 || z < bounds.z0 || z > bounds.z1) return true;
    for (const o of obstacles) if (x > o[0] - R && x < o[1] + R && z > o[2] - R && z < o[3] + R) return true;
    return false;
  };
  const rugRect = { x0: -5.15, x1: -2.35, z0: 0.7, z1: 3.7 };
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
      vac.position.set(V.x, onRug ? 0.022 : 0.0, V.z); vac.rotation.y = V.yaw;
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
      ctx.fireLight.position.set(-5.0, 1.3, -7.85);
    } else ctx.fireLight.intensity = 0;
    if (fx.heatpump.speed > 0) fx.heatpump.fan.rotation.x += dt * 14 * fx.heatpump.speed;
  };

  onProgress(1);
  return fx;
}
