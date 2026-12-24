// materials_v4.js — real PBR texture sets + hybrid light: Cycles INDIRECT irradiance lightmaps (uv1, day -> dusk cross-fade) + live sun with shadows
// + live lamps (pooled spots / points clipped to their room, and one analytic bounce zone per circuit).
// Physical glass / chrome / Lacobel, procedural fabrics + alpha foliage cards. Round 5 rules follow audit/r5_material_map.json.
// Applied to family_home.glb BEFORE cutaway.js merges meshes, so the merge can group by (material, lightmap atlas).
import * as THREE from 'three';
import { plaidTexture, bwPatternTexture, foliageCardTexture, leafTexture, clumpTextures } from './proc_textures.js';

const PBR_DIR = 'textures/pbr/', CUSTOM_DIR = 'textures/custom/', LM_DIR = 'textures/lightmaps/';
const SETS = {
  oak_parquet: PBR_DIR, lime_plaster: PBR_DIR, woven_rug: PBR_DIR, timber_frame: PBR_DIR, lawn_grass: PBR_DIR,
  beton_sterka: CUSTOM_DIR, dining_oak: CUSTOM_DIR, bath_slate_tile: CUSTOM_DIR,
  // Round 1 photo-matched sets (assets_v4/make_textures_r1.py)
  porcelain_cream: CUSTOM_DIR, stierka_smooth: CUSTOM_DIR, paver_grey: CUSTOM_DIR, roof_seam_burgundy: CUSTOM_DIR,
  // Round 4 sets cut from the real close-ups (tools/make_round4_sets.py); repeats below = 1 / metres covered (textures_round4_sets.json)
  r4_floor_tile: CUSTOM_DIR, r4_facade: CUSTOM_DIR, r4_sandstone: CUSTOM_DIR, r4_wpc: CUSTOM_DIR, r4_block_paving: CUSTOM_DIR, r4_kulna_roof: CUSTOM_DIR, r4_walnut: CUSTOM_DIR,
  sandstone_ashlar: CUSTOM_DIR, driveway_pavers: CUSTOM_DIR, fabric_weave: CUSTOM_DIR, leather_grain: CUSTOM_DIR, terry_towel: CUSTOM_DIR, shag_rug: CUSTOM_DIR,
};
// material name -> [texture set, repeat (1 UV = 1 m; number or [u, v]), tint-to-base-colour?, opts]
// opts: rough = effective target roughness (roughnessMap blended 30 %), ns = normal scale, rot = texture rotation, env = envMapIntensity
const FAB = (rep = 10, ns = 0.55) => ['fabric_weave', rep, true, { ns }];
const FLOOR_60x30 = ['r4_floor_tile', 1 / 1.2, false, { ns: 0.55, rough: 0.50 }];
const RULES = {
  Oak_Parquet: ['oak_parquet', 0.5, false, { mul: [0.72, 0.86, 1.0] }], Oak_Stair_Tread: ['oak_parquet', 0.5, false, { mul: [0.92, 1.12, 1.3] }], Wood_Oak_Light: ['oak_parquet', 0.9, false, { mul: [0.92, 1.12, 1.3] }],
  // real walnut veneer, horizontal grain (photo_11): doors, transoms, hall panels, kitchen fronts, vanities
  Walnut_Dark_Door: ['r4_walnut', [1.5385, 1.4286], false, { ns: 0.35, rough: 0.44, mul: [0.47, 0.64, 1.45] }], Kitchen_Walnut_Warm: ['r4_walnut', [1.5385, 1.4286], false, { ns: 0.35, rough: 0.42, mul: [0.52, 0.72, 1.55] }], Wood_Walnut_Dark: ['oak_parquet', 0.9, true],
  // EXACT 60 x 30 cm porcelain, stacked bond, long side along X in every room (ref_38 / ref_29 / IMG_5186 / photo_10): the texture is 2 x 4 real tile faces = 1.20 x 1.20 m,
  // UV0 is 1 unit = 1 m, so repeat 1 / 1.2 makes every tile 0.600 x 0.300 m
  Tile_1NP_Beige: FLOOR_60x30,
  // hand-troweled matte sterka columns (ref_32)
  Concrete_Exposed: ['stierka_smooth', 0.5, false, { ns: 0.3, rough: 0.82 }],
  Floor_Garage_Grey: ['beton_sterka', 0.5, true, { ns: 0.32, rough: 0.76 }],
  Plaster_Int_Warm: ['lime_plaster', 0.4, true], Plaster_White: ['lime_plaster', 0.4, true], Plaster_Ext_Cream: ['r4_facade', 2.0, true, { ns: 0.8, rough: 0.92, dim: [0.84, 0.79, 0.72] }],
  Wall_Warm_Cream: ['lime_plaster', 0.4, true], Wall_Mezz_Red: ['lime_plaster', 0.4, true], Wall_Master_Ochre: ['lime_plaster', 0.4, true],
  Wall_Apple_Green: ['lime_plaster', 0.4, true], Wall_Study_Ochre: ['lime_plaster', 0.4, true], Wall_Kids_Peach: ['lime_plaster', 0.4, true], Stone_Beige_Plinth: ['lime_plaster', 0.4, true],
  // large-format 60 x 30 wall tiles with soft cloudy veining + slate in the same format (ref_35 / ref_36); 60 x 60 on the floor (MESH_RULES)
  Bath_Beige_Tile: ['porcelain_cream', [0.8333, 1.6667], false, { ns: 0.6, rough: 0.45, mul: [0.80, 0.72, 0.60] }], Bath_Dark_Slate: ['bath_slate_tile', [0.8333, 1.6667], false, { ns: 0.6, rough: 0.6, mul: [0.92, 1.0, 1.08] }],
  Tile_Patio: ['paver_grey', 0.8333, false, { ns: 0.8, mul: [0.78, 0.78, 0.77] }], Paver_Driveway: ['driveway_pavers', 0.8333, false, { ns: 0.9, rough: 0.92, mul: [1.18, 1.10, 1.01] }],
  // red ribbed metal roof (IMG_5386): texture seams run along V -> rotate 90 deg so they run DOWN the slope (world UV u = along slope)
  Roof_Clay_RedBrown: ['roof_seam_burgundy', 1.0, false, { rot: Math.PI / 2, rough: 0.42, env: 0.9, mul: [0.66, 0.52, 0.54] }],
  Timber_Gable_Orange: ['timber_frame', 0.7, true], Wood_Window_Frame: ['timber_frame', 0.7, true], Wood_Roof_Soffit: ['timber_frame', 0.7, true],
  Wood_Balcony_Deck: ['r4_wpc', [1.1905, 0.5556], false, { rot: Math.PI / 2, ns: 0.9, rough: 0.72, mul: [0.62, 0.72, 0.90] }], Wood_Balcony_Slat: ['timber_frame', 0.7, true], 
  // garden buildings and paving
  Kulna_Roof_Sheet: ['r4_kulna_roof', [0.15625, 0.25], false, { rot: Math.PI / 2, ns: 0.4, rough: 0.6, mul: [0.80, 0.62, 0.62] }],
  Block_Paving_Grey: ['r4_block_paving', [0.3125, 0.3846], false, { ns: 0.9, rough: 0.92, mul: [0.92, 0.96, 1.02] }], Concrete_Slab_Path: ['beton_sterka', 0.7, true, { ns: 0.9, rough: 0.92 }], Concrete_Weathered: ['beton_sterka', 0.6, true, { ns: 0.9, rough: 0.92 }],
  Concrete_Palisade: ['beton_sterka', 1.1, true, { ns: 0.9, rough: 0.92, dim: [0.74, 0.69, 0.63] }], Asphalt_Road: ['beton_sterka', 1.4, true, { ns: 1.0, rough: 0.85 }], Sklep_Roof_Sheet: ['beton_sterka', 0.8, true, { ns: 0.4, rough: 0.7 }],
  // basement: ~30 x 30 cm tiles (half-size crop of the 60 x 30 pair), marbled vinyl, carpet
  Tile_Garage_30x30: ['paver_grey', 1.6667, true, { ns: 0.5, rough: 0.55 }], Tile_Cellar_Grey: ['paver_grey', 1.6667, true, { ns: 0.5, rough: 0.5 }], Tile_Blue_Floral: ['porcelain_cream', 3.3333, true, { ns: 0.6, rough: 0.28 }],
  Vinyl_Marble_Grey: ['bath_slate_tile', 0.45, true, { ns: 0.15, rough: 0.45 }], Carpet_Terracotta: ['shag_rug', 3.0, true, { ns: 0.5 }], Door_Grey_Marbled: ['bath_slate_tile', 0.9, true, { ns: 0.3, rough: 0.4 }],
  Wall_Basement_Yellow: ['lime_plaster', 0.4, true], Wood_Door_Orange: ['timber_frame', 0.9, true, { ns: 0.4, rough: 0.42 }], Wood_Pine_Sash: ['timber_frame', 1.2, true], Wood_Beech: ['oak_parquet', 0.6, true, { ns: 0.2 }],
  Log_Bark: ['timber_frame', 2.0, true, { ns: 1.0 }], Log_End: ['timber_frame', 3.0, true, { ns: 0.4 }], Trunk_Weathered: ['timber_frame', 1.6, true], Cardboard: FAB(6, 0.2), Cork_Board: ['shag_rug', 6, true, { ns: 0.3 }],
  Fabric_Orange_Cover: FAB(8, 0.4), Cloth_Navy: FAB(9, 0.5), Cloth_Charcoal: FAB(9, 0.5), Cloth_Beige: FAB(9, 0.5), Cloth_Red: FAB(9, 0.5), Cloth_Yellow: FAB(9, 0.5), Plush_Pink: ['terry_towel', 5, true, { ns: 1.0 }], Tarp_Green: FAB(5, 0.4), Net_Green: FAB(6, 0.5),
  Wood_Skirting: ['timber_frame', 0.7, true],
  Lawn_Green: ['lawn_grass', 0.3, false, { rough: 0.95, ns: 0.6, mul: [0.58, 0.80, 0.38] }],
  // ---- sculpted soft furnishings (v5_soft.py)
  Leather_Black_Sofa: ['leather_grain', 5, true, { ns: 0.45, rough: 0.46, env: 1.1 }],
  Sofa_Base_Dark: ['leather_grain', 5, true, { ns: 0.3 }],
  Fabric_Pillow_Grey: FAB(), Fabric_Pillow_Lime: FAB(), Fabric_Pillow_Red: FAB(), Fabric_Pillow_Ochre: FAB(), Fabric_Pillow_Moss: FAB(), Fabric_Pillow_Taupe: FAB(),
  Linen_Duvet_White: FAB(8, 0.4), Linen_Pillow_White: FAB(8, 0.4), Mattress_White: FAB(12, 0.3), Duvet_Sage: FAB(8, 0.45), Jersey_Taupe: FAB(12, 0.3), Basket_Woven_Cream: ['woven_rug', 6, true], Office_Black_Mesh: FAB(14, 0.4), Knit_Throw_Taupe: FAB(5, 0.9),
  Fabric_Charcoal: FAB(), Fabric_Taupe: FAB(), Vazka_Grey_Pillow: FAB(),
  Terry_Towel_White: ['terry_towel', 6.667, true, { ns: 0.9 }], Terry_Towel_Aqua: ['terry_towel', 6.667, true, { ns: 0.9 }],
  Rug_Shag_Cream: ['shag_rug', 2.5, false, { ns: 1.0 }], Rug_Woven_Grey: ['woven_rug', 1.4, true], Placemat_Woven_Charcoal: ['woven_rug', 5, true, { dim: [0.42, 0.41, 0.40] }], Placemat_Woven_Taupe: ['woven_rug', 5, true, { dim: [0.62, 0.58, 0.54] }],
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
// photographs mapped 1:1 onto their own quads (UV 0..1, flipY = false): material name -> [file, roughness, tint]
const ART = (file, t = 0.86) => [file, 0.72, [t, t, t]];
const PHOTO = {
  Walnut_Door_Master: ['walnut_door_clean_real.jpg', 0.42, [0.66, 0.66, 0.74]],
  Art_Rainbow_Arch: ART('art_rainbow_arch_real.jpg'), Art_Diamond: ART('art_diamond_real.jpg'), Art_Vertical_Abstract: ART('art_vertical_abstract_real.jpg'), Art_Horizontal_Grey: ART('art_horizontal_grey_real.jpg'),
  Art_Fern: ART('hall_fern_photo_real.jpg', 0.95), Art_WC_Landscape: ART('wc_landscape_real.jpg'), Art_Kitchen_Thyme: ART('kitchen_thyme_canvas_real.jpg'), Art_Master_Canyon: ART('master_painting_real.jpg'),
};
// photographs tiled in metres on the world-scale UV0: material name -> [file, [metres covered u, v], roughness, tint, rotation]
const WOOD_T = [0.74, 0.72, 0.74];
const TILED = {
  Kitchen_Lower_Wood: ['kitchen_lower_wood_real.jpg', [0.9, 0.45], 0.42, [0.50, 0.86, 2.0]],
  Dining_Table_Wood: ['dining_table_wood_real.jpg', [0.75, 0.38], 0.40, WOOD_T], Dining_Table_Wood_Cross: ['dining_table_wood_real.jpg', [0.75, 0.38], 0.40, WOOD_T, Math.PI / 2],
  Hall_Walnut_Veneer: ['walnut_veneer_real.jpg', [1.0, 1.0], 0.42, [0.47, 0.66, 1.45]],
  Corten_Tile_Uniform: ['corten_chimney_real.jpg', [1.2, 1.2], 0.68, [0.36, 0.38, 0.50]],
  Kulna_Boards: ['kulna_boards_real.jpg', [1.2, 1.6], 0.90, [0.95, 0.95, 0.95]],
  Step_Tile_Cream: ['floor_tile_60x30_real.jpg', [1.2, 1.2], 0.60, [0.90, 0.90, 0.90]],
};
// procedural canvas sets (generated in proc_textures.js)
const CARD = { Foliage_Spruce_Blue: 'spruce', Foliage_Spruce_Dark: 'spruce', Foliage_Spruce_Green: 'spruce', Foliage_Pine_Gold: 'pine', Foliage_Larch: 'larch', Foliage_Thuja_Card: 'thuja', Foliage_Grass_Ornamental: 'grass' };
const CLUMP = { Foliage_Boxwood: 2.6, Foliage_Juniper: 2.2, Foliage_Thuja: 1.6, Foliage_Spruce_Core: 2.0, Foliage_Heather: 3.0 };
const LEAF = { Leaf_Bamboo_Green: [78, 112, 58], Leaf_Snake_Green: [40, 78, 44], Leaf_Snake_Edge: [170, 176, 80] };

const FACADE = /^r4_(facade|sandstone)$/;      // texture sets of the outer walls: analytic sky light instead of a lightmap (GLSL_FACADE)
const INNER = new Set(['1np', '2np', 'furn']);
const FLAT = /^Kitchen_Upper_Cabinets/;       // crisp matte-cream fronts: a few texels per door only smear them, so they are lit without a lightmap
const OUTDOOR = new Set(['ext', 'est']);
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

// ---------------------------------------------------------------- one composable shader patch per material
// flags: userData.rough30 (JSON-safe bool) + a side table (textures / shared uniforms must never live in userData, which
// Material.clone() deep-copies through JSON): { duskMap: Texture, probe: bool, pal: bool, outdoor: bool, lawn: { mask, rect }, facade: bool, cap: { y, join } }
//   baked  (lightMap present) : diffuse = albedo * E + live sun * shadow + live lamps, E = indirect irradiance decoded from the Cycles day / dusk maps.
//   probe  (indoor, unbaked)  : the same with a constant two-tone room irradiance as E, so small props match the baked rooms.
//   pal    (batched)          : flat colours merged into one draw call; colour / roughness / metalness are vertex attributes.
//   cap    (section cut)      : back faces seen through a clip plane are painted as one flat, crisp cut surface.
export const ROOM_N = 48;                       // bounce zones: one per (circuit, room), compacted so that only the lit ones are looped over
export const POOL = { spots: 8, points: 4 };    // real THREE lights (lighting.js); constant counts, so a switched lamp never recompiles a shader
const vecs = (n = ROOM_N, v = 1e3) => Array.from({ length: n }, () => new THREE.Vector3(v, v, v));
export const LIGHT = {
  uS: { value: 1.2 }, uDusk: { value: 0 }, uKey: { value: 1 }, uKeyOut: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uZones: { value: 0 },
  uGainIn: { value: new THREE.Vector2(1, 1) }, uGainShell: { value: new THREE.Vector2(1, 1) }, uGainOut: { value: new THREE.Vector2(1, 1) },      // exposure normalisation of the bake (day, dusk), measured at load: api.calibrate()
  uRoomMin: { value: vecs() }, uRoomMax: { value: vecs() },
  uRoomPos: { value: Array.from({ length: ROOM_N }, () => new THREE.Vector4(0, 0, 0, 1)) },   // xyz = lamp, w = 1 / radius^2
  uRoomGlow: { value: Array.from({ length: ROOM_N }, () => new THREE.Vector4(0, 0, 0, 1)) },   // rgb = bounce, w = vertical stretch (uplights reach the ceiling)
  uRoomOff: { value: new Float32Array(ROOM_N) },
  uSpotMin: { value: vecs(POOL.spots, -1e3) }, uSpotMax: { value: vecs(POOL.spots) }, uPtMin: { value: vecs(POOL.points, -1e3) }, uPtMax: { value: vecs(POOL.points) },   // room boxes of the pooled lights: no light leaks through walls
  uCapColor: { value: new THREE.Color(0xe8e5e0) },
};
const DUSK = LIGHT.uDusk;
const PX = new WeakMap();
export const getPatch = (m) => PX.get(m) || {};

const GLSL_LIGHT = `
varying vec3 vWPosR;
uniform float uKey, uKeyOut, uDusk; uniform vec3 uTint; uniform int uZones;
uniform vec3 uRoomMin[ROOM_N], uRoomMax[ROOM_N]; uniform vec4 uRoomPos[ROOM_N], uRoomGlow[ROOM_N]; uniform float uRoomOff[ROOM_N];
uniform vec3 uSpotMin[SPOT_N], uSpotMax[SPOT_N], uPtMin[PT_N], uPtMax[PT_N];
float boxMask(vec3 a, vec3 b, vec3 p) { vec3 d = max(a - p, p - b); return 1.0 - smoothstep(0.0, 0.12, max(d.x, max(d.y, d.z))); }
// bounce light of the lamps in this fragment's room; 'keep' dims the baked dusk bounce of a lamp that is switched off
vec3 roomGlow(vec3 p, vec3 n, out float keep) {
  vec3 g = vec3(0.0); keep = 1.0;
  for (int i = 0; i < ROOM_N; i++) {
    if (i >= uZones) break;
    vec3 d = max(uRoomMin[i] - p, p - uRoomMax[i]); float o = max(d.x, max(d.y, d.z));
    if (o < 0.11) { float w = 1.0 - smoothstep(0.0, 0.11, o); vec3 q = uRoomPos[i].xyz - p; float l = length(q) + 1e-3; float f = 0.42 + 0.58 * dot(n, q) / l; q.y *= uRoomGlow[i].w;
      w *= exp(-dot(q, q) * uRoomPos[i].w); g += w * max(f, 0.12) * uRoomGlow[i].rgb; keep *= 1.0 - w * uDusk * uRoomOff[i]; }
  }
  return g;
}`.replaceAll('ROOM_N', String(ROOM_N)).replaceAll('SPOT_N', String(POOL.spots)).replaceAll('PT_N', String(POOL.points));
// stock light loop, with every pooled lamp clipped to its room box and skipped where it cannot reach (dynamic branch: cheap with 12 lamps)
const LIGHTS_BEGIN = (() => {
  let c = THREE.ShaderChunk.lights_fragment_begin;
  const patch = (call, min, max) => {
    if (!c.includes(call)) throw new Error('materials_v4: light loop marker not found');
    const k = c.indexOf(call), head = c.slice(0, k), tail = c.slice(k + call.length);
    c = head + call + ` directLight.color *= boxMask( ${min}[ i ], ${max}[ i ], vWPosR ); directLight.visible = dot( directLight.color, vec3( 1.0 ) ) > 0.0004;` + tail.replace('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,');
  };
  patch('getPointLightInfo( pointLight, geometryPosition, directLight );', 'uPtMin', 'uPtMax');
  patch('getSpotLightInfo( spotLight, geometryPosition, directLight );', 'uSpotMin', 'uSpotMax');
  return c;
})();
// The moon is a wide, faint source: its shadow map would draw a hard horizontal line of the eave across the walls. Facades take moonlight analytically instead;
// the switch-over happens between sunset and moonrise, while the directional light is off, so nothing pops.
const MOON_CUT = 'smoothstep(0.68, 0.88, uDusk)';
const FACADE_LIGHTS = (() => { const k = 'getDirectionalLightInfo( directionalLight, directLight );'; if (!LIGHTS_BEGIN.includes(k)) throw new Error('materials_v4: sun marker not found'); return LIGHTS_BEGIN.replace(k, `${k} directLight.color *= 1.0 - ${MOON_CUT};`); })();
const GLSL_SPEC = 'mix(0.35, 0.9, metalnessFactor) * (reflectedLight.directSpecular + reflectedLight.indirectSpecular)';
const GLSL_CLEARCOAT = `
#ifdef USE_CLEARCOAT
  outgoingLight += 0.75 * material.clearcoat * (clearcoatSpecularDirect + clearcoatSpecularIndirect);
#endif`;
// Decoding of the 8-bit maps. The bake stores 1 - exp(-s * E): bright rooms sit on the flat shoulder of that curve, where ONE JPG step of ONE channel is up to 17 %
// of its light. Decoding the channels on their own turns that noise into pink / green / orange stains, so the LEVEL is decoded from the luminance (three channels
// averaged, shoulder rolled off) and the COLOUR is a neutral room tone that only takes a share of the baked hue where the map is far from saturation.
const GLSL_DECODE = `
uniform float uS;
const vec3 LUM = vec3(0.2126, 0.7152, 0.0722);
vec3 decLM(vec3 t, vec3 tone, float hue, float gain) {
  float y = dot(t, LUM), h = clamp(0.5 + 0.5 * (0.965 - y) / 0.05, 0.0, 1.0); y = mix(0.965, y, h) - 0.05 * h * (1.0 - h);
  vec3 e = -log(1.0 - min(t, vec3(0.95))) / uS; vec3 c = clamp(e / max(dot(e, LUM), 1e-3), 0.5, 1.7);
  return -log(1.0 - y) / uS * gain * mix(tone, c, hue * smoothstep(0.01, 0.06, y) * (1.0 - smoothstep(0.35, 0.80, y)));
}`;
const GLSL_BAKED = `{
  float keep; vec3 wn = inverseTransformDirection(normal, viewMatrix), glow = roomGlow(vWPosR, wn, keep);
  vec3 E = decLM(texture2D(lightMap, vLightMapUv).rgb, TONE_DAY, 0.30, uGain.x); E /= 1.0 + 0.40 * dot(E, LUM);       // soft knee: table tops and bedding right under the studio fill keep their texture
  #ifdef HAS_DUSK
  E = mix(E, decLM(texture2D(lightMapDusk, vLightMapUv, 1.2).rgb, TONE_DUSK, 0.15, uGain.y), uDusk);
  #endif
  E += FLOOR;                                                                // faint fill: corners and unlit rooms stay readable
  outgoingLight = material.diffuseColor * (E * KEY * keep * uTint + glow) + reflectedLight.directDiffuse + ${GLSL_SPEC} + totalEmissiveRadiance;${GLSL_CLEARCOAT}
}
`;
// House facade (render + split stone). Its parts are spread over an outdoor atlas and the mis-exposed indoor basement atlas, so no map can make one even wall of
// them: the ambient light is analytic (open sky + ground bounce, occlusion under the eaves), sun, shadows and lamps are live like everywhere else.
const GLSL_FACADE = `{
  float keep; vec3 wn = inverseTransformDirection(normal, viewMatrix), glow = roomGlow(vWPosR, wn, keep);
  vec3 E = mix(vec3(0.66, 0.63, 0.59), vec3(0.25, 0.265, 0.32), uDusk) * mix(0.72, 1.10, wn.y * 0.5 + 0.5);
  float eave = min(4.36 + 0.243 * vWPosR.x, 5.95 - 0.28 * vWPosR.x) - vWPosR.y;                                         // height below the two roof planes of the house
  if (vWPosR.z > -8.0) E *= mix(0.62, 1.0, smoothstep(0.0, 1.1, eave));
  E += MOON_CUT * vec3(0.13, 0.155, 0.23) * max(dot(wn, vec3(-0.520, 0.700, 0.490)), 0.0);                                // moonlight without the ruler-sharp eave shadow (FACADE_LIGHTS)
  outgoingLight = material.diffuseColor * (E * uKeyOut * uTint + glow) + reflectedLight.directDiffuse + ${GLSL_SPEC} + totalEmissiveRadiance;
}
`;
const GLSL_PROBE = `{
  float keep; vec3 wn = inverseTransformDirection(normal, viewMatrix), glow = roomGlow(vWPosR, wn, keep);
  vec3 E = mix(vec3(0.74, 0.70, 0.63), vec3(0.34, 0.29, 0.23), uDusk) * mix(0.48, 1.0, wn.y * 0.5 + 0.5);
  outgoingLight = material.diffuseColor * (E * uKey * keep * uTint + glow) + reflectedLight.directDiffuse + ${GLSL_SPEC} + totalEmissiveRadiance;${GLSL_CLEARCOAT}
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
  const x = getPatch(m), rough30 = !!(m.userData && m.userData.rough30), baked = !!m.lightMap, probe = !baked && !!x.probe && !x.facade, cap = x.cap || null, lit = baked || probe || (!baked && !!x.facade), pal = !!x.pal, out = !!x.outdoor, lawn = x.lawn || null, facade = !baked && !!x.facade;
  const flags = (rough30 ? 'r' : '') + (baked ? (x.duskMap ? 'bd' : 'b') : '') + (probe ? 'p' : '') + (cap ? 'c' : '') + (pal ? 'v' : '') + (out ? (x.shell ? 's' : 'o') : '') + (lawn ? 'l' : '') + (facade ? 'f' : '');
  if (!flags) { m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => ''; return m; }
  m.onBeforeCompile = (sh) => {
    const inject = (stage, marker, code) => {
      if (!sh[stage].includes(marker)) throw new Error(`materials_v4: shader marker '${marker}' not found`);
      sh[stage] = sh[stage].replace(marker, code);
    };
    if (rough30) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('roughnessFactor *= texelRoughness.g;', 'roughnessFactor *= mix(1.0, texelRoughness.g, 0.3);'));
    if (pal) {   // batched flat colours: roughness / metalness travel as a vertex attribute
      inject('vertexShader', '#include <common>', '#include <common>\nattribute vec2 aRM; varying vec2 vRM;'); inject('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvRM = aRM;');
      inject('fragmentShader', '#include <common>', '#include <common>\nvarying vec2 vRM;');
      inject('fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;'); inject('fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
    }
    if (lawn) {  // the lawn never pokes through beds, paths and paving: discarded exactly under their footprint; soft large-scale colour variation
      sh.uniforms.uMask = lawn.mask; sh.uniforms.uMaskR = lawn.rect;
      inject('fragmentShader', '#include <common>', '#include <common>\nuniform sampler2D uMask; uniform vec4 uMaskR;');
      inject('fragmentShader', '#include <map_fragment>', `#include <map_fragment>
        { vec2 mq = (vWPosR.xz - uMaskR.xy) / uMaskR.zw; if (all(greaterThan(mq, vec2(0.0))) && all(lessThan(mq, vec2(1.0))) && texture2D(uMask, mq).g > 0.75) discard;
          float a = sin(vWPosR.x * 0.9 + sin(vWPosR.z * 0.7) * 1.4) * sin(vWPosR.z * 1.1 + 1.3) * 0.5 + 0.5, b = sin(vWPosR.x * 0.23 + 2.0) * sin(vWPosR.z * 0.31) * 0.5 + 0.5;
          diffuseColor.rgb *= mix(vec3(0.80, 0.92, 0.74), vec3(1.12, 1.04, 0.92), a * 0.45 + b * 0.55); }`);
    }
    if (!lit && !cap && !lawn) return;
    inject('vertexShader', '#include <common>', '#include <common>\nvarying vec3 vWPosR;');
    inject('vertexShader', '#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvWPosR = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvWPosR = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    let head = lit ? GLSL_LIGHT : '\nvarying vec3 vWPosR;', body = '';
    if (lit) inject('fragmentShader', '#include <lights_fragment_begin>', facade ? FACADE_LIGHTS : LIGHTS_BEGIN);
    if (lit) for (const k of ['uKey', 'uKeyOut', 'uDusk', 'uTint', 'uZones', 'uRoomMin', 'uRoomMax', 'uRoomPos', 'uRoomGlow', 'uRoomOff', 'uSpotMin', 'uSpotMax', 'uPtMin', 'uPtMax']) sh.uniforms[k] = LIGHT[k];
    if (baked) {
      sh.uniforms.uS = LIGHT.uS;
      head += GLSL_DECODE;
      if (x.duskMap) { sh.uniforms.lightMapDusk = { value: x.duskMap }; head += '\n#define HAS_DUSK\nuniform sampler2D lightMapDusk;'; }
      sh.uniforms.uGain = out ? (x.shell ? LIGHT.uGainShell : LIGHT.uGainOut) : LIGHT.uGainIn; head += '\nuniform vec2 uGain;';
      body += GLSL_BAKED.replace('KEY', out ? 'uKeyOut' : 'uKey').replace('TONE_DAY', out ? 'vec3(1.02, 1.0, 0.95)' : 'vec3(1.06, 0.995, 0.90)').replace('TONE_DUSK', out ? 'vec3(0.86, 0.93, 1.10)' : 'vec3(1.22, 0.97, 0.66)')
        .replace('FLOOR', out ? 'mix(vec3(0.19, 0.184, 0.174), vec3(0.085, 0.092, 0.115), uDusk)' : 'mix(vec3(0.075, 0.073, 0.070), vec3(0.034, 0.035, 0.044), uDusk)');
    } else if (facade) body += GLSL_FACADE.replace('MOON_CUT', MOON_CUT);
    else if (probe) body += GLSL_PROBE;
    if (cap) { sh.uniforms.uCapY = cap.y; sh.uniforms.uJoin = cap.join; sh.uniforms.uCapColor = LIGHT.uCapColor; head += '\nvarying vec4 vBox; uniform float uCapY; uniform vec3 uCapColor; uniform vec4 uJoin; uniform mat4 projectionMatrix;';
      inject('vertexShader', '#include <common>', '#include <common>\nattribute vec4 aBox; varying vec4 vBox;'); inject('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvBox = aBox;'); body += GLSL_CAP; }
    inject('fragmentShader', '#include <common>', '#include <common>' + head);
    inject('fragmentShader', '#include <opaque_fragment>', body + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'r5' + flags;
  m.needsUpdate = true;
  return m;
}

export function createMaterialsV4({ renderer, anisotropy = 8, manager }) {
  const loader = new THREE.TextureLoader(manager);
  const texCache = new Map();
  const photos = {}, tiled = {};       // file -> texture
  const sets = {};         // name -> { albedo, normal, rough, avg: Color(linear) }
  const lm = {}, lmd = {};           // atlas -> texture (lmd = dusk lightmap)
  let manifest = {}, meta = {};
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
    for (const [k, a] of Object.entries(manifest)) { const c = THREE.PropertyBinding.sanitizeNodeName(k); if (c !== k) manifest[c] = a; }      // GLTFLoader strips '.' from node names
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
    for (const file of new Set(Object.values(PHOTO).map((r) => r[0]))) jobs.push(loadTex(CUSTOM_DIR + file, { srgb: true, flipY: false, repeatWrap: false }).then((t) => { photos[file] = t; }));
    for (const file of new Set(Object.values(TILED).map((r) => r[0]))) jobs.push(loadTex(CUSTOM_DIR + file, { srgb: true }).then((t) => { tiled[file] = t; }));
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
    if (tint) { tintTo(m, src.color, s.avg); if (opts.dim) { m.color.r *= opts.dim[0]; m.color.g *= opts.dim[1]; m.color.b *= opts.dim[2]; } }
    else if (opts.mul) m.color.setRGB(...opts.mul, THREE.LinearSRGBColorSpace);
    m.userData.batch = [setName, rep, rot, ns, target, opts.env || 1, m.metalness, src.side].join('|');      // same textures, different tint -> one draw call (cutaway.js)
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
      tintTo(m, src.color, averageColor(t.image), 1.8); if (n === 'Leaf_Bamboo_Green') m.color.multiply(new THREE.Color().setRGB(0.54, 0.46, 0.50, THREE.LinearSRGBColorSpace));      // deep matt green (ref_32)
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
    const n = src.name.replace(/\.\d+$/, '');
    // Glass WITHOUT transmission (Round 1 perf): physical transmission forces a second full opaque render of the scene every frame
    // (it doubled draw calls + triangles). Thin architectural glass = low-opacity tint + env reflections reads the same at this scale.
    // Window + shower glass keep a tamed specular (no blown-out white sheet over the shower — critic P6).
    if (n === 'Glass_Railing') return phys({ name: n, color: 0xd2e6ea, transparent: true, opacity: 0.2, roughness: 0.06, specularIntensity: 0.5, metalness: 0, envMapIntensity: 1.0, side: THREE.DoubleSide, depthWrite: false });
    if (n === 'Glass_Clear') return phys({ name: n, color: 0xd9e9ee, transparent: true, opacity: 0.12, roughness: 0.05, specularIntensity: 0.55, metalness: 0, envMapIntensity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    if (n === 'Glass_Frosted') return phys({ name: n, color: 0xeef3f2, transparent: true, opacity: 0.72, roughness: 0.42, metalness: 0, sheen: 0.4, sheenColor: new THREE.Color(0xf4f7f6), sheenRoughness: 0.6, envMapIntensity: 0.8, side: THREE.DoubleSide, depthWrite: false });
    // firebox glass: thin smoked glass WITHOUT transmission, so the animated corten flames (additive, behind it) stay visible
    if (n === 'Fireplace_Glass') return new THREE.MeshStandardMaterial({ name: n, color: 0x15161a, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 0.9 });
    if (n === 'Console_Grey_Front') return phys({ name: n, color: 0xa9bab1, roughness: 0.16, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.0 });   // pale grey-green glass flap (ref_38)
    if (n === 'Plastic_Shell_White') return phys({ name: n, color: 0xeeedea, roughness: 0.34, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.3, side: THREE.DoubleSide });
    if (n === 'Fabric_Sheer_Curtain') return new THREE.MeshStandardMaterial({ name: n, color: 0xf6f1e6, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false });
    if (n === 'Fabric_Sheer_Warm') return new THREE.MeshStandardMaterial({ name: n, color: 0xf3c79c, roughness: 0.95, metalness: 0, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false });   // peach / orange sheers (ref_24)
    if (n === 'Wardrobe_Panel_White') return phys({ name: n, color: 0xdfe3dc, roughness: 0.3, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 0.8 });   // back-lacquered milk glass of the sliding doors (ref_34)
    if (PHOTO[n]) return new THREE.MeshStandardMaterial({ name: n, map: photos[PHOTO[n][0]], color: new THREE.Color().setRGB(...PHOTO[n][2], THREE.LinearSRGBColorSpace), roughness: PHOTO[n][1], metalness: 0 });
    if (TILED[n]) { const [file, [w, h], rough, tint, rot = 0] = TILED[n]; return new THREE.MeshStandardMaterial({ name: n, map: scaled(tiled[file], [1 / w, 1 / h], rot), color: new THREE.Color().setRGB(...tint, THREE.LinearSRGBColorSpace), roughness: rough, metalness: 0, side: src.side }); }
    // kitchen (r5_material_map.json): back-painted Lacobel glass, flat matte-cream uppers, brushed aluminium grips
    if (n === 'Kitchen_Lacobel_Green') return phys({ name: n, color: 0x70c161, roughness: 0.04, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25 });
    if (n === 'Kitchen_Upper_Ivory') return new THREE.MeshStandardMaterial({ name: n, color: 0xebe6dd, roughness: 0.32, metalness: 0 });
    if (n === 'Kitchen_Handle_Aluminium') return new THREE.MeshStandardMaterial({ name: n, color: 0xcdd0d4, roughness: 0.24, metalness: 0.88, envMapIntensity: 1.2 });
    if (n === 'Kitchen_Counter_White') return new THREE.MeshStandardMaterial({ name: n, color: 0xe4e2dd, roughness: 0.28, metalness: 0 });
    if (n === 'Firebrick_Ceramic') return new THREE.MeshStandardMaterial({ name: n, color: 0x1d1a18, roughness: 0.95, metalness: 0, side: src.side });          // sooty lining of the living-room insert (ref_38)
    if (n === 'Table_Tier_Walnut') return new THREE.MeshStandardMaterial({ name: n, color: 0x63666a, roughness: 0.5, metalness: 0 });                            // lower tier of the coffee table is grey (ref_31)
    if (n === 'TV_Screen_OLED') return new THREE.MeshStandardMaterial({ name: n, color: 0x0b0c10, roughness: 0.12, metalness: 0.08, envMapIntensity: 0.35 });
    if (n === 'Glass_Satin_Grey') return phys({ name: n, color: 0x9ba39f, roughness: 0.32, metalness: 0, clearcoat: 0.5, clearcoatRoughness: 0.2, envMapIntensity: 0.8 });     // satin sliding doors of the kutloch
    // satin red back wall: seen at a grazing angle any environment mirror turns into a milky veil, so it only keeps the highlights of the real lamps
    if (n === 'Coat_Niche_Red_Glass') return new THREE.MeshStandardMaterial({ name: n, color: 0xb81f1c, roughness: 0.42, metalness: 0, envMapIntensity: 0 });
    if (n === 'Cane_Green') return new THREE.MeshStandardMaterial({ name: n, color: 0x76854a, roughness: 0.6, metalness: 0 });
    if (/^Chrome_Polished$/.test(n)) return Object.assign(src.clone(), { metalness: 0.95, roughness: 0.1 });
    if (/^(Chrome_Brushed|Stainless_Brushed|Steel_Brushed|Alu_Brushed|Uplight_Brushed_Steel|Oven_Stainless|Oven_Steel|Fireplace_Insert_Steel|Solar_Alu_Frame|Tank_Silver|Zinc_Galvanised)$/.test(n)) {
      const m = src.clone(); m.metalness = 0.92; m.roughness = THREE.MathUtils.clamp(src.roughness, 0.14, 0.28); m.envMapIntensity = 1.3; return m;
    }
    if (n === 'Mirror_Planar') { const m = src.clone(); m.color.setHex(0xaab2b8); m.metalness = 1; m.roughness = 0.12; m.envMapIntensity = 0.55; return m; }     // far / off-axis stand-in; mirrors.js swaps in the real reflection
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
    composePatch(out, out !== src && FACADE.test((out.userData.batch || '').split('|')[0]) ? { facade: true } : undefined);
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
    const shell = !OUTDOOR.has(atlas) && /^(Plaster_Ext_Cream|r4_facade|r4_sandstone|Garage_Door)/.test(mat.name);        // outer faces of the garage storey live in the indoor atlas
    composePatch(v, { ...getPatch(mat), facade: false, outdoor: OUTDOOR.has(atlas) || shell, shell, ...(lmd[atlas] ? { duskMap: lmd[atlas] } : {}) });
    api.variants.set(key, v);
    return v;
  };
  // indoor meshes without a lightmap (chrome, plants): the same light model with a constant two-tone room irradiance
  api.probeTree = (root) => root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.isMeshStandardMaterial && !m.lightMap && !m.transparent && !getPatch(m).probe) composePatch(m, { probe: true });
  });
  // dusk: 0 = Cycles day bake, 1 = Cycles blue-hour bake; key: exposure of the baked light; tint: grade of the baked light
  api.setLight = ({ dusk, key, keyOut, tint }) => {
    if (keyOut !== undefined) LIGHT.uKeyOut.value = keyOut;
    if (dusk !== undefined) DUSK.value = THREE.MathUtils.clamp(dusk, 0, 1);
    if (key !== undefined) LIGHT.uKey.value = key;
    if (tint) LIGHT.uTint.value.copy(tint);
  };
  /** zones = [{ box, pos, r, sy, rgb: [r, g, b] (bounce, 0 = off), off: 0..1 (baked dusk light to remove) }]; only the active ones reach the shader */
  api.setZones = (zones) => {
    let n = 0;
    for (const z of zones) {
      if (n >= ROOM_N) break;
      if (z.rgb[0] + z.rgb[1] + z.rgb[2] < 0.002 && z.off < 0.01) continue;
      LIGHT.uRoomMin.value[n].set(z.box[0], z.box[1], z.box[2]); LIGHT.uRoomMax.value[n].set(z.box[3], z.box[4], z.box[5]);
      LIGHT.uRoomPos.value[n].set(z.pos[0], z.pos[1], z.pos[2], 1 / (z.r * z.r)); LIGHT.uRoomGlow.value[n].set(z.rgb[0], z.rgb[1], z.rgb[2], z.sy || 1); LIGHT.uRoomOff.value[n] = z.off; n++;
    }
    LIGHT.uZones.value = n; return n;
  };
  // The auto-exposure of a bake can be off (e.g. a reference atlas full of hidden faces), so the app measures what the VISIBLE surfaces received and scales the
  // maps to the irradiance the scene is lit for. A correctly exposed bake (and the neutral placeholders) measures ~1.0 and is left alone. Meshes that were
  // baked black (buried / flipped at bake time) lose their lightmap and are lit live instead. The JPGs themselves are never modified.
  api.calibrate = (meshes) => {
    const S = 1024, px = {}, lin = Float32Array.from({ length: 256 }, (_, i) => srgbToLin(i / 255)), s0 = LIGHT.uS.value;
    const data = (t, key) => { if (!px[key]) { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, S, S); px[key] = g.getImageData(0, 0, S, S).data; } return px[key]; };
    const REF = [['in', /^(Floor_1NP_Tile|Floor_2NP_Slab_\w+|Concrete_Column_\d|Roof_VaultCeiling_Liner|Ceiling_2NP_Flat|Garage_Floor_Laundry|Garage_Floor_Garage)$/], ['shell', /^Garage_Wall_(East_(Cladding|Out|GarOut)|North_Front)/], ['out', /^(Patio_West_Tiles|Driveway_Pavers|Wall_2NP_East_Ext|Sklep_Wall_Front_Up)/]];
    const bag = { in: [[], []], shell: [[], []], out: [[], []] }, dark = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); let rs = 9; const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
    for (const m of meshes) {
      if (FLAT.test(m.name)) { manifest[m.name] = ''; continue; }
      const u = m.geometry.attributes.uv1, at = u && api.atlasOf(m); if (!at || !lm[at]) continue; const p = m.geometry.attributes.position, ix = m.geometry.index, ref = REF.find((r) => r[1].test(m.name)), n = ix ? ix.count : p.count, step = Math.max(3, Math.floor(n / 3 / 400) * 3), D = data(lm[at], 'd' + at), K = lmd[at] ? data(lmd[at], 'k' + at) : null, day = []; let area = 0;
      const E = (P, x, y) => { const o = (Math.min(S - 1, Math.max(0, Math.floor(y * S))) * S + Math.min(S - 1, Math.max(0, Math.floor(x * S)))) * 4, L = 0.2126 * lin[P[o]] + 0.7152 * lin[P[o + 1]] + 0.0722 * lin[P[o + 2]]; return -Math.log(1 - Math.min(L, 0.992)) / s0; };
      for (let t = 0; t < n; t += step) {
        const [a, b, c] = [0, 1, 2].map((q) => (ix ? ix.getX(t + q) : t + q)); A.fromBufferAttribute(p, a); B.fromBufferAttribute(p, b).sub(A); C.fromBufferAttribute(p, c).sub(A); const ar = B.cross(C).length() / 2; area += ar * (step / 3);
        const cnt = ref ? Math.min(60, Math.ceil(ar * 12)) : 1; for (let q = 0; q < cnt; q++) { let r = rnd(), w = rnd(); if (r + w > 1) { r = 1 - r; w = 1 - w; } const x = u.getX(a) * (1 - r - w) + u.getX(b) * r + u.getX(c) * w, y = u.getY(a) * (1 - r - w) + u.getY(b) * r + u.getY(c) * w, e = E(D, x, y); day.push(e); if (ref) { bag[ref[0]][0].push(e); if (K) bag[ref[0]][1].push(E(K, x, y)); } }
      }
      day.sort((x, y) => x - y); if (area > 0.3 && day[Math.floor(day.length * 0.8)] < 0.012) { dark.push(m.name); manifest[m.name] = ''; if (m.parent && manifest[m.parent.name]) manifest[m.parent.name] = ''; }
    }
    for (const m of meshes) if (getPatch(m.material).facade && !INNER.has(api.atlasOf(m))) { manifest[m.name] = ''; if (m.parent && !m.parent.isMesh && manifest[m.parent.name]) manifest[m.parent.name] = ''; }
    const q = (a, f) => { const b = a.filter((v) => v > 0.02).sort((x, y) => x - y); return b.length > 20 ? b[Math.floor(f * b.length)] : 0; }, k = (v, t) => (v > 0 && (v > t * 1.7 || v < t / 1.6) ? THREE.MathUtils.clamp(t / v, 0.02, 4) : 1);
    const T = { in: [[0.7, 0.72], [0.7, 0.34]], shell: [[0.7, 0.62], [0.7, 0.14]], out: [[0.5, 0.50], [0.5, 0.15]] }, U = { in: LIGHT.uGainIn, shell: LIGHT.uGainShell, out: LIGHT.uGainOut }, report = { dark };
    for (const g of Object.keys(T)) { const m = [0, 1].map((i) => q(bag[g][i], T[g][i][0])); U[g].value.set(k(m[0], T[g][0][1]), k(m[1], T[g][1][1])); report[g] = { measured: m.map((v) => +v.toFixed(3)), gain: U[g].value.toArray().map((v) => +v.toFixed(3)) }; }
    return (api.calibration = report);
  };
  api.hasDusk = () => Object.keys(lmd).length > 0;
  return api;
}
