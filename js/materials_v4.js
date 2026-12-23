// materials_v4.js — real PBR texture sets, Cycles irradiance lightmaps (uv1) as the ONLY diffuse light, day -> dusk cross-fade,
// physical glass / chrome, procedural fabrics + alpha foliage cards.
// Applied to family_home.glb BEFORE cutaway.js merges meshes, so the merge can group by (material, lightmap atlas).
import * as THREE from 'three';
import { plaidTexture, bwPatternTexture, foliageCardTexture, leafTexture, clumpTextures } from './proc_textures.js';

const PBR_DIR = 'textures/pbr/', CUSTOM_DIR = 'textures/custom/', LM_DIR = 'textures/lightmaps/';
const SETS = {
  oak_parquet: PBR_DIR, lime_plaster: PBR_DIR, woven_rug: PBR_DIR, timber_frame: PBR_DIR, lawn_grass: PBR_DIR,
  beton_sterka: CUSTOM_DIR, dining_oak: CUSTOM_DIR, bath_slate_tile: CUSTOM_DIR,
  // Round 1 photo-matched sets (assets_v4/make_textures_r1.py)
  porcelain_cream: CUSTOM_DIR, stierka_smooth: CUSTOM_DIR, corten_panel: CUSTOM_DIR, paver_grey: CUSTOM_DIR, roof_seam_burgundy: CUSTOM_DIR,
  // Round 4 sets cut from the real close-ups (tools/make_round4_sets.py); repeats below = 1 / metres covered (textures_round4_sets.json)
  r4_floor_tile: CUSTOM_DIR, r4_facade: CUSTOM_DIR, r4_sandstone: CUSTOM_DIR, r4_wpc: CUSTOM_DIR, r4_block_paving: CUSTOM_DIR, r4_kulna_boards: CUSTOM_DIR, r4_kulna_roof: CUSTOM_DIR, r4_walnut: CUSTOM_DIR,
  sandstone_ashlar: CUSTOM_DIR, driveway_pavers: CUSTOM_DIR, fabric_weave: CUSTOM_DIR, leather_grain: CUSTOM_DIR, terry_towel: CUSTOM_DIR, shag_rug: CUSTOM_DIR,
};
// material name -> [texture set, repeat (1 UV = 1 m; number or [u, v]), tint-to-base-colour?, opts]
// opts: rough = effective target roughness (roughnessMap blended 30 %), ns = normal scale, rot = texture rotation, env = envMapIntensity
const FAB = (rep = 10, ns = 0.55) => ['fabric_weave', rep, true, { ns }];
const FLOOR_60x30 = ['r4_floor_tile', 1 / 1.2, false, { ns: 0.55, rough: 0.50 }];
const RULES = {
  Oak_Parquet: ['oak_parquet', 0.5, false, { mul: [0.72, 0.86, 1.0] }], Oak_Stair_Tread: ['oak_parquet', 0.5, false, { mul: [0.92, 1.12, 1.3] }], Wood_Oak_Light: ['oak_parquet', 0.9, false, { mul: [0.92, 1.12, 1.3] }],
  // real walnut veneer, horizontal grain (photo_11): doors, transoms, hall panels, kitchen fronts, vanities
  Walnut_Dark_Door: ['r4_walnut', [1.5385, 1.4286], false, { ns: 0.35, rough: 0.44, mul: [0.62, 0.66, 0.95] }], Kitchen_Walnut_Warm: ['r4_walnut', [1.5385, 1.4286], false, { ns: 0.35, rough: 0.42, mul: [0.72, 0.76, 1.05] }], Wood_Walnut_Dark: ['oak_parquet', 0.9, true],
  // EXACT 60 x 30 cm porcelain, stacked bond, long side along X in every room (ref_38 / ref_29 / IMG_5186 / photo_10): the texture is 2 x 4 real tile faces = 1.20 x 1.20 m,
  // UV0 is 1 unit = 1 m, so repeat 1 / 1.2 makes every tile 0.600 x 0.300 m
  Tile_1NP_Beige: FLOOR_60x30,
  // hand-troweled matte sterka columns (ref_32)
  Concrete_Exposed: ['stierka_smooth', 0.5, false, { ns: 0.3, rough: 0.82 }],
  Floor_Garage_Grey: ['beton_sterka', 0.5, true, { ns: 0.32, rough: 0.76 }],
  Plaster_Int_Warm: ['lime_plaster', 0.4, true], Plaster_White: ['lime_plaster', 0.4, true], Plaster_Ext_Cream: ['r4_facade', 2.0, true, { ns: 0.8, rough: 0.92 }],
  Wall_Warm_Cream: ['lime_plaster', 0.4, true], Wall_Mezz_Red: ['lime_plaster', 0.4, true], Wall_Master_Ochre: ['lime_plaster', 0.4, true],
  Wall_Apple_Green: ['lime_plaster', 0.4, true], Wall_Study_Ochre: ['lime_plaster', 0.4, true], Wall_Kids_Peach: ['lime_plaster', 0.4, true], Stone_Beige_Plinth: ['lime_plaster', 0.4, true],
  // three flush large-format matte corten panels 1.2 x 2.4 m (ref_38) — no raised grid
  Corten_Bronze: ['corten_panel', [0.8333, 0.4167], false, { ns: 0.22, rough: 0.72, env: 0.7, mul: [0.72, 1.15, 1.7] }],
  // large-format 60 x 30 wall tiles with soft cloudy veining + slate in the same format (ref_35 / ref_36); 60 x 60 on the floor (MESH_RULES)
  Bath_Beige_Tile: ['porcelain_cream', [0.8333, 1.6667], false, { ns: 0.6, rough: 0.45, mul: [0.80, 0.72, 0.60] }], Bath_Dark_Slate: ['bath_slate_tile', [0.8333, 1.6667], false, { ns: 0.6, rough: 0.6, mul: [0.92, 1.0, 1.08] }],
  Tile_Patio: ['paver_grey', 0.8333, false, { ns: 0.8, mul: [0.98, 1.0, 1.03] }], Paver_Driveway: ['driveway_pavers', 0.8333, false, { ns: 0.9 }],
  // red ribbed metal roof (IMG_5386): texture seams run along V -> rotate 90 deg so they run DOWN the slope (world UV u = along slope)
  Roof_Clay_RedBrown: ['roof_seam_burgundy', 1.0, false, { rot: Math.PI / 2, rough: 0.5, env: 0.9, mul: [1.7, 1.6, 1.7] }],
  Timber_Gable_Orange: ['timber_frame', 0.7, true], Wood_Window_Frame: ['timber_frame', 0.7, true], Wood_Roof_Soffit: ['timber_frame', 0.7, true],
  Wood_Balcony_Deck: ['r4_wpc', [1.1905, 0.5556], false, { rot: Math.PI / 2, ns: 0.9, rough: 0.72, mul: [0.62, 0.72, 0.90] }], Wood_Balcony_Slat: ['timber_frame', 0.7, true], 
  // garden buildings and paving
  Kulna_Boards: ['r4_kulna_boards', [0.8065, 0.2439], false, { ns: 0.9, rough: 0.9, mul: [1.25, 1.25, 1.25] }], Kulna_Roof_Sheet: ['r4_kulna_roof', [0.15625, 0.25], false, { rot: Math.PI / 2, ns: 0.4, rough: 0.6, mul: [0.80, 0.62, 0.62] }],
  Block_Paving_Grey: ['r4_block_paving', [0.3125, 0.3846], false, { ns: 0.9, rough: 0.92, mul: [0.92, 0.96, 1.02] }], Concrete_Slab_Path: ['beton_sterka', 0.7, true, { ns: 0.9, rough: 0.92 }], Concrete_Weathered: ['beton_sterka', 0.6, true, { ns: 0.9, rough: 0.92 }],
  Concrete_Palisade: ['beton_sterka', 1.1, true, { ns: 0.9, rough: 0.92 }], Asphalt_Road: ['beton_sterka', 1.4, true, { ns: 1.0, rough: 0.95 }], Sklep_Roof_Sheet: ['beton_sterka', 0.8, true, { ns: 0.4, rough: 0.7 }],
  // basement: ~30 x 30 cm tiles (half-size crop of the 60 x 30 pair), marbled vinyl, carpet
  Tile_Garage_30x30: ['paver_grey', 1.6667, true, { ns: 0.5, rough: 0.55 }], Tile_Cellar_Grey: ['paver_grey', 1.6667, true, { ns: 0.5, rough: 0.5 }], Tile_Blue_Floral: ['porcelain_cream', 3.3333, true, { ns: 0.6, rough: 0.28 }],
  Vinyl_Marble_Grey: ['bath_slate_tile', 0.45, true, { ns: 0.15, rough: 0.45 }], Carpet_Terracotta: ['shag_rug', 3.0, true, { ns: 0.5 }], Door_Grey_Marbled: ['bath_slate_tile', 0.9, true, { ns: 0.3, rough: 0.4 }],
  Wall_Basement_Yellow: ['lime_plaster', 0.4, true], Wood_Door_Orange: ['timber_frame', 0.9, true, { ns: 0.4, rough: 0.42 }], Wood_Pine_Sash: ['timber_frame', 1.2, true], Wood_Beech: ['oak_parquet', 0.6, true, { ns: 0.2 }],
  Log_Bark: ['timber_frame', 2.0, true, { ns: 1.0 }], Log_End: ['timber_frame', 3.0, true, { ns: 0.4 }], Trunk_Weathered: ['timber_frame', 1.6, true], Cardboard: FAB(6, 0.2), Cork_Board: ['shag_rug', 6, true, { ns: 0.3 }],
  Fabric_Orange_Cover: FAB(8, 0.4), Cloth_Navy: FAB(9, 0.5), Cloth_Charcoal: FAB(9, 0.5), Cloth_Beige: FAB(9, 0.5), Cloth_Red: FAB(9, 0.5), Cloth_Yellow: FAB(9, 0.5), Plush_Pink: ['terry_towel', 5, true, { ns: 1.0 }], Tarp_Green: FAB(5, 0.4), Net_Green: FAB(6, 0.5),
  Wood_Skirting: ['timber_frame', 0.7, true],
  Lawn_Green: ['lawn_grass', 0.3, true],
  // ---- sculpted soft furnishings (v5_soft.py)
  Leather_Black_Sofa: ['leather_grain', 5, true, { ns: 0.45, rough: 0.46, env: 1.1 }],
  Sofa_Base_Dark: ['leather_grain', 5, true, { ns: 0.3 }],
  Fabric_Pillow_Grey: FAB(), Fabric_Pillow_Lime: FAB(), Fabric_Pillow_Red: FAB(), Fabric_Pillow_Ochre: FAB(), Fabric_Pillow_Moss: FAB(), Fabric_Pillow_Taupe: FAB(),
  Linen_Duvet_White: FAB(8, 0.4), Linen_Pillow_White: FAB(8, 0.4), Mattress_White: FAB(12, 0.3), Duvet_Sage: FAB(8, 0.45), Jersey_Taupe: FAB(12, 0.3), Basket_Woven_Cream: ['woven_rug', 6, true], Office_Black_Mesh: FAB(14, 0.4), Knit_Throw_Taupe: FAB(5, 0.9),
  Fabric_Charcoal: FAB(), Fabric_Taupe: FAB(), Vazka_Grey_Pillow: FAB(),
  Terry_Towel_White: ['terry_towel', 6.667, true, { ns: 0.9 }], Terry_Towel_Aqua: ['terry_towel', 6.667, true, { ns: 0.9 }],
  Rug_Shag_Cream: ['shag_rug', 2.5, false, { ns: 1.0 }], Rug_Woven_Grey: ['woven_rug', 1.4, true], Placemat_Woven_Charcoal: ['woven_rug', 5, true],
  Wood_Teak_Honey: ['dining_oak', 0.8, true, { rough: 0.5 }],
  Bark_Conifer: ['timber_frame', 2.0, true, { ns: 1.0 }], Gravel_Strip: ['beton_sterka', 1.5, true, { ns: 1.0 }], Rock_Boulder: ['beton_sterka', 1.2, true, { ns: 1.0 }], Soil_Mulch: ['shag_rug', 2.2, true, { ns: 1.0 }],
  Console_Stone_Panel: ['stierka_smooth', 1.5, true, { ns: 0.6 }],
};
// per-mesh overrides: [mesh-name regex, material name (null = any), rule]
const SAND = ['r4_sandstone', [0.2381, 0.5], false, { ns: 1.0, rough: 0.88, mul: [0.80, 0.80, 0.80] }];       // real split sandstone of the garage block (IMG_5321)
const DARK_STONE = ['sandstone_ashlar', 0.6667, false, { ns: 1.0, rough: 0.95, mul: [0.20, 0.19, 0.19] }];      // weathered chimney (ref_08 / ref_12)
const MESH_RULES = [
  [/^Entry_Step/, 'Paver_Driveway', ['porcelain_cream', 1.6667, false, { ns: 0.7, rough: 0.55 }]],               // light tiled front steps (ref_02)
  [/^Floor_2NP_Slab_Bath/, null, FLOOR_60x30],
  // beige split stone wherever the photos show it: fireplace surround, terrace curb + steps, foundation band, garage front, entrance pier, cellar
  [/^(West_Outdoor_Fireplace_Base|Patio_West_(Curb|Step)|Patio_Plinth_Cladding|Plinth_1NP_West|Garage_Wall_(North_Front|West_Block|East_BlockStone|\w+_Cladding)|Front_Stone_Pier|Sklep_Wall_(Front_Low|East_LowStone)|SklepYard_)/, 'Stone_Beige_Plinth', SAND],
  [/^(West_Chimney_Stack|Roof_Chimney_Small)/, 'Chimney_Dark_Stone', DARK_STONE],
];
// photographs mapped 1:1 onto their own quads (UV 0..1): material name -> [file, roughness, tint]
const PHOTO = { Photo_Corten_Panel: ['corten_chimney_real.jpg', 0.72, [0.62, 0.60, 0.62]], Photo_Walnut_Door: ['walnut_door_real.jpg', 0.44, [0.66, 0.68, 0.80]] };
// procedural canvas sets (generated in proc_textures.js)
const CARD = { Foliage_Spruce_Blue: 'spruce', Foliage_Spruce_Dark: 'spruce', Foliage_Spruce_Green: 'spruce', Foliage_Pine_Gold: 'pine', Foliage_Larch: 'larch', Foliage_Thuja_Card: 'thuja', Foliage_Grass_Ornamental: 'grass' };
const CLUMP = { Foliage_Boxwood: 2.6, Foliage_Juniper: 2.2, Foliage_Thuja: 1.6, Foliage_Spruce_Core: 2.0, Foliage_Heather: 3.0 };
const LEAF = { Leaf_Bamboo_Green: [96, 150, 64], Leaf_Snake_Green: [40, 78, 44], Leaf_Snake_Edge: [170, 176, 80] };

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

