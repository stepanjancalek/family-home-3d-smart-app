// shell_fixes.js — small corrections of family_home.glb at load time (no re-bake): runs before the shadow scene, the calibration and the merge.
import * as THREE from 'three';

const roofAt = (x) => 2.86 + 0.247 * (x + 6.2);      // underside of the west roof plane (measured on Roof_West_Plane)
/** moves vertices; vertical faces keep their stone size because their V (= 1 - height in metres) moves along */
function move(m, fn, stone = true) {
  const g = (m.geometry = m.geometry.clone()), p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, q = new THREE.Vector3(), i4 = m.matrixWorld.clone().invert();
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); const y = q.y; fn(q); if (stone && uv && Math.abs(n.getY(i)) < 0.5) uv.setY(i, uv.getY(i) - (q.y - y)); q.applyMatrix4(i4); p.setXYZ(i, q.x, q.y, q.z); }
  g.computeBoundingBox(); g.computeBoundingSphere();
}

/** cuts a mesh in two by the X of its triangles: the part beyond x becomes its own object '<name>_east' */
function splitX(m, x) {
  const g = m.geometry, p = g.attributes.position, ix = [...g.index.array], v = new THREE.Vector3(), a = [], b = []; for (let t = 0; t < ix.length; t += 3) { let c = 0; for (let k = 0; k < 3; k++) c += v.fromBufferAttribute(p, ix[t + k]).applyMatrix4(m.matrixWorld).x / 3; (c > x ? b : a).push(ix[t], ix[t + 1], ix[t + 2]); }
  if (!a.length || !b.length) return; const e = m.clone(); e.geometry = g.clone(); e.geometry.setIndex(b); e.name = m.name + '_east'; m.geometry = g.clone(); m.geometry.setIndex(a); m.parent.add(e); e.updateMatrixWorld(true);
}

/** moves the triangles that match into their own object '<name><suffix>' */
function split(m, test, suffix, extras = {}) {
  const g = m.geometry, p = g.attributes.position, ix = [...g.index.array], v = new THREE.Vector3(), c = new THREE.Vector3(), a = [], b = []; for (let t = 0; t < ix.length; t += 3) { c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(p, ix[t + k]).applyMatrix4(m.matrixWorld)); (test(c.divideScalar(3)) ? b : a).push(ix[t], ix[t + 1], ix[t + 2]); }
  if (!a.length || !b.length) return null; const e = m.clone(); e.geometry = g.clone(); e.geometry.setIndex(b); e.name = m.name + suffix; e.userData = { ...m.userData, ...extras }; m.geometry = g.clone(); m.geometry.setIndex(a); m.parent.add(e); e.updateMatrixWorld(true); return e;
}
/** scales a mesh about a point of its own box: at = [x, y, z] in 0..1 */
function shrink(m, sx, sy, sz, at = [0.5, 0.5, 0.5]) { const b = new THREE.Box3().setFromObject(m), o = ['x', 'y', 'z'].map((k, i) => b.min[k] + (b.max[k] - b.min[k]) * at[i]); move(m, (q) => { q.x = o[0] + (q.x - o[0]) * sx; q.y = o[1] + (q.y - o[1]) * sy; q.z = o[2] + (q.z - o[2]) * sz; }, false); }

