// shell_fixes.js — small corrections of family_home.glb at load time (no re-bake): runs before the shadow scene, the calibration and the merge.
import * as THREE from 'three';

const roofAt = (x) => 2.86 + 0.247 * (x + 6.2);      // underside of the west roof plane (measured on Roof_West_Plane)
/** moves vertices; vertical faces keep their stone size because their V (= 1 - height in metres) moves along */
function move(m, fn) {
  const g = (m.geometry = m.geometry.clone()), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, q = new THREE.Vector3(), i4 = m.matrixWorld.clone().invert();
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const y = q.y; fn(q); if (uv && Math.abs(n.getY(i)) < 0.5) uv.setY(i, uv.getY(i) - (q.y - y)); q.applyMatrix4(i4); p.setXYZ(i, q.x, q.y, q.z); }
  g.computeBoundingBox(); g.computeBoundingSphere();
}

/** z -> [u, v] of the lightmap texel 4 % below the top edge of the room side (+X) of a wall panel */
function edge(panel) {
  const g = panel.geometry.attributes, v = new THREE.Vector3(), k = [];
  for (let i = 0; i < g.position.count; i++) if (g.normal.getX(i) > 0.5) { v.fromBufferAttribute(g.position, i).applyMatrix4(panel.matrixWorld); k.push([v.y, v.z, g.uv1.getX(i), g.uv1.getY(i)]); }
  const ys = k.map((q) => q[0]), zs = k.map((q) => q[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const c = (hi, far) => { const l = k.filter((q) => q[0] > (y0 + y1) / 2 === hi && q[1] > (z0 + z1) / 2 === far); return [2, 3].map((a) => l.reduce((s, q) => s + q[a], 0) / l.length); }, C = [[c(false, false), c(false, true)], [c(true, false), c(true, true)]], mix = (a, b, t) => a.map((q, i) => q + (b[i] - q) * t);
  return (z) => { const t = Math.min(0.96, Math.max(0.04, (z - z0) / (z1 - z0))); return mix(mix(...C[0], t), mix(...C[1], t), 0.96); };
}

export function fixShell(root, manifest) {
  const at = (n) => root.getObjectByName(n);
  // terrace chimney (ref_12): the sandstone runs unbroken to the eave, and the dark stack above the roof is as wide as the stone below it
  const base = at('West_Outdoor_Fireplace_Base'), stack = at('West_Chimney_Stack');
  if (base && base.isMesh) move(base, (q) => { if (q.y > 2.45) q.y = roofAt(q.x) + 0.015; });
  // the stack used to start at 2.40 m: it showed as a dark block under the eave and stood 2 cm proud of the living-room wall beside the corten (black gap)
  if (stack && stack.isMesh) move(stack, (q) => { if (q.y < 2.5) q.y = roofAt(q.x) + 0.12; });
  root.traverse((o) => { if (o.isMesh && /^West_Chimney_/.test(o.name)) move(o, (q) => { q.z = -3.75 + (q.z + 3.75) * 1.4 / 1.2; }); });
  // wall strip between 2.46 m and the vault: an indoor face that was packed into the OUTDOOR atlas. Left and right of the chimney it continues the light of the
  // wall panel right below it: every vertex takes the texel at the top edge of that panel, at its own z.
  const strip = at('Roof_WestWall_Raise_In');
  if (strip && strip.isMesh && strip.geometry.attributes.uv1) {
    const south = strip.clone(); south.name = strip.name + '_S'; strip.parent.add(south);
    for (const [m, name, z0, z1] of [[strip, 'Wall_1NP_West_CreamPanel_N', -3.75, 1e3], [south, 'Wall_1NP_West_CreamPanel', -1e3, -3.75]]) {
      const panel = at(name); if (!panel || !panel.isMesh || !panel.geometry.attributes.uv1) continue;
      const top = edge(panel); m.updateMatrixWorld(true); move(m, (q) => { q.z = Math.min(z1, Math.max(z0, q.z)); });
      const p = m.geometry.attributes.position, c = m.geometry.attributes.uv1 = m.geometry.attributes.uv1.clone(), v = new THREE.Vector3();
      for (let i = 0; i < c.count; i++) c.setXY(i, ...top(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld).z));
      manifest[m.name] = manifest[panel.name];
    }
  }
  const wall = at('Wall_1NP_West_Ext_seg0'); if (!wall || !wall.isMesh) return;
  /** render sheet in front of a facade: outward normal along +-X or +-Z, world-scale UVs like the walls */
  const sheet = (name, w, h, x, y, z, yaw) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
    const m = new THREE.Mesh(g, wall.material); m.name = name; m.position.set(x, y, z); m.rotation.y = yaw; root.add(m); m.updateMatrixWorld(true);
  };
  // Facade segments touch edge to edge, and their hidden end faces (lit differently: they look up or sideways) flickered through every joint as pale dotted seams.
  // Each pair of touching segments gets a render strip over the shared edge: 9 mm proud, 4 cm to either side, only as long as both segments, so never across a window.
  const seg = []; root.traverse((o) => { if (o.isMesh && o.material.name === 'Plaster_Ext_Cream' && /^(Wall_[12]NP_|Garage_Wall_|Roof_WestWall_Raise)/.test(o.name)) { const b = new THREE.Box3().setFromObject(o), t = b.max.x - b.min.x < b.max.z - b.min.z ? 'x' : 'z', out = Math.abs(b.max[t]) > Math.abs(b.min[t]) ? 1 : -1; seg.push({ o, b, t, u: t === 'x' ? 'z' : 'x', out, face: out > 0 ? b.max[t] : b.min[t] }); } });
  const W = 0.04, PROUD = 0.009, yaw = (s) => (s.t === 'x' ? s.out * Math.PI / 2 : s.out > 0 ? 0 : Math.PI);
  for (const A of seg) for (const B of seg) {   // A below / before B
    if (A === B || A.t !== B.t || A.out !== B.out || Math.abs(A.face - B.face) > 0.01) continue;
    for (const [k, l] of [['y', A.u], [A.u, 'y']]) {
      const j = A.b.max[k], lo = Math.max(A.b.min[l], B.b.min[l]), hi = Math.min(A.b.max[l], B.b.max[l]); if (Math.abs(j - B.b.min[k]) > 0.01 || hi - lo < 0.05) continue;
      const m = { y: 0, [k]: j, [l]: (lo + hi) / 2, [A.t]: A.face + A.out * PROUD }, host = k === 'y' ? B : A; sheet(`${host.o.name}_joint`, k === 'y' ? hi - lo : 2 * W, k === 'y' ? 2 * W : hi - lo, m.x, m.y, m.z, yaw(A));
    }
  }
  // south-west corner: the inner skin of the south wall reached the outside and showed as a pale strip beside the terrace chimney; it gets a render sheet in front
  const skin = at('Wall_1NP_South_Lower_seg0_In');
  if (skin && skin.isMesh) { const b = new THREE.Box3().setFromObject(skin), h = roofAt(-5.68) + 0.01 - b.min.y; sheet('Wall_1NP_West_Ext_corner', b.max.z - b.min.z + 0.02, h, -5.690, b.min.y + h / 2, (b.min.z + b.max.z) / 2, -Math.PI / 2); }
}
