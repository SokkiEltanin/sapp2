# Auto na Dashboardzie: arkusze klatek z modelu 3D

Kafel auta (`src/components/vehicles/CarSpin.tsx`) nie renderuje 3D w appce (lagowałoby i wymagało natywnego
modułu). Pokazuje 24 gotowe widoki co 15° (arkusze 6×4 klatek po 480×240, przezroczyste tło).

Kolor lakieru wybiera user (Pojazdy → Edytuj → Lakier, `Vehicle.paint`), więc auto to 3 warstwy:
- `assets/car/octavia-rest.webp`  — wszystko poza lakierem: szyby, koła, światła, grill, tablica, cień,
- `assets/car/octavia-mask.webp`  — kształt lakieru (biały); w appce `tintColor` = kolor usera,
- `assets/car/octavia-shade.webp` — matowe cieniowanie lakieru (czarny z przezroczystością) na wierzchu.
- `assets/car/octavia-spec.webp`  — odblaski (połysk / metalik): biały z alfą; w appce opacity = `Vehicle.gloss`.
- `assets/car/octavia-wheel-<hub|alu>-<silver|graphite|black>.webp` — same koła (2026-12-08): kołpak z tekstury
  police albo felga 5-ramienna z tekstury karoserii (przemapowanie UV tarczy), kolor felgi w shaderze; REST jest bez kół.
- `assets/car/octavia-light-<front|rear|left|right>.webp` — świecące części lamp ze strefami UV w teksturze karoserii
  (`index.html`, `lightKind`), poświata (blur) wpieczona; w appce moc = opacity, migacz = miganie.
Razem ~850 KB. Lakier matowy (2026-11-29, user: "bardziej matowy, nie świecący"), bez brudu z tekstury.

Odtworzenie / inny model:
1. Model jest w repo: `scripts/car-render/model.glb` (glTF binarny, 6,5 MB; od 2026-12-08 trzymany w repo na prośbę usera).
2. `npm i --no-save three@0.170.0` (w katalogu repo) + `mkdir -p scripts/car-render/node_modules && ln -s $PWD/node_modules/three scripts/car-render/node_modules/three`, potem `cd scripts/car-render && node serve.js &`
3. `node sheet.js` — nadpisuje arkusze w `assets/car/` (`node sheet.js "" spec` = tylko jeden, `"" wheel-*` = grupa). Parametry cieniowania (`scale`, `gamma`, `gain`) w adresie.
   Lakier rozpoznawany z tekstury modelu (kremowe piksele) — dla innego modelu trzeba poprawić warunek `cream`.

Klatka 0 = przód do kamery, kolejne obracają auto w prawo; widok startowy na kaflu = klatka 3 (45°).
