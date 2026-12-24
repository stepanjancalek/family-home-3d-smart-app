// ui.js — glass HUD: sun scrubber, lighting and systems panels, room inspector, device card, optional 3D pins, direct picking in the model.
import * as THREE from 'three';
import { ROOMS as INFO, FLOORS, GROUPS, roomArea } from './devices.js';
import { clock, T_MIN, T_MAX } from './solar.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const cz = (v, n = 1) => Number(v).toFixed(n).replace('.', ',');
const X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';

export function createUI(ctx) {
  const { devices: D, camera, cutaway } = ctx, rooms = ctx.ROOMS;
  // ------------------------------------------------------------------ building blocks (each returns { el, sync })
  const button = (label, fn, cls = 'btn') => { const b = el('button', cls, label); b.type = 'button'; b.addEventListener('click', fn); return b; };
  const toggleSwitch = (d) => { const b = el('button', 'sw'); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', d.name); b.append(el('i')); b.addEventListener('click', (e) => { e.stopPropagation(); D.toggle(d.id); }); return { el: b, sync() { b.setAttribute('aria-checked', String(D.isOn(d))); } }; };
  const range = (label, min, max, step, get, set, fmt) => {
    const w = el('div', 'field'), l = el('label'), n = el('span', '', label), o = el('b'), i = el('input'); Object.assign(i, { type: 'range', min, max, step }); i.setAttribute('aria-label', label); l.append(n, o); w.append(l, i);
    i.addEventListener('input', () => { set(parseFloat(i.value)); }); const sync = () => { const v = get(); if (document.activeElement !== i || Math.abs(i.value - v) > step * 2) i.value = v; o.textContent = fmt(v); i.style.setProperty('--p', `${((v - min) / (max - min)) * 100}%`); }; return { el: w, sync };
  };
  const choice = (opts, get, set) => { const w = el('div', 'btns'), bs = opts.map(([v, l]) => [v, button(l, () => set(v))]); w.append(...bs.map((b) => b[1])); return { el: w, sync() { const g = get(); bs.forEach(([v, b]) => b.classList.toggle('is-active', v === g)); } }; };
  const facts = (list) => { const w = el('div', 'facts'), cells = list.map(([label, get]) => { const c = el('div'), b = el('b'); c.append(el('small', '', label), b); w.append(c); return [b, get]; }); return { el: w, sync() { cells.forEach(([b, g]) => { b.textContent = g(); }); } }; };
  const meter = (get, cls = '') => { const w = el('div', `meter ${cls}`), i = el('i'); w.append(i); return { el: w, sync() { i.style.width = `${get()}%`; } }; };
  const act = (d, list) => { const w = el('div', 'btns'); for (const [l, a, arg, cls] of list) w.append(button(l, () => D.callAction(d.id, a, arg), `btn ${cls || ''}`)); return { el: w, sync() {} }; };

  // ------------------------------------------------------------------ controls of one device (shared by the card and the systems panel)
  function controls(d) {
    const s = d.state, out = [];
    switch (d.type) {
      case 'light': if (d.dimmable) out.push(range('Jas', 5, 100, 1, () => Math.round(s.level * 100), (v) => D.callAction(d.id, 'set_level', v / 100), (v) => `${v} %`)); break;
      case 'vacuum': out.push(facts([['Baterie', () => `${s.battery_pct} %`], ['Voda', () => `${s.water_tank_pct} %`], ['Uklizeno', () => `${cz(s.last_area_m2)} m²`], ['Režim', () => 'Vysát a vytřít']]), act(d, [['Uklidit', 'start_clean', undefined, 'is-main'], ['Pozastavit', 'pause'], ['Do stanice', 'return_to_dock'], ['Vyprat mopy', 'wash_mop'], ['Vysypat nádobu', 'empty_bin']])); break;
      case 'tv': out.push(choice([['HDMI 1 (eARC)', 'HDMI 1'], ['HDMI 2', 'HDMI 2'], ['TV', 'Televize'], ['YouTube', 'YouTube']], () => s.source, (v) => D.callAction(d.id, 'set_source', v))); break;
      case 'soundbar': out.push(range('Hlasitost', 0, 100, 1, () => s.volume, (v) => D.callAction(d.id, 'set_volume', v), (v) => (s.muted ? 'ztlumeno' : `${v}`)), choice([['Cinema', 'Film'], ['Music', 'Hudba'], ['Night', 'Noc']], () => s.mode, (v) => D.callAction(d.id, 'set_mode', v)), act(d, [['Ztlumit', 'toggle_mute']])); break;
      case 'alarm': out.push(choice([['armed_home', 'Doma'], ['armed_away', 'Nepřítomnost'], ['disarmed', 'Odjistit']], () => s.mode, (v) => D.callAction(d.id, { armed_home: 'arm_home', armed_away: 'arm_away', disarmed: 'disarm' }[v]))); break;
      case 'pir': { const w = el('div', 'btns'); s.sensors.forEach((n, i) => w.append(button(n, () => D.callAction(d.id, 'test_motion', i)))); const f = el('div', 'field'); f.append(el('label', '', 'Zkouška pohybu')); f.append(w); w.style.marginTop = '6px'; out.push({ el: f, sync() {} }); break; }
      case 'pump': out.push(facts([['Tlak', () => `${cz(s.pressure_bar)} bar`], ['Průtok', () => `${s.flow_lpm} l/min`]]), meter(() => (s.pressure_bar / 4) * 100, 'is-blue'), act(d, [['Zkouška čerpadla', 'test_pump']])); break;
      case 'irrigation': { const w = el('div', 'zones'), rs = s.zones.map((z) => { const r = el('div', 'row'), n = el('div', 'n'), sm = el('small'), b = el('button', 'sw'); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', z.name); b.append(el('i')); b.addEventListener('click', () => D.callAction(d.id, 'toggle_zone', z.id)); n.append(el('b', '', z.name), sm); r.append(n, b); w.append(r); return [z, sm, b]; });
        out.push({ el: w, sync() { for (const [z, sm, b] of rs) { sm.textContent = z.active ? `zbývá ${Math.floor(z.left_s / 60)}:${String(Math.floor(z.left_s % 60)).padStart(2, '0')}` : `${z.duration_min} min`; b.setAttribute('aria-checked', String(z.active)); } } }, act(d, [['Zastavit vše', 'stop_all'], ['Odložit kvůli dešti', 'toggle_rain_delay']])); break; }
      case 'boiler': out.push(facts([['Spaliny', () => `${Math.round(s.flue_temp_c)} °C`], ['Voda', () => `${cz(s.water_temp_c)} °C`]])); break;
      case 'buffer': out.push(facts([['Nahoře', () => `${s.top_temp_c} °C`], ['Dole', () => `${s.bottom_temp_c} °C`], ['Teplá voda', () => `${s.dhw_temp_c} °C`], ['Nabití', () => `${Math.round(s.charge_pct)} %`]]), meter(() => s.charge_pct, 'is-heat')); break;
      case 'thermostat': out.push(range('Teplota v domě', 16, 25, 0.5, () => s.target_indoor_c, (v) => D.callAction(d.id, 'set_target_temp', v), (v) => `${cz(v)} °C`), facts([['Topná voda', () => `${Math.round(s.supply_temp_c)} °C`], ['Venku', () => `${s.outdoor_temp_c} °C`]]), choice([['heating_and_dhw', 'Topení a voda'], ['dhw_only', 'Jen voda'], ['off', 'Vypnout']], () => s.mode, (v) => D.callAction(d.id, 'set_mode', v))); break;
      case 'gas': out.push(facts([['Výkon', () => `${s.modulation_pct} %`], ['Tlak', () => `${cz(s.pressure_bar)} bar`]])); break;
      case 'cover': out.push(range('Otevření', 0, 100, 1, () => (cutaway.door.moving ? s.open_pct : Math.round(cutaway.door.target * 100)), (v) => D.callAction(d.id, 'set_position', v), (v) => `${v} %`), act(d, [['Otevřít', 'open', undefined, 'is-main'], ['Zastavit', 'stop'], ['Zavřít', 'close']])); break;
      case 'blinds': out.push(range('Zatažení', 0, 100, 1, () => s.position_pct, (v) => D.callAction(d.id, 'set_position', v), (v) => `${v} %`), range('Náklon lamel', 0, 80, 1, () => s.tilt_deg, (v) => D.callAction(d.id, 'set_tilt', v), (v) => `${v}°`)); break;
    }
    return out;
  }
  const live = new Set();                                       // mounted widgets that follow the state
  const mount = (parent, parts) => { for (const p of parts) { parent.append(p.el); p.sync(); } return parts; };
  const stateLine = (d) => { const w = el('div', 'state'), t = el('span'), sw = toggleSwitch(d); w.append(t, sw.el); return { el: w, sync() { t.textContent = D.text(d); sw.sync(); } }; };

  // ------------------------------------------------------------------ device card
  const card = $('#deviceCard'); let sel = null, cardParts = [], anchor = new THREE.Vector3(), cx = 0, cy = 0;
  function openCard(id) {
    const d = D.byId[id]; if (!d) return; sel = id; card.textContent = ''; card.hidden = false; const h = el('div', 'head'), n = el('div'), x = button('', closeCard, 'x'); x.innerHTML = X; x.setAttribute('aria-label', 'Zavřít'); n.append(el('h2', '', d.name), el('div', 'sub', INFO[d.room].label)); h.append(n, x); card.append(h);
    cardParts = mount(card, [stateLine(d), ...controls(d)]); $$('.pin').forEach((p) => p.classList.toggle('is-selected', p.dataset.id === id)); place(true);
  }
  function closeCard() { sel = null; card.hidden = true; cardParts = []; $$('.pin.is-selected').forEach((p) => p.classList.remove('is-selected')); }
  function pinPos(d, out) { if (d.type === 'vacuum' && ctx.fx.vacuum.active) return out.set(ctx.fx.vacuum.state.x, 0.35, ctx.fx.vacuum.state.z); return out.set(...d.pin); }
  function place(force) {
    if (!sel) return; const W = innerWidth, H = innerHeight, w = card.offsetWidth, h = card.offsetHeight; pinPos(D.byId[sel], anchor).project(camera);
    let x = (anchor.x * 0.5 + 0.5) * W + 30, y = (-anchor.y * 0.5 + 0.5) * H - h / 2; if (anchor.z > 1 || W < 720) { x = W - w - 14; y = H - h - 190; } if (x + w > W - 12) x -= w + 60;
    x = Math.max(12, Math.min(W - w - 12, x)); y = Math.max(136, Math.min(H - h - 132, y)); if (force) { cx = x; cy = y; } else { cx += (x - cx) * 0.2; cy += (y - cy) * 0.2; } card.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
  }

  // ------------------------------------------------------------------ rows + panels
  const rowOf = (d, dim = false) => { const r = el('div', 'row'), n = button('', () => { focus(d); }, 'n'), b = el('b', '', d.name), sm = el('small'), sw = toggleSwitch(d); n.append(b, sm); r.append(n, sw.el); return { el: r, sync() { sm.textContent = D.text(d); sw.sync(); } }; };
  function focus(d) { ctx.showRoom(d.room); setTimeout(() => openCard(d.id), 80); if (innerWidth < 720) closePanels(); }
  const panels = { lights: [$('#panelLights'), $('#btnLights')], systems: [$('#panelSystems'), $('#btnSystems')] }; const parts = { lights: [], systems: [] };
  function closePanels() { for (const [p, b] of Object.values(panels)) { p.classList.remove('is-open'); p.setAttribute('aria-hidden', 'true'); b.setAttribute('aria-expanded', 'false'); } roomCardVis(); }
  function openPanel(k) { const [p, b] = panels[k], was = p.classList.contains('is-open'); closePanels(); if (!was) { p.classList.add('is-open'); p.setAttribute('aria-hidden', 'false'); b.setAttribute('aria-expanded', 'true'); parts[k].forEach((q) => q.sync()); } roomCardVis(); }
  const panelHead = (p, title) => { const h = el('div', 'head'), x = button('', closePanels, 'x'); x.innerHTML = X; x.setAttribute('aria-label', 'Zavřít'); h.append(el('h2', '', title), x); p.append(h); };
  { // lighting
    const [p] = panels.lights; panelHead(p, 'Osvětlení'); const s = el('div', 'scroll'); p.append(s); const K = parts.lights;
    s.append(el('h3', '', 'Světelné scény')); const sc = choice([['auto', 'Automaticky podle slunce'], ['cozy', 'Večerní pohoda'], ['uplights', 'Sloupy a bambus'], ['all_on', 'Rozsvítit vše'], ['all_off', 'Zhasnout vše']], () => (D.scene === 'auto' && !D.autoLights ? '' : D.scene), (v) => { D.setScene(v); K.forEach((q) => q.sync()); }); sc.el.className = 'chips'; s.append(sc.el); K.push(sc);
    s.append(el('h3', '', 'Nálada domu')); const md = choice(ctx.presetList, () => ctx.preset(), (v) => ctx.setPreset(v)); md.el.className = 'chips'; s.append(md.el); K.push(md);
    for (const [f, label] of [['1NP', FLOORS['1NP']], ['2NP', FLOORS['2NP']], ['1PP', FLOORS['1PP']], ['Exterior', FLOORS.Exterior], ['Cellar', FLOORS.Cellar]]) { s.append(el('h3', '', label)); K.push(...mount(s, D.devices.filter((d) => d.type === 'light' && d.floor === f).map((d) => rowOf(d)))); }
  }
  { // systems
    const [p] = panels.systems; panelHead(p, 'Systémy domu'); const t = el('div', 'tabs'), s = el('div', 'scroll'); p.append(t, s); let cur = 'cleaning';
    const show = (g) => { cur = g; [...t.children].forEach((b) => b.classList.toggle('is-active', b.dataset.g === g)); s.textContent = ''; parts.systems = []; for (const d of D.devices.filter((q) => q.group === g)) { const w = el('div', 'sys'), h = el('div', 'head'), n = el('div'); n.append(el('h2', '', d.name), el('div', 'sub', INFO[d.room].label)); h.append(n, button('Ukázat v domě', () => focus(d), 'link')); w.append(h); parts.systems.push(...mount(w, [stateLine(d), ...controls(d)])); s.append(w); } };
    for (const [g, label] of GROUPS.filter((q) => q[0] !== 'lighting')) { const b = button(label, () => show(g), ''); b.dataset.g = g; t.append(b); } show(cur);
  }
  $('#btnLights').addEventListener('click', () => openPanel('lights')); $('#btnSystems').addEventListener('click', () => openPanel('systems'));

  // ------------------------------------------------------------------ room inspector
  const room = $('#roomCard'); let roomId = null, roomParts = [], roomClosed = false;
  function setRoom(id) {
    roomId = id; roomClosed = false; room.textContent = ''; roomParts = []; const r = INFO[id]; if (!r) { room.hidden = true; return; }
    const h = el('div', 'head'), n = el('div'), x = button('', () => { roomClosed = true; roomCardVis(); }, 'x'); x.innerHTML = X; x.setAttribute('aria-label', 'Zavřít'); const a = roomArea(id), sub = el('div', 'sub'); n.append(el('h2', '', r.label), sub); h.append(n, x); room.append(h);
    const T = () => D.byId.heat_viessmann_ctrl.state, off = { garage: -9, kotelna: 2, pradelna: -1, sklep: -11, bath: 1.5, master: -1.5, kutloch: -2.5 };
    roomParts.push({ el: null, sync() { const out = r.floor === 'Exterior', t = out ? T().outdoor_temp_c : (T().mode === 'heating_and_dhw' ? T().target_indoor_c : 17.5) + (off[id] || 0); sub.textContent = [out ? 'Exteriér' : FLOORS[r.floor].split(' · ')[0], a ? `${cz(a)}\u00a0m²` : null, `${cz(t)}\u00a0°C`].filter(Boolean).join(' · '); } });
    const list = el('div'); list.style.marginTop = '10px'; room.append(list); roomParts.push(...mount(list, D.devices.filter((d) => d.room === id || (id === 'zahrada' && d.id === 'water_irrigation_ctrl') || (id === 'dining' && d.id === 'light_living_pillar_uplights') || (id === 'mezzanine' && d.id === 'light_stair_art') || (id === 'satna' && d.id === 'light_1pp_closet') || (id === 'patio' && d.id === 'light_dining_linear')).map((d) => rowOf(d)))); roomParts[0].sync(); roomCardVis();
  }
  function roomCardVis() { const open = Object.values(panels).some(([p]) => p.classList.contains('is-open')); room.hidden = !roomId || !INFO[roomId] || roomClosed || open; }

  // ------------------------------------------------------------------ dock
  const FL = { ext: ['exterior', 'patio', 'zahrada', 'sklepkulna'], both: ['living', 'dining', 'kitchen', 'mezzanine', 'master', 'bath'], '1NP': ['living', 'dining', 'kitchen', 'hall', 'wc'], '2NP': ['mezzanine', 'master', 'bath', 'green', 'study', 'kutloch'], garage: ['garage', 'kotelna', 'pradelna', 'satna'], sklep: ['sklep'] };
  const bar = $('#roomBar'); let shownFloor = null;
  function syncDock(floor, roomSel, inside) {
    $$('#floorSwitch button').forEach((b) => b.classList.toggle('is-active', b.dataset.floor === floor));
    if (floor !== shownFloor) { shownFloor = floor; bar.textContent = ''; for (const id of FL[floor] || []) { const b = button(rooms[id].label || INFO[id].label, () => ctx.showRoom(id), ''); b.dataset.room = id; bar.append(b); } }
    $$('button', bar).forEach((b) => { const on = b.dataset.room === roomSel; b.classList.toggle('is-active', on); if (on) bar.scrollTo({ left: b.offsetLeft - bar.clientWidth / 2 + b.clientWidth / 2, behavior: 'smooth' }); });
    $$('#viewMode button').forEach((b) => { b.classList.toggle('is-active', (b.dataset.view === 'inside') === inside); });
  }
  $$('#floorSwitch button').forEach((b) => b.addEventListener('click', () => { closeCard(); ctx.showFloor(b.dataset.floor); }));
  $$('#viewMode button').forEach((b) => b.addEventListener('click', () => ctx.setInside(b.dataset.view === 'inside')));

  // ------------------------------------------------------------------ sun scrubber
  const slider = $('#timeSlider'), icon = $('#sunIcon'); slider.min = T_MIN; slider.max = T_MAX; let dragging = false;
  slider.addEventListener('input', () => { dragging = true; ctx.setTime(parseFloat(slider.value)); }); slider.addEventListener('change', () => { dragging = false; });
  $$('#timePresets button').forEach((b) => b.addEventListener('click', () => ctx.setTime(parseFloat(b.dataset.time), { glide: true, ask: true })));
  function syncTime(e, target) { if (!dragging) slider.value = e.time; $('#clock').textContent = clock(e.time); $('#sunInfo').textContent = e.el > 0 ? `Slunce ${Math.round(e.el)}° nad obzorem` : 'Slunce pod obzorem'; icon.className = e.el < -1 ? 'is-night' : e.el < 9 ? 'is-low' : ''; $$('#timePresets button').forEach((b) => b.classList.toggle('is-active', Math.abs(parseFloat(b.dataset.time) - target) < 0.02)); }

  // ------------------------------------------------------------------ pins (off by default) + picking
  const layer = $('#pinLayer'), pins = []; let pinsOn = false, frame = 0; const v = new THREE.Vector3(), ray = new THREE.Raycaster(), dir = new THREE.Vector3();
  for (const d of D.devices) { const b = button('', () => openCard(d.id), 'pin'); b.dataset.id = d.id; b.append(el('i'), el('span', '', d.name)); b.setAttribute('aria-label', d.name); layer.append(b); pins.push({ d, b, occ: false, vis: false, x: 0, y: 0 }); }
  const floorShown = (d) => { const f = cutaway.floor, i = cutaway.state.inside || !cutaway.cutawayEnabled; if (d.floor === 'Exterior') return cutaway.groups.exterior.visible; if (i) return d.pin && camera.position.distanceTo(v.set(...d.pin)) < 7; if (d.floor === 'Cellar') return f === 'sklep' || f === 'ext'; if (d.floor === '1PP') return f === 'garage' || f === '1NP'; if (d.floor === '1NP') return f === '1NP' || f === 'both'; return f === '2NP' || f === 'both'; };
  function setPins(on) { pinsOn = on; const b = $('#btnPins'); b.setAttribute('aria-pressed', String(on)); if (!on) pins.forEach((p) => { p.vis = false; p.b.classList.remove('is-visible'); }); }
  $('#btnPins').addEventListener('click', () => setPins(!pinsOn));
  ctx.controls.addEventListener('start', () => layer.classList.add('is-orbiting')); ctx.controls.addEventListener('end', () => layer.classList.remove('is-orbiting'));
  function updatePins() {
    if (!pinsOn) return; frame++; const W = innerWidth, H = innerHeight;
    if (frame % 3 === 0) { const p = pins[(frame / 3) % pins.length]; if (floorShown(p.d)) { pinPos(p.d, v); dir.copy(v).sub(camera.position); const L = dir.length(); ray.set(camera.position, dir.normalize()); ray.far = L - 0.3; p.occ = !!cutaway.firstHit(ray); } }
    for (const p of pins) { let on = floorShown(p.d) && !p.occ; if (on) { pinPos(p.d, v).project(camera); p.x = (v.x * 0.5 + 0.5) * W; p.y = (-v.y * 0.5 + 0.5) * H; on = v.z < 1 && p.x > 0 && p.x < W && p.y > 0 && p.y < H; if (on) p.b.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`; } if (on !== p.vis) { p.vis = on; p.b.classList.toggle('is-visible', on); } }
  }
  // hit boxes: the real mesh bounds of every device, small boxes around every lamp
  const boxes = []; const B = (id, re, grow = 0.03) => { const b = cutaway.nodeBox(re); if (b) boxes.push({ id, b: b.expandByScalar(grow) }); };
  for (const c of Object.values(ctx.lighting.circuits)) if (!c.extra) for (const p of c.pts) if (!p.role || p.role === 'glow_fill') { const r = Math.min(0.32, 0.07 + (p.r || 0.05) * 0.8), q = new THREE.Vector3(...p.p); boxes.push({ id: c.id, b: new THREE.Box3(q.clone().subScalar(r), q.clone().addScalar(r)) }); }
  B('media_tv_living', /^LR_TV_Screen/); B('media_soundbar_living', /^LR_Soundbar/); B('sec_keypad_entry', /^Sec_Keypad/, 0.05); B('water_hydrofor_main', /^Sklep_Hydrofor_System$/); B('water_irrigation_ctrl', /^Sklep_Irrigation/, 0.05); B('heat_wood_boiler', /^Boiler_Wood_Kotel$/); B('heat_buffer_tank', /^Boiler_Buffer_Tank$/); B('heat_buffer_tank', /^Boiler_DHW_Vitocell$/);
  B('heat_viessmann_ctrl', /^PingPong_(Viessmann|Heating)/, 0.02); B('heat_gas_boiler', /^Laundry_Gas_Boiler$/); B('cover_garage_door', /^Garage_(Sectional_Door|Door_)/, 0.02); B('extra_hearth', /^LR_Fireplace_Insert/, 0); B('extra_terrace_fire', /^West_Outdoor_Fireplace_Firebox/, 0.05); B('vacuum_roborock_qrevo2', /^Roborock_Qrevo2_Dock/);
  for (const q of ctx.fx.security.sensors) boxes.push({ id: 'sec_pir_zones', b: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(...q.p), new THREE.Vector3(0.22, 0.24, 0.22)) });
  const robot = { id: 'vacuum_roborock_qrevo2', b: new THREE.Box3() }; boxes.push(robot); const ndc = new THREE.Vector2(), hp = new THREE.Vector3();
  function pick(x, y) {
    const r = ctx.canvas.getBoundingClientRect(); ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); ray.far = Infinity; const S = ctx.fx.vacuum.state; robot.b.min.set(S.x - 0.2, 0, S.z - 0.2); robot.b.max.set(S.x + 0.2, 0.13, S.z + 0.2);
    let best = null, bd = 1e9; for (const q of boxes) { if (!floorShown(D.byId[q.id]) && !(D.byId[q.id].floor === '1PP' && cutaway.floor === 'ext')) continue; if (!ray.ray.intersectBox(q.b, hp)) continue; const t = hp.distanceTo(ray.ray.origin); if (t < bd) { bd = t; best = q; } }
    if (!best) return null; const h = cutaway.firstHit(ray); return h && h.distance < bd - 0.14 ? null : best.id;
  }
  let down = null, hov = 0; ctx.canvas.addEventListener('pointerdown', (e) => { down = e.button === 0 ? [e.clientX, e.clientY] : null; });
  ctx.canvas.addEventListener('pointerup', (e) => { if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5) { const id = pick(e.clientX, e.clientY); if (id) { if (D.byId[id].type === 'light') D.toggle(id); openCard(id); } else closeCard(); } down = null; });
  ctx.canvas.addEventListener('pointermove', (e) => { if (down || e.pointerType === 'touch' || performance.now() - hov < 90) return; hov = performance.now(); ctx.canvas.style.cursor = pick(e.clientX, e.clientY) ? 'pointer' : ''; });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeCard(); closePanels(); } });

  // ------------------------------------------------------------------ sync
  const tele = $('#telemetry'); let dirty = true;
  D.on(() => { dirty = true; });
  function sync() {
    dirty = false; const lit = D.devices.filter((d) => d.type === 'light' && d.state.on).length, w = 170 + D.devices.reduce((s, d) => s + D.watts(d), 0), al = D.byId.sec_keypad_entry.state.mode !== 'disarmed', t = D.byId.heat_viessmann_ctrl.state;
    tele.textContent = [lit ? `${lit} z ${D.devices.filter((d) => d.type === 'light').length} světel` : 'Zhasnuto', `${cz(t.mode === 'off' ? 17.5 : t.target_indoor_c)} °C`, `${cz(w / 1000, 2)} kW`, al ? 'Zajištěno' : null].filter(Boolean).join(' · ');
    cardParts.forEach((p) => p.sync()); roomParts.forEach((p) => p.sync()); for (const k of ['lights', 'systems']) if (panels[k][0].classList.contains('is-open')) parts[k].forEach((p) => p.sync());
    for (const p of pins) p.b.classList.toggle('is-on', D.isOn(p.d));
  }
  function update() { if (dirty) sync(); updatePins(); place(false); }
  return { update, openCard, closeCard, setRoom, syncDock, syncTime, setPins, openPanel, closePanels, pick, invalidate: () => { dirty = true; }, get selected() { return sel; } };
}
