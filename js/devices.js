// devices.js — smart-home registry and state store: the devices of audit/devices_r5_schema.json, all 41 light circuits of audit/r6_lights.json + 3 photo-verified extras (two fireplaces, exterior blinds).
// Pure logic, no DOM: ui.js renders it, window.__HOME__ exposes the same calls an automation (Home Assistant / MQTT / ViCare / Roborock bridge) would use.
import { LIGHTS } from './handoff_r6.js';

export const FLOORS = { Exterior: 'Zahrada a exteriér', '1NP': '1NP · přízemí', '2NP': '2NP · horní patro', '1PP': '1PP · suterén', Cellar: 'Zahradní sklep' };
export const GROUPS = [['lighting', 'Osvětlení'], ['cleaning', 'Vysavač'], ['media', 'Zvuk a obraz'], ['security', 'Zabezpečení'], ['water', 'Voda a zavlažování'], ['heating', 'Topení'], ['access', 'Vrata a stínění']];
// room id -> label, floor, plan boxes [x0, x1, z0, z1] (m², zone inspector), clear height
export const ROOMS = {
  living: { label: 'Obývací pokoj', floor: '1NP', plan: [[-5.42, -0.1, -5.22, -1.0]], h: 'až 4,3' }, dining: { label: 'Jídelna', floor: '1NP', plan: [[-5.42, -0.1, -1.0, 2.88]], h: 'až 4,3' }, kitchen: { label: 'Kuchyně', floor: '1NP', plan: [[-5.45, -3.12, 2.95, 5.77]], h: '2,38' },
  hall: { label: 'Vstupní hala', floor: '1NP', plan: [[-2.9, -0.1, 3.02, 4.79], [-1.32, -0.1, 4.79, 5.45]], h: '2,38' }, wc: { label: 'WC', floor: '1NP', plan: [[-2.9, -1.5, 4.91, 5.77]], h: '2,38' }, stairs: { label: 'Schodiště', floor: '1NP', plan: [[0, 2.55, -0.94, 1.5]], h: 'až 3,9' },
  mezzanine: { label: 'Galerie', floor: '2NP', plan: [[0.05, 2.38, -5.21, -1.06]], h: '2,40' }, hall2: { label: 'Chodba 2NP', floor: '2NP', plan: [[2.55, 3.66, -1.8, 1.54]], h: '2,40' }, master: { label: 'Ložnice', floor: '2NP', plan: [[2.55, 5.49, -5.21, -1.92]], h: '2,40' }, bath: { label: 'Koupelna', floor: '2NP', plan: [[3.78, 5.5, -1.79, 1.54]], h: '2,40' },
  green: { label: 'Dětský pokoj 1', floor: '2NP', plan: [[0.4, 2.7, 1.72, 5.71]], h: '2,40' }, study: { label: 'Dětský pokoj 2 · pracovna', floor: '2NP', plan: [[2.86, 5.49, 1.66, 5.71]], h: '2,40' }, kutloch: { label: 'Kutloch', floor: '2NP', plan: [[-1.83, 0.06, 1.47, 6.01]], h: '0,9–1,4' },
  garage: { label: 'Garáž', floor: '1PP', plan: [[2.96, 5.75, 1.62, 7.13]], h: '2,49' }, pradelna: { label: 'Ping-pong a prádelna', floor: '1PP', plan: [[0.2, 5.46, -5.19, -1.06]], h: '2,40' }, kotelna: { label: 'Kotelna', floor: '1PP', plan: [[0.53, 2.84, 1.99, 7.13]], h: '2,49' },
  satna: { label: 'Šatna', floor: '1PP', plan: [[2.96, 5.46, -0.63, 1.5]], h: '2,40' }, chodba1pp: { label: 'Chodba 1PP', floor: '1PP', plan: [[0.2, 2.84, 0.5, 1.95]], h: '2,30' },
  sklep: { label: 'Zahradní sklep', floor: 'Cellar', plan: [[1.5, 5.36, -25.1, -21.4]], h: '1,96' }, exterior: { label: 'Vstup a příjezd', floor: 'Exterior' }, patio: { label: 'Terasa', floor: 'Exterior', plan: [[-8.65, -5.55, -5.35, 2.2]] }, zahrada: { label: 'Zahrada', floor: 'Exterior' },
};
export const roomArea = (r) => (ROOMS[r]?.plan || []).reduce((s, [a, b, c, d]) => s + (b - a) * (d - c), 0);

