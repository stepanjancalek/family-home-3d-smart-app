// devices.js — smart-home registry, 3D device pins, inline control card, drawer, whole-house scene presets.
import * as THREE from 'three';
import { isOutdoor } from './cutaway.js';

const ROOM_LABEL = { exterior: 'Exteriér', balcony: 'Balkon', living: 'Obývací pokoj', kitchen: 'Kuchyně', mezzanine: 'Galerie', master: 'Ložnice', bath: 'Koupelna', green: 'Dětský pokoj 2', study: 'Dětský pokoj 1', garage: 'Garáž', patio: 'Terasa', areal: 'Celý areál', zahrada: 'Zahrada', sklepkulna: 'Sklep a kůlna', sklep: 'Sklep', kutloch: 'Kutloch', kotelna: 'Kotelna', pradelna: 'Prádelna' };

export function createDevices(ctx) {
  const { camera, renderer, $, fx, cutaway, ROOMS } = { ...ctx, fx: ctx.fx };
  const doc = document;

  // ------------------------------------------------------------ registry
  const L = (id, name, room, showOn, fixture, watts, pin, extra = {}) => ({ id, name, room, showOn, type: 'light', fixture, watts, pin: new THREE.Vector3(...pin), on: false, level: 0.8, ...extra });
  const devices = [
    L('living', 'Světla v obýváku', 'living', ['1NP'], 'living', 38, [-2.40, 2.75, -3.40]),
    { id: 'tv', name: 'Televize', room: 'living', showOn: ['1NP'], type: 'tv', watts: 110, pin: new THREE.Vector3(-5.20, 2.05, -2.35), on: false, level: 1 },   // wall-mounted OLED TV, North of the Corten chimney breast
    { id: 'vacuum', name: 'Robotický vysavač', room: 'living', showOn: ['1NP'], type: 'vacuum', watts: 32, pin: new THREE.Vector3(-4.85, 0.55, -5.00), on: false, level: 1, follow: true },
    { id: 'hearth', name: 'Krb', room: 'living', showOn: ['1NP'], type: 'hearth', watts: 0, pin: new THREE.Vector3(-5.10, 1.30, -3.75), on: false, level: 1 },   // Corten fireplace insert
    L('kitchenPendant', 'Světlo v kuchyni', 'kitchen', ['1NP'], 'kitchen', 30, [-4.30, 2.5, 4.3]),
    L('dining', 'Světlo nad stolem', 'kitchen', ['1NP'], 'dining', 36, [-4.02, 2.5, 0.20]),
    L('mezz', 'Lampa na galerii', 'mezzanine', ['2NP'], 'mezz', 14, [1.2, 3.5, -3.4]),
    L('master', 'Noční lampičky', 'master', ['2NP'], 'master', 16, [5.15, 2.95, -3.45]),
    L('bath', 'Světlo u zrcadla', 'bath', ['2NP'], 'bath', 18, [5.15, 3.45, 0.62]),
    L('green', 'Světlo v dětském pokoji 2', 'green', ['2NP'], 'green', 18, [1.55, 3.4, 3.70]),
    L('study', 'Světlo v dětském pokoji 1', 'study', ['2NP'], 'study', 18, [4.10, 3.4, 3.70]),
    L('balcony', 'Lucerna na balkoně', 'balcony', ['ext'], 'balcony', 10, [2.75, 3.0, 6.1]),
    { id: 'garageDoor', name: 'Garážová vrata', room: 'garage', showOn: ['ext', '1NP', 'garage'], type: 'door', watts: 0, pin: new THREE.Vector3(4.32, 0.75, 7.70), on: false, level: 1, actions: [['Otevřít', 1], ['Zavřít', 0]] },
    L('garageLight', 'Světlo v garáži', 'garage', ['1NP', 'garage'], 'garage', 40, [4.36, 0.95, 3.2]),
    L('laundryLight', 'Světlo v prádelně', 'pradelna', ['garage'], 'laundry', 24, [2.75, 0.95, -3.2]),
    L('boilerLight', 'Světlo v kotelně', 'kotelna', ['garage'], 'boiler', 18, [1.55, 0.95, 5.2]),
    L('kutlochLight', 'Světlo v kutlochu', 'kutloch', ['2NP'], 'kutloch', 9, [-0.45, 3.95, 3.3]),
    L('sklepLight', 'Světla ve sklepě', 'sklep', ['sklep'], 'sklep', 27, [3.45, 2.05, -22.1]),
    { id: 'fire', name: 'Venkovní krb', room: 'patio', showOn: ['ext'], type: 'fire', watts: 0, pin: new THREE.Vector3(-6.45, 2.55, -3.75), on: false, level: 1 },
    { id: 'strings', name: 'Světla na terase', room: 'patio', showOn: ['ext'], type: 'strings', watts: 25, pin: new THREE.Vector3(-7.05, 2.7, -0.35), on: false, level: 0.8 },
    { id: 'ac', name: 'Tepelné čerpadlo', room: 'exterior', showOn: ['ext'], type: 'climate', watts: 0, pin: new THREE.Vector3(6.1, ctx.groundY(6.34, -3.0) + 1.10, -3.0), on: false, level: 0.5, value: 21.5 },   // above the heat pump, grounded on the LiDAR walkway
  ];
  const SHORT = { living: 'Světla', tv: 'Televize', vacuum: 'Vysavač', hearth: 'Krb', kitchenPendant: 'Kuchyně', dining: 'Jídelna', mezz: 'Galerie', master: 'Ložnice', bath: 'Koupelna', green: 'Dětský 2', study: 'Dětský 1', balcony: 'Balkon', garageDoor: 'Vrata', garageLight: 'Garáž', laundryLight: 'Prádelna', boilerLight: 'Kotelna', kutlochLight: 'Kutloch', sklepLight: 'Sklep', fire: 'Venkovní krb', strings: 'Terasa', ac: 'Čerpadlo' };
  devices.forEach((d) => { d.short = SHORT[d.id] || d.name; });
  const byId = Object.fromEntries(devices.map((d) => [d.id, d]));
  // 'Obě patra' shows every device of the two living floors (the garage ceiling light sits inside the closed base)
  devices.forEach((d) => { if ((d.showOn.includes('1NP') || d.showOn.includes('2NP')) && d.id !== 'garageLight' && d.id !== 'kutlochLight') d.showOn.push('both'); });
  devices.forEach((d) => { if (d.showOn.includes('ext')) d.showOn.push('sklep'); });     // the opened cellar still stands in the whole estate
  devices.find((d) => d.id === 'strings').showOn = []; // string lights are drawer-only (no pin)

  const watts = (d) => {
    if (!d.on) return 0;
    if (d.type === 'light' || d.type === 'strings') return d.watts * (0.25 + 0.75 * d.level);
    if (d.type === 'climate') return 300 + 1100 * Math.max(0, (d.value - 16) / 10);
    return d.watts;
  };

  function applyDevice(d) {
    const lvl = d.on ? d.level : 0;
    switch (d.type) {
      case 'light': fx.lights[d.fixture].setLevel(lvl); break;
      case 'strings': fx.strings.setLevel(lvl); break;
      case 'tv': fx.tv.setOn(d.on); break;
      case 'vacuum': fx.vacuum.setOn(d.on); break;
      case 'fire': fx.fire.setOn(d.on); break;
      case 'hearth': fx.hearth.setOn(d.on); break;
      case 'door': cutaway.toggleDoor(d.on); break;
      case 'climate': fx.heatpump.setLevel(d.on ? Math.max(0.35, (d.value - 15) / 10) : 0); break;
    }
  }
  function set(id, patch, silent) {
    const d = byId[id]; Object.assign(d, patch); applyDevice(d);
    if (!silent) { refreshAll(); }
  }

  // ------------------------------------------------------------ scene presets
  // Diffuse light of the house comes from the Cycles bake: dusk = day / blue-hour cross-fade, key = its exposure, tint = its grade.
  // sun azimuth: sun.position = (sin az, ., cos az). az -2.21, el 0.489 (28 deg) = the bake sun (bake_lightmaps_v4.py) for everything unbaked.
  const ALL_OFF = { living: [0], kitchenPendant: [0], dining: [0], mezz: [0], master: [0], bath: [0], green: [0], study: [0], balcony: [0], strings: [0], fire: [0], hearth: [0], tv: [0], vacuum: [0], ac: [0, 0.3, 20], garageDoor: [0], garageLight: [0], laundryLight: [0], boilerLight: [0], kutlochLight: [0], sklepLight: [0] };
  const dev = (o) => ({ ...ALL_OFF, ...o });
  const BAKE_SUN = { sunAz: -2.21, sunEl: 0.489 };
  const PRESETS = {
    // Ráno — low warm sun from the East-South-East, peach horizon, kitchen + bath lit
    morning: { env: { key: 0.88, tint: 0xfff0e2, dusk: 0, glow: 0.3, glowCol: 0xffc28e, sunAz: 1.96, sunEl: 0.27, sunInt: 3.2, sunCol: 0xffcf9a, hemiInt: 0.7, envInt: 0.45, top: 0x6f97cf, mid: 0xf1c7a2, hor: 0xffdcc0, hemiSky: 0xffe2c8, hemiGnd: 0x4a5a34, fogNear: 55 },
      dev: dev({ living: [1, 0.3], kitchenPendant: [1, 0.7], dining: [1, 0.35], bath: [1, 0.8], ac: [1, 0.5, 21.5] }) },
    // Odpoledne — the baked golden afternoon, long shafts through the patio doors, robot vacuum running
    day: { env: { ...BAKE_SUN, key: 1.0, tint: 0xffffff, dusk: 0, glow: 0, sunInt: 4.4, sunCol: 0xffd9a8, hemiInt: 0.85, envInt: 0.45, top: 0x3d7fd0, mid: 0x8fc0ee, hor: 0xd8e8f0, hemiSky: 0xcfe3ff, hemiGnd: 0x3b4a2c, fogNear: 95 },
      dev: dev({ vacuum: [1] }) },
    // Západ slunce — the sun glides down to the West-North-West horizon, first lamps on
    sunset: { dusk: 0.35, env: { key: 0.8, tint: 0xffe2c4, dusk: 0.3, glow: 1.0, glowCol: 0xff7a3a, sunAz: -1.35, sunEl: 0.07, sunInt: 2.6, sunCol: 0xff8a3c, hemiInt: 0.35, envInt: 0.3, top: 0x34477c, mid: 0xc98a78, hor: 0xffb070, hemiSky: 0xffb080, hemiGnd: 0x3a3020, fogNear: 60 }, glass: 0.25,
      dev: dev({ living: [1, 0.35], kitchenPendant: [1, 0.5], dining: [1, 0.7], hearth: [1], balcony: [1, 0.6], strings: [1, 0.7], ac: [1, 0.4, 21.5] }) },
    // Večer — blue hour: Cycles dusk bake (small practicals + hearth + path lights), twilight sky, glowing windows from outside
    evening: { night: true, dusk: 1.0, env: { key: 0.55, tint: 0xffffff, dusk: 1.0, glow: 0.85, glowCol: 0xff8548, sunAz: -1.2, sunEl: -0.08, sunInt: 0.0, sunCol: 0x6f7fd0, hemiInt: 0.3, envInt: 0.26, top: 0x0d1630, mid: 0x26365e, hor: 0x7a5a66, hemiSky: 0x6b7fc0, hemiGnd: 0x1a1d22, fogNear: 40 }, glass: 0.85,
      dev: dev({ living: [1, 0.8], kitchenPendant: [1, 0.6], dining: [1, 0.6], mezz: [1, 0.7], master: [1, 0.6], bath: [1, 0.5], green: [1, 0.5], study: [1, 0.6], balcony: [1, 1], strings: [1, 0.8], fire: [1], hearth: [1], garageLight: [1, 0.5], laundryLight: [1, 0.6], boilerLight: [1, 0.5], kutlochLight: [1, 0.6], sklepLight: [1, 0.7], ac: [1, 0.5, 22] }) },
    // Kino — dark living room, only the TV + a whisper of lamp light
    movie: { night: true, dusk: 0.5, env: { key: 0.2, tint: 0xdfe6ff, dusk: 1.0, glow: 0.2, glowCol: 0x6a5a8a, sunAz: -0.4, sunEl: -0.3, sunInt: 0.0, sunCol: 0x7f96d0, hemiInt: 0.15, envInt: 0.12, top: 0x05080f, mid: 0x0b1428, hor: 0x1b2540, hemiSky: 0x4f63a0, hemiGnd: 0x15181c, fogNear: 40 }, glass: 0.3,
      dev: dev({ living: [1, 0.08], tv: [1], mezz: [1, 0.15], ac: [1, 0.5, 22] }) },
    // Pryč — soft overcast day, everything off, eco heating, robot cleaning
    away: { env: { key: 0.8, tint: 0xf0f3fa, dusk: 0, glow: 0, sunAz: -2.0, sunEl: 0.8, sunInt: 1.6, sunCol: 0xe8eef5, hemiInt: 1.3, envInt: 0.5, top: 0x7d8da0, mid: 0xa9b5c1, hor: 0xc6ced4, hemiSky: 0xd5dde6, hemiGnd: 0x3b4a2c, fogNear: 45 },
      dev: dev({ vacuum: [1], ac: [1, 0.15, 16] }) },
    // Ukázka — the maquette in the baked afternoon light with the practical lamps glowing softly
    showcase: { fly: 'both', env: { ...BAKE_SUN, key: 1.0, tint: 0xffffff, dusk: 0, glow: 0, sunInt: 4.4, sunCol: 0xffd9a8, hemiInt: 0.85, envInt: 0.45, top: 0x5a8ed0, mid: 0xa8cbea, hor: 0xe4ece9, hemiSky: 0xe8eeff, hemiGnd: 0x4a4436, fogNear: 95 },
      dev: dev({ living: [1, 0.25], dining: [1, 0.25], mezz: [1, 0.25], master: [1, 0.25], green: [1, 0.25], study: [1, 0.25], hearth: [1] }) },
  };
  let currentPreset = 'day';
  // warm interior light spilling out of the windows (evening / dinner): emissive on the shell glass
  const glassMats = new Set();
  ctx.cutaway.world.traverse((o) => { if (o.isMesh && o.material && /glass/i.test(o.material.name) && o.material.emissive) glassMats.add(o.material); });
  let glassGlow = 0, glassNow = -1;   // seen from outside only: inside the dioramas the window cards show the sky instead
  function applyGlassGlow() { const v = isOutdoor(cutaway.floor) ? glassGlow : 0; if (v === glassNow) return; glassNow = v; glassMats.forEach((m) => { m.emissive.setHex(0xffa850); m.emissiveIntensity = v * (m.opacity > 0.5 ? 0.35 : 0.45); }); }
  function setPreset(name, immediate = false) {
    const p = PRESETS[name]; if (!p) return false;
    currentPreset = name;
    for (const [id, v] of Object.entries(p.dev)) {
      const d = byId[id]; const patch = { on: !!v[0] };
      if (v[1] !== undefined) patch.level = v[1];
      if (d.type === 'climate') { patch.value = v[2] !== undefined ? v[2] : d.value; }
      Object.assign(d, patch); applyDevice(d);
    }
    ctx.setEnvironment({ ...p.env }, immediate);
    glassGlow = p.glass || 0; applyGlassGlow();
    if (ctx.studio) ctx.studio.setNight(!!p.night);
    if (ctx.fx && ctx.fx.setDusk) ctx.fx.setDusk(p.dusk || 0);
    if (p.fly && !immediate && ctx.setFloor && isOutdoor(cutaway.floor)) ctx.setFloor(p.fly);   // from outside: open the maquette; an open floor stays where it is
    doc.querySelectorAll('#presetDock button').forEach((b) => b.classList.toggle('is-active', b.dataset.preset === name));
    refreshAll(); return true;
  }
  const toggleGarage = (open) => { const d = byId.garageDoor; set('garageDoor', { on: open === undefined ? !d.on : !!open }); return d.on; };

  // ------------------------------------------------------------ telemetry + room light
  const tOn = $('#tOn'), tTemp = $('#tTemp'), tKw = $('#tKw');
  const accent = ctx.accentLight, roomL = ctx.roomLight;
  roomL.color.setHex(0xffc27a);
  function refreshTelemetry() {
    const on = devices.filter((d) => d.on).length;
    let w = 160; for (const d of devices) w += watts(d);
    const ac = byId.ac; const temp = ac.on ? ac.value : 19.0 + (currentPreset === 'day' ? 1.2 : 0);
    tOn.textContent = `Zapnuto ${on} z ${devices.length}`;
    tTemp.textContent = `${temp.toFixed(1).replace('.', ',')} °C`;
    tKw.textContent = `${(w / 1000).toFixed(2).replace('.', ',')} kW`;
  }
  // light zones of the baked shader: [device ids, box (glTF m), lamp position, reach r]
  const HALL = [-5.42, 0, -5.22, -0.10, 2.75, 2.95];
  const ZONES = [
    [['living'], HALL, [-2.40, 1.8, -3.40], 2.5], [['dining'], HALL, [-4.02, 1.8, 0.20], 2.2], [['kitchenPendant'], [-5.45, 0, 2.2, -3.05, 2.5, 5.80], [-4.6, 1.5, 4.6], 1.7],
    [['mezz'], [0.05, 1.5, -5.21, 2.38, 3.9, -1.0], [0.4, 3.1, -4.9], 2.6], [['master'], [2.52, 1.5, -5.21, 5.51, 3.9, -1.9], [5.2, 2.3, -3.45], 2.8],
    [['bath'], [3.76, 1.5, -1.79, 5.51, 3.9, 1.54], [5.0, 3.5, 0.5], 2.6], [['green'], [0.10, 1.5, 1.72, 2.72, 3.9, 5.72], [1.55, 3.6, 3.70], 3.0],
    [['study'], [2.84, 1.5, 1.66, 5.51, 3.9, 5.79], [4.10, 3.6, 3.70], 3.0], [['garageLight'], [2.90, -1.2, 1.56, 5.80, 1.38, 7.25], [4.36, 0.4, 3.6], 3.6],
    [['hearth'], HALL, [-4.8, 0.6, -3.75], 1.4],
    [['laundryLight'], [0.20, -1.2, -5.19, 5.46, 1.38, 1.50], [2.75, 0.6, -2.6], 3.6], [['boilerLight'], [0.20, -1.7, 1.93, 2.90, 1.38, 7.20], [1.9, 0.6, 4.4], 3.0],
    [['kutlochLight'], [-1.94, 2.70, 1.36, 0.06, 4.4, 6.04], [-0.1, 3.8, 2.4], 2.6], [['sklepLight'], [1.2, 0.2, -25.5, 5.7, 5.0, -21.0], [3.45, 2.6, -22.6], 3.2],
  ];
  const mv4 = ctx.materialsV4;
  ZONES.forEach(([, box, pos, r], i) => mv4.defineRoom(i, { box, pos, r }));
  function refreshZones() {
    ZONES.forEach(([ids], i) => { const lv = Math.max(...ids.map((id) => (byId[id].on ? byId[id].level : 0))); mv4.setRoomLevel(i, ids[0] === 'hearth' ? lv * 0.6 : lv * 0.75, { color: ids[0] === 'hearth' ? 0xff8a3c : 0xffb46b }); });
  }
  function refreshRoomLight() {
    refreshZones();
    const room = ctx.app.currentRoom; const r = ROOMS[room];
    let sum = 0;
    for (const d of devices) if ((d.type === 'light') && d.on && (d.room === room || (room === 'kitchen' && d.room === 'kitchen'))) sum += d.level;
    if (room === 'patio') { if (byId.strings.on) sum += byId.strings.level * 0.7; }
    if (r && r.light && sum > 0) {
      roomL.position.set(...r.light); roomL.intensity = Math.min(26, 11 * sum);
      roomL.color.setHex(room === 'garage' || room === 'bath' ? 0xf0f4ff : 0xffc27a);
    } else roomL.intensity = 0;
    if (byId.tv.on) { accent.position.set(-4.3, 1.3, -4.0); accent.intensity = 7; accent.color.setHex(0x9bbcff); }
    else if (currentPreset === 'evening' && byId.balcony.on) { accent.position.set(1.8, 4.2, 7.0); accent.intensity = 9; accent.color.setHex(0xffb060); } // balcony lantern glow
    else accent.intensity = 0;
  }

  // ------------------------------------------------------------ pins
  // tap / Enter = toggle the device, long press / right click = detail card
  const LONG_MS = 450;
  function bindPin(b, d) {
    let timer = 0, long = false, x0 = 0, y0 = 0;
    const stop = () => { clearTimeout(timer); timer = 0; b.classList.remove('is-pressed'); };
    b.title = 'Klepnutím přepnete, podržením otevřete detail';
    b.addEventListener('pointerdown', (e) => { if (e.button) return; long = false; x0 = e.clientX; y0 = e.clientY; b.classList.add('is-pressed'); timer = setTimeout(() => { long = true; stop(); openCard(d.id); }, LONG_MS); });
    b.addEventListener('pointermove', (e) => { if (timer && Math.hypot(e.clientX - x0, e.clientY - y0) > 8) { stop(); long = true; } });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, stop);
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); stop(); long = true; openCard(d.id); });
    b.addEventListener('click', (e) => { e.stopPropagation(); if (long) { long = false; return; } toggle(d.id); });
  }
  function toggle(id) { set(id, { on: !byId[id].on }); }
  const layer = $('#pinLayer');
  const pins = new Map();
  for (const d of devices) {
    const b = doc.createElement('button'); b.type = 'button'; b.className = 'pin device-pin'; b.dataset.id = d.id; b.setAttribute('aria-label', d.name);
    const dot = doc.createElement('i'), lbl = doc.createElement('span'), st = doc.createElement('em');
    dot.className = 'pin-dot'; lbl.className = 'pin-label'; lbl.textContent = d.short; st.className = 'pin-state';
    b.append(dot, lbl, st);
    bindPin(b, d);
    layer.appendChild(b);
    pins.set(d.id, { el: b, st, x: -999, y: -999, shown: false, vis: false, occ: false, on: null, txt: '' });
  }
  let pinsEnabled = true;
  const v3 = new THREE.Vector3(), ray = new THREE.Raycaster(), dirv = new THREE.Vector3();
  let frameN = 0;
  function occlusion() {   // one pin per call (round robin): raycasts against the merged shell are not free
    const d = devices[frameN % devices.length], p = pins.get(d.id);
    if (!p.shown) { p.occ = false; return; }
    dirv.copy(d.pin).sub(camera.position); const dist = dirv.length(); dirv.normalize();
    ray.set(camera.position, dirv); ray.far = dist - 0.25;
    p.occ = !!cutaway.firstHit(ray);
  }
  // pins fade while the view is being orbited (150 ms out, back 600 ms after the gesture ends)
  { let armed = false, back = 0;
    ctx.controls.addEventListener('start', () => { armed = true; clearTimeout(back); });
    ctx.controls.addEventListener('change', () => { if (armed) { armed = false; layer.classList.add('is-orbiting'); } });
    ctx.controls.addEventListener('end', () => { armed = false; clearTimeout(back); back = setTimeout(() => layer.classList.remove('is-orbiting'), 600); }); }
  function updatePins() {
    frameN++; occlusion(); applyGlassGlow();
    const w = window.innerWidth, h = window.innerHeight, fl = cutaway.floor;
    for (const d of devices) {
      const p = pins.get(d.id);
      let visible = pinsEnabled && d.showOn.includes(fl);
      let x = 0, y = 0;
      if (visible) {
        if (d.follow) d.pin.set(fx.vacuum.state.x, 0.55, fx.vacuum.state.z);
        v3.copy(d.pin).project(camera);
        x = (v3.x * 0.5 + 0.5) * w; y = (-v3.y * 0.5 + 0.5) * h;
        visible = v3.z < 1 && x > -20 && x < w + 20 && y > -20 && y < h + 20;
      }
      if (visible) {
        const rx = Math.round(x * 2) / 2, ry = Math.round(y * 2) / 2;
        if (rx !== p.x || ry !== p.y) { p.x = rx; p.y = ry; p.el.style.transform = `translate3d(${rx}px, ${ry}px, 0) translate(-50%, -50%)`; }
      }
      if (visible !== p.shown) { p.shown = visible; }
      const show = visible && !p.occ;
      if (show !== p.vis) { p.vis = show; p.el.classList.toggle('is-visible', show); p.el.classList.toggle('is-hidden', !show); }
      if (d.on !== p.on) { p.on = d.on; p.el.classList.toggle('is-on', d.on); }
      const txt = d.type === 'door' ? (d.on ? 'Otevřeno' : 'Zavřeno') : (d.on ? 'Zapnuto' : 'Vypnuto');
      if (txt !== p.txt) { p.txt = txt; p.st.textContent = txt; p.el.setAttribute('aria-label', `${d.name}: ${txt}`); p.el.setAttribute('aria-pressed', String(d.on)); }
    }
  }

  // ------------------------------------------------------------ inline control card (click only)
  const card = $('#deviceCard'), cardName = $('#cardName'), cardRoom = $('#cardRoom'), cardToggle = $('#cardToggle'), cardState = $('#cardState');
  const slWrap = $('#cardSliderWrap'), sl = $('#cardSlider'), slOut = $('#cardSliderOut'), slLabel = $('#cardSliderLabel'), cardActions = $('#cardActions');
  let selected = null; let cardX = 0, cardY = 0;
  const stateText = (d) => {
    if (d.type === 'door') return d.on ? 'Otevřeno' : 'Zavřeno';
    if (d.type === 'vacuum') return d.on ? 'Uklízí' : 'V dokovací stanici';
    if (d.type === 'climate') return d.on ? `Topí · ${d.value.toFixed(1).replace('.', ',')} °C` : 'Vypnuto';
    if (d.type === 'light' || d.type === 'strings') return d.on ? `Zapnuto · ${Math.round(d.level * 100)} %` : 'Vypnuto';
    return d.on ? 'Zapnuto' : 'Vypnuto';
  };
  function fillCard(d) {
    cardName.textContent = d.name; cardRoom.textContent = ROOM_LABEL[d.room] || d.room;
    cardToggle.setAttribute('aria-checked', String(d.on)); cardToggle.setAttribute('aria-label', d.name); cardState.textContent = stateText(d);
    const hasSlider = d.type === 'light' || d.type === 'strings' || d.type === 'climate';
    slWrap.hidden = !hasSlider;
    if (hasSlider) {
      if (d.type === 'climate') { sl.min = 16; sl.max = 26; sl.step = 0.5; sl.value = d.value; slLabel.textContent = 'Teplota'; slOut.textContent = `${d.value.toFixed(1).replace('.', ',')} °C`; }
      else { sl.min = 5; sl.max = 100; sl.step = 1; sl.value = Math.round(d.level * 100); slLabel.textContent = 'Jas'; slOut.textContent = `${Math.round(d.level * 100)} %`; }
    }
    cardActions.textContent = '';
    const acts = d.type === 'vacuum' ? [['Uklidit', 1], ['Do stanice', 0]] : d.type === 'door' ? d.actions : null;
    if (acts) for (const [label, val] of acts) { const b = doc.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', () => set(d.id, { on: !!val })); cardActions.appendChild(b); }
  }
  function openCard(id) {
    selected = id; const d = byId[id]; fillCard(d); card.hidden = false;
    pins.forEach((p, k) => p.el.classList.toggle('is-selected', k === id));
    positionCard(true);
  }
  function closeCard() { selected = null; card.hidden = true; pins.forEach((p) => p.el.classList.remove('is-selected')); }
  function positionCard(force) {
    if (!selected) return;
    const p = pins.get(selected); const w = window.innerWidth, h = window.innerHeight;
    if (!p.shown) { if (!card.hidden && !force) { /* keep card where it was */ } return; }
    const cw = 264, ch = card.offsetHeight || 190;
    let x = p.x + 26, y = p.y - ch / 2;
    if (x + cw > w - 10) x = p.x - 26 - cw;
    x = Math.max(10, Math.min(w - cw - 10, x)); y = Math.max(70, Math.min(h - ch - 130, y));
    if (force || x !== cardX || y !== cardY) { cardX = x; cardY = y; card.style.transform = `translate3d(${x}px, ${y}px, 0)`; }
  }
  cardToggle.addEventListener('click', () => { if (!selected) return; const d = byId[selected]; set(d.id, { on: !d.on }); });
  sl.addEventListener('input', () => { if (!selected) return; const d = byId[selected]; if (d.type === 'climate') set(d.id, { value: parseFloat(sl.value), on: true }); else set(d.id, { level: parseInt(sl.value, 10) / 100, on: true }); });
  $('#cardClose').addEventListener('click', closeCard);
  doc.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeCard(); closeDrawer(); } });
  // ------------------------------------------------------------ direct 3D interaction: click the lamp, TV, fireplace, vacuum or garage door itself
  // generous world-space hit boxes [x0, y0, z0, x1, y1, z1]; a box only counts when nothing visible (and not cut away) stands in front of it
  const HIT = {
    living: [[-2.80, 1.80, -3.80, -2.00, 2.30, -3.00]], dining: [[-4.28, 1.90, -0.51, -3.76, 2.26, 0.91]], kitchenPendant: [[-5.45, 1.40, 3.65, -5.05, 1.56, 5.75]],
    tv: [[-5.42, 0.94, -3.00, -5.28, 1.70, -1.70]], hearth: [[-5.34, 0.42, -4.20, -5.06, 1.08, -3.30]],
    laundryLight: [], boilerLight: [], mezz: [[0.12, 2.90, -5.18, 0.68, 3.35, -4.62]], master: [[5.05, 1.98, -4.72, 5.40, 2.45, -4.38], [5.05, 1.98, -2.52, 5.40, 2.45, -2.18]],
    bath: [[5.38, 2.62, 0.32, 5.50, 3.66, 0.92]],
    balcony: [[2.58, 2.42, 5.88, 2.82, 2.86, 6.12]], garageDoor: [[3.07, -1.12, 7.10, 5.58, 0.96, 7.66]], kutlochLight: [[-0.05, 3.83, 1.96, 0.06, 4.00, 2.26]], fire: [[-6.60, 0.50, -4.20, -6.24, 1.30, -3.30]],
  };
  const HUNG = { tv: ['f1', 'west'], bath: ['f2', 'east'], garageDoor: ['garage', 'front'] };   // sits on a wall: not clickable while that wall is cut away
  const gone = (id) => { const w = HUNG[id]; if (!w) return false; const c = cutaway.sides.find((q) => q.floor === w[0] && q.side === w[1]); return c.cur < (id === 'bath' ? 2.5 : 1); };
  const boxes = []; for (const [id, L] of Object.entries(HIT)) for (const b of L) boxes.push({ id, box: new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])) });
  const vacBox = { id: 'vacuum', box: new THREE.Box3() }; boxes.push(vacBox);
  const pickRay = new THREE.Raycaster(), ndc = new THREE.Vector2(), hitP = new THREE.Vector3();
  function pick(e, precise) {
    const r = ctx.canvas.getBoundingClientRect(); ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    pickRay.setFromCamera(ndc, camera); pickRay.far = Infinity;
    const V = fx.vacuum.state; vacBox.box.min.set(V.x - 0.22, 0, V.z - 0.22); vacBox.box.max.set(V.x + 0.22, 0.16, V.z + 0.22);
    let best = null, bd = Infinity;
    for (const b of boxes) {
      const d = byId[b.id]; if (!d.showOn.includes(cutaway.floor) || gone(b.id) || !pickRay.ray.intersectBox(b.box, hitP)) continue;
      const t = hitP.distanceTo(pickRay.ray.origin); if (t < bd) { bd = t; best = b; }
    }
    if (best && precise) { const h = cutaway.firstHit(pickRay); if (h && h.distance < bd - 0.12) return null; }
    return best && best.id;
  }
  let down = null, hover = 0;
  ctx.canvas.addEventListener('pointerdown', (e) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; });
  ctx.canvas.addEventListener('pointerup', (e) => {   // a drag is not a click
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const id = pick(e, true); if (id) toggle(id); else closeCard(); }
    down = null;
  });
  ctx.canvas.addEventListener('pointermove', (e) => { if (down || e.pointerType === 'touch' || performance.now() - hover < 60) return; hover = performance.now(); ctx.canvas.style.cursor = pick(e, false) ? 'pointer' : ''; });

  // ------------------------------------------------------------ drawer
  const drawer = $('#drawer'), btnControls = $('#btnControls'), list = $('#deviceList');
  function openDrawer() { drawer.classList.add('is-open'); drawer.setAttribute('aria-hidden', 'false'); btnControls.setAttribute('aria-expanded', 'true'); }
  function closeDrawer() { drawer.classList.remove('is-open'); drawer.setAttribute('aria-hidden', 'true'); btnControls.setAttribute('aria-expanded', 'false'); }
  const rows = new Map();
  for (const d of devices) {
    const li = doc.createElement('li');
    const name = doc.createElement('div'); name.className = 'name'; name.innerHTML = `<span></span><small></small>`;
    name.firstChild.textContent = d.name; name.lastChild.textContent = ROOM_LABEL[d.room];
    const sw = doc.createElement('button'); sw.type = 'button'; sw.className = 'switch'; sw.setAttribute('role', 'switch'); sw.setAttribute('aria-label', d.name); sw.innerHTML = '<i></i>';
    sw.addEventListener('click', () => set(d.id, { on: !d.on }));
    name.addEventListener('click', () => { closeDrawer(); const f = d.showOn[0]; ctx.jumpToRoom(d.room); setTimeout(() => openCard(d.id), 60); });
    li.append(name, sw); list.appendChild(li); rows.set(d.id, sw);
  }
  function refreshAll() {
    for (const d of devices) rows.get(d.id).setAttribute('aria-checked', String(d.on));
    if (selected) fillCard(byId[selected]);
    refreshTelemetry(); refreshRoomLight();
  }
  ctx.onRoomChange = () => refreshRoomLight();
  // rooms appear in the dock only for the chosen floor
  const roomBar = $('#roomBar');
  function syncDock(floor) {
    let n = 0; roomBar.querySelectorAll('button').forEach((b) => { b.hidden = !b.dataset.on.split(' ').includes(floor); if (!b.hidden) n++; });
    roomBar.classList.toggle('is-open', n > 0); roomBar.setAttribute('aria-hidden', String(n === 0));
  }
  ctx.onFloorChange = (f) => { syncDock(f); layer.classList.toggle('is-compact', f === 'both'); };   // 13 devices at once: dots, the label opens on hover / focus

  // ------------------------------------------------------------ UI binding
  function bindUI() {
    doc.querySelectorAll('#floorSwitch button').forEach((b) => b.addEventListener('click', () => { closeCard(); ctx.setFloor(b.dataset.floor); }));
    doc.querySelectorAll('#roomBar button').forEach((b) => b.addEventListener('click', () => { closeCard(); ctx.jumpToRoom(b.dataset.room); }));
    doc.querySelectorAll('#presetDock button').forEach((b) => b.addEventListener('click', () => setPreset(b.dataset.preset)));
    const setPins = (on) => { pinsEnabled = on; const o = $('#optPins'); o.classList.toggle('is-on', on); o.setAttribute('aria-checked', String(on)); if (!on) closeCard(); };
    $('#optPins').addEventListener('click', () => setPins(!pinsEnabled));
    btnControls.addEventListener('click', () => (drawer.classList.contains('is-open') ? closeDrawer() : openDrawer()));
    $('#drawerClose').addEventListener('click', closeDrawer);
    $('#allOff').addEventListener('click', () => { devices.filter((d) => d.type === 'light' || d.type === 'strings').forEach((d) => set(d.id, { on: false }, true)); refreshAll(); });
    $('#allOn').addEventListener('click', () => { devices.filter((d) => d.type === 'light' || d.type === 'strings').forEach((d) => set(d.id, { on: true }, true)); refreshAll(); });
    const flip = (el, fn) => el.addEventListener('click', () => { const on = el.getAttribute('aria-checked') !== 'true'; el.setAttribute('aria-checked', String(on)); el.classList.toggle('is-on', on); fn(on); });
    flip($('#optRotate'), (on) => { ctx.controls.autoRotate = on; ctx.controls.autoRotateSpeed = 0.8; });
    flip($('#optShadows'), (on) => { ctx.renderer.shadowMap.enabled = on; ctx.scene.traverse((o) => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); }); ctx.markShadows(); });
    refreshAll();
  }

  let acc = 0;
  function update(dt) {
    updatePins(); positionCard();
    acc += dt; if (acc > 0.5) { acc = 0; if (byId.vacuum.on) refreshTelemetry(); }
  }

  return { devices, byId, update, setPreset, toggleGarage, bindUI, set, toggle, openCard, closeCard, get preset() { return currentPreset; }, presets: Object.keys(PRESETS) };
}
