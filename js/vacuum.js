// vacuum.js — Roborock Qrevo 2 Pro: leaves the dock, cleans the ground floor in parallel lanes around the real furniture footprints (layout.js), returns and
// reverses into the dock. Routes come from a 10 cm occupancy grid, so the robot never drives through furniture or walls.
import * as THREE from 'three';
import { OBSTACLES } from './layout.js';
import { DOCK } from './handoff_r6.js';

const C = 0.1, X0 = -5.5, Z0 = -5.3, NX = 56, NZ = 112, RADIUS = 0.19, LANE = 0.3, SPEED = 0.42;
// floor area of the 1NP the robot reaches: great room, kitchen aisle, hall behind the glass door [x0, x1, z0, z1]
const FLOOR = [[-5.42, -0.12, -5.22, 2.86], [-4.95, -3.66, 2.80, 5.20], [-1.30, -0.10, 2.80, 5.60], [-2.88, -0.10, 3.48, 4.78]];
const WALLS = [[-2.63, -2.01, -1.46, -0.98], [-2.63, -2.01, 1.38, 1.86], [-0.94, 0, -4.12, -1.36], [-3.14, -1.36, 2.84, 3.05]];     // pillars, floating stair, hall wall
const ENTRY = { x: -4.50, z: DOCK[1] };                                        // point in front of the dock

