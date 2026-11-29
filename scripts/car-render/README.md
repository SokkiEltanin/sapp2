# Auto na Dashboardzie: arkusz klatek z modelu 3D

Kafel auta (`src/components/vehicles/CarSpin.tsx`) nie renderuje 3D w appce (to by lagowało i wymagało natywnego
modułu). Pokazuje 24 gotowe widoki co 15° z jednego obrazka `assets/car/octavia.webp` (6×4 klatek po 480×240,
przezroczyste tło, ~215 KB) — telefon tylko przesuwa obrazek, więc realistyczny wygląd nic nie kosztuje.

Wygląd (2026-11-29, user: "mam ciemny bardzo niebieski, realistyczny"): `index.html` = three.js, lakier podmieniony
na ciemnoniebieski metalik z bezbarwnym (`paint`, domyślnie #1d2631; kremowy lakier z brudem z tekstury → kolor),
szyby przyciemniane (także te namalowane w teksturze), kołpaki srebrnoszare, światła/grill/tablica z tekstury,
miękki cień pod autem, odbicia z RoomEnvironment.

Nowe auto albo kolor:
1. Wrzuć model jako `scripts/car-render/model.glb` (glTF binarny; nie commitujemy).
2. `cd scripts/car-render && npm i three@0.170.0 && node serve.js &`
3. Kolor: parametr `paint` w adresie w `sheet.js`. `node sheet.js` nadpisuje `assets/car/octavia.webp`.

Klatka 0 = przód do kamery, kolejne obracają auto w prawo; widok startowy na kaflu = klatka 3 (45°).
