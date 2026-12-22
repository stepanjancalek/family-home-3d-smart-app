// materials_v4.js — Stage 3: real PBR texture sets, Cycles-baked lightmaps + AO (uv1), physical glass / chrome.
// Applied to family_home.glb BEFORE cutaway.js merges meshes, so the merge can group by (material, lightmap atlas).
import * as THREE from 'three';

const PBR_DIR = 'textures/pbr/', CUSTOM_DIR = 'textures/custom/', LM_DIR = 'textures/lightmaps/';
const SETS = {
  oak_parquet: PBR_DIR, lime_plaster: PBR_DIR, terrace_paver: PBR_DIR, roof_anthracite: PBR_DIR, woven_rug: PBR_DIR,
  timber_frame: PBR_DIR, lawn_grass: PBR_DIR, asphalt_drive: PBR_DIR,
  beton_sterka: CUSTOM_DIR, dining_oak: CUSTOM_DIR, corten_tiles: CUSTOM_DIR, bath_beige_tile: CUSTOM_DIR, bath_slate_tile: CUSTOM_DIR,
};
// material name -> [texture set, repeat (1 UV = 1 m, so repeat 0.5 = one texture tile per 2 m), tint-to-base-colour?, roughness factor]
const RULES = {
  Oak_Parquet: ['oak_parquet', 0.5, false], Oak_Stair_Tread: ['oak_parquet', 0.5, false], Wood_Oak_Light: ['oak_parquet', 0.9, false],
  Walnut_Dark_Door: ['oak_parquet', 0.9, true], Kitchen_Walnut_Warm: ['oak_parquet', 0.9, true], Wood_Walnut_Dark: ['oak_parquet', 0.9, true],
  Tile_1NP_Beige: ['beton_sterka', 0.5, true], Concrete_Exposed: ['beton_sterka', 0.5, false], Floor_Garage_Grey: ['beton_sterka', 0.5, true],
  Plaster_Int_Warm: ['lime_plaster', 0.4, true], Plaster_White: ['lime_plaster', 0.4, true], Plaster_Ext_Cream: ['lime_plaster', 0.4, true],
  Wall_Warm_Cream: ['lime_plaster', 0.4, true], Wall_Mezz_Red: ['lime_plaster', 0.4, true], Wall_Master_Ochre: ['lime_plaster', 0.4, true],
  Wall_Apple_Green: ['lime_plaster', 0.4, true], Wall_Study_Ochre: ['lime_plaster', 0.4, true], Stone_Beige_Plinth: ['lime_plaster', 0.4, true],
  Corten_Bronze: ['corten_tiles', 0.6, false],
  Bath_Beige_Tile: ['bath_beige_tile', 0.8, false], Bath_Dark_Slate: ['bath_slate_tile', 0.6, false],
  Tile_Patio: ['terrace_paver', 0.5, false], Paver_Driveway: ['asphalt_drive', 0.4, false],
  Roof_Clay_RedBrown: ['roof_anthracite', 0.7, false],
  Timber_Gable_Orange: ['timber_frame', 0.7, true], Wood_Window_Frame: ['timber_frame', 0.7, true], Wood_Roof_Soffit: ['timber_frame', 0.7, true],
  Wood_Balcony_Deck: ['timber_frame', 0.7, true], Wood_Balcony_Slat: ['timber_frame', 0.7, true], Dilna_Dark_Wood: ['timber_frame', 0.7, true], Wood_Skirting: ['timber_frame', 0.7, true],
  Lawn_Green: ['lawn_grass', 0.3, true],
};
// per-mesh overrides (material name is shared, but the surface differs)
const MESH_RULES = [[/^Entry_Step/, 'Paver_Driveway', ['terrace_paver', 0.5, false]]];

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));