export function createVacuum(ctx, body) {
  const free = new Uint8Array(NX * NZ), obs = [...Object.values(OBSTACLES['1NP']), ...WALLS], id = (i, j) => j * NX + i, X = (i) => X0 + (i + 0.5) * C, Z = (j) => Z0 + (j + 0.5) * C;
  const hit = (r, x, z) => { const dx = Math.max(r[0] - x, 0, x - r[1]), dz = Math.max(r[2] - z, 0, z - r[3]); return Math.hypot(dx, dz) < RADIUS; };
  const onFloor = (x, z) => FLOOR.some((r) => x >= r[0] && x <= r[1] && z >= r[2] && z <= r[3]);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X(i), z = Z(j); let ok = onFloor(x, z); for (let a = 0; ok && a < 8; a++) ok = onFloor(x + Math.cos(a * 0.785) * (RADIUS - 0.02), z + Math.sin(a * 0.785) * (RADIUS - 0.02));
    free[id(i, j)] = ok && !obs.some((r) => hit(r, x, z)) ? 1 : 0;
  }
  const cell = (x, z) => [Math.floor((x - X0) / C), Math.floor((z - Z0) / C)];
  // keep only what is reachable from the dock
  { const seen = new Uint8Array(NX * NZ), [a, b] = cell(ENTRY.x, ENTRY.z), q = [[a, b]]; seen[id(a, b)] = 1; while (q.length) { const [i, j] = q.pop(); for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const m = i + u, n = j + v; if (m >= 0 && n >= 0 && m < NX && n < NZ && free[id(m, n)] && !seen[id(m, n)]) { seen[id(m, n)] = 1; q.push([m, n]); } } } free.set(seen); }
  function route(x0, z0, x1, z1) {   // breadth-first, 8 neighbours, no corner cutting
    const [a, b] = cell(x0, z0), [c, d] = cell(x1, z1), from = new Int32Array(NX * NZ).fill(-1), q = [id(a, b)]; from[q[0]] = q[0]; const goal = id(c, d);
    for (let h = 0; h < q.length; h++) { const k = q[h]; if (k === goal) break; const i = k % NX, j = (k / NX) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const m = i + u, n = j + v, e = id(m, n); if (m < 0 || n < 0 || m >= NX || n >= NZ || !free[e] || from[e] >= 0 || (u && v && !(free[id(i, n)] && free[id(m, j)]))) continue; from[e] = k; q.push(e); } }
    if (from[goal] < 0) return [];
    const p = []; for (let k = goal; k !== from[k]; k = from[k]) p.push([X(k % NX), Z((k / NX) | 0)]); return p.reverse();
  }
  function plan() {   // parallel lanes along Z, nearest lane end next
    const segs = [], step = Math.round(LANE / C);
    for (let i = 1; i < NX; i += step) { let s = -1; for (let j = 0; j <= NZ; j++) { const f = j < NZ && free[id(i, j)]; if (f && s < 0) s = j; if (!f && s >= 0) { if (j - s >= 3) segs.push([i, s, j - 1]); s = -1; } } }
    const path = []; let cx = ENTRY.x, cz = ENTRY.z;
    while (segs.length) {
      let bi = 0, bd = 1e9, rev = false; segs.forEach(([i, a, b], k) => { for (const [e, r] of [[a, false], [b, true]]) { const d = Math.abs(X(i) - cx) * 1.4 + Math.abs(Z(e) - cz); if (d < bd) { bd = d; bi = k; rev = r; } } });
      const [i, a, b] = segs.splice(bi, 1)[0], s = rev ? b : a, e = rev ? a : b, r = route(cx, cz, X(i), Z(s)); if (!r.length && Math.hypot(X(i) - cx, Z(s) - cz) > 0.15) continue;
      path.push(...r, [X(i), Z(e)]); cx = X(i); cz = Z(e);
    }
    return path;
  }
  // cleaned lanes: a faint fresh strip on the floor behind the robot
  const MAXS = 1600, tp = new Float32Array(MAXS * 12), tg = new THREE.BufferGeometry(), ti = new Uint32Array(MAXS * 6); for (let i = 0; i < MAXS; i++) ti.set([0, 1, 2, 2, 1, 3].map((k) => k + i * 4), i * 6);
  tg.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage)); tg.setIndex(new THREE.BufferAttribute(ti, 1)); tg.setDrawRange(0, 0);
  const trail = new THREE.Mesh(tg, new THREE.MeshBasicMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.075, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); trail.frustumCulled = false; trail.name = 'VacuumTrail'; trail.renderOrder = 6; ctx.cutaway.roomGroup(ctx.cutaway.groups.f1, 'living').add(trail);
  let segN = 0; const strip = (x0, z0, x1, z1) => { const d = Math.hypot(x1 - x0, z1 - z0) || 1, nx = (-(z1 - z0) / d) * 0.145, nz = ((x1 - x0) / d) * 0.145, o = (segN % MAXS) * 12, y = 0.021; tp.set([x0 - nx, y, z0 - nz, x0 + nx, y, z0 + nz, x1 - nx, y, z1 - nz, x1 + nx, y, z1 + nz], o); segN++; tg.attributes.position.needsUpdate = true; tg.setDrawRange(0, Math.min(segN, MAXS) * 6); };

  const S = { phase: 'docked', x: DOCK[0], z: DOCK[1], yaw: 0, area: 0, battery: 100, progress: 0, total: 1, wash: 0 };
  let path = [], lastX = 0, lastZ = 0, after = null, dist = 0; const listeners = [];
  const y0 = body ? body.y : 0; const rug = [-3.7, -1.3, -4.7, -2.1];
  const setPhase = (p) => { S.phase = p; listeners.forEach((f) => f(p)); };
  const turn = (want, dt, rate = 3.4) => { let d = want - S.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const st = Math.min(Math.abs(d), rate * dt); S.yaw = Math.atan2(Math.sin(S.yaw + Math.sign(d) * st), Math.cos(S.yaw + Math.sign(d) * st)); return Math.abs(d) < 0.03; };
  const drive = (dt, sp) => {      // follow the path: turn on the spot, then go
    let left = sp * dt; while (path.length && left > 0) {
      const [tx, tz] = path[0], dx = tx - S.x, dz = tz - S.z, d = Math.hypot(dx, dz); if (d < 0.012) { path.shift(); S.progress++; continue; }
      const want = Math.atan2(-dz, dx); let da = want - S.yaw; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > 0.35) { turn(want, dt); return true; } turn(want, dt, 6);
      const st = Math.min(d, left); S.x += (dx / d) * st; S.z += (dz / d) * st; left -= st; dist += st; if (st === d) { path.shift(); S.progress++; }
    } return path.length > 0;
  };
  function start() { if (S.phase === 'cleaning' || S.phase === 'undocking') return; if (S.phase === 'paused') { setPhase('cleaning'); return; } if (S.phase === 'docked' || S.phase === 'washing') { S.area = 0; dist = 0; segN = 0; tg.setDrawRange(0, 0); path = []; setPhase('undocking'); } else { path = plan(); S.progress = 0; S.total = path.length; setPhase('cleaning'); } }
  function pause() { if (S.phase === 'cleaning') setPhase('paused'); }
  function home(then = null) { after = then; if (S.phase === 'docked') { if (then) { S.wash = 6; setPhase('washing'); } return; } if (S.phase === 'undocking') { path = []; setPhase('docking'); return; } path = [...route(S.x, S.z, ENTRY.x, ENTRY.z), [ENTRY.x, ENTRY.z]]; setPhase('returning'); }
  let night = 0;
  function update(dt) {
    if (!body) return;
    switch (S.phase) {
      case 'undocking': S.x = Math.min(ENTRY.x, S.x + 0.16 * dt); S.z = DOCK[1]; turn(0, dt); if (S.x >= ENTRY.x - 1e-4) { path = plan(); S.progress = 0; S.total = Math.max(1, path.length); lastX = S.x; lastZ = S.z; setPhase('cleaning'); } break;
      case 'cleaning': { const more = drive(dt, SPEED); if (Math.hypot(S.x - lastX, S.z - lastZ) > 0.12) { strip(lastX, lastZ, S.x, S.z); lastX = S.x; lastZ = S.z; } S.area = dist * LANE; S.battery = Math.max(15, 100 - dist * 0.16); if (!more) home(); break; }
      case 'returning': if (!drive(dt, SPEED * 1.15)) setPhase('docking'); break;
      case 'docking': if (turn(0, dt)) { S.x = Math.max(DOCK[0], S.x - 0.12 * dt); S.z += (DOCK[1] - S.z) * Math.min(1, dt * 3); if (S.x <= DOCK[0] + 1e-4) { S.wash = 7; setPhase('washing'); } } break;
      case 'washing': S.wash -= dt; if (S.wash <= 0) { after = null; setPhase('docked'); } break;
      case 'docked': S.battery = Math.min(100, S.battery + dt * 1.5); break;
    }
    const r = S.x > rug[0] && S.x < rug[1] && S.z > rug[2] && S.z < rug[3], ramp = S.phase === 'docked' || S.phase === 'washing' ? 0 : -y0 + 0.003 + (r ? 0.016 : 0) + Math.max(0, 1 - (S.x + 5.03) / 0.35) * (S.z < -4.8 ? y0 : 0);
    body.group.position.set(S.x, y0 + ramp, S.z); body.group.rotation.y = S.yaw; trail.visible = segN > 0 && S.phase !== 'docked'; trail.material.color.setHex(0x9fd4ff).multiplyScalar(1 - 0.72 * night);
  }
  return { setNight: (v) => { night = v; }, state: S, start, pause, home, update, on: (f) => listeners.push(f), plan, freeAt: (x, z) => { const [i, j] = cell(x, z); return !!free[id(i, j)]; }, get active() { return !['docked', 'washing'].includes(S.phase); } };
}
