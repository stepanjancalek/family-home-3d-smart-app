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
  // tapered planter with a rolled lip + soil (LatheGeometry, smooth normals) — replaces flat CylinderGeometry pots
  const lathePot = (S, rTop, rBot, h, mat, x, y, z) => {
    const pts = [[0.001, 0], [rBot * 0.92, 0], [rBot, 0.02], [rTop, h - 0.03], [rTop + 0.012, h - 0.012], [rTop + 0.008, h], [rTop - 0.012, h], [rTop - 0.02, h - 0.03], [0.001, h - 0.04]].map(([a, b]) => new THREE.Vector2(a, b));
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mat); m.position.set(x, y, z); S.g.add(m); return m;
  };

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
  // practical lamps: lit shades glow softly by day (0.6) and warmly at dusk (2.5); halos and floor pools grow with the dusk level
  let duskLevel = 0;
  const DAY_SHADE = 0.6, DUSK_SHADE = 2.5;
  function fixture(id, { emissive = [], glows = [], color = 0xffc880 } = {}) {
    const f = { id, level: 0, emissive, glows, color: new THREE.Color(color), setLevel(v) { this.level = v; const e = v > 0.01 ? (0.55 + 0.45 * v) * (DAY_SHADE + (DUSK_SHADE - DAY_SHADE) * duskLevel) : 0; for (const m of this.emissive) { m.emissive.copy(this.color); m.emissiveIntensity = e; } for (const g of this.glows) g.level = v * (0.22 + 0.5 * duskLevel); } };
    f.setLevel(0); fx.lights[id] = f; return f;
  }
  const emissiveMat = (color = 0xfff0d0) => std({ color: 0xe2dccf, emissive: new THREE.Color(color), emissiveIntensity: 0, roughness: 0.5 });

  const bakedMats = (name) => { const out = new Set(); ctx.scene.traverse((o) => { if (o.isMesh && o.material && o.material.name === name) out.add(o.material); }); return [...out]; };

  // ================================================================ BLUEPRINT 1:1 LAYOUT (Y_2NP = 1.50, Y_GARAGE = -1.20)
  const F1 = G.f1, F2 = G.f2, GAR = G.garage, BAL = G.balcony, EXT = G.exterior;
  const S1 = new Static(), S2 = new Static(), SG = new Static(), SB = new Static();
  // wall art lives in its own small group per host wall and is hidden whenever that wall is cut down (no floating frames in the dioramas)
  const artSets = [];
  const art = (parent, wall) => { const S = new Static(); artSets.push({ S, parent, wall, mesh: null }); return S; };
  const sideGroup = (floor, side) => () => { const e = cutaway.sides.find((q) => q.floor === floor && q.side === side); return e && e.group; };
  const UP1 = G.upper1, UP2 = G.upper2;      // ceiling-mounted fittings: hidden together with the ceiling in the dioramas
  const A1S = art(F1, sideGroup('f1', 'back')), A1P = art(F1, () => F1.getObjectByName('Part1')), A1SP = art(G.spine, () => G.spine), A1SN = art(G.spine, () => G.spine), A1K = art(F1, () => F1.getObjectByName('Part1'));
  const A2P = art(F2, () => F2.getObjectByName('Part2')), A2E = art(F2, sideGroup('f2', 'east')), A2S = art(F2, sideGroup('f2', 'back'));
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

  const portraitTex = util.makeCanvasTexture(cv(256, 340, (g, w, h) => {
    g.fillStyle = '#d9d9d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2a2a';
    g.beginPath(); g.ellipse(w / 2, h * 0.38, 52, 68, 0, 0, PI * 2); g.fill(); g.fillRect(w / 2 - 20, h * 0.5, 40, 40);
    g.beginPath(); g.moveTo(w * 0.12, h); g.quadraticCurveTo(w / 2, h * 0.5, w * 0.88, h); g.fill();
  }));
  // ref_24: soft concentric print above the desk of kids' room 2
  const printTex = util.makeCanvasTexture(cv(256, 340, (g, w, h) => {
    g.fillStyle = '#e8ddd6'; g.fillRect(0, 0, w, h);
    ['#d9b7ad', '#c79a94', '#e9cfc4', '#b98784', '#f1e4dc'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.ellipse(w * 0.5, h * 0.52, 92 - i * 18, 116 - i * 23, 0.25, 0, PI * 2); g.fill(); });
  }));
  P.canvasEdge = std({ color: 0x8b99a0, roughness: 0.9 });
  P.frameSilver = std({ color: 0xb9b6b0, roughness: 0.45, metalness: 0.4 });
  const artMat = (tex) => std({ map: tex, roughness: 0.8 });
  // real pictures of the house (crops of Stepan's photos)
  const photoArt = async (file, tint = 0.82) => { const t = await new THREE.TextureLoader().loadAsync('textures/custom/' + file); t.colorSpace = THREE.SRGBColorSpace; util.sanitizeTexture(t); const m = artMat(t); m.color.setScalar(tint); return m; };
  const [artMaster, artAbstract, artRainbow, artCrystal, artFern, artThyme, artWc] = await Promise.all(['master_painting_real.jpg', 'stair_abstract_real.jpg', 'stair_print_rainbow_real.jpg', 'stair_print_crystal_real.jpg', 'hall_fern_photo_real.jpg', 'kitchen_thyme_canvas_real.jpg', 'wc_landscape_real.jpg'].map((f) => photoArt(f)));
  P.frameOak = std({ color: 0xb98a52, roughness: 0.5 });
  const artGrey = artMat(artTex(3, false)), artPortrait = artMat(portraitTex), artPrint = artMat(printTex);

  // wall-mounted frame: (x,y,z) = wall-surface point, ry = facing yaw (0:+z, PI/2:+x, PI:-z, -PI/2:-x)
  const framed = (S, mat, w, h, x, y, z, ry, frame = P.black) => {
    const nx = Math.sin(ry), nz = Math.cos(ry);
    S.box(w + 0.06, h + 0.06, 0.03, frame, x + nx * 0.015, y - h / 2 - 0.03, z + nz * 0.015, ry);
    S.plane(w, h, mat, x + nx * 0.032, y, z + nz * 0.032, 0, ry);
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
  // (planters + lush cane palms are sculpted Blender meshes in family_home.glb: Dining_Planter0/1_*)
  // tall potted ficus in a white round pot in front of the South concrete column
  await place('potted_plant_01', { x: -2.32, y: 0, z: -1.78, h: 1.75, parent: F1 });

  // ---------------------------------------------------------------- 1NP · LIVING ROOM
  // shag rug, plush black-leather L-sectional (cushions, headrests, pillows, plaid throw) and the 2-tone coffee table are sculpted
  // Blender meshes in family_home.glb (v5_soft.py: LR_Rug_Shag, LR_Sofa_*, LR_Pillow*, LR_Throw_Plaid, LR_CoffeeTable_*)
  // horizontal grey abstract painting on the South wall above the sofa (wall face Z = -5.22), fiddle-leaf fig in the SE corner by the stairs
  framed(A1S, artGrey, 1.2, 0.9, -1.90, 1.65, -5.22, 0);
  // (stray calathea + pot removed: its 1.1 m leaf spread poked through the South window in the Living view)
  // Corten chimney breast (GLB: X -5.50..-5.12, Z -4.35..-3.15, tiled, flush glass-front insert) — NO TV on it.
  // TV / floating console / soundbar / fireplace / snake plants / robot dock are BAKED into family_home.glb (v4_heroes.py)
  const tvMats = bakedMats('TV_Screen_OLED');
  for (const m of tvMats) { m.color.setHex(0x0b0c10); m.roughness = 0.12; m.metalness = 0.08; m.envMapIntensity = 0.35; m.lightMapIntensity = 0; }   // deep glossy charcoal OLED glass (stays black under warm light)
  const tvGlow = glow(F1, -4.7, 1.32, -2.35, 3.0, 0x7aa7ff, 0.5);
  fx.tv = { mats: tvMats, setOn(on) { for (const m of tvMats) { m.emissive.setHex(0xffffff); m.emissiveMap = screenTex; m.emissiveIntensity = on ? 1.35 : 0; m.needsUpdate = true; } tvGlow.level = on ? 1 : 0; } };
  fx.tv.setOn(false);
  // warm ember glow inside the Corten firebox (flush insert X -5.12, Z -3.75, Y 0.75)
  const emberGlow = glow(F1, -5.08, 0.70, -3.75, 0.9, 0xff6a20, 0.22); emberGlow.level = 0;
  // big black drum pendant over the lounge (r 0.38, Y 2.05)
  const livingEm = emissiveMat(0xffe2b0);
  drum(F1, livingEm, -2.40, 2.05, -3.40, 0.38, 0.42, 3.72);
  // entry L-shaped linear ceiling light, aligned to the vestibule centre (Y 2.37)
  const entryEm = emissiveMat(0xfff0d8);
  for (const [w, d, x, z] of [[0.08, 1.5, -0.93, 4.20], [0.70, 0.08, -1.28, 4.99]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), entryEm); m.position.set(x, 2.355, z); UP1.add(m); }
  // horizontal linear sconce above the forest painting on the cream hall wall
  const sconceEm = emissiveMat(0xffe2b0); { const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.07), sconceEm); m.position.set(-2.30, 2.03, 2.845); F1.add(m); }
  fixture('living', { emissive: [livingEm, entryEm, sconceEm], glows: [glow(F1, -2.40, 1.9, -3.40, 1.6, 0xffc27a, 0.9), pool(F1, -2.40, 0.03, -3.40, 2.4, 0xffb868, 0.5), glow(F1, -0.93, 2.3, 4.2, 1.2, 0xfff0d8, 0.45), glow(F1, -2.30, 2.0, 2.78, 0.9, 0xffd9a0, 0.4)] });

  // ---------------------------------------------------------------- 1NP · DINING (honey oiled oak table, 5 modern chairs, 2 black drum pendants)
  // oiled-oak table, woven placemats and 5 white shell chairs are sculpted Blender meshes (Dining_Table_*, Dining_Placemats, Dining_Chair*)
  await place('ceramic_vase_02', { x: -4.02, y: 0.77, z: 0.20, h: 0.32, parent: F1 });
  const dineEm = emissiveMat(0xffe2b0);
  drum(F1, dineEm, -4.02, 2.08, -0.25, 0.22, 0.3, 3.32); drum(F1, dineEm, -4.02, 2.08, 0.65, 0.22, 0.3, 3.32);
  fixture('dining', { emissive: [dineEm], glows: [glow(F1, -4.02, 1.9, -0.25, 0.9, 0xffc27a, 0.85), glow(F1, -4.02, 1.9, 0.65, 0.9, 0xffc27a, 0.85), pool(F1, -4.02, 0.04, 0.20, 2.4, 0xffb868, 0.5), ...sconceGlows] });

  // ---------------------------------------------------------------- 1NP · KITCHEN — ref_28: everything on the WEST counter, ZERO items in the 1.30 m walking aisle
  // induction cooktop + sink + faucet are baked into the GLB; only the espresso machine sits on the counter
  await place('espresso_machine', { x: -5.20, y: 0.905, z: 3.95, ry: rotFace['-x'], parent: F1 });
  // (stray kitchen calathea removed: leaves clipped through the West wall onto the terrace)
  const kitchenEm = emissiveMat(0xfff0d8);
  { const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.015, 2.0), kitchenEm); m.position.set(-5.32, 1.49, 4.70); F1.add(m); }   // LED strip under the West upper cabinets
  fixture('kitchen', { emissive: [kitchenEm], glows: [glow(F1, -5.30, 1.46, 4.70, 1.6, 0xfff0d8, 0.5), pool(F1, -4.30, 0.04, 4.30, 2.0, 0xffb868, 0.4)], color: 0xffe2b0 });

  // ---------------------------------------------------------------- 1NP · FRONT ENTRY VESTIBULE (X -1.85..0, Z 2.95..5.45)
  // shoe bench + knit cushion under the coat niche: Blender (Vestibule_Bench*)
  for (const z of [3.3, 3.6, 3.9]) S1.box(0.10, 0.03, 0.03, P.brass, -1.775, 1.62, z);
  S1.plane(0.9, 0.55, P.charcoal, -0.90, 0.012, 5.10);                                                          // dark doormat inside the front door
  framed(A1P, artFern, 0.90, 0.60, -2.30, 1.55, 2.88, PI);                                                       // fern photograph, thin black frame, on the cream hall wall (IMG_5202)
  framed(A1K, artThyme, 0.30, 0.40, -3.12, 1.62, 5.46, -PI / 2, P.white);                                        // thyme canvas beside the kitchen window (IMG_5186)
  framed(A1P, artWc, 0.40, 0.27, -2.28, 1.62, 4.41, 0, P.frameOak);                                              // sepia landscape above the basin of the guest WC (IMG_5192)
  framed(A1SP, artAbstract, 0.96, 1.20, 0.95, 2.45, -0.94, 0, P.frameOak);                                       // big abstract at the stairs (IMG_5232)
  framed(A1SN, artRainbow, 0.30, 0.42, 1.52, 3.08, 1.50, PI, P.white); framed(A1SN, artCrystal, 0.70, 0.50, 0.78, 2.98, 1.50, PI, P.frameOak);   // two prints on the opposite stair wall (IMG_5236)

  // ---------------------------------------------------------------- 2NP · MEZZANINE (X 0..2.4, Z -5.2..-1.0)
  framed(A2S, artPortrait, 0.7, 0.95, 0.95, 2.95, -5.19, 0);                                                    // B&W portrait on the deep-red SOUTH accent wall
  // white bookcase + books: Blender (Mezz_Bookshelf_*)
  // VÁŽKA chaise + upright piano + stool are baked into the GLB
  // braided-trunk Pachira in a white pot in the gallery corner by the parapet (LiDAR: plant cluster at X 0.3, Z -1.8), clear of the piano
  lathePot(S2, 0.19, 0.13, 0.55, P.potWhite, 0.40, Y_2NP, -1.45);
  await place('pachira_aquatica_01', { x: 0.40, y: Y_2NP + 0.55, z: -1.45, h: 1.45, keep: '_d$', parent: F2 });
  const mzLampMat = emissiveMat(0xffe0b0);
  { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.025, 20), P.brass), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 8), P.brass), sh = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.34, 24, 1, true), mzLampMat);
    mzLampMat.side = THREE.DoubleSide; b.position.y = 0.013; pole.position.y = 0.76; sh.position.y = 1.62; g.add(b, pole, sh); g.position.set(0.4, Y_2NP, -4.9); F2.add(g); }
  fixture('mezz', { emissive: [mzLampMat], glows: [glow(F2, 0.4, Y_2NP + 1.62, -4.9, 1.4, 0xffc27a, 0.9), pool(F2, 0.7, Y_2NP + 0.03, -4.4, 1.9, 0xffb868, 0.45)] });

  // ---------------------------------------------------------------- 2NP · MASTER BEDROOM (X 2.52..5.51, Z -5.21..-1.91)
  // double OAK bed with oak headboard against the EAST wall (head '+x'), centre X 4.45, Z -3.45 — matches ref_20.jpg (RIGHT when looking South)
  // (master bed frame + linen are baked into the GLB)
  const phMats = []; const phGlows = [];
  for (const nz of [-4.55, -2.35]) {                                                                              // 2 oak nightstands + lamps flanking the bed on East wall
    // (oak nightstand body: Blender Master_Nightstand*)
    S2.cyl(0.05, 0.06, 0.02, P.brass, 5.22, Y_2NP + 0.5, nz, 10); S2.cyl(0.012, 0.012, 0.2, P.brass, 5.22, Y_2NP + 0.52, nz, 6);
    const em = emissiveMat(0xffe0b0); phMats.push(em); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.18, 16, 1, true), em); em.side = THREE.DoubleSide; sh.position.set(5.22, Y_2NP + 0.82, nz); F2.add(sh);
    phGlows.push(glow(F2, 5.22, Y_2NP + 0.82, nz, 0.85, 0xffc27a, 0.85), pool(F2, 5.0, Y_2NP + 0.03, nz, 1.2, 0xffb868, 0.4));
  }
  fixture('master', { emissive: phMats, glows: phGlows });
  // blue-grey canyon landscape (sandstone arch over hazy mountains, ref_20) above the headboard on the East wall
  framed(A2E, artMaster, 1.65, 0.55, 5.485, Y_2NP + 1.62, -3.45, -PI / 2, P.canvasEdge);                          // the real canyon panorama (photo_16)
  // flush built-in sliding wardrobe: Blender (Master_Wardrobe_*), recessed into the partition
  // braided ficus in a tall white tapered pot in the corner between the wardrobe wall and the balcony door (ref_20)
  lathePot(S2, 0.15, 0.10, 0.50, P.potWhite, 2.73, Y_2NP, -5.03);
  await place('pachira_aquatica_01', { x: 2.78, y: Y_2NP + 0.50, z: -4.98, h: 0.95, keep: '_d$', parent: F2 });
  // 2NP stair landing (ref_37): braided-trunk Ficus benjamina in a tall white tapered pot beside the glass stair railing
  lathePot(S2, 0.19, 0.13, 0.62, P.potWhite, 2.85, Y_2NP, 0.55);
  await place('pachira_aquatica_01', { x: 2.85, y: Y_2NP + 0.62, z: 0.55, h: 1.35, keep: '_d$', parent: F2 });

  // ---------------------------------------------------------------- 2NP · BATHROOM (X 3.76..5.51, Z -1.79..1.54) — ref_35 / ref_36 / ref_22
  // every fixture is a Blender mesh (v6_photo.py). Looking +Z: window, vanity + mirror (left), slate tub (ahead), robes (right).
  // Looking -Z: door, ladder radiator, glass shower (left), WC (ahead), window (right). Light = LED strip + 2 downlights in the soffit.
  const bathLed = bakedMats('Bath_LED_Strip'), bathSpots = bakedMats('Bath_Downlight');
  fixture('bath', { emissive: [...bathLed, ...bathSpots], glows: [glow(F2, 5.05, 3.50, 0.62, 1.4, 0xfff0d8, 0.40), pool(F2, 4.4, Y_2NP + 0.03, 0.2, 1.5, 0xfff0d8, 0.35)], color: 0xfff4e0 });

  // ---------------------------------------------------------------- 2NP · KIDS' ROOM 2 (X 0.40..2.70, Z 1.72..5.71) — ref_24, all furniture: Blender (GreenRoom_*)
  framed(A2P, artPrint, 0.46, 0.62, 2.694, Y_2NP + 1.55, 4.66, -PI / 2, P.frameSilver);
  fixture('green', { emissive: bakedMats('Kids2_Diffuser'), glows: [glow(F2, 1.55, Y_2NP + 2.2, 3.70, 1.8, 0xfff0d8, 0.40), pool(F2, 1.95, Y_2NP + 0.03, 3.40, 1.9, 0xffe2b8, 0.30)], color: 0xfff0d8 });

  // ---------------------------------------------------------------- 2NP · KIDS' ROOM 1 (X 2.86..5.485, Z 1.66..5.71) — ref_23, all furniture: Blender (Study_*)
  fixture('study', { emissive: bakedMats('Kids1_Diffuser'), glows: [glow(F2, 4.10, Y_2NP + 2.2, 3.70, 1.8, 0xfff0d8, 0.40), pool(F2, 3.95, Y_2NP + 0.03, 3.20, 1.9, 0xffe2b8, 0.30)], color: 0xfff0d8 });

  // ---------------------------------------------------------------- BALCONY (Z 5.85..7.85, Y 1.50)
  // teak loungers with linen cushions + side table: Blender (Balc_Lounger_W/E_*, Balc_SideTable)
  await place('potted_plant_01', { x: 0.38, y: Y_2NP, z: 6.28, h: 0.9, parent: BAL });
  SB.box(0.04, 0.3, 0.04, P.black, 2.7, Y_2NP + 1.25, 6.01);
  const lantMat = emissiveMat(0xffd9a0);
  { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.28, 8), lantMat); l.position.set(2.7, Y_2NP + 1.1, 6.10); BAL.add(l); const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.09, 8), P.black); cap.position.set(2.7, Y_2NP + 1.29, 6.10); BAL.add(cap); }
  fixture('balcony', { emissive: [lantMat], glows: [glow(BAL, 2.7, Y_2NP + 1.1, 6.0, 1.6, 0xffc27a, 0.9), pool(BAL, 2.3, Y_2NP + 0.04, 6.7, 2.2, 0xffb868, 0.35)] });

  // ---------------------------------------------------------------- 1PP · garage, laundry, boiler room, wardrobe room (levels from the LiDAR registration)
  // car, machines, table tennis, boiler ... are Blender meshes (v5_car.py / v7_rooms.py). Ceiling lamps hang under the slab: visible only with the closed storey.
  const ceilLamp = (parent, mat, x, y, z, w, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.03, d), mat); m.position.set(x, y, z); parent.add(m); };
  const bulb = (parent, mat, x, y, z, r = 0.13) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 10, 0, PI * 2, PI / 2, PI / 2).scale(1, 0.55, 1), mat); m.position.set(x, y, z); parent.add(m); };
  const garMat = emissiveMat(0xf2f6ff), launMat = emissiveMat(0xfff0dc), boilMat = emissiveMat(0xffe2b8), kutMat = emissiveMat(0xffeccc), skMat = emissiveMat(0xffe2b8);
  ceilLamp(G.garRoof, garMat, 4.36, 1.06, 2.3, 1.2, 0.12);
  bulb(G.upper2, launMat, 2.75, 1.36, -3.2); bulb(G.upper2, boilMat, 1.95, 1.36, 4.4); bulb(G.upper2, boilMat, 4.1, 1.36, 0.2);
  fixture('garage', { emissive: [garMat], glows: [glow(GAR, 4.36, 0.7, 2.6, 2.2, 0xe8f0ff, 0.45), pool(GAR, 4.36, -1.095, 4.4, 3.4, 0xe8f0ff, 0.28)], color: 0xe8f0ff });
  fixture('laundry', { emissive: [launMat], glows: [glow(GAR, 2.75, 0.9, -3.2, 1.8, 0xfff0dc, 0.40), pool(GAR, 2.75, -1.01, -3.1, 3.0, 0xffe6c4, 0.26), pool(GAR, 4.1, -1.03, 0.2, 1.4, 0xffe2b8, 0.24)], color: 0xfff0dc });
  fixture('boiler', { emissive: [boilMat], glows: [glow(GAR, 1.95, 0.9, 4.4, 1.6, 0xffe2b8, 0.40), pool(GAR, 2.2, -1.095, 4.4, 1.8, 0xffb868, 0.28)], color: 0xffe2b8 });
  // kutloch: the white wedge lamp on the passage wall (Blender Kutloch_SlidingPanel); cellar: bulkhead lamps
  ceilLamp(G.kut, kutMat, 0.012, 3.858, 2.11, 0.06, 0.22);
  fixture('kutloch', { emissive: [kutMat], glows: [glow(G.kut, -0.05, 3.86, 2.11, 1.2, 0xffe2b8, 0.45), pool(G.kut, -0.55, 2.895, 3.0, 1.5, 0xffd9a0, 0.26)], color: 0xffeccc });
  bulb(G.sk, skMat, 3.45, 2.372, -22.1); bulb(G.sk, skMat, 4.3, 2.372, -23.9); bulb(G.sk, skMat, 2.45, 2.372, -23.9);
  fixture('sklep', { emissive: [skMat], glows: [glow(G.sk, 3.45, 2.2, -22.1, 1.3, 0xffd9a0, 0.6), glow(G.sk, 3.45, 4.5, -23.0, 1.8, 0xffe2b8, 0.35), pool(G.sk, 3.45, 0.40, -22.1, 1.6, 0xffb868, 0.3), pool(G.sk, 3.45, 2.73, -23.0, 2.2, 0xffe2b8, 0.26)], color: 0xffe2b8 });

  // ---------------------------------------------------------------- EXTERIOR · west covered patio (Y -0.04): dining set, grill fire, strings, heat pump
  const SE = new Static();
  // clean tiled deck (ref_12 / ref_13): the boxy grill is gone — the fire device now lives in the sandstone outdoor fireplace (Blender)
  for (const a of artSets) { a.mesh = a.S.bake(a.parent, 'WallArt'); a.top = new THREE.Box3().setFromObject(a.mesh).max.y; }
  S1.bake(F1, 'Static1NP'); S2.bake(F2, 'Static2NP'); SB.bake(BAL, 'StaticBalcony'); SG.bake(GAR, 'StaticGarage'); SE.bake(EXT, 'StaticExterior');
  { const d = util.mergeModelByMaterial(drumLamps); cutaway.clip(d, 'f1'); F1.add(d); }      // pendant cords end exactly at the section cut
  // outdoor sandstone fireplace (Blender West_Outdoor_Fireplace_*): recessed firebox X -6.27..-5.90, floor Y 0.68, centre Z -3.75 — opens to the terrace (-X)
  const fire = new THREE.Group(); fire.position.set(-6.12, 0.67, -3.75); fire.name = 'OutdoorFire'; EXT.add(fire);
  const flames = [];
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.34), new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); m.position.set(0, 0.17, (i - 2) * 0.085); m.rotation.y = PI / 2 + (i - 2) * 0.35; m.renderOrder = 9; fire.add(m); flames.push(m); }
  const emberGeo = new THREE.BufferGeometry(); const EN = 28; const ePos = new Float32Array(EN * 3); const eSeed = new Float32Array(EN);
  for (let i = 0; i < EN; i++) eSeed[i] = Math.random() * 10;
  emberGeo.setAttribute('position', new THREE.BufferAttribute(ePos, 3));
  const embers = new THREE.Points(emberGeo, new THREE.PointsMaterial({ map: glowTex, color: 0xff8a30, size: 0.06, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: false }));
  embers.frustumCulled = false; embers.renderOrder = 9; fire.add(embers);
  const fireGlow = glow(EXT, -6.55, 0.85, -3.75, 2.2, 0xff8a3c, 0.8);
  fx.fire = { group: fire, on: false, level: 0, setOn(on) { this.on = on; fire.visible = on; fireGlow.level = on ? 1 : 0; } };
  fx.fire.setOn(false);
  // terrace light: the small white wall lamp above the patio doors (ref_11 / ref_12; Blender Patio_Wall_Lamp) — no string lights, no bollards
  const patioMat = bakedMats('Patio_Light_Diffuser');
  const patioLamp = fixture('patioLamp', { emissive: patioMat, glows: [glow(EXT, -5.84, 2.30, 0.0, 0.9, 0xffd9a0, 0.7), pool(EXT, -6.85, -0.03, 0.0, 2.6, 0xffb868, 0.42)], color: 0xffe2b8 });
  fx.strings = { setLevel(v) { patioLamp.setLevel(v); }, level: 0 };
  fx.strings.setLevel(0);

  // Wallachian AC / heat pump: outdoor unit east of the house
  const hp = new THREE.Group(); hp.position.set(6.34, ctx.groundY(6.34, -3.0) + 0.05, -3.0); EXT.add(hp);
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

  // (Round 2: the realtime dusk point lights are gone — the Cycles dusk bake carries the lamps, the light zones in materials_v4.js the toggles)
  // ---- corten fireplace flames (flush insert, opening faces +X at X -5.15; logs Y 0.53..0.70, Z -4.07..-3.42) — lit at dusk
  const hearth = new THREE.Group(); hearth.name = 'CortenFire'; hearth.position.set(-5.215, 0.545, -3.75); hearth.visible = false; F1.add(hearth);
  const hFlames = [];
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.30), new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, color: 0xffb070 }));
    m.position.set(-0.01 * (i % 2), 0.15, -0.24 + i * 0.096); m.rotation.y = PI / 2 + ((i % 3) - 1) * 0.25; m.renderOrder = 9; hearth.add(m); hFlames.push(m);
  }
  const hearthGlow = glow(F1, -5.05, 0.70, -3.75, 1.3, 0xff7a2a, 0.30);   // firebox x0.4: logs and flames stay readable
  fx.hearth = { on: false, setOn(on) { this.on = on; hearth.visible = on; hearthGlow.level = emberGlow.level = on ? 1 : 0; if (!on && ctx.hearthLight) ctx.hearthLight.intensity = 0; } };
  fx.setDusk = (v) => {
    duskLevel = v;
    for (const f of Object.values(fx.lights)) f.setLevel(f.level);
  };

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
    for (const a of artSets) { const w = a.wall(); if (a.mesh) a.mesh.visible = !!w && w.userData.cut.cur >= a.top; }   // a picture never floats above a cut wall
    if (fx.vacuum) fx.vacuum.update(dt, t);
    if (fx.fire.on) {
      for (let i = 0; i < flames.length; i++) { const f = flames[i]; const k = 0.8 + 0.35 * Math.sin(t * (9 + i * 2.3) + i) + 0.15 * Math.sin(t * 23 + i * 5); f.scale.set(0.85 + 0.2 * Math.sin(t * 7 + i), k, 1); f.position.y = 0.13 + 0.05 * k; f.material.opacity = 0.9; }
      const p = emberGeo.attributes.position;
      for (let i = 0; i < EN; i++) { const s = (t * 0.45 + eSeed[i]) % 1; p.array[i * 3] = Math.sin(eSeed[i] * 7 + t * 0.7) * 0.14 * s; p.array[i * 3 + 1] = 0.05 + s * 0.38; p.array[i * 3 + 2] = Math.cos(eSeed[i] * 5 + t * 0.6) * 0.16 * s; }
      p.needsUpdate = true;
      fireGlow.level = 0.75 + 0.25 * Math.sin(t * 11) + 0.12 * Math.sin(t * 27);
      ctx.fireLight.intensity = 5.5 + 1.8 * Math.sin(t * 13) + 1.0 * Math.sin(t * 31 + 1);
      ctx.fireLight.position.set(-6.75, 0.95, -3.75);
    } else ctx.fireLight.intensity = 0;
    if (fx.heatpump.speed > 0) fx.heatpump.fan.rotation.x += dt * 14 * fx.heatpump.speed;
    if (hearth.visible) {
      for (let i = 0; i < hFlames.length; i++) { const f = hFlames[i]; const k = 0.75 + 0.3 * Math.sin(t * (8.3 + i * 1.9) + i * 1.7) + 0.12 * Math.sin(t * 21 + i * 3); f.scale.set(0.85 + 0.18 * Math.sin(t * 6.1 + i), k, 1); f.position.y = 0.13 + 0.05 * k; }
      const fl = 0.82 + 0.12 * Math.sin(t * 9.7) + 0.06 * Math.sin(t * 23.3 + 1.3);
      hearthGlow.level = fl; if (ctx.hearthLight) { ctx.hearthLight.intensity = 3.2 * fl * (0.3 + 0.7 * duskLevel); ctx.hearthLight.visible = true; }
    } else if (ctx.hearthLight) { ctx.hearthLight.intensity = 0; }
  };

  onProgress(1);
  return fx;
}
