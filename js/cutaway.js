// cutaway.js — floor visibility + razor-clean architectural section cut.
// Every wall / partition / tall-item group owns ONE world-space clip plane. Nothing is ever scaled: doors, windows and walls keep their
// proportions and are sliced at an exact height; the cut faces are painted flat by the 'cap' shader patch (materials.js).
// family_home.glb (LiDAR shell) is a FLAT list of named meshes. At runtime they are classified by name prefix
// (floor / wall side / partition / roof / ground), then merged by material into a few dozen draw calls.
// Draw calls: flat colours and same-texture tints are batched per group (vertex attributes), repeated garden plants become THREE.InstancedMesh.
// Room focus (Round 6): one room alone on the table with its full-height back walls. Every source mesh keeps a number through the merge (vertex attribute aKey) and
// a visibility 0..1 in a small texture, so rooms and walls dissolve without extra draw calls; hidden triangles leave the index buffer once a change has settled.
// Which mesh belongs to which room and wall side comes from the node extras r6_role / r6_floor / r6_rooms / r6_host / r6_also written by the Blender build.
// Floors: 'ext' (whole estate, alias 'ALL'), 'sklep' (estate with the garden cellar opened), 'both' (1NP + 2NP together), '2NP' (with the kutloch), '1NP',
// 'garage' (= the complete 1PP basement storey, aliases '1PP' / '0NP').
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { composePatch, getPatch, LIGHT, VIS_W } from './materials.js';
import { createFocus, sidesOf, facing } from './room_focus.js';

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
const NO_CAP = /glass|leaf|foliage|fabric|linen|duvet|towel|terry|curtain|mirror|rug|cane|led|glow|ember|chrome|steel|screen|emissive|art_|nocap|CC0_|cloth|wire/i;
// draped bedding: its light map charts meet with visible steps, so it takes the smooth light of the probe volume
const SOFT = /^(Master|GreenRoom|Study)_Bed_(Duvet|Throw|Pillow)|^Kutloch_(Blanket|Pillow)/;
let cutId = 0;
function makeCut(top) { return { id: cutId++, plane: new THREE.Plane(new THREE.Vector3(0, -1, 0), UNCUT), uY: { value: UNCUT }, uJoin: { value: new THREE.Vector4(1e3, -1e3, -1e3, 1e3) }, cur: UNCUT, tgt: UNCUT, top }; }
// the plane sits 4 mm low, so solids that END exactly at the cut height (garage walls, 1.42) are still sliced and capped
const setCut = (c, y) => {      // a whole wall has no section face
  const whole = y >= c.top - 1e-4 && c.top > 0; c.cur = y; c.plane.constant = c.uY.value = whole ? 1e3 : y - 0.004;
  if (c.swap && whole !== c.whole) { c.whole = whole; for (const [mesh, plain, cut] of c.swap) mesh.material = whole ? plain : cut; }
};
// The cap shader writes gl_FragDepth: one depth per PIXEL, not per MSAA sample, so along every joint of two wall segments their bright hidden end faces win a few
// samples and draw a dotted seam. Every wall therefore uses its plain material (sample-exact depth, early-Z) for as long as it is not sliced: outdoors and in a room focus.
const cutCache = new Map();
function cutMat(mat, c, cap) {
  const key = mat.uuid + '|' + c.id + '|' + (cap ? 1 : 0);
  if (cutCache.has(key)) return cutCache.get(key);
  const m = mat.clone(); m.userData = { ...mat.userData }; if (mat.name === 'Wall_Section_Cap') m.color = LIGHT.uCapColor.value;
  m.clippingPlanes = [c.plane]; m.clipShadows = true;
  const solid = cap && mat.isMeshStandardMaterial && !mat.transparent && !NO_CAP.test(mat.name);
  if (solid) m.side = THREE.DoubleSide;
  composePatch(m, { ...getPatch(mat), cap: solid ? { y: c.uY, join: c.uJoin } : null });
  cutCache.set(key, m); return m;
}

// ---- batching: (a) untextured flat colours share one 'palette' material, colour / roughness / metalness are vertex attributes;
//               (b) materials that use the same texture set and only differ in tint share one material with a vertex colour.
const KEEP = /^(Emissive_|LED_|Viessmann_LCD|Boiler_Fire|TV_Screen|Monitor|Oven_Clock|Keypad_LCD|PIR_Lens|Doorbell|Fireplace_|Mirror_|Glass_|Lawn_)/;
const palCache = new Map(), white = new THREE.Color(1, 1, 1);
function batchOf(mat) {
  if (!mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial || getPatch(mat).leaf || mat.transparent || mat.alphaTest || mat.vertexColors || mat.envMap || KEEP.test(mat.name)) return null;
  if (mat.emissive && mat.emissiveIntensity > 0 && mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.001) return null;
  const noCap = NO_CAP.test(mat.name), tail = `|${noCap ? 1 : 0}`;
  if (mat.userData.batch) {
    const key = mat.userData.batch + tail;
    if (!palCache.has(key)) { const m = mat.clone(); m.userData = { ...mat.userData }; m.name = (noCap ? 'nocap_' : mat.userData.outer ? 'outer_' : '') + mat.userData.batch.split('|')[0]; m.color.copy(white); m.vertexColors = true; composePatch(m, getPatch(mat)); palCache.set(key, m); }
    return { mat: palCache.get(key), color: mat.color, rm: null };
  }
  if (mat.map || mat.normalMap || mat.roughnessMap || mat.metalnessMap || mat.aoMap || mat.emissiveMap) return null;
  const key = `pal|${mat.side}|${mat.metalness > 0.5 ? 1.25 : 1}${tail}`;
  if (!palCache.has(key)) {
    const m = new THREE.MeshStandardMaterial({ name: `${noCap ? 'nocap_' : ''}Palette${mat.metalness > 0.5 ? '_Metal' : ''}`, color: 0xffffff, vertexColors: true, roughness: 1, metalness: 1, side: mat.side, envMapIntensity: mat.metalness > 0.5 ? 1.25 : 1 });
    composePatch(m, { pal: true }); palCache.set(key, m);
  }
  return { mat: palCache.get(key), color: mat.color, rm: [mat.roughness, mat.metalness] };
}
function paint(g, b) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = b.color.r; c[i * 3 + 1] = b.color.g; c[i * 3 + 2] = b.color.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  if (b.rm) { const a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a[i * 2] = b.rm[0]; a[i * 2 + 1] = b.rm[1]; } g.setAttribute('aRM', new THREE.BufferAttribute(a, 2)); }
}

