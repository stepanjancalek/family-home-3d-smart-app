// devices.js — smart-home registry, 3D device pins, inline control card, drawer, whole-house scene presets.
import * as THREE from 'three';

const ROOM_LABEL = { exterior: 'Exterior', balcony: 'Balcony', living: 'Living room', kitchen: 'Kitchen & Dining', mezzanine: 'Mezzanine', master: 'Master bedroom', bath: 'Bathroom', green: 'Green bedroom', study: 'Study', garage: 'Garage', patio: 'Patio' };

export function createDevices(ctx) {
  const { camera, renderer, $, fx, cutaway, ROOMS } = { ...ctx, fx: ctx.fx };
  const doc = document;

  // ------------------------------------------------------------ registry
  const L = (id, name, room, showOn, fixture, watts, pin, extra = {}) => ({ id, name, room, showOn, type: 'light', fixture, watts, pin: new THREE.Vector3(...pin), on: false, level: 0.8, ...extra });
  const devices = [
    L('living', 'Living Lights', 'living', ['1NP'], 'living', 38, [-2.40, 2.75, -3.40]),
    { id: 'tv', name: 'OLED TV', room: 'living', showOn: ['1NP'], type: 'tv', watts: 110, pin: new THREE.Vector3(-5.20, 2.05, -2.35), on: false, level: 1 },   // wall-mounted OLED TV, North of the Corten chimney breast
    { id: 'vacuum', name: 'Robot Vacuum', room: 'living', showOn: ['1NP'], type: 'vacuum', watts: 32, pin: new THREE.Vector3(-4.85, 0.55, -5.00), on: false, level: 1, follow: true },
    L('kitchenPendant', 'Kitchen Pendant', 'kitchen', ['1NP'], 'kitchen', 30, [-4.30, 2.5, 4.3]),
    L('dining', 'Dining Light', 'kitchen', ['1NP'], 'dining', 36, [-4.02, 2.5, 0.20]),
    L('mezz', 'Mezzanine Lamp', 'mezzanine', ['2NP'], 'mezz', 14, [1.2, 3.5, -3.4]),
    L('master', 'Master Bedside Lamps', 'master', ['2NP'], 'master', 16, [5.15, 2.95, -3.45]),
    L('bath', 'Bathroom Mirror Light', 'bath', ['2NP'], 'bath', 18, [5.15, 3.45, 0.62]),
    L('green', 'Green Room Light', 'green', ['2NP'], 'green', 18, [1.4, 4.0, 3.65]),
    L('study', 'Study Desk Lamp', 'study', ['2NP'], 'study', 8, [3.05, 3.3, 4.95]),
    L('balcony', 'Balcony Lantern', 'balcony', ['ext', '2NP'], 'balcony', 10, [2.75, 3.0, 6.0]),
    { id: 'garageDoor', name: 'Garage Door', room: 'garage', showOn: ['ext', 'garage'], type: 'door', watts: 0, pin: new THREE.Vector3(3.40, 1.7, 6.0), on: false, level: 1, actions: [['Open', 1], ['Close', 0]] },
    L('garageLight', 'Garage Light', 'garage', ['garage'], 'garage', 40, [2.85, 0.95, 1.8]),
    { id: 'fire', name: 'Outdoor Grill Fire', room: 'patio', showOn: ['ext'], type: 'fire', watts: 0, pin: new THREE.Vector3(-7.6, 2.4, -4.8), on: false, level: 1 },
    { id: 'strings', name: 'Patio String Light', room: 'patio', showOn: ['ext'], type: 'strings', watts: 25, pin: new THREE.Vector3(-7.05, 2.7, -0.35), on: false, level: 0.8 },
    { id: 'ac', name: 'Wallachian AC / Heat Pump', room: 'exterior', showOn: ['ext'], type: 'climate', watts: 0, pin: new THREE.Vector3(6.1, ctx.groundY(6.3, -3.0) + 1.05, -3.0), on: false, level: 0.5, value: 21.5 },   // above the heat pump, grounded on the LiDAR walkway
  ];
  const SHORT = {'living': 'Living', 'tv': 'OLED TV', 'vacuum': 'Robot', 'kitchenPendant': 'Kitchen', 'dining': 'Dining', 'mezz': 'Mezzanine', 'master': 'Master', 'bath': 'Bath', 'green': 'Green', 'study': 'Study', 'balcony': 'Balcony', 'garageDoor': 'Garage Door', 'garageLight': 'Garage Light', 'fire': 'Grill', 'strings': 'Patio', 'ac': 'Heat Pump'};
  devices.forEach((d) => { d.short = SHORT[d.id] || d.name; });
  const byId = Object.fromEntries(devices.map((d) => [d.id, d]));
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
      case 'door': cutaway.toggleDoor(d.on); break;
      case 'climate': fx.heatpump.setLevel(d.on ? Math.max(0.35, (d.value - 15) / 10) : 0); break;
    }
  }
  function set(id, patch, silent) {
    const d = byId[id]; Object.assign(d, patch); applyDevice(d);
    if (!silent) { refreshAll(); }
  }

  // ------------------------------------------------------------ scene presets
  const c = (h) => h;
  const PRESETS = {
    morning: { env: { lmInt: 1.15, aoInt: 0.75, sunAz: 1.25, sunEl: 0.28, sunInt: 2.1, sunCol: 0xffcf9a, hemiInt: 0.38, envInt: 0.5, exposure: 1.0, top: 0x6f97cf, mid: 0xf1c7a2, hor: 0xffdcc0, hemiSky: 0xffe2c8, hemiGnd: 0x4a5a34, fogNear: 55 },
      dev: { living: [1, 0.35], kitchenPendant: [1, 0.7], dining: [1, 0.4], bath: [1, 0.8], master: [0], mezz: [0], tv: [0], vacuum: [0], ac: [1, 0.5, 21.5], balcony: [0], garageDoor: [0], garageLight: [0], fire: [0], strings: [0], green: [0], study: [0] } },
    day: { env: { lmInt: 1.15, aoInt: 1.05, sunAz: 0.75, sunEl: 0.95, sunInt: 3.0, sunCol: 0xffe6bd, hemiInt: 0.24, envInt: 0.5, exposure: 0.95, top: 0x3d7fd0, mid: 0x8fc0ee, hor: 0xd8e8f0, hemiSky: 0xcfe3ff, hemiGnd: 0x3b4a2c, fogNear: 95 },
      dev: { living: [0], kitchenPendant: [0], dining: [0], bath: [0], master: [0], mezz: [0], tv: [0], vacuum: [1], ac: [0, 0.3, 20], balcony: [0], garageDoor: [0], garageLight: [0], fire: [0], strings: [0], green: [0], study: [0] } },
    dinner: { night: true, dusk: 0.5, env: { lmInt: 0.14, aoInt: 1.05, sunAz: -1.05, sunEl: 0.07, sunInt: 0.16, sunCol: 0xff9548, hemiInt: 0.07, envInt: 0.09, exposure: 0.95, top: 0x161e2e, mid: 0x2a2b3f, hor: 0x5a4036, hemiSky: 0xffa070, hemiGnd: 0x2c2518, fogNear: 50 }, glass: 0.5,
      dev: { living: [1, 0.18], kitchenPendant: [1, 0.5], dining: [1, 1], mezz: [1, 0.3], bath: [0], master: [0], tv: [0], vacuum: [0], ac: [1, 0.4, 21.5], balcony: [1, 0.8], strings: [1, 0.9], fire: [1], garageDoor: [0], garageLight: [0], green: [0], study: [0] } },
    evening: { night: true, dusk: 0.45, env: { lmInt: 0.10, aoInt: 1.05, sunAz: -0.5, sunEl: -0.04, sunInt: 0.0, sunCol: 0x6f7fd0, hemiInt: 0.05, envInt: 0.07, exposure: 0.95, top: 0x0b1020, mid: 0x161e2e, hor: 0x2a3146, hemiSky: 0x5f6fc0, hemiGnd: 0x161a24, fogNear: 40 }, glass: 0.9,
      dev: { living: [1, 0.8], kitchenPendant: [1, 0.6], dining: [1, 0.5], mezz: [1, 0.7], master: [1, 0.6], bath: [1, 0.5], green: [1, 0.5], study: [1, 0.6], balcony: [1, 1], strings: [1, 0.8], fire: [1], tv: [0], vacuum: [0], ac: [1, 0.5, 22], garageDoor: [0], garageLight: [0] } },
    movie: { env: { lmInt: 0.15, aoInt: 0.9, sunAz: -0.4, sunEl: 0.55, sunInt: 0.22, sunCol: 0x7f96d0, hemiInt: 0.14, envInt: 0.12, exposure: 1.32, top: 0x05080f, mid: 0x0b1428, hor: 0x1b2540, hemiSky: 0x4f63a0, hemiGnd: 0x15181c, fogNear: 40 },
      dev: { living: [1, 0.08], tv: [1], mezz: [1, 0.15], kitchenPendant: [0], dining: [0], master: [0], bath: [0], green: [0], study: [0], balcony: [0], strings: [0], fire: [0], vacuum: [0], ac: [1, 0.5, 22], garageDoor: [0], garageLight: [0] } },
    away: { env: { lmInt: 1.15, aoInt: 0.75, sunAz: 0.4, sunEl: 0.8, sunInt: 1.25, sunCol: 0xe8eef5, hemiInt: 0.5, envInt: 0.55, exposure: 1.0, top: 0x7d8da0, mid: 0xa9b5c1, hor: 0xc6ced4, hemiSky: 0xd5dde6, hemiGnd: 0x3b4a2c, fogNear: 45 },
      dev: { living: [0], kitchenPendant: [0], dining: [0], mezz: [0], master: [0], bath: [0], green: [0], study: [0], balcony: [0], strings: [0], fire: [0], tv: [0], vacuum: [1], ac: [1, 0.15, 16], garageDoor: [0], garageLight: [0] } },
  };
  let currentPreset = 'day';
  // warm interior light spilling out of the windows (evening / dinner): emissive on the shell glass
  const glassMats = new Set();
  ctx.cutaway.world.traverse((o) => { if (o.isMesh && o.material && /glass/i.test(o.material.name) && o.material.emissive) glassMats.add(o.material); });
  function setGlassGlow(v) { glassMats.forEach((m) => { m.emissive.setHex(0xffa850); m.emissiveIntensity = v; }); }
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
    setGlassGlow(p.glass || 0);
    if (ctx.studio) ctx.studio.setNight(!!p.night);
    if (ctx.fx && ctx.fx.setDusk) ctx.fx.setDusk(p.dusk || 0);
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
    tOn.textContent = `${on} of ${devices.length} on`;
    tTemp.textContent = `${temp.toFixed(1)}°C`;
    tKw.textContent = `${(w / 1000).toFixed(2)} kW`;
  }
  function refreshRoomLight() {
    const room = ctx.app.currentRoom; const r = ROOMS[room];
    let sum = 0;
    for (const d of devices) if ((d.type === 'light') && d.on && (d.room === room || (room === 'kitchen' && d.room === 'kitchen'))) sum += d.level;
    if (room === 'patio') { if (byId.strings.on) sum += byId.strings.level * 0.7; }
    if (r && r.light && sum > 0) {
      roomL.position.set(...r.light); roomL.intensity = Math.min(26, 11 * sum);
      roomL.color.setHex(room === 'garage' || room === 'green' || room === 'bath' ? 0xf0f4ff : 0xffc27a);
    } else roomL.intensity = 0;
    if (byId.tv.on) { accent.position.set(-4.3, 1.3, -4.0); accent.intensity = 7; accent.color.setHex(0x9bbcff); }
    else if (currentPreset === 'dinner' && byId.dining.on) { accent.position.set(-4.02, 2.0, 0.20); accent.intensity = 14; accent.color.setHex(0xffc060); } // golden pool over the Minotti table
    else if (currentPreset === 'evening' && byId.balcony.on) { accent.position.set(1.8, 4.2, 7.0); accent.intensity = 9; accent.color.setHex(0xffb060); } // balcony lantern glow
    else accent.intensity = 0;
  }

  // ------------------------------------------------------------ pins
  const layer = $('#pinLayer');
  const pins = new Map();
  for (const d of devices) {
    const b = doc.createElement('button'); b.type = 'button'; b.className = 'pin device-pin'; b.dataset.id = d.id; b.setAttribute('aria-label', d.name);
    const dot = doc.createElement('i'), lbl = doc.createElement('span'), st = doc.createElement('em');
    dot.className = 'pin-dot'; lbl.className = 'pin-label'; lbl.textContent = d.short; st.className = 'pin-state';
    b.append(dot, lbl, st);
    b.addEventListener('click', (e) => { e.stopPropagation(); openCard(d.id); });
    layer.appendChild(b);
    pins.set(d.id, { el: b, st, x: -999, y: -999, shown: false, vis: false, occ: false, on: null, txt: '' });
  }
  let pinsEnabled = true;
  const v3 = new THREE.Vector3(), ray = new THREE.Raycaster(), dirv = new THREE.Vector3();
  let frameN = 0;
  const meshVisible = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  function occlusion() {
    const blockers = cutaway.struct.filter(meshVisible);
    for (const d of devices) {
      const p = pins.get(d.id); if (!p.shown) { p.occ = false; continue; }
      dirv.copy(d.pin).sub(camera.position); const dist = dirv.length(); dirv.normalize();
      ray.set(camera.position, dirv); ray.far = dist - 0.25;
      p.occ = ray.intersectObjects(blockers, false).length > 0;
    }
  }
  function updatePins() {
    if ((frameN++ % 6) === 0) occlusion();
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
      const txt = d.type === 'door' ? (d.on ? 'Open' : 'Closed') : (d.on ? 'On' : 'Off');
      if (txt !== p.txt) { p.txt = txt; p.st.textContent = txt; }
    }
  }

  // ------------------------------------------------------------ inline control card (click only)
  const card = $('#deviceCard'), cardName = $('#cardName'), cardRoom = $('#cardRoom'), cardToggle = $('#cardToggle'), cardState = $('#cardState');
  const slWrap = $('#cardSliderWrap'), sl = $('#cardSlider'), slOut = $('#cardSliderOut'), slLabel = $('#cardSliderLabel'), cardActions = $('#cardActions');
  let selected = null; let cardX = 0, cardY = 0;
  const stateText = (d) => {
    if (d.type === 'door') return d.on ? 'Open' : 'Closed';
    if (d.type === 'vacuum') return d.on ? 'Cleaning' : 'Docked';
    if (d.type === 'climate') return d.on ? `Heating · ${d.value.toFixed(1)}°C` : 'Off';
    if (d.type === 'light' || d.type === 'strings') return d.on ? `On · ${Math.round(d.level * 100)}%` : 'Off';
    return d.on ? 'On' : 'Off';
  };
  function fillCard(d) {
    cardName.textContent = d.name; cardRoom.textContent = ROOM_LABEL[d.room] || d.room;
    cardToggle.setAttribute('aria-checked', String(d.on)); cardState.textContent = stateText(d);
    const hasSlider = d.type === 'light' || d.type === 'strings' || d.type === 'climate';
    slWrap.hidden = !hasSlider;
    if (hasSlider) {
      if (d.type === 'climate') { sl.min = 16; sl.max = 26; sl.step = 0.5; sl.value = d.value; slLabel.textContent = 'Setpoint'; slOut.textContent = `${d.value.toFixed(1)}°C`; }
      else { sl.min = 5; sl.max = 100; sl.step = 1; sl.value = Math.round(d.level * 100); slLabel.textContent = 'Brightness'; slOut.textContent = `${Math.round(d.level * 100)}%`; }
    }
    cardActions.textContent = '';
    const acts = d.type === 'vacuum' ? [['Start', 1], ['Dock', 0]] : d.type === 'door' ? d.actions : null;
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
  // click on empty canvas closes the card (a drag is not a click)
  let down = null;
  ctx.canvas.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  ctx.canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) closeCard(); down = null; });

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

  // ------------------------------------------------------------ UI binding
  function bindUI() {
    doc.querySelectorAll('#floorSwitch button').forEach((b) => b.addEventListener('click', () => { closeCard(); ctx.setFloor(b.dataset.floor); }));
    doc.querySelectorAll('#roomBar button').forEach((b) => b.addEventListener('click', () => { closeCard(); ctx.jumpToRoom(b.dataset.room); }));
    doc.querySelectorAll('#presetDock button').forEach((b) => b.addEventListener('click', () => setPreset(b.dataset.preset)));
    const setPins = (on) => { pinsEnabled = on; $('#btnPins').classList.toggle('is-active', on); $('#btnPins').setAttribute('aria-pressed', String(on)); const o = $('#optPins'); o.classList.toggle('is-on', on); o.setAttribute('aria-checked', String(on)); if (!on) closeCard(); };
    $('#btnPins').addEventListener('click', () => setPins(!pinsEnabled));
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

  return { devices, byId, update, setPreset, toggleGarage, bindUI, set, openCard, closeCard, get preset() { return currentPreset; }, presets: Object.keys(PRESETS) };
}
