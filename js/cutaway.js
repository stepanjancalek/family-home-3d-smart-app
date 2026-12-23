// cutaway.js — floor visibility + razor-clean architectural section cut.
// Every wall / partition / tall-item group owns ONE world-space clip plane. Nothing is ever scaled: doors, windows and walls keep their
// proportions and are sliced at an exact height; the cut faces are painted flat by the 'cap' shader patch (materials_v4.js).
// family_home.glb (LiDAR shell) is a FLAT list of named meshes. At runtime they are classified by name prefix
// (floor / wall side / partition / roof / ground), then merged by material into a few dozen draw calls.
// Floors: 'ext' (whole estate, alias 'ALL'), 'sklep' (estate with the garden cellar opened), 'both' (1NP + 2NP together), '2NP' (with the kutloch), '1NP',
// 'garage' (= the complete 1PP basement storey, aliases '1PP' / '0NP').
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { composePatch, getPatch, LIGHT } from './materials_v4.js';

const BASE_Y = { f1: 0.0, f2: 1.5, garage: -1.2 };
// cut heights (world Y, metres): rear = shell away from the camera + tall items, part = interior partitions, front = camera-facing walls
export const CUT = {
  f1: { rear: 2.42, part: 1.35, front: 0.12 },
  f2: { rear: 3.70, part: 2.85, front: 1.62 },
  garage: { rear: 1.44, part: 0.12, front: -1.08 },
  kut: { rear: 3.77, part: 3.77, front: 2.94 },     // under-roof room: floor 2.885, ceiling 3.81 .. 4.27
  sk: { rear: 4.87, part: 1.35, front: 0.43 },      // garden cellar, both storeys in section: floors 0.38 and 2.71
};
export const isOutdoor = (f) => f === 'ext' || f === 'sklep';
// Both floors at once: the split level works like an amphitheatre. Partitions are cut lower, so the raised East half never hides the great
// room behind it; the garage half-storey stays whole and carries the 2NP like the base of a real maquette.
export const CUT_BOTH = {
  f1: { rear: 2.42, part: 1.10, front: 0.12 },
  f2: { rear: 3.70, part: 2.30, front: 1.62 },
};
const UNCUT = 50;
// room-side planes of the shell: once a facade is cut, wall ends left inside its thickness are painted as section faces
const JOIN = { f1: { east: 1e3, back: -5.22, west: -5.42, front: 5.77 }, f2: { east: 5.51, back: -5.21, west: 0.10, front: 5.71 }, garage: { east: 5.76, back: -5.09, west: -1e3, front: 7.20 }, kut: { east: 1e3, back: -1e3, west: -1e3, front: 1e3 }, sk: { east: 1e3, back: -1e3, west: -1e3, front: 1e3 } };
const SIDE_N = { front: [0, 1], back: [0, -1], east: [1, 0], west: [-1, 0] };

function toF32(attr) {
  if (attr.array instanceof Float32Array && !attr.isInterleavedBufferAttribute) return attr;
  const out = new Float32Array(attr.count * attr.itemSize);
  for (let i = 0; i < attr.count; i++) for (let k = 0; k < attr.itemSize; k++) out[i * attr.itemSize + k] = [attr.getX, attr.getY, attr.getZ, attr.getW][k].call(attr, i);
  return new THREE.BufferAttribute(out, attr.itemSize);
}
function normalizeGeometry(g) {
  // keep position / normal / uv and the baked-light channel uv1 (TEXCOORD_1) — everything else is dropped
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv' && name !== 'uv1') g.deleteAttribute(name);
  }
  g.morphAttributes = {}; g.morphTargetsRelative = false;
  for (const n of ['position', 'normal', 'uv', 'uv1']) if (g.attributes[n]) g.setAttribute(n, toF32(g.attributes[n]));
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.index) {
    const n = g.attributes.position.count;
    const idx = new Uint32Array(n);
    for (let i = 0; i < n; i++) idx[i] = i;
    g.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  return g;
}

// ---- one clip plane per cut group. Materials are cloned per (material, plane) because clippingPlanes live on the material.
// Capped = closed architectural solid: drawn double-sided, its visible inside becomes the flat section face.
const NO_CAP = /glass|leaf|foliage|fabric|linen|duvet|towel|terry|curtain|mirror|rug|cane|led|glow|ember|chrome|steel|screen/i;
let cutId = 0;
function makeCut(top) { return { id: cutId++, plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), UNCUT), uY: { value: UNCUT }, uJoin: { value: new THREE.Vector4(1e3, -1e3, -1e3, 1e3) }, cur: UNCUT, tgt: UNCUT, top }; }
// the plane sits 4 mm low, so solids that END exactly at the cut height (garage walls, 1.42) are still sliced and capped
const setCut = (c, y) => { c.cur = y; c.plane.constant = c.uY.value = y - 0.004; };
const cutCache = new Map();
function cutMat(mat, c, cap) {
  const key = mat.uuid + '|' + c.id + '|' + (cap ? 1 : 0);
  if (cutCache.has(key)) return cutCache.get(key);
  const m = mat.clone(); m.userData = { ...mat.userData };
  m.clippingPlanes = [c.plane]; m.clipShadows = true;
  const solid = cap && mat.isMeshStandardMaterial && !mat.transparent && !NO_CAP.test(mat.name);
  if (solid) m.side = THREE.DoubleSide;
  composePatch(m, { ...getPatch(mat), cap: solid ? { y: c.uY, join: c.uJoin } : null });
  cutCache.set(key, m); return m;
}