const L = (id, room, name, watts, pin) => ({ id, group: 'lighting', type: 'light', room, name, watts, pin });
const DEFS = [
  L('light_entry_ceiling', 'hall', 'Stropní světlo L v hale', 34, [-1.67, 2.25, 3.9]), L('light_kitchen_undercab', 'kitchen', 'LED pod skříňkami', 18, [-5.1, 1.42, 4.6]), L('light_kitchen_ceiling', 'kitchen', 'Stropní světlo v kuchyni', 24, [-4.35, 2.25, 4.11]), L('light_kitchen_hood', 'kitchen', 'Světla v digestoři', 6, [-5.2, 1.45, 4.58]),
  L('light_dining_linear', 'dining', 'Dvě závěsná svítidla nad stolem', 36, [-3.6, 1.75, 0.2]), L('light_dining_wall_spots', 'dining', 'Bodovky nad kuchyní', 15, [-4.02, 2.39, 2.78]), L('light_dining_fern', 'dining', 'Světlo nad obrazem kapradí', 9, [-2.3, 2.15, 2.8]),
  L('light_living_pillar_uplights', 'living', 'Podlahová světla u sloupů a bambusu', 14, [-2.32, 0.12, 1.295]), L('light_living_ceiling', 'living', 'Stropní bodovky a lustr', 52, [-2.4, 2.1, -3.4]), L('light_living_cove', 'living', 'LED pásek pod hřebenem', 38, [-2.14, 3.6, -3.3]), L('light_stair_sconces', 'living', 'Skleněné kostky na sloupu', 15, [-2.31, 2.34, -1.55]),
  L('light_stair_steps', 'stairs', 'Světla u schodů nahoru', 8, [0.65, 0.78, 1.42]), L('light_stair_down_steps', 'stairs', 'Světla u schodů do suterénu', 6, [0.66, -0.08, -0.83]), L('light_stair_art', 'stairs', 'Bodovky na schodišti', 12, [0.73, 3.7, -0.4]), L('light_wc_ceiling', 'wc', 'Světlo na WC', 12, [-2.24, 2.25, 5.34]),
  L('light_mezz_ceiling', 'mezzanine', 'Bodovky na galerii', 28, [0.95, 3.7, -3.2]), L('light_mezz_cubes', 'mezzanine', 'Skleněné kostky na galerii', 10, [0.7, 3.13, -4.98]), L('light_mezz_niche_frames', 'mezzanine', 'Světelné rámečky nad piánem', 8, [1.72, 3.32, -2.4]), L('light_2np_hall', 'hall2', 'Stropní světla v chodbě', 18, [3.2, 3.7, 0.0]),
  L('light_master_ceiling', 'master', 'Stropní světlo v ložnici', 36, [2.81, 3.74, -3.5]), L('light_master_bedside', 'master', 'Noční lampičky', 12, [5.07, 2.4, -2.35]), L('light_bath_ceiling', 'bath', 'Stropní světla v koupelně', 30, [4.95, 3.7, 0.0]), L('light_bath_mirror', 'bath', 'Podsvícení zrcadla', 12, [5.42, 3.55, 0.62]),
  L('light_kids1_ceiling', 'green', 'Stropní světlo', 30, [1.72, 3.7, 3.69]), L('light_kids2_ceiling', 'study', 'Stropní světlo', 30, [4.43, 3.7, 3.66]), L('light_kutloch', 'kutloch', 'Světlo v kutlochu', 9, [-0.08, 3.9, 2.1]), L('light_kutloch_reading', 'kutloch', 'Lampička v kutlochu', 5, [-1.15, 3.2, 5.85]),
  L('light_1pp_garage', 'garage', 'Světla v garáži', 40, [4.3, 1.15, 3.0]), L('light_1pp_garage_motor', 'garage', 'Světlo pohonu vrat', 6, [4.35, 0.85, 3.12]), L('light_1pp_pingpong', 'pradelna', 'Světla nad stolem', 40, [3.1, 1.15, -3.24]), L('light_1pp_boiler', 'kotelna', 'Světlo v kotelně', 18, [1.71, 1.15, 3.82]), L('light_1pp_wardrobe', 'satna', 'Světlo v šatně', 14, [3.12, 0.87, 0.52]), L('light_1pp_closet', 'chodba1pp', 'Světlo pod schody', 12, [2.6, 0.82, 0.61]),
  L('light_cellar_lower', 'sklep', 'Světla v technické místnosti', 27, [3.02, 2.15, -22.12]), L('light_cellar_upper', 'sklep', 'Světlo v horní místnosti', 12, [1.95, 4.4, -22.72]), L('light_cellar_table', 'sklep', 'Stolní lampa ve sklepě', 6, [1.65, 3.72, -23.68]),
  L('light_ext_entry_driveway', 'exterior', 'Vchod a příjezd', 40, [-0.67, 2.3, 6.0]), L('light_ext_garden_globes', 'exterior', 'Kulové lampy v předzahrádce', 18, [6.98, -0.1, 10.95]), L('light_ext_terrace_garden', 'patio', 'Terasa, cesta a sklep', 46, [-5.95, 2.4, 0.0]), L('light_ext_balcony_garden', 'zahrada', 'Světlo na balkoně do zahrady', 14, [3.01, 3.78, -5.95]), L('light_ext_basement_door', 'zahrada', 'Světlo u dveří do suterénu', 8, [3.12, 1.08, -5.9]),
  { id: 'vacuum_roborock_qrevo2', group: 'cleaning', type: 'vacuum', room: 'living', name: 'Roborock Qrevo 2 Pro', watts: 55, pin: [-5.0, 0.62, -5.03], state: { status: 'docked', battery_pct: 100, water_tank_pct: 85, mode: 'vacuum_and_mop', last_area_m2: 68 } },
  { id: 'media_tv_living', group: 'media', type: 'tv', room: 'living', name: 'Televize', watts: 110, pin: [-5.3, 1.78, -2.35], state: { power: false, source: 'HDMI 1 (eARC)', volume: 32 } },
  { id: 'media_soundbar_living', group: 'media', type: 'soundbar', room: 'living', name: 'Soundbar', watts: 38, pin: [-5.1, 0.68, -1.95], state: { power: false, volume: 32, muted: false, mode: 'Cinema' } },
  { id: 'sec_keypad_entry', group: 'security', type: 'alarm', room: 'hall', name: 'Zabezpečovací klávesnice', watts: 3, pin: [-1.2, 1.5, 5.08], state: { mode: 'disarmed', ready: true, zones_open: 0 } },
  { id: 'sec_pir_zones', group: 'security', type: 'pir', room: 'hall', name: 'Pohybová čidla (4×)', watts: 2, pin: [-1.3, 2.2, 5.3], state: { motion_detected: false, show_zones: false, last: null, sensors: ['Vstup', 'Obývací pokoj', 'Schodiště', 'Vchod venku'] } },
  { id: 'water_hydrofor_main', group: 'water', type: 'pump', room: 'sklep', name: 'Hydrofor a tlakové nádoby', watts: 750, pin: [2.4, 1.45, -22.0], state: { pressure_bar: 3.2, pump_running: false, flow_lpm: 0, main_valve_open: true, test_s: 0 } },
  { id: 'water_irrigation_ctrl', group: 'water', type: 'irrigation', room: 'sklep', name: 'Řídicí jednotka závlahy', watts: 6, pin: [1.95, 2.05, -21.8], state: { active: false, rain_delay: false, next_schedule: '05:30', zones: [['zone_front_lawn', 'Přední trávník', 15], ['zone_west_terrace', 'Trávník u terasy', 12], ['zone_back_slope', 'Zadní zahrada', 20], ['zone_flower_beds', 'Keře a záhony', 10]].map(([id, name, duration_min]) => ({ id, name, active: false, duration_min, left_s: 0 })) } },
  { id: 'heat_wood_boiler', group: 'heating', type: 'boiler', room: 'kotelna', name: 'Kotel na dřevo', watts: 45, pin: [0.98, -0.75, 3.15], state: { status: 'standby', flue_temp_c: 42, water_temp_c: 64 } },
  { id: 'heat_buffer_tank', group: 'heating', type: 'buffer', room: 'kotelna', name: 'Akumulační nádrž a bojler', watts: 0, pin: [1.02, 0.95, 2.55], state: { top_temp_c: 66, bottom_temp_c: 48, dhw_temp_c: 54, charge_pct: 74, show_layers: false } },
  { id: 'heat_viessmann_ctrl', group: 'heating', type: 'thermostat', room: 'pradelna', name: 'Viessmann Vitotronic', watts: 60, pin: [3.73, 0.85, -1.25], state: { mode: 'heating_and_dhw', supply_temp_c: 44, target_indoor_c: 21.5, outdoor_temp_c: 4, pump_active: true } },
  { id: 'heat_gas_boiler', group: 'heating', type: 'gas', room: 'pradelna', name: 'Plynový kotel', watts: 35, pin: [5.02, 0.6, -2.2], state: { status: 'auto_backup', modulation_pct: 0, pressure_bar: 1.6 } },
  { id: 'cover_garage_door', group: 'access', type: 'cover', room: 'garage', name: 'Garážová vrata', watts: 0, pin: [4.32, 0.3, 7.3], state: { position: 'closed', open_pct: 0 } },
  // extras seen in the photos, not part of the schema
  { id: 'extra_hearth', group: 'heating', type: 'fire', room: 'living', name: 'Krb', watts: 0, pin: [-5.05, 0.95, -3.75], state: { on: false }, extra: true },
  { id: 'extra_terrace_fire', group: 'heating', type: 'fire', room: 'patio', name: 'Venkovní krb', watts: 0, pin: [-6.5, 1.2, -3.75], state: { on: false }, extra: true },
  { id: 'extra_blinds', group: 'access', type: 'blinds', room: 'living', name: 'Venkovní žaluzie', watts: 0, pin: [-5.45, 2.1, 1.1], state: { position_pct: 0, tilt_deg: 35 }, extra: true },
];