// Merge meshes into world-baked geometry, offset by pivotY. Groups by (material, lightmap atlas) so every baked mesh keeps its
// uv1 and gets its exact lm_{atlas}.jpg / lmd_{atlas}.jpg (atlas looked up in lightmap_manifest.json by mesh name BEFORE merging).
function mergeInto(parent, meshes, pivotY, label, opts = {}) {
  const byMat = new Map();
  const mv4 = opts.mv4;
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    const atlas = mv4 && !opts.noAtlas && !SOFT.test(m.name) ? mv4.atlasOf(m) : '';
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
    const b = batchOf(m.material), mm = b ? b.mat : m.material; if (b) paint(g, b);
    const src = opts.focus && opts.focus.add(m), nv = g.attributes.position.count; if (src) g.setAttribute('aKey', new THREE.BufferAttribute(new Float32Array(nv).fill(src.id + (src.solid ? 0.5 : src.finish ? 0.25 : 0)), 1));
    const key = mm.uuid + '|' + atlas;
    if (!byMat.has(key)) byMat.set(key, { mat: mm, atlas, geos: [], srcs: [] });
    byMat.get(key).geos.push(g); byMat.get(key).srcs.push([src, g.index.count]);
  }
  const out = [];
  for (const { mat, atlas, geos, srcs } of byMat.values()) {
    const geo = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    let useMat = mv4 ? mv4.variant(mat, atlas) : mat;
    // indoor meshes without a lightmap: constant room irradiance instead of the realtime sun (which would ignore roof and walls)
    if (opts.probe && !atlas && useMat.isMeshStandardMaterial && !useMat.transparent) { useMat = probeClone(useMat); }
    if (opts.focus) useMat = keyed(useMat);
    const plain = useMat; if (opts.cut) useMat = cutMat(useMat, opts.cut, opts.cap !== false);
    const mesh = new THREE.Mesh(geo, useMat); if (opts.cut && opts.cap !== false && plain !== useMat) (opts.cut.swap ||= []).push([mesh, plain, useMat]);
    mesh.name = `${label}:${mat.name}${atlas ? '@' + atlas : ''}`;
    const glass = mat.transparent || mat.transmission > 0 || /glass/i.test(mat.name);
    mesh.receiveShadow = !glass;
    mesh.castShadow = false;
    if (glass) { mat.depthWrite = false; mesh.renderOrder = 5; }
    if (opts.castOpaque && !glass) mesh.userData.structural = true;
    mesh.userData.cut = opts.cut || null; mesh.userData.castRank = opts.rank || 0;
    parent.add(mesh); if (opts.focus) opts.focus.merged(mesh, srcs);
    out.push(mesh);
  }
  return out;
}

const probeCache = new Map();
function probeClone(mat) {
  if (!probeCache.has(mat)) { const m = mat.clone(); m.userData = { ...mat.userData }; probeCache.set(mat, composePatch(m, { ...getPatch(mat), probe: true })); }
  return probeCache.get(mat);
}

// same material + per-source visibility (never patched in place: instanced plants use the original without the aKey attribute)
const keyCache = new Map();
function keyed(mat) { if (!keyCache.has(mat)) { const m = mat.clone(); m.userData = { ...mat.userData }; if (mat.name === 'Wall_Section_Cap') m.color = LIGHT.uCapColor.value; keyCache.set(mat, composePatch(m, { ...getPatch(mat), key: true })); } return keyCache.get(mat); }

function pivotGroup(parent, y, name) {
  const g = new THREE.Group();
  g.name = name;
  g.position.y = y;
  parent.add(g);
  return g;
}

// repeated glTF meshes (scanned plants, rocks, patio chairs) -> one InstancedMesh per prototype; returns the meshes that stay single
function instanceRepeats(parent, meshes, min = 2) {
  const by = new Map(); for (const m of meshes) { const k = m.geometry.uuid + m.material.uuid; if (!by.has(k)) by.set(k, []); by.get(k).push(m); }
  const rest = [], inst = [];
  for (const list of by.values()) {
    if (list.length < min) { rest.push(...list); continue; }
    const im = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.length); im.name = 'Inst_' + list[0].name.replace(/^Terrain_/, '').replace(/\d+/, '');
    list.forEach((m, i) => { m.updateWorldMatrix(true, false); im.setMatrixAt(i, m.matrixWorld); }); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); im.receiveShadow = true; im.frustumCulled = false; parent.add(im); inst.push(im);
    const g = im.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const c = new THREE.Vector3(), sc = new THREE.Vector3();
    im.userData.all = list.map((m) => { const k = c.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld).clone(); return { m: m.matrixWorld.clone(), s: new THREE.Sphere(k, g.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis()) }; }); im.userData.fine = /R6_(Edge|Lawn|Meadow|Bed|FallenLeaves)|Herb|Fern|Hydrangea|Weed/.test(list[0].name);
  }
  return { rest, inst };
}

