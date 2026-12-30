# Obývací pokoj a jídelna – 3D prohlídka

Funguje bez internetu v běžném prohlížeči na počítači i v telefonu.

Prohlížeče neotevřou 3D soubory dvojklikem, proto nejdřív spusťte malý místní server:

    cd web_walkthrough
    python3 -m http.server 8000

Potom otevřete http://localhost:8000. Na telefonu ve stejné síti použijte adresu počítače místo `localhost`.

- **Rozhlížení:** tažením. **Chůze:** kruh vlevo dole (telefon), W A S D nebo šipky (počítač), nebo klepnutí na podlahu.
- **Klepnutí** na jakékoli světlo (lampy, bodovky, LED pásek, kostky, podlahová světla, kuchyň, chodba, terasa), televizi nebo krb je zapne či vypne.
- **Pohled shora:** tlačítko vlevo dole (telefon: nad Ovládáním) ukáže celý dům bez stropu. Tažením ho otáčíte, kolečkem nebo dvěma prsty přibližujete. Klepnutí na světlo nebo na místnost rozsvítí či zhasne, dvojí klepnutí na podlahu vás tam postaví. **Procházka** vrátí na původní místo.
- **Dole:** Den, Zlatá hodinka, Večer, Noc + TV a Odchod (všechno zhasne). **Ovládání:** světla po místnostech, krb, televize, žaluzie, jas a pohledy.
- **Přímé odkazy:** `?mood=night&view=3` (mood: day, golden, dusk, night; view: 0 až 7), `&shora` začne pohledem shora, `&q=lo` menší textury, `&q=hi` větší.

Na připravených místech vidíte celý prostor přímo z Blenderu (Cycles). Při chůzi se tytéž obrazy promítají na 3D model. Světlo je spočítané předem, zvlášť pro každý okruh, a v prohlížeči se jen míchá.
