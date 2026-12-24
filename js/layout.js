// layout.js — single source of truth for furniture footprints that matter for walkthrough clearance.
// furnishing.js builds its geometry from these rects, and audit/qa_clearance_and_diff.py imports this file through node
// (so the >= 0.80 m gate always tests exactly what is rendered). All numbers are metres in the glTF/Three.js frame
// (X east, Z north, Y up). A rect is [x0, x1, z0, z1].
export const rc = (cx, cz, w, d) => [+(cx - w / 2).toFixed(4), +(cx + w / 2).toFixed(4), +(cz - d / 2).toFixed(4), +(cz + d / 2).toFixed(4)];

export const KITCHEN = {
  counterFace: -4.95,                       // West run face toward the 1.30 m aisle (see build_family_home.py K_FACE)
  aisle: [-4.95, -3.65, 2.95, 5.22],        // walkable aisle between West run and East walnut wall (1.30 m)
  // appliances sit ON the West counter (top Y 0.90), X centre -5.22 so nothing crosses the counter face
  cooktop: rc(-5.18, 4.585, 0.39, 0.59),
  sink: rc(-5.185, 5.36, 0.45, 0.78),
  espresso: rc(-5.19, 3.87, 0.34, 0.24),
  ledX: -5.165, ledY: 1.486, ledZ: [3.70, 5.70],
};