/** black and white canvas on the red wall (ref_18): an abstract soft-focus picture, no portrait of a real person in a public app */
function canvasPicture() {
  const c = document.createElement('canvas'); c.width = 768; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#8d8d8b'; g.fillRect(0, 0, 768, 512); let s = 11; const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  for (let i = 0; i < 60; i++) { const x = r() * 768, y = r() * 512, q = 60 + r() * 190, k = g.createRadialGradient(x, y, 0, x, y, q), d = r() < 0.5 ? '20,20,22' : '238,238,234'; k.addColorStop(0, `rgba(${d},${0.10 + r() * 0.22})`); k.addColorStop(1, `rgba(${d},0)`); g.fillStyle = k; g.fillRect(0, 0, 768, 512); }
  for (let i = 0; i < 46; i++) { g.strokeStyle = r() < 0.6 ? `rgba(18,18,20,${0.12 + r() * 0.4})` : `rgba(245,245,240,${0.10 + r() * 0.3})`; g.lineWidth = 1 + r() * 7; const y = 90 + r() * 330; g.beginPath(); g.moveTo(-20, y + r() * 90); g.bezierCurveTo(190, y - 80 * r(), 420, y + 120 * r(), 790, y - 60 + r() * 150); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

export function fixShell(root, manifest) {
  const each = (re, fn) => { const l = []; root.traverse((o) => { if (o.isMesh && re.test(o.name)) l.push(o); }); l.forEach(fn); };
  // recessed ceiling spots of the living room go with the ceiling when the room is opened; the drum lamp keeps its cord and canopy
  each(/^Light_Living_Ceiling/, (m) => split(m, (c) => c.y > 2.9 && Math.hypot(c.x + 2.4, c.z + 3.4) > 0.4, '_Spots', { r6_host: 'ceiling' }));
  each(/^Kitchen_East_Seam\d/, (m) => shrink(m, 1, 1, 0.3)); each(/^Kitchen_East_Seam_Pantry/, (m) => shrink(m, 1, 0.4, 1));       // hairline gaps between the tall doors (ref_28)
  each(/^(Bath|Master)_Door_Leaf$/, (m) => { const b = new THREE.Box3().setFromObject(m), x = b.max.x - b.min.x < b.max.z - b.min.z; shrink(m, x ? 0.86 : 1, 1, x ? 1 : 0.86); });       // the leaf lay in one plane with its frame
  // gallery (ref_18, IMG_5227, IMG_5228): the garden wall is cream, the recessed wall beside the piano is red, with a canvas above a low white shelf
  const red = root.getObjectByName('Mezz_Red_Accent_Wall_seg0'), cream = root.getObjectByName('Wall_1NP_West_CreamPanel') || (() => { let c = null; root.traverse((o) => { if (!c && o.isMesh && o.material.name === 'Wall_Warm_Cream') c = o; }); return c; })();
  if (red && cream) {
    const paint = red.material; each(/^Mezz_Red_Accent_Wall_/, (m) => { m.material = cream.material; });
    const quad = (name, w, h, x, y, z, mat, role) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), u = q.geometry.attributes.uv; if (role === 'wall_finish') for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w, u.getY(i) * h); q.name = name; q.position.set(x, y, z); q.rotation.y = -Math.PI / 2; q.userData = { r6_role: role, r6_floor: '2NP', r6_rooms: 'mezzanine:E' }; root.add(q); q.updateMatrixWorld(true); return q; };
    quad('Mezz_Red_Accent_Wall_E', 1.71, 2.40, 2.374, 2.70, -4.335, paint, 'wall_finish'); quad('Mezz_Red_Accent_Wall_E_Canvas', 1.20, 0.80, 2.350, 3.02, -4.36, new THREE.MeshStandardMaterial({ name: 'Art_Gallery_Canvas', map: canvasPicture(), roughness: 0.75, metalness: 0 }), 'attached');
    each(/^Mezz_Bookshelf_/, (m) => { const y0 = 1.5; move(m, (q) => { q.y = y0 + (q.y - y0) * 0.5; }, false); });
  }
  // plinth and seams of the tall cupboards on the east side go with that wall when the kitchen is shown alone
  for (const n of ['Kitchen_Carcass_Seam_Dark', 'Kitchen_Carcass_Kitchen_Handle_Aluminium', 'Kitchen_Carcass_Kitchen_Lower_Wood']) { const m = root.getObjectByName(n); if (m && m.isMesh) { splitX(m, -4.0); if (manifest[n]) manifest[n + '_east'] = manifest[n]; } }
  const at = (n) => root.getObjectByName(n);
  // terrace chimney (ref_12): the sandstone runs unbroken to the eave, and the dark stack above the roof is as wide as the stone below it
  const base = at('West_Outdoor_Fireplace_Base'), stack = at('West_Chimney_Stack');
  if (base && base.isMesh) move(base, (q) => { if (q.y > 2.45) q.y = roofAt(q.x) + 0.015; });
  // the stack used to start at 2.40 m: it showed as a dark block under the eave and stood 2 cm proud of the living-room wall beside the corten (black gap)
  if (stack && stack.isMesh) move(stack, (q) => { if (q.y < 2.5) q.y = roofAt(q.x) + 0.12; });
  root.traverse((o) => { if (o.isMesh && /^West_Chimney_/.test(o.name)) move(o, (q) => { q.z = -3.75 + (q.z + 3.75) * 1.4 / 1.2; }); });
  let wall = null; root.traverse((o) => { if (!wall && o.isMesh && /^Wall_1NP_West_Ext_seg0/.test(o.name) && o.material.name === 'Plaster_Ext_Cream') wall = o; }); if (!wall) return;
  /** render sheet in front of a facade: outward normal along +-X or +-Z, world-scale UVs like the walls */
  const sheet = (name, w, h, x, y, z, yaw) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h);
    const m = new THREE.Mesh(g, wall.material); m.name = name; m.userData = { r6_role: 'exterior' }; m.position.set(x, y, z); m.rotation.y = yaw; root.add(m); m.updateMatrixWorld(true);
  };
  // corners of the west facade: the indoor skin of the end walls reaches the outside there and shows as a pale strip; each one gets a render sheet in front
  const skins = []; root.traverse((o) => { if (o.isMesh && o.userData.r6_role === 'wall' && /^Wall_1NP_(South|North)\w*_In/.test(o.name) && o.material.name !== 'Plaster_Ext_Cream') { const b = new THREE.Box3().setFromObject(o); if (b.min.x < -5.6) skins.push(b); } });
  for (const b of skins) { const top = Math.min(b.max.y, roofAt(-5.68) + 0.01), h = top - b.min.y; if (h > 0.05) sheet('Wall_1NP_West_Ext_corner', b.max.z - b.min.z + 0.02, h, -5.692, b.min.y + h / 2, (b.min.z + b.max.z) / 2, -Math.PI / 2); }
}
