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
    upright_piano: rc(2.08, -2.50, 0.60, 1.50),
    piano_keys: rc(1.70, -2.50, 0.16, 1.30),
    piano_stool: rc(1.38, -2.50, 0.32, 0.68),
    xmas_tree: rc(1.18, -1.48, 0.78, 0.78),
    // master bedroom (X 2.52..5.485, Z -5.21..-1.92)
    master_wardrobe: [2.52, 2.94, -4.85, -2.85],            // mirrored sliding wardrobe along West wall (0.44m deep)
    master_bed: [3.78, 5.485, -4.50, -3.00],                // king bed along East wall leaving >= 0.88m clear passage to balcony door
    master_ns_s: rc(5.26, -4.85, 0.44, 0.42),
    master_ns_n: rc(5.26, -2.65, 0.44, 0.42),
    // bathroom (X 3.775..5.495, Z -1.76..1.51)
    bath_tub: [3.85, 4.90, -1.74, -0.96],                   // curved corner bathtub on South wall
    bath_vanity: [5.05, 5.49, -1.68, -0.45],                // floating wooden vanity on SE/East wall
    bath_toilet: [5.10, 5.49, -0.28, 0.24],                 // wall-hung toilet on East wall
    bath_shower: [4.76, 5.49, 0.72, 1.51],                  // walk-in dark-slate shower in NE corner
    bath_radiator: [3.90, 4.40, 1.44, 1.51],
    // apple-green bedroom (X 0.10..2.72, Z 1.62..5.71)
    green_bed: [0.10, 1.32, 1.72, 3.72],                    // corner bed tucked in SW corner (ref_20)
    green_wardrobe: [0.10, 0.56, 4.05, 5.15],               // wardrobe along West wall North, keeping East doorway 100% open
    green_desk: [2.22, 2.72, 4.05, 5.20],                   // desk along East wall clear of doorway (Z=1.65..2.45)
    green_chair: rc(2.14, 4.62, 0.38, 0.38),                // chair tucked neatly at desk leaving >= 0.90m central corridor
    // study / bedroom 2 (X 2.84..5.51, Z 1.66..5.71)
    study_bed: [4.56, 5.51, 2.25, 4.25],                    // sleek wooden daybed lengthwise along East wall (ref_22)
    study_desk: [2.84, 3.40, 4.35, 5.45],                   // white study desk along West wall North
    study_chair: rc(3.48, 4.90, 0.42, 0.42),                // office chair leaving >= 1.05m wide central aisle
    study_bookshelf: rc(4.70, 1.82, 1.00, 0.30),            // bookshelf on South wall East of doorway
  },
};

// Circulation probes: [label, floor, [ax, az], [bx, bz]] — the widest path A->B must be >= 0.80 m everywhere.
export const PASSAGES = [
  ['Kitchen aisle (West run <-> East walnut wall)', '1NP', [-4.30, 2.60], [-4.30, 5.00]],
  ['Vestibule: front door -> inner glass door', '1NP', [-0.95, 5.10], [-0.95, 2.60]],
  ['Vestibule: glass door -> Guest WC door', '1NP', [-0.95, 3.60], [-1.45, 4.90]],
  ['Bathroom: doorway -> room centre', '2NP', [3.20, -0.03], [4.45, -0.03]],
  ['Master bedroom: hall door -> bed north side', '2NP', [3.12, -1.40], [4.00, -2.35]],
  ['Green bedroom: door -> bed east side -> balcony door', '2NP', [2.40, 2.10], [1.52, 5.20]],
  ['Study: door -> bed foot -> balcony door', '2NP', [3.27, 2.15], [4.00, 5.15]],
  ['Mezzanine: stair landing -> piano stool / Christmas tree', '2NP', [0.30, -3.95], [0.65, -3.05]],
];

// Stair clear widths are measured from the build script treads/steps; the minimum walkable width is checked there.
export const MIN_CLEAR = 0.80;