// Floor-standing / blocking furniture per floor (person-height band). Wall-mounted pieces (TV, art, mirrors) are excluded.
export const OBSTACLES = {
  '1NP': {
    console_tv: [-5.42, -5.05, -2.99, -1.70],               // floating low console, north of the chimney (scan: TV Z -2.95 .. -1.76)
    digital_piano: rc(-4.85, -4.00, 0.34, 1.34),
    piano_bench: rc(-4.32, -4.00, 0.32, 0.80),
    corten_fireplace: [-5.50, -5.12, -4.35, -3.15],         // chimney breast, flush insert: no hearth slab in front of it (scan: front Z -4.08 .. -3.12)
    snake_plants_and_dock: [-5.42, -4.95, -5.21, -4.35],    // two sansevierias + white robot dock south of the chimney (IMG_5216 / 5247)
    sofa_main: rc(-1.925, -4.75, 1.95, 0.9),
    sofa_chaise: rc(-1.12, -3.35, 0.88, 1.95),
    coffee_table: rc(-2.40, -3.40, 1.02, 1.02),
    sofa_corner_plant: rc(-0.42, -5.00, 0.36, 0.36),
    dining_table: [-4.555, -2.655, -0.275, 0.675],         // long side along X (IMG_5212); v8_r5.TABLE / CHAIRS
    dining_chair_n1: rc(-3.900, 0.580, 0.48, 0.55),        // black, kitchen side
    dining_chair_n2: rc(-3.150, 0.625, 0.57, 0.62),
    dining_chair_s1: rc(-3.900, -0.180, 0.48, 0.55),       // white, living-room side
    dining_chair_s2: rc(-3.150, -0.185, 0.49, 0.55),
    dining_chair_w: rc(-4.440, 0.200, 0.53, 0.47),         // white, terrace end
    planter_1: rc(-2.32, -0.30, 0.47, 0.86),              // 27 cm to the column: room for the flush floor uplights (IMG_5233)
    planter_2: rc(-2.32, 0.70, 0.47, 0.86),
    ficus_pot: rc(-2.32, -1.80, 0.42, 0.42),
    kitchen_plant: rc(-5.10, 2.62, 0.44, 0.44),
    vestibule_bench: [-2.90, -1.355, 3.02, 3.46],            // Round 5: cabinet + bench along the great-room wall of the L-shaped hall (IMG_5195 / 5196)
    vestibule_shoes: [-2.82, -2.44, 3.46, 3.88],
    wc_bowl: [-2.90, -2.19, 5.15, 5.53],
    wc_basin: [-1.99, -1.51, 5.48, 5.77],
  },
  '2NP': {
    // kutloch (X -1.83..0.06, Z 1.47..6.01, floor Y 2.885): crawl-in room, reached through the opening in the lime wall, sill 1.36 m above the floor of kids' room 2
    kutloch_cabinets: [-1.83, -1.47, 1.77, 5.90],
    kutloch_mattress: [-1.45, 0.01, 4.24, 5.96],
    // mezzanine (X 0.05..2.38, Z -5.19..-1.00)
    void_edge_s: [-1.0, 0.0, -5.35, -4.40],                 // open stairwell edge either side of the landing opening
    void_edge_n: [-1.0, 0.0, -3.50, -0.95],
    vazka_chaise: rc(1.52, -4.55, 0.96, 0.62),              // red ergonomic "vážka" chaise lounge clear of stair landing
    mezz_bookshelf: rc(2.24, -4.55, 0.26, 0.85),
    upright_piano: [1.17, 1.88, -3.28, -1.72],              // back against the wardrobe niche (LiDAR: X 1.2..1.8)
    piano_keys: [1.065, 1.27, -3.17, -1.83],
    piano_stool: [0.57, 0.97, -2.95, -2.05],
    gallery_plant: rc(0.40, -1.45, 0.40, 0.40),
    // master bedroom (X 2.55..5.485, Z -5.21..-1.92)
    master_wardrobe: [1.92, 2.55, -3.42, -1.15],            // built-in: recessed niche in the partition, front plane = wall plane X 2.55 (0.00 m protrusion)
    master_bed: [3.44, 5.44, -4.32, -2.58],                 // double bed, headboard on the East wall opposite the wardrobe
    master_ns_s: [5.00, 5.44, -4.77, -4.33],
    master_ns_n: [5.00, 5.44, -2.57, -2.13],
    master_plant: rc(2.73, -5.03, 0.30, 0.30),
    // bathroom (X 3.775..5.495, Z -1.76..1.51)
    // +Z = the end with the tub (ref_36, window on the left), -Z = the end with shower + WC (ref_35, window on the right)
    bath_shower: [3.795, 4.66, -1.76, -1.00],               // walk-in glass shower, corner of the hallway wall
    bath_toilet: [4.87, 5.23, -1.64, -1.12],                // wall-hung WC facing the room
    bath_brush_stand: [5.29, 5.45, -1.59, -1.41],
    bath_radiator: [3.79, 3.90, -0.98, -0.53],              // white ladder radiator between shower and door
    bath_vanity: [5.00, 5.485, 0.325, 0.892],               // floating walnut vanity on the East wall
    bath_tub: [3.79, 5.48, 0.862, 1.51],                    // built-in tub across the whole end, slate apron
    bath_bin: rc(3.945, 0.735, 0.224, 0.224),
    // kids' room 2 (X 0.40..2.695, Z 1.72..5.71): looking at the balcony door, lime niche wall RIGHT (X 0.40), ochre desk wall LEFT (X 2.695)
    kids2_bed: [0.42, 1.50, 1.76, 3.90],
    kids2_wardrobe: [0.40, 0.95, 5.17, 5.70],               // tall narrow wardrobe in the window corner; the wall cabinet beside it hangs at Y >= 3.03
    kids2_desk: [2.038, 2.688, 4.07, 5.45],                 // curved desk
    kids2_chair: rc(2.02, 5.00, 0.50, 0.50),
    // kids' room 1 (X 2.86..5.485, Z 1.66..5.71): bed + desk LEFT (X 5.485), rounded regal RIGHT (partition)
    kids1_bed: [4.53, 5.47, 1.71, 3.84],
    kids1_desk: [4.80, 5.475, 4.22, 5.50],
    kids1_chair: rc(4.52, 4.88, 0.50, 0.50),
    kids1_regal: [2.865, 3.40, 3.88, 5.43],
  },
  // basement storey, LiDAR registered (audit/round4_lidar_registration.json, measurements.basement_1pp)
  '1PP': {
    garage_shelf: [3.11, 3.99, 1.66, 2.06],                 // no car in the model, garage and drive stay empty
    garage_firewood: [4.55, 5.68, 1.62, 2.06],
    firewood_pit: [0.53, 1.75, 2.00, 5.20],                 // sunken boiler pit (floor Y -1.67) with buffer tank, boiler and firewood
    boiler_cylinder: [1.27, 1.88, 2.95, 3.53],
    bikes: [0.72, 2.60, 5.95, 6.70],
    laundry_table_tennis: [1.15, 3.89, -4.19, -2.65],
    laundry_tub: [4.70, 5.45, -4.33, -2.61],
    laundry_washer: [4.80, 5.44, -2.51, -1.89],
    laundry_dryer: [3.71, 4.33, -1.71, -1.06],
    laundry_wardrobe: [4.62, 5.44, -5.07, -4.45],
    laundry_chests: [0.95, 2.95, -5.09, -4.62],
    laundry_shelf: [2.93, 3.26, -1.39, -1.06],
    laundry_pine_cabinet: [0.24, 0.90, -1.73, -1.21],
    wardrobe_row: [2.95, 5.42, 0.85, 1.50],
    wardrobe_coats: [3.30, 5.00, -0.63, -0.27],
  },
};

