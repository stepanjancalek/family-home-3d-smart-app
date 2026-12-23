// layout.js — single source of truth for furniture footprints that matter for walkthrough clearance.
// furnishing.js builds its geometry from these rects, and audit/qa_clearance_and_diff.py imports this file through node
// (so the >= 0.80 m gate always tests exactly what is rendered). All numbers are metres in the glTF/Three.js frame
// (X east, Z north, Y up). A rect is [x0, x1, z0, z1].
export const rc = (cx, cz, w, d) => [+(cx - w / 2).toFixed(4), +(cx + w / 2).toFixed(4), +(cz - d / 2).toFixed(4), +(cz + d / 2).toFixed(4)];

export const KITCHEN = {
  counterFace: -4.95,                       // West run face toward the 1.30 m aisle (see build_family_home.py K_FACE)
  aisle: [-4.95, -3.65, 2.95, 5.22],        // walkable aisle between West run and East walnut wall (1.30 m)
  // appliances sit ON the West counter (top Y 0.90), X centre -5.22 so nothing crosses the counter face
  cooktop: rc(-5.22, 4.20, 0.50, 0.58),
  sink: rc(-5.22, 5.05, 0.46, 0.50),
  espresso: rc(-5.22, 5.58, 0.30, 0.30),
  ledX: -5.32, ledY: 1.49, ledZ: [3.75, 5.55],
};

// Floor-standing / blocking furniture per floor (person-height band). Wall-mounted pieces (TV, art, mirrors) are excluded.
export const OBSTACLES = {
  '1NP': {
    console_tv: [-5.45, -5.05, -4.80, -3.30],               // floating low console (Y 0.36..0.60)
    digital_piano: rc(-4.85, -4.00, 0.34, 1.34),
    piano_bench: rc(-4.32, -4.00, 0.32, 0.80),
    corten_fireplace: [-5.48, -5.18, -3.15, -2.05],
    fireplace_hearth: [-5.20, -4.90, -3.05, -2.15],
    robot_dock: rc(-5.43, -1.82, 0.14, 0.24),
    sofa_main: rc(-1.925, -4.75, 1.95, 0.9),
    sofa_chaise: rc(-1.12, -3.35, 0.88, 1.95),
    coffee_table: rc(-2.55, -3.55, 0.96, 0.96),
    fiddle_fig: rc(-0.60, -4.80, 0.42, 0.42),
    dining_table: rc(-4.02, 0.20, 0.95, 1.85),
    dining_chair_w1: rc(-4.52, -0.25, 0.46, 0.46),
    dining_chair_w2: rc(-4.52, 0.65, 0.46, 0.46),
    dining_chair_e1: rc(-3.52, -0.25, 0.46, 0.46),
    dining_chair_e2: rc(-3.52, 0.65, 0.46, 0.46),
    dining_chair_s: rc(-4.02, -1.225, 0.46, 0.46),
    planter_1: rc(-2.32, -0.42, 0.42, 0.56),
    planter_2: rc(-2.32, 0.66, 0.42, 0.56),
    ficus_pot: rc(-2.32, -1.78, 0.46, 0.46),
    kitchen_plant: rc(-5.18, 2.62, 0.48, 0.48),
    vestibule_bench: [-1.79, -1.53, 3.30, 4.10],            // slim coat/shoe bench leaving >= 1.25 m clear vestibule walk path
  },
  '2NP': {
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
};

// Circulation probes: [label, floor, [ax, az], [bx, bz]] — the widest path A->B must be >= 0.80 m everywhere.
export const PASSAGES = [
  ['Kitchen aisle (West run <-> East walnut wall)', '1NP', [-4.30, 2.60], [-4.30, 5.00]],
  ['Vestibule: front door -> inner glass door', '1NP', [-0.95, 5.10], [-0.95, 2.60]],
  ['Vestibule: glass door -> Guest WC door', '1NP', [-0.95, 3.60], [-1.45, 4.90]],
  ['Bathroom: doorway -> room centre', '2NP', [3.20, -0.03], [4.45, -0.03]],
  ['Master bedroom: hall door -> bed north side', '2NP', [3.12, -1.40], [4.00, -2.35]],
  ['Kids room 2: door on the stair landing -> between bed and desk -> balcony door', '2NP', [2.27, 1.95], [1.50, 5.45]],
  ['Kids room 1: door -> between bed and regal -> balcony door', '2NP', [3.27, 2.00], [3.95, 5.40]],
  ['Gallery: stair landing -> piano stool', '2NP', [0.30, -3.95], [0.90, -3.45]],
];

// Stair clear widths are measured from the build script treads/steps; the minimum walkable width is checked there.
export const MIN_CLEAR = 0.80;