export const FLOOR_ALIAS = { ALL: 'ext', all: 'ext', ext: 'ext', exterior: 'ext', both: 'both', BOTH: 'both', Both: 'both', '2NP': '2NP', '2np': '2NP', '1NP': '1NP', '1np': '1NP', garage: 'garage', '0NP': 'garage', '0np': 'garage', '1PP': 'garage', '1pp': 'garage', suteren: 'garage', areal: 'ext', sklep: 'sklep', cellar: 'sklep' };

export function createCutaway(ctx, gltfScene) {
  const { scene } = ctx;
  const mv4 = ctx.materialsV4 || null;
  gltfScene.updateMatrixWorld(true);

  const all = [];
  gltfScene.traverse((o) => { if (o.isMesh) all.push(o); });
  // world bounds of named parts (3D picking, device pins) are taken before everything is merged
  const nodeBox = (re) => { const b = new THREE.Box3(); for (const m of all) if (re.test(m.name)) { m.updateWorldMatrix(true, false); b.expandByObject(m); } return b.isEmpty() ? null : b; };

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
  Object.assign(groups, { f1small: pivotGroup(groups.f1, 0, 'F1Small'), stairArt: pivotGroup(groups.spine, 0, 'SpineArt') });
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
  const cPart1 = addCut(part1, 'part', 'f1'), cPart2 = addCut(part2, 'part', 'f2'), cPartG = addCut(partG, 'part', 'garage'), spineG = pivotGroup(groups.garage, 0, 'SpineG'), cSpineG = addCut(spineG, 'spineG', 'garage');      // wall under the gallery: the back wall of the opened basement
  const step1 = pivotGroup(groups.f1, 0, 'Step1'), cStep1 = addCut(step1, 'step', 'f1');   // wall under the 2NP West edge: carries the slab in 'both'
  const cSpine = addCut(groups.spine, 'part', 'spine');                            // stair walls span both floors
  const tall1 = pivotGroup(groups.f1, 0, 'Tall1'), tall2 = pivotGroup(groups.f2, 0, 'Tall2'), tallG = pivotGroup(groups.garage, 0, 'TallG');
  const cTall1 = addCut(tall1, 'tall', 'f1'), cTall2 = addCut(tall2, 'tall', 'f2'), cTallG = addCut(tallG, 'tall', 'garage');

  const B = { step: [], f1: { fixed: [], tall: [], part: [], sides: {} }, f2: { fixed: [], part: [], sides: {} }, garage: { fixed: [], part: [], spine: [], sides: {} }, roof: [], balcony: [], ground: [], spine: [], kut: { fixed: [], sides: {} }, sk: { fixed: [], part: [], tall: [], sides: {} }, skRoof: [], skStair: [], garRoof: [], garFurn: [], kutFurn: [], skFurn: [], door: [], patioDoors: [], stairGlass: [], upper1: [], upper2: [], f1small: [], mirrors: [] };
  const artSets = {};       // picture + frame: shown only while its host wall stands above it
  const art = (key, host, m) => { (artSets[key] ||= { host, list: [] }).list.push(m); };
  const vacuumMeshes = [];
  for (const f of [B.f1, B.f2, B.garage, B.kut, B.sk]) for (const s of Object.keys(SIDE_N)) f.sides[s] = [];
  const sideOf = (n) => (/North/.test(n) ? 'front' : /South/.test(n) ? 'back' : /East/.test(n) ? 'east' : 'west');

  // Name-prefix classification. Exact rules first, generic prefixes after them.
  const classify = (m) => {
    const e = m.userData, cap = e.r6_role === 'wall_cap', n = cap ? String(e.r6_cap_of || m.name.replace(/^Cap_/, '')) : m.name;      // the white top face goes with its wall
    if (/^Roof_VaultReturn_Wall|^Roof_(West|East)Wall_Raise/.test(n)) return B.roof.push(m);
    if (/^Basement_(World_Map|LaundryFurniture_Bag_Blue)/.test(n)) return B.garage.fixed.push(m);         // on the wall under the gallery, which every section shows whole
    if (/^Mezz_Red_Accent_Wall_E/.test(n)) return B.f2.part.push(m);
    // Round 5: photo-verified fixtures, devices, pictures, plants
    if (/^Mirror_/.test(n)) return B.mirrors.push(m);
    if (/^Roborock_Qrevo2_Robot/.test(n)) return vacuumMeshes.push(m);            // the only moving part; the dock stays put
    if (/^Art_/.test(n)) { const k = n.split('_').slice(0, 3).join('_'); return art(k, /Rainbow|Diamond|Vertical/.test(n) ? 'spine' : /Master/.test(n) ? 'east2' : /Horizontal/.test(n) ? 'back1' : 'part1', m); }
    if (/^Light_(Entry_Ceiling|Kitchen_Ceiling|WC_Ceiling|Living_Cove|Dining_Wall_Spots)/.test(n)) return B.upper1.push(m);
    if (/^Light_(Dining_Linear|Living_Ceiling|Stair_Sconces)/.test(n)) return B.f1.tall.push(m);      // pendants stay in the open maquette, their cords end at the section plane
    if (/^Light_Stair_Picture/.test(n)) return B.upper2.push(m);
    if (/^Light_Stair_(Steps|Down_Steps)/.test(n)) return B.spine.push(m);
    if (/^Light_Mezz_Wall_Cubes/.test(n)) return B.f2.sides.back.push(m);
    if (/^Light_Mezz_Niche/.test(n)) return B.f2.part.push(m);
    if (/^Light_(Kitchen_(Hood|UnderCab))/.test(n)) return B.f1.sides.west.push(m);
    if (/^Light_Dining_Fern/.test(n)) return B.f1.part.push(m);
    if (/^Light_1PP_(Wardrobe|Closet)/.test(n)) return B.garage.part.push(m);
    if (/^Light_(Mezz_Ceiling|2NP_Hall|Master_Ceiling|Bath_Ceiling|Kids[12]_Ceiling)/.test(n)) return B.upper2.push(m);
    if (/^Light_Bath_Mirror/.test(n)) return B.f2.sides.east.push(m);
    if (/^Light_Master_Bedside/.test(n)) return B.f2.fixed.push(m);
    if (/^Light_Kutloch/.test(n)) return B.kutFurn.push(m);
    if (/^Light_1PP_/.test(n)) return B.garRoof.push(m);
    if (/^Light_Cellar_Lower/.test(n)) return B.skFurn.push(m);
    if (/^Light_Cellar_(Upper|Table)/.test(n)) return B.skFurn.push(m);
    if (/^Light_Ext_/.test(n)) return B.ground.push(m);
    if (/^Light_/.test(n)) return B.f1.fixed.push(m);
    if (/^Sec_PIR/.test(n)) return B.upper1.push(m);
    if (/^Sec_/.test(n)) return B.f1.part.push(m);
    if (/^(PingPong_Pipes|Boiler_Pipes|Garage_Opener)/.test(n)) return B.garRoof.push(m);               // hung under the slab
    if (/^Garage_ToolWall/.test(n)) return B.garage.sides.east.push(m);
    if (/^(PingPong_|Laundry_|Boiler_|Garage_(ToolWall|Breaker|Firewood|SteelShelf|ShelfThings))/.test(n)) return B.garFurn.push(m);
    if (/^Sprinkler_/.test(n)) return B.ground.push(m);
    if (/^Plant_(Gallery|Landing|Master)/.test(n)) return B.f2.fixed.push(m);
    if (/^Garage_Sectional_Door/.test(n)) return B.door.push(m);
    if (/^(LR_CoffeeTable_Things|LR_FigurineShelf_(Wood|Wire|Fig)|Kitchen_Counter_Life|Kitchen_(Induction|Sink|Oven|Microwave|East_Handles)|Dining_Placemat|GuestWC_(Bowl|Seat|Lid|Fittings|Plant)|LR_Firewood|LR_Sofa_(Feet|Hinge)|Floor_1NP_(Skirting|Trim)|Roborock_|LR_SnakePlant_._Soil|Plant_Sofa)/.test(n)) return B.f1small.push(m);   // invisible from the garden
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
    if (/^Basement_/.test(n)) return B.garFurn.push(m);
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
    if (/^(Terrain_|Driveway_|Entry_|Walkway_|Patio_|SklepYard_|Kulna_|West_Outdoor_)/.test(n)) return B.ground.push(m);   // garden, paths, lower patio + upper terrace, kulna, outdoor fireplace: hidden in Studio Diorama
    if (/^Balc_Door_/.test(n)) return B.f2.sides.front.push(m);
    if (/^Balc_/.test(n)) return B.balcony.push(m);
    if (/^Garage_Door_/.test(n)) return B.door.push(m);
    if (/^Garage_/.test(n)) {
      if (/^Garage_Wall_West_Spine/.test(n)) return B.garage.spine.push(m);
      if (/^Garage_Part_/.test(n)) return B.garage.part.push(m);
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

  const focus = createFocus({ source: all }), F = { focus };
  const struct = []; // opaque shell meshes: shadow casters + pin occluders
  const add = (arr) => arr.forEach((m) => { if (m.userData.structural) struct.push(m); });
  const mk = (parent, list, label, o = {}) => add(mergeInto(parent, list, 0, label, { castOpaque: true, mv4, focus, ...o }));
  // 'fixed' groups: everything that can reach a cut plane is split off and clipped at the rear height; low furniture stays unclipped (cheaper)
  const box3 = new THREE.Box3();
  const split = (list, h) => { const lo = [], hi = []; for (const m of list) { m.updateWorldMatrix(true, false); (box3.setFromObject(m).max.y > h - 0.01 ? hi : lo).push(m); } return [lo, hi]; };
  const [f1lo, f1hi] = split(B.f1.fixed, CUT.f1.rear), [f2lo, f2hi] = split(B.f2.fixed, CUT.f2.rear), [gLo, gHi] = split(B.garage.fixed, CUT.garage.rear);
  mk(groups.f1, f1lo, 'F1fixed', { probe: true, rank: 2 });
  mk(tall1, [...f1hi, ...B.f1.tall], 'F1tall', { probe: true, cut: cTall1, rank: 1 });
  mk(groups.f1small, B.f1small, 'F1small', { probe: true, rank: 3 });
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
  mk(spineG, B.garage.spine, 'GarSpine', { probe: true, cut: cSpineG });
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
  mergeInto(groups.stairGlass, B.stairGlass, 0, 'StairGlass', { mv4, focus, probe: true });
  mergeInto(groups.upper1, B.upper1, 0, 'Upper1', { mv4, focus, probe: true });
  mergeInto(groups.upper2, B.upper2, 0, 'Upper2', { mv4, focus, probe: true });
  mk(groups.balcony, B.balcony, 'Balcony', { rank: 4 });
  // garden: plants / rocks / patio chairs share their glTF meshes -> InstancedMesh; the rest merges by material
  const lawnMesh = B.ground.find((m) => m.name === 'Terrain_Lidar_Mesh');
  const isPlant = (m) => /^(CC0_|TRIPO_)/.test(m.material.name);
  const { rest: ground, inst: plants } = instanceRepeats(groups.exterior, B.ground.filter((m) => m !== lawnMesh && isPlant(m)));
  const footprint = B.ground.filter((m) => /^(Driveway_|Entry_|Walkway_|Patio_|SklepYard_|West_|Front_Stone|Terrain_(Bed_|Mulch_Ring|Gravel_[WC]|Cobbles|Woodpile|LogRows|GardenProps|Meter_Pillar|East_Timber|Bench|PlantRing))/.test(m.name));
  const paved = B.ground.filter((m) => /^(Driveway_(Pavers|Road$|Entry_Path|Front_Strip|West_Path)|Walkway_|Patio_West_Tiles|SklepYard_(Patio|Terrace|Landing)|Terrain_Bed_|Terrain_Mulch_Ring|Terrain_Gravel_[WC])/.test(m.name));
  mk(groups.exterior, [...B.ground.filter((m) => m !== lawnMesh && !isPlant(m)), ...ground], 'Ground', { rank: 4 });
  const [lawn] = mergeInto(groups.exterior, [lawnMesh], 0, 'Lawn', { mv4 });
  for (const m of B.patioDoors) if (/Glass/.test(m.material.name)) { const g = m.material.clone(); g.name = m.material.name; composePatch(g, getPatch(m.material)); m.material = g; }       // own material: these panes stay clear at night, small windows glow
  mk(groups.patioDoors, B.patioDoors, 'PatioDoors', { probe: true, cut: sides1.west.userData.cut });
  focus.stack();
  const heightOf = (c) => { box3.makeEmpty(); c.group.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingBox(); box3.union(o.geometry.boundingBox); } }); return box3.isEmpty() ? 0 : box3.max.y; };
  for (const c of cuts) c.top = heightOf(c) + 0.02;                             // an uncut group animates from its own top edge

  // pictures
  const hosts = { spine: [groups.stairArt, cSpine], east2: [sides2.east, sides2.east.userData.cut], back1: [sides1.back, sides1.back.userData.cut], part1: [part1, cPart1] };
  const pictures = Object.entries(artSets).map(([k, a]) => { const [parent, cut] = hosts[a.host], g = pivotGroup(parent, 0, k); mergeInto(g, a.list, 0, k, { mv4, focus, probe: true }); return { g, cut, top: new THREE.Box3().setFromObject(g).max.y }; });
  const mirrorHost = { Mirror_Vestibule: [part1, cPart1], Mirror_TV_Console: [groups.f1, null], Mirror_Bathroom: [sides2.east, sides2.east.userData.cut] };
  const mirrorQuads = B.mirrors.map((m) => { const [parent, cut] = mirrorHost[m.name] || [groups.f1, null]; const [mesh] = mergeInto(parent, [m], 0, m.name, { mv4, focus, probe: true, cut, cap: false }); return { name: m.name, mesh, parent, cut }; });

  // roof, gables, ceilings; the high wall parts under the roof belong here too: a floor section never shows them, a room focus does
  mk(groups.roof, B.roof.filter((m) => !/WestWall_Raise_In/.test(m.name)), 'Roof'); mk(groups.roof, B.roof.filter((m) => /WestWall_Raise_In/.test(m.name)), 'RoofIn', { probe: true, noAtlas: true });       // indoor strip under the vault: baked with the garden, so it takes the light of the room

  // sectional garage door: four panels run up the side tracks, round the curve and back along the ceiling (3.0 .. 5.65 m wide opening)
  const TRACK = { zDoor: 7.157, bend: 0.80, r: 0.21 };                              // curve starts at Y 0.80, horizontal run at Y 1.01 under the slab
  const doorRoot = pivotGroup(groups.garage, 0, 'GarageDoor'), sections = [0, 1, 2, 3].map((i) => ({ g: pivotGroup(doorRoot, 0, `GarageDoor_S${i}`), y: -1.112 + 0.516 * i + 0.258, list: [] }));
  for (const m of B.door) {
    const c = new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()).y;
    sections.reduce((p, q) => (Math.abs(q.y - c) < Math.abs(p.y - c) - 1e-4 ? q : p)).list.push(m);
  }
  const doorMeshes = [];
  for (const q of sections) {
    const out = mergeInto(q.g, q.list, 0, q.g.name, { mv4, focus, probe: true, cut: sidesG.front.userData.cut });
    for (const m of out) { m.geometry.translate(0, -q.y, -TRACK.zDoor); m.receiveShadow = true; doorMeshes.push(m); }
  }
  const poseDoor = (open) => {
    const lift = 2.10 * open, arc = TRACK.r * Math.PI / 2;
    for (const q of sections) {
      const s0 = q.y + lift - TRACK.bend;
      if (s0 <= 0) { q.g.position.set(0, q.y + lift, TRACK.zDoor); q.g.rotation.x = 0; }
      else if (s0 < arc) { const t = s0 / TRACK.r; q.g.position.set(0, TRACK.bend + TRACK.r * Math.sin(t), TRACK.zDoor - TRACK.r * (1 - Math.cos(t))); q.g.rotation.x = -t; }
      else { q.g.position.set(0, TRACK.bend + TRACK.r, TRACK.zDoor - TRACK.r - (s0 - arc)); q.g.rotation.x = -Math.PI / 2; }
    }
  };
  poseDoor(0);
  const door = { root: doorRoot, open: 0, target: 0, moving: false, meshes: doorMeshes, stop() { this.target = this.open; } };

  // -------- bright window cards: a soft daylight / twilight gradient 0.4 m behind the panes (only while the garden is hidden)
  // [side, floor, opening u0, u1, y0, y1] — u runs along the wall (Z for West / East, X for North / South)
  const cardMat = new THREE.ShaderMaterial({
    uniforms: { uDusk: LIGHT.uNight, d0: { value: new THREE.Color(0xe9d5b4).multiplyScalar(1.2) }, d1: { value: new THREE.Color(0xfff3df).multiplyScalar(1.2) }, n0: { value: new THREE.Color(0x3c4a6e).multiplyScalar(0.55) }, n1: { value: new THREE.Color(0x1f2c52).multiplyScalar(0.55) } },
    side: THREE.DoubleSide, fog: false,
    vertexShader: 'varying float vH; void main(){ vH = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 d0, d1, n0, n1; uniform float uDusk; varying float vH; void main(){ float h = smoothstep(0.0, 1.0, vH); gl_FragColor = vec4(mix(mix(d0, d1, h), mix(n0, n1, h), uDusk), 1.0); }',
  });
  const CARD_ROOM = ['dining', 'kitchen', 'wc', 'hall', 'living', 'green', 'study', 'mezzanine', 'master', 'bath', 'kotelna', 'garage', 'satna', 'pradelna', 'pradelna', 'pradelna'];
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
    if (alongZ) m.rotation.y = Math.PI / 2; const room = CARD_ROOM[cards.length];
    // interior view: oversized (seen at any angle). Diorama: only what the camera can see through the opening — shifted sideways by the view
    // parallax and kept low enough that it never shows above the cut wall
    const place = (full, tall) => {
      let a = u0 - 0.6, b = u1 + 0.6;
      if (!full) { const n = alongZ ? camDir.x : camDir.y, t = alongZ ? camDir.y : camDir.x, sh = THREE.MathUtils.clamp((-t / Math.max(Math.abs(n), 0.3)) * 0.42, -0.8, 0.8); a = u0 + Math.min(sh, 0); b = u1 + Math.max(sh, 0); }
      const lo = full ? y0 - 1.0 : Math.max(y0 - 0.5, BASE_Y[fl] - (fl === 'f2' ? 0.1 : 0.5)), hi = full ? y1 + 0.8 : tall ? y1 : Math.min(y1, CUT[fl].rear - 0.42), u = (a + b) / 2;
      m.scale.set(b - a, hi - lo, 1); m.position.set(alongZ ? plane : u, (lo + hi) / 2, alongZ ? u : plane);
    };
    cardRoot.add(m); cards.push({ m, place, cut: { f1: sides1, f2: sides2, garage: sidesG }[fl][side].userData.cut, floor: fl, room, plan: { west: 'W', east: 'E', front: 'N', back: 'S' }[side] });
  }

  // -------- floor state machine --------
  // showOn per floor key. Roof / balcony only in 'ext'. '1NP' = main floor + the half-level garage beside it (2NP removed).
  const toggles = [
    { obj: groups.f1, showOn: ['ext', 'both', '1NP', '2NP'] },             // 2NP: only the stairs (r6_also), see wanted()
    { obj: groups.f2, showOn: ['ext', 'both', '2NP'] },
    { obj: groups.garage, showOn: ['ext', 'both', '1NP', 'garage', '2NP'] },
    { obj: groups.spine, showOn: ['ext', 'both', '1NP', 'garage', '2NP'] },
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
  let floor = 'ext', room = null, focusSet = [], roomGates = [];
  let cutawayEnabled = true;                       // false = interior full view: every floor + roof, nothing cut
  const state = { floor, animating: false, wallsMoving: false, interiorFullView: false, inside: false };
  let lastKey = '';
  const listeners = [];

  // active cut table of a storey ('f1' | 'f2' | 'garage')
  const cutOf = (fl) => (floor === 'both' && CUT_BOTH[fl]) || CUT[fl];
  const cutTarget = (c) => {
    if (!cutawayEnabled || floor === 'ext' || room) return c.top;                        // a focused room keeps its walls at full height
    if ((c.floor === 'sk') !== (floor === 'sklep')) return c.top;                          // 'sklep' opens the garden cellar only, every other mode leaves it closed
    if (floor === 'both' && c.floor === 'garage') return c.top;                          // the garage storey is the closed base of the maquette
    const H = c.floor === 'spine' ? (floor === 'both' ? cutOf('f2') : CUT[floor === 'garage' ? 'garage' : 'f1']) : cutOf(c.floor);
    if (c.kind === 'step') return floor === 'both' ? BASE_Y.f2 + 0.004 : H.part;          // ends exactly where the 2NP wall above it starts
    if (c.kind === 'spineG') return floor === 'garage' && camDir.x > 0 ? H.rear : H.part;
    if (c.kind === 'part') return H.part;
    if (c.kind === 'tall') return H.rear;
    if (floor === '2NP' && c.floor === 'f2' && c.side === 'west') return H.rear;         // wall between kids' room 2 and the kutloch: always standing, its opening is the way in
    if (floor === 'both' && c.floor === 'f2' && c.side === 'west') return H.part;        // seen together, the 2NP West wall is an inner wall above the great room
    const n = SIDE_N[c.side];
    return n[0] * camDir.x + n[1] * camDir.y > 0.32 ? H.front : H.rear;
  };
  const isCut = (c) => c.tgt < cutOf(c.floor).rear - 0.01;

  function applyVisibility() {
    const full = !cutawayEnabled, studio = !isOutdoor(floor) && !full, only2 = studio && floor === '2NP', key = floor === 'sklep' ? 'ext' : floor;
    for (const t of toggles) t.obj.visible = full || t.showOn.includes(key);
    if (floor === 'sklep' && !full) groups.skRoof.visible = groups.skStair.visible = false;
    if (studio) groups.sk.visible = groups.skRoof.visible = groups.skStair.visible = false;   // the cellar stands in the garden, never on the studio table
    groups.garFurn.visible = full || state.inside || floor === '1NP' || floor === 'garage' || (isOutdoor(floor) && (door.open > 0 || door.target > 0));
    groups.kutFurn.visible = full || state.inside || floor === '2NP';
    groups.skFurn.visible = full || state.inside || floor === 'sklep';
    if (only2) { for (const g of [groups.patioDoors, groups.garRoof, groups.upper1]) g.visible = false; groups.stairGlass.visible = true; groups.garFurn.visible = groups.f1small.visible = false; } else groups.f1small.visible = true;
    const only0 = studio && floor === 'garage'; if (only0) { groups.f1.visible = true; groups.f1small.visible = false; }       // basement: of the ground floor only the wall under the gallery, its back wall
    if (room) { for (const t of toggles) t.obj.visible = true; for (const k of ['garFurn', 'kutFurn', 'f1small', 'stairArt']) groups[k].visible = true; for (const k of ['sk', 'skRoof', 'skStair', 'skFurn', 'balcony', 'exterior']) groups[k].visible = false; }
    groups.exterior.visible = !studio && !room;             // Studio Diorama: no terrain, drive or patio — the house sits alone on the table
    lid.visible = !full && !room && (floor === '2NP' || floor === 'both');
    state.studio = studio; state.room = room;
    for (const q of roomGates) q.g.visible = !room ? (!only2 || /mezzanine|master|bath|green|study|kutloch/.test(q.room)) && (!only0 || !/living|dining|kitchen|hall|wc|stairs/.test(q.room)) : (focusSet.includes(q.room) && (!q.side || facing(q.side, [camDir.x, camDir.y]) <= 0.24));
  }
  // which source meshes the current view wants (the groups decide about whole storeys, this decides inside them)
  const inF1 = (s) => { if (s.f1 === undefined) { s.f1 = false; for (let p = s.mesh; p; p = p.parent) if (p === groups.f1) s.f1 = true; } return s.f1; };
  const wanted = (s, was) => (room ? focus.inFocus(s, focusSet, [camDir.x, camDir.y], was) : floor === 'garage' && cutawayEnabled && !state.inside && inF1(s) ? /Mezz_Parapet/.test(s.name) : !isOutdoor(floor) && cutawayEnabled && !state.inside && /^Garage_Wall_East_Fittings/.test(s.name) ? false : floor === '2NP' && cutawayEnabled && !state.inside && s.floor !== '2NP' ? s.also === '2NP' || /^(Stair_Glass|Art_|Stair_Wall)/.test(s.name) : !(s.role === 'wall_cap' && (floor === 'ext' || !cutawayEnabled || state.inside)));      // under the closed roof a white wall top would only shine through a joint
  /** every material a mesh can carry: sliced walls swap between a plain and a clipped version */
  function eachMaterial(fn) { scene.traverse((o) => { if (o.isMesh && o.material && !Array.isArray(o.material)) fn(o, o.material); }); for (const c of cuts) for (const [m, a, b] of c.swap || []) { fn(m, a); fn(m, b); } }
  const shownNow = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  function refresh(immediate) {
    const before = new Set(); for (const q of focus.meshes) if (shownNow(q.mesh)) before.add(q.mesh);
    applyVisibility(); focus.set(wanted, { instant: immediate, fresh: (s) => s.mesh && !before.has(s.mesh) });
    lastKey = ''; state.immediate = immediate;
    state.floor = floor; state.interiorFullView = !cutawayEnabled;
  }
  function setFloor(f, immediate = false, r = null) {
    // floors NEVER move: they stay at their real architectural Y; hidden floors are simply switched off. r = room to focus (its walls at full height, everything else gone)
    floor = FLOOR_ALIAS[f] || 'ext'; room = r && !isOutdoor(floor) && cutawayEnabled ? r : null; focusSet = room ? focus.roomsOf(room) : [];
    if (room) { const b = focus.interior(focusSet); LIGHT.uEnd.value.set(b.min.x + 0.12, b.max.x - 0.12, b.min.z + 0.12, b.max.z - 0.12); LIGHT.uEndY.value = b.min.y + 2.2; } else { LIGHT.uEnd.value.set(-1e3, 1e3, -1e3, 1e3); LIGHT.uEndY.value = 1e3; LIGHT.uEndTop.value.set(-1e3, 1e3, -1e3, 1e3); }
    refresh(immediate);
    listeners.forEach((fn) => fn('start', floor));
    listeners.forEach((fn) => fn('end', floor));
  }
  function setCutawayEnabled(on, immediate = true) {
    cutawayEnabled = !!on; if (!on) room = null;
    refresh(immediate);
    listeners.forEach((fn) => fn('end', floor));
  }
  /** children of this group belong to one room (and one wall side): flames, blinds, TV picture. They follow the room focus. */
  function roomGroup(parent, r, side = null) { const g = pivotGroup(parent, 0, `Room_${r}`); roomGates.push({ g, room: r, side }); return g; }
  setFloor('ext', true);

  // robot vacuum: its own node (origin = centre of the robot, forward = +X), driven by vacuum.js
  const vacuum = (() => {
    if (!vacuumMeshes.length) return null;
    const src = vacuumMeshes[0]; src.updateWorldMatrix(true, false); const p = new THREE.Vector3().setFromMatrixPosition(src.matrixWorld);
    const grp = new THREE.Group(); grp.name = 'RobotVacuum'; grp.position.copy(p); roomGroup(groups.f1, 'living').add(grp);
    for (const m of mergeInto(grp, vacuumMeshes, 0, 'Robot', { mv4, probe: true })) m.geometry.translate(-p.x, -p.y, -p.z);
    return { group: grp, x: p.x, y: p.y, z: p.z };
  })();

  /** ahead = [x, z] direction of the camera at the end of a running flight: walls open for the view that is coming */
  function update(dt, camera, target, ahead = null) {
    if (ahead) camDir.set(ahead[0], ahead[1]); else camDir.set(camera.position.x - target.x, camera.position.z - target.z);
    if (camDir.lengthSq() > 1e-6) camDir.normalize();
    const key = floor + (room || '') + cutawayEnabled + camDir.x.toFixed(2) + camDir.y.toFixed(2);
    if (key !== lastKey) {
      lastKey = key;
      for (const c of cuts) { c.tgt = cutTarget(c); if (state.immediate) setCut(c, c.tgt); else if (c.cur > c.top) setCut(c, c.top); }
      state.immediate = false;
      for (const c of cuts) {   // facades cut on this storey -> join planes for everything that stays standing
        const J = JOIN[c.floor === 'spine' ? 'garage' : c.floor], self = c.kind === 'side' && isCut(c);
        const on = (side) => !self && cutawayEnabled && !isOutdoor(floor) && sides.some((q) => q.floor === (c.floor === 'spine' ? 'garage' : c.floor) && q.side === side && isCut(q));
        c.uJoin.value.set(on('east') ? J.east + 0.002 : 1e3, on('back') ? J.back - 0.002 : -1e3, on('west') ? J.west - 0.002 : -1e3, on('front') ? J.front + 0.002 : 1e3);
      }
      for (const c of cards) c.place(!cutawayEnabled, !!room);
      if (room) { const b = focus.interior(focusSet), v = [camDir.x, camDir.y], g = (s) => (facing(s, v) > 0.14 ? 0.02 : -0.35); LIGHT.uEndTop.value.set(b.min.x + g('W'), b.max.x - g('E'), b.min.z + g('S'), b.max.z - g('N')); }
      if (room) { if (focus.set(wanted, { instant: state.instantFocus })) listeners.forEach((fn) => fn('walls', room)); applyVisibility(); } state.instantFocus = false;
      const storey = { f1: floor === '1NP' || floor === 'both', f2: floor === '2NP' || floor === 'both', garage: floor === '1NP' || floor === 'garage' };
      for (const c of cards) c.m.visible = cutawayEnabled && !isOutdoor(floor) && (room ? focusSet.includes(c.room) && facing(c.plan, [camDir.x, camDir.y]) <= 0.24 : storey[c.floor] && c.cut.tgt >= cutOf(c.floor).rear - 0.001);
    }
    const k = 1 - Math.exp(-dt * 7), was = state.wallsMoving;
    let moving = false;
    for (const c of cuts) if (c.cur !== c.tgt) { const y = c.cur + (c.tgt - c.cur) * k; if (Math.abs(y - c.tgt) < 0.004) setCut(c, c.tgt); else { setCut(c, y); moving = true; } }
    state.wallsMoving = moving;
    if (lid.visible) lid.position.y = cPart2.cur + 0.002;
    for (const a of pictures) a.g.visible = room || a.cut.cur >= a.top;
    focus.update(dt);
    if (was && !moving) listeners.forEach((fn) => fn('settled', null));

    if (door.open !== door.target) {
      const dir = Math.sign(door.target - door.open);
      door.open = THREE.MathUtils.clamp(door.open + dir * Math.min(dt / 6, Math.abs(door.target - door.open)), 0, 1);
      if (Math.abs(door.open - door.target) < 1e-4) { door.open = door.target; applyVisibility(); listeners.forEach((fn) => fn('door', door.open)); }
      poseDoor(door.open);
      door.moving = door.open !== door.target;
    }
  }

  // clip any later-added mesh (pendant cords …) with the rear plane of a floor; no caps on thin props
  function clip(root, floorKey) { const c = { f1: cTall1, f2: cTall2, garage: cTallG }[floorKey]; root.traverse((o) => { if (o.isMesh) { o.material = cutMat(o.material, c, false); o.userData.cut = c; } }); }
  // first opaque hit that is not cut away (raycasts know nothing about clip planes)
  const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const occluders = struct.filter((m) => (m.userData.castRank || 0) < 2);          // walls, partitions, roof: furniture never blocks a tap
  function firstHit(ray) {
    for (const h of ray.intersectObjects(occluders.filter(shown), false)) { const c = h.object.userData.cut; if (!c || h.point.y <= c.cur + 1e-3) return h; }
    return null;
  }

  // plants outside the picture, or only a few pixels large, are left out of the draw call (each instance is tested on its own)
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(); let cullKey = '';
  function cullPlants(camera, height = 900) {
    if (!groups.exterior.visible) return; camera.updateMatrixWorld(); const e = camera.matrixWorld.elements, key = [e[12], e[13], e[14], e[8], e[9], e[10], camera.fov, camera.aspect].map((v) => v.toFixed(3)).join(); if (key === cullKey) return; cullKey = key;
    fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); const px = height / 2 / Math.tan((camera.fov * Math.PI) / 360);
    for (const im of plants) { let n = 0; const lim = im.userData.fine ? 7 : 2; for (const q of im.userData.all) { if (!fr.intersectsSphere(q.s)) continue; const d = camera.position.distanceTo(q.s.center); if (d > q.s.radius && (q.s.radius / d) * px < lim) continue; im.setMatrixAt(n++, q.m); } im.count = n; im.visible = n > 0; im.instanceMatrix.needsUpdate = true; }
  }

  return {
    cullPlants, world, groups, sides, cuts, clip, firstHit, door, vacuum, update, setFloor, setCutawayEnabled, state, struct, BASE_Y, nodeBox, mirrorQuads, plants, lawn, footprint, paved,
    eachMaterial, aim(v) { const l = Math.hypot(v[0], v[1]) || 1; camDir.set(v[0] / l, v[1] / l); },
    cutMat, shown, source: all, focus, roomGroup, get room() { return room; }, get focusSet() { return focusSet; }, camSide: () => [camDir.x, camDir.y],
    setInside(on) { if (state.inside === !!on) return; state.inside = !!on; applyVisibility(); },
    setDoor(v) { door.target = THREE.MathUtils.clamp(v, 0, 1); applyVisibility(); listeners.forEach((fn) => fn('doorStart', door.target)); },
    setInteriorFullView(on) { setCutawayEnabled(!on); },
    get cutawayEnabled() { return cutawayEnabled; },
    get floor() { return floor; },
    on(fn) { listeners.push(fn); },
    toggleDoor(open) { door.target = open === undefined ? (door.target ? 0 : 1) : (open ? 1 : 0); applyVisibility(); listeners.forEach((fn) => fn('doorStart', door.target)); return door.target; },
  };
}
