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
  { el: -12, sun: 0x31406e, hor: 0x0d1424, sky: 0x243252, gnd: 0x0c0f12, tint: 0xf2f5ff },
  { el: -6, sun: 0x55507a, hor: 0x2c3350, sky: 0x46588c, gnd: 0x15171b, tint: 0xf6f6ff },
  { el: -1, sun: 0xff7a34, hor: 0x9a7672, sky: 0x8088ac, gnd: 0x2a2620, tint: 0xfff1e4 },
  { el: 3, sun: 0xff8f48, hor: 0xd9a987, sky: 0xc4aa9c, gnd: 0x3a3324, tint: 0xffeddb },
  { el: 10, sun: 0xffc48c, hor: 0xd8d2c6, sky: 0xd2dbe6, gnd: 0x47472f, tint: 0xfff6ea },
  { el: 28, sun: 0xffecd2, hor: 0xc2d4e2, sky: 0xcfe2f7, gnd: 0x4c5236, tint: 0xffffff },
  { el: 60, sun: 0xfff6ea, hor: 0xbdd2e4, sky: 0xcfe2f7, gnd: 0x4c5236, tint: 0xffffff },
].map((s) => ({ el: s.el, ...Object.fromEntries(['sun', 'hor', 'sky', 'gnd', 'tint'].map((k) => [k, new THREE.Color(s[k])])) }));

const MOON = new THREE.Vector3(-0.52, 0.70, 0.49).normalize();
export function makeEnvState() { return { time: 0, el: 0, az: 0, dir: new THREE.Vector3(0, 1, 0), lightDir: new THREE.Vector3(0, 1, 0), moon: 0, night: 0, sunInt: 0, key: 1, keyOut: 1, hemi: 1, env: 0.5, exposure: 1.05, bloom: 0, sun: new THREE.Color(), hor: new THREE.Color(), sky: new THREE.Color(), gnd: new THREE.Color(), tint: new THREE.Color() }; }

/** Everything the renderer needs at one clock time. mood = { sun, key, cloud }: scene multipliers (cinema darkness, overcast "away" day). */
export function envAt(hours, out, mood = {}) {
  const s = sunAt(hours), el = s.el, cloud = mood.cloud || 0;
  let i = 0; while (i < STOPS.length - 2 && el > STOPS[i + 1].el) i++;
  const a = STOPS[i], b = STOPS[i + 1], t = Math.min(1, Math.max(0, (el - a.el) / (b.el - a.el)));
  for (const k of ['sun', 'hor', 'sky', 'gnd', 'tint']) out[k].copy(a[k]).lerp(b[k], t);
  const day = sm(-5.5, 7, el);
  Object.assign(out, { time: hours, el, az: s.az, night: 1 - day });
  out.dir.copy(s.dir);
  out.sunInt = 5.4 * sm(-0.6, 9, el) * (1 - 0.86 * cloud) * (mood.sun ?? 1);
  // exposure of the baked irradiance: the day map fades with a low sun, the dusk map (blue hour) fades into night
  out.key = mix(mix(0.62, 1.0, sm(-7, -2, el)), mix(0.72, 1.0, sm(2, 22, el)), day) * (mood.key ?? 1) * (1 - 0.12 * cloud);
  out.keyOut = out.key * mix(1.12, 0.86, day);
  out.hemi = mix(mix(4.6, 2.2, sm(-9, -2, el)), mix(0.95, 1.55, sm(2, 22, el)), day) * (1 + 0.25 * cloud);
  out.env = mix(0.42, 0.62, day) * (mood.key !== undefined ? 0.4 + 0.6 * mood.key : 1);
  out.exposure = mix(1.18, 1.05, day);
  out.bloom = 0.28 * sm(0.25, 0.8, 1 - day);
  // after sunset the same shadowed light becomes a faint moon (it changes direction while its intensity is zero)
  out.moon = sm(-3.2, -7.5, el); out.lightDir.copy(out.moon > 0 ? MOON : s.dir); if (out.moon > 0) { out.sun.setHex(0x9db4ee); out.sunInt = 1.35 * out.moon; }
  if (cloud) out.sun.lerp(out.sky, cloud * 0.6);
  return out;
}
export const clock = (h) => { const m = Math.round(h * 60 + 1e-6); return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