export function createMaterialsV4({ renderer, anisotropy = 8, manager }) {
  const loader = new THREE.TextureLoader(manager);
  const texCache = new Map();
  const sets = {};         // name -> { albedo, normal, rough, avg: Color(linear) }
  const lm = {}, ao = {};  // atlas -> texture
  let manifest = {};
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
  const api = { sets, lm, ao, get manifest() { return manifest; }, variants: new Map(), ember: null, glass: [], preset: { lightMapIntensity: 1.15, aoMapIntensity: 1.05 } };

  const loadTex = (url, { srgb, flipY = true, channel = 0, repeatWrap = true }) => new Promise((res, rej) => loader.load(url, (t) => {
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.flipY = flipY; t.channel = channel; t.anisotropy = anisotropy;
    if (repeatWrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    res(t);
  }, undefined, (e) => rej(new Error(`texture ${url}: ${e && e.message || e}`))));

  function averageColor(tex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 8;
    const g = cv.getContext('2d'); g.drawImage(tex.image, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) { r += srgbToLin(d[i] / 255); gg += srgbToLin(d[i + 1] / 255); b += srgbToLin(d[i + 2] / 255); }
    const n = d.length / 4; return new THREE.Color(r / n, gg / n, b / n);
  }

  api.load = async () => {
    manifest = await (await fetch(LM_DIR + 'lightmap_manifest.json')).json();
    const jobs = [];
    for (const [name, dir] of Object.entries(SETS)) {
      jobs.push((async () => {
        const [albedo, normal, rough] = await Promise.all([
          loadTex(`${dir}${name}_albedo.jpg`, { srgb: true }), loadTex(`${dir}${name}_normal.jpg`, { srgb: false }), loadTex(`${dir}${name}_rough.jpg`, { srgb: false }),
        ]);
        sets[name] = { albedo, normal, rough, avg: averageColor(albedo) };
      })());
    }
    // glTF UV origin is top-left; Three's TextureLoader defaults flipY = true, so baked uv1 textures MUST use flipY = false.
    for (const a of new Set(Object.values(manifest))) {
      jobs.push(loadTex(`${LM_DIR}lm_${a}.jpg`, { srgb: true, flipY: false, channel: 1, repeatWrap: false }).then((t) => { lm[a] = t; }));
      jobs.push(loadTex(`${LM_DIR}ao_${a}.jpg`, { srgb: false, flipY: false, channel: 1, repeatWrap: false }).then((t) => { ao[a] = t; }));
    }
    await Promise.all(jobs);
    for (const t of [...Object.values(lm), ...Object.values(ao)]) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; }
    return api;
  };

  const scaled = (tex, rep) => {
    const key = tex.uuid + '|' + rep;
    if (!texCache.has(key)) { const t = tex.clone(); t.repeat.set(rep, rep); t.needsUpdate = true; texCache.set(key, t); }
    return texCache.get(key);
  };

  // ---------------------------------------------------------------- upgraded materials (cached per source material + rule)
  const cache = new Map();
  const phys = (o) => new THREE.MeshPhysicalMaterial(o);

  function pbrFrom(src, [setName, rep, tint]) {
    const s = sets[setName]; if (!s) return src;
    const m = new THREE.MeshStandardMaterial({
      name: src.name, map: scaled(s.albedo, rep), normalMap: scaled(s.normal, rep), roughnessMap: scaled(s.rough, rep),
      roughness: 1, metalness: src.metalness || 0, side: src.side, envMapIntensity: 1,
    });
    const ns = setName === 'beton_sterka' ? 0.32 : setName === 'corten_tiles' ? 0.18 : 1.0; m.normalScale.set(ns, ns);
    // target roughness is the EFFECTIVE value: the roughnessMap is only gently blended (30%) so the surface never reads glossier than the target
    const target = setName === 'corten_tiles' ? 0.68 : setName === 'beton_sterka' ? 0.76 : 0;
    if (target) {
      m.roughness = Math.min(1, target / 0.85);
      m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('roughnessFactor *= texelRoughness.g;', 'roughnessFactor *= mix(1.0, texelRoughness.g, 0.3);'); };
      m.customProgramCacheKey = () => 'rough30';
    }
    if (setName === 'corten_tiles') m.envMapIntensity = 0.8;   // sleek large-format matte-satin rust ceramic (ref_38); beton = hand-troweled stěrka (ref_32)
    if (tint) { const c = src.color, v = s.avg; m.color.setRGB(Math.min(1.5, c.r / Math.max(v.r, 0.02)), Math.min(1.5, c.g / Math.max(v.g, 0.02)), Math.min(1.5, c.b / Math.max(v.b, 0.02)), THREE.LinearSRGBColorSpace); }
    return m;
  }

  function special(src) {
    const n = src.name;
    if (n === 'Glass_Railing') return phys({ name: n, color: 0xdcecef, transmission: 0.94, thickness: 0.02, ior: 1.5, roughness: 0.06, reflectivity: 0.9, metalness: 0, attenuationColor: new THREE.Color(0xb8d8de), attenuationDistance: 1.2, envMapIntensity: 1.2, side: THREE.DoubleSide });
    if (n === 'Glass_Clear') return phys({ name: n, color: 0xe2eff2, transmission: 0.92, thickness: 0.03, ior: 1.5, roughness: 0.06, reflectivity: 0.9, metalness: 0, attenuationColor: new THREE.Color(0xbfdbe2), attenuationDistance: 1.5, envMapIntensity: 1.2, side: THREE.DoubleSide });
    if (n === 'Glass_Frosted') return phys({ name: n, color: 0xeef3f2, transmission: 0.35, thickness: 0.03, ior: 1.45, roughness: 0.38, reflectivity: 0.5, metalness: 0, sheen: 0.4, sheenColor: new THREE.Color(0xf4f7f6), sheenRoughness: 0.6, envMapIntensity: 1.0, side: THREE.DoubleSide });
    if (n === 'Fireplace_Glass') return phys({ name: n, color: 0x0b0b0d, transmission: 0.6, thickness: 0.01, ior: 1.5, roughness: 0.05, reflectivity: 0.9, metalness: 0 });
    if (/^Chrome_Polished$/.test(n)) return Object.assign(src.clone(), { metalness: 0.95, roughness: 0.1 });
    if (/^(Chrome_Brushed|Stainless_Brushed|Steel_Brushed|Alu_Brushed|Oven_Stainless|Fireplace_Insert_Steel|Solar_Alu_Frame)$/.test(n)) {
      const m = src.clone(); m.metalness = 0.92; m.roughness = THREE.MathUtils.clamp(src.roughness, 0.14, 0.28); m.envMapIntensity = 1.3; return m;
    }
    // clean silvered architectural mirror: reflects a private soft gradient room (never the HDRI studio -> no tripod / softbox in the glass)
    if (n === 'Mirror_Backlit') { const m = src.clone(); m.color.setHex(0xc9d3dc); m.metalness = 0.9; m.roughness = 0.1; m.envMap = mirrorEnv(); m.envMapIntensity = 0.45; return m; }
    return null;
  }

  api.upgrade = (src, meshName = '') => {
    if (!src || !src.isMeshStandardMaterial) return src;
    let rule = RULES[src.name];
    for (const [re, matName, r] of MESH_RULES) if (re.test(meshName) && src.name === matName) rule = r;
    const key = src.uuid + '|' + (rule ? rule[0] + rule[1] : '');
    if (cache.has(key)) return cache.get(key);
    let out = special(src);
    if (!out && rule) out = pbrFrom(src, rule);
    if (!out) out = src;
    if (out !== src) { out.userData = { ...src.userData, src: src.name }; if (src.alphaMode) out.alphaMode = src.alphaMode; }
    if (out.name === 'Fireplace_Ember_Glow') { out.userData.baseEmissive = out.emissiveIntensity; api.ember = out; }
    if (/glass/i.test(out.name) && out.isMeshPhysicalMaterial) api.glass.push(out);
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
  api.atlasOf = (meshName) => manifest[meshName] || '';
  api.variant = (mat, atlas) => {
    if (!atlas || !lm[atlas] || !mat.isMeshStandardMaterial) return mat;
    const key = mat.uuid + '|' + atlas;
    if (api.variants.has(key)) return api.variants.get(key);
    const v = mat.clone();
    v.name = mat.name; v.userData = { ...mat.userData, atlas };
    v.lightMap = lm[atlas]; v.lightMapIntensity = api.preset.lightMapIntensity;
    v.aoMap = ao[atlas]; v.aoMapIntensity = api.preset.aoMapIntensity;
    api.variants.set(key, v);
    return v;
  };
  api.setIntensity = ({ lightMap, aoMap }) => {
    if (lightMap !== undefined) api.preset.lightMapIntensity = lightMap;
    if (aoMap !== undefined) api.preset.aoMapIntensity = aoMap;
    for (const v of api.variants.values()) { v.lightMapIntensity = api.preset.lightMapIntensity; v.aoMapIntensity = api.preset.aoMapIntensity; }
  };
  return api;
}
