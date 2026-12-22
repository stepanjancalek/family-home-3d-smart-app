// cutaway.js — Andon-style floor visibility + dynamic camera-facing wall lowering.
// The architectural shell (family_home.glb) is never modified on disk; at runtime its ~300 meshes are
// re-bucketed (floor / side / material) and merged so the whole house is a few dozen draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const BASE_Y = { f1: 0, f2: 1.45, garage: -0.9 };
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

export function createCutaway(ctx, gltfScene) {
  const { scene } = ctx;
  gltfScene.updateMatrixWorld(true);

  // -------- classify original meshes --------
  const floorsSrc = {};
  gltfScene.children.slice().forEach((c) => { floorsSrc[c.name] = c; });
  const meshesOf = (n) => { const a = []; n.traverse((o) => { if (o.isMesh) a.push(o); }); return a; };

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
    gables1: pivotGroup(world, 0, 'Gables1'),
    gables2: pivotGroup(world, 0, 'Gables2'),
    spine: pivotGroup(world, 0, 'Spine'),
  };

  // wall "side" pivot groups, scaled in Y to cut the camera-facing walls away
  const sides = []; // {group, side, floor, lowerWhen}
  const partitions = []; // pivot groups scaled on interior floor views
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
  partitions.push({ group: part1, cur: 1, tgt: 1 }, { group: part2, cur: 1, tgt: 1 }, { group: partG, cur: 1, tgt: 1 }, { group: groups.spine, cur: 1, tgt: 1, cut: 0.32 });

  const bucket = { f1: { fixed: [], gable: [], part: [], sides: {} }, f2: { fixed: [], gable: [], part: [], sides: {}, spine: [] }, garage: { fixed: [], part: [], sides: {} } };
  for (const f of Object.values(bucket)) for (const s of Object.keys(SIDE_N)) f.sides[s] = [];

  const classify = (floorKey, prefix, m) => {
    const n = m.name;
    if (floorKey === 'f1' && /^Kitchen_Soffit/.test(n)) { bucket.f1.gable.push(m); return; } // drop ceiling: lifts away with the roof
    const wm = n.match(/^Wall_(?:1NP|2NP|Garage)_(Front|Back|East|West)(?:_(Gable))?/);
    if (wm) {
      if (wm[2]) { bucket[floorKey].gable.push(m); return; }
      bucket[floorKey].sides[wm[1].toLowerCase()].push(m); return;
    }
    if (/^Wall_2NP_MidSpine/.test(n)) { bucket.f2.spine.push(m); return; }
    if (/^(Wall_|Garage_Pantry_Wall)/.test(n)) { bucket[floorKey].part.push(m); return; }
    bucket[floorKey].fixed.push(m);
  };
  meshesOf(floorsSrc.Floor_1NP).forEach((m) => classify('f1', 'W1NP', m));
  meshesOf(floorsSrc.Floor_2NP).forEach((m) => classify('f2', 'W2NP', m));
  const doorSrc = floorsSrc.Floor_Garage.getObjectByName('Garage_Door');
  const doorMeshes = new Set(meshesOf(doorSrc));
  meshesOf(floorsSrc.Floor_Garage).filter((m) => !doorMeshes.has(m)).forEach((m) => classify('garage', 'WGar', m));

  const struct = []; // meshes eligible to cast shadows (priority order)
  const add = (arr) => arr.forEach((m) => { if (m.userData.structural) struct.push(m); });
  const mk = (parent, list, py, label) => add(mergeInto(parent, list, py, label, { castOpaque: true }));

  mk(groups.f1, bucket.f1.fixed, 0, 'F1fixed');
  mk(part1, bucket.f1.part, 0, 'F1part');
  mk(groups.gables1, bucket.f1.gable, 0, 'G1');
  for (const s of Object.keys(SIDE_N)) mk(sides1[s], bucket.f1.sides[s], BASE_Y.f1, `W1_${s}`);

  mk(groups.f2, bucket.f2.fixed, 0, 'F2fixed');
  mk(part2, bucket.f2.part, BASE_Y.f2, 'F2part');
  mk(groups.gables2, bucket.f2.gable, 0, 'G2');
  mk(groups.spine, bucket.f2.spine, 0, 'Spine');
  for (const s of Object.keys(SIDE_N)) mk(sides2[s], bucket.f2.sides[s], BASE_Y.f2, `W2_${s}`);

  mk(groups.garage, bucket.garage.fixed, 0, 'GarFixed');
  mk(partG, bucket.garage.part, BASE_Y.garage, 'GarPart');
  for (const s of Object.keys(SIDE_N)) mk(sidesG[s], bucket.garage.sides[s], BASE_Y.garage, `WG_${s}`);

  // balcony: ~100 slats + rails merged by material
  mk(groups.balcony, meshesOf(floorsSrc.Group_Balcony), 0, 'Balcony');

  // roof + exterior: structural pieces stay individual (shadow casters), everything else is merged by material
  const keepSolo = (m) => /Tiles|Chimney$|^(Pergola_Roof|Shed_Body|Shed_Roof|Grill_Hood)/.test(m.name);
  const soloOrMerge = (src, parent, label) => {
    const rest = [];
    src.forEach((m) => {
      if (!keepSolo(m)) { rest.push(m); return; }
      m.updateWorldMatrix(true, false);
      const mesh = new THREE.Mesh(normalizeGeometry(m.geometry.clone()).applyMatrix4(m.matrixWorld), m.material);
      mesh.name = m.name; mesh.receiveShadow = true; mesh.userData.structural = true; struct.push(mesh); parent.add(mesh);
    });
    mergeInto(parent, rest, 0, label);
  };
  soloOrMerge(meshesOf(floorsSrc.Group_Roof), groups.roof, 'Roof');
  soloOrMerge(meshesOf(floorsSrc.Group_Exterior), groups.exterior, 'Ext');

  // garage door: slides straight up (+2.15 m) and tucks inward (-1.5 m) under the ceiling
  const doorScale = pivotGroup(groups.garage, BASE_Y.garage, 'DoorScale');
  const hinge = new THREE.Group(); hinge.name = 'DoorHinge';
  hinge.position.set(0, 1.25 - BASE_Y.garage, 5.70);
  doorScale.add(hinge);
  doorSrc.updateWorldMatrix(true, false);
  const doorMat = new Map();
  const doorMeshesNew = [];
  doorMeshes.forEach((m) => {
    m.updateWorldMatrix(true, false);
    const g = normalizeGeometry(m.geometry.clone()).applyMatrix4(m.matrixWorld);
    g.translate(0, -1.25, -5.70);
    const mesh = new THREE.Mesh(g, m.material);
    mesh.name = m.name; mesh.receiveShadow = true;
    hinge.add(mesh); doorMeshesNew.push(mesh);
  });
  const door = { hinge, open: 0, target: 0, moving: false, meshes: doorMeshesNew };
  sides.push({ group: doorScale, side: 'front', floor: 'garage', cur: 1, tgt: 1 });

  // -------- floor state machine --------
  const toggles = [
    { obj: groups.f1, showOn: ['ext', '2NP', '1NP'] },
    { obj: groups.roof, showOn: ['ext'] },
    { obj: groups.gables1, showOn: ['ext'] },
    { obj: groups.gables2, showOn: ['ext'] },
    { obj: groups.f2, showOn: ['ext', '2NP'] },
    { obj: groups.balcony, showOn: ['ext', '2NP'] },
  ];
  // objects that are always visible in every view live outside the toggles.
  let floor = 'ext';
  const state = { floor, animating: false, wallsMoving: false };
  const camDir = new THREE.Vector2();
  let lastKey = '';
  const listeners = [];

  const lowerRule = (s, fl) => {
    if (fl === 'ext') return false;
    if (s.floor === 'f1') return fl === '1NP';
    if (s.floor === 'f2') return fl === '2NP';
    if (s.floor === 'garage') return fl === 'garage' || fl === '1NP';
    return false;
  };

  function setFloor(f, immediate = false) {
    // floors NEVER move: they stay at their real architectural Y; hidden floors are simply switched off.
    floor = f; state.floor = f;
    for (const t of toggles) t.obj.visible = t.showOn.includes(f);
    // partitions: full height in exterior view, trimmed in cutaway views
    for (const p of partitions) p.tgt = f === 'ext' ? 1 : (p.cut || PARTITION_SCALE);
    if (immediate) {
      for (const p of partitions) { p.cur = p.tgt; p.group.scale.y = p.cur; }
      for (const s of sides) { s.cur = s.tgt = 1; }
      lastKey = '';
    }
    lastKey = '';
    state.immediate = immediate;
    listeners.forEach((fn) => fn('start', f));
    listeners.forEach((fn) => fn('end', f));
  }
  setFloor('ext', true);
  for (const s of sides) s.cur = s.tgt = 1;

  const doorScaleSide = sides[sides.length - 1];

  function update(dt, camera, target) {
    // camera-facing walls
    camDir.set(camera.position.x - target.x, camera.position.z - target.z);
    if (camDir.lengthSq() > 1e-6) camDir.normalize();
    const key = floor + camDir.x.toFixed(2) + camDir.y.toFixed(2);
    if (key !== lastKey) {
      lastKey = key;
      for (const s of sides) {
        const n = SIDE_N[s.side];
        const facing = n[0] * camDir.x + n[1] * camDir.y;
        s.tgt = lowerRule(s, floor) && facing > 0.32 ? LOWER : 1;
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
    doorScale.visible = doorScaleSide.cur > 0.5; // door is cut away together with the front wall

    // garage door swing (shadow-affecting -> flagged for a shadow refresh)
    if (door.open !== door.target) {
      const dir = Math.sign(door.target - door.open);
      door.open = THREE.MathUtils.clamp(door.open + dir * dt / 3.2, 0, 1);
      if (Math.abs(door.open - door.target) < 1e-4) { door.open = door.target; listeners.forEach((fn) => fn('door', door.open)); }
      const e = door.open * door.open * (3 - 2 * door.open);
      door.hinge.position.set(0, 1.25 - BASE_Y.garage + e * 2.15, 5.70 - e * 1.5); // slides up and tucks inward
      door.moving = door.open !== door.target;
    }
  }

  // structural shadow casters: capped
  const MAX_CASTERS = 36;
  struct.slice(0, MAX_CASTERS).forEach((m) => { m.castShadow = true; });

  return {
    world, groups, sides, door, update, setFloor, state, struct,
    get floor() { return floor; },
    on(fn) { listeners.push(fn); },
    toggleDoor(open) { door.target = open === undefined ? (door.target ? 0 : 1) : (open ? 1 : 0); listeners.forEach((fn) => fn('doorStart', door.target)); return door.target; },
  };
}
