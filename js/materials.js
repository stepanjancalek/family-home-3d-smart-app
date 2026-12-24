// materials.js — PBR materials + the light model of Round 6.
// Light = Cycles light maps mixed per circuit on the GPU (light_engine.js) + live sun / moon with shadows + the highlights of the nearest lamps.
//   baked  (light map)       : albedo * E + live sun; pooled lamps add only their highlight, because their light, shadows and bounce are already in E
//   probe  (indoor, no map)  : albedo * E from the light-probe volume, so handles, leaves and the robot follow every circuit too
//   garden (outdoor, no map) : sky + sun / moon + pooled lamps, with light shining through leaves
// Texture sets: CC0 Poly Haven scans (textures/r6 + material_map.json, written by the Blender build) and photographs of the real house (textures/custom, textures/pbr).
// Applied to the GLB BEFORE cutaway.js merges meshes, so the merge can group by (material, light atlas).
import * as THREE from 'three';
import { plaidTexture, bwPatternTexture, foliageCardTexture, leafTexture, clumpTextures } from './proc_textures.js';

const PBR_DIR = 'textures/pbr/', CUSTOM_DIR = 'textures/custom/', R6_DIR = 'textures/r6/';
const SETS = {
  oak_parquet: PBR_DIR, lime_plaster: PBR_DIR, woven_rug: PBR_DIR, timber_frame: PBR_DIR,
  beton_sterka: CUSTOM_DIR, bath_slate_tile: CUSTOM_DIR, porcelain_cream: CUSTOM_DIR, stierka_smooth: CUSTOM_DIR, paver_grey: CUSTOM_DIR, roof_seam_burgundy: CUSTOM_DIR,
  // cut from close-ups of the real house (tools/make_round4_sets.py); repeats below = 1 / metres covered
  r4_floor_tile: CUSTOM_DIR, r4_sandstone: CUSTOM_DIR, r4_wpc: CUSTOM_DIR, r4_block_paving: CUSTOM_DIR, r4_kulna_roof: CUSTOM_DIR, r4_walnut: CUSTOM_DIR,
  driveway_pavers: CUSTOM_DIR, fabric_weave: CUSTOM_DIR, leather_grain: CUSTOM_DIR, terry_towel: CUSTOM_DIR, shag_rug: CUSTOM_DIR,
};
// material name -> [texture set, repeat (1 UV = 1 m; number or [u, v]), tint-to-base-colour?, opts]. Materials listed in textures/r6/material_map.json do not need a row here.
// opts: rough = effective target roughness (roughnessMap blended 30 %), ns = normal scale, rot = texture rotation, env = envMapIntensity
const FAB = (rep = 10, ns = 0.55) => ['fabric_weave', rep, true, { ns }];
const FLOOR_60x30 = ['r4_floor_tile', 1 / 1.2, false, { ns: 0.55, rough: 0.48, mul: [0.92, 0.93, 0.94] }];
const RULES = {
  // real walnut veneer, horizontal grain (photo_11): doors, transoms, hall panels, kitchen fronts, vanities
  Walnut_Dark_Door: ['r4_walnut', [1.5385, 1.4286], false, { ns: 0.35, rough: 0.44, mul: [0.47, 0.64, 1.45] }], Kitchen_Walnut_Warm: ['r4_walnut', [2.7, 2.5], false, { ns: 0.22, rough: 0.42, mul: [0.42, 0.56, 1.15] }],
  // EXACT 60 x 30 cm porcelain, stacked bond, long side along X in every room (ref_38 / ref_29 / IMG_5186 / photo_10): the texture is 2 x 4 real tile faces = 1.20 x 1.20 m
  Tile_1NP_Beige: FLOOR_60x30, Stone_Beige_Plinth: ['stierka_smooth', 0.5, true, { ns: 0.3, rough: 0.6 }],
  // the split sandstone of the real house (IMG_5321): plinth, garage block, entrance pier, terrace curb, outdoor fireplace, cellar
  Sandstone_Ashlar_Real: ['r4_sandstone', [0.2381, 0.5], false, { ns: 1.3, rough: 0.88, mul: [0.60, 0.545, 0.44] }],
  // large-format 60 x 30 wall tiles with soft cloudy veining + slate in the same format (ref_35 / ref_36)
  Bath_Beige_Tile: ['porcelain_cream', [0.8333, 1.6667], false, { ns: 0.6, rough: 0.45, mul: [0.86, 0.79, 0.68] }], Bath_Dark_Slate: ['bath_slate_tile', [0.8333, 1.6667], false, { ns: 0.6, rough: 0.6, mul: [0.92, 1.0, 1.08] }],
  Concrete_Exposed: ['stierka_smooth', 0.5, false, { ns: 0.4, rough: 0.82, mul: [0.92, 0.92, 0.90], soft: 0.45 }],          // hand-trowelled matt screed of the two pillars (ref_32)
  Chimney_Dark_Stone: ['r4_sandstone', [0.36, 0.72], false, { ns: 1.4, rough: 0.95, mul: [0.075, 0.062, 0.050] }],          // the same split stone, dark with soot and moss (ref_08, ref_12)
  Paver_Driveway: ['driveway_pavers', 0.8333, false, { ns: 0.9, rough: 0.92, mul: [1.10, 1.05, 1.0] }],
  // red ribbed metal roof (IMG_5386): texture seams run along V -> rotate 90 deg so they run DOWN the slope (world UV u = along slope)
  Roof_Clay_RedBrown: ['roof_seam_burgundy', 1.0, false, { rot: Math.PI / 2, rough: 0.46, env: 0.5, mul: [0.37, 0.225, 0.19] }],
  Wood_Balcony_Deck: ['r4_wpc', [1.1905, 0.5556], false, { rot: Math.PI / 2, ns: 0.9, rough: 0.72, mul: [0.66, 0.70, 0.80] }],
  Kulna_Roof_Sheet: ['r4_kulna_roof', [0.15625, 0.25], false, { rot: Math.PI / 2, ns: 0.4, rough: 0.6, mul: [0.80, 0.62, 0.62] }],
  Block_Paving_Grey: ['r4_block_paving', [0.3125, 0.3846], false, { ns: 0.9, rough: 0.92, mul: [0.92, 0.96, 1.02] }],
  Concrete_Palisade: ['beton_sterka', 1.1, true, { ns: 0.9, rough: 0.92, dim: [0.74, 0.69, 0.63] }], Asphalt_Road: ['beton_sterka', 1.4, true, { ns: 1.0, rough: 0.85 }], Sklep_Roof_Sheet: ['beton_sterka', 0.8, true, { ns: 0.4, rough: 0.7 }],
  // basement: ~30 x 30 cm tiles (half-size crop of the 60 x 30 pair), marbled vinyl, carpet
  Tile_Garage_30x30: ['paver_grey', 1.6667, true, { ns: 0.5, rough: 0.55 }], Tile_Cellar_Grey: ['paver_grey', 1.6667, true, { ns: 0.5, rough: 0.5 }],
  Vinyl_Marble_Grey: ['bath_slate_tile', 0.45, true, { ns: 0.15, rough: 0.45 }], Rug_Shag_Cream: ['shag_rug', 2.2, false, { ns: 1.6, rough: 0.98, mul: [0.80, 0.79, 0.76] }], Carpet_Terracotta: ['shag_rug', 3.0, true, { ns: 0.5 }], Door_Grey_Marbled: ['bath_slate_tile', 0.9, true, { ns: 0.3, rough: 0.4 }],
  Log_End: ['timber_frame', 3.0, true, { ns: 0.4 }], Firewood_Cut: ['timber_frame', 3.0, true, { ns: 0.4 }], Fence_Timber: ['timber_frame', 1.2, true], Cardboard: FAB(6, 0.2), Cork_Board: ['shag_rug', 6, true, { ns: 0.3 }],
  Fabric_Orange_Cover: FAB(8, 0.4), Cloth_Navy: FAB(9, 0.5), Cloth_Charcoal: FAB(9, 0.5), Cloth_Beige: FAB(9, 0.5), Cloth_Red: FAB(9, 0.5), Cloth_Yellow: FAB(9, 0.5), Plush_Pink: ['terry_towel', 5, true, { ns: 1.0 }], Tarp_Green: FAB(5, 0.4), Net_Green: FAB(6, 0.5),
  // sculpted soft furnishings (v5_soft.py)
  Sofa_Base_Dark: ['leather_grain', 5, true, { ns: 0.3 }], Fabric_Pillow_Red: FAB(), Mattress_White: FAB(12, 0.3), Jersey_Taupe: FAB(12, 0.3), Basket_Woven_Cream: ['woven_rug', 6, true], Office_Black_Mesh: FAB(14, 0.4), Knit_Throw_Taupe: FAB(5, 0.9),
  Fabric_Charcoal: FAB(), Vazka_Grey_Pillow: FAB(), Shade_Black_Fabric: FAB(16, 0.35), Placemat_Woven_Charcoal: ['woven_rug', 5, true, { dim: [0.42, 0.41, 0.40] }], Placemat_Woven_Taupe: ['woven_rug', 5, true, { dim: [0.62, 0.58, 0.54] }],
  Bark_Conifer: ['timber_frame', 2.0, true, { ns: 1.0 }], Rock_Boulder: ['beton_sterka', 1.2, true, { ns: 1.0 }], Kitchen_Cab_Wood: ['timber_frame', 0.9, true, { ns: 0.2, rough: 0.42 }],
};
// per-mesh overrides: [mesh-name regex, material name (null = any), rule]
const MESH_RULES = [
  [/^Entry_Step/, 'Paver_Driveway', ['porcelain_cream', 1.6667, false, { ns: 0.7, rough: 0.55, mul: [0.86, 0.82, 0.74] }]],               // light tiled front steps (ref_02)
  [/^Floor_2NP_Slab_Bath/, null, FLOOR_60x30],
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
  Kitchen_Lower_Wood: ['kitchen_lower_wood_real.jpg', [0.55, 0.28], 0.42, [0.45, 0.72, 1.55]],
  Dining_Table_Wood: ['dining_table_wood_real.jpg', [0.75, 0.38], 0.40, WOOD_T], Dining_Table_Wood_Cross: ['dining_table_wood_real.jpg', [0.75, 0.38], 0.40, WOOD_T, Math.PI / 2],
  Hall_Walnut_Veneer: ['walnut_veneer_real.jpg', [1.0, 1.0], 0.42, [0.47, 0.66, 1.45]],
  Corten_Tile_Uniform: ['corten_chimney_real.jpg', [1.2, 1.2], 0.62, [0.27, 0.25, 0.30]],
  Kulna_Boards: ['kulna_boards_real.jpg', [1.2, 1.6], 0.90, [0.95, 0.95, 0.95]],
  Step_Tile_Cream: ['floor_tile_60x30_real.jpg', [1.2, 1.2], 0.60, [0.90, 0.90, 0.90]],
};
// procedural canvas sets (generated in proc_textures.js)
const CARD = { Foliage_Spruce_Blue: 'spruce', Foliage_Spruce_Dark: 'spruce', Foliage_Spruce_Green: 'spruce', Foliage_Pine_Gold: 'pine', Foliage_Larch: 'larch', Foliage_Thuja_Card: 'thuja', Foliage_Grass_Ornamental: 'grass' };
const CLUMP = { Foliage_Boxwood: 2.6, Foliage_Juniper: 2.2, Foliage_Thuja: 1.6, Foliage_Spruce_Core: 2.0, Foliage_Heather: 3.0 };
const LEAF = { Leaf_Bamboo_Green: [78, 112, 58], Leaf_Snake_Green: [40, 78, 44], Leaf_Snake_Edge: [170, 176, 80] };
// tints corrected after the first pictures with the real light maps, against the photographs
const TINT = { Lawn_Green: [0.30, 0.52, 0.26], Plaster_Ext_Cream: [0.88, 0.81, 0.69], Oak_Parquet: [1.70, 1.42, 1.10],
  Wood_Window_Frame: [0.69, 0.55, 0.46], Wood_Balcony_Slat: [0.83, 0.69, 0.57], Timber_Gable_Orange: [3.1, 1.22, 0.29], Garage_Door_Ochre: [1.14, 1.09, 0.66], Wood_Door_Orange: [0.92, 0.80, 0.52], Soil_Mulch: [0.95, 1.05, 1.9] };
