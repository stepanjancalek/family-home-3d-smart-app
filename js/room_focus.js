// room_focus.js — which source meshes a view shows, and the machinery that dissolves them. Input: node extras of the GLB (Blender build):
//   r6_role  wall | wall_cap | wall_finish | opening | attached | floor | ceiling | furniture | light | roof | exterior      r6_rooms  "living:W,dining:W"
// Sides are PLAN sides: N = +Z (street), S = -Z, E = +X, W = -X (the terrace, real south). The Cycles reference pictures use the same rule (hidden_in_focus()).
import * as THREE from 'three';
import { LIGHT, VIS_W } from './materials.js';

const NORMAL = { N: [0, 1], S: [0, -1], E: [1, 0], W: [-1, 0] };
export const parseRooms = (s = '') => new Map(String(s).split(',').filter(Boolean).map((q) => { const [room, side] = q.split(':'); return [room, side || null]; }));
/** cosine between the outward normal of a wall side and the horizontal direction target -> camera: > 0 = the camera looks at the outside of this wall */
export const facing = (side, v) => { const n = NORMAL[side], l = Math.hypot(v[0], v[1]) || 1; return n ? (n[0] * v[0] + n[1] * v[1]) / l : -1; };
/** rooms that are one space with the focused one: no wall between them in the real house */
export const OPEN = { living: ['dining'], dining: ['living'], kotelna: [], pradelna: [] };
// single objects whose room tag is right for the bake but wrong for a picture of the room
const NEVER = /^(Floor_1NP_Trim|Garage_Wall_East_Fittings|Stair_Glass|Floor_2NP_Edge_Plaster|Roof_VaultCeiling|Garage_Floor$|Garage_Floor_Block|Floor_2NP_Trim)/;
// parts that hang on a wall but were tagged with the room only
const SIDE = [[/^Kutloch_Wall_South_(Alu|Glass)/, 'kutloch:S'], [/^Light_Dining_Fern/, 'dining:N'], [/^Light_Kitchen_(UnderCab|Hood)/, 'kitchen:W'], [/^Light_Bath_Mirror/, 'bath:E'], [/^Light_Mezz_Wall_Cubes/, 'mezzanine:S'], [/^Light_Mezz_Niche/, 'mezzanine:E'], [/^Light_Stair_Steps/, 'stairs:N'], [/^Light_Stair_Down/, 'stairs:S'], [/^Float_Oak_/, 'living:E'], [/^Floor_2NP_Slab_South_r6/, 'master'], [/^Garage_(Door_|Sectional_Door)/, 'garage:N'], [/_east$/, 'kitchen:E'], [/^(Cap_)?Part_2NP_Hall_Bath_seg0/, 'bath:W,hall2:E'], [/^Part_2NP_DoorFrame_Kids2/, 'green:S,stairs:N'], [/^Bath_(Shower_Fittings|Toilet_Flush)/, 'bath:S'],
  [/^(Cap_)?Wall_2NP_South_Ext_(head|sill)1(_In)?$/, 'master:S'], [/^(Cap_)?Wall_2NP_South_Ext_seg1$/, 'mezzanine:S'], [/^(Cap_)?Wall_2NP_South_Ext_seg1_c1$/, 'master:S']];
const WALLISH = /^(wall|wall_cap|wall_finish|opening|attached)$/;
const DIP = 0.24, RISE = 0.14;                 // a standing wall falls at 0.24, a hidden one returns at 0.14: nothing flickers while the camera orbits
export const sidesOf = (src) => [...src.rooms.values()].filter(Boolean);