// Merge meshes into world-baked geometry, offset by pivotY. Groups by (material, lightmap atlas) so every baked mesh keeps its
// uv1 and gets its exact lm_{atlas}.jpg / lmd_{atlas}.jpg (atlas looked up in lightmap_manifest.json by mesh name BEFORE merging).
function mergeInto(parent, meshes, pivotY, label, opts = {}) {
  const byMat = new Map();
  const mv4 = opts.mv4;
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    const atlas = mv4 ? mv4.atlasOf(m) : '';
    const g = normalizeGeometry(m.geometry.clone());
    if (atlas) { if (!g.attributes.uv1) g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); }
    else g.deleteAttribute('uv1');
    g.applyMatrix4(m.matrixWorld);
    if (pivotY) g.translate(0, -pivotY, 0);
    if (opts.cut) {   // plan rectangle of the source solid -> exact cap test in the shader
      g.computeBoundingBox(); const b = g.boundingBox, n = g.attributes.position.count, a = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { a[i * 4] = b.min.x; a[i * 4 + 1] = b.min.z; a[i * 4 + 2] = b.max.x; a[i * 4 + 3] = b.max.z; }
      g.setAttribute('aBox', new THREE.BufferAttribute(a, 4));
    }
    const key = m.material.uuid + '|' + atlas;
    if (!byMat.has(key)) byMat.set(key, { mat: m.material, atlas, geos: [] });
    byMat.get(key).geos.push(g);
  }
  const out = [];
  for (const { mat, atlas, geos } of byMat.values()) {
    const geo = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    let useMat = mv4 ? mv4.variant(mat, atlas) : mat;
    // indoor meshes without a lightmap: constant room irradiance instead of the realtime sun (which would ignore roof and walls)
    if (opts.probe && !atlas && useMat.isMeshStandardMaterial && !useMat.transparent) { useMat = probeClone(useMat); }
    if (opts.cut) useMat = cutMat(useMat, opts.cut, opts.cap !== false);
    const mesh = new THREE.Mesh(geo, useMat);
    mesh.name = `${label}:${mat.name}${atlas ? '@' + atlas : ''}`;
    const glass = mat.transparent || mat.transmission > 0 || /glass/i.test(mat.name);
    mesh.receiveShadow = !glass;
    mesh.castShadow = false;
    if (glass) { mat.depthWrite = false; mesh.renderOrder = 5; }
    if (opts.castOpaque && !glass) mesh.userData.structural = true;
    mesh.userData.cut = opts.cut || null; mesh.userData.castRank = opts.rank || 0;
    parent.add(mesh);
    out.push(mesh);
  }
  return out;
}

const probeCache = new Map();
function probeClone(mat) {
  if (!probeCache.has(mat)) { const m = mat.clone(); m.userData = { ...mat.userData }; probeCache.set(mat, composePatch(m, { ...getPatch(mat), probe: true })); }
  return probeCache.get(mat);
}

function pivotGroup(parent, y, name) {
  const g = new THREE.Group();
  g.name = name;
  g.position.y = y;
  parent.add(g);
  return g;
}

export const FLOOR_ALIAS = { ALL: 'ext', all: 'ext', ext: 'ext', exterior: 'ext', both: 'both', BOTH: 'both', Both: 'both', '2NP': '2NP', '2np': '2NP', '1NP': '1NP', '1np': '1NP', garage: 'garage', '0NP': 'garage', '0np': 'garage', '1PP': 'garage', '1pp': 'garage', suteren: 'garage', areal: 'ext', sklep: 'sklep', cellar: 'sklep' };

