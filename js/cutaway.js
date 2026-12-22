// cutaway.js — Andon-style floor visibility + dynamic camera-facing wall lowering.
// family_home.glb (LiDAR shell) is a FLAT list of named meshes. At runtime they are classified by name prefix
// (floor / wall side / partition / roof / ground), then merged by material into a few dozen draw calls.
// Floors: 'ext' (alias 'ALL'), '2NP', '1NP', 'garage' (alias '0NP').
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BASE_Y = { f1: 0.0, f2: 1.5, garage: -1.2 };
const SIDE_N = { front: [0, 1], back: [0, -1], east: [1, 0], west: [-1, 0] };
const LOWER = 0.07; // wall scale when "cut away"
const PARTITION_SCALE = 0.7;

const smooth = (a, b, k) => a + (b - a) * k;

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

// Charcoal architectural cross-section caps: the up-facing faces on the very top of every cut wall piece get vertex attribute
// aCap = 1; the patched material paints them dark charcoal while Studio mode is on (uCap = 1).
const CAP_UNI = { value: 0 };
const CAP_COLOR = new THREE.Color(0x24262b);
function addCapAttribute(g) {
  const pos = g.attributes.position, nor = g.attributes.normal, n = pos.count;
  let top = -Infinity;
  for (let i = 0; i < n; i++) top = Math.max(top, pos.getY(i));
  const cap = new Float32Array(n);
  for (let i = 0; i < n; i++) if (nor.getY(i) > 0.9 && pos.getY(i) > top - 0.015) cap[i] = 1;
  g.setAttribute('aCap', new THREE.BufferAttribute(cap, 1));
}
function capify(mat) {
  if (!mat.isMeshStandardMaterial || mat.transparent || mat.transmission > 0) return mat;
  const m = mat.clone();
  m.userData = { ...mat.userData };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uCap = CAP_UNI; sh.uniforms.uCapColor = { value: CAP_COLOR };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCap; varying float vCap;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCap = aCap;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCap; uniform vec3 uCapColor; varying float vCap;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uCapColor, vCap * uCap);');
  };
  m.customProgramCacheKey = () => 'cap';
  return m;
}
const capCache = new Map();
const capMat = (mat) => { if (!capCache.has(mat)) capCache.set(mat, capify(mat)); return capCache.get(mat); };

// Merge meshes into world-baked geometry, offset by pivotY. Groups by (material, lightmap atlas) so every baked mesh keeps its
// uv1 and gets its exact lm_{atlas}.jpg + ao_{atlas}.jpg (atlas looked up in lightmap_manifest.json by mesh name BEFORE merging).
function mergeInto(parent, meshes, pivotY, label, opts = {}) {
  const byMat = new Map();
  const mv4 = opts.mv4;
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    const atlas = mv4 ? mv4.atlasOf(m.name) : '';
    const g = normalizeGeometry(m.geometry.clone());
    if (atlas) { if (!g.attributes.uv1) g.setAttribute('uv1', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); }
    else g.deleteAttribute('uv1');
    g.applyMatrix4(m.matrixWorld);
    if (pivotY) g.translate(0, -pivotY, 0);
    if (opts.cap) addCapAttribute(g);
    const key = m.material.uuid + '|' + atlas;
    if (!byMat.has(key)) byMat.set(key, { mat: m.material, atlas, geos: [] });
    byMat.get(key).geos.push(g);
  }
  const out = [];
  for (const { mat, atlas, geos } of byMat.values()) {
    const geo = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    let useMat = mv4 ? mv4.variant(mat, atlas) : mat;
    if (opts.cap) useMat = capMat(useMat);
    const mesh = new THREE.Mesh(geo, useMat);
    mesh.name = `${label}:${mat.name}${atlas ? '@' + atlas : ''}`;
    const glass = mat.transparent || mat.transmission > 0 || /glass/i.test(mat.name);
    mesh.receiveShadow = !glass;
    mesh.castShadow = false;
    if (glass) { mat.depthWrite = false; mesh.renderOrder = 5; }
    if (opts.castOpaque && !glass) mesh.userData.structural = true;
    parent.add(mesh);
    out.push(mesh);
  }
  return out;
}