// room -> [floor height, [x0, x1, z0, z1] ...] from audit/r6_room_walls.json
const INNER = {
  living: [0.0, [[-5.42, -0.1, -5.22, -1.0]]],
  dining: [0.0, [[-5.42, -0.1, -1.0, 2.88]]],
  kitchen: [0.0, [[-5.42, -3.12, 2.88, 5.77]]],
  hall: [0.0, [[-2.9, -0.02, 3.02, 4.79], [-1.32, -0.02, 4.79, 5.44]]],
  wc: [0.0, [[-2.9, -1.5, 4.91, 5.77]]],
  stairs: [-1.12, [[0.0, 2.55, -0.94, 1.5]]],
  mezzanine: [1.5, [[0.05, 2.38, -5.21, -1.06]]],
  hall2: [1.5, [[2.52, 3.64, -0.94, 1.54]]],
  master: [1.5, [[2.52, 5.51, -5.21, -1.91], [2.52, 3.7, -1.91, -1.06]]],
  bath: [1.5, [[3.76, 5.51, -1.79, 1.54]]],
  green: [1.5, [[0.1, 2.72, 1.62, 5.71]]],
  study: [1.5, [[2.84, 5.51, 1.66, 5.71]]],
  kutloch: [2.88, [[-1.83, 0.06, 1.47, 6.01]]],
  garage: [-1.12, [[2.96, 5.753, 1.615, 7.2]]],
  pradelna: [-1.04, [[0.2, 5.457, -5.09, -1.06]]],
  kotelna: [-1.68, [[0.53, 2.84, 1.99, 7.2]]],
  satna: [-1.05, [[2.912, 5.457, -0.632, 1.5]]],
  chodba1pp: [-1.1, [[0.32, 2.8, 0.32, 1.88], [1.6, 2.8, -0.94, 0.32]]],
};

