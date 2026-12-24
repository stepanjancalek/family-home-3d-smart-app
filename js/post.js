// post.js — picture chain: 4x MSAA scene (half float) -> bloom (lamps, flames, sun glints only) -> sun shafts, AgX tone curve with a photographic contrast, vignette, dither.
// NaN safety: ONE invalid pixel (pow of a tiny negative number at a multisampled edge) is enough for the bloom blur to turn the whole picture black. That was the black
// night view of Round 5: bloom only runs after sunset. Every texel is therefore checked before the blur and once more before the tone curve.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

export const LOOK = { power: 1.30, sat: 1.24 };
const SAFE = 'vec3 safe(vec3 c) { return vec3(c.r > 0.0 && c.r < 1e4 ? c.r : 0.0, c.g > 0.0 && c.g < 1e4 ? c.g : 0.0, c.b > 0.0 && c.b < 1e4 ? c.b : 0.0); }';      // comparisons with NaN are false

// ---- the same tone curve in JavaScript, so backdrop and section caps can be solved to land on their display colour at any exposure
const mul = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];       // column-major like GLSL
const TO2020 = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956], FROM2020 = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
const INSET = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
const OUTSET = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];
const curve = (x) => { const a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + 0.4298 * a + 0.1191 * x - 0.00232; };
/** scene-linear colour -> display-linear colour */
export function grade(c, exposure = 1) {
  let v = mul(INSET, mul(TO2020, c.map((q) => q * exposure))).map((q) => curve(Math.min(1, Math.max(0, (Math.log2(Math.max(q, 1e-10)) + 12.47393) / 16.500099))));
  v = v.map((q) => Math.pow(Math.max(0, q), LOOK.power)); const l = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; v = v.map((q) => l + (q - l) * LOOK.sat);
  return mul(FROM2020, mul(OUTSET, v).map((q) => Math.pow(Math.max(0, q), 2.2))).map((q) => Math.min(1, Math.max(0, q)));
}
/** display-linear colour -> scene-linear colour (the inverse of grade, solved numerically) */
export function ungrade(target, exposure = 1) {
  const t = target.map((q) => Math.min(0.97, Math.max(0.0004, q))), lg = (q) => Math.log(q + 1e-5); let c = t.map((q) => q * 0.9);
  for (let i = 0; i < 90; i++) { const g = grade(c, 1); c = c.map((q, k) => Math.min(60, Math.max(1e-5, q * Math.exp(Math.max(-0.8, Math.min(0.8, 0.62 * (lg(t[k]) - lg(g[k])))))))); }
  return c.map((q) => q / exposure);
}