function pivotGroup(parent, y, name) {
  const g = new THREE.Group();
  g.name = name;
  g.position.y = y;
  parent.add(g);
  return g;
}

export const FLOOR_ALIAS = { ALL: 'ext', all: 'ext', ext: 'ext', exterior: 'ext', '2NP': '2NP', '2np': '2NP', '1NP': '1NP', '1np': '1NP', garage: 'garage', '0NP': 'garage', '0np': 'garage' };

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
  };

  // wall "side" pivot groups, scaled in Y to cut the camera-facing walls away
  const sides = []; // {group, side, floor, cur, tgt}
  const partitions = []; // interior partition pivots, trimmed on cutaway views
  const makeSides = (parent, floorKey, label) => {
    const o = {};
    for (const s of Object.keys(SIDE_N)) {
      const g = pivotGroup(parent, BASE_Y[floorKey], `${label}_${s}`);
      o[s] = g;
      sides.push({ group: g, side: s, floor: floorKey, cur: 1, tgt: 1 });
    }
    return o;
  };
  const sides1 = makeSides(groups.f1, 'f1', 'W1NP');
  const sides2 = makeSides(groups.f2, 'f2', 'W2NP');
  const sidesG = makeSides(groups.garage, 'garage', 'WGar');
  const part1 = pivotGroup(groups.f1, 0, 'Part1');
  const part2 = pivotGroup(groups.f2, BASE_Y.f2, 'Part2');
  const partG = pivotGroup(groups.garage, BASE_Y.garage, 'PartG');
  const spinePart = { group: groups.spine, cur: 1, tgt: 1, cut: 0.55 };
  partitions.push({ group: part1, cur: 1, tgt: 1, floor: 'f1' }, { group: part2, cur: 1, tgt: 1, floor: 'f2' }, { group: partG, cur: 1, tgt: 1, floor: 'garage' }, spinePart);

  const B = { f1: { fixed: [], part: [], sides: {} }, f2: { fixed: [], part: [], sides: {} }, garage: { fixed: [], part: [], sides: {} }, roof: [], balcony: [], ground: [], spine: [], door: [], patioDoors: [] };
  const vacuumMeshes = [];
  for (const f of [B.f1, B.f2, B.garage]) for (const s of Object.keys(SIDE_N)) f.sides[s] = [];
  const sideOf = (n) => (/North/.test(n) ? 'front' : /South/.test(n) ? 'back' : /East/.test(n) ? 'east' : 'west');

  // Name-prefix classification. NEVER lowered: Concrete_Column_*, Float_Oak_Tread_*, Stair_* (except the two stairwell walls,
  // which are trimmed as one 'spine' pivot), Corten_Fireplace_Monolith (+ firebox / hearth / cat), Kitchen_*, Wall_1NP_Mezz_Parapet -> all land in `fixed`.
  const classify = (m) => {
    const n = m.name;
    if (/^(Roof_|Gable_|Ceiling_2NP_|Ceiling_1NP_)/.test(n)) return B.roof.push(m);
    if (/^Patio_Sliding_Doors/.test(n)) return B.patioDoors.push(m);
    if (/^Bath_Tub_Splash_Screen/.test(n)) return;   // floating glass screen beside the oak shelves is not in ref_21 -> dropped (shower glass stays on the left only)
    if (/^LR_RobotVacuum/.test(n)) return vacuumMeshes.push(m);   // the baked robot vacuum is animated by furnishing.js (smart-home device)
    if (/^(Terrain_|Driveway_|Entry_|Walkway_|Patio_|Sklep_|Dilna_|West_Outdoor_)/.test(n)) return B.ground.push(m);   // Dilna_* = detached neighbour workshop / shed, West_Outdoor_* = outdoor fireplace, Sklep_* = detached cellar outbuilding: outdoor context, hidden in Studio Diorama
    if (/^Balc_Door_/.test(n)) return B.f2.sides.front.push(m);
    if (/^Balc_/.test(n)) return B.balcony.push(m);
    if (/^Garage_Door_/.test(n)) return B.door.push(m);
    if (/^Garage_/.test(n)) {
      if (/^Garage_Pantry_Part|^Garage_Wall_West_Spine/.test(n)) return B.garage.part.push(m);
      if (/^Garage_(Wall_|Front_Win|East_Win)/.test(n)) return B.garage.sides[/Front/.test(n) ? 'front' : sideOf(n.replace(/^Garage_Wall_/, ''))].push(m);
      return B.garage.fixed.push(m);
    }
    if (/^Stair_Wall_/.test(n)) return B.spine.push(m);
    if (/^Wall_2NP_West_Green/.test(n)) return B.f2.part.push(m);
    if (/^Wall_2NP_/.test(n)) return B.f2.sides[sideOf(n.replace(/^Wall_2NP_/, ''))].push(m);
    if (/^(Part_2NP_|Master_Ochre_Wall|Study_Ochre|Mezz_Red_Accent|GreenRoom_Accent|Bath_Tile_Wall)/.test(n)) return B.f2.part.push(m);
    if (/^Mezz_South_Win|^Master_South_Door/.test(n)) return B.f2.sides.back.push(m);
    if (/^Bath_East_Win/.test(n)) return B.f2.sides.east.push(m);
    if (/^(Floor_2NP_|Mezz_|Master_|Bath_|GreenRoom_)/.test(n)) return B.f2.fixed.push(m);
    if (/^Wall_1NP_(Mezz_Parapet)/.test(n)) return B.f1.fixed.push(m);
    if (/^Wall_1NP_(Vestibule_East|Vestibule_Return)/.test(n)) return B.f1.part.push(m);
    if (/^Wall_1NP_/.test(n)) return B.f1.sides[sideOf(n.replace(/^Wall_1NP_/, ''))].push(m);
    if (/^(Part_Kitchen|Part_Vestibule|Part_GuestWC|Vestibule_)/.test(n)) return B.f1.part.push(m);
    if (/^(Kitchen_North_Win|GuestWC_North_Win|Front_Entry_)/.test(n)) return B.f1.sides.front.push(m);
    if (/^Living_Garden_Window/.test(n)) return B.f1.sides.back.push(m);
    if (/^Patio_Sliding_Doors/.test(n)) return B.f1.sides.west.push(m);
    return B.f1.fixed.push(m);
  };
  all.forEach(classify);

  const struct = []; // meshes eligible to cast shadows (priority order)
  const add = (arr) => arr.forEach((m) => { if (m.userData.structural) struct.push(m); });
  const mk = (parent, list, py, label, cap = false) => add(mergeInto(parent, list, py, label, { castOpaque: true, mv4, cap }));

  mk(groups.f1, B.f1.fixed, 0, 'F1fixed');
  mk(part1, B.f1.part, 0, 'F1part', true);
  for (const s of Object.keys(SIDE_N)) mk(sides1[s], B.f1.sides[s], BASE_Y.f1, `W1_${s}`, true);
  mk(groups.f2, B.f2.fixed, 0, 'F2fixed');
  mk(part2, B.f2.part, BASE_Y.f2, 'F2part', true);
  for (const s of Object.keys(SIDE_N)) mk(sides2[s], B.f2.sides[s], BASE_Y.f2, `W2_${s}`, true);
  mk(groups.spine, B.spine, 0, 'Spine', true);
  mk(groups.garage, B.garage.fixed, 0, 'GarFixed');
  mk(partG, B.garage.part, BASE_Y.garage, 'GarPart', true);
  for (const s of Object.keys(SIDE_N)) mk(sidesG[s], B.garage.sides[s], BASE_Y.garage, `WG_${s}`, true);
  mk(groups.balcony, B.balcony, 0, 'Balcony');
  mk(groups.exterior, B.ground, 0, 'Ground');
  mk(groups.patioDoors, B.patioDoors, 0, 'PatioDoors');

  // roof: tile planes stay individual shadow casters; gables / ceilings merge by material
  {
    const rest = [];
    B.roof.forEach((m) => {
      if (!/^Roof_(?!Skylight)/.test(m.name) || /Fascia|Ridge/.test(m.name)) { rest.push(m); return; }
      m.updateWorldMatrix(true, false);
      const atlas = mv4 ? mv4.atlasOf(m.name) : '';
      const rg = normalizeGeometry(m.geometry.clone()); if (!atlas) rg.deleteAttribute('uv1');
      const mesh = new THREE.Mesh(rg.applyMatrix4(m.matrixWorld), mv4 ? mv4.variant(m.material, atlas) : m.material);
      mesh.name = m.name; mesh.receiveShadow = true; mesh.userData.structural = true; struct.push(mesh); groups.roof.add(mesh);
    });
    mergeInto(groups.roof, rest, 0, 'Roof', { mv4 });
  }

  // garage door: rolls up into the head (scale Y about its top edge) -> never pokes into the 2NP rooms above
  const DOOR_TOP = 1.05;
  const doorScale = pivotGroup(groups.garage, BASE_Y.garage, 'DoorScale');
  const hinge = new THREE.Group(); hinge.name = 'DoorHinge';
  hinge.position.set(0, DOOR_TOP - BASE_Y.garage, 0);
  doorScale.add(hinge);
  const doorMeshesNew = [];
  B.door.forEach((m) => {
    m.updateWorldMatrix(true, false);
    const atlas = mv4 ? mv4.atlasOf(m.name) : '';
    const g = normalizeGeometry(m.geometry.clone()); if (!atlas) g.deleteAttribute('uv1');
    g.applyMatrix4(m.matrixWorld);
    g.translate(0, -DOOR_TOP, 0);
    const mesh = new THREE.Mesh(g, mv4 ? mv4.variant(m.material, atlas) : m.material);
    mesh.name = m.name; mesh.receiveShadow = true;
    hinge.add(mesh); doorMeshesNew.push(mesh);
  });
  const door = { hinge, open: 0, target: 0, moving: false, meshes: doorMeshesNew };
  const doorSide = { group: doorScale, side: 'front', floor: 'garage', cur: 1, tgt: 1 };
  sides.push(doorSide);

  // -------- floor state machine --------
  // showOn per floor key. Roof/ceilings only in 'ext'. In '1NP' the 2NP slabs stay as stair / mezzanine context (walls trimmed).
  const toggles = [
    { obj: groups.f1, showOn: ['ext', '2NP', '1NP'] },
    { obj: groups.roof, showOn: ['ext'] },
    { obj: groups.f2, showOn: ['ext', '2NP', '1NP'] },
    { obj: groups.balcony, showOn: ['ext', '2NP'] },
  ];
  let floor = 'ext';
  let cutawayEnabled = true;
  const state = { floor, animating: false, wallsMoving: false, interiorFullView: false };
  const camDir = new THREE.Vector2();
  let lastKey = '';
  const listeners = [];

  const lowerRule = (s, fl) => {
    if (fl === 'ext') return false;
    if (s.floor === 'f1') return fl === '1NP';
    if (s.floor === 'f2') return fl === '2NP' || fl === '1NP';
    if (s.floor === 'garage') return fl === 'garage' || fl === '1NP';
    return false;
  };
  const partTarget = (p, fl) => {
    if (!cutawayEnabled || fl === 'ext') return 1;
    if (p === spinePart) return p.cut;
    if (p.floor === 'f2' && fl === '1NP') return 0.12; // 2NP kept only as low context while looking at 1NP
    return PARTITION_SCALE;
  };

  function applyVisibility() {
    const full = !cutawayEnabled; // interior full view: every floor + roof, zero wall lowering
    for (const t of toggles) t.obj.visible = full || t.showOn.includes(floor);
    // Studio Diorama (1NP / 2NP / Garage): no terrain, drive, walkway or patio paving — the house sits alone on the cyclorama.
    const studio = floor !== 'ext';
    groups.exterior.visible = !studio;
    CAP_UNI.value = studio ? 1 : 0;
    // 2NP diorama: the upper storey is shown as its own floating slab (lower block + stair core hidden)
    const only2 = studio && floor === '2NP';
    groups.f1.visible = groups.f1.visible && !only2;
    groups.garage.visible = !only2;
    groups.spine.visible = !only2;
    // patio sliding doors belong to the 1NP west wall: only visible in Exterior / 1NP (and interior full view) -> no orphan frame in 2NP / Garage diorama
    groups.patioDoors.visible = full || floor === 'ext' || floor === '1NP';
    state.studio = studio;
    for (const p of partitions) p.tgt = partTarget(p, floor);
  }
  function refresh(immediate) {
    applyVisibility();
    if (immediate) {
      for (const p of partitions) { p.cur = p.tgt; p.group.scale.y = p.cur; }
      for (const s of sides) { s.cur = s.tgt = 1; }
    }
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
      for (const s of sides) {
        const n = SIDE_N[s.side];
        const facing = n[0] * camDir.x + n[1] * camDir.y;
        if (!cutawayEnabled) s.tgt = 1;
        else if (s.floor === 'f2' && floor === '1NP') s.tgt = 0.12; // all 2NP walls low in 1NP view
        else s.tgt = lowerRule(s, floor) && facing > 0.32 ? LOWER : 1;
        if (state.immediate) s.cur = s.tgt;
      }
      state.immediate = false;
    }
    const k = 1 - Math.exp(-dt * 7);
    let moving = false;
    for (const s of sides) {
      if (Math.abs(s.cur - s.tgt) > 0.002) { s.cur = smooth(s.cur, s.tgt, k); moving = true; } else s.cur = s.tgt;
      s.group.scale.y = Math.max(s.cur, 0.001);
    }
    for (const p of partitions) {
      if (Math.abs(p.cur - p.tgt) > 0.002) { p.cur = smooth(p.cur, p.tgt, k); moving = true; } else p.cur = p.tgt;
      p.group.scale.y = p.cur;
    }
    state.wallsMoving = moving;
    doorScale.visible = doorSide.cur > 0.5;

    if (door.open !== door.target) {
      const dir = Math.sign(door.target - door.open);
      door.open = THREE.MathUtils.clamp(door.open + dir * dt / 3.2, 0, 1);
      if (Math.abs(door.open - door.target) < 1e-4) { door.open = door.target; listeners.forEach((fn) => fn('door', door.open)); }
      const e = door.open * door.open * (3 - 2 * door.open);
      door.hinge.scale.y = Math.max(1 - 0.96 * e, 0.001);
      door.moving = door.open !== door.target;
    }
  }

  const MAX_CASTERS = 36;
  struct.slice(0, MAX_CASTERS).forEach((m) => { m.castShadow = true; });

  return {
    world, groups, sides, door, vacuum, update, setFloor, setCutawayEnabled, state, struct, BASE_Y,
    setInteriorFullView(on) { setCutawayEnabled(!on); },
    get cutawayEnabled() { return cutawayEnabled; },
    get floor() { return floor; },
    on(fn) { listeners.push(fn); },
    toggleDoor(open) { door.target = open === undefined ? (door.target ? 0 : 1) : (open ? 1 : 0); listeners.forEach((fn) => fn('doorStart', door.target)); return door.target; },
  };
}