// ---------------------------------------------------------------- one composable shader patch per material
// flags: userData.rough30 (JSON-safe bool) + a side table (textures / shared uniforms must never live in userData, which
// Material.clone() deep-copies through JSON): { duskMap: Texture, probe: bool, cap: { y, join } }
//   baked  (lightMap present) : diffuse = albedo * E, E = irradiance decoded from the Cycles day / dusk maps. No sun, hemi, IBL diffuse or aoMap.
//   probe  (indoor, unbaked)  : diffuse = albedo * a constant two-tone room irradiance, so small props match the baked rooms.
//   cap    (section cut)      : back faces seen through a clip plane are painted as one flat, crisp cut surface.
export const ROOM_N = 14;                       // light zones: per-room 2700 K lamp glow driven by the device toggles
const vecs = () => Array.from({ length: ROOM_N }, () => new THREE.Vector3());
export const LIGHT = {
  uS: { value: 1.2 }, uDusk: { value: 0 }, uKey: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) },
  uRoomMin: { value: vecs().map((v) => v.set(1e3, 1e3, 1e3)) }, uRoomMax: { value: vecs().map((v) => v.set(1e3, 1e3, 1e3)) },
  uRoomPos: { value: Array.from({ length: ROOM_N }, () => new THREE.Vector4(0, 0, 0, 1)) },   // xyz = lamp, w = 1 / radius^2
  uRoomGlow: { value: vecs() }, uRoomOff: { value: new Float32Array(ROOM_N) },
  uCapColor: { value: new THREE.Color(0xe8e5e0) },
};
const DUSK = LIGHT.uDusk;
const PX = new WeakMap();
export const getPatch = (m) => PX.get(m) || {};