const SCAN = { Plaster_Ext_Cream: { repeat_per_m: 1.15, normal_scale: 1.7 } };
const BOOKS = [0x7b2f2b, 0x2f4a5c, 0xc4ad78, 0x3f5c40, 0xd9d3c6, 0x8b5b36, 0x222d47, 0xa9472f];
const PHOTO_FIRST = /^(Concrete_Exposed|Rug_Shag_Cream|Chimney_Dark_Stone)$/;       // the photographed set of the real house beats the generic scan
const LEAFY = /^CC0_(Broadleaf|Calathea|Cover|Fern|Fig_Leaves|Flower|Grass|Hedge|Herb|Hydrangea_Leaves|Leaves|Pachira_Leaves|Shrub|Thuja_Sprays|Weed|Fir_(Boughs|Weeping)|TwigShrub)|^(Leaf_Bamboo|Foliage_)/;
const OUTER = /^(Plaster_Ext_Cream|Sandstone_Ashlar_Real|Garage_Door)/;
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

// ---------------------------------------------------------------- shared uniforms
export const POOL = { spots: 8, points: 4 };    // real THREE lights (lighting.js); constant counts, so a switched lamp never recompiles a shader
const vecs = (n, v) => Array.from({ length: n }, () => new THREE.Vector3(v, v, v));
export const LIGHT = {
  uNight: { value: 0 }, uFill: { value: new THREE.Color(0, 0, 0) }, uSpecOcc: { value: 1 }, uOutTone: { value: 0.6 }, uOutCol: { value: new THREE.Color(1.05, 1, 0.92) }, uFacE: { value: new THREE.Color(0.6, 0.57, 0.52) },
  uEnd: { value: new THREE.Vector4(-1e3, 1e3, -1e3, 1e3) }, uEndTop: { value: new THREE.Vector4(-1e3, 1e3, -1e3, 1e3) }, uFocMin: { value: new THREE.Color(0, 0, 0) }, uFocSide: { value: new THREE.Color(0, 0, 0) }, uCeil: { value: new THREE.Vector3(1e3, 0, 1e3) }, uGlass: { value: 1 }, uEndY: { value: 1e3 },      // room focus: inner faces of the focused room; wall ends and slab edges beyond them are painted as section
  uSpotMin: { value: vecs(POOL.spots, -1e3) }, uSpotMax: { value: vecs(POOL.spots, 1e3) }, uPtMin: { value: vecs(POOL.points, -1e3) }, uPtMax: { value: vecs(POOL.points, 1e3) },   // room boxes of the pooled lights: no light leaks through walls
  uSpotFx: { value: new Float32Array(POOL.spots) }, uPtFx: { value: new Float32Array(POOL.points) },            // 1 = not part of the bake (fire, TV): the light also needs its diffuse share on baked surfaces
  uCapColor: { value: new THREE.Color(0xe8e5e0) },
  uProbe: { value: null }, uProbeMin: { value: new THREE.Vector3() }, uProbeSize: { value: new THREE.Vector3(1, 1, 1) }, uProbeDim: { value: new THREE.Vector3(1, 1, 1) }, uCellar: { value: new THREE.Color(0, 0, 0) },
  uVis: { value: null }, uLeafSun: { value: new THREE.Color(0, 0, 0) }, uSunDirW: { value: new THREE.Vector3(0, 1, 0) },
};
export const VIS_W = 64;                          // width of the visibility texture (cutaway.js): one texel per source mesh
const PX = new WeakMap();
export const getPatch = (m) => PX.get(m) || {};

