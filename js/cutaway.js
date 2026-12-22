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
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
  }
  for (const n of ['position', 'normal', 'uv']) if (g.attributes[n]) g.setAttribute(n, toF32(g.attributes[n]));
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

// Merge meshes by material into world-baked geometry, offset by pivotY.
function mergeInto(parent, meshes, pivotY, label, opts = {}) {
  const byMat = new Map();
  for (const m of meshes) {
    m.updateWorldMatrix(true, false);
    const g = normalizeGeometry(m.geometry.clone());
    g.applyMatrix4(m.matrixWorld);
    if (pivotY) g.translate(0, -pivotY, 0);
    const key = m.material.uuid;
    if (!byMat.has(key)) byMat.set(key, { mat: m.material, geos: [] });
    byMat.get(key).geos.push(g);
  }
  const out = [];
  for (const { mat, geos } of byMat.values()) {
    const geo = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = `${label}:${mat.name}`;
    const glass = mat.transparent || /glass/i.test(mat.name);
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
    exterior: pivotGroup(world, 0, 'FExterior'),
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

  const B = { f1: { fixed: [], part: [], sides: {} }, f2: { fixed: [], part: [], sides: {} }, garage: { fixed: [], part: [], sides: {} }, roof: [], balcony: [], ground: [], spine: [], door: [] };
  for (const f of [B.f1, B.f2, B.garage]) for (const s of Object.keys(SIDE_N)) f.sides[s] = [];
  const sideOf = (n) => (/North/.test(n) ? 'front' : /South/.test(n) ? 'back' : /East/.test(n) ? 'east' : 'west');

  // Name-prefix classification. NEVER lowered: Concrete_Column_*, Float_Oak_Tread_*, Stair_* (except the two stairwell walls,
  // which are trimmed as one 'spine' pivot), Corten_Fireplace_Monolith (+ firebox / hearth / cat), Kitchen_*, Wall_1NP_Mezz_Parapet -> all land in `fixed`.
  const classify = (m) => {
    const n = m.name;
    if (/^(Roof_|Gable_|Ceiling_2NP_|Ceiling_1NP_)/.test(n)) return B.roof.push(m);
    if (/^(Terrain_|Driveway_|Entry_|Walkway_|Patio_)/.test(n)) return B.ground.push(m);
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
  const mk = (parent, list, py, label) => add(mergeInto(parent, list, py, label, { castOpaque: true }));

  mk(groups.f1, B.f1.fixed, 0, 'F1fixed');
  mk(part1, B.f1.part, 0, 'F1part');
  for (const s of Object.keys(SIDE_N)) mk(sides1[s], B.f1.sides[s], BASE_Y.f1, `W1_${s}`);
  mk(groups.f2, B.f2.fixed, 0, 'F2fixed');
  mk(part2, B.f2.part, BASE_Y.f2, 'F2part');
  for (const s of Object.keys(SIDE_N)) mk(sides2[s], B.f2.sides[s], BASE_Y.f2, `W2_${s}`);
  mk(groups.spine, B.spine, 0, 'Spine');
  mk(groups.garage, B.garage.fixed, 0, 'GarFixed');
  mk(partG, B.garage.part, BASE_Y.garage, 'GarPart');
  for (const s of Object.keys(SIDE_N)) mk(sidesG[s], B.garage.sides[s], BASE_Y.garage, `WG_${s}`);
  mk(groups.balcony, B.balcony, 0, 'Balcony');
  mk(groups.exterior, B.ground, 0, 'Ground');

  // roof: tile planes stay individual shadow casters; gables / ceilings merge by material
  {
    const rest = [];
    B.roof.forEach((m) => {
      if (!/^Roof_(?!Skylight)/.test(m.name) || /Fascia|Ridge/.test(m.name)) { rest.push(m); return; }
      m.updateWorldMatrix(true, false);
      const mesh = new THREE.Mesh(normalizeGeometry(m.geometry.clone()).applyMatrix4(m.matrixWorld), m.material);
      mesh.name = m.name; mesh.receiveShadow = true; mesh.userData.structural = true; struct.push(mesh); groups.roof.add(mesh);
    });
    mergeInto(groups.roof, rest, 0, 'Roof');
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
    const g = normalizeGeometry(m.geometry.clone()).applyMatrix4(m.matrixWorld);
    g.translate(0, -DOOR_TOP, 0);
    const mesh = new THREE.Mesh(g, m.material);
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
    world, groups, sides, door, update, setFloor, setCutawayEnabled, state, struct, BASE_Y,
    setInteriorFullView(on) { setCutawayEnabled(!on); },
    get cutawayEnabled() { return cutawayEnabled; },
    get floor() { return floor; },
    on(fn) { listeners.push(fn); },
    toggleDoor(open) { door.target = open === undefined ? (door.target ? 0 : 1) : (open ? 1 : 0); listeners.forEach((fn) => fn('doorStart', door.target)); return door.target; },
  };
}
