# Dům · pohled shora

Interaktivní řez domem. Běží bez internetu, stačí jakýkoli statický server:

    cd web && python3 -m http.server 8080      # http://localhost:8080

- **Myš / dotyk:** tažení otáčí a naklání, pravé tlačítko nebo dva prsty posouvají, kolečko nebo sevření přibližuje, dvojklik přiblíží místnost.
- **Klik na lampu** ji zapne nebo vypne, **klik na okno** přepíná zastínění 0 → 50 → 100 %, **klik do místnosti** otevře její ovládání.
- Parametry adresy: `?view=main|2np|1np|1pp`, `?mood=day|golden|dusk|night|away`, `?q=hi|lo` (velikost textur).
- Pro testy: `window.__dollhouse` (setMood, setView, setLight, setCover, setCovers, setAll, focus, settle).

Světlo je předpočítané v Cycles (jas oblohy, slunce, soumraku, měsíce, oken a každého světelného okruhu zvlášť) a v prohlížeči se jen míchá; barvy převádí tabulka AgX z Blenderu.

Sestavení: `scripts/web/prep.py` → `bake.py` → `glb.py` + `lut.py` → `pack.py`.