export function createCutaway(ctx, gltfScene) {
  const { scene } = ctx;
  const mv4 = ctx.materialsV4 || null;
  gltfScene.updateMatrixWorld(true);

  const all = [];
  gltfScene.traverse((o) => { if (o.isMesh) all.push(o); });

  const world = new THREE.Group();
  world.name = 'HouseShell';
  scene.add(world);

  const groups = {
    f1: pivotGroup(world, 0, 'F1'),
    f2: pivotGroup(world, 0, 'F2'),
    garage: pivotGroup(world, 0, 'FGarage'),
    balcony: pivotGroup(world, 0, 'FBalcony'),
    roof: pivotGroup(world, 0, 'FRoof'),
    exterior: pivotGroup(world, 0, 'FExterior'),   // LiDAR terrain, driveway, walkway, patio — hidden in Studio Diorama modes
    patioDoors: pivotGroup(world, 0, 'FPatioDoors'),
    spine: pivotGroup(world, 0, 'Spine'),
    stairGlass: pivotGroup(world, 0, 'FStairGlass'),   // stair balustrade + landing guards: whenever both ends of the stairs are visible
    kut: pivotGroup(world, 0, 'FKutloch'),         // under-roof room beside kids' room 2: Exterior + 2NP
    garRoof: pivotGroup(world, 0, 'FGarageRoof'),  // slab over the garage front + balcony deck: lid of the closed base in 'both'
    sk: pivotGroup(world, 0, 'FSklep'), skRoof: pivotGroup(world, 0, 'FSklepRoof'), skStair: pivotGroup(world, 0, 'FSklepStair'),   // garden cellar
    upper1: pivotGroup(world, 0, 'FUpper1'),       // ceiling-mounted fittings: only with a real ceiling above (Exterior / interior full view)
    upper2: pivotGroup(world, 0, 'FUpper2'),       // bathroom soffits, curtain rods, ceiling lamps of the 2NP
  };

  // furniture of rooms that are closed most of the time: only drawn when somebody can look inside (saves ~110 draw calls outdoors, ~55 in 'both')
  Object.assign(groups, { garFurn: pivotGroup(groups.garage, 0, 'FGarFurn'), kutFurn: pivotGroup(groups.kut, 0, 'FKutFurn'), skFurn: pivotGroup(groups.sk, 0, 'FSkFurn') });

  // cut groups. kind: 'side' (rear or front height, depends on the camera), 'part' (partitions), 'step' (wall below the 2NP West edge), 'tall' (always the rear height)
  const cuts = [], sides = [];
  const addCut = (group, kind, floorKey, side = null) => {
    const c = { ...makeCut(0), group, kind, floor: floorKey, side };
    group.userData.cut = c; cuts.push(c); if (kind === 'side') sides.push(c);
    return c;
  };
  const makeSides = (parent, floorKey, label) => {
    const o = {};
    for (const s of Object.keys(SIDE_N)) { o[s] = pivotGroup(parent, 0, `${label}_${s}`); addCut(o[s], 'side', floorKey, s); }
    return o;
  };
  const sides1 = makeSides(groups.f1, 'f1', 'W1NP');
  const sides2 = makeSides(groups.f2, 'f2', 'W2NP');
  const sidesG = makeSides(groups.garage, 'garage', 'WGar');
  const sidesK = makeSides(groups.kut, 'kut', 'WKut'), sidesS = makeSides(groups.sk, 'sk', 'WSk');
  const partS = pivotGroup(groups.sk, 0, 'PartSk'), cPartS = addCut(partS, 'part', 'sk'), tallS = pivotGroup(groups.sk, 0, 'TallSk'), cTallS = addCut(tallS, 'tall', 'sk');
  const part1 = pivotGroup(groups.f1, 0, 'Part1'), part2 = pivotGroup(groups.f2, 0, 'Part2'), partG = pivotGroup(groups.garage, 0, 'PartG');
  const cPart1 = addCut(part1, 'part', 'f1'), cPart2 = addCut(part2, 'part', 'f2'), cPartG = addCut(partG, 'part', 'garage');
  const step1 = pivotGroup(groups.f1, 0, 'Step1'), cStep1 = addCut(step1, 'step', 'f1');   // wall under the 2NP West edge: carries the slab in 'both'
  const cSpine = addCut(groups.spine, 'part', 'spine');                            // stair walls span both floors
  const tall1 = pivotGroup(groups.f1, 0, 'Tall1'), tall2 = pivotGroup(groups.f2, 0, 'Tall2'), tallG = pivotGroup(groups.garage, 0, 'TallG');
  const cTall1 = addCut(tall1, 'tall', 'f1'), cTall2 = addCut(tall2, 'tall', 'f2'), cTallG = addCut(tallG, 'tall', 'garage');

  const B = { step: [], f1: { fixed: [], part: [], sides: {} }, f2: { fixed: [], part: [], sides: {} }, garage: { fixed: [], part: [], sides: {} }, roof: [], balcony: [], ground: [], spine: [], kut: { fixed: [], sides: {} }, sk: { fixed: [], part: [], tall: [], sides: {} }, skRoof: [], skStair: [], garRoof: [], garFurn: [], kutFurn: [], skFurn: [], door: [], patioDoors: [], stairGlass: [], upper1: [], upper2: [] };
  const vacuumMeshes = [];
  for (const f of [B.f1, B.f2, B.garage, B.kut, B.sk]) for (const s of Object.keys(SIDE_N)) f.sides[s] = [];
  const sideOf = (n) => (/North/.test(n) ? 'front' : /South/.test(n) ? 'back' : /East/.test(n) ? 'east' : 'west');

  // Name-prefix classification. Exact rules first, generic prefixes after them.
  const classify = (m) => {
    const n = m.name;
    // Round 4: kutloch, garden cellar, basement
    if (/^Kutloch_Wall_/.test(n)) return B.kut.sides[sideOf(n.replace(/^Kutloch_Wall_/, ''))].push(m);
    if (/^Kutloch_/.test(n)) return (/^Kutloch_Floor/.test(n) ? B.kut.fixed : B.kutFurn).push(m);
    if (/^SklepRoof_/.test(n)) return B.skRoof.push(m);
    if (/^SklepStair_/.test(n)) return B.skStair.push(m);
    if (/^Sklep_Wall_Lining/.test(n)) return B.sk.tall.push(m);
    if (/^Sklep_Front_/.test(n)) return B.sk.sides.front.push(m);
    if (/^Sklep_West_/.test(n)) return B.sk.sides.west.push(m);
    if (/^Sklep_Wall_/.test(n)) return B.sk.sides[/_Front/.test(n) ? 'front' : /_Back/.test(n) ? 'back' : /_East/.test(n) ? 'east' : 'west'].push(m);
    if (/^Sklep_Part_/.test(n)) return B.sk.part.push(m);
    if (/^Sklep_/.test(n)) return (/^Sklep_(Floor|Slab)/.test(n) ? B.sk.fixed : B.skFurn).push(m);
    if (/^(Garage_Roof_|Balc_Deck)/.test(n)) return B.garRoof.push(m);
    if (/^Basement_Door_/.test(n)) return B.garage.part.push(m);
    if (/^Basement_(BlueTiles|YellowWall)/.test(n)) return B.garage.sides.east.push(m);
    if (/^Stair_Down_Step/.test(n)) return B.garage.fixed.push(m);
    if (/^(Basement_|Garage_Car_)/.test(n)) return B.garFurn.push(m);
    if (/^Back_Balc_/.test(n)) return B.balcony.push(m);                        // South balcony deck + railing: exterior only
    if (/^Front_Attic_Win_/.test(n)) return B.roof.push(m);                     // window of the timber gable
    if (/^Front_Stone_Pier/.test(n)) return B.ground.push(m);                   // 3.9 m sandstone entrance pier
    if (/^Stair_Glass_/.test(n)) return B.stairGlass.push(m);
    if (/^Bath_Soffit_|_CurtainRod_|_CeilingLight_/.test(n)) return B.upper2.push(m);
    if (/^Back_Cellar_/.test(n)) return B.garage.sides.back.push(m);
    if (/^(Master_Ochre_Wall_E|Bath_Tile_Wall_E_|Study_Ochre_E|Study_WallShelf|Bath_Mirror|Bath_Oak_Shelves)/.test(n)) return B.f2.sides.east.push(m);   // finishes + fittings hung on the East wall
    if (/^Mezz_Red_Accent_Wall_/.test(n)) return B.f2.sides.back.push(m);
    if (/^(Wall_2NP_West_Green|GreenRoom_Accent_W|GreenRoom_Cabinet)/.test(n)) return B.f2.sides.west.push(m);   // lime niche wall + the white cabinets hung on it
    if (/^LR_(TV_OLED|FigurineShelf)/.test(n)) return B.f1.sides.west.push(m);  // hangs on the West wall
    if (/^(Roof_|Gable_|Ceiling_2NP_|Ceiling_1NP_)/.test(n)) return B.roof.push(m);
    if (/^Wall_1NP_(North|South)_VaultFill/.test(n)) return B.roof.push(m);   // gable triangles above the 2.5 m walls: roof context only (no floating gables in 1NP)
    if (/^West_Chimney_/.test(n)) return B.ground.push(m);
    if (/^Front_Timber_Cladding/.test(n)) return B.roof.push(m);                // timber gable cladding above the 2.5 m walls: roof context                    // exterior chimney stack: never floats over the 1NP diorama
    if (/^Patio_Sliding_Doors/.test(n)) return B.patioDoors.push(m);
    if (/^LR_RobotVacuum/.test(n)) return vacuumMeshes.push(m);   // the baked robot vacuum is animated by furnishing.js (smart-home device)
    if (/^(Terrain_|Driveway_|Entry_|Walkway_|Patio_|SklepYard_|Kulna_|West_Outdoor_)/.test(n)) return B.ground.push(m);   // garden, paths, lower patio + upper terrace, kulna, outdoor fireplace: hidden in Studio Diorama
    if (/^Balc_Door_/.test(n)) return B.f2.sides.front.push(m);
    if (/^Balc_/.test(n)) return B.balcony.push(m);
    if (/^Garage_Door_/.test(n)) return B.door.push(m);
    if (/^Garage_/.test(n)) {
      if (/^Garage_Part_|^Garage_Wall_West_Spine/.test(n)) return B.garage.part.push(m);
      if (/^Garage_(Wall_|Front_Win|East_Win|South_Win)/.test(n)) return B.garage.sides[/^Garage_Front/.test(n) ? 'front' : sideOf(n.replace(/^Garage_Wall_/, ''))].push(m);
      return B.garage.fixed.push(m);
    }
    if (/^Stair_Wall_/.test(n)) return B.spine.push(m);
    if (/^Wall_2NP_/.test(n)) return B.f2.sides[sideOf(n.replace(/^Wall_2NP_/, ''))].push(m);
    if (/^(Part_2NP_|Master_Ochre_Wall|Study_Ochre|GreenRoom_Accent|Bath_Tile_Wall|Master_Wardrobe|Master_Door|Bath_Door|Bath_Towel_Radiator|Bath_Robe|Bath_Shower_(Glass|Fittings))/.test(n)) return B.f2.part.push(m);   // partitions + everything built into or hung on them is sliced at one height
    if (/^Mezz_South_Win|^Master_South_Door/.test(n)) return B.f2.sides.back.push(m);
    if (/^Bath_East_Win/.test(n)) return B.f2.sides.east.push(m);
    if (/^(Floor_2NP_|Mezz_|Master_|Bath_|GreenRoom_|Study_)/.test(n)) return B.f2.fixed.push(m);
    if (/^Vestibule_Bench/.test(n)) return B.f1.fixed.push(m);              // furniture, never trimmed with the partitions
    if (/^Wall_1NP_(Mezz_Parapet)/.test(n)) return B.f1.fixed.push(m);
    if (/^Wall_1NP_Vestibule_East/.test(n)) return B.step.push(m);
    if (/^Wall_1NP_Vestibule_Return/.test(n)) return B.f1.part.push(m);
    if (/^Wall_1NP_/.test(n)) return B.f1.sides[sideOf(n.replace(/^Wall_1NP_/, ''))].push(m);
    if (/^(Part_Kitchen|Part_Vestibule|Part_GuestWC|Vestibule_)/.test(n)) return B.f1.part.push(m);
    if (/^(Kitchen_North_Win|GuestWC_North_Win|Front_Entry_)/.test(n)) return B.f1.sides.front.push(m);
    if (/^Living_Garden_Window/.test(n)) return B.f1.sides.back.push(m);
    if (/^Patio_Sliding_Doors/.test(n)) return B.f1.sides.west.push(m);
    return B.f1.fixed.push(m);
  };
  all.forEach(classify);

  const struct = []; // opaque shell meshes: shadow casters + pin occluders
  const add = (arr) => arr.forEach((m) => { if (m.userData.structural) struct.push(m); });
  const mk = (parent, list, label, o = {}) => add(mergeInto(parent, list, 0, label, { castOpaque: true, mv4, ...o }));
  // 'fixed' groups: everything that can reach a cut plane is split off and clipped at the rear height; low furniture stays unclipped (cheaper)
  const box3 = new THREE.Box3();
  const split = (list, h) => { const lo = [], hi = []; for (const m of list) { m.updateWorldMatrix(true, false); (box3.setFromObject(m).max.y > h - 0.01 ? hi : lo).push(m); } return [lo, hi]; };
  const [f1lo, f1hi] = split(B.f1.fixed, CUT.f1.rear), [f2lo, f2hi] = split(B.f2.fixed, CUT.f2.rear), [gLo, gHi] = split(B.garage.fixed, CUT.garage.rear);
  mk(groups.f1, f1lo, 'F1fixed', { probe: true, rank: 2 });
  mk(tall1, f1hi, 'F1tall', { probe: true, cut: cTall1, rank: 1 });
  mk(part1, B.f1.part, 'F1part', { probe: true, cut: cPart1 });
  mk(step1, B.step, 'F1step', { probe: true, cut: cStep1 });
  for (const s of Object.keys(SIDE_N)) mk(sides1[s], B.f1.sides[s], `W1_${s}`, { probe: true, cut: sides1[s].userData.cut });
  mk(groups.f2, f2lo, 'F2fixed', { probe: true, rank: 3 });
  mk(tall2, f2hi, 'F2tall', { probe: true, cut: cTall2, rank: 1 });
  mk(part2, B.f2.part, 'F2part', { probe: true, cut: cPart2 });
  for (const s of Object.keys(SIDE_N)) mk(sides2[s], B.f2.sides[s], `W2_${s}`, { probe: true, cut: sides2[s].userData.cut });
  mk(groups.spine, B.spine, 'Spine', { probe: true, cut: cSpine });
  mk(groups.garage, gLo, 'GarFixed', { probe: true, rank: 3 });
  mk(tallG, gHi, 'GarTall', { probe: true, cut: cTallG, rank: 2 });
  mk(partG, B.garage.part, 'GarPart', { probe: true, cut: cPartG });
  for (const s of Object.keys(SIDE_N)) mk(sidesG[s], B.garage.sides[s], `WG_${s}`, { probe: true, cut: sidesG[s].userData.cut });
  // kutloch: sides cut like any storey; garden cellar: a section through both of its floors
  mk(groups.kut, B.kut.fixed, 'KutFixed', { probe: true, rank: 3 });
  for (const s of Object.keys(SIDE_N)) mk(sidesK[s], B.kut.sides[s], `WK_${s}`, { probe: true, cut: sidesK[s].userData.cut, rank: 1 });
  mk(groups.garRoof, B.garRoof, 'GarRoof', { rank: 1 });
  mk(groups.sk, B.sk.fixed, 'SkFixed', { probe: true, rank: 3 });
  mk(groups.garFurn, B.garFurn, 'GarFurn', { probe: true, rank: 3 });
  mk(groups.kutFurn, B.kutFurn, 'KutFurn', { probe: true, rank: 3 });
  mk(groups.skFurn, B.skFurn, 'SkFurn', { probe: true, rank: 3 });
  mk(partS, B.sk.part, 'SkPart', { probe: true, cut: cPartS, rank: 2 });
  mk(tallS, B.sk.tall, 'SkTall', { probe: true, cut: cTallS, rank: 2 });
  for (const s of Object.keys(SIDE_N)) mk(sidesS[s], B.sk.sides[s], `WS_${s}`, { cut: sidesS[s].userData.cut, rank: 1 });
  mk(groups.skRoof, B.skRoof, 'SkRoof', { rank: 0 });
  mk(groups.skStair, B.skStair, 'SkStair', { rank: 2 });
  mergeInto(groups.stairGlass, B.stairGlass, 0, 'StairGlass', { mv4, probe: true });
  mergeInto(groups.upper1, B.upper1, 0, 'Upper1', { mv4, probe: true });
  mergeInto(groups.upper2, B.upper2, 0, 'Upper2', { mv4, probe: true });
  mk(groups.balcony, B.balcony, 'Balcony', { rank: 4 });
  mk(groups.exterior, B.ground, 'Ground', { rank: 4 });
  mk(groups.patioDoors, B.patioDoors, 'PatioDoors', { probe: true, cut: sides1.west.userData.cut });
  const heightOf = (c) => { box3.makeEmpty(); c.group.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box3.union(o.geometry.boundingBox); } }); return box3.isEmpty() ? 0 : box3.max.y; };
  for (const c of cuts) c.top = heightOf(c) + 0.02;                             // an uncut group animates from its own top edge

  // roof: tile planes stay individual shadow casters; gables / ceilings merge by material
  {
    const rest = [];
    B.roof.forEach((m) => {
      if (!/^Roof_(?!Skylight)/.test(m.name) || /Fascia|Ridge|Seam|Chimney_Small|Satellite|Vault|Raise|Kutloch|Downpipes|Solar/.test(m.name)) { rest.push(m); return; }
      m.updateWorldMatrix(true, false);
      const atlas = mv4 ? mv4.atlasOf(m) : '';
      const rg = normalizeGeometry(m.geometry.clone()); if (!atlas) rg.deleteAttribute('uv1');
      const mesh = new THREE.Mesh(rg.applyMatrix4(m.matrixWorld), mv4 ? mv4.variant(m.material, atlas) : m.material);
      mesh.name = m.name; mesh.receiveShadow = true; mesh.userData.structural = true; struct.push(mesh); groups.roof.add(mesh);
    });
    mergeInto(groups.roof, rest, 0, 'Roof', { mv4 });
  }

  // garage door: rolls up into the head (scale Y about its top edge) -> never pokes into the 2NP rooms above
  const DOOR_TOP = 0.965;
  const doorScale = pivotGroup(groups.garage, 0, 'DoorScale');
  const hinge = new THREE.Group(); hinge.name = 'DoorHinge';
  hinge.position.set(0, DOOR_TOP, 0);
  doorScale.add(hinge);
  const doorMeshesNew = [];
  B.door.forEach((m) => {
    m.updateWorldMatrix(true, false);
    const atlas = mv4 ? mv4.atlasOf(m) : '';
    const g = normalizeGeometry(m.geometry.clone()); if (!atlas) g.deleteAttribute('uv1');
    g.applyMatrix4(m.matrixWorld);
    g.computeBoundingBox(); { const b = g.boundingBox, n = g.attributes.position.count, a = new Float32Array(n * 4); for (let i = 0; i < n; i++) a.set([b.min.x, b.min.z, b.max.x, b.max.z], i * 4); g.setAttribute('aBox', new THREE.BufferAttribute(a, 4)); }
    g.translate(0, -DOOR_TOP, 0);
    const mesh = new THREE.Mesh(g, cutMat(mv4 ? mv4.variant(m.material, atlas) : m.material, sidesG.front.userData.cut, true));
    mesh.name = m.name; mesh.receiveShadow = true;
    hinge.add(mesh); doorMeshesNew.push(mesh);
  });
  const door = { hinge, open: 0, target: 0, moving: false, meshes: doorMeshesNew };

  // -------- bright window cards: a soft daylight / twilight gradient 0.4 m behind the panes (only while the garden is hidden)
  // [side, floor, opening u0, u1, y0, y1] — u runs along the wall (Z for West / East, X for North / South)
  const cardMat = new THREE.ShaderMaterial({
    uniforms: { uDusk: LIGHT.uDusk, uKey: LIGHT.uKey, d0: { value: new THREE.Color(0xe9d5b4).multiplyScalar(1.2) }, d1: { value: new THREE.Color(0xfff3df).multiplyScalar(1.2) }, n0: { value: new THREE.Color(0x8a6a78) }, n1: { value: new THREE.Color(0x2b3a66) } },
    side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying float vH; void main(){ vH = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 d0, d1, n0, n1; uniform float uDusk, uKey; varying float vH; void main(){ float h = smoothstep(0.0, 1.0, vH); gl_FragColor = vec4(mix(mix(d0, d1, h) * mix(0.35, 1.0, uKey), mix(n0, n1, h) * 0.8, uDusk), 1.0); }',
  });
  const cards = [], camDir = new THREE.Vector2(0.75, -0.66);
  const cardRoot = pivotGroup(world, 0, 'WindowCards');
  for (const [side, fl, u0, u1, y0, y1] of [
    ['west', 'f1', -1.55, 1.50, 0.0, 2.25], ['front', 'f1', -4.85, -3.75, 0.95, 2.15], ['front', 'f1', -2.90, -2.25, 1.45, 2.10], ['front', 'f1', -1.55, -0.25, 0.0, 2.15],
    ['back', 'f1', -4.85, -3.55, 0.08, 2.22], ['front', 'f2', 1.00, 1.95, 1.5, 3.6], ['front', 'f2', 3.50, 4.45, 1.5, 3.6],
    ['back', 'f2', 1.35, 2.15, 1.5, 3.65], ['back', 'f2', 3.60, 4.40, 1.5, 3.65], ['east', 'f2', -0.40, 0.30, 1.52, 3.68],
    ['front', 'garage', 1.10, 2.42, 0.42, 0.92], ['east', 'garage', 3.20, 4.60, 0.45, 0.95], ['east', 'garage', -0.60, 0.20, 0.50, 1.00], ['east', 'garage', -4.00, -2.70, 0.48, 1.00],
    ['back', 'garage', 1.30, 2.85, 0.62, 1.10], ['back', 'garage', 3.34, 4.33, -1.03, 1.10],
  ]) {
    const plane = { west: -5.555 - 0.4, east: (fl === 'garage' && u0 > 1.6 ? 6.27 : 6.029) + 0.25, front: fl === 'garage' ? 7.646 + 0.25 : u0 === -1.55 && fl === 'f1' ? 5.85 : 5.90 + 0.4, back: -5.726 - 0.25 }[side], alongZ = side === 'west' || side === 'east';
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), cardMat); m.name = 'WindowCard_' + side; m.castShadow = m.receiveShadow = false;
    if (alongZ) m.rotation.y = Math.PI / 2;
    // interior view: oversized (seen at any angle). Diorama: only what the camera can see through the opening — shifted sideways by the view
    // parallax and kept low enough that it never shows above the cut wall
    const place = (full) => {
      let a = u0 - 0.6, b = u1 + 0.6;
      if (!full) { const n = alongZ ? camDir.x : camDir.y, t = alongZ ? camDir.y : camDir.x, sh = THREE.MathUtils.clamp((-t / Math.max(Math.abs(n), 0.3)) * 0.42, -0.8, 0.8); a = u0 + Math.min(sh, 0); b = u1 + Math.max(sh, 0); }
      const lo = full ? y0 - 1.0 : Math.max(y0 - 0.5, BASE_Y[fl] - (fl === 'f2' ? 0.1 : 0.5)), hi = full ? y1 + 0.8 : Math.min(y1, CUT[fl].rear - 0.42), u = (a + b) / 2;
      m.scale.set(b - a, hi - lo, 1); m.position.set(alongZ ? plane : u, (lo + hi) / 2, alongZ ? u : plane);
    };
    cardRoot.add(m); cards.push({ m, place, cut: { f1: sides1, f2: sides2, garage: sidesG }[fl][side].userData.cut, floor: fl });
  }

  // -------- floor state machine --------
  // showOn per floor key. Roof / balcony only in 'ext'. '1NP' = main floor + the half-level garage beside it (2NP removed).
  const toggles = [
    { obj: groups.f1, showOn: ['ext', 'both', '1NP'] },
    { obj: groups.f2, showOn: ['ext', 'both', '2NP'] },
    { obj: groups.garage, showOn: ['ext', 'both', '1NP', 'garage'] },
    { obj: groups.spine, showOn: ['ext', 'both', '1NP', 'garage'] },
    { obj: groups.patioDoors, showOn: ['ext', 'both', '1NP'] },
    { obj: groups.stairGlass, showOn: ['ext', 'both'] },
    { obj: groups.roof, showOn: ['ext'] },
    { obj: groups.balcony, showOn: ['ext'] },
    { obj: groups.kut, showOn: ['ext', '2NP'] },
    { obj: groups.garRoof, showOn: ['ext', 'both'] },
    { obj: groups.sk, showOn: ['ext'] },
    { obj: groups.skRoof, showOn: ['ext'] },
    { obj: groups.skStair, showOn: ['ext'] },
    { obj: groups.upper1, showOn: ['ext'] },
    { obj: groups.upper2, showOn: ['ext'] },
  ];
  // flat lid over the wardrobe niche: the hollow carcass between the sliced walls reads as one solid section face (follows the partition cut)
  const lid = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ fog: false }));
  lid.material.color = LIGHT.uCapColor.value; lid.position.set(2.235, CUT.f2.part, -2.285); lid.name = 'WardrobeLid'; world.add(lid);
  let floor = 'ext';
  let cutawayEnabled = true;                       // false = interior full view: every floor + roof, nothing cut
  const state = { floor, animating: false, wallsMoving: false, interiorFullView: false };
  let lastKey = '';
  const listeners = [];

  // active cut table of a storey ('f1' | 'f2' | 'garage')
  const cutOf = (fl) => (floor === 'both' && CUT_BOTH[fl]) || CUT[fl];
  const cutTarget = (c) => {
    if (!cutawayEnabled || floor === 'ext') return c.top;
    if ((c.floor === 'sk') !== (floor === 'sklep')) return c.top;                          // 'sklep' opens the garden cellar only, every other mode leaves it closed
    if (floor === 'both' && c.floor === 'garage') return c.top;                          // the garage storey is the closed base of the maquette
    const H = c.floor === 'spine' ? (floor === 'both' ? cutOf('f2') : CUT[floor === 'garage' ? 'garage' : 'f1']) : cutOf(c.floor);
    if (c.kind === 'step') return floor === 'both' ? BASE_Y.f2 + 0.004 : H.part;          // ends exactly where the 2NP wall above it starts
    if (c.kind === 'part') return H.part;
    if (c.kind === 'tall') return H.rear;
    if (floor === '2NP' && c.floor === 'f2' && c.side === 'west') return H.rear;         // wall between kids' room 2 and the kutloch: always standing, its opening is the way in
    if (floor === 'both' && c.floor === 'f2' && c.side === 'west') return H.part;        // seen together, the 2NP West wall is an inner wall above the great room
    const n = SIDE_N[c.side];
    return n[0] * camDir.x + n[1] * camDir.y > 0.32 ? H.front : H.rear;
  };
  const isCut = (c) => c.tgt < cutOf(c.floor).rear - 0.01;

  function applyVisibility() {
    const full = !cutawayEnabled, studio = !isOutdoor(floor), only2 = studio && floor === '2NP', key = floor === 'sklep' ? 'ext' : floor;
    for (const t of toggles) t.obj.visible = full || t.showOn.includes(key);
    if (floor === 'sklep' && !full) groups.skRoof.visible = groups.skStair.visible = false;
    if (studio) groups.sk.visible = groups.skRoof.visible = groups.skStair.visible = false;   // the cellar stands in the garden, never on the studio table
    groups.garFurn.visible = full || floor === '1NP' || floor === 'garage' || (isOutdoor(floor) && (door.open > 0 || door.target > 0));
    groups.kutFurn.visible = full || floor === '2NP';
    groups.skFurn.visible = full || floor === 'sklep';
    if (only2) for (const g of [groups.f1, groups.garage, groups.spine, groups.patioDoors, groups.stairGlass, groups.garRoof, groups.upper1]) g.visible = false;   // 2NP is its own slab, also in the full view
    if (full && studio) groups.balcony.visible = false;
    groups.exterior.visible = !studio;             // Studio Diorama: no terrain, drive or patio — the house sits alone on the table
    lid.visible = !full && (floor === '2NP' || floor === 'both');
    state.studio = studio;
  }
  function refresh(immediate) {
    applyVisibility();
    lastKey = '';
    state.immediate = immediate;
    state.floor = floor; state.interiorFullView = !cutawayEnabled;
  }
  function setFloor(f, immediate = false) {
    // floors NEVER move: they stay at their real architectural Y; hidden floors are simply switched off.
    floor = FLOOR_ALIAS[f] || 'ext';
    refresh(immediate);
    listeners.forEach((fn) => fn('start', floor));
    listeners.forEach((fn) => fn('end', floor));
  }
  function setCutawayEnabled(on, immediate = true) {
    cutawayEnabled = !!on;
    refresh(immediate);
    listeners.forEach((fn) => fn('end', floor));
  }
  setFloor('ext', true);

  // baked robot vacuum -> its own pivot so furnishing.js can drive it (smart-home device); origin = footprint centre on the floor
  const vacuum = (() => {
    if (!vacuumMeshes.length) return null;
    const box = new THREE.Box3(); vacuumMeshes.forEach((m) => box.expandByObject(m));
    const c = box.getCenter(new THREE.Vector3()); const grp = new THREE.Group(); grp.name = 'RobotVacuum'; grp.position.set(c.x, 0, c.z); groups.f1.add(grp);
    for (const m of vacuumMeshes) { m.updateWorldMatrix(true, false); const g = normalizeGeometry(m.geometry.clone()); g.deleteAttribute('uv1'); g.applyMatrix4(m.matrixWorld); g.translate(-c.x, 0, -c.z); const mesh = new THREE.Mesh(g, mv4 ? mv4.upgrade(m.material, m.name) : m.material); mesh.name = m.name; grp.add(mesh); }
    return { group: grp, x: c.x, z: c.z };
  })();

  function update(dt, camera, target) {
    camDir.set(camera.position.x - target.x, camera.position.z - target.z);
    if (camDir.lengthSq() > 1e-6) camDir.normalize();
    const key = floor + cutawayEnabled + camDir.x.toFixed(2) + camDir.y.toFixed(2);
    if (key !== lastKey) {
      lastKey = key;
      for (const c of cuts) { c.tgt = cutTarget(c); if (state.immediate) setCut(c, c.tgt); else if (c.cur > c.top) setCut(c, c.top); }
      state.immediate = false;
      for (const c of cuts) {   // facades cut on this storey -> join planes for everything that stays standing
        const J = JOIN[c.floor === 'spine' ? 'garage' : c.floor], self = c.kind === 'side' && isCut(c);
        const on = (side) => !self && cutawayEnabled && !isOutdoor(floor) && sides.some((q) => q.floor === (c.floor === 'spine' ? 'garage' : c.floor) && q.side === side && isCut(q));
        c.uJoin.value.set(on('east') ? J.east + 0.002 : 1e3, on('back') ? J.back - 0.002 : -1e3, on('west') ? J.west - 0.002 : -1e3, on('front') ? J.front + 0.002 : 1e3);
      }
      for (const c of cards) c.place(!cutawayEnabled);
      const storey = { f1: floor === '1NP' || floor === 'both', f2: floor === '2NP' || floor === 'both', garage: floor === '1NP' || floor === 'garage' };
      for (const c of cards) c.m.visible = !isOutdoor(floor) && (!cutawayEnabled || (storey[c.floor] && c.cut.tgt >= cutOf(c.floor).rear - 0.001));
    }
    const k = 1 - Math.exp(-dt * 7), was = state.wallsMoving;
    let moving = false;
    for (const c of cuts) if (c.cur !== c.tgt) { const y = c.cur + (c.tgt - c.cur) * k; if (Math.abs(y - c.tgt) < 0.004) setCut(c, c.tgt); else { setCut(c, y); moving = true; } }
    state.wallsMoving = moving;
    if (lid.visible) lid.position.y = cPart2.cur + 0.002;
    if (was && !moving) listeners.forEach((fn) => fn('settled', null));

    if (door.open !== door.target) {
      const dir = Math.sign(door.target - door.open);
      door.open = THREE.MathUtils.clamp(door.open + dir * dt / 3.2, 0, 1);
      if (Math.abs(door.open - door.target) < 1e-4) { door.open = door.target; applyVisibility(); listeners.forEach((fn) => fn('door', door.open)); }
      const e = door.open * door.open * (3 - 2 * door.open);
      door.hinge.scale.y = Math.max(1 - 0.96 * e, 0.001);
      door.moving = door.open !== door.target;
    }
  }

  // clip any later-added mesh (pendant cords …) with the rear plane of a floor; no caps on thin props
  function clip(root, floorKey) { const c = { f1: cTall1, f2: cTall2, garage: cTallG }[floorKey]; root.traverse((o) => { if (o.isMesh) { o.material = cutMat(o.material, c, false); o.userData.cut = c; } }); }
  // first opaque hit that is not cut away (raycasts know nothing about clip planes)
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  function firstHit(ray) {
    for (const h of ray.intersectObjects(struct.filter(shown), false)) { const c = h.object.userData.cut; if (!c || h.point.y <= c.cur + 1e-3) return h; }
    return null;
  }

  // shell first (walls, partitions, roof), then tall items, then furniture
  const MAX_CASTERS = 120;                       // the shadow map is only refreshed on changes, hidden groups cost nothing
  struct.sort((a, b) => (a.userData.castRank || 0) - (b.userData.castRank || 0));
  struct.slice(0, MAX_CASTERS).forEach((m) => { m.castShadow = true; });

  return {
    world, groups, sides, cuts, clip, firstHit, door, vacuum, update, setFloor, setCutawayEnabled, state, struct, BASE_Y,
    setInteriorFullView(on) { setCutawayEnabled(!on); },
    get cutawayEnabled() { return cutawayEnabled; },
    get floor() { return floor; },
    on(fn) { listeners.push(fn); },
    toggleDoor(open) { door.target = open === undefined ? (door.target ? 0 : 1) : (open ? 1 : 0); applyVisibility(); listeners.forEach((fn) => fn('doorStart', door.target)); return door.target; },
  };
}
