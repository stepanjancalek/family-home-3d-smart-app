// sky.js — physical THREE.Sky with twilight glow, stars and soft clouds, a PMREM environment that follows it, rolling Wallachian hills and a
// billboard forest whose impostors are rendered at start-up from the scanned trees of family_home.glb (one draw call for the whole horizon).
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { terrainY, LIDAR_RECT } from './terrain.js';

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hn = (x, z) => 0.5 + 0.5 * (0.55 * Math.sin(x * 0.021 + 1.3) * Math.cos(z * 0.017 - 0.4) + 0.3 * Math.sin(x * 0.047 - z * 0.039 + 2.0) + 0.15 * Math.sin(z * 0.083 + x * 0.061));
function hillH(x, z) {
  const r = Math.hypot(x, z), lawn = -1.3 + 2.95 * smooth(-8, -17, z);
  const garden = smooth(-26, -70, z) * 15 * smooth(0.2, 0.85, -z / Math.max(r, 1));                  // the hillside right behind the garden (IMG_5354)
  return lawn + (r > 24 ? garden + smooth(28, 80, r) * (1.5 + 7 * hn(x, z)) + smooth(90, 230, r) * (12 + 30 * hn(x + 40, z - 70)) : 0);
}
/** real ground: exact LiDAR height inside the measured plot, blended into the hills beyond it */
export function groundY(x, z) {
  const R = LIDAR_RECT, ex = Math.min(R.x1, Math.max(R.x0, x)), ez = Math.min(R.z1, Math.max(R.z0, z)), d = Math.hypot(x - ex, z - ez), edge = terrainY(ex, ez);
  return d <= 0 ? edge : edge + (hillH(x, z) - edge) * smooth(0, 30, d);
}