const GRADE = {
  name: 'Grade', uniforms: { tDiffuse: { value: null }, uExp: { value: 1 }, uPow: { value: LOOK.power }, uSat: { value: LOOK.sat }, uVig: { value: 0.1 }, uLift: { value: new THREE.Color(0, 0, 0) }, uNightV: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) }, uSun: { value: new THREE.Vector3(0.5, 0.5, 0) }, uSunCol: { value: new THREE.Color(1, 0.8, 0.5) }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uExp, uPow, uSat, uVig, uT, uNightV; uniform vec2 uRes; uniform vec3 uSun, uSunCol, uLift; varying vec2 vUv; ${SAFE}
    const mat3 TO = mat3(${TO2020.join(',')}), FR = mat3(${FROM2020.map((v) => v.toFixed(4)).join(',')}), INS = mat3(${INSET.join(',')}), OUS = mat3(${OUTSET.join(',')});
    vec3 cv(vec3 x) { vec3 a = x * x, b = a * a; return 15.5 * b * a - 40.14 * b * x + 31.96 * b - 6.868 * a * x + 0.4298 * a + 0.1191 * x - 0.00232; }
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      vec3 c = safe(texture2D(tDiffuse, vUv).rgb);
      if (uSun.z > 0.003) {                                                     // sun shafts: light that reaches the camera between the trees, marched toward the sun on the screen
        vec2 d = (uSun.xy - vUv) * 0.86 / 26.0, p = vUv + d * ign(gl_FragCoord.xy); float s = 0.0, w = 1.0, n = 0.0;
        for (int i = 0; i < 26; i++) { vec3 q = safe(texture2D(tDiffuse, clamp(p, vec2(0.001), vec2(0.999))).rgb); s += w * smoothstep(0.42, 1.15, dot(q, vec3(0.3, 0.6, 0.1))); n += w; w *= 0.955; p += d; }
        float r = length((uSun.xy - vUv) * vec2(uRes.x / uRes.y, 1.0)); c += uSunCol * uSun.z * (s / n) * exp(-r * 1.5);
      }
      c = INS * (TO * (c * uExp)); c = cv(clamp((log2(max(c, 1e-10)) + 12.47393) / 16.500099, 0.0, 1.0));
      c = pow(max(c, 0.0), vec3(uPow)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = l + (c - l) * uSat;
      l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(c, l * vec3(0.86, 0.97, 1.16), uNightV * 0.62 * (1.0 - smoothstep(0.16, 0.50, l)) * (1.0 - smoothstep(0.02, 0.16, c.r - c.b)));      // dark-adapted eye: moonlit things lose their colour, lamp light keeps it
      c = clamp(FR * pow(max(OUS * c, 0.0), vec3(2.2)), 0.0, 1.0);
      vec2 q = vUv - 0.5; c *= 1.0 - uVig * smoothstep(0.18, 0.62, dot(q, q) * 1.55);
      c += uLift * (1.0 - c);                                                   // night: soft blue blacks instead of crushed ones
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.0031308), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c + (ign(gl_FragCoord.xy + 5.588 * fract(uT)) - 0.5) / 255.0, 1.0);                                   // dither: no banding in dark walls and night skies
    }`,
};

export function createPost({ renderer, scene, camera, low = false }) {
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: low ? 2 : 4 })), info = { calls: 0, triangles: 0, points: 0, frame: 0 };
  const scenePass = new RenderPass(scene, camera), r0 = scenePass.render.bind(scenePass);
  scenePass.render = (...a) => { renderer.info.reset(); r0(...a); const i = renderer.info.render; Object.assign(info, { calls: i.calls, triangles: i.triangles, points: i.points }); info.frame++; };      // real scene cost: shadow refresh and mirrors included, post-processing not
  composer.addPass(scenePass);
  const bloom = new UnrealBloomPass(new THREE.Vector2(640, 400), 0.2, 0.55, 1.0); bloom.enabled = false; const hp = bloom.materialHighPassFilter, mark = 'vec4 texel = texture2D( tDiffuse, vUv );';
  if (!hp.fragmentShader.includes(mark)) throw new Error('post: bloom marker not found'); hp.fragmentShader = hp.fragmentShader.replace('void main() {', `${SAFE}\nvoid main() {`).replace(mark, `${mark} texel.rgb = min(safe(texel.rgb), vec3(24.0)); texel.a = 1.0;`); hp.needsUpdate = true;
  composer.addPass(bloom); const gradePass = new ShaderPass(GRADE); composer.addPass(gradePass); const fxaa = new ShaderPass(FXAAShader); composer.addPass(fxaa);          // section edges are cut per pixel in the shader, so MSAA alone leaves them stepped
  const U = gradePass.uniforms, v = new THREE.Vector3(), f = new THREE.Vector3();
  return {
    composer, bloom, info, uniforms: U,
    resize(w, h, ratio) { composer.setPixelRatio(ratio); composer.setSize(w, h); U.uRes.value.set(w * ratio, h * ratio); fxaa.material.uniforms.resolution.value.set(1 / (w * ratio), 1 / (h * ratio)); },
    /** shaft = 0..1 strength; sunDir = unit vector toward the sun */
    setSun(sunDir, colour, shaft) { v.copy(sunDir); U.uSunCol.value.copy(colour); this.shaft = shaft; }, shaft: 0,
    render(dt, exposure) {
      U.uExp.value = exposure; U.uT.value = (U.uT.value + 0.618) % 1; let k = 0;
      if (this.shaft > 0.01) { camera.getWorldDirection(f); const c = f.dot(v); if (c > 0.05) { const p = v.clone().multiplyScalar(200).add(camera.position).project(camera), off = Math.max(Math.abs(p.x), Math.abs(p.y)); k = this.shaft * Math.min(1, Math.max(0, (1.7 - off) / 0.7)); U.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, k); } } if (!k) U.uSun.value.z = 0;
      composer.render(dt);
    },
  };
}