// ---------------------------------------------------------------- one composable shader patch per material
// flags live in a side table (textures / shared uniforms must never live in userData, which Material.clone() deep-copies through JSON):
//   probe | pal (batched flat colours) | lum (texture gives brightness only) | leaf | garden | pool ('all': unbaked lamps light this wall) | lawn | key (fades with the room) | cap { y, join }
const LUM = 'vec3(0.2126, 0.7152, 0.0722)';
const GLSL_POOL = `
varying vec3 vWPosR;
uniform vec3 uSpotMin[SPOT_N], uSpotMax[SPOT_N], uPtMin[PT_N], uPtMax[PT_N]; uniform float uSpotFx[SPOT_N], uPtFx[PT_N];
float boxMask(vec3 a, vec3 b, vec3 p) { vec3 d = max(a - p, p - b); return 1.0 - smoothstep(0.0, 0.12, max(d.x, max(d.y, d.z))); }`.replaceAll('SPOT_N', String(POOL.spots)).replaceAll('PT_N', String(POOL.points));
// stock light loop, with every pooled lamp clipped to its room box, skipped where it cannot reach, and reduced to its highlight on surfaces that carry its light in the bake
const LIGHTS_BEGIN = (() => {
  let c = THREE.ShaderChunk.lights_fragment_begin;
  const patch = (call, min, max, fx) => {
    if (!c.includes(call)) throw new Error('materials: light loop marker not found');
    const k = c.indexOf(call), head = c.slice(0, k), tail = c.slice(k + call.length), re = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
    if (!tail.includes(re)) throw new Error('materials: RE_Direct marker not found');
    c = head + call + ` directLight.color *= boxMask( ${min}[ i ], ${max}[ i ], vWPosR ); directLight.visible = dot( directLight.color, vec3( 1.0 ) ) > 0.0004;` + tail.replace(re, `if ( directLight.visible ) { vec3 dd0 = reflectedLight.directDiffuse; ${re} reflectedLight.directDiffuse = mix( dd0, reflectedLight.directDiffuse, POOL_DIFFUSE( ${fx}[ i ] ) ); }`);
  };
  patch('getPointLightInfo( pointLight, geometryPosition, directLight );', 'uPtMin', 'uPtMax', 'uPtFx');
  patch('getSpotLightInfo( spotLight, geometryPosition, directLight );', 'uSpotMin', 'uSpotMax', 'uSpotFx');
  return c;
})();
// The moon is a wide, faint source: its shadow map would draw a ruler-sharp line of the eave across the render, so facades take most of the moonlight analytically
const FACADE_LIGHTS = (() => { const k = 'getDirectionalLightInfo( directionalLight, directLight );'; if (!LIGHTS_BEGIN.includes(k)) throw new Error('materials: sun marker not found'); return LIGHTS_BEGIN.replace(k, `${k} directLight.color *= 1.0 - 0.8 * uNight;`); })();
// Reflections of the room are only as bright as the room itself: the environment map is one neutral picture, so it is scaled by the light that really arrives here.
const GLSL_OUT = `
  vec3 occ = min(E * uSpecOcc, vec3(1.3));
  outgoingLight = material.diffuseColor * E + reflectedLight.directDiffuse + mix(0.55, 0.95, metalnessFactor) * (reflectedLight.directSpecular + reflectedLight.indirectSpecular * occ) + totalEmissiveRadiance;
  #ifdef USE_CLEARCOAT
    outgoingLight += material.clearcoat * (clearcoatSpecularDirect + clearcoatSpecularIndirect * occ);
  #endif`;
