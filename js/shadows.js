// shadows.js — the live sun shadow map is rendered from its own light-weight scene: the COMPLETE house (roof, uncut walls, mullions, stair treads, furniture)
// merged into a few position-only meshes. So sunbeams enter through the real windows also while the maquette is cut open, glass never casts, and one shadow
// refresh costs ~20 draw calls instead of several hundred.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const NEVER = /glass|sheer|curtain|led_|emissive|mirror|screen|fluid|seam_dark|glow/i;
// tiny / hidden things that never shape a visible shadow
const SKIP = /_(Duvet\w*|DuvetCuff|Mattress|Throw\w*|Pillow\w*)$|^(Terrain_(Lidar|Herb|Bed_|Mulch|Gravel|Cobbles|Grasses|Rockery_Grass|Net|Fern|Twig)|Sprinkler_|Driveway_(Pavers|Road|Entry_Path|Front_Strip|West_Path|Drain|Curb)|Walkway_|SklepYard_(Patio|Terrace|Landing)|Art_|Sec_|Light_(Ext|Stair_Steps|1PP|Pillar)|Kitchen_(Counter_Life|Sink|Induction)|LR_(CoffeeTable_Things|FigurineShelf|Rug|Fireplace|Firewood|Sofa_Feet|Sofa_Hinge)|Basement_(?!Door)|Boiler_|PingPong_|Laundry_|Garage_(Opener|ToolWall|Breaker|Firewood|SteelShelf|ShelfThings|Door_|Sectional)|Sklep_(Jars|Hydrofor|Irrigation|Low|Up|Mattress|Blanket)|Roborock_|Bath_(Basin_Items|Bottle|Oak_Shelves_Items|Bin|Brush)|Mezz_(Bookshelf_Books|Piano_Keys|Piano_Details)|Master_(Wardrobe_Contents|Nightstand)|GreenRoom_DeskItems|Study_DeskItems|Vestibule_(Shoes|Doormat|EntryPhone|CentralVac|Coat\d)|Roof_(Fascia_Gutter|Downpipes|Satellite|SeamRibs))/;
const YARD = /^(Terrain_|Kulna_|Sklep|Entry_|Driveway_|West_Outdoor|Front_Stone|Patio_(West|Plinth|Dining)|Back_Balc|Balc_Shutter)/;

export function createShadows({ renderer, sun, sources }) {
  const scene = new THREE.Scene(); scene.name = 'ShadowCasters'; scene.matrixWorldAutoUpdate = true;
  const house = new THREE.Group(), yard = new THREE.Group(), live = new THREE.Group(); scene.add(house, yard, live);
  const solid = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }); solid.shadowSide = THREE.DoubleSide;
  const list = { house: [], furn: [], yard: [] }, repeated = new Map();
  let tris = 0;
  for (const m of sources) {
    const mat = m.material;
    if (SKIP.test(m.name) || NEVER.test(mat.name) || mat.transparent) continue;
    m.updateWorldMatrix(true, false);
    const plant = /^(CC0_|TRIPO_)/.test(mat.name);
    if (plant && YARD.test(m.name)) {      // trees, hedge, shrubs: instanced with their alpha test; the leaf cards of small shrubs are covered by their cores
      if (/^CC0_(Shrub_|Herb|Hydrangea|Thuja_Sprays|MossRock|Boulder|Fill_Hedge)/.test(mat.name)) continue;
      const k = m.geometry.uuid + mat.uuid; if (!repeated.has(k)) repeated.set(k, []); repeated.get(k).push(m); continue;
    }
    const g = new THREE.BufferGeometry(), src = m.geometry.attributes.position, pos = new Float32Array(src.count * 3); for (let i = 0; i < src.count; i++) { pos[i * 3] = src.getX(i); pos[i * 3 + 1] = src.getY(i); pos[i * 3 + 2] = src.getZ(i); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const idx = m.geometry.index; g.setIndex(idx ? new THREE.BufferAttribute(new Uint32Array(idx.array), 1) : null); if (!idx) g.setIndex([...Array(src.count).keys()]);
    g.applyMatrix4(m.matrixWorld);
    list[YARD.test(m.name) ? 'yard' : /^(LR_|Dining_|Plant_|Bath_|Master_Bed|Mezz_(Vazka|Piano|Pouf|Book)|GreenRoom_|Study_|Kutloch_(?!Wall|Floor)|Vestibule_|GuestWC_[BSLF]|Light_)/.test(m.name) ? 'furn' : 'house'].push(g);
  }
  const add = (parent, geos, name) => { if (!geos.length) return; const g = mergeGeometries(geos, false), mesh = new THREE.Mesh(g, solid); mesh.name = name; mesh.castShadow = true; mesh.frustumCulled = false; tris += g.index.count / 3; parent.add(mesh); geos.forEach((q) => q.dispose()); };
  add(house, list.house, 'Cast_Shell'); add(house, list.furn, 'Cast_Furniture'); add(yard, list.yard, 'Cast_Yard');
  for (const l of repeated.values()) {
    const mat = l[0].material, im = new THREE.InstancedMesh(l[0].geometry, mat.alphaTest ? new THREE.MeshBasicMaterial({ map: mat.map, alphaTest: mat.alphaTest, side: THREE.DoubleSide }) : solid, l.length);
    l.forEach((m, i) => im.setMatrixAt(i, m.matrixWorld)); im.castShadow = true; im.frustumCulled = false; im.name = 'Cast_' + mat.name; yard.add(im); tris += im.geometry.index.count / 3 * l.length;
  }
  // redirect the shadow pass of the renderer to this scene
  const sm = renderer.shadowMap, draw = sm.render.bind(sm); let count = 0;
  sm.render = (lights, _scene, camera) => {
    if (sm.enabled === false || (sm.autoUpdate === false && sm.needsUpdate === false) || !lights.length) return;
    scene.updateMatrixWorld(); draw(lights, scene, camera); count++;
  };
  return { scene, house, yard, live, solid, setYard(on) { yard.visible = on; }, get refreshes() { return count; }, triangles: Math.round(tris), sun };
}
