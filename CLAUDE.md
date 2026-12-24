# Family Home 3D Smart Home App — Principal Architecture & Art Direction Guide (CLAUDE.md)

## 1. Mandatory Model, Effort & Workflow Standard
- **Model & Effort:** Always run on **Opus 5.6** at **High** effort (`~/.claude/settings.json` is pinned to `{"model":"claude-opus-5-6","effortLevel":"high"}`; always pass `--model claude-opus-5-6 --effort high`).
- **Budget-Smart Model Routing:** Use `--model claude-opus-5-6 --effort high` ONLY for high-leverage creative/structural tasks (Fresh-Agent Visual Critics, structural Blender/3D geometry rebuilds, and lighting/art-direction overhauls). Use `--model claude-sonnet-5-5 --effort medium` (or direct Shell/Python) for mechanical plumbing (Playwright capture scripts, contact sheet/grid assembly, file wiring, git commit/push).
- **NEVER Work Blind (Rule #1):** Before editing ANY Python/Blender or JavaScript/Three.js code, you **MUST** call `Read` on:
  1. Both visual style target references:
     - `/workspace/family_home_3d/style_refs/ref_diorama_1.png`
     - `/workspace/family_home_3d/style_refs/ref_diorama_2.png`
  2. Both high-resolution contact sheets covering all 42 real photos of the house:
     - `/workspace/family_home_3d/guides/photos_sheet_1.jpg`
     - `/workspace/family_home_3d/guides/photos_sheet_2.jpg`
  3. Key full-resolution room photos (as relevant to your pass):
     - Living/fireplace/TV/robot: `user_photos/ref_38.jpg`, `user_photos/ref_35.jpg`, `user_photos/ref_36.jpg`
     - Dining/columns/kitchen: `user_photos/ref_21.jpg`, `user_photos/ref_28.jpg`, `user_photos/ref_12.jpg`
     - Bathroom: `user_photos/ref_32.jpg`, `user_photos/ref_33.jpg`, `user_photos/ref_34.jpg`
     - Exterior/terrace: `user_photos/ref_37.jpg`, `user_photos/photo1.jpg`, `user_photos/photo2.jpg`
  4. The YouTube 3D Smart Home playbook & Andon reference:
     - `/workspace/family_home_3d/guides/youtube_aSYzO2FGMpU_guide.md`
     - `/workspace/family_home_3d/refs/How_I_built_Andon.txt` & `refs/Andon_prompts.txt`
     - Andon Three.js source reference: `/workspace/family_home_3d/guides/andon_hero/threeui-hero/` (`engine/andon-engine.js`, `gfx.js`, `glass.js`, `site.css`)

## 2. The 4 Non-Negotiable Quality Rules
1. **Treat the references as the source for the house and art direction.** Never invent generic rooms or colors when real photos and diorama targets exist.
2. **NO boxy procedural Three.js furniture.** Replace boxy `BoxGeometry`/`CylinderGeometry` furniture in `web_app/js/furnishing.js` with real sculpted Blender meshes (beveled, subdivided, soft cushions/duvets/throws/rugs/curtains/hardware/foliage) or free CC0 GLB models, paired with 2K–4K Cycles baked GI/AO lightmaps and photo-matched PBR textures.
3. **Preserve 100% of verified V3/V4 spatial accuracy.** Do NOT break or re-invert verified coordinates from commits `fdbd8e5` / `82f1b11`:
   - `web_app/js/layout.js` is the single source of truth for furniture footprints & `>= 0.80 m` walkable clearances.
   - Keep exact bathroom shower/window/tub/vanity orientation, living room TV + corten fireplace + robot vacuum dock on the West wall, kitchen West counter & East walnut wall aisle, terrace terrain cutout & height, and all verified window/door placements.
4. **Fresh-Agent Critic → Structural Builder Loop (Dream Loop).** Never micro-patch shaders when geometry or framing is the root flaw. After each build + Playwright screenshot capture, a fresh-context Critic inspects renders side-by-side against `style_refs/` and `user_photos/` and identifies the biggest structural gaps; the Builder then executes structural rebuilds until every view hits **9+/10**.

## 3. Complete Project File & Tool Index
- **Blender 4.2.7 LTS (headless):** `/workspace/tools/blender/blender`
- **Blender Build & Bake Pipeline:**
  - `/workspace/family_home_3d/build_family_home.py` — Core LiDAR-verified architectural shell
  - `/workspace/family_home_3d/build_family_home_v4.py` — V4 architectural & hero assembly + Draco GLB export
  - `/workspace/family_home_3d/v4_heroes.py` & `v4_kit.py` — Sculpted Blender hero meshes & procedural Blender kits
  - `/workspace/family_home_3d/bake_lightmaps_v4.py` — Cycles GI & AO lightmap baking into `web_app/textures/lightmaps/`
  - `/workspace/family_home_3d/verify_v4_glb.py` & `verify_v4_uv.py` — GLB/UV checks
- **Web App (`/workspace/family_home_3d/web_app/`), Round 6:**
  - `index.html`, `styles.css`, `family_home_r6.glb` (model and light maps always come from the same Mac bake run)
  - `js/main.js` — scene, camera, room-focus framing, presets, time of day; `js/solar.js` — real sun, light-map weights, exposure per hour
  - `js/light_engine.js` — mixes the Cycles maps (day / golden / evening + one channel per light circuit) on the GPU into one light map per atlas; light probes for unbaked props
  - `js/lighting.js` — the 41 circuits: lenses, baked channels, highlight pool, window light; `js/devices.js` — device registry, scenes, evening auto-light
  - `js/materials.js` — PBR materials + shader patches (baked / probe / facade / garden / section caps); CC0 sets from `textures/r6/material_map.json`
  - `js/cutaway.js` + `js/room_focus.js` — floor sections and single rooms with full-height back walls (node extras `r6_role`, `r6_rooms`, `r6_also`)
  - `js/post.js` — NaN-safe bloom, sun shafts, AgX grade (never let an unchecked `pow()` of an interpolated varying reach the bloom); `js/studio.js` — table backdrop; `js/sky.js`, `js/grass.js`, `js/shadows.js`, `js/mirrors.js`
  - `js/handoff_r6.js` — generated by `tools/make_handoff_js.py`; `textures/lightmaps_r6/probes.*` — generated by `tools/r6_probe_volume.py` after every bake
  - `textures/custom/` house photos, `textures/pbr/`, `textures/r6/` CC0 scans, `vendor/three/` three.js r170
- **LiDAR & Blueprint Ground Truth:**
  - `/workspace/family_home_3d/lidar_slices/` (`slice_1np_main.png`, `slice_2np_upper.png`, `slice_elevations.png`, `slice_exterior.png`, `cad_overlay_check.png`, `aligned_clouds.npz`)
  - `/workspace/family_home_3d/scan_glbs/` (`blueprint_interior.jpg`, `blueprint_exterior.jpg`)
  - `/workspace/family_home_3d/audit/` (`photo_scan_schema.json`, `aligned_lidar_terrain.json`, `qa_clearance_and_diff.py`)
- **Automated Visual Verification (Playwright):**
  - `/workspace/family_home_3d/tools/verify_r6.mjs` — milestone screenshots + checks into `audit/r6_qa/` (night brightness, back walls, 41 circuits, mobile, errors); `--url` tests the live page
  - `/workspace/family_home_3d/tools/r6_lab.mjs` — persistent headless Chrome for quick iterations

## 4. Hard Constraints
- **FREE / CC0 assets only.** Never spend money or use paid APIs.
- **No embarrassing labels:** Never write "Showtime" or "for parents" anywhere in UI/code. Keep neutral, tasteful Czech labels like `Ukázka` and `Vítejte v chytrém domě.`.
- **Zero runtime errors:** Every verification pass must produce 0 console errors, 0 page errors, and 0 failed network requests in `audit/r6_qa/report.json`.
- **Performance:** Keep GLB size lean (Draco compressed, reasonable triangle/texture budgets) so the app loads fast and runs smoothly on GitHub Pages.
