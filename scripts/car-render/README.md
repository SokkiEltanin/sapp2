# Auto na Dashboardzie: arkusze klatek z modelu 3D

Kafel auta (`src/components/vehicles/CarSpin.tsx`) nie renderuje 3D w appce (lagowałoby i wymagało natywnego
modułu). Pokazuje 24 gotowe widoki co 15° (arkusze 6×4 klatek po 480×240, przezroczyste tło).

Kolor lakieru wybiera user (Pojazdy → Edytuj → Lakier, `Vehicle.paint`), więc auto to 3 warstwy:
- `assets/car/octavia-rest.webp`  — wszystko poza lakierem: szyby, koła, światła, grill, tablica, cień,
- `assets/car/octavia-mask.webp`  — kształt lakieru (biały); w appce `tintColor` = kolor usera,
- `assets/car/octavia-shade.webp` — matowe cieniowanie lakieru (czarny z przezroczystością) na wierzchu.
- `assets/car/octavia-spec.webp`  — odblaski (połysk / metalik): biały z alfą; w appce opacity = `Vehicle.gloss`.
Razem ~850 KB. Lakier matowy (2026-11-29, user: "bardziej matowy, nie świecący"), bez brudu z tekstury.

Odtworzenie / inny model:
1. Wrzuć model jako `scripts/car-render/model.glb` (glTF binarny; nie commitujemy).
2. `cd scripts/car-render && npm i three@0.170.0 && node serve.js &`
3. `node sheet.js` — nadpisuje arkusze w `assets/car/` (`node sheet.js "" spec` = tylko jeden). Parametry cieniowania (`scale`, `gamma`, `gain`) w adresie.
   Lakier rozpoznawany z tekstury modelu (kremowe piksele) — dla innego modelu trzeba poprawić warunek `cream`.

Klatka 0 = przód do kamery, kolejne obracają auto w prawo; widok startowy na kaflu = klatka 3 (45°).