const GLSL_LIGHT = `
varying vec3 vWPosR;
uniform float uKey, uDusk; uniform vec3 uTint;
uniform vec3 uRoomMin[ROOM_N], uRoomMax[ROOM_N], uRoomGlow[ROOM_N]; uniform vec4 uRoomPos[ROOM_N]; uniform float uRoomOff[ROOM_N];
// lamp glow of the zone this fragment is in; 'keep' dims the baked dusk light where that lamp is switched off
vec3 roomGlow(vec3 p, out float keep) {
  vec3 g = vec3(0.0); keep = 1.0;
  for (int i = 0; i < ROOM_N; i++) {
    vec3 d = max(uRoomMin[i] - p, p - uRoomMax[i]);
    float w = 1.0 - smoothstep(0.0, 0.11, max(d.x, max(d.y, d.z)));
    if (w > 0.0) { vec3 q = p - uRoomPos[i].xyz; w *= exp(-dot(q, q) * uRoomPos[i].w); g += w * uRoomGlow[i]; keep *= 1.0 - w * uDusk * uRoomOff[i]; }
  }
  return g;
}`.replaceAll('ROOM_N', String(ROOM_N));
const GLSL_SPEC = 'mix(0.35, 0.9, metalnessFactor) * (reflectedLight.directSpecular + reflectedLight.indirectSpecular)';
const GLSL_CLEARCOAT = `
#ifdef USE_CLEARCOAT
  outgoingLight += 0.35 * material.clearcoat * (clearcoatSpecularDirect + clearcoatSpecularIndirect);
#endif`;
const GLSL_BAKED = `{
  float keep; vec3 glow = roomGlow(vWPosR, keep);
  vec3 E = dec(texture2D(lightMap, vLightMapUv).rgb);
  #ifdef HAS_DUSK
  E = mix(E, dec(texture2D(lightMapDusk, vLightMapUv).rgb), uDusk);
  #endif
  outgoingLight = material.diffuseColor * (E * uKey * keep * uTint + glow * mix(1.0, 0.4, uDusk)) + ${GLSL_SPEC} + totalEmissiveRadiance;${GLSL_CLEARCOAT}
}
`;
const GLSL_PROBE = `{
  float keep; vec3 glow = roomGlow(vWPosR, keep);
  float upN = inverseTransformDirection(normal, viewMatrix).y * 0.5 + 0.5;
  vec3 E = mix(vec3(0.66, 0.61, 0.54), vec3(0.42, 0.33, 0.24), uDusk) * mix(0.42, 1.0, upN);
  outgoingLight = material.diffuseColor * (E * uKey * keep * uTint + glow * mix(1.0, 0.4, uDusk)) + ${GLSL_SPEC} + totalEmissiveRadiance;${GLSL_CLEARCOAT}
}
`;
// Exact caps: follow the view ray to the cut plane. If that point lies inside this solid's plan rectangle (vBox), the ray enters through the cut,
// so the back face is drawn as the cut face AT the plane; otherwise the ray came in through a side and the front face is what must be seen.
// uJoin = [east, south, west, north] planes of facades that are cut away: whatever a rear wall or partition keeps inside them is cut face too.
const GLSL_CAP = `gl_FragDepth = gl_FragCoord.z;
if (!gl_FrontFacing) {
  vec3 ray = vWPosR - cameraPosition; float k = (uCapY - cameraPosition.y) / (abs(ray.y) < 1e-5 ? -1e-5 : ray.y);
  vec2 q = cameraPosition.xz + ray.xz * k;
  if (k <= 0.0 || k > 1.0001 || any(lessThan(q, vBox.xy - 0.001)) || any(greaterThan(q, vBox.zw + 0.001))) discard;
  vec4 cp = projectionMatrix * viewMatrix * vec4(cameraPosition + ray * k, 1.0);
  gl_FragDepth = clamp(cp.z / cp.w * 0.5 + 0.5, 0.0, 1.0);
  outgoingLight = uCapColor; diffuseColor.a = 1.0;
} else if (vWPosR.x > uJoin.x || vWPosR.z < uJoin.y || vWPosR.x < uJoin.z || vWPosR.z > uJoin.w) outgoingLight = uCapColor;
`;
export function composePatch(m, extra) {
  if (extra) PX.set(m, { ...getPatch(m), ...extra });
  const x = getPatch(m), rough30 = !!(m.userData && m.userData.rough30), baked = !!m.lightMap, probe = !baked && !!x.probe, cap = x.cap || null, lit = baked || probe;
  const flags = (rough30 ? 'r' : '') + (baked ? (x.duskMap ? 'bd' : 'b') : '') + (probe ? 'p' : '') + (cap ? 'c' : '');
  if (!flags) { m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => ''; return m; }
  m.onBeforeCompile = (sh) => {
    const inject = (stage, marker, code) => {
      if (!sh[stage].includes(marker)) throw new Error(`materials_v4: shader marker '${marker}' not found`);
      sh[stage] = sh[stage].replace(marker, code);
    };
    if (rough30) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('roughnessFactor *= texelRoughness.g;', 'roughnessFactor *= mix(1.0, texelRoughness.g, 0.3);'));
    if (!lit && !cap) return;
    inject('vertexShader', '#include <common>', '#include <common>\nvarying vec3 vWPosR;');
    inject('vertexShader', '#include <project_vertex>', '#include <project_vertex>\nvWPosR = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    let head = lit ? GLSL_LIGHT : '\nvarying vec3 vWPosR;', body = '';
    if (lit) for (const k of ['uKey', 'uDusk', 'uTint', 'uRoomMin', 'uRoomMax', 'uRoomPos', 'uRoomGlow', 'uRoomOff']) sh.uniforms[k] = LIGHT[k];
    if (baked) {
      sh.uniforms.uS = LIGHT.uS;
      head += '\nuniform float uS;\nvec3 dec(vec3 t) { return -log(1.0 - min(t, vec3(0.992))) / uS; }';
      if (x.duskMap) { sh.uniforms.lightMapDusk = { value: x.duskMap }; head += '\n#define HAS_DUSK\nuniform sampler2D lightMapDusk;'; }
      body += GLSL_BAKED;
    } else if (probe) body += GLSL_PROBE;
    if (cap) { sh.uniforms.uCapY = cap.y; sh.uniforms.uJoin = cap.join; sh.uniforms.uCapColor = LIGHT.uCapColor; head += '\nvarying vec4 vBox; uniform float uCapY; uniform vec3 uCapColor; uniform vec4 uJoin; uniform mat4 projectionMatrix;';
      inject('vertexShader', '#include <common>', '#include <common>\nattribute vec4 aBox; varying vec4 vBox;'); inject('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvBox = aBox;'); body += GLSL_CAP; }
    inject('fragmentShader', '#include <common>', '#include <common>' + head);
    inject('fragmentShader', '#include <opaque_fragment>', body + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'r2' + flags;
  m.needsUpdate = true;
  return m;
}

export function createMaterialsV4({ renderer, anisotropy = 8, manager }) {
  const loader = new THREE.TextureLoader(manager);
  const texCache = new Map();
  const photos = {};       // material name -> texture mapped 1:1
  const sets = {};         // name -> { albedo, normal, rough, avg: Color(linear) }
  const lm = {}, lmd = {};           // atlas -> texture (lmd = dusk lightmap)
  let manifest = {}, meta = {};
  let _mirrorEnv = null;
  function mirrorEnv() {
    if (_mirrorEnv) return _mirrorEnv;
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const g = cv.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#f4f1ea'); gr.addColorStop(0.45, '#d9dde0'); gr.addColorStop(0.5, '#c4c2bb'); gr.addColorStop(1, '#8c8478');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
    const t = new THREE.CanvasTexture(cv); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace;
    const pm = new THREE.PMREMGenerator(renderer); _mirrorEnv = pm.fromEquirectangular(t).texture; t.dispose(); pm.dispose();
    return _mirrorEnv;
  }
  const api = { sets, lm, lmd, get manifest() { return manifest; }, variants: new Map(), ember: null, glass: [], light: LIGHT, composePatch };
  api.proc = () => proc();

  const loadTex = (url, { srgb, flipY = true, channel = 0, repeatWrap = true }) => new Promise((res, rej) => loader.load(url, (t) => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.flipY = flipY; t.channel = channel; t.anisotropy = anisotropy;
    if (repeatWrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    res(t);
  }, undefined, (e) => rej(new Error(`texture ${url}: ${e && e.message || e}`))));

  function averageColor(img, opaqueOnly = false) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 16;
    const g = cv.getContext('2d'); g.drawImage(img, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data; let r = 0, gg = 0, b = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { if (opaqueOnly && d[i + 3] < 128) continue; r += srgbToLin(d[i] / 255); gg += srgbToLin(d[i + 1] / 255); b += srgbToLin(d[i + 2] / 255); n++; }
    n = Math.max(n, 1); return new THREE.Color(r / n, gg / n, b / n);
  }

  // procedural textures (created lazily once)
  let PROC = null;
  const proc = () => {
    if (PROC) return PROC;
    PROC = { plaid: plaidTexture(), bw: bwPatternTexture(), clump: clumpTextures(), card: {}, leaf: {} };
    for (const [m, k] of Object.entries(CARD)) PROC.card[m] = foliageCardTexture(k);
    for (const [m, c] of Object.entries(LEAF)) PROC.leaf[m] = leafTexture(c);
    return PROC;
  };

  api.load = async () => {
    manifest = await (await fetch(LM_DIR + 'lightmap_manifest.json')).json();
    meta = await (await fetch(LM_DIR + 'lightmap_meta.json')).json();
    LIGHT.uS.value = meta.s;
    const jobs = [];
    for (const [name, dir] of Object.entries(SETS)) {
      jobs.push((async () => {
        const [albedo, normal, rough] = await Promise.all([
          loadTex(`${dir}${name}_albedo.jpg`, { srgb: true }), loadTex(`${dir}${name}_normal.jpg`, { srgb: false }), loadTex(`${dir}${name}_rough.jpg`, { srgb: false }),
        ]);
        sets[name] = { albedo, normal, rough, avg: averageColor(albedo.image) };
      })());
    }
    for (const [name, [file]] of Object.entries(PHOTO)) jobs.push(loadTex(CUSTOM_DIR + file, { srgb: true, flipY: false, repeatWrap: false }).then((t) => { photos[name] = t; }));
    // glTF UV origin is top-left; Three's TextureLoader defaults flipY = true, so baked uv1 textures MUST use flipY = false.
    const dusk = new Set(meta.dusk || []);
    for (const a of new Set(Object.values(manifest))) {
      jobs.push(loadTex(`${LM_DIR}lm_${a}.jpg`, { srgb: true, flipY: false, channel: 1, repeatWrap: false }).then((t) => { lm[a] = t; }));
      if (dusk.has(a)) jobs.push(loadTex(`${LM_DIR}lmd_${a}.jpg`, { srgb: true, flipY: false, channel: 1, repeatWrap: false }).then((t) => { lmd[a] = t; }));
    }
    await Promise.all(jobs);
    for (const t of [...Object.values(lm), ...Object.values(lmd)]) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; }
    proc();
    return api;
  };

  const scaled = (tex, rep, rot = 0) => {
    const [ru, rv] = Array.isArray(rep) ? rep : [rep, rep];
    const key = tex.uuid + '|' + ru + '|' + rv + '|' + rot;
    if (!texCache.has(key)) { const t = tex.clone(); t.repeat.set(ru, rv); t.rotation = rot; t.needsUpdate = true; texCache.set(key, t); }
    return texCache.get(key);
  };
  const tintTo = (m, srcColor, avg, cap = 1.5) => m.color.setRGB(Math.min(cap, srcColor.r / Math.max(avg.r, 0.02)), Math.min(cap, srcColor.g / Math.max(avg.g, 0.02)), Math.min(cap, srcColor.b / Math.max(avg.b, 0.02)), THREE.LinearSRGBColorSpace);

  // ---------------------------------------------------------------- upgraded materials (cached per source material + rule)
  const cache = new Map();
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);

  function pbrFrom(src, [setName, rep, tint, opts = {}]) {
    const s = sets[setName]; if (!s) return src;
    const rot = opts.rot || 0;
    const m = new THREE.MeshStandardMaterial({
      name: src.name, map: scaled(s.albedo, rep, rot), normalMap: scaled(s.normal, rep, rot), roughnessMap: scaled(s.rough, rep, rot),
      roughness: 1, metalness: src.metalness || 0, side: src.side, envMapIntensity: opts.env || 1,
    });
    const legacyNs = setName === 'beton_sterka' ? 0.32 : 1.0;
    const ns = opts.ns !== undefined ? opts.ns : legacyNs; m.normalScale.set(ns, ns);
    // target roughness is the EFFECTIVE value: the roughnessMap is only gently blended (30%) so the surface never reads glossier than the target
    const target = opts.rough || (setName === 'beton_sterka' ? 0.76 : 0);
    if (target) { m.roughness = Math.min(1, target / 0.85); m.userData.rough30 = true; }
    if (tint) tintTo(m, src.color, s.avg);
    else if (opts.mul) m.color.setRGB(...opts.mul, THREE.LinearSRGBColorSpace);
    return m;
  }

  function procFrom(src) {
    const n = src.name, P = proc();
    if (CARD[n]) {   // alpha-tested foliage card (needles / scale-leaf sprays / grass blades)
      const t = P.card[n];
      const m = new THREE.MeshStandardMaterial({ name: n, map: t, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0, envMapIntensity: 0.7 });
      tintTo(m, src.color, averageColor(t.image, true), 1.8);
      return m;
    }
    if (CLUMP[n] !== undefined) {
      const rep = CLUMP[n];
      const m = new THREE.MeshStandardMaterial({ name: n, map: scaled(P.clump.albedo, rep), normalMap: scaled(P.clump.normal, rep), roughness: 0.9, metalness: 0, envMapIntensity: 0.7 });
      m.normalScale.set(1.4, 1.4);
      tintTo(m, src.color, averageColor(P.clump.albedo.image), 2.0);
      return m;
    }
    if (LEAF[n]) {
      const t = P.leaf[n];
      const m = new THREE.MeshStandardMaterial({ name: n, map: t, side: THREE.DoubleSide, roughness: 0.55, metalness: 0 });
      tintTo(m, src.color, averageColor(t.image), 1.8);
      return m;
    }
    if (n === 'Fabric_Plaid_Green' || n === 'Duvet_Pattern_BW') {
      const fw = sets.fabric_weave;
      const m = new THREE.MeshStandardMaterial({ name: n, map: scaled(n === 'Fabric_Plaid_Green' ? P.plaid : P.bw, n === 'Fabric_Plaid_Green' ? 2.2 : 1.6), roughness: 0.95, metalness: 0, side: src.side });
      if (fw) { m.normalMap = scaled(fw.normal, 9); m.normalScale.set(0.6, 0.6); }
      return m;
    }
    return null;
  }

  function special(src) {
    const n = src.name;
    // Glass WITHOUT transmission (Round 1 perf): physical transmission forces a second full opaque render of the scene every frame
    // (it doubled draw calls + triangles). Thin architectural glass = low-opacity tint + env reflections reads the same at this scale.
    // Window + shower glass keep a tamed specular (no blown-out white sheet over the shower — critic P6).
    if (n === 'Glass_Railing') return phys({ name: n, color: 0xd2e6ea, transparent: true, opacity: 0.2, roughness: 0.06, specularIntensity: 0.5, metalness: 0, envMapIntensity: 1.0, side: THREE.DoubleSide, depthWrite: false });
    if (n === 'Glass_Clear') return phys({ name: n, color: 0xd9e9ee, transparent: true, opacity: 0.16, roughness: 0.08, specularIntensity: 0.4, metalness: 0, envMapIntensity: 0.9, side: THREE.DoubleSide, depthWrite: false });
    if (n === 'Glass_Frosted') return phys({ name: n, color: 0xeef3f2, transparent: true, opacity: 0.72, roughness: 0.42, metalness: 0, sheen: 0.4, sheenColor: new THREE.Color(0xf4f7f6), sheenRoughness: 0.6, envMapIntensity: 0.8, side: THREE.DoubleSide, depthWrite: false });
    // firebox glass: thin smoked glass WITHOUT transmission, so the animated corten flames (additive, behind it) stay visible
    if (n === 'Fireplace_Glass') return new THREE.MeshStandardMaterial({ name: n, color: 0x15161a, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 0.9 });
    if (n === 'Console_Grey_Front') return phys({ name: n, color: 0xa9bab1, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.0 });   // pale grey-green glass flap (ref_38)
    if (n === 'Plastic_Shell_White') return phys({ name: n, color: 0xeeedea, roughness: 0.34, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3, side: THREE.DoubleSide });
    if (n === 'Fabric_Sheer_Curtain') return new THREE.MeshStandardMaterial({ name: n, color: 0xf6f1e6, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false });
    if (n === 'Fabric_Sheer_Warm') return new THREE.MeshStandardMaterial({ name: n, color: 0xf3c79c, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });   // peach / orange sheers (ref_24)
    if (n === 'Wardrobe_Panel_White') return phys({ name: n, color: 0xdfe3dc, roughness: 0.3, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.8 });   // back-lacquered milk glass of the sliding doors (ref_34)
    if (PHOTO[n]) return new THREE.MeshStandardMaterial({ name: n, map: photos[n], color: new THREE.Color().setRGB(...PHOTO[n][2], THREE.LinearSRGBColorSpace), roughness: PHOTO[n][1], metalness: 0 });
    if (n === 'Glass_Satin_Grey') return phys({ name: n, color: 0x9ba39f, roughness: 0.32, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.2, envMapIntensity: 0.8 });     // satin sliding doors of the kutloch
    if (n === 'Coat_Niche_Red_Glass') return phys({ name: n, color: 0xb81f1c, roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.9 });
    if (/^Chrome_Polished$/.test(n)) return Object.assign(src.clone(), { metalness: 0.95, roughness: 0.1 });
    if (/^(Chrome_Brushed|Stainless_Brushed|Steel_Brushed|Alu_Brushed|Oven_Stainless|Fireplace_Insert_Steel|Solar_Alu_Frame|Tank_Silver|Zinc_Galvanised)$/.test(n)) {
      const m = src.clone(); m.metalness = 0.92; m.roughness = THREE.MathUtils.clamp(src.roughness, 0.14, 0.28); m.envMapIntensity = 1.3; return m;
    }
    // clean silvered architectural mirror: reflects a private soft gradient room (never the HDRI studio -> no tripod / softbox in the glass)
    if (n === 'Mirror_Backlit') { const m = src.clone(); m.color.setHex(0xc9d3dc); m.metalness = 0.9; m.roughness = 0.1; m.envMap = mirrorEnv(); m.envMapIntensity = 0.45; return m; }
    return null;
  }

  api.upgrade = (src, meshName = '') => {
    if (!src || !src.isMeshStandardMaterial) return src;
    let rule = RULES[src.name], ruleKey = src.name;
    for (const [re, matName, r] of MESH_RULES) if (re.test(meshName) && (matName === null || src.name === matName)) { rule = r; ruleKey = re.source; }
    const key = src.uuid + '|' + (rule ? ruleKey + rule[0] + rule[1] : '');
    if (cache.has(key)) return cache.get(key);
    let out = special(src) || procFrom(src);
    if (!out && rule) out = pbrFrom(src, rule);
    if (!out) out = src;
    if (out !== src) { out.userData = { ...src.userData, ...out.userData, src: src.name }; if (src.alphaMode) out.alphaMode = src.alphaMode; }
    if (out.name === 'Fireplace_Ember_Glow') { out.userData.baseEmissive = out.emissiveIntensity; api.ember = out; }
    if (/glass/i.test(out.name) && out.isMeshPhysicalMaterial) api.glass.push(out);
    composePatch(out);
    cache.set(key, out);
    return out;
  };

  api.upgradeScene = (root) => {
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => api.upgrade(m, o.name)) : api.upgrade(o.material, o.name);
    });
  };

  // ---------------------------------------------------------------- baked-light variants: one material per (material, atlas)
  // accepts a name or a mesh; multi-material glTF meshes load as a Group (node name) of '<name>', '<name>_1', ... children
  api.atlasOf = (m) => {
    if (typeof m === 'string') return manifest[m] || '';
    if (manifest[m.name]) return manifest[m.name];
    const p = m.parent;
    return (p && !p.isMesh && m.geometry && m.geometry.attributes.uv1 && manifest[p.name]) || '';
  };
  api.variant = (mat, atlas) => {
    if (!atlas || !lm[atlas] || !mat.isMeshStandardMaterial) return mat;
    const key = mat.uuid + '|' + atlas;
    if (api.variants.has(key)) return api.variants.get(key);
    const v = mat.clone();
    v.name = mat.name; v.userData = { ...mat.userData, atlas };
    v.lightMap = lm[atlas]; v.aoMap = null;      // occlusion is already part of the baked irradiance
    composePatch(v, lmd[atlas] ? { duskMap: lmd[atlas] } : {});
    api.variants.set(key, v);
    return v;
  };
  // indoor meshes without a lightmap (JS props, chrome, plants): same light model with a constant room irradiance instead of the realtime sun
  api.probeTree = (root) => root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.isMeshStandardMaterial && !m.lightMap && !m.transparent && !getPatch(m).probe) composePatch(m, { probe: true });
  });
  // dusk: 0 = Cycles day bake, 1 = Cycles blue-hour bake; key: exposure of the baked light; tint: grade of the baked light
  api.setLight = ({ dusk, key, tint }) => {
    if (dusk !== undefined) DUSK.value = THREE.MathUtils.clamp(dusk, 0, 1);
    if (key !== undefined) LIGHT.uKey.value = key;
    if (tint) LIGHT.uTint.value.copy(tint);
  };
  api.defineRoom = (i, { box: [x0, y0, z0, x1, y1, z1], pos, r = 2.4 }) => {
    LIGHT.uRoomMin.value[i].set(x0, y0, z0); LIGHT.uRoomMax.value[i].set(x1, y1, z1); LIGHT.uRoomPos.value[i].set(...pos, 1 / (r * r));
  };
  const _gc = new THREE.Color();
  // level 0..1 -> glow up to 0.25 (2700 K #ffb46b); 'dims' = the dusk bake contains this lamp, so switching it off darkens its zone
  api.setRoomLevel = (i, level, { color = 0xffb46b, dims = true } = {}) => {
    _gc.setHex(color).multiplyScalar(0.25 * THREE.MathUtils.clamp(level, 0, 1));
    LIGHT.uRoomGlow.value[i].set(_gc.r, _gc.g, _gc.b); LIGHT.uRoomOff.value[i] = dims ? 0.62 * (1 - Math.min(1, level * 2.5)) : 0;
  };
  api.hasDusk = () => Object.keys(lmd).length > 0;
  return api;
}
