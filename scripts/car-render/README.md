# Auto na Dashboardzie: arkusz klatek z modelu 3D

Kafel auta (`src/components/vehicles/CarSpin.tsx`) nie renderuje 3D w appce. Pokazuje 24 gotowe
widoki co 15° z jednego obrazka `assets/car/octavia-sheet.webp` (6×4 klatek po 480×240, przezroczyste
tło, około 230 KB). To lekkie, bez natywnych modułów i wchodzi aktualizacją OTA.

Nowe auto albo kolor:
1. Wrzuć model jako `scripts/car-render/model.glb` (glTF binarny, nie commitujemy, bo jest duży).
2. `cd scripts/car-render && npm i three@0.170.0 && node serve.js &`
3. `node sheet.js` (Chromium z Playwright, WebGL przez SwiftShader). Nadpisuje `assets/car/octavia-sheet.webp`.

Parametry ujęcia (odległość, kąt kamery, ekspozycja) są w adresie w `sheet.js`. Klatka 0 = przód do kamery,
kolejne obracają auto w prawo; widok startowy na kaflu = klatka 3 (45°).