const GLSL_BAKED = `{
  vec3 wn = inverseTransformDirection(normal, viewMatrix), E = texture2D(lightMap, vLightMapUv).rgb;
  #ifdef FOCUS_MIN
    if (uEndY < 500.0) {
      if (vWall > 0.75 && wn.y > 0.9) E = max(E, uFocMin);                                                        // floor under furniture and walls that are taken away: never lit in the bake
      E = mix(E, max(E, uFocSide), smoothstep(-0.40, -0.05, vWPosR.y - uCeil.x - uCeil.y * vWPosR.x));                  // walls run on above the ceiling that is taken away
      if (wn.y > 0.8 && vWPosR.y > uCeil.z) E = uFocSide * 0.9;                                                         // tops of tall cupboards, right under the ceiling lamp
    }
  #endif
  E += uFill * (0.65 + 0.35 * wn.y);${GLSL_OUT}
}
`;
// House render and split stone. The walls of one facade are spread over three atlases, so no bake can make one even wall of them: open sky + ground bounce are analytic
// here (occlusion under the two roof planes included); sun, moon, their shadows and the garden lamps are live like everywhere else.
// two wall panels meet edge to edge; the sliver of a hidden end face that shows in the joint is lit like the facade itself, so no seam is visible
const GLSL_JOINT = `{
  float zf = vWPosR.x > 0.0 && vWPosR.y < 1.42 ? 7.64 : 6.03; vec4 dd = vec4(vWPosR.x + 5.68, 6.03 - vWPosR.x, vWPosR.z + 5.726, zf - vWPosR.z); float dm = min(min(dd.x, dd.y), min(dd.z, dd.w));
  if (abs(dm) < 0.03 && vWPosR.z > -8.0) { vec3 o = dm == dd.x ? vec3(-1.0, 0.0, 0.0) : dm == dd.y ? vec3(1.0, 0.0, 0.0) : dm == dd.z ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 0.0, 1.0); if (dot(inverseTransformDirection(normalize(vNormal), viewMatrix), o) < 0.7) normal = normalize((viewMatrix * vec4(o, 0.0)).xyz); }
}
`;
const GLSL_NOISE = `
float fh(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float fn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fh(i), fh(i + vec2(1.0, 0.0)), f.x), mix(fh(i + vec2(0.0, 1.0)), fh(i + vec2(1.0, 1.0)), f.x), f.y); }`;
const GLSL_FACADE = `{
  vec3 gn = abs(inverseTransformDirection(normalize(vNormal), viewMatrix)); vec2 fp = vec2(gn.x > gn.z ? vWPosR.z : vWPosR.x, vWPosR.y); float ground = vWPosR.x < 0.0 ? -0.25 : -1.1;
  material.diffuseColor *= (0.885 + 0.10 * fn(fp * 90.0) + 0.05 * fn(fp * 23.0) + 0.09 * fn(fp * 0.9 + 3.7)) * (1.0 - 0.10 * fn(vec2(fp.x * 6.0, fp.y * 0.45)) * smoothstep(1.2, -0.4, vWPosR.y - ground)) * (1.0 - 0.16 * smoothstep(0.45, 0.0, vWPosR.y - ground));      // grain of the render, slow weathering, splash zone above the ground
  vec3 wn = inverseTransformDirection(normal, viewMatrix), E = uFacE * mix(0.66, 1.12, wn.y * 0.5 + 0.5);
  float eave = min(4.36 + 0.243 * vWPosR.x, 5.95 - 0.28 * vWPosR.x) - vWPosR.y; if (vWPosR.z > -8.0) E *= mix(0.60, 1.0, smoothstep(0.0, 1.2, eave));
  float zN = vWPosR.x > 0.0 && vWPosR.y < 1.42 ? 7.64 : 6.03, deep = min(min(vWPosR.x + 5.70, 6.03 - vWPosR.x), min(vWPosR.z + 5.73, zN - vWPosR.z)); if (vWPosR.z > -8.0) E *= mix(1.0, 0.42, smoothstep(0.03, 0.30, deep));      // window reveals and the entrance recess
  outgoingLight = material.diffuseColor * E + reflectedLight.directDiffuse + 0.5 * reflectedLight.directSpecular + totalEmissiveRadiance;
}
`;
const GLSL_PROBE_FN = `
uniform highp sampler3D uProbe; uniform vec3 uProbeMin, uProbeSize, uProbeDim, uCellar;
vec3 probeSlice(vec3 q, float k) { return texture(uProbe, vec3(q.xy, (k * uProbeDim.z + clamp(q.z * uProbeDim.z, 0.5, uProbeDim.z - 0.5)) / (3.0 * uProbeDim.z))).rgb; }
vec3 probeE(vec3 p, vec3 n) {
  if (p.z < -12.0) return uCellar * (0.75 + 0.25 * n.y);
  vec3 q = (p - uProbeMin) / uProbeSize + 0.5 / uProbeDim; float u = n.y * n.y;
  return probeSlice(q, 1.0) * (1.0 - u) + probeSlice(q, n.y > 0.0 ? 0.0 : 2.0) * u;
}`;
const GLSL_PROBE = `{
  vec3 wn = inverseTransformDirection(normal, viewMatrix), E = probeE(vWPosR + wn * 0.08, wn) + uFill * (0.65 + 0.35 * wn.y);
  #ifdef IS_LEAF
    E = mix(E, probeE(vWPosR - wn * 0.12, -wn), 0.32);
  #endif${GLSL_OUT}
}
`;
// leaves outdoors: sunlight shines through them when they stand between the sun and the camera
const GLSL_LEAF = `{
  vec3 vd = normalize(vWPosR - cameraPosition); float back = pow(clamp(dot(vd, uSunDirW), 0.0, 1.0), 3.0);
  outgoingLight += material.diffuseColor * uLeafSun * (0.04 + 0.42 * back) * vec3(1.05, 1.0, 0.55);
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
// section faces of a focused room: every vertical wall or slab end beyond the room and the tops of pillars and chimney breast
const GLSL_ENDS = `if (uEndY < 500.0 && vWall > 0.4 && vWall < 0.6 && vWPosR.y > uEndY - 0.3 && inverseTransformDirection(normalize(vNormal), viewMatrix).y > 0.9) outgoingLight = uCapColor;
if (vWall > 0.75) {
  vec3 en = inverseTransformDirection(normalize(vNormal), viewMatrix); vec3 ep = vWPosR;
  if ((en.x > 0.7 && ep.x > uEnd.y) || (en.x < -0.7 && ep.x < uEnd.x)) outgoingLight = uCapColor * 0.93; else if ((en.z > 0.7 && ep.z > uEnd.w) || (en.z < -0.7 && ep.z < uEnd.z)) outgoingLight = uCapColor * 0.86;
  else if (en.y > 0.9 && (ep.y > uEndY || ep.x > uEndTop.y || ep.x < uEndTop.x || ep.z > uEndTop.w || ep.z < uEndTop.z)) outgoingLight = uCapColor * (ep.y > uEndY ? 1.0 : 0.88);      // tops of the pillars; footprint of the walls that are taken away
}
`;
const KEY_VERT = `vWall = fract(aKey) * 2.0; vKey = texelFetch(uVis, ivec2(int(aKey) % ${VIS_W}, int(aKey) / ${VIS_W}), 0).r;`;
const KEY_FRAG = 'if (vKey < 0.995 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) >= vKey) discard;';
export function composePatch(m, extra) {
  if (extra) PX.set(m, { ...getPatch(m), ...extra });
  const x = getPatch(m), rough30 = !!(m.userData && m.userData.rough30), baked = !!m.lightMap, facade = !baked && !!x.facade, probe = !baked && !facade && !!x.probe, garden = !baked && !probe && !facade && !!x.garden, cap = x.cap || null, lit = baked || probe || garden || facade, { pal, lum, soft, leaf, lawn, key, glass } = x, all = garden || facade || x.pool === 'all';
  const flags = [rough30 && 'r', baked && 'b', probe && 'p', garden && 'g', cap && 'c', pal && 'v', lum && 'u', soft && 'm' + Math.round(soft[0] * 1000) + '_' + Math.round(soft[3] * 100), leaf && 'f', lawn && 'l', key && 'k', all && 'a', facade && 's', glass && 'w'].filter(Boolean).join('');
  if (!flags) { m.onBeforeCompile = () => {}; m.customProgramCacheKey = () => ''; return m; }
  m.onBeforeCompile = (sh) => {
    const inject = (stage, marker, code) => { if (!sh[stage].includes(marker)) throw new Error(`materials: shader marker '${marker}' not found`); sh[stage] = sh[stage].replace(marker, code); };
    const use = (...n) => { for (const k of n) sh.uniforms[k] = LIGHT[k]; }; let head = '', body = '';
    if (rough30) inject('fragmentShader', '#include <roughnessmap_fragment>', THREE.ShaderChunk.roughnessmap_fragment.replace('roughnessFactor *= texelRoughness.g;', 'roughnessFactor *= mix(1.0, texelRoughness.g, 0.3);'));
    if (pal) {   // batched flat colours: roughness / metalness travel as a vertex attribute
      inject('vertexShader', '#include <common>', '#include <common>\nattribute vec2 aRM; varying vec2 vRM;'); inject('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvRM = aRM;');
      head += '\nvarying vec2 vRM;'; inject('fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;'); inject('fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;');
    }
    if (lum) inject('fragmentShader', '#include <map_fragment>', `#ifdef USE_MAP\n diffuseColor.rgb *= dot(texture2D(map, vMapUv).rgb, ${LUM});\n#endif`);
    if (soft) inject('fragmentShader', '#include <map_fragment>', `#ifdef USE_MAP\n diffuseColor.rgb *= mix(vec3(${soft.slice(0, 3).map((v) => v.toFixed(4)).join(', ')}), texture2D(map, vMapUv).rgb, ${soft[3].toFixed(2)});\n#endif`);      // fresh paint: the scan gives grain, not its old stains
    if (key) {   // every source mesh carries its own visibility 0..1 (room focus): hidden ones collapse, changing ones dissolve
      sh.uniforms.uVis = LIGHT.uVis; inject('vertexShader', '#include <common>', '#include <common>\nattribute float aKey; uniform highp sampler2D uVis; varying float vKey, vWall;');
      inject('vertexShader', '#include <project_vertex>', `#include <project_vertex>\n${KEY_VERT} if (vKey < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);`); head += '\nvarying float vKey, vWall;'; inject('fragmentShader', '#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n${KEY_FRAG}`);
    }
    if (lit || cap || lawn) {
      inject('vertexShader', '#include <common>', '#include <common>\nvarying vec3 vWPosR;');
      inject('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvWPosR = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvWPosR = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
      head += lit ? GLSL_POOL : '\nvarying vec3 vWPosR;';
    }
    if (lawn) {  // the lawn never pokes through beds, paths and paving: discarded exactly under their footprint; soft large-scale colour variation
      sh.uniforms.uMask = lawn.mask; sh.uniforms.uMaskR = lawn.rect; head += '\nuniform sampler2D uMask; uniform vec4 uMaskR;';
      inject('fragmentShader', '#include <map_fragment>', `#include <map_fragment>
        { vec2 mq = (vWPosR.xz - uMaskR.xy) / uMaskR.zw; if (all(greaterThan(mq, vec2(0.0))) && all(lessThan(mq, vec2(1.0))) && texture2D(uMask, mq).g > 0.75) discard;
          float a = sin(vWPosR.x * 0.9 + sin(vWPosR.z * 0.7) * 1.4) * sin(vWPosR.z * 1.1 + 1.3) * 0.5 + 0.5, b = sin(vWPosR.x * 0.23 + 2.0) * sin(vWPosR.z * 0.31) * 0.5 + 0.5;
          diffuseColor.rgb *= mix(vec3(0.78, 0.92, 0.72), vec3(1.16, 1.04, 0.88), a * 0.45 + b * 0.55); }`);
    }
    if (lit) {
      use('uSpotMin', 'uSpotMax', 'uPtMin', 'uPtMax', 'uSpotFx', 'uPtFx'); inject('fragmentShader', '#include <lights_fragment_begin>', facade ? FACADE_LIGHTS : LIGHTS_BEGIN); if (facade) { inject('fragmentShader', '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + GLSL_JOINT); head += GLSL_NOISE; } head += `\n#define POOL_DIFFUSE(fx) ${all ? '1.0' : 'fx'}${leaf ? '\n#define IS_LEAF' : ''}`;
      if (baked || probe) { use('uFill', 'uSpecOcc'); head += '\nuniform vec3 uFill; uniform float uSpecOcc;'; }
      if (facade) { use('uFacE', 'uNight'); head += '\nuniform vec3 uFacE; uniform float uNight;'; body += GLSL_FACADE; } else if (baked) body += GLSL_BAKED; else if (probe) { use('uProbe', 'uProbeMin', 'uProbeSize', 'uProbeDim', 'uCellar'); head += GLSL_PROBE_FN; body += GLSL_PROBE; }
      else if (leaf) { inject('vertexShader', '#include <common>', '#include <common>\nvarying float vPlant;'); inject('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvPlant = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453);\n#else\nvPlant = 0.5;\n#endif'); head += '\nvarying float vPlant;'; inject('fragmentShader', '#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= mix(vec3(0.80, 0.88, 0.80), vec3(1.16, 1.06, 0.90), vPlant);');
        use('uLeafSun', 'uSunDirW'); head += '\nuniform vec3 uLeafSun, uSunDirW;'; body += GLSL_LEAF; }
    }
    if (key && facade) body += 'if (uEndY < 500.0) outgoingLight = uCapColor * (abs(inverseTransformDirection(normalize(vNormal), viewMatrix).y) > 0.9 ? 1.0 : 0.90);\n';      // inside a room focus the outer leaf of a wall is only ever seen as section
    if (key && lit) { use('uEnd', 'uEndTop', 'uEndY', 'uCapColor', 'uFocMin', 'uFocSide', 'uCeil'); head += `\n#define FOCUS_MIN\nuniform vec3 uFocMin, uFocSide, uCeil; uniform vec4 uEnd, uEndTop; uniform float uEndY; uniform vec3 uCapColor;`; body += GLSL_ENDS; }
    if (glass) {   // window glass: clear from the front, a mirror of sky and garden at a flat angle (Fresnel), without the cost of transmission
      use('uGlass'); head += '\nuniform float uGlass;'; body += `{ vec3 gv = normalize(vViewPosition); float fr = 0.075 + 0.925 * pow(clamp(1.0 - abs(dot(normal, gv)), 0.0, 1.0), 5.0), al = clamp(0.045 + fr, 0.0, 0.94); vec3 rl = vec3(0.0);
        #ifdef USE_ENVMAP
          rl = getIBLRadiance(gv, normal, 0.03) * uGlass;
        #endif
        outgoingLight = (rl * fr + totalEmissiveRadiance * 0.1) / al; diffuseColor.a = al; }\n`;
    }
    if (cap) { sh.uniforms.uCapY = cap.y; sh.uniforms.uJoin = cap.join; use('uCapColor'); head += `\nvarying vec4 vBox; uniform float uCapY; ${key && lit ? '' : 'uniform vec3 uCapColor;'} uniform vec4 uJoin; uniform mat4 projectionMatrix;`;
      inject('vertexShader', '#include <common>', '#include <common>\nattribute vec4 aBox; varying vec4 vBox;'); inject('vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvBox = aBox;'); body += GLSL_CAP; }
    if (head) inject('fragmentShader', '#include <common>', '#include <common>' + head);
    if (body) inject('fragmentShader', '#include <opaque_fragment>', body + '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'r6' + flags;
  m.needsUpdate = true;
  return m;
}

export function createMaterials({ anisotropy = 8, manager }) {
  const loader = new THREE.TextureLoader(manager);
  const texCache = new Map();
  const photos = {}, tiled = {};       // file -> texture
  const sets = {};         // name -> { albedo, normal, rough, avg: Color(linear) }
  let map = { sets: {}, materials: {} }, engine = null;     // map = textures/r6/material_map.json
  const api = { sets, get manifest() { return engine.manifest; }, variants: new Map(), ember: null, glass: [], light: LIGHT, composePatch, setEngine(e) { engine = e; LIGHT.uProbe.value = e.probeTex; LIGHT.uProbeMin.value.copy(e.probeBox.min); LIGHT.uProbeSize.value.copy(e.probeBox.size); LIGHT.uProbeDim.value.copy(e.probeBox.dim); } };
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
    map = await (await fetch(R6_DIR + 'material_map.json')).json(); const jobs = [];
    for (const [name, d] of Object.entries(SETS)) jobs.push((async () => {
      const [albedo, normal, rough] = await Promise.all([loadTex(`${d}${name}_albedo.jpg`, { srgb: true }), loadTex(`${d}${name}_normal.jpg`, { srgb: false }), loadTex(`${d}${name}_rough.jpg`, { srgb: false })]); sets[name] = { albedo, normal, rough, avg: averageColor(albedo.image) };
    })());
    const scans = {}; for (const r of Object.values(map.materials)) if (r.set !== 'house photo') scans[r.set] = { ...scans[r.set], [r.tint_mode === 'flat' ? 'flat' : 'albedo']: true };
    for (const [name, use] of Object.entries(scans)) jobs.push((async () => { const [albedo, normal, rough] = await Promise.all([use.albedo ? loadTex(`${R6_DIR}${name}/albedo.webp`, { srgb: true }) : null, loadTex(`${R6_DIR}${name}/normal.webp`, { srgb: false }), loadTex(`${R6_DIR}${name}/arm.webp`, { srgb: false })]); sets[name] = { albedo, normal, rough }; })());
    jobs.push(Promise.all([loadTex(R6_DIR + 'house/basement_blue_floral.webp', { srgb: true, flipY: false }), loadTex(R6_DIR + 'house/basement_blue_floral_normal.webp', { srgb: false, flipY: false }), loadTex(R6_DIR + 'house/basement_world_map.webp', { srgb: true, flipY: false, repeatWrap: false })]).then(([a, n, w]) => { photos.floral = a; photos.floralN = n; photos.world = w; }));
    for (const file of new Set(Object.values(PHOTO).map((r) => r[0]))) jobs.push(loadTex(CUSTOM_DIR + file, { srgb: true, flipY: false, repeatWrap: false }).then((t) => { photos[file] = t; }));
    for (const file of new Set(Object.values(TILED).map((r) => r[0]))) jobs.push(loadTex(CUSTOM_DIR + file, { srgb: true }).then((t) => { tiled[file] = t; }));
    await Promise.all(jobs);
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

  // CC0 scan from the material map: texture * tint (or brightness of the texture * tint), roughness map scaled to the measured mean
  function scanFrom(src, q) {
    const r = { ...q, ...SCAN[src.name] };
    const s = sets[r.set], rot = r.rotate90 ? Math.PI / 2 : 0, rep = r.repeat_per_m, flat = r.tint_mode === 'flat', ns = r.normal_scale;
    const leather = r.set === 'fabric_leather_02', o = { name: src.name, map: flat ? null : scaled(s.albedo, rep, rot), normalMap: scaled(s.normal, rep, rot), roughnessMap: scaled(s.rough, rep, rot), roughness: r.roughness / map.sets[r.set].rough, metalness: 0, side: src.side, envMapIntensity: 1 };
    const m = leather ? new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 0.18, clearcoatRoughness: 0.42 }) : new THREE.MeshStandardMaterial(o); m.normalScale.set(ns, ns); m.color.setRGB(...(TINT[src.name] || r.tint_linear), THREE.LinearSRGBColorSpace);
    if (r.tint_mode === 'luminance') composePatch(m, { lum: true }); if (r.set === 'white_stucco') composePatch(m, { soft: [...map.sets[r.set].mean, 0.22] }); if (!leather) { m.userData.batch = [r.set, rep, rot, ns, r.roughness, r.tint_mode, src.side].join('|'); m.userData.outer = OUTER.test(src.name); if (m.userData.outer) m.userData.batch += '|out'; } return m;
  }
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
    if (opts.soft) composePatch(m, { soft: [s.avg.r, s.avg.g, s.avg.b, opts.soft] });
    m.userData.batch = [setName, rep, rot, ns, target, opts.env || 1, m.metalness, src.side].join('|'); m.userData.outer = OUTER.test(src.name); if (m.userData.outer) m.userData.batch += '|out';      // same textures, different tint -> one draw call (cutaway.js)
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
    if (n === 'Tile_Blue_Floral') { const m = new THREE.MeshStandardMaterial({ name: n, map: scaled(photos.floral, [1 / 0.45, 1 / 0.6]), normalMap: scaled(photos.floralN, [1 / 0.45, 1 / 0.6]), roughness: 0.22, metalness: 0 }); m.normalScale.set(0.6, -0.6); return m; }
    if (/^Book_Cover_\d/.test(n)) { const m = src.clone(); m.color.setHex(BOOKS[Number(n.slice(-1)) % 8]); return m; }
    if (n === 'Sheet_Corrugated') { const m = src.clone(); m.color.setHex(0x5b5450); m.roughness = 0.8; return m; }
    if (n === 'Roof_Trim_Burgundy') { const m = src.clone(); m.color.setRGB(0.165, 0.040, 0.034, THREE.LinearSRGBColorSpace); m.roughness = 0.5; return m; }
    if (n === 'World_Map_Photo') return new THREE.MeshStandardMaterial({ name: n, map: photos.world, roughness: 0.35, metalness: 0 });
    if (n === 'Glass_Globe') return phys({ name: n, color: 0xf4f1ea, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, envMapIntensity: 0.8, depthWrite: false });
    if (n === 'Wall_Section_Cap') { const m = new THREE.MeshBasicMaterial({ name: n, fog: false }); m.color = LIGHT.uCapColor.value; return m; }
    // Glass WITHOUT transmission (Round 1 perf): physical transmission forces a second full opaque render of the scene every frame
    // (it doubled draw calls + triangles). Thin architectural glass = low-opacity tint + env reflections reads the same at this scale.
    // Window + shower glass keep a tamed specular (no blown-out white sheet over the shower — critic P6).
    if (n === 'Glass_Railing') return phys({ name: n, color: 0xd2e6ea, transparent: true, opacity: 0.2, roughness: 0.06, specularIntensity: 0.5, metalness: 0, envMapIntensity: 1.0, side: THREE.DoubleSide, depthWrite: false });
    if (n === 'Glass_Clear') return composePatch(new THREE.MeshStandardMaterial({ name: n, color: 0x000000, transparent: true, opacity: 0.10, roughness: 0.05, metalness: 0, side: THREE.DoubleSide, depthWrite: false }), { glass: true });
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
    const name = src.name.replace(/\.\d+$/, '').replace(/\d{3}$/, (d) => (RULES[src.name] || map.materials[src.name] ? d : '')); let rule = RULES[name] || RULES[src.name], ruleKey = name; const scan = map.materials[name];
    let over = false; for (const [re, matName, r] of MESH_RULES) if (re.test(meshName) && (matName === null || src.name === matName)) { rule = r; ruleKey = re.source; over = true; }
    const key = src.uuid + '|' + (rule ? ruleKey + rule[0] + rule[1] : ''); if (cache.has(key)) return cache.get(key);
    let out = special(src) || procFrom(src);
    if (!out && !over && !PHOTO_FIRST.test(name) && scan && scan.set !== 'house photo') out = scanFrom(src, scan);
    if (!out && rule) out = pbrFrom(src, rule);
    if (!out) out = src;
    if (out !== src) { out.userData = { ...src.userData, ...out.userData, src: src.name }; if (src.alphaMode) out.alphaMode = src.alphaMode; }
    if (out.name === 'Fireplace_Ember_Glow') { out.userData.baseEmissive = out.emissiveIntensity; api.ember = out; }
    if (/glass/i.test(out.name) && out.isMeshPhysicalMaterial) api.glass.push(out);
    if (LEAFY.test(out.name) && out.isMeshStandardMaterial) { out.side = THREE.DoubleSide; if (out.alphaTest) out.alphaToCoverage = true; composePatch(out, { leaf: true }); }
    composePatch(out); cache.set(key, out); return out;
  };

  api.upgradeScene = (root) => {
    root.traverse((o) => {
      if (!o.isMesh) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => api.upgrade(m, o.name)) : api.upgrade(o.material, o.name);
    });
  };

  // ---------------------------------------------------------------- baked-light variants: one material per (material, atlas)
  api.atlasOf = (m) => { const f = engine.manifest; if (typeof m === 'string') return f[m] || ''; if (!m.geometry || !m.geometry.attributes.uv1) return ''; return f[m.name] || (m.parent && !m.parent.isMesh && f[m.parent.name]) || ''; };
  api.variant = (mat, atlas) => {
    if (mat.isMeshStandardMaterial && atlas !== 'est' && (/^(Plaster_Ext_Cream|outer_white_stucco)$/.test(mat.name) || (atlas !== 'ext' && /^(Sandstone_Ashlar_Real|outer_r4_sandstone)$/.test(mat.name)))) {
      const k = mat.uuid + '|facade'; if (!api.variants.has(k)) { const v = mat.clone(); v.name = mat.name; v.userData = { ...mat.userData }; composePatch(v, { ...getPatch(mat), facade: true }); api.variants.set(k, v); } return api.variants.get(k);
    }
    const tex = atlas && engine.texture(atlas); if (!tex || !mat.isMeshStandardMaterial) return mat;
    const key = mat.uuid + '|' + atlas; if (api.variants.has(key)) return api.variants.get(key);
    const v = mat.clone(); v.name = mat.name; v.userData = { ...mat.userData, atlas }; v.lightMap = tex; v.lightMapIntensity = Math.PI; v.aoMap = null;      // three divides albedo by PI; the bake stores radiance = albedo * E
    // outer faces of the house share an atlas with the rooms: the garden lamps are not in that bake, so they light these walls live
    const open = /^(ext|est)$/.test(atlas), skin = !!mat.userData.outer || OUTER.test(mat.name); composePatch(v, { ...getPatch(mat), probe: false, garden: false, pool: !open && skin ? 'all' : null }); api.variants.set(key, v); return v;
  };
  // indoor meshes without a light map (chrome, leaves, handles): light-probe volume
  api.probeTree = (root) => root.traverse((o) => { if (!o.isMesh) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.isMeshStandardMaterial && !m.lightMap && !m.transparent && !getPatch(m).probe) composePatch(m, { probe: true, garden: false }); });
  api.gardenTree = (root) => root.traverse((o) => { if (o.isMesh && o.material.isMeshStandardMaterial && !o.material.lightMap && !o.material.transparent && !getPatch(o.material).probe && !getPatch(o.material).garden && o.name !== 'GrassChunk') composePatch(o.material, { garden: true }); });
  return api;
}