// Circulation probes: [label, floor, [ax, az], [bx, bz]] — the widest path A->B must be >= 0.80 m everywhere.
export const PASSAGES = [
  ['Kitchen aisle (West run <-> East walnut wall)', '1NP', [-4.30, 2.60], [-4.30, 5.00]],
  ['Dining: kitchen -> between the end chair and the terrace door -> living room', '1NP', [-4.30, 2.60], [-4.30, -1.20]],
  ['Dining: hall -> corridor between planters and stairs -> living room', '1NP', [-1.00, 2.50], [-1.00, -2.00]],
  ['Vestibule: front door -> inner glass door', '1NP', [-0.95, 5.10], [-0.95, 2.60]],
  ['Vestibule: glass door -> Guest WC door', '1NP', [-0.80, 3.60], [-2.34, 4.40]],
  ['Bathroom: doorway -> room centre', '2NP', [3.20, -0.03], [4.45, -0.03]],
  ['Master bedroom: hall door -> bed north side', '2NP', [3.12, -1.40], [4.00, -2.35]],
  ['Kids room 2: door on the stair landing -> between bed and desk -> balcony door', '2NP', [2.27, 1.95], [1.50, 5.45]],
  ['Kids room 1: door -> between bed and regal -> balcony door', '2NP', [3.27, 2.00], [3.95, 5.40]],
  ['Basement: landing door -> along the table -> garden door', '1PP', [2.33, -1.40], [3.84, -4.85]],
  ['Basement: wardrobe room door -> window', '1PP', [3.10, -0.10], [4.95, 0.20]],
  ['Basement: boiler room walkway -> passage to the garage', '1PP', [2.38, 2.20], [2.42, 5.60]],
  ['Gallery: stair landing -> piano stool', '2NP', [0.30, -3.95], [0.90, -3.45]],
];

// Finished floor levels of the split-level house and the garden buildings (metres, house frame)
export const LEVELS = {
  '1NP': 0.0, '2NP': 1.5, kutloch: 2.885, garage: -1.116, boiler: -1.114, boilerPit: -1.67, landing: -1.085, wardrobe: -1.048, laundry: -1.03,
  cellarLower: 0.382, cellarUpper: 2.71, lowerPatio: [0.37, 0.50], upperTerrace: 2.60, firepitHearth: 3.004, kulna: 0.78,
};
// Plan footprints of the new parts ([x0, x1, z0, z1] or polygons), same source
export const BUILDINGS = {
  basement: [-0.12, 6.029, -5.726, 5.99], garageBlock: [0.086, 6.029, 5.45, 7.646], kutloch: [-1.828, 0.058, 1.474, 6.009],
  cellar: { rect: [1.29, 5.57, -25.36, -21.19], pivot: [3.43, -23.27], yaw: 0.06 },
  kulna: [[-12.64, -14.93], [-16.36, -14.45], [-17.10, -19.52], [-13.38, -20.00]], well: [4.24, -19.21], firepit: [-1.35, -25.05],
};

// Stair clear widths are measured from the build script treads/steps; the minimum walkable width is checked there.
export const MIN_CLEAR = 0.80;
