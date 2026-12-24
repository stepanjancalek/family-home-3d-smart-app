// mirrors.js — three real planar mirrors (THREE.Reflector) at the exact transforms of audit/r5_stage_a_handoff.json. A reflector only runs while its floor is
// shown, the camera is within 14 m and in front of the glass; otherwise the cheap metallic quad of the GLB stands in (zero cost outdoors).
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { MIRRORS } from './handoff_r6.js';
import { LIGHT } from './materials.js';

const SHADER = {
  name: 'PlanarMirror', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec2 vQ;
    #include <clipping_planes_pars_vertex>
    void main() { vUv = textureMatrix * vec4(position, 1.0); vQ = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <clipping_planes_vertex>
    }`,
  // silvered glass: neutral tint, darkened 4 mm ground edge
  fragmentShader: `uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; varying vec2 vQ;
    #include <clipping_planes_pars_fragment>
    void main() {
      #include <clipping_planes_fragment>
      vec2 e = min(vQ, 1.0 - vQ); float edge = smoothstep(0.0, 0.008, min(e.x, e.y));
      gl_FragColor = vec4(texture2DProj(tDiffuse, vUv).rgb * color * mix(0.6, 0.94, edge), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
export const MAX_DIST = 14;

export function createMirrors({ cutaway, low = false }) {
  let busy = false, renders = 0, frame = 0; const hide = [], items = [], G = cutaway.groups;
  // what a mirror on this storey can never show
  const skip = { '1NP': [G.garFurn, G.kutFurn, G.skFurn, G.sk, G.skRoof, G.skStair, G.balcony, G.f1small, G.exterior], '2NP': [G.garage, G.f1, G.garFurn, G.kut, G.skFurn, G.sk, G.skRoof, G.skStair, G.patioDoors, G.exterior] };
  for (const q of cutaway.mirrorQuads) {
    const d = MIRRORS[q.name]; if (!d) continue;
    const tw = 1280, th = 1024, k = low ? 0.5 : 1;                        // the target holds the whole camera view, not just the glass: view-sized, or the reflection turns blocky
    const r = new Reflector(new THREE.PlaneGeometry(d.width, d.height), { color: new THREE.Color(d.tint), textureWidth: tw * k, textureHeight: th * k, clipBias: 0.001, shader: SHADER, multisample: low ? 0 : 4 });
    const n = new THREE.Vector3(...d.normal), c = new THREE.Vector3(...d.center);
    r.name = q.name + '_Reflector'; r.position.copy(c).addScaledVector(n, 0.002); r.rotation.y = Math.atan2(n.x, n.z); r.visible = false;
    if (q.cut) { r.material.clipping = true; r.material.clippingPlanes = [q.cut.plane]; }
    r.userData.floor = q.name === 'Mirror_Bathroom' ? '2NP' : '1NP'; const orig = r.onBeforeRender;
    r.onBeforeRender = (...a) => {                       // no mirror-in-mirror recursion; grass, spray and pins are skipped in the reflection
      if (busy) return; const cam = a[2], key = cam.matrixWorld.elements.map((q) => q.toFixed(4)).join() + cam.fov; if (key === r.userData.key && frame - r.userData.at < 8) return;      // still camera: refresh every 8th frame
      r.userData.key = key; r.userData.at = frame; busy = true; const off = [...hide, ...skip[r.userData.floor]], was = off.map((o) => o.visible); off.forEach((o) => { o.visible = false; });
      orig.apply(r, a); off.forEach((o, i) => { o.visible = was[i]; }); busy = false; renders++;
    };
    q.parent.add(r); items.push({ name: q.name, r, quad: q.mesh, n, c, parent: q.parent, floor: q.name === 'Mirror_Bathroom' ? '2NP' : '1NP', cut: q.cut, active: false });
  }
  const v = new THREE.Vector3();
  function update(camera, enabled = true) {
    frame++; for (const m of items) { const q = m.quad.material; if (q.emissive) { q.emissive.setHex(0xdfe6ea); q.emissiveIntensity = cutaway.room ? 0.55 * LIGHT.uFocSide.value.g : 0; } }        // in the opened room a mirror would show the empty table: it takes a plain silver sheen
    for (const m of items) {
      v.subVectors(camera.position, m.c);
      const on = enabled && cutaway.shown(m.parent) && cutaway.focus.visible(m.name) && !(cutaway.floor === '2NP' && m.floor === '1NP') && v.length() < (cutaway.room ? 0 : MAX_DIST) && v.dot(m.n) > 0.01 && (!m.cut || m.cut.cur > m.c.y || cutaway.room);
      if (on !== m.active) { m.active = on; m.r.visible = on; m.quad.visible = !on; }
    }
  }
  return { items, update, hideInReflection: (o) => hide.push(o), get renders() { return renders; }, state: () => items.map((m) => ({ name: m.name, floor: m.floor, active: m.active, center: m.c.toArray(), normal: m.n.toArray() })) };
}