export function createFocus({ source }) {
  const srcs = [null], byName = new Map(), meshes = [], H = Math.ceil((source.length + 8) / VIS_W), data = new Uint8Array(VIS_W * H).fill(255), box = new THREE.Box3();
  const tex = new THREE.DataTexture(data, VIS_W, H, THREE.RedFormat, THREE.UnsignedByteType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true; LIGHT.uVis.value = tex;
  let cur = [1], tgt = [1], busy = false, dur = 0.42;
  /** registers a source mesh; id 0 stays free and always visible (meshes without the attribute) */
  function add(m) {
    const e = m.userData, id = srcs.length, s = { id, name: m.name, role: e.r6_role || 'exterior', rooms: parseRooms((SIDE.find((q) => q[0].test(m.name)) || [0, e.r6_rooms])[1]), host: e.r6_host || '', also: e.r6_also || '', floor: e.r6_floor || '', box: box.setFromObject(m).clone(), mesh: null };
    s.hung = SIDE.some((q) => q[0].test(m.name)) && !/^Floor/.test(m.name); fixSide(s); s.finish = s.role === 'wall_finish'; s.solid = /^(wall|floor)$/.test(s.role) || /^(Concrete_Column_\d|Corten_Fireplace_Monolith)/.test(m.name); srcs.push(s); byName.set(m.name, s); cur[id] = tgt[id] = 1; return s;
  }
  // some openings and fittings carry the wrong wall letter from the build: what lies flat on another wall of its room belongs to that wall
  function fixSide(s) {
    if (!/^(opening|attached)$/.test(s.role) || s.hung) return;
    for (const [r, side] of s.rooms) { const q = INNER[r]; if (!side || !q || q[1].length > 1) continue; const [x0, x1, z0, z1] = q[1][0], x = (s.box.min.x + s.box.max.x) / 2, z = (s.box.min.z + s.box.max.z) / 2, d = { W: Math.abs(x - x0), E: Math.abs(x - x1), S: Math.abs(z - z0), N: Math.abs(z - z1) }, best = Object.keys(d).reduce((a, b) => (d[b] < d[a] ? b : a)); if (best !== side && d[best] < 0.45 && d[side] > 0.7) s.rooms.set(r, best); }
  }
  function merged(mesh, list) {
    let start = 0; const segs = list.map(([s, count]) => { if (s) s.mesh = mesh; const q = { id: s ? s.id : 0, start, count }; start += count; return q; });
    meshes.push({ mesh, segs, full: mesh.geometry.index, comp: null, sig: 'full' }); mesh.userData.focusIndex = meshes.length - 1;
  }
  /** only triangles of visible sources stay in the index buffer */
  function compact() {
    for (const q of meshes) {
      const on = q.segs.filter((s) => cur[s.id] > 0.002 || tgt[s.id] > 0.002), g = q.mesh.geometry, full = on.length === q.segs.length, sig = full ? 'full' : on.map((s) => s.id).join(); if (sig === q.sig) continue; q.sig = sig;
      if (full) { g.setIndex(q.full); g.setDrawRange(0, Infinity); q.mesh.userData.empty = false; continue; }
      q.mesh.userData.empty = !on.length; if (!on.length) { g.setDrawRange(0, 0); continue; }
      if (!q.comp) { q.comp = new THREE.BufferAttribute(new q.full.array.constructor(q.full.array.length), 1); q.comp.setUsage(THREE.DynamicDrawUsage); }
      let n = 0; for (const s of on) { q.comp.array.set(q.full.array.subarray(s.start, s.start + s.count), n); n += s.count; } q.comp.clearUpdateRanges(); q.comp.addUpdateRange(0, n); q.comp.needsUpdate = true; g.setIndex(q.comp); g.setDrawRange(0, n);
    }
  }
  const write = () => { for (let i = 1; i < srcs.length; i++) data[i] = Math.round(255 * cur[i]); tex.needsUpdate = true; };
  /** want(src, wasVisible) -> true | false; fresh(src) = this source was not on screen before, so it dissolves in instead of popping up */
  function set(want, { instant = false, fresh = () => false } = {}) {
    let change = false; for (let i = 1; i < srcs.length; i++) { const s = srcs[i], t = want(s, tgt[i] > 0.5) ? 1 : 0; if (fresh(s)) cur[i] = 0; if (t !== tgt[i] || cur[i] !== t) change = true; tgt[i] = t; if (instant) cur[i] = t; }
    if (!change) return false; busy = !instant; compact(); write(); return true;
  }
  /** returns true on the frame in which a dissolve has finished */
  function update(dt) {
    if (!busy) return false; let left = false; const st = dt / dur;
    for (let i = 1; i < srcs.length; i++) if (cur[i] !== tgt[i]) { cur[i] += Math.sign(tgt[i] - cur[i]) * Math.min(Math.abs(tgt[i] - cur[i]), st); if (cur[i] !== tgt[i]) left = true; }
    write(); if (left) return false; busy = false; compact(); return true;
  }
  // the white top face of a wall that carries another wall is only a joint while that wall stands on it
  function stack() { const walls = srcs.filter((s) => s && s.role === 'wall'); for (const c of srcs) if (c && c.role === 'wall_cap') { const x = (c.box.min.x + c.box.max.x) / 2, z = (c.box.min.z + c.box.max.z) / 2, y = c.box.max.y; c.under = walls.find((w) => Math.abs(w.box.min.y - y) < 0.05 && x > w.box.min.x - 0.01 && x < w.box.max.x + 0.01 && z > w.box.min.z - 0.01 && z < w.box.max.z + 0.01) || null; } }
  const roomsOf = (room) => [room, ...(OPEN[room] || [])];
  /** the focus rule. view = [camera.x - target.x, camera.z - target.z] */
  function inFocus(s, set_, view, was) {
    if (/^(ceiling|roof|exterior)$/.test(s.role) || s.host === 'ceiling' || NEVER.test(s.name)) return false;
    if (/^(attached|furniture|light)$/.test(s.role)) { const b = interior(set_), x = (s.box.min.x + s.box.max.x) / 2, z = (s.box.min.z + s.box.max.z) / 2; if (x < b.min.x - 0.4 || x > b.max.x + 0.4 || z < b.min.z - 0.4 || z > b.max.z + 0.4) return false; }      // spans several rooms or sits outside
    let hit = false, ok = false;
    for (const r of set_) { if (!s.rooms.has(r)) continue; hit = true; const side = s.rooms.get(r); if (!side || facing(side, view) <= (was ? DIP : RISE)) ok = true; else if (s.hung || WALLISH.test(s.role)) { ok = false; break; } }
    if (hit && ok && s.under) return !inFocus(s.under, set_, view, true);
    return hit && ok;
  }
  /** inner faces of a set of rooms (plan boxes of audit/r6_room_walls.json) */
  const boxes = new Map();
  function interior(set_) { const key = set_.join(); if (boxes.has(key)) return boxes.get(key); const b = new THREE.Box3(); for (const k of set_) for (const [x0, x1, z0, z1] of INNER[k][1]) { b.expandByPoint(new THREE.Vector3(x0, INNER[k][0], z0)); b.expandByPoint(new THREE.Vector3(x1, INNER[k][0] + 1, z1)); } boxes.set(key, b); return b; }
  return { interior, srcs, byName, meshes, add, merged, stack, set, update, inFocus, roomsOf, visible: (name) => { const s = byName.get(name); return !s || tgt[s.id] > 0.5; }, get busy() { return busy; }, tgt: (s) => tgt[s.id] > 0.5,
    bounds(test) { box.makeEmpty(); const pts = []; for (let i = 1; i < srcs.length; i++) if (test(srcs[i])) { const b = srcs[i].box; box.union(b); for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) pts.push(new THREE.Vector3(x, y, z)); } return { box: box.clone(), pts }; } };
}
