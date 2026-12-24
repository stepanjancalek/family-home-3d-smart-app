// furnishing.js — live effects of the smart-home devices. Every piece of furniture, lamp, picture and plant is a sculpted mesh of family_home.glb;
// nothing static is modelled here any more (Round 5 removed the old procedural pendants, vase, pots, frames, bulbs and the car).
import * as THREE from 'three';
import { SPRINKLERS, PIR } from './handoff_r6.js';
import { createVacuum } from './vacuum.js';

const PI = Math.PI;
const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export function buildEffects(ctx) {
  const { cutaway, lighting, scene } = ctx, G = cutaway.groups, fx = {}, C = lighting.circuits;
  const mats = (name) => { const s = new Set(); cutaway.eachMaterial((_o, m) => { if (m.name === name) s.add(m); }); return [...s]; };
  const add = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, ...o });

  // ------------------------------------------------------------------ fires: corten insert in the living room + sandstone fireplace on the terrace
  const flameTex = canvasTex(64, 128, (g) => { const gr = g.createRadialGradient(32, 92, 2, 32, 80, 58); gr.addColorStop(0, 'rgba(255,238,180,1)'); gr.addColorStop(0.35, 'rgba(255,150,44,0.85)'); gr.addColorStop(1, 'rgba(255,60,0,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(32, 2); g.bezierCurveTo(60, 60, 64, 100, 32, 126); g.bezierCurveTo(0, 100, 4, 60, 32, 2); g.fill(); });
  function fire(parent, [x, y, z], n, span, h, name) {
    const g = new THREE.Group(); g.name = name; g.position.set(x, y, z); g.visible = false; parent.add(g); const fl = [];
    for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(h * 0.56, h), add({ map: flameTex, color: new THREE.Color(0xffb070).multiplyScalar(0.8) })); m.position.set(-0.012 * (i % 2), h / 2, (i / (n - 1) - 0.5) * span); m.rotation.y = PI / 2 + ((i % 3) - 1) * 0.28; m.renderOrder = 9; g.add(m); fl.push(m); }
    return { g, h, update(t) { fl.forEach((f, i) => { const k = 0.75 + 0.3 * Math.sin(t * (8.3 + i * 1.9) + i * 1.7) + 0.12 * Math.sin(t * 21 + i * 3); f.scale.set(0.85 + 0.18 * Math.sin(t * 6.1 + i), k, 1); f.position.y = h * (0.40 + 0.14 * k); }); return 0.84 + 0.12 * Math.sin(t * 9.7) + 0.07 * Math.sin(t * 23.3 + 1.3); } };
  }
  const embers = mats('Fireplace_Ember_Glow'), hearth = fire(cutaway.roomGroup(G.f1, 'living', 'W'), [-5.215, 0.545, -3.75], 6, 0.48, 0.30, 'CortenFire'), outdoor = fire(G.exterior, [-6.12, 0.67, -3.75], 5, 0.36, 0.36, 'OutdoorFire');
  fx.hearth = { on: false, setOn(on) { this.on = on; hearth.g.visible = on; lighting.set('fx_hearth', on); } };
  fx.fire = { on: false, setOn(on) { this.on = on; outdoor.g.visible = on; lighting.set('fx_fire', on); } };

  // ------------------------------------------------------------------ TV + soundbar
  const screen = canvasTex(1024, 576, (g, w, h) => {   // evening panorama of the ridge line
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#0e1c3d'); s.addColorStop(0.45, '#6b4a74'); s.addColorStop(0.66, '#f0925a'); s.addColorStop(1, '#ffd9a0'); g.fillStyle = s; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffe9bd'; g.beginPath(); g.arc(w * 0.68, h * 0.60, 34, 0, PI * 2); g.fill();
    [['#8a5a70', 0.62, 40], ['#57405f', 0.70, 52], ['#2f2a46', 0.79, 44], ['#151a2c', 0.89, 34]].forEach(([c, y, a], k) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 8) g.lineTo(x, h * y + a * Math.sin(x * (0.004 + k * 0.0013) + k * 1.7) + a * 0.3 * Math.sin(x * 0.017 + k * 4)); g.lineTo(w, h); g.fill(); });
  });
  const tvBox = cutaway.nodeBox(/^LR_TV_Screen/), sbBox = cutaway.nodeBox(/^LR_Soundbar/), tvHost = cutaway.sides.find((q) => q.floor === 'f1' && q.side === 'west');
  const picture = new THREE.Mesh(new THREE.PlaneGeometry(tvBox.max.z - tvBox.min.z - 0.012, tvBox.max.y - tvBox.min.y - 0.012), new THREE.MeshBasicMaterial({ map: screen, transparent: true, opacity: 0, toneMapped: true }));
  picture.rotation.y = PI / 2; picture.position.set(tvBox.max.x + 0.0015, (tvBox.min.y + tvBox.max.y) / 2, (tvBox.min.z + tvBox.max.z) / 2); picture.name = 'TvPicture'; picture.visible = false; picture.material.clippingPlanes = [tvHost.plane]; cutaway.roomGroup(tvHost.group, 'living', 'W').add(picture);
  let tvK = 0; fx.tv = { on: false, setOn(on) { this.on = on; lighting.set('fx_tv', on); } };
  const eq = new THREE.Group(); eq.name = 'SoundbarLevel'; eq.visible = false; cutaway.roomGroup(G.f1, 'living', 'W').add(eq); const bars = [];
  for (let i = 0; i < 15; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.030, 0.012), new THREE.MeshBasicMaterial({ color: 0x9fd2ff })); b.rotation.y = PI / 2; b.position.set(sbBox.max.x + 0.002, sbBox.min.y + 0.032, sbBox.min.z + 0.17 + (i / 14) * (sbBox.max.z - sbBox.min.z - 0.34)); eq.add(b); bars.push(b); }
  const waves = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 48, 1, -PI / 2, PI), add({ color: 0x86b8ff, opacity: 0 })); m.rotation.x = -PI / 2; m.position.set(sbBox.max.x, sbBox.max.y + 0.01, (sbBox.min.z + sbBox.max.z) / 2); m.renderOrder = 8; eq.add(m); return m; });
  fx.soundbar = { on: false, volume: 0.32, muted: false, set(on, vol, muted) { this.on = on; this.volume = vol; this.muted = muted; eq.visible = on; } };

  // ------------------------------------------------------------------ wood boiler, buffer tank, controllers
  const boilerFire = mats('Boiler_Fire_Glow'), lcd = mats('Viessmann_LCD'), keypadLcd = mats('Keypad_LCD_Backlit'), ledG = mats('LED_Status_Green'), ledR = mats('LED_Status_Red'), lens = mats('PIR_Lens');
  const tank = cutaway.nodeBox(/^Boiler_Buffer_Tank$/), th = tank.max.y - tank.min.y, tr = (tank.max.x - tank.min.x) / 2;
  const heatU = { uCharge: { value: 0.7 }, uL: { value: 0 }, uTime: { value: 0 } };
  const heat = new THREE.Mesh(new THREE.CylinderGeometry(tr + 0.012, tr + 0.012, th * 0.96, 40, 1, true), new THREE.ShaderMaterial({ uniforms: heatU, transparent: true, depthWrite: false, side: THREE.FrontSide, fog: false,       // stratification of the storage tank: red = hot water
    vertexShader: 'varying float vH; varying vec3 vN, vV; void main(){ vH = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uCharge, uL, uTime; varying float vH; varying vec3 vN, vV; void main(){ float hot = smoothstep(1.0 - uCharge - 0.22, 1.0 - uCharge + 0.22, vH + 0.012 * sin(uTime + vH * 20.0)); vec3 c = mix(vec3(0.05, 0.22, 0.75), vec3(0.95, 0.16, 0.04), hot); float f = 0.35 + 0.65 * (1.0 - abs(dot(normalize(vN), normalize(vV)))); gl_FragColor = vec4(c, uL * 0.62 * f); }' }));
  heat.position.set((tank.min.x + tank.max.x) / 2, (tank.min.y + tank.max.y) / 2, (tank.min.z + tank.max.z) / 2); heat.renderOrder = 7; heat.visible = false; heat.name = 'BufferTankHeat'; cutaway.roomGroup(G.garFurn, 'kotelna').add(heat);
  fx.boiler = { on: false, setOn(on) { this.on = on; lighting.set('fx_boiler', on); } };
  fx.buffer = { on: false, charge: 0.74, set(on, charge) { this.on = on; this.charge = charge; heat.visible = on; } };
  fx.heating = { on: true, setOn(on) { this.on = on; for (const m of lcd) m.emissiveIntensity = on ? 3.2 : 0.2; } };

  // ------------------------------------------------------------------ security: keypad LEDs, PIR lenses and their detection fans
  const pirG = new THREE.Group(); pirG.name = 'PirFans'; pirG.visible = false; scene.add(pirG); const pirs = PIR.map((q) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(q.id.includes('exterior') ? 5 : 3.6, 28, -0.75, 1.5), new THREE.ShaderMaterial({ uniforms: { uC: { value: new THREE.Color(0x58c8ff) }, uA: { value: 0 }, uT: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 uC; uniform float uA, uT; varying vec2 vP; void main(){ float r = length(vP), w = 0.5 + 0.5 * sin(r * 7.0 - uT * 3.0); gl_FragColor = vec4(uC * uA * (0.10 + 0.16 * w * w) * smoothstep(5.0, 0.4, r), 1.0); }' }));
    const ext = q.id.includes('exterior'), y = ext ? ctx.groundY(-0.9, 8.2) + 0.12 : 0.05; m.position.set(q.p[0], y, q.p[2]); m.rotation.set(-PI / 2, 0, Math.atan2(-q.dir[1], q.dir[0])); m.renderOrder = 7; pirG.add(m); return { id: q.id, p: q.p, m, hit: 0 };
  });
  fx.security = { mode: 'disarmed', show: false, set(mode, show) { this.mode = mode; this.show = show; }, trigger(i) { pirs[i % pirs.length].hit = 2.5; return pirs[i % pirs.length].id; }, get motion() { return pirs.some((p) => p.hit > 0); }, sensors: pirs };

  // ------------------------------------------------------------------ irrigation: ballistic spray of the real sprinkler heads (one Points draw call)
  const Z = Object.keys(SPRINKLERS), PER = 620, heads = Z.flatMap((z, k) => SPRINKLERS[z].map((p) => [k, p])), n = heads.length * PER, aHead = new Float32Array(n * 4), aRnd = new Float32Array(n * 4);
  heads.forEach(([k, p], h) => { for (let i = 0; i < PER; i++) { const o = (h * PER + i) * 4; aHead.set([p[0], p[1] + 0.04, p[2], k], o); aRnd.set([Math.random(), Math.random(), Math.random(), h * 1.7], o); } });
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); sg.setAttribute('aHead', new THREE.BufferAttribute(aHead, 4)); sg.setAttribute('aRnd', new THREE.BufferAttribute(aRnd, 4));
  const sprayU = { uTime: { value: 0 }, uZone: { value: new THREE.Vector4(0, 0, 0, 0) }, uPx: { value: 800 }, uLit: { value: new THREE.Color(1, 1, 1) } };
  const spray = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: sprayU, transparent: true, depthWrite: false, fog: false,
    vertexShader: `attribute vec4 aHead, aRnd; uniform float uTime, uPx; uniform vec4 uZone; varying float vA;
      void main(){ float on = aHead.w < 0.5 ? uZone.x : aHead.w < 1.5 ? uZone.y : aHead.w < 2.5 ? uZone.z : uZone.w; float life = 1.05, t = fract(uTime / life + aRnd.x) * life;
        float jet = floor(aRnd.y * 3.0), a = uTime * 0.55 + aRnd.w + jet * 2.0944 - t * 0.16 + (aRnd.z - 0.5) * 0.22, v = 2.7 + 1.1 * fract(aRnd.y * 3.0), vy = 3.9 + 0.6 * aRnd.z;
        vec3 p = aHead.xyz + vec3(cos(a) * v * t, vy * t - 4.9 * t * t, sin(a) * v * t) + (aRnd.xyz - 0.5) * 0.12 * t; vA = on * smoothstep(0.0, 0.06, t) * smoothstep(life, life * 0.6, t) * (0.35 + 0.65 * aRnd.z);
        vec4 mv = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp((0.018 + 0.03 * t) * uPx / -mv.z, 1.0, 9.0); if (on < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: 'uniform vec3 uLit; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uLit, vA * smoothstep(0.5, 0.1, d) * 0.75); }' }));
  spray.frustumCulled = false; spray.name = 'IrrigationSpray'; spray.renderOrder = 8; spray.visible = false; G.exterior.add(spray);
  // wet circles around the active heads
  const wetTex = canvasTex(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 6, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.75, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); }, false);
  const wet = Z.map((z) => { const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(6.4, 6.4, 8, 8).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ map: wetTex, color: 0x12301c, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), SPRINKLERS[z].length);
    SPRINKLERS[z].forEach((p, i) => { const e = 1.4, nx = (ctx.groundY(p[0] - e, p[2]) - ctx.groundY(p[0] + e, p[2])) / (2 * e), nz = (ctx.groundY(p[0], p[2] - e) - ctx.groundY(p[0], p[2] + e)) / (2 * e); m.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p[0], ctx.groundY(p[0], p[2]) + 0.05, p[2]), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 1, nz).normalize()), new THREE.Vector3(1, 1, 1))); });
    m.computeBoundingSphere(); m.renderOrder = 2; m.visible = false; m.name = 'Wet_' + z; G.exterior.add(m); return m; });
  const zoneOn = [0, 0, 0, 0]; fx.irrigation = { zones: Z, set(id, on) { zoneOn[Z.indexOf(id)] = on ? 1 : 0; }, get active() { return zoneOn.some((v) => v); }, spray };

  // ------------------------------------------------------------------ hydrofor: pressure pulse running along the pipework while the pump works
  const hyd = cutaway.nodeBox(/^Sklep_Hydrofor_System$/), pump = new THREE.Group(); pump.name = 'HydroforPulse'; pump.visible = false; G.skFurn.add(pump);
  const rings = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.006, 6, 48), add({ color: 0x4fb4ff, opacity: 0.8 })); m.rotation.x = PI / 2; m.position.set((hyd.min.x + hyd.max.x) / 2, 0.6, (hyd.min.z + hyd.max.z) / 2); pump.add(m); return m; });
  fx.pump = { on: false, setOn(on) { this.on = on; pump.visible = on; } };

  // ------------------------------------------------------------------ exterior blinds: aluminium slats dropping out of the real blind boxes; they also shade the live sun
  const WIN = [
    { id: 'patio', axis: 'z', plane: -5.655, a: -1.50, b: 1.45, y0: 0.05, y1: 2.15, side: ['f1', 'west'] }, { id: 'garden', axis: 'x', plane: -5.665, a: -4.80, b: -3.60, y0: 0.14, y1: 2.12, side: ['f1', 'back'] },
    { id: 'kitchen', axis: 'x', plane: 5.985, a: -4.82, b: -3.78, y0: 1.00, y1: 2.05, side: ['f1', 'front'] }, { id: 'gallery', axis: 'x', plane: -5.665, a: 1.38, b: 2.12, y0: 1.56, y1: 3.55, side: ['f2', 'back'] },
  ];
  const slatMat = new THREE.MeshStandardMaterial({ name: 'Blind_Slat', color: 0x8d8f92, roughness: 0.42, metalness: 0.55, side: THREE.DoubleSide }), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), tq = new THREE.Quaternion(), AX = new THREE.Vector3(1, 0, 0), pv = new THREE.Vector3(), sv = new THREE.Vector3();
  const slatGeo = (() => { const w = 0.078, seg = 5, pts = []; for (let i = 0; i <= seg; i++) { const t = i / seg - 0.5; pts.push([t * w, 0.008 * (0.25 - t * t) * 4]); } const p = [], ix = []; for (const [x, y] of pts) p.push(-0.5, y, x, 0.5, y, x); for (let i = 0; i < seg; i++) { const o = i * 2; ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; })();
  const blinds = WIN.map((w) => {
    const cut = cutaway.sides.find((s) => s.floor === w.side[0] && s.side === w.side[1]), cnt = Math.ceil((w.y1 - w.y0) / 0.07), mk = (mat) => { const im = new THREE.InstancedMesh(slatGeo, mat, cnt); im.frustumCulled = false; im.visible = false; im.name = 'Blind_' + w.id; return im; };
    const im = mk(slatMat.clone()); im.material.clippingPlanes = [cut.plane]; im.receiveShadow = true; cutaway.roomGroup(cut.group, { patio: 'dining', garden: 'living', kitchen: 'kitchen', gallery: 'mezzanine' }[w.id], { west: 'W', back: 'S', front: 'N' }[w.side[1]]).add(im); const sh = mk(ctx.shadows.solid); sh.instanceMatrix = im.instanceMatrix; sh.castShadow = true; ctx.shadows.live.add(sh); return { w, im, sh, cnt };
  });
  let bPos = 0, bTilt = 0.6;
  const poseBlinds = () => { for (const b of blinds) { const { w, im, sh, cnt } = b, on = bPos > 0.005, H = w.y1 - w.y0; im.visible = sh.visible = on; if (!on) continue;
    const yaw = w.axis === 'z' ? PI / 2 : 0, low = w.y1 - H * bPos, mid = (w.a + w.b) / 2;
    for (let i = 0; i < cnt; i++) {          // the pack rides down on the bottom rail, slats peel off its top one by one
      const free = w.y1 - (i + 0.5) * 0.07, pack = low + (cnt - 1 - i) * 0.004, y = Math.max(free, pack);
      q.setFromEuler(e.set(0, yaw, 0)).multiply(tq.setFromAxisAngle(AX, (free > pack ? bTilt : 0.08) * (w.plane > 0 ? 1 : -1)));
      im.setMatrixAt(i, M.compose(w.axis === 'z' ? pv.set(w.plane, y, mid) : pv.set(mid, y, w.plane), q, sv.set(w.b - w.a, 1, 1)));
    }
    im.instanceMatrix.needsUpdate = true; } };
  fx.blinds = { target: 0, tilt: 0.6, get pos() { return bPos; }, set(p, tilt = this.tilt) { this.target = p; this.tilt = tilt; } };

  // ------------------------------------------------------------------ robot vacuum
  fx.vacuum = createVacuum(ctx, cutaway.vacuum);

  // ------------------------------------------------------------------ per frame
  let night = 0; fx.setNight = (v) => { night = v; fx.vacuum.setNight(v); };
  fx.update = (dt, t) => {
    fx.vacuum.update(dt);
    if (hearth.g.visible) C.fx_hearth.flicker = hearth.update(t); if (outdoor.g.visible) C.fx_fire.flicker = outdoor.update(t + 3);
    for (const m of embers) m.emissiveIntensity = fx.hearth.on ? 2.2 + 0.6 * Math.sin(t * 5.3) : 0.12;
    for (const m of boilerFire) m.emissiveIntensity = fx.boiler.on ? 7 + 2.5 * Math.sin(t * 7.1) + 1.2 * Math.sin(t * 17) : 0.1; if (fx.boiler.on) C.fx_boiler.flicker = 0.85 + 0.15 * Math.sin(t * 8.3);
    tvK += ((fx.tv.on ? 1 : 0) - tvK) * Math.min(1, dt * 5); picture.visible = tvK > 0.01; picture.material.opacity = tvK; picture.material.color.setScalar(0.75 + 0.45 * night); if (fx.tv.on) C.fx_tv.flicker = 0.9 + 0.1 * Math.sin(t * 3.1) * Math.sin(t * 1.3);
    if (eq.visible) { const a = fx.soundbar.muted ? 0 : 0.35 + 0.65 * fx.soundbar.volume; bars.forEach((b, i) => { b.scale.y = 0.4 + a * 1.5 * Math.abs(Math.sin(t * (4 + (i * 7) % 5) + i * 1.9)); b.material.color.setHex(fx.soundbar.muted ? 0x704040 : 0x9fd2ff); }); waves.forEach((w, i) => { const k = (t * 0.55 + i / 3) % 1; w.scale.setScalar(0.2 + 1.0 * k); w.material.opacity = 0.16 * a * (1 - k); }); }
    if (heat.visible) { heatU.uTime.value = t; heatU.uCharge.value += (fx.buffer.charge - heatU.uCharge.value) * Math.min(1, dt * 2); heatU.uL.value = 1; }
    const armed = fx.security.mode !== 'disarmed', S = fx.security;
    for (const m of ledG) m.emissiveIntensity = armed ? 0.15 : 3; for (const m of ledR) m.emissiveIntensity = armed ? 3 + 2.5 * Math.sin(t * 4) : 0.15; for (const m of keypadLcd) m.emissiveIntensity = 1.2 + 0.8 * night;
    const fan = S.show || armed || S.motion; pirG.visible = fan; let hot = 0;
    for (const p of pirs) { if (p.hit > 0) p.hit = Math.max(0, p.hit - dt); hot = Math.max(hot, p.hit > 0 ? 1 : 0); const u = p.m.material.uniforms, ext = p.id.includes('exterior'); p.m.visible = !cutaway.room && (ext ? G.exterior.visible : G.f1.visible && cutaway.floor !== '2NP'); u.uT.value = t; u.uA.value = fan ? (p.hit > 0 ? 2.6 : S.show ? 1 : 0.35) : 0; u.uC.value.setHex(p.hit > 0 ? 0xff5a3c : 0x58c8ff); }
    for (const m of lens) { m.emissive.setHex(hot ? 0xff3020 : 0x3060ff); m.emissiveIntensity = hot ? 2.5 : armed ? 0.5 : 0; }
    let any = false; const zv = sprayU.uZone.value; ['x', 'y', 'z', 'w'].forEach((k, i) => { zv[k] += (zoneOn[i] - zv[k]) * Math.min(1, dt * 1.6); if (zv[k] < 0.004 && !zoneOn[i]) zv[k] = 0; any ||= zv[k] > 0; wet[i].material.opacity += ((zoneOn[i] ? 0.34 : 0) - wet[i].material.opacity) * Math.min(1, dt * 0.5); wet[i].visible = wet[i].material.opacity > 0.01; });
    spray.visible = any; if (any) { sprayU.uTime.value = t; sprayU.uPx.value = ctx.canvas.height / (2 * Math.tan((ctx.camera.fov * PI) / 360)); sprayU.uLit.value.setRGB(0.92, 0.97, 1.0).multiplyScalar(0.95 - 0.55 * night); }
    if (pump.visible) rings.forEach((r, i) => { const k = (t * 0.6 + i / 3) % 1; r.position.y = hyd.min.y + 0.12 + k * 0.8; r.material.opacity = 0.75 * Math.sin(k * PI); });
    if (bPos !== fx.blinds.target || bTilt !== fx.blinds.tilt) { bPos += Math.sign(fx.blinds.target - bPos) * Math.min(Math.abs(fx.blinds.target - bPos), dt / 4); bTilt = fx.blinds.tilt; poseBlinds(); ctx.markShadows(); }
  };
  return fx;
}