export function createSky({ scene, renderer }) {
  // ------------------------------------------------------------------ dome
  const sky = new Sky(); sky.scale.setScalar(300); sky.name = 'SkyDome'; sky.frustumCulled = false; sky.renderOrder = -10;
  const m = sky.material, U = m.uniforms;
  Object.assign(U, { uNight: { value: 0 }, uGlow: { value: 0 }, uGlowCol: { value: new THREE.Color(0xff8648) }, uSunFlat: { value: new THREE.Vector3(0, 0, 1) }, uCloud: { value: 0.25 }, uHaze: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) } });
  const tail = 'gl_FragColor = vec4( retColor, 1.0 );';
  if (!m.fragmentShader.includes(tail)) throw new Error('sky: shader marker not found');
  m.fragmentShader = m.fragmentShader.replace('void main() {', `uniform float uNight, uGlow, uCloud, uHaze; uniform vec3 uGlowCol, uSunFlat, uSunCol, uSunDir;
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ return 0.52 * vn(p) + 0.27 * vn(p * 2.1 + 7.3) + 0.14 * vn(p * 4.3 + 3.1) + 0.07 * vn(p * 8.7); }
    void main() {`).replace(tail, `
    float h = direction.y, up01 = smoothstep(0.0, 0.7, h);
    vec3 c = retColor / (1.0 + 0.34 * max(retColor.r, max(retColor.g, retColor.b)));        // keep the horizon below the bloom threshold and off the ACES shoulder
    c = min(c * vec3(0.82, 0.9, 1.02), vec3(0.92));
    vec3 nightC = mix(vec3(0.030, 0.052, 0.105), vec3(0.006, 0.014, 0.040), smoothstep(0.0, 0.55, h));
    c = mix(c, nightC, uNight);
    vec2 dh = normalize(direction.xz + 1e-5); float az = dot(dh, uSunFlat.xz) * 0.5 + 0.5, band = exp(-max(h, 0.0) * 6.5);
    c += uGlow * uGlowCol * band * (0.06 + 0.50 * pow(max(az, 0.0), 3.0));                              // afterglow over the set sun
    c += uGlow * vec3(0.20, 0.17, 0.26) * 0.14 * exp(-abs(h - 0.13) * 9.0) * pow(max(1.0 - az, 0.0), 2.0);  // belt of Venus opposite
    float sd = max(dot(direction, uSunDir), 0.0);
    c = mix(c, vec3(0.80, 0.60, 0.40) * (0.75 + 0.55 * pow(az, 2.0)), uHaze * 0.80 * exp(-max(h, 0.0) * 3.4));                 // golden hour: cream and amber above the horizon
    c += uSunCol * uHaze * (0.55 * pow(sd, 18.0) + 1.6 * pow(sd, 220.0) + 9.0 * smoothstep(0.99975, 0.99988, sd));
    if (h > 0.01) {
      vec2 q = direction.xz / (h + 0.16); float cl = smoothstep(0.62 - 0.42 * uCloud, 0.98 - 0.30 * uCloud, fbm(q * 1.15 + 4.0)) * smoothstep(0.01, 0.16, h) * (0.35 + 0.65 * uCloud);
      vec3 cc = mix(vec3(0.80, 0.82, 0.85), uSunCol * 0.86, 0.35) * mix(1.0, 0.10, uNight) + uGlow * uGlowCol * 0.22 * pow(max(az, 0.0), 2.0);
      c = mix(c, cc, cl * 0.8);
      vec2 sp = vec2(atan(direction.z, direction.x) * 60.0, asin(clamp(h, -1.0, 1.0)) * 60.0), id = floor(sp), fp = fract(sp) - 0.5; float r = h21(id);
      c += vec3(0.85, 0.9, 1.0) * step(0.972, r) * smoothstep(0.085, 0.01, length(fp - 0.3 * (vec2(h21(id + 3.1), h21(id + 5.7)) - 0.5))) * (0.3 + 0.7 * h21(id + 9.2)) * uNight * uNight * (1.0 - cl) * smoothstep(0.04, 0.3, h);
    }
    gl_FragColor = vec4( c, 1.0 );`);
  scene.add(sky);

  // ------------------------------------------------------------------ PMREM environment, re-rendered when the sun has visibly moved
  const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
  const dome = new THREE.Mesh(sky.geometry, m); dome.scale.setScalar(80); dome.frustumCulled = false; envScene.add(dome);
  const envGround = new THREE.Mesh(new THREE.CircleGeometry(70, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x6b7550 })); envGround.position.y = -1.2; envScene.add(envGround);
  let envRT = null, envKey = 1e9;
  function updateEnv(e, force) {
    const key = e.el * 1.0 + e.night * 30 + U.uCloud.value * 20;
    if (!force && Math.abs(key - envKey) < 2.5) return null;
    envKey = key;
    envGround.material.color.copy(e.gnd).multiplyScalar(0.8 + 1.6 * (1 - e.night));
    const rt = pmrem.fromScene(envScene, 0, 0.1, 200); if (envRT) envRT.dispose(); envRT = rt;
    return rt.texture;
  }
  function set(e, cloud = 0.2) {
    U.turbidity.value = 2.2 + 5 * (1 - smooth(0, 18, e.el)); U.rayleigh.value = 1.1 + 1.5 * (1 - smooth(0, 16, e.el)); U.mieCoefficient.value = 0.0042; U.mieDirectionalG.value = 0.82;
    U.sunPosition.value.copy(e.dir).multiplyScalar(1000);
    U.uNight.value = smooth(1, -8, e.el); U.uGlow.value = smooth(8, 0, e.el) * smooth(-11, -2, e.el); U.uCloud.value = cloud; U.uSunCol.value.copy(e.sun);
    U.uSunFlat.value.set(e.dir.x, 0, e.dir.z).normalize(); U.uHaze.value = e.haze; U.uSunDir.value.copy(e.dir);
  }

  // indoor reflections: a plain warm room with one tall window and a soft ceiling panel (no photographic studio, no softboxes in the glass)
  function roomEnv() {
    const s = new THREE.Scene(), box = (w, h, d, x, y, z, c, side = THREE.FrontSide) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c, side })); q.position.set(x, y, z); s.add(q); return q; };
    const shell = box(9, 4, 9, 0, 1, 0, 0xffffff, THREE.BackSide); shell.material = [0x9b9186, 0x9b9186, 0xb5ada1, 0x7a7168, 0x968c80, 0xa0968a].map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide }));
    box(0.1, 2.3, 2.8, -4.4, 1.1, 0.4, 0xffffff).material.color.setRGB(2.6, 2.75, 2.9); box(1.6, 2.2, 0.1, 1.2, 1.1, -4.4, 0xffffff).material.color.setRGB(1.5, 1.6, 1.7); box(2.6, 0.05, 0.5, 0, 2.95, 0, 0xffffff).material.color.setRGB(1.5, 1.35, 1.1);
    const t = pmrem.fromScene(s, 0.035, 0.1, 30).texture; s.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); return t;
  }

  // ------------------------------------------------------------------ hills
  function buildHills(grassTex) {
    const A = 96, R = 30, r0 = 10, r1 = 250, pos = [], col = [], uv = [], idx = [], deep = [];     // deep = well inside the plot: the GLB terrain is the only ground there
    const lo = new THREE.Color(0x5f7a3c), hi = new THREE.Color(0x8d9a58), dk = new THREE.Color(0x46602f), c = new THREE.Color(), L = LIDAR_RECT;
    for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) {
      const r = r0 + (r1 - r0) * Math.pow(j / R, 1.7), a = (i / A) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
      const inside = x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1, y = groundY(x, z) - (inside ? 0.7 : 0);
      pos.push(x, y, z); uv.push(x * 0.12, z * 0.12); deep.push(x > L.x0 + 1.5 && x < L.x1 - 1.5 && z > L.z0 + 1.5 && z < L.z1 - 1.5);
      c.copy(dk).lerp(lo, hn(x * 1.7, z * 1.7)).lerp(hi, 0.7 * hn(z * 2.3 + 9, x * 2.1)); col.push(c.r, c.g, c.b);
    }
    for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b = a + A + 1; if (deep[a] && deep[a + 1] && deep[b] && deep[b + 1]) continue; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const h = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, map: grassTex || null, roughness: 1, side: THREE.DoubleSide })); if (grassTex) h.material.color.setRGB(1.5, 1.75, 3.2, THREE.LinearSRGBColorSpace);
    h.name = 'WallachianHills'; h.receiveShadow = false; h.frustumCulled = false; h.position.y = -0.04; return h;
  }

  // ------------------------------------------------------------------ forest: impostor atlas + camera-facing quads
  const forestU = { uAmb: { value: new THREE.Color(1, 1, 1) }, uSun: { value: new THREE.Color(0, 0, 0) }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uFog: { value: new THREE.Color(1, 1, 1) }, uFogR: { value: new THREE.Vector2(90, 330) }, map: { value: null } };
  function buildForest(protos) {   // protos: [[mesh, ...], ...] = parts of one tree each
    protos = protos.filter((p) => p.length); const N = protos.length; if (!N) return null;
    const S = 512, rt = new THREE.WebGLRenderTarget(S * N, S, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, type: THREE.HalfFloatType, samples: 4 });
    const old = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), ac = renderer.autoClear;
    renderer.setRenderTarget(rt); renderer.setClearColor(0x3a4a28, 0); renderer.clear(); renderer.autoClear = false;
    const aspect = [];
    protos.forEach((parts, k) => {
      const sc = new THREE.Scene(), box = new THREE.Box3(), sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(0.5, 1, 0.9); sc.add(new THREE.HemisphereLight(0xffffff, 0x707860, 2.1), sun);
      for (const p of parts) { p.updateWorldMatrix(true, false); const q = new THREE.Mesh(p.geometry, new THREE.MeshLambertMaterial({ map: p.material.map, color: p.material.color, alphaTest: p.material.alphaTest || 0, side: THREE.DoubleSide })); q.matrixAutoUpdate = false; q.matrix.copy(p.matrixWorld); sc.add(q); box.expandByObject(p, true); }
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), h = s.y, w = Math.max(s.x, s.z); aspect.push(w / h);
      const cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 0.1, w + 40); cam.position.set(c.x, c.y, box.max.z + 10); cam.lookAt(c.x, c.y, c.z);
      rt.viewport.set(k * S, 0, S, S); rt.scissor.set(k * S, 0, S, S); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(sc, cam);
      sc.traverse((o) => { if (o.isMesh) o.material.dispose(); });
    });
    rt.viewport.set(0, 0, S * N, S); rt.scissorTest = false; renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); renderer.autoClear = ac;
    forestU.map.value = rt.texture; rt.texture.anisotropy = 4;
    let sd = 7; const rnd = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; };
    const P = [], V = [];
    const put = (x, z, k, h) => { P.push(x, groundY(x, z) - 0.15, z, h); V.push(k / N, 1 / N, h * aspect[k], 0.78 + rnd() * 0.4); };
    const conifer = [], leafy = []; protos.forEach((p, k) => (p.leafy ? leafy : conifer).push(k)); if (!leafy.length) leafy.push(...conifer); if (!conifer.length) conifer.push(...leafy);
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    for (let i = 0; i < 9000 && P.length < 4 * 1900; i++) {
      const a = rnd() * 6.2832, r = 36 + 205 * Math.pow(rnd(), 0.72), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (x > -24 && x < 27 && z > -31 && z < 40) continue;
      const wood = hn(x * 2.2 + 31, z * 2.2 - 12), need = 0.62 - 0.34 * smooth(70, 170, r);                 // open meadows between the woods
      const valley = z > 0 && Math.abs(x) < 34 && r < 110; if (valley && rnd() > 0.06) continue;             // the street side stays an open valley
      if (z < -28 && z > -75 && Math.abs(x) < 45) { if (rnd() < 0.16) put(x, z, pick(leafy), 3.2 + rnd() * 2.2); continue; }   // orchard on the slope behind the garden
      if (wood < need && rnd() > 0.05) continue;
      const con = rnd() < 0.72; put(x, z, con ? pick(conifer) : pick(leafy), con ? 8 + rnd() * 9 : 5.5 + rnd() * 5);
    }
    for (let i = 0; i < 30; i++) { const s = i % 2 ? 1 : -1; put(s > 0 ? 24 + rnd() * 6 : -23.5 - rnd() * 6, -24 + rnd() * 46, pick(rnd() < 0.6 ? conifer : leafy), 4.5 + rnd() * 5); }   // neighbours' gardens
    const quad = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute('aVar', new THREE.InstancedBufferAttribute(new Float32Array(V), 4)); g.instanceCount = P.length / 4;
    const mat = new THREE.ShaderMaterial({ uniforms: forestU, side: THREE.DoubleSide, alphaToCoverage: true,
      vertexShader: `attribute vec4 aPos, aVar; varying vec2 vUv; varying float vD, vS, vH; uniform vec3 uSunDir;
        void main(){ vec2 d = normalize(cameraPosition.xz - aPos.xz), r = vec2(-d.y, d.x) * -1.0; vH = uv.y; float fl = fract(aPos.x * 7.7) > 0.5 ? 1.0 - uv.x : uv.x; vUv = vec2(aVar.x + fl * aVar.y, uv.y);
          vec3 w = vec3(aPos.x + r.x * position.x * aVar.z, aPos.y + position.y * aPos.w, aPos.z + r.y * position.x * aVar.z); vD = distance(w, cameraPosition);
          vS = aVar.w * (0.62 + 0.38 * dot(d, normalize(uSunDir.xz + 1e-4)) + 0.25 * (uv.x - 0.5) * 2.0 * dot(r, normalize(uSunDir.xz + 1e-4))); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 uAmb, uSun, uFog; uniform vec2 uFogR; varying vec2 vUv; varying float vD, vS, vH;
        void main(){ vec4 t = texture2D(map, vUv); float a = (t.a - 0.34) / max(fwidth(t.a), 0.0001) + 0.5; if (a <= 0.02) discard; vec3 c = t.rgb / max(t.a, 0.35);
          c *= (uAmb * (0.55 + 0.45 * vH) + uSun * max(vS, 0.12)); gl_FragColor = vec4(mix(c, uFog, smoothstep(uFogR.x, uFogR.y, vD)), clamp(a, 0.0, 1.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const f = new THREE.Mesh(g, mat); f.name = 'Forest'; f.frustumCulled = false; f.userData.trees = g.instanceCount; return f;
  }
  function light(e, fog) {
    forestU.uAmb.value.copy(e.sky).multiplyScalar(0.46 * e.hemi); forestU.uSun.value.copy(e.sun).multiplyScalar(e.sunInt * 0.25); forestU.uSunDir.value.copy(e.lightDir);
    forestU.uFog.value.copy(fog.color); forestU.uFogR.value.set(fog.near, fog.far);
  }
  return { sky, set, updateEnv, roomEnv, buildHills, buildForest, light, uniforms: U };
}