export function createDevices(ctx) {
  const { lighting, fx, cutaway } = ctx, listeners = new Set(), byId = {};
  const devices = DEFS.map((d) => { const l = LIGHTS[d.id]; const o = { ...d, state: d.type === 'light' ? { on: false, level: 1 } : structuredClone(d.state) }; if (l) Object.assign(o, { dimmable: l.dimmable, kelvin: l.kelvin, defaultOn: l.default_on, floor: l.floor }); else o.floor = ROOMS[d.room].floor; byId[o.id] = o; return o; });
  let autoLights = true, wasDark = null, night = 0;
  const emit = (id) => { const d = byId[id]; for (const f of listeners) f(d); window.dispatchEvent(new CustomEvent('home:state', { detail: { id, state: structuredClone(d.state) } })); };

  function isOn(d) {
    const s = d.state;
    switch (d.type) { case 'light': case 'fire': return !!s.on; case 'vacuum': return !['docked', 'charging'].includes(s.status); case 'tv': case 'soundbar': return s.power; case 'alarm': return s.mode !== 'disarmed'; case 'pir': return s.show_zones || s.motion_detected; case 'pump': return s.main_valve_open;
      case 'irrigation': return s.active; case 'boiler': return s.status !== 'standby'; case 'buffer': return s.show_layers; case 'thermostat': return s.mode !== 'off'; case 'gas': return s.modulation_pct > 0; case 'cover': return s.open_pct > 0; case 'blinds': return s.position_pct > 0; }
    return false;
  }
  const running = (d) => (d.type === 'pump' ? d.state.pump_running : isOn(d));
  function watts(d) { if (!running(d)) return 0; return d.type === 'light' ? d.watts * (0.15 + 0.85 * d.state.level) : d.watts; }

  // state -> 3D
  function apply(d) {
    const s = d.state;
    switch (d.type) {
      case 'light': lighting.set(d.id, s.on, s.level); break;
      case 'tv': fx.tv.setOn(s.power); break;
      case 'soundbar': fx.soundbar.set(s.power, s.volume / 100, s.muted); break;
      case 'alarm': fx.security.set(s.mode, byId.sec_pir_zones.state.show_zones); break;
      case 'pir': fx.security.set(byId.sec_keypad_entry.state.mode, s.show_zones); break;
      case 'pump': fx.pump.setOn(s.pump_running); break;
      case 'irrigation': for (const z of s.zones) fx.irrigation.set(z.id, z.active); break;
      case 'boiler': fx.boiler.setOn(s.status !== 'standby'); break;
      case 'buffer': fx.buffer.set(s.show_layers, s.charge_pct / 100); break;
      case 'thermostat': fx.heating.setOn(s.mode !== 'off'); break;
      case 'cover': break;
      case 'fire': (d.id === 'extra_hearth' ? fx.hearth : fx.fire).setOn(s.on); break;
      case 'blinds': fx.blinds.set(s.position_pct / 100, (s.tilt_deg * Math.PI) / 180); break;
    }
  }
  function setState(id, patch, silent = false) { const d = byId[id]; if (!d) return false; Object.assign(d.state, patch); apply(d); if (!silent) emit(id); return true; }

  // named actions of the schema
  const ACTIONS = {
    light: { toggle: (d) => setState(d.id, { on: !d.state.on }), turn_on: (d, v) => setState(d.id, { on: true, ...(v !== undefined && d.dimmable ? { level: clamp(v, 0.05, 1) } : {}) }), turn_off: (d) => setState(d.id, { on: false }), set_level: (d, v) => setState(d.id, { on: true, level: d.dimmable ? clamp(v, 0.05, 1) : 1 }) },
    vacuum: { start_clean: () => fx.vacuum.start(), pause: () => fx.vacuum.pause(), return_to_dock: () => fx.vacuum.home(), wash_mop: () => fx.vacuum.home('wash'), empty_bin: () => fx.vacuum.home('empty'), toggle: (d) => (['docked', 'washing', 'paused', 'returning', 'docking'].includes(d.state.status) ? fx.vacuum.start() : fx.vacuum.home()) },
    tv: { toggle_power: (d) => setState(d.id, { power: !d.state.power }), toggle: (d) => setState(d.id, { power: !d.state.power }), set_source: (d, v) => setState(d.id, { source: v }) },
    soundbar: { toggle_power: (d) => setState(d.id, { power: !d.state.power }), toggle: (d) => setState(d.id, { power: !d.state.power }), set_volume: (d, v) => setState(d.id, { volume: clamp(Math.round(v), 0, 100), power: true, muted: false }), toggle_mute: (d) => setState(d.id, { muted: !d.state.muted }), set_mode: (d, v) => setState(d.id, { mode: v }) },
    alarm: { arm_home: (d) => setState(d.id, { mode: 'armed_home' }), arm_away: (d) => setState(d.id, { mode: 'armed_away' }), disarm: (d) => { setState(d.id, { mode: 'disarmed' }); setState('sec_pir_zones', { motion_detected: false }); }, toggle: (d) => (d.state.mode === 'disarmed' ? ACTIONS.alarm.arm_home(d) : ACTIONS.alarm.disarm(d)) },
    pir: { toggle: (d) => setState(d.id, { show_zones: !d.state.show_zones }), test_motion: (d, i = 0) => { fx.security.trigger(i); setState(d.id, { motion_detected: true, last: d.state.sensors[i] }); } },
    pump: { toggle_main_valve: (d) => setState(d.id, { main_valve_open: !d.state.main_valve_open }), toggle: (d) => setState(d.id, { main_valve_open: !d.state.main_valve_open }), test_pump: (d) => setState(d.id, { test_s: 8 }) },
    irrigation: {
      toggle_zone: (d, id) => { const z = d.state.zones.find((q) => q.id === id); if (!z) return false; const on = !z.active; if (on && d.state.rain_delay) d.state.rain_delay = false; z.active = on; z.left_s = on ? z.duration_min * 60 : 0; return setState(d.id, { active: d.state.zones.some((q) => q.active) }); },
      stop_all: (d) => { d.state.zones.forEach((z) => { z.active = false; z.left_s = 0; }); return setState(d.id, { active: false }); }, toggle_rain_delay: (d) => { const r = !d.state.rain_delay; if (r) ACTIONS.irrigation.stop_all(d); return setState(d.id, { rain_delay: r }); }, toggle: (d) => (d.state.active ? ACTIONS.irrigation.stop_all(d) : ACTIONS.irrigation.toggle_zone(d, 'zone_front_lawn')) },
    boiler: { toggle: (d) => setState(d.id, { status: d.state.status === 'standby' ? 'heating' : 'standby' }) }, buffer: { toggle: (d) => setState(d.id, { show_layers: !d.state.show_layers }) },
    thermostat: { set_target_temp: (d, v) => setState(d.id, { target_indoor_c: clamp(v, 16, 25), mode: d.state.mode === 'off' ? 'heating_and_dhw' : d.state.mode }), set_mode: (d, v) => setState(d.id, { mode: v, pump_active: v === 'heating_and_dhw' }), toggle: (d) => ACTIONS.thermostat.set_mode(d, d.state.mode === 'off' ? 'heating_and_dhw' : 'off') },
    gas: { toggle: (d) => setState(d.id, d.state.modulation_pct > 0 ? { status: 'auto_backup', modulation_pct: 0 } : { status: 'heating', modulation_pct: 35 }) },
    cover: { open: () => cutaway.setDoor(1), close: () => cutaway.setDoor(0), stop: () => cutaway.door.stop(), toggle: () => cutaway.setDoor(cutaway.door.target > 0.5 ? 0 : 1), set_position: (d, v) => cutaway.setDoor(v / 100) },
    fire: { toggle: (d) => setState(d.id, { on: !d.state.on }) }, blinds: { toggle: (d) => setState(d.id, { position_pct: d.state.position_pct > 0 ? 0 : 100 }), set_position: (d, v) => setState(d.id, { position_pct: clamp(v, 0, 100) }), set_tilt: (d, v) => setState(d.id, { tilt_deg: clamp(v, 0, 80) }) },
  };
  const clamp = (v, a, b) => Math.min(b, Math.max(a, Number(v)));
  function callAction(id, action, arg) { const d = byId[id], f = d && ACTIONS[d.type][action]; if (!f) return false; if (d.type === 'light') autoLights = false; f(d, arg); emit(id); return true; }
  const toggle = (id) => callAction(id, 'toggle');

  // ------------------------------------------------------------------ lighting scenes
  // evening levels per circuit: low, warm and layered like a photograph, with one stronger light per room
  const EVENING = { light_living_pillar_uplights: 1, light_dining_linear: 0.85, light_living_ceiling: 0.42, light_living_cove: 0.10, light_kitchen_undercab: 0.9, light_kitchen_ceiling: 0.32, light_dining_fern: 0.7, light_dining_wall_spots: 0.10, light_entry_ceiling: 0.4, light_wc_ceiling: 1, light_stair_sconces: 0.8, light_stair_steps: 1, light_stair_down_steps: 1, light_stair_art: 0.75,
    light_mezz_cubes: 0.9, light_mezz_niche_frames: 0.9, light_2np_hall: 0.35, light_master_bedside: 1, light_bath_mirror: 0.8, light_bath_ceiling: 0.35, light_kids1_ceiling: 0.35, light_kids2_ceiling: 0.35, light_kutloch: 1, light_1pp_wardrobe: 1, light_1pp_pingpong: 1, light_1pp_boiler: 1, light_1pp_garage: 1, light_cellar_lower: 1, light_cellar_upper: 1,
    light_ext_entry_driveway: 1, light_ext_terrace_garden: 1, light_ext_balcony_garden: 0.8, light_ext_basement_door: 1, light_ext_garden_globes: 1 };
  const COZY = { light_living_pillar_uplights: 1, light_dining_linear: 0.7, light_living_ceiling: 0.3, light_living_cove: 0.35, light_kitchen_undercab: 0.7, light_dining_fern: 0.7, light_stair_sconces: 0.8, light_stair_steps: 1, light_stair_down_steps: 0.8, light_stair_art: 0.6, light_mezz_cubes: 0.8, light_mezz_niche_frames: 0.8, light_master_bedside: 0.8, light_bath_mirror: 0.6, light_bath_ceiling: 0.2, light_2np_hall: 0.25, light_kids1_ceiling: 0.25, light_kids2_ceiling: 0.25, light_entry_ceiling: 0.3, light_kutloch: 1, light_ext_entry_driveway: 0.9, light_ext_terrace_garden: 0.9, light_ext_garden_globes: 0.9 };
  const lights = devices.filter((d) => d.type === 'light'), indoor = lights.filter((d) => /NP$/.test(d.floor));
  const setLights = (fn) => { for (const d of lights) { const v = fn(d); setState(d.id, { on: v > 0, level: v > 0 ? (d.dimmable ? v : 1) : d.state.level }, true); } for (const f of listeners) f(null); };
  const SCENES = { auto: () => { autoLights = true; wasDark = null; checkAuto(); }, cozy: () => { autoLights = false; setLights((d) => COZY[d.id] || 0); }, all_on: () => { autoLights = false; setLights(() => 1); }, all_off: () => { autoLights = false; setLights(() => 0); }, uplights: () => { autoLights = false; setLights((d) => (d.id === 'light_living_pillar_uplights' ? 1 : d.id === 'light_stair_steps' ? 0.6 : 0)); } };
  let scene = 'auto'; function setScene(k) { if (!SCENES[k]) return false; scene = k; SCENES[k](); return true; }
  /** nightfall lights the house, daybreak switches it off again, as long as nobody has chosen lamps by hand */
  function checkAuto() {
    const dark = night > 0.45; if (dark === wasDark) return; const dusk = dark && wasDark === false; wasDark = dark;
    if (!autoLights && dusk && !hold && !indoor.some((d) => d.state.on)) { autoLights = true; scene = 'auto'; }      // a switch touched by day must not leave the house in the dark at night
    if (autoLights) setLights((d) => (dark ? EVENING[d.id] || 0 : 0));
  }
  function setNight(v) { night = v; checkAuto(); }
  /** the night view was asked for explicitly: at least the evening scene is on */
  function ensureEvening() { if (night > 0.45 && !indoor.some((d) => d.state.on)) setScene('auto'); }
  let hold = false; const holdLights = (v) => { hold = v; };                       // presets bring their own lamps

  // ------------------------------------------------------------------ living simulation (stands in for the real bridges until they are connected)
  let acc = 0;
  fx.vacuum.on(() => syncVac(true));
  function syncVac(force) { const d = byId.vacuum_roborock_qrevo2, v = fx.vacuum.state, st = v.phase === 'docked' && v.battery < 99.5 ? 'charging' : v.phase; Object.assign(d.state, { status: st, battery_pct: Math.round(v.battery), ...(v.area > 0 ? { last_area_m2: +v.area.toFixed(1) } : {}) }); if (force) emit(d.id); }
  function update(dt) {
    acc += dt; if (acc < 0.5) return; const h = acc; acc = 0;
    const pump = byId.water_hydrofor_main, irr = byId.water_irrigation_ctrl, p = pump.state, i = irr.state;
    let zones = 0; for (const z of i.zones) if (z.active) { zones++; z.left_s = Math.max(0, z.left_s - h); if (z.left_s === 0) callAction(irr.id, 'toggle_zone', z.id); }
    if (zones && !p.main_valve_open) { ACTIONS.irrigation.stop_all(irr); zones = 0; emit(irr.id); }
    if (p.test_s > 0) p.test_s = Math.max(0, p.test_s - h); const flow = zones * 14 + (p.test_s > 0 ? 18 : 0), run = flow > 0 && (p.main_valve_open || p.test_s > 0);
    p.pressure_bar = +(p.pressure_bar + ((run ? 2.7 + 0.12 * Math.sin(performance.now() / 900) : 3.2) - p.pressure_bar) * 0.25).toFixed(2); const ch = run !== p.pump_running || flow !== p.flow_lpm; p.pump_running = run; p.flow_lpm = run ? flow : 0; fx.pump.setOn(run); if (run || ch) emit(pump.id); if (zones) emit(irr.id);
    const b = byId.heat_wood_boiler.state, burn = b.status !== 'standby', t = byId.heat_buffer_tank.state, v = byId.heat_viessmann_ctrl.state, ease = (a, to, k) => +(a + (to - a) * k * h).toFixed(1);
    b.flue_temp_c = ease(b.flue_temp_c, burn ? 186 : 42, 0.05); b.water_temp_c = ease(b.water_temp_c, burn ? 81 : 64, 0.03); t.charge_pct = Math.min(100, Math.max(12, +(t.charge_pct + (burn ? 0.22 : v.pump_active ? -0.004 : 0) * h).toFixed(3))); t.top_temp_c = +(48 + t.charge_pct * 0.243).toFixed(0); t.bottom_temp_c = +(34 + t.charge_pct * 0.19).toFixed(0);
    if (burn) { if (b.status === 'heating' && b.flue_temp_c > 150) b.status = 'burning'; emit('heat_wood_boiler'); emit('heat_buffer_tank'); fx.buffer.charge = t.charge_pct / 100; }
    v.supply_temp_c = ease(v.supply_temp_c, v.pump_active ? 30 + (v.target_indoor_c - v.outdoor_temp_c) * 0.8 : 24, 0.1);
    const g = byId.cover_garage_door.state, o = Math.round(cutaway.door.open * 100); if (o !== g.open_pct) { g.open_pct = o; g.position = cutaway.door.moving ? (cutaway.door.target > cutaway.door.open ? 'opening' : 'closing') : o === 0 ? 'closed' : o === 100 ? 'open' : 'stopped'; emit('cover_garage_door'); } else if (!cutaway.door.moving && /ing$/.test(g.position)) { g.position = o === 0 ? 'closed' : o === 100 ? 'open' : 'stopped'; emit('cover_garage_door'); }
    const m = byId.sec_pir_zones.state; if (m.motion_detected && !fx.security.motion) { m.motion_detected = false; emit('sec_pir_zones'); }
    if (fx.vacuum.active || fx.vacuum.state.phase === 'washing' || byId.vacuum_roborock_qrevo2.state.status !== 'docked') { syncVac(false); emit('vacuum_roborock_qrevo2'); }
  }
  // spoken state for cards and lists
  const n1 = (v) => Number(v).toFixed(1).replace('.', ',');
  const VAC = { docked: 'V dokovací stanici', charging: 'Nabíjí se', undocking: 'Vyjíždí ze stanice', cleaning: 'Uklízí', paused: 'Pozastaveno', returning: 'Vrací se do stanice', docking: 'Zajíždí do stanice', washing: 'Pere mopy a vysypává nádobu' };
  function text(d) {
    const s = d.state;
    switch (d.type) {
      case 'light': return s.on ? (d.dimmable ? `Zapnuto · ${Math.round(s.level * 100)} %` : 'Zapnuto') : 'Vypnuto'; case 'vacuum': return `${VAC[s.status] || s.status} · ${s.battery_pct} %`; case 'tv': return s.power ? s.source : 'Vypnuto';
      case 'soundbar': return s.power ? (s.muted ? 'Ztlumeno' : `Hlasitost ${s.volume}`) : 'Vypnuto'; case 'alarm': return { disarmed: 'Odjištěno · připraveno', armed_home: 'Zajištěno · doma', armed_away: 'Zajištěno · nepřítomnost' }[s.mode];
      case 'pir': return s.motion_detected ? `Pohyb: ${s.last}` : 'Bez pohybu'; case 'pump': return `${n1(s.pressure_bar)} bar · ${s.pump_running ? `čerpá ${s.flow_lpm} l/min` : s.main_valve_open ? 'v pohotovosti' : 'přívod uzavřen'}`;
      case 'irrigation': { const z = s.zones.filter((q) => q.active); return z.length ? `Zavlažuje: ${z.map((q) => q.name.toLowerCase()).join(', ')}` : s.rain_delay ? 'Odloženo kvůli dešti' : `Další spuštění ${s.next_schedule}`; }
      case 'boiler': return s.status === 'standby' ? `Pohotovost · ${n1(s.water_temp_c)} °C` : `${s.status === 'burning' ? 'Hoří' : 'Zatápí'} · spaliny ${Math.round(s.flue_temp_c)} °C`; case 'buffer': return `Nabito ${Math.round(s.charge_pct)} % · ${s.top_temp_c} / ${s.bottom_temp_c} °C`;
      case 'thermostat': return s.mode === 'off' ? 'Vypnuto' : `${n1(s.target_indoor_c)} °C · topná voda ${Math.round(s.supply_temp_c)} °C`; case 'gas': return s.modulation_pct > 0 ? `Topí · ${s.modulation_pct} %` : `Záloha · ${n1(s.pressure_bar)} bar`;
      case 'cover': return { closed: 'Zavřeno', open: 'Otevřeno', opening: `Otevírá se · ${s.open_pct} %`, closing: `Zavírá se · ${s.open_pct} %`, stopped: `Zastaveno · ${s.open_pct} %` }[s.position]; case 'fire': return s.on ? 'Hoří' : 'Vyhaslý'; case 'blinds': return s.position_pct > 0 ? `Zatažené na ${s.position_pct} %` : 'Vytažené';
    }
    return '';
  }
  const api = { devices, byId, isOn, running, watts, text, setState, callAction, toggle, setScene, setNight, ensureEvening, holdLights, update, on: (f) => { listeners.add(f); return () => listeners.delete(f); }, get scene() { return scene; }, get autoLights() { return autoLights; }, actionsOf: (id) => Object.keys(ACTIONS[byId[id].type]), scenes: Object.keys(SCENES), schemaCount: devices.filter((d) => !d.extra).length };
  // automation surface: window.__HOME__.callAction('light_living_pillar_uplights', 'turn_on', 0.8)
  window.__HOME__ = { version: 6, list: () => devices.map((d) => ({ id: d.id, group: d.group, room: d.room, name: d.name, type: d.type, actions: api.actionsOf(d.id) })), getState: (id) => (id ? structuredClone(byId[id].state) : Object.fromEntries(devices.map((d) => [d.id, structuredClone(d.state)]))), setState, callAction, setScene, subscribe: api.on };
  for (const d of devices) apply(d);
  return api;
}
