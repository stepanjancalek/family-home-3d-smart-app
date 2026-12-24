// solar.js — real sun position for Hošťálková and the time-of-day light curve (sun, sky, baked-light exposure, tone-mapping exposure).
import * as THREE from 'three';

// House axes: X / Z are plan axes, not compass axes. The EXIF headings of the garden photos (IMG_5353 .. 5364: along +Z ~97 deg, toward the hillside -Z ~281 deg,
// toward the hedge -X ~171..193 deg, magnetic + 5.6 deg declination) put the street side (+Z) at ~98 deg = east, so the terrace (-X) and the solar collectors face SOUTH.
export const SITE = { lat: 49.35, lon: 17.87, tz: 2, doy: 115, streetAz: 98 };      // 25 April, CEST: sunrise ~05:45, sunset ~19:50
export const T_MIN = 5.5, T_MAX = 21;
const D = Math.PI / 180;

/** clock hours -> { el, az } in degrees (az from true north, clockwise) and the unit vector toward the sun in the house frame */
export function sunAt(hours, S = SITE) {
  const B = (2 * Math.PI * (S.doy - 81)) / 364, eqt = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const decl = 23.45 * D * Math.sin((2 * Math.PI * (284 + S.doy)) / 365), phi = S.lat * D;
  const H = (hours - S.tz + S.lon / 15 + eqt / 60 - 12) * 15 * D;
  const el = Math.asin(Math.sin(phi) * Math.sin(decl) + Math.cos(phi) * Math.cos(decl) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(decl) * Math.cos(phi)) + Math.PI;
  const a = az - S.streetAz * D;
  return { el: el / D, az: az / D, dir: new THREE.Vector3(-Math.sin(a) * Math.cos(el), Math.sin(el), Math.cos(a) * Math.cos(el)) };
}
export const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// colour stops by sun elevation (degrees)
const STOPS = [
  { el: -12, sun: 0x31406e, hor: 0x1c2b4a, sky: 0x5f7fb8, gnd: 0x2b3442, tint: 0xf2f5ff },
  { el: -6, sun: 0x55507a, hor: 0x34436a, sky: 0x6f8cc4, gnd: 0x30363f, tint: 0xf6f6ff },
  { el: -1, sun: 0xff7a34, hor: 0x9a7672, sky: 0x8088ac, gnd: 0x2a2620, tint: 0xfff1e4 },
  { el: 3, sun: 0xff8a3e, hor: 0xe0a878, sky: 0xc8aa98, gnd: 0x3d3322, tint: 0xffeddb },
  { el: 14, sun: 0xffb068, hor: 0xe8c598, sky: 0xd6c8ba, gnd: 0x4a452c, tint: 0xfff6ea },
  { el: 28, sun: 0xffecd2, hor: 0xc2d4e2, sky: 0xcfe2f7, gnd: 0x4c5236, tint: 0xffffff },
  { el: 60, sun: 0xfff6ea, hor: 0xbdd2e4, sky: 0xcfe2f7, gnd: 0x4c5236, tint: 0xffffff },
].map((s) => ({ el: s.el, ...Object.fromEntries(['sun', 'hor', 'sky', 'gnd', 'tint'].map((k) => [k, new THREE.Color(s[k])])) }));

const MOON = new THREE.Vector3(-0.52, 0.70, 0.49).normalize();
export function makeEnvState() { return { time: 0, el: 0, az: 0, dir: new THREE.Vector3(0, 1, 0), lightDir: new THREE.Vector3(0, 1, 0), moon: 0, night: 0, sunInt: 0, states: { day: 1, golden: 0, evening: 0 }, fill: 0, hemi: 1, env: 0.5, exposure: 1, inside: 1, bloom: 0, shaft: 0, haze: 0, sun: new THREE.Color(), hor: new THREE.Color(), sky: new THREE.Color(), gnd: new THREE.Color(), tint: new THREE.Color() }; }

/**
 * Everything the renderer needs at one clock time. mood = { sun, key, cloud }: scene multipliers (cinema darkness, overcast "away" day).
 * One physical scale for baked and live light: a sun of intensity 5 matches the Cycles suns, the hemisphere light matches the baked sky; only the exposure follows the eye.
 */
export function envAt(hours, out, mood = {}) {
  const s = sunAt(hours), el = s.el, cloud = mood.cloud || 0;
  let i = 0; while (i < STOPS.length - 2 && el > STOPS[i + 1].el) i++;
  const a = STOPS[i], b = STOPS[i + 1], t = Math.min(1, Math.max(0, (el - a.el) / (b.el - a.el)));
  for (const k of ['sun', 'hor', 'sky', 'gnd', 'tint']) out[k].copy(a[k]).lerp(b[k], t);
  const day = sm(-5.5, 7, el), high = sm(11, 27, el), eve = 1 - sm(-4.5, 3.5, el), low = 1 - eve;
  Object.assign(out, { time: hours, el, az: s.az, night: 1 - day }); out.dir.copy(s.dir);
  // weights of the three Cycles bakes: high sun, sun on the horizon, blue hour (which stays on through the night)
  const morning = s.dir.z > 0 ? 0.35 : 0, k = (mood.key ?? 1), wd = Math.max(high, morning * low * sm(0, 6, el));
  out.states.day = wd * k * (1 - 0.15 * cloud); out.states.golden = low * (1 - wd) * k; out.states.evening = (eve * 0.95 + 0.25 * low * (1 - high)) * k;
  out.sunInt = 5.2 * sm(-0.6, 9, el) * (1 - 0.86 * cloud) * (mood.sun ?? 1);
  out.hemi = mix(mix(1.4, 1.15, sm(-6, 5, el)), 1.45, high) * (1 + 0.15 * cloud); out.env = mix(0.30, 0.42, day) * (mood.key !== undefined ? 0.4 + 0.6 * mood.key : 1);
  out.exposure = mix(mix(3.1, 2.15, sm(-5, 4, el)), 1.62, high); out.inside = mix(mix(1.55, 2.3, sm(-5, 4, el)), 1.72, high);        // outside / inside a room: the eye adapts
  out.haze = sm(-3, 3, el) * (1 - sm(15, 25, el)) * (1 - cloud);                              // golden hour: warm haze between the trees
  out.fill = mix(0.016, 0.004, day);                                                       // faint light of the night sky in every room: with all lamps off the house stays readable
  out.bloom = mix(0.05, 0.24, sm(0.2, 0.8, 1 - day)); out.shaft = sm(-1.5, 2.5, el) * (1 - sm(15, 24, el)) * (1 - cloud);
  // after sunset the same shadowed light becomes the moon (it changes direction while its intensity is zero)
  out.moon = sm(-3.2, -7.5, el); out.lightDir.copy(out.moon > 0 ? MOON : s.dir); if (out.moon > 0) { out.sun.setHex(0x9db8f2); out.sunInt = 0.80 * out.moon; }
  if (cloud) out.sun.lerp(out.sky, cloud * 0.6);
  return out;
}
export const clock = (h) => { const m = Math.round(h * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
